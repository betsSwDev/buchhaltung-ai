import time, os, asyncio
from uuid import uuid4
from contextlib import contextmanager
from types import SimpleNamespace
import psycopg, jwt, pytest
from cryptography.hazmat.primitives.asymmetric import rsa
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from fastapi.testclient import TestClient
from fastmcp import Client
import identity, admin
from tools import mcp
from main import app
from db import engine, verify


def test_ap1(monkeypatch):
    tid, other, oid, spa, aud = [str(uuid4()) for _ in range(5)]
    assert engine.url.database.endswith("_test")
    with psycopg.connect(os.environ["ADMIN_URL"]) as c:
        assert c.info.dbname == engine.url.database
        admin.setup(c)
        for t in (tid, other):
            admin.seed(c, t)
            admin.assign(c, t, oid, "Admin", range(42, 442))
    for k, v in dict(TENANT=tid, API=aud, SPA=spa).items():
        monkeypatch.setenv("ENTRA_" + k + "_ID", v)
    key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    monkeypatch.setattr(
        identity,
        "keys",
        lambda t: SimpleNamespace(
            get_signing_key_from_jwt=lambda x: SimpleNamespace(key=key.public_key())
        ),
    )
    now = int(time.time())

    def token(**kw):
        claims = dict(
            tid=tid,
            oid=oid,
            azp=spa,
            aud=aud,
            iss=f"https://login.microsoftonline.com/{tid}/v2.0",
            scp="access_as_user",
            ver="2.0",
            sub="test",
            iat=now,
            nbf=now,
            exp=now + 600,
        )
        return jwt.encode(claims | kw, key, algorithm="RS256")

    def role(name):
        with psycopg.connect(os.environ["ADMIN_URL"]) as c:
            admin.assign(c, tid, oid, name, [43])

    with TestClient(app) as api:
        path = "/api/v1/workspace"

        def get():
            return api.get(path)

        assert get().status_code == 401
        forged = jwt.encode(
            jwt.decode(token(), options={"verify_signature": False}),
            rsa.generate_private_key(public_exponent=65537, key_size=2048),
            algorithm="RS256",
        )
        api.headers["Authorization"] = "Bearer " + forged
        assert get().status_code == 401
        for bad in [
            dict(tid=other),
            dict(aud=spa),
            dict(azp=aud),
            dict(exp=now - 1),
            dict(scp="other"),
            dict(iss="other"),
        ]:
            api.headers["Authorization"] = "Bearer " + token(**bad)
            assert get().status_code == 401
        api.headers["Authorization"] = "Bearer " + token(oid=str(uuid4()))
        assert get().status_code == 403
        api.headers["Authorization"] = "Bearer " + token()
        assert len(get().json()["clients"]) == 400
        assert len(get().json()["rows"]) == 12

        def post(i, action, revision=0, **extra):
            return api.post(
                "/api/v1/invoices/" + str(i),
                json=dict(action=action, revision=revision, **extra),
            ).status_code

        url = "/api/v1/admin"
        assert api.get(url).status_code == 403
        with psycopg.connect(os.environ["ADMIN_URL"]) as c:
            c.execute(
                "update members set manager=true where tenant=%s and actor=%s",
                (tid, oid),
            )
        data = api.get(url).json()
        assert len(data["clients"]) == 400 and len(data["members"]) == 1
        target = str(uuid4())

        def save(body, status=200):
            nonlocal data
            response = api.post(url, json={"version": data["version"], **body})
            assert response.status_code == status, response.text
            if status == 200:
                data = response.json()

        member = dict(
            kind="member",
            create=True,
            actor=target,
            name="Test",
            role="Buchhaltung",
            active=True,
            denied=["Kontieren"],
            clients=list(range(42, 442)),
        )
        save(dict(member, actor=oid, create=False), 403)
        save(dict(member, clients=[888]), 422)
        stale = data["version"]
        save(member)
        member.update(create=False)
        save(dict(member, version=stale), 409)
        assert (
            len(next(m for m in data["members"] if m["actor"] == target)["clients"])
            == 400
        )
        api.headers["Authorization"] = "Bearer " + token(oid=target)
        assert api.get(url).status_code == 403
        save(member, 403)
        assert post(1, "edit", account="1200") == 403
        api.headers["Authorization"] = "Bearer " + token()
        save(dict(member, active=False, clients=[43]))
        assert (
            api.get(
                path, headers={"Authorization": "Bearer " + token(oid=target)}
            ).status_code
            == 403
        )
        save(dict(member, role="Lesen", denied=[], clients=[43]))
        assert (
            len(
                api.get(
                    path, headers={"Authorization": "Bearer " + token(oid=target)}
                ).json()["clients"]
            )
            == 1
        )
        mandate = dict(kind="client", create=True, id=442, name="Neu", archived=False)
        save(mandate)
        save(mandate, 409)
        mandate.update(create=False, id=44, name="Neu 44", archived=True)
        save(mandate)
        assert len(get().json()["rows"]) == 10
        save(dict(mandate, archived=False))
        assert get().json()["rows"][2]["c"] == "Neu 44"
        with psycopg.connect(os.environ["ADMIN_URL"]) as c:
            assert (
                c.execute(
                    "select count(*) from clients where tenant=%s", (other,)
                ).fetchone()[0]
                == 400
            )
            assert (
                c.execute(
                    "select count(*) from access_history where initiated_by=%s", (oid,)
                ).fetchone()[0]
                > 0
            )
        assert post(0, "approve") == 409
        role("Admin")
        assert len(get().json()["clients"]) == 1
        assert post(0, "approve") == 404
        for t, i in [(tid, 42), (other, 43)]:
            with (
                pytest.raises(DBAPIError),
                contextmanager(identity.session)(tid, oid) as db,
            ):
                db.execute(
                    text(
                        "insert into tasks(tenant,client,name,due) values (:t,:i,'x',current_date)"
                    ),
                    dict(t=t, i=i),
                )
        with engine.begin() as db:
            verify(db)
            assert db.scalar(text("select count(*) from clients")) == 0
        role("Lesen")
        assert post(1, "approve") == 403
        role("Freigabe")
        assert post(1, "approve") == 200
        assert post(1, "approve") == 409
        assert get().json()["audit"]
        role("Buchhaltung")
        assert post(1, "approve") == 403
        assert post(1, "edit", 1, account="1234") == 200
        assert (
            api.post(
                "/api/v1/tasks",
                json=dict(name="Prüfen", scope="Berg & Sohn KG", date="2026-12-30"),
            ).status_code
            == 201
        )
        assert len(get().json()["tasks"]) == 1

        def op():
            return api.post(
                "/api/v1/operations", json=dict(key="6/Berg & Sohn KG/0h", value="3")
            ).status_code

        assert op() == 403
        role("Lohn")
        assert op() == 200 and get().json()["rows"] == []
        role("Lesen")
        assert get().json()["operations"] == {}
        monkeypatch.setenv("MCP_ACCESS_TOKEN", token())

        async def check():
            async with Client(mcp) as tool:
                assert (await tool.call_tool("list_clients", {})).data == [
                    "Berg & Sohn KG"
                ]
                assert not (
                    await tool.call_tool("open_invoices", {"client": "Nordlicht GmbH"})
                ).data

        asyncio.run(check())
        with psycopg.connect(os.environ["ADMIN_URL"]) as c:
            c.execute("update members set active=false where tenant=%s", (tid,))
        assert get().status_code == 403
