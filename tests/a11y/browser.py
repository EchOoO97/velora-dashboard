"""Local synthetic flows only. Run after npm ci --prefix tests/a11y."""
from pathlib import Path
from urllib.parse import urlsplit
import os
import re
from shutil import which
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[2]
ORIGIN = "https://velora-qa.invalid"
AXE = ROOT / "tests/a11y/node_modules/axe-core/axe.min.js"
ROUTES = {
    "register.html": "tests/enrollment-fixture.js",
    "card.html": "tests/member-card.fixture.js",
    "velora-cashier-pos.html": "tests/cashier-fixture.js",
}
STATIC = {"velora-ui.css", "assets/enrollment.js", "assets/member-card.js"}
MIME = {".js": "application/javascript", ".css": "text/css", ".html": "text/html"}


def serve(route):
    url = urlsplit(route.request.url)
    name = url.path.lstrip("/")
    if url.scheme != "https" or url.netloc != "velora-qa.invalid" or name not in STATIC | ROUTES.keys():
        return route.abort()
    file = ROOT / name
    body = file.read_text(encoding="utf-8")
    if name in ROUTES:
        body = re.sub(r'<script[^>]*src="https:[^>]*></script>', '', body)
        body = re.sub(r'<link[^>]+fonts\.(?:googleapis|gstatic)[^>]*>', '', body)
    route.fulfill(body=body, content_type=MIME[file.suffix] + "; charset=utf-8")


def scan(page, label):
    page.add_script_tag(path=str(AXE))
    issues = page.evaluate("""async () => {
      const result = await axe.run(document, {runOnly:{type:'tag',values:['wcag2a','wcag2aa','wcag21a','wcag21aa','wcag22aa']}});
      return result.violations.map(v=>[v.id,v.nodes.map(n=>n.target.join(' '))]);
    }""")
    print(label, issues or "PASS", flush=True)
    return len(issues)


def check(browser, name, query, width, selector):
    page = browser.new_page(viewport={"width":width, "height":844}, service_workers="block")
    try:
        page.route("**/*", serve)
        page.add_init_script(path=str(ROOT / ROUTES[name]))
        page.goto(ORIGIN + "/" + name + query)
        page.locator(selector).first.wait_for(state="visible",timeout=10000)
        label = f"{name} {width} {'en' if 'lang=en' in query else 'ar'} {selector}"
        failures = scan(page, label)
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth + 1"), label
        if name == "card.html":
            page.locator("#showMemberQR").press("Enter")
            page.locator("#scanDialog[open]").wait_for()
            assert page.evaluate("document.activeElement.id") == "closeScan"
            failures += scan(page, label + " dialog")
            page.keyboard.press("Escape")
            page.locator("#scanDialog").wait_for(state="hidden")
            assert page.evaluate("document.activeElement.id") == "showMemberQR"
        elif name == "register.html":
            page.locator("#submit").press("Enter")
            page.locator("#fieldError").wait_for()
            assert page.evaluate("document.activeElement.id") == "fullName"
            failures += scan(page, label + " validation")
        elif selector == "#veloraLoginBtn":
            page.wait_for_function("window.__cashierQA.authCalls.includes('getSession')")
            address = page.get_by_label("البريد الإلكتروني", exact=True)
            address.fill("invalid")
            address.press("Enter")
            assert address.get_attribute("aria-invalid") == "true"
            assert page.evaluate("!window.__cashierQA.authCalls.includes('signInWithPassword')")
            address.fill("cashier@example.invalid")
            page.keyboard.press("Tab")
            assert page.evaluate("document.activeElement.id") == "veloraPassword"
            page.keyboard.type("synthetic-test")
            page.keyboard.press("Enter")
            page.locator(".wrap:not([inert])").wait_for(timeout=8000)
            assert page.evaluate("window.__cashierQA.authCalls.filter(x=>x==='signInWithPassword').length===1")
            assert page.evaluate("document.activeElement.matches('.wrap .brand')")
        else:
            page.locator("#manualInvoice").press("Enter")
            page.locator("#invoiceNumber").wait_for(timeout=5000)
            failures += scan(page, label + " invoice")
        return failures
    finally:
        page.close()


with sync_playwright() as runner:
    browser = runner.chromium.launch(executable_path=os.getenv("CHROME_BIN") or which("google-chrome") or which("chromium"))
    errors = 0
    for width in [320, 390, 820, 1440]:
        for lang in ["ar", "en"]:
            errors += check(browser, "register.html", "?store=qa-coffee&lang="+lang, width, "body[data-enrollment-state=ready]")
            errors += check(browser, "card.html", "?lang="+lang+"#token="+"a"*32, width, "#card")
        errors += check(browser, "velora-cashier-pos.html", "?qa-case=initial-absent-session", width, "#veloraLoginBtn")
        errors += check(browser, "velora-cashier-pos.html", "?qa-case=journey", width, ".wrap")
    browser.close()
    assert not errors, f"{errors} accessibility rule failures"
