import os
from uuid import UUID
from functools import lru_cache
import jwt
from fastapi import Header, HTTPException
from sqlalchemy import text
from db import verify, engine


@lru_cache
def keys(tid):
    return jwt.PyJWKClient(
        f"https://login.microsoftonline.com/{tid}/discovery/v2.0/keys", timeout=5
    )


def identity(authorization: str = Header(default="")):
    try:
        tid = str(UUID(os.environ["ENTRA_TENANT_ID"]))
        aud = str(UUID(os.environ["ENTRA_API_ID"]))
        spa = str(UUID(os.environ["ENTRA_SPA_ID"]))
        kind, token = authorization.split()
        if kind.lower() != "bearer" or len(token) > 16000 or spa == aud:
            raise ValueError()
        key = keys(tid).get_signing_key_from_jwt(token).key
        claims = jwt.decode(
            token,
            key,
            algorithms=["RS256"],
            audience=aud,
            issuer=f"https://login.microsoftonline.com/{tid}/v2.0",
            options={
                "require": [
                    "exp",
                    "nbf",
                    "iat",
                    "tid",
                    "oid",
                    "sub",
                    "azp",
                    "scp",
                    "ver",
                ],
                "strict_aud": True,
            },
        )
        if (
            claims["tid"] != tid
            or claims["azp"] != spa
            or claims["ver"] != "2.0"
            or claims.get("idtyp") == "app"
            or "access_as_user" not in claims["scp"].split()
        ):
            raise ValueError()
        return tid, str(UUID(claims["oid"]))
    except (jwt.PyJWTError, ValueError, KeyError, AttributeError, TypeError):
        raise HTTPException(
            401, "Anmeldung erforderlich", headers={"WWW-Authenticate": "Bearer"}
        )


def session(tid, oid):
    with engine.begin() as c:
        verify(c)
        for name, value in [("app.tid", tid), ("app.oid", oid)]:
            c.execute(
                text("select set_config(:name,:value,true)"),
                dict(name=name, value=value),
            )
        member = c.execute(text("select role,manager,denied from members")).first()
        if not member:
            raise HTTPException(403, "Kein aktiver Kanzleizugang")
        c.info.update(
            role_ap1=member.role,
            manager=member.manager and member.role == "Admin",
            denied=member.denied,
        )
        yield c
