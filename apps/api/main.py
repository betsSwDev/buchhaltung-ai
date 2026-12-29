from contextlib import asynccontextmanager
import os, json, secrets, re
from fastapi import FastAPI, Depends, Header, HTTPException
from sqlalchemy import text
from db import engine, init, log, invoices, clients
from domain import Decision, Task, Model, workflow
from pydantic import Field

token = os.environ["API_TOKEN"]
if len(token) < 32:
    raise RuntimeError("API_TOKEN requires at least 32 characters")


def authorize(authorization: str = Header(default="")):
    if not secrets.compare_digest(authorization.encode(), ("Bearer " + token).encode()):
        raise HTTPException(401, "Zugriff verweigert")


@asynccontextmanager
async def lifespan(app):
    init()
    yield
    engine.dispose()


app = FastAPI(
    title="Buchhaltung.ai A2 – Testkanzlei",
    lifespan=lifespan,
    dependencies=[Depends(authorize)],
)


@app.get("/api/v1/workspace")
def workspace():
    with engine.connect() as c:
        return dict(
            rows=invoices(),
            tasks=[
                dict(r)
                for r in c.execute(
                    text("SELECT name,scope,due AS date FROM tasks ORDER BY id")
                ).mappings()
            ],
            operations=dict(
                c.execute(text("SELECT key,value FROM operations")).all()
            ),
            audit=list(
                c.scalars(
                    text(
                        "SELECT to_char(created AT TIME ZONE 'Europe/Berlin','DD.MM.YYYY HH24:MI') || ' · ' || event FROM audit ORDER BY id DESC LIMIT 200"
                    )
                )
            ),
        )


@app.post("/api/v1/invoices/{invoice_id}")
def decide(invoice_id: int, cmd: Decision):
    with engine.begin() as c:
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
            f"{label} · {row['c']} · RE-{4711 - invoice_id} · Konto {updated['k']}",
            dict(before=row, after=updated),
        )
        return updated


@app.post("/api/v1/tasks", status_code=201)
def create_task(t: Task):
    if not t.name.strip() or t.scope and t.scope not in clients:
        raise HTTPException(422, "Ungültige Aufgabe")
    with engine.begin() as c:
        c.execute(
            text("INSERT INTO tasks(name,scope,due) VALUES (:name,:scope,:date)"),
            t.model_dump(),
        )
        log(c, "Aufgabe angelegt · " + t.name, t.model_dump(mode="json"))
    return t


class Operation(Model):
    key: str = Field(max_length=150)
    value: str = Field(max_length=12)


@app.post("/api/v1/operations")
def change(op: Operation):
    parts = op.key.split("/")
    if len(parts) != 3:
        raise HTTPException(422)
    page, scope, index = parts
    if scope and scope not in clients:
        raise HTTPException(422)
    hours = page == "6" and index.endswith("h")
    if not (
        (page == "6" and scope and re.fullmatch("[0-2]h?", index))
        or (page == "7" and re.fullmatch("[0-9]+", index))
        or (page == "9" and not scope and re.fullmatch("[0-6]", index))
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
    with engine.begin() as c:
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
                "INSERT INTO operations VALUES (:key,:value) ON CONFLICT(key) DO UPDATE SET value=excluded.value"
            ),
            op.model_dump(),
        )
        log(
            c,
            {"6": "Lohnprüfung", "7": "Aufgabe", "9": "Testverbindung"}[page]
            + " · "
            + op.key
            + " · "
            + op.value,
            op.model_dump(),
        )
    return op
