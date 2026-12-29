"""Offline administration. Never grant this database connection to the API."""

import os, sys, json
from pathlib import Path
from uuid import UUID
import psycopg
from psycopg import sql
from psycopg.types.json import Jsonb


def setup(c):
    password = os.environ["RUNTIME_PASSWORD"]
    if len(password) < 32:
        raise ValueError("RUNTIME_PASSWORD too short")
    if not c.execute("SELECT 1 FROM pg_roles WHERE rolname='ap1_runtime'").fetchone():
        c.execute(
            sql.SQL(
                "CREATE ROLE ap1_runtime LOGIN NOSUPERUSER NOBYPASSRLS PASSWORD {}"
            ).format(sql.Literal(password))
        )
    c.execute(Path(__file__).with_name("schema.sql").read_text())

    migrate(c)


def migrate(c):
    c.execute(Path(__file__).with_name("management.sql").read_text())


def seed(c, tid):
    data = json.loads(Path(__file__).with_name("seed.json").read_text())
    for i in range(400):
        name = data[i]["c"] if i < 6 else f"Musterbetrieb {42 + i:04d}"
        c.execute("INSERT INTO clients VALUES (%s,%s,%s)", (tid, 42 + i, name))
    for x in data:
        c.execute(
            "INSERT INTO invoices VALUES (%s,%s,%s,%s)",
            (tid, 42 + x["i"] % 6, x["i"], Jsonb(x)),
        )


def assign(c, tid, oid, role, ids):
    c.execute(
        "INSERT INTO members VALUES (%s,%s,%s,true) ON CONFLICT(tenant,actor) DO UPDATE SET role=excluded.role,active=true,manager=members.manager AND excluded.role='Admin'",
        (tid, oid, role),
    )
    c.execute("DELETE FROM assignments WHERE tenant=%s AND actor=%s", (tid, oid))
    for i in ids:
        c.execute("INSERT INTO assignments VALUES (%s,%s,%s)", (tid, oid, i))


if __name__ == "__main__":
    cmd, *args = sys.argv[1:]
    with psycopg.connect(os.environ["ADMIN_URL"]) as c:
        if cmd == "init":
            setup(c)
        elif cmd == "upgrade":
            migrate(c)
        elif cmd in ("manager", "unmanage"):
            if not c.execute(
                "UPDATE members SET manager=%s WHERE tenant=%s AND actor=%s AND role='Admin' RETURNING actor",
                (cmd == "manager", UUID(args[0]), UUID(args[1])),
            ).fetchone():
                raise ValueError("Admin fehlt")
        elif cmd == "seed":
            seed(c, UUID(args[0]))
        elif cmd == "assign":
            assign(
                c, UUID(args[0]), UUID(args[1]), args[2], map(int, args[3].split(","))
            )
        elif cmd == "disable":
            c.execute(
                "UPDATE members SET active=false WHERE tenant=%s AND actor=%s",
                (UUID(args[0]), UUID(args[1])),
            )
        elif cmd == "add":
            c.execute(
                "INSERT INTO clients VALUES (%s,%s,%s)",
                (UUID(args[0]), int(args[1]), args[2]),
            )
        else:
            raise ValueError("init | seed | assign | disable | add")
