"""Run after npm ci --prefix tests/qr and Playwright 1.62.0 browser setup."""
import argparse
import json
import statistics
import re
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
ORIGIN = "https://velora-qa.invalid"
FILES = {
    "/qr.js": HERE / "node_modules/qrcodejs/qrcode.min.js",
    "/decode.js": HERE / "node_modules/jsqr/dist/jsQR.js",
    "/check.js": HERE / "check.js",
}
for name in ["register.html", "card.html", "velora-ui.css", "assets/member-card.js", "assets/enrollment.js"]:
    FILES["/" + name] = ROOT / name
MIME = {".html": "text/html", ".css": "text/css", ".js": "application/javascript"}


def serve(route):
    url = urlsplit(route.request.url)
    if url.scheme != "https" or url.netloc != "velora-qa.invalid" or url.path not in FILES:
        return route.abort()
    file = FILES[url.path]
    body = file.read_text(encoding="utf-8")
    if file.suffix == ".html":
        body = re.sub(r'<link[^>]+fonts\.(?:googleapis|gstatic)[^>]*>', '', body)
        body = body.replace("https://cdnjs.cloudflare.com/ajax/libs/qrcodejs/1.0.0/qrcode.min.js", "/qr.js")
        if url.path == "/card.html":
            body = body.replace('</body>', '<script defer src="/decode.js"></script><script defer src="/check.js"></script></body>')
    route.fulfill(body=body, content_type=MIME[file.suffix] + "; charset=utf-8")


def exercise(browser, width, lang):
    context = browser.new_context(viewport={"width": width, "height": 844}, service_workers="block")
    try:
        context.route("**/*", serve)
        preload = (HERE / "enroll-card.js").read_text(encoding="utf-8")
        context.add_init_script("window.__qaEnglish=" + json.dumps(lang == "en") + ";" + preload)
        page = context.new_page()
        prefix = "VELORA_QA_RESULT:"
        with page.expect_console_message(predicate=lambda msg: msg.text.startswith(prefix), timeout=25000) as event:
            page.goto(ORIGIN + "/register.html?store=qa-coffee")
        result = json.loads(event.value.text[len(prefix):])
        assert result["success"] and result["width"] == width, result["checks"]
        assert result["checks"] == ["enrollment_to_qr_refresh"]
        metrics = result["timings"]
        assert set(metrics) == {"cardReadyMs", "refreshMs", "decodeMs"}
        assert all(isinstance(n, int) and n >= 0 for n in metrics.values())
        return metrics
    finally:
        context.close()


def run(browser, samples):
    for size in [320, 390, 820, 1440]:
        for language in ["ar", "en"]:
            results = [exercise(browser, size, language) for _ in range(samples)]
            summary = {}
            for key in results[0]:
                values = [row[key] for row in results]
                summary[key] = {"median": statistics.median(values), "max": max(values)}
            print("PASS", browser.browser_type.name, size, language, "synthetic", samples,
                  "runs", json.dumps(summary, sort_keys=True), flush=True)


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--samples", type=int, choices=range(1, 11), default=1)
    parser.add_argument("engines", nargs="*")
    options = parser.parse_args()
    with sync_playwright() as runner:
        for engine in options.engines or ["firefox", "webkit"]:
            if engine not in {"chromium", "firefox", "webkit"}:
                parser.error("Choose chromium, firefox or webkit")
            browser = getattr(runner, engine).launch()
            try:
                run(browser, options.samples)
            finally:
                browser.close()
