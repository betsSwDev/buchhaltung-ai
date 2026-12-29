from fastmcp import FastMCP
from identity import identity, session
from contextlib import contextmanager
from sqlalchemy import text
import os


def invoices():
    with contextmanager(session)(
        *identity("Bearer " + os.getenv("MCP_ACCESS_TOKEN", ""))
    ) as c:
        return list(c.scalars(text("select payload from invoices")))


mcp = FastMCP("Buchhaltung A2 – Testdaten")


@mcp.tool
def list_clients() -> list[str]:
    """Mandanten der lokalen Testkanzlei lesen."""
    with contextmanager(session)(
        *identity("Bearer " + os.getenv("MCP_ACCESS_TOKEN", ""))
    ) as c:
        return list(c.scalars(text("select name from clients order by name")))


@mcp.tool
def open_invoices(client: str) -> list[dict]:
    """Offene Testbelege eines genau angegebenen Mandanten lesen."""
    return [
        x for x in invoices() if x["c"] == client and x["s"] in ("Offen", "Klärung")
    ]


if __name__ == "__main__":
    mcp.run(transport="stdio")
