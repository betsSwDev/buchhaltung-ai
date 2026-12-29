import os, json
from pathlib import Path
from sqlalchemy import create_engine, text

engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)
seed = json.loads(Path(__file__).with_name("seed.json").read_text())
clients = {r["c"] for r in seed}


def init():
    with engine.begin() as c:
        for stmt in [
            "CREATE TABLE IF NOT EXISTS invoices(id int primary key, payload jsonb not null)",
            "CREATE TABLE IF NOT EXISTS audit(id bigint generated always as identity primary key, created timestamptz default now(), event text not null, evidence jsonb not null)",
            "CREATE TABLE IF NOT EXISTS tasks(id bigint generated always as identity primary key, name text not null, scope text not null, due date not null)",
            "CREATE TABLE IF NOT EXISTS operations(key text primary key, value text not null)",
        ]:
            c.execute(text(stmt))
        for x in seed:
            c.execute(
                text(
                    "INSERT INTO invoices VALUES (:i,CAST(:x AS jsonb)) ON CONFLICT DO NOTHING"
                ),
                dict(i=x["i"], x=json.dumps(x)),
            )


def log(c, event, evidence):
    c.execute(
        text("INSERT INTO audit(event,evidence) VALUES (:e,CAST(:x AS jsonb))"),
        dict(e=event, x=json.dumps(evidence)),
    )


def invoices():
    with engine.connect() as c:
        return list(c.scalars(text("SELECT payload FROM invoices ORDER BY id")))
