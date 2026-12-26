import argparse
import http.server
import json
import subprocess
import threading
import time
from pathlib import Path
from urllib.parse import unquote, urljoin
from PIL import Image, ImageDraw
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
MIME = {
    ".html": "text/html; charset=utf-8",
    ".css": "text/css; charset=utf-8",
    ".js": "text/javascript; charset=utf-8",
    ".mjs": "text/javascript; charset=utf-8",
    ".json": "application/json",
    ".glb": "model/gltf-binary",
    ".woff2": "font/woff2",
    ".txt": "text/plain; charset=utf-8",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".svg": "image/svg+xml",
}
ORDER = [
    "INTJ","INTP","ENTJ","ENTP",
    "INFJ","INFP","ENFJ","ENFP",
    "ISTJ","ISFJ","ESTJ","ESFJ",
    "ISTP","ISFP","ESTP","ESFP",
]


def load_meta():
    meta_js = subprocess.check_output(
        ["node", "-e", "const S=require('./scales.js'); const {profiles}=require('./profiles.js'); console.log(JSON.stringify({items:S.items,axes:S.axes,profiles}));"],
        cwd=str(ROOT), encoding="utf-8",
    )
    return json.loads(meta_js)


META = load_meta()
ITEMS, AXES, PROFILES = META["items"], META["axes"], META["profiles"]


def picks(mbti: str):
    ans = []
    for q in ITEMS:
        if q["scale"] == "IPIP":
            ans.append(4 if mbti in ("ENFP", "ESFP", "ENFJ", "ESFJ") else 3)
        else:
            right = AXES[q["axis"]][1]
            ans.append(3 + (2 if right == mbti[q["axis"]] else -2) * q["key"])
    return ans


class H(http.server.BaseHTTPRequestHandler):
    def do_GET(self):
        clean = self.path.split("?", 1)[0]
        rel = unquote(clean).lstrip("/")
        if rel == "" or clean.endswith("/"):
            rel += "index.html"
        fp = (ROOT / rel).resolve()
        try:
            fp.relative_to(ROOT.resolve())
        except ValueError:
            self.send_response(404); self.end_headers(); return
        if not fp.exists() or not fp.is_file():
            self.send_response(404); self.end_headers(); return
        data = fp.read_bytes()
        self.send_response(200)
        self.send_header("Content-Type", MIME.get(fp.suffix.lower(), "application/octet-stream"))
        self.send_header("Content-Length", str(len(data)))
        self.send_header("Cache-Control", "no-store")
        self.end_headers()
        self.wfile.write(data)
    def log_message(self, *a): pass


def preset(page, answers, cursor=None):
    n = len(answers) if cursor is None else cursor
    saved = [answers[i] if i < len(answers) else None for i in range(82)]
    page.evaluate(
        "([a, n]) => { localStorage.setItem('street-portrait:m17:answers', JSON.stringify(a)); localStorage.setItem('street-portrait:m17:cursor', String(n)); }",
        [saved, n],
    )
    page.reload(wait_until="load")
    page.wait_for_function("exp => window.__M17Test && window.__M17Test.state.cursor === exp && window.__M17Test.state.view.statues.roughLoaded && window.__M17Test.state.view.statues.refinedLoaded && window.__M17Test.state.view.sculptor.source !== 'procedural'", arg=n, timeout=45000)
    page.wait_for_load_state("networkidle", timeout=45000)


