import os
from playwright.sync_api import sync_playwright

with sync_playwright() as p:
    b = p.chromium.launch(executable_path=os.getenv("CHROMIUM"), args=["--no-sandbox"])
    t = b.new_page()
    t.set_default_timeout(10000)
    t.on("pageerror", lambda e: print(e))
    for f in [os.getenv("WEB_URL", "http://127.0.0.1:3000")]:
        t.goto(f, wait_until="networkidle")
        t.get_by_role("button", name="Mit Microsoft anmelden").wait_for()
        assert not t.locator("nav").count()
        assert "Nordlicht GmbH" not in t.locator("body").inner_text()
        assert t.request.get(f + "/api/v1/workspace").status == 403
        print("Anmeldeansicht OK")
