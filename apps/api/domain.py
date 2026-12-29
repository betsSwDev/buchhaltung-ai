from typing import TypedDict, Literal
from langgraph.graph import StateGraph, START, END
from pydantic import BaseModel, ConfigDict, Field
from datetime import date


class Model(BaseModel):
    model_config = ConfigDict(extra="forbid")


class Task(Model):
    name: str = Field(min_length=1, max_length=150)
    scope: str = Field(max_length=100)
    date: date


class Decision(Model):
    revision: int = Field(ge=0)
    action: Literal["approve", "reject", "match", "edit"]
    account: str | None = Field(default=None, pattern=r"^[0-9]{4}$")


class Flow(TypedDict):
    row: dict
    command: Decision
    allowed: bool


def check(state: Flow):
    x = state["row"]
    cmd = state["command"]
    valid = {
        "approve": x["s"] == "Offen",
        "reject": x["s"] == "Offen" and not x["b"],
        "match": x["s"] in ("Offen", "Freigegeben") and not x["b"],
        "edit": bool(cmd.account),
    }
    return {
        "allowed": valid[cmd.action]
        and (cmd.action == "edit" or not x["issue"])
        and (cmd.action == "edit" or cmd.account is None)
    }


def apply(state: Flow):
    x = state["row"].copy()
    cmd = state["command"]
    if cmd.action == "edit":
        x.update(k=cmd.account, b=False, s="Klärung" if x["issue"] else "Offen")
    elif cmd.action == "match":
        x["b"] = True
    else:
        x["s"] = "Freigegeben" if cmd.action == "approve" else "Abgelehnt"
    x["revision"] += 1
    return {"row": x}


builder = StateGraph(Flow)
builder.add_node("check", check)
builder.add_node("apply", apply)
builder.add_edge(START, "check")
builder.add_conditional_edges("check", lambda s: "apply" if s["allowed"] else END)
builder.add_edge("apply", END)
workflow = builder.compile()
