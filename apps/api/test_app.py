import os, asyncio
from fastapi.testclient import TestClient
from main import app
from fastmcp import Client
from tools import mcp
from db import engine
from sqlalchemy import text


def test_local():
    assert engine.url.database.endswith("_test")
    with TestClient(app) as c:
        path = "/api/v1/workspace"
        assert c.get(path).status_code == 401
        c.headers["Authorization"] = "Bearer " + os.environ["API_TOKEN"]

        def post(i, action, revision, **extra):
            return c.post(
                "/api/v1/invoices/" + str(i),
                json=dict(action=action, revision=revision, **extra),
            )

        assert post(0, "approve", 0).status_code == 409
        x = c.get(path).json()["rows"][1]
        assert post(1, "approve", x["revision"]).status_code == 200
        assert post(1, "approve", x["revision"]).status_code == 409
        assert post(1, "edit", x["revision"] + 1, account="1234").json()["s"] == "Offen"
        assert post(1, "approve", x["revision"] + 2, cents=1).status_code == 422
        assert c.get(path).json()["audit"]

        async def verify():
            async with Client(mcp) as client:
                assert len(await client.list_tools()) == 2
                assert (
                    await client.call_tool("open_invoices", {"client": x["c"]})
                ).data

        asyncio.run(verify())
