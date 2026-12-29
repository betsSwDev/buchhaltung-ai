from fastmcp import FastMCP
from db import invoices

mcp = FastMCP("Buchhaltung A2 – Testdaten")


@mcp.tool
def list_clients() -> list[str]:
    """Mandanten der lokalen Testkanzlei lesen."""
    return sorted({x["c"] for x in invoices()})


@mcp.tool
def open_invoices(client: str) -> list[dict]:
    """Offene Testbelege eines genau angegebenen Mandanten lesen."""
    return [
        x for x in invoices() if x["c"] == client and x["s"] in ("Offen", "Klärung")
    ]


if __name__ == "__main__":
    mcp.run(transport="stdio")
