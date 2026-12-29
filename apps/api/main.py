from management import Member, Client, manage, RIGHTS
import json, re
from fastapi import FastAPI, Depends, HTTPException
from sqlalchemy import text
from db import engine, verify, require, client, log
from identity import session, identity
from domain import Decision, Task, Model, workflow
from pydantic import Field

app = FastAPI(title="Buchhaltung.ai AP1.1")


def access(user=Depends(identity)):
    yield from session(*user)


@app.get("/health")
def health():
    with engine.connect() as c:
        verify(c)
    return {"ok": True}


@app.get("/api/v1/workspace")
def workspace(c=Depends(access, scope="function")):
    return dict(
        role=c.info["role_ap1"],
        manager=c.info["manager"],
        rights=[x for x in RIGHTS[c.info["role_ap1"]] if x not in c.info["denied"]],
        clients=list(
            c.execute(text("select id,name from clients order by id")).mappings()
        ),
        rows=list(c.scalars(text("select payload from invoices order by id"))),
        tasks=[
            dict(r)
            for r in c.execute(
                text(
                    "SELECT t.name,c.name AS scope,t.due AS date FROM tasks t JOIN clients c ON (t.tenant,t.client)=(c.tenant,c.id) ORDER BY t.id"
                )
            ).mappings()
        ],
        operations=dict(c.execute(text("SELECT key,value FROM operations")).all()),
        audit=list(
            c.scalars(
                text(
                    "SELECT to_char(created AT TIME ZONE 'Europe/Berlin','DD.MM.YYYY HH24:MI') || ' · ' || event FROM audit ORDER BY id DESC LIMIT 200"
                )
            )
        ),
    )


@app.post("/api/v1/invoices/{invoice_id}")
def decide(invoice_id: int, cmd: Decision, c=Depends(access, scope="function")):
    require(c, "Freigabe" if cmd.action in ("approve", "reject") else "Buchhaltung")
    check_right(
        c, {"edit": "Kontieren", "match": "Bankzuordnung"}.get(cmd.action, "Freigeben")
    )
    row = c.scalar(
        text("SELECT payload FROM invoices WHERE id=:i FOR UPDATE"),
        dict(i=invoice_id),
    )
    if row is None:
        raise HTTPException(404, "Beleg fehlt")
    if cmd.revision != row["revision"]:
        raise HTTPException(409, "Beleg geändert. Bitte neu laden.")
    result = workflow.invoke(dict(row=row, command=cmd))
    if not result["allowed"]:
        raise HTTPException(409, "Aktion gesperrt")
    updated = result["row"]
    c.execute(
        text("UPDATE invoices SET payload=CAST(:x AS jsonb) WHERE id=:i"),
        dict(i=invoice_id, x=json.dumps(updated)),
    )
    label = {
        "approve": "Freigegeben",
        "reject": "Abgelehnt",
        "match": "Zugeordnet",
        "edit": "Konto geändert",
    }[cmd.action]
    log(
        c,
        client(c, row["c"]),
        f"{label} · {row['c']} · RE-{4711 - invoice_id} · Konto {updated['k']}",
        dict(before=row, after=updated),
    )
    return updated


@app.post("/api/v1/tasks", status_code=201)
def create_task(t: Task, c=Depends(access, scope="function")):
    require(c, "Buchhaltung", "Freigabe", "Lohn")
    check_right(c, "Aufgaben")
    cid = client(c, t.scope)
    if not t.name.strip():
        raise HTTPException(422, "Ungültige Aufgabe")
    c.execute(
        text("INSERT INTO tasks(name,client,due) VALUES (:name,:cid,:date)"),
        dict(t.model_dump(), cid=cid),
    )
    log(c, cid, "Aufgabe angelegt · " + t.name, t.model_dump(mode="json"))
    return t


class Operation(Model):
    key: str = Field(max_length=150)
    value: str = Field(max_length=12)


@app.post("/api/v1/operations")
def change(op: Operation, c=Depends(access, scope="function")):
    parts = op.key.split("/")
    if len(parts) != 3:
        raise HTTPException(422)
    page, scope, index = parts
    cid = client(c, scope)
    require(c, *{"6": ["Lohn"], "7": ["Buchhaltung", "Freigabe", "Lohn"]}.get(page, []))
    check_right(
        c, {"6": "Lohnprüfung", "7": "Aufgaben", "9": "Integrationen"}.get(page)
    )
    hours = page == "6" and index.endswith("h")
    if not (
        (page == "6" and scope and re.fullmatch("[0-2]h?", index))
        or (page == "7" and re.fullmatch("[0-9]+", index))
        or (page == "9" and scope and re.fullmatch("[0-6]", index))
    ):
        raise HTTPException(422)
    if hours:
        if op.value and (
            not re.fullmatch(r"[0-9]{1,3}(?:\.[0-9]{1,2})?", op.value)
            or float(op.value) > 300
        ):
            raise HTTPException(422)
    elif op.value not in ["ja", "nein"]:
        raise HTTPException(422)
    if page == "6":
        c.execute(
            text("SELECT pg_advisory_xact_lock(hashtext(:k))"),
            dict(k=op.key.rstrip("h")),
        )

        def get(k):
            return c.scalar(
                text("SELECT value FROM operations WHERE key=:k"), dict(k=k)
            )

        if hours and get(op.key[:-1]) == "ja":
            raise HTTPException(409, "Stunden bereits bestätigt")
        if not hours and op.value == "ja":
            v = get(op.key + "h")
            if v is not None and (not v or float(v) * 4 % 1):
                raise HTTPException(422)
    c.execute(
        text(
            "INSERT INTO operations(client,key,value) VALUES (:cid,:key,:value) ON CONFLICT(tenant,client,key) DO UPDATE SET value=excluded.value"
        ),
        dict(op.model_dump(), cid=cid),
    )
    log(
        c,
        cid,
        {"6": "Lohnprüfung", "7": "Aufgabe", "9": "Testverbindung"}[page]
        + " · "
        + op.key
        + " · "
        + op.value,
        dict(op.model_dump(), cid=cid),
    )
    return op


def check_right(c, right):
    if right not in RIGHTS[c.info["role_ap1"]] or right in c.info["denied"]:
        raise HTTPException(403, "Berechtigung fehlt")


@app.get("/api/v1/admin")
def overview(c=Depends(access, scope="function")):
    return manage(c)


@app.post("/api/v1/admin")
def update(cmd: Member | Client, c=Depends(access, scope="function")):
    return manage(c, cmd)
