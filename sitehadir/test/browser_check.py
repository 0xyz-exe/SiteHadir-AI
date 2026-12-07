"""Optional browser smoke test: requires Python playwright and Chromium."""
import os, subprocess, tempfile, time, urllib.request
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
root=Path(__file__).resolve().parents[1]
with tempfile.TemporaryDirectory() as d:
    env={**os.environ,"PORT":"39147","DB_PATH":str(Path(d)/"test.sqlite")}
    p=subprocess.Popen(["node",os.path.join("src","server.mjs")],cwd=root,env=env)
    try:
        base="http://127.0.0.1:39147"
        for _ in range(30):
            try:
                urllib.request.urlopen(base).close()
                break
            except OSError:
                time.sleep(.2)
        with sync_playwright() as pw:
            executable=os.environ.get("CHROMIUM_PATH")
            browser=pw.chromium.launch(headless=True,**({"executable_path":executable} if executable else {}))
            page=browser.new_page(viewport={"width":1440,"height":1080})
            errors=[]
            page.on("pageerror",lambda error:errors.append(str(error)))
            page.goto(base)
            expect(page.locator("#total")).to_have_text("6")
            page.locator("#employee").select_option("OS-001")
            expect(page.locator("#check-out")).to_be_disabled()
            page.locator("#check-in").click()
            expect(page.locator("#message")).to_contain_text("Absen masuk berhasil")
            expect(page.locator("#check-in")).to_be_disabled()
            page.locator("#check-out").click()
            expect(page.locator("#message")).to_contain_text("Absen pulang berhasil")
            expect(page.locator("#check-out")).to_be_disabled()
            page.locator("#employee").select_option("OS-004")
            page.locator("#check-in").click()
            expect(page.locator("#message")).to_contain_text("Absen masuk berhasil")
            expect(page.locator("#record-count")).to_have_text("2 catatan")
            page.locator("#site").select_option("Site B")
            page.get_by_role("button",name="Terapkan filter").click()
            expect(page.locator("#record-count")).to_have_text("1 catatan")
            expect(page.locator("#records")).to_contain_text("Dewi Lestari")
            page.get_by_role("button",name="Semua tanggal").click()
            expect(page.locator("#record-count")).to_have_text("2 catatan")
            page.reload()
            expect(page.locator("#present")).to_have_text("2")
            expect(page.locator("#gone")).to_have_text("1")
            expect(page.locator("#record-count")).to_have_text("2 catatan")
            page.screenshot(path=str(root/"docs"/"desktop.png"),full_page=True)
            page.set_viewport_size({"width":375,"height":812})
            expect(page.locator("#employee")).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth"),"Unexpected page overflow"
            page.locator("#employee").select_option("OS-002")
            page.locator("#check-in").click()
            expect(page.locator("#message")).to_contain_text("Absen masuk berhasil")
            expect(page.locator("#present")).to_have_text("3")
            page.screenshot(path=str(root/"docs"/"mobile.png"),full_page=True)
            assert not errors, errors
            browser.close()
            print("PASS: desktop/mobile check-in/out, filters, reload, no page overflow or JS errors.")
    finally:
        p.terminate(); p.wait(timeout=10)
