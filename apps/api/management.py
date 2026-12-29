from typing import Literal
from uuid import UUID
from fastapi import HTTPException
from pydantic import Field, StrictBool
from sqlalchemy import text
from sqlalchemy.exc import DBAPIError
from domain import Model

RIGHTS = {
    "Lesen": [],
    "Buchhaltung": ["Kontieren", "Bankzuordnung", "Aufgaben"],
    "Freigabe": ["Freigeben", "Aufgaben"],
    "Lohn": ["Lohnprüfung", "Aufgaben"],
}
RIGHTS["Admin"] = [
    "Kontieren",
    "Bankzuordnung",
    "Freigeben",
    "Lohnprüfung",
    "Aufgaben",
    "Integrationen",
]


class Change(Model):
    version: int = Field(ge=1)
    create: StrictBool
    name: str = Field(min_length=1, max_length=100, pattern=r"^[^/\x00-\x1f]+$")


class Member(Change):
    kind: Literal["member"]
    actor: UUID
    role: str
    active: StrictBool
    clients: list[int] = Field(max_length=10000)
    denied: list[str] = Field(max_length=6)


class Client(Change):
    kind: Literal["client"]
    id: int = Field(gt=0, le=2147483647)
    archived: StrictBool


def manage(c, cmd=None):
    if not c.info["manager"]:
        raise HTTPException(403, "Verwaltung gesperrt")
    if cmd:
        if not cmd.name.strip():
            raise HTTPException(422)
        if isinstance(cmd, Member) and (
            cmd.role not in RIGHTS
            or not set(cmd.denied) <= set(RIGHTS[cmd.role])
            or any(i < 1 or i > 2147483647 for i in cmd.clients)
        ):
            raise HTTPException(422)
    try:
        data = c.scalar(
            text("select manage(cast(:cmd as jsonb))"),
            dict(cmd=cmd.model_dump_json() if cmd else None),
        )
    except DBAPIError as e:
        code = e.orig.sqlstate
        if code == "42501":
            raise HTTPException(403, "Geschützter Zugang")
        if code in ("40001", "23505", "P0002"):
            raise HTTPException(409, "Konflikt")
        if code == "23514":
            raise HTTPException(422, "Ungültige Zuweisung")
        raise
    return dict(data, rights=RIGHTS)