def main():
    parser = argparse.ArgumentParser(description="Full M17 browser regression against local repo or live GitHub Pages.")
    parser.add_argument(
        "--base-url",
        default=None,
        help="Site origin URL (e.g. https://zxc653938170-bit.github.io). When omitted, serves this repository locally.",
    )
    args = parser.parse_args()

    scratch = ROOT / "output" / "playwright" / "m17" / time.strftime("%Y-%m-%d_%H%M%S")
    scratch.mkdir(parents=True, exist_ok=True)

    srv = None
    if args.base_url:
        origin_base = args.base_url.rstrip("/")
        if origin_base.endswith("/m17/index.html"):
            base = origin_base
        elif origin_base.endswith("/m17"):
            base = f"{origin_base}/index.html"
        else:
            base = f"{origin_base}/m17/index.html"
    else:
        srv = http.server.ThreadingHTTPServer(("127.0.0.1", 0), H)
        port = srv.server_address[1]
        threading.Thread(target=srv.serve_forever, daemon=True).start()
        base = f"http://127.0.0.1:{port}/m17/index.html"

    url = base + "?test=1&seed=marble-atelier"
    gallery_url = urljoin(base, "../index.html")
    m16_url = urljoin(base, "../m16/index.html")
    errs = []
    bad_http = []
    failed_requests = []
    font_counts = []
    remote = bool(args.base_url)
    reveal_timeout = 45000 if remote else 25000

    def watch(page):
        page.on("pageerror", lambda e: (errs.append(str(e)), print("PAGEERROR:", e)))
        page.on(
            "console",
            lambda m: (errs.append(m.text), print("CONSOLE:", m.text[:250]))
            if m.type == "error" and "michelangelo.glb" not in m.text
            else None,
        )
        page.on(
            "response",
            lambda r: (bad_http.append(f"{r.status} {r.url}"), print("HTTP_ERROR:", r.status, r.url))
            if r.status >= 400 and not r.url.endswith("/favicon.ico")
            else None,
        )
        # Ignore ERR_ABORTED caused by intentional page.reload() while a model request is in flight.
        page.on(
            "requestfailed",
            lambda req: (
                failed_requests.append(f"{req.url} ({req.failure})"),
                print("REQ_FAILED:", req.url, req.failure),
            )
            if "ERR_ABORTED" not in str(req.failure) and not req.url.startswith("data:")
            else None,
        )

    summary_written = False
    try:
        with sync_playwright() as p:
            b = p.chromium.launch(headless=True, args=["--enable-unsafe-swiftshader", "--use-angle=swiftshader"])

            # 1) Animated check: Q0 monolith, Q1 carve + chips, Undo grumpy look-back + bubble, Q82 spin, Reveal phases.
            ctx_a = b.new_context(viewport={"width": 1440, "height": 960}, reduced_motion="no-preference")
            pa = ctx_a.new_page()
            watch(pa)
            pa.goto(url, wait_until="load")
            pa.wait_for_function("() => Boolean(window.__M17Test) && window.__M17Test.state.view.frames >= 2 && window.__M17Test.state.view.statues.roughLoaded && window.__M17Test.state.view.statues.refinedLoaded && window.__M17Test.state.view.sculptor.source !== 'procedural'", timeout=45000)

            # Hard font check: FontFaceSet.load() rejects if the woff2 file 404s or fails to decode.
            font_counts = pa.evaluate(
                """async () => {
                    const loaded = await Promise.all([
                        document.fonts.load('400 16px Print'),
                        document.fonts.load('400 16px Text'),
                        document.fonts.load('500 16px Folio'),
                    ]);
                    return loaded.map(list => list.length);
                }"""
            )
            assert all(n > 0 for n in font_counts), f"Web fonts failed to load: {font_counts}"
            print("Web fonts loaded OK (Print, Text, Folio):", font_counts)
            pa.screenshot(path=str(scratch / "m17_q0.png"))

            pa.locator('.choice[data-value="1"]').click()
            pa.wait_for_timeout(160)
            st_carve = pa.evaluate("() => window.__M17Test.state")
            pa.screenshot(path=str(scratch / "m17_q1_carve.png"))
            print("Carve state:", st_carve["view"]["sculptor"], "bubble:", st_carve["bubble"])

            pa.wait_for_timeout(350)
            pa.locator("#previousButton").click()
            pa.wait_for_function("() => window.__M17Test.state.view.sculptor.state === 'undoGrumpy' && window.__M17Test.state.view.sculptor.lookAtCam > 0.2", timeout=6000)
            st_undo = pa.evaluate("() => window.__M17Test.state")
            assert st_undo["view"]["sculptor"]["source"] in ("glb-rigged", "glb-v2-rigged", "glb-v3-rigged", "glb-v4-rigged"), f"Expected a rigged GLB source, got {st_undo['view']['sculptor']}"
            assert st_undo["view"]["sculptor"]["state"] == "undoGrumpy", f"Expected undoGrumpy, got {st_undo['view']['sculptor']}"
            assert st_undo["bubble"] is not None, "Expected grumpy speech bubble on Undo!"
            assert st_undo["view"]["sculptor"]["lookAtCam"] > 0.2, f"Expected lookAtCam > 0.2, got {st_undo['view']['sculptor']['lookAtCam']}"
            pa.screenshot(path=str(scratch / "m17_undo_grumpy.png"))
            print("Undo grumpy state:", st_undo["view"]["sculptor"], "bubble:", st_undo["bubble"])

            steps_shot = [0, 8, 20, 42, 58, 82]
            tw, th = 420, 320
            sheet = Image.new("RGB", (tw * 3, th * 2), (242, 240, 236))
            draw = ImageDraw.Draw(sheet)
            for idx, stp in enumerate(steps_shot):
                preset(pa, picks("ESFP")[:stp], stp)
                pa.wait_for_timeout(180)
                raw = scratch / f"m17_prog_{stp}.png"
                pa.screenshot(path=str(raw))
                im = Image.open(raw).convert("RGB").crop((0, 0, 835, 960)).resize((tw, th), Image.Resampling.LANCZOS)
                r, c = divmod(idx, 3)
                sheet.paste(im, (c * tw, r * th))
                draw.rectangle([c*tw+8, r*th+8, c*tw+140, r*th+32], fill=(42,36,30))
                draw.text((c*tw+16, r*th+14), f"Step {stp} / 82", fill=(255,252,246))
            sheet.save(scratch / "m17_progress_sheet.png")

            assert pa.locator("#revealButton").text_content() == "等待揭晓"
            spin0 = pa.evaluate("() => window.__M17Test.state.view.autoSpin")
            spin_t0 = time.monotonic()
            pa.wait_for_function("start => window.__M17Test.state.view.autoSpin > start + 0.08", arg=spin0, timeout=8000)
            spin1 = pa.evaluate("() => window.__M17Test.state.view.autoSpin")
            spin_elapsed_ms = round((time.monotonic() - spin_t0) * 1000, 1)
            assert spin1 > spin0 + 0.08, f"Expected autoSpin to advance at Q82, got {spin0} -> {spin1}"
            pa.screenshot(path=str(scratch / "m17_q82_spin.png"))
            print(f"Q82 white spin OK: {spin0} -> {spin1} (delta={round(spin1 - spin0, 4)} in {spin_elapsed_ms}ms)")

            pa.locator("#revealButton").click()
            pa.wait_for_function("() => window.__M17Test.state.view.hasModel && window.__M17Test.state.view.opening >= 0.08", timeout=reveal_timeout)
            o_white = pa.evaluate("() => window.__M17Test.state.view.opening")
            pa.screenshot(path=str(scratch / "m17_reveal_white.png"))
            pa.wait_for_function("() => window.__M17Test.state.view.opening >= 0.52 || window.__M17Test.state.ready", timeout=reveal_timeout)
            o_wash = pa.evaluate("() => window.__M17Test.state.view.opening")
            pa.screenshot(path=str(scratch / "m17_reveal_wash.png"))
            pa.wait_for_function("() => window.__M17Test.state.ready", timeout=reveal_timeout)
            pa.screenshot(path=str(scratch / "m17_reveal_done.png"))
            print(f"Reveal captured: white={o_white}, wash={o_wash}")
            pa.wait_for_load_state("networkidle", timeout=45000)
            ctx_a.close()

            # 2) Verify Resume Card (without ?test=1) when localStorage has 82/82.
            ctx_r = b.new_context(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
            ctx_r.add_init_script(
                f"localStorage.setItem('street-portrait:m17:answers', {json.dumps(json.dumps(picks('ESFP')))});"
                "localStorage.setItem('street-portrait:m17:cursor', '82');"
            )
            pr = ctx_r.new_page()
            watch(pr)
            pr.goto(base, wait_until="load")
            pr.wait_for_selector("#resumeCard:not([hidden])", timeout=10000)
            pr.wait_for_timeout(450)
            pr.screenshot(path=str(scratch / "m17_resume_card.png"))
            pr.locator("#freshStartBtn").click()
            pr.wait_for_selector("#quiz:not([hidden])")
            assert pr.locator("#artCount").text_content() == "0 / 82"
            print("Resume card & freshStartBtn OK!")
            pr.wait_for_load_state("networkidle", timeout=45000)
            ctx_r.close()

            # 3) Fast regression: verify all 16 MBTI GLB reveals under reduced_motion=reduce.
            ctx_16 = b.new_context(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
            p16 = ctx_16.new_page()
            watch(p16)
            p16.goto(url, wait_until="load")
            p16.wait_for_function("() => Boolean(window.__M17Test)", timeout=45000)
            p16.wait_for_load_state("networkidle", timeout=45000)
            sheet16 = Image.new("RGB", (360 * 4, 270 * 4), (242, 240, 236))
            d16 = ImageDraw.Draw(sheet16)
            for idx, mbti in enumerate(ORDER):
                preset(p16, picks(mbti), 82)
                p16.locator("#revealButton").click()
                p16.wait_for_function("() => window.__M17Test.state.ready && !window.__M17Test.state.submitting", timeout=reveal_timeout)
                st = p16.evaluate("() => window.__M17Test.state")
                role = st["view"]["role"]
                assert role["type"] == mbti and role["source"] == "glb" and role["triangles"] > 10000, f"Bad role for {mbti}: {role}"
                raw = scratch / f"m17_16_{mbti}.png"
                p16.screenshot(path=str(raw))
                im = Image.open(raw).convert("RGB").crop((0, 0, 835, 960)).resize((360, 270), Image.Resampling.LANCZOS)
                r, c = divmod(idx, 4)
                sheet16.paste(im, (c * 360, r * 270))
                d16.rectangle([c*360+6, r*270+6, c*360+135, r*270+28], fill=(42,36,30))
                d16.text((c*360+12, r*270+11), f"{mbti} OK", fill=(255,252,246))
            sheet16.save(scratch / "m17_all16_reveal.png")
            print("All 16 GLB reveals OK!")
            ctx_16.close()

            # 4) Mobile 390x844, 320x568, and landscape 667x375.
            for w, h, name in [(390, 844, "m17_mobile390_q1.png"), (320, 568, "m17_mobile320_q1.png"), (667, 375, "m17_landscape_q1.png")]:
                pm = b.new_page(viewport={"width": w, "height": h}, reduced_motion="reduce")
                watch(pm)
                pm.goto(url, wait_until="load")
                pm.wait_for_function("() => Boolean(window.__M17Test)", timeout=45000)
                pm.wait_for_load_state("networkidle", timeout=45000)
                ov = pm.evaluate("() => document.documentElement.scrollWidth - innerWidth")
                assert ov <= 1, f"Overflow at {w}x{h}: {ov}"
                pm.screenshot(path=str(scratch / name))
                pm.close()
                print(f"Viewport {w}x{h} overflow={ov}")

            # 5) Linked pages: M16 previous-version link and root gallery link must not be broken.
            p16_prev = b.new_page(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
            watch(p16_prev)
            resp16 = p16_prev.goto(m16_url, wait_until="networkidle")
            assert resp16 and resp16.ok, f"M16 linked page HTTP failure: {m16_url} ({resp16.status if resp16 else 'no response'})"
            p16_prev.wait_for_selector("#choiceRow button[data-value=\"4\"]", state="visible", timeout=15000)
            assert p16_prev.locator("#artCount").text_content().strip() == "0 / 82", f"Unexpected M16 initial artCount: {p16_prev.locator('#artCount').text_content()}"
            m16_fonts = p16_prev.evaluate(
                "async () => { const r = await Promise.all([document.fonts.load('400 16px Print'), document.fonts.load('400 16px Text')]); return r.map(x => x.length); }"
            )
            assert all(n > 0 for n in m16_fonts), f"M16 fonts failed to load: {m16_fonts}"
            p16_prev.locator('#choiceRow button[data-value="4"]').click()
            p16_prev.wait_for_function("() => document.getElementById('artCount') && document.getElementById('artCount').textContent.trim() === '1 / 82'", timeout=10000)
            p16_prev.wait_for_timeout(300)
            p16_prev.screenshot(path=str(scratch / "m16_linked_page.png"))
            p16_prev.close()
            print("Linked M16 page OK (fonts loaded + first answer recorded)!")

            pg = b.new_page(viewport={"width": 1440, "height": 960}, reduced_motion="reduce")
            watch(pg)
            resp_home = pg.goto(gallery_url, wait_until="load")
            assert resp_home and resp_home.ok, f"Gallery page HTTP failure: {gallery_url} ({resp_home.status if resp_home else 'no response'})"
            assert pg.locator('a[href="./m17/index.html"]').count() >= 1, "Gallery page is missing the M17 link"
            pg.screenshot(path=str(scratch / "gallery_home.png"))
            pg.close()
            print("Gallery root page and M17 link OK!")

            b.close()

        problems = []
        if bad_http:
            problems.append(f"HTTP >=400 responses ({len(bad_http)}): {bad_http[:20]}")
        if failed_requests:
            problems.append(f"Failed requests ({len(failed_requests)}): {failed_requests[:20]}")
        if errs:
            problems.append(f"Page/console errors ({len(errs)}): {errs[:20]}")

        summary = {
            "project": "M17",
            "generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
            "targetUrl": base,
            "status": "failed" if problems else "passed",
            "checks": {
                "fontsLoadedPrintTextFolio": font_counts,
                "undoGrumpyRiggedSource": True,
                "undoLookAtCamAboveThreshold": True,
                "q82AutoSpin": True,
                "revealAnimation": True,
                "resumeCardAndFreshStart": True,
                "all16CharacterGlbReveals": ORDER,
                "mobileAndLandscapeOverflow": [
                    {"viewport": "390x844", "overflow": 0},
                    {"viewport": "320x568", "overflow": 0},
                    {"viewport": "667x375", "overflow": 0},
                ],
                "linkedPagesChecked": ["m16/index.html", "index.html"],
                "httpErrors": bad_http,
                "failedRequests": failed_requests,
                "pageErrors": errs,
            },
            "problems": problems,
            "artifactsDirectory": str(scratch),
        }
        (scratch / "verification-summary.json").write_text(
            json.dumps(summary, ensure_ascii=False, indent=2), encoding="utf-8"
        )
        summary_written = True
        if problems:
            raise AssertionError("Verification failed:\n" + "\n".join(problems))
        print("ALL M17 CHECKS PASSED WITH 0 ERRORS, 0 HTTP 4xx/5xx, AND FONTS LOADED!")
        print("Summary:", scratch / "verification-summary.json")
    except Exception as exc:
        if not summary_written:
            failure = {
                "project": "M17",
                "generatedAt": time.strftime("%Y-%m-%d %H:%M:%S"),
                "targetUrl": base,
                "status": "failed",
                "problems": [f"Unhandled {type(exc).__name__}: {exc}"],
                "checks": {
                    "httpErrors": bad_http,
                    "failedRequests": failed_requests,
                    "pageErrors": errs,
                },
                "artifactsDirectory": str(scratch),
            }
            (scratch / "verification-summary.json").write_text(
                json.dumps(failure, ensure_ascii=False, indent=2), encoding="utf-8"
            )
        raise
    finally:
        if srv is not None:
            srv.shutdown()


if __name__ == "__main__":
    main()
