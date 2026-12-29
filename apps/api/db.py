import os, json
from sqlalchemy import create_engine, text
from fastapi import HTTPException

engine = create_engine(os.environ["DATABASE_URL"], pool_pre_ping=True)


def verify(c):
    if not c.scalar(
        text(
            """SELECT current_user='ap1_runtime' AND NOT rolsuper AND NOT rolbypassrls AND NOT EXISTS(SELECT 1 FROM pg_auth_members WHERE member=pg_roles.oid) AND (SELECT count(*) FROM pg_class WHERE relnamespace='public'::regnamespace AND relname IN ('members','assignments','clients','invoices','tasks','operations','audit') AND relrowsecurity AND relforcerowsecurity AND relowner<>pg_roles.oid)=7 FROM pg_roles WHERE rolname=current_user"""
        )
    ):
        raise RuntimeError("Unsafe database role or missing RLS")


def require(c, *roles):
    if c.info["role_ap1"] not in ("Admin", *roles):
        raise HTTPException(403, "Berechtigung fehlt")


def client(c, name):
    i = c.scalar(text("SELECT id FROM clients WHERE name=:name"), dict(name=name))
    if i is None:
        raise HTTPException(404, "Mandant nicht verfügbar")
    return i


def log(c, cid, event, evidence):
    c.execute(
        text(
            "INSERT INTO audit(client,event,evidence) VALUES (:cid,:e,CAST(:x AS jsonb))"
        ),
        dict(cid=cid, e=event, x=json.dumps(evidence)),
    )
