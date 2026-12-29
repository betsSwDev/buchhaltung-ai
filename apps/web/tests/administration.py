"""Run only with an isolated, seeded AP1.1 fixture and an authenticated test manager."""

import os
from uuid import uuid4
from playwright.sync_api import sync_playwright, expect

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM"))
    page = browser.new_page(storage_state=os.getenv("TEST_STORAGE"))
    page.set_default_timeout(12000)
    page.on("pageerror", lambda e: print(e))
    page.on("dialog", lambda dialog: dialog.accept())
    page.goto(os.environ["WEB_URL"])

    def click(name):
        page.get_by_role("button", name=name, exact=True).click()

    click("Verwaltung")
    click("Benutzer hinzufügen")
    page.get_by_label("Anzeigename").fill("Testperson")
    page.get_by_label("Entra-Objekt-ID").fill(str(uuid4()))
    page.get_by_label("Rolle", exact=True).select_option("Buchhaltung")
    page.get_by_label("Kontieren").uncheck()
    click("Alle 400 auswählen")
    click("Speichern")
    page.get_by_text("Testperson", exact=True).click()
    expect(page.get_by_label("Kontieren")).not_to_be_checked()
    expect(page.get_by_text("Mandanten · 400 von 400")).to_be_visible()
    page.get_by_label("Zugang aktiv").uncheck()
    click("Speichern")
    expect(page.locator(".records em").filter(has_text="Gesperrt")).to_be_visible()
    click("Mandanten 400")
    page.get_by_label("Verzeichnis durchsuchen").fill("0441")
    page.get_by_text("Musterbetrieb 0441").click()
    page.get_by_label("Archiviert").check()
    click("Speichern")
    page.get_by_label("Filter", exact=True).select_option("Archiv")
    expect(page.locator(".records button")).to_have_count(1)
    page.set_viewport_size({"width": 390, "height": 844})
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    click("Rollen & Rechte")
    expect(page.get_by_text("Schreibrechte je Rolle")).to_be_visible()
    print("Verwaltung OK")
