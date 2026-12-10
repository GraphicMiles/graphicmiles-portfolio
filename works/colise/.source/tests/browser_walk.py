"""Acceptance tests for the shipped single file. No teleports or clock substitution.
python tests/browser_walk.py --case viewer --browser /path/to/chrome --evidence /tmp/ink-qa
Other cases: portable (GPU disabled), desktop, loss, ticket, ticket-portable, ticket-desktop, controls.
Playwright for Python required.
"""

import argparse
import contextlib
import json
import math
import statistics
import threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright
from polish_checks import controls
from ticket_route import phone_ticket, desktop_ticket, touch_button

ROOT = Path(__file__).resolve().parents[1]
FRAME = """<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src 'none'; frame-src 'self' about:; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; font-src data:; connect-src 'none'"><style>*{margin:0}iframe{position:fixed;inset:0;border:0;width:100%;height:100%}</style><iframe name="world-preview" sandbox="allow-scripts"></iframe>"""


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextlib.contextmanager
def hosted():
    with ThreadingHTTPServer(
        ("127.0.0.1", 0), partial(Quiet, directory=ROOT.parent)
    ) as srv:
        thread = threading.Thread(target=srv.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{srv.server_port}/{ROOT.name}/"
        finally:
            srv.shutdown()


def screenshot(page, path, name):
    if path:
        page.screenshot(path=path / f"{name}.jpg", type="jpeg", quality=88)


def game(page):
    return page.evaluate("coliseInspection()")


def wait(page, expr, ms=40000):
    # Playwright's wait_for_function uses string eval inside the page. Don't
    # loosen the viewer CSP: run a literal predicate with a bounded DOM wait.
    page.evaluate(
        """() => new Promise((ok,no) => {const end=performance.now()+"""
        + str(ms)
        + """;
      function check(){if("""
        + expr
        + """){ok(true);return;}if(performance.now()>end){no(new Error('Condition not reached: '+"""
        + json.dumps(expr)
        + """));return;}setTimeout(check,45);}check();})"""
    )


def track(f):
    f.evaluate(
        """()=>{window.seen=[document.querySelector('#location').textContent];new MutationObserver(()=>{const n=document.querySelector('#location').textContent;if(seen.at(-1)!==n)seen.push(n)}).observe(document.querySelector('#location'),{childList:true})}"""
    )


def real_key(page, key, expr, run=True):
    if run:
        page.keyboard.down("Shift")
    page.keyboard.down(key)
    try:
        wait(page, expr)
    finally:
        page.keyboard.up(key)
        if run:
            page.keyboard.up("Shift")
    return game(page)


def viewer(page, ctx, path, software, ticket=False):
    # The shipped HTML is unmodified, even for diagnostics. Opaque child origin,
    # allow-scripts only, no local storage assumptions, no sibling files or HTTP.
    ctx.set_offline(True)
    page.set_content(FRAME)
    page.locator("iframe").evaluate(
        "(el,html)=>el.srcdoc=html", (ROOT / "index.html").read_text()
    )
    f = page.frame(name="world-preview")
    f.locator("body[data-state=ready]").wait_for(timeout=18000)
    assert (
        f.evaluate("window.origin") == "null"
        and f.evaluate("typeof window.coliseInspection") == "undefined"
    )
    expected = "canvas" if software else "webgl"
    assert f.locator("body").get_attribute("data-renderer") == expected
    assert (
        not f.locator("#menu").is_visible()
        and f.locator("body").get_attribute("data-mode") == "walk"
    )
    assert f.locator("#metres").inner_text() == "45" and f.locator("#pad").is_visible()
    f.evaluate("document.fonts.ready")
    screenshot(page, path, "isolated-spawn-" + expected)
    # The isolated child has its own compositor viewport (the outer display
    # can be DPR 2 while the opaque child reports DPR 1). Send CSS coordinates
    # to THAT viewport; parent CDP coordinates can be halved after screenshots.
    cdp = ctx.new_cdp_session(f)

    def points(event, *pts):
        cdp.send(
            "Input.dispatchTouchEvent",
            {
                "type": event,
                "touchPoints": [
                    {"x": x, "y": y, "id": i, "radiusX": 4, "radiusY": 4}
                    for i, x, y in pts
                ],
            },
        )

    # Deliver the first gesture after both compositor surfaces have presented.
    # Record actual event delivery so a host-frame routing failure is diagnosable.
    page.bring_to_front()
    for surface in (page, f):
        surface.evaluate(
            "() => new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))"
        )
    f.evaluate(
        """()=>{window.touches=[];for(const type of ['pointerdown','pointerup','pointercancel','lostpointercapture','blur'])addEventListener(type,e=>{touches.push([type,e.target?.id||'',e.clientX,e.clientY])},true)}"""
    )
    track(f)
    box = f.locator("#pad").bounding_box()
    x = box["x"] + box["width"] / 2
    y = box["y"] + box["height"] / 2
    radius = box["width"] * 0.35
    if ticket:
        return phone_ticket(
            page, f, path, expected, points, x, y, radius, wait, screenshot
        )
    front = (1, x, y - radius)
    back = (1, x, y + radius)
    points("touchStart", front)
    wait(f, "window.touches.some(e=>e[0]==='pointerdown' && e[1]==='pad')", 4000)
    wait(f, "+document.querySelector('#metres').textContent<38")
    points("touchStart", front, (2, 229, 367))
    points("touchMove", front, (2, 245, 359))
    n = int(f.locator("#metres").inner_text())
    wait(f, f"+document.querySelector('#metres').textContent<{n - 1}")
    points("touchMove", front, (2, 229, 367))
    points("touchEnd")
    points("touchStart", front)
    wait(
        f,
        "document.querySelector('#location').textContent==='Vaulted passage' && +document.querySelector('#metres').textContent<31",
    )
    points("touchEnd")
    stopped = f.locator("#metres").inner_text()
    screenshot(page, path, "isolated-passage-" + expected)
    touch_button(f, points, "#pause")
    f.locator("#menu[open]").wait_for()
    page.keyboard.down("w")
    page.wait_for_timeout(250)
    page.keyboard.up("w")
    assert f.locator("#metres").text_content() == stopped
    f.locator("#speed").focus()
    page.keyboard.press("ArrowRight")
    assert f.locator("#speedValue").inner_text() == "1.05×"
    touch_button(f, points, "#menuOrbit")
    touch_button(f, points, "#resume")
    assert f.locator("body").get_attribute("data-mode") == "survey"
    assert f.locator("#zoomIn").is_visible()
    points("touchStart", (1, 125, 395), (2, 240, 395))
    points("touchMove", (1, 100, 395), (2, 267, 395))
    points("touchEnd")
    touch_button(f, points, "#walkSlot")
    assert f.locator("body").get_attribute("data-mode") == "walk"
    assert f.locator("#metres").inner_text() == stopped
    points("touchStart", front)
    wait(f, "document.querySelector('#location').textContent==='Arena floor'")
    points("touchEnd")
    screenshot(page, path, "isolated-sand-" + expected)
    points("touchStart", back)
    wait(
        f,
        "document.querySelector('#nub').style.transform.startsWith('translate')",
        4000,
    )
    wait(f, "document.querySelector('#goal').textContent==='Sand route complete'")
    points("touchEnd")
    assert f.locator("#location").inner_text() == "South approach"
    seen = f.evaluate("window.seen")
    assert all(
        z in seen for z in ["Lower arcade", "Vaulted passage", "Arena floor"]
    ) and seen[-3:] == ["Vaulted passage", "Lower arcade", "South approach"], seen
    for w, h in [(844, 390), (320, 568)]:
        page.set_viewport_size({"width": w, "height": h})
        wait(f, f"innerWidth==={w}&&innerHeight==={h}")
        assert f.evaluate(
            "document.documentElement.scrollWidth===innerWidth && document.documentElement.scrollHeight===innerHeight"
        )
        for name in ["#pause", "#jump", "#pad"]:
            r = f.locator(name).bounding_box()
            assert (
                r
                and r["x"] >= 0
                and r["y"] >= 0
                and r["x"] + r["width"] <= w
                and r["y"] + r["height"] <= h
            )
        if w == 844:
            touch_button(f, points, "#pause")
            touch_button(f, points, "#resume")
    return {
        "sandbox": "allow-scripts",
        "origin": "null",
        "offline": True,
        "renderer": expected,
        "start": "on foot, 45 m to arch XII",
        "visited": seen,
        "fit": ["390×844", "844×390", "320×568"],
        "modeResumeKeptMetres": stopped,
    }


def desktop(page, url, path):
    page.goto(url + "?inspect")
    page.locator("body[data-state=ready]").wait_for()
    s = game(page)
    assert (
        s["renderer"] == "WebGL ink" and s["ready"] == "ready" and s["mode"] == "walk"
    )
    assert s["calls"] <= 32 and s["worldTriangles"] <= 160000
    n = s["renderedFrames"]
    page.wait_for_timeout(350)
    assert game(page)["renderedFrames"] == n
    nav = page.evaluate("performance.getEntriesByType('navigation')[0].decodedBodySize")
    assert nav == (ROOT / "index.html").stat().st_size and nav <= 1600000
    page.locator("#world").focus()
    page.keyboard.press("2")
    wait(page, "coliseInspection().mode==='survey'")
    base = game(page)
    page.mouse.move(310, 125)
    page.mouse.down()
    page.mouse.move(378, 140, steps=4)
    page.mouse.up()
    assert abs(game(page)["azimuth"] - base["azimuth"]) > 0.2
    page.mouse.wheel(0, -160)
    wait(page, "coliseInspection().zoom>1.12")
    page.locator("#zoomOut").click()
    page.keyboard.press("r")
    wait(page, "coliseInspection().zoom===1")
    count = len(game(page)["rawIntervals"])
    page.keyboard.down("ArrowRight")
    wait(page, f"coliseInspection().rawIntervals.length>={count + 30}", 45000)
    in_motion = game(page)
    page.keyboard.up("ArrowRight")
    sample = game(page)["rawIntervals"][count : count + 30]
    page.keyboard.press("1")
    wait(page, "coliseInspection().mode==='walk'")
    track(page)
    wp = [real_key(page, "w", "coliseInspection().body.z<56")["body"]]
    wp.append(real_key(page, "d", "coliseInspection().body.x>1.786")["body"])
    assert wp[-1]["x"] <= 1.791
    real_key(page, "a", "coliseInspection().body.x<.13", False)
    wp.append(real_key(page, "w", "coliseInspection().body.z<19")["body"])
    assert game(page)["location"] == "Arena floor"
    # Physically turn around; no camera preset/reset is used on the route.
    page.mouse.move(20, 220)
    page.mouse.down()
    page.mouse.move(20 + math.pi / 0.0042, 220, steps=12)
    page.mouse.up()
    assert abs(abs(game(page)["body"]["yaw"]) - math.pi) < 0.02
    screenshot(page, path, "return-opening")
    wp.append(real_key(page, "w", "coliseInspection().body.z>85")["body"])
    assert game(page)["location"] == "Exterior approach"
    page.keyboard.press("Space")
    wait(page, "coliseInspection().body.y>.2")
    wait(page, "coliseInspection().body.grounded")
    b = game(page)["body"]
    page.keyboard.press("c")
    page.keyboard.press("c")
    assert game(page)["body"] == b
    page.keyboard.press("Escape")
    assert page.locator("#menu").is_visible()
    page.locator("#reset").click()
    wait(page, "coliseInspection().body.z===122")
    assert not page.locator("#menu").is_visible()
    return {
        "default": s,
        "bytes": nav,
        "idle": n,
        "medianMs": statistics.median(sample),
        "p95Ms": sorted(sample)[math.ceil(len(sample) * 0.95) - 1],
        "sampleSize": len(sample),
        "rawMs": sample,
        "lastMovingTarget": [in_motion["width"], in_motion["height"]],
        "lastMotionScale": in_motion["motionScale"],
        "visited": page.evaluate("seen"),
        "waypoints": wp,
    }


def loss(page, url, path):
    page.goto(url + "?inspect")
    page.locator("body[data-state=ready]").wait_for()
    before = real_key(page, "w", "coliseInspection().body.z<118", False)["body"]
    page.evaluate(
        "document.querySelector('#gpu').getContext('webgl2').getExtension('WEBGL_lose_context').loseContext()"
    )
    wait(
        page,
        "coliseInspection().renderer==='Canvas ink' && !document.querySelector('#cpu').hidden",
    )
    assert game(page)["body"] == before
    after = real_key(page, "w", f"coliseInspection().body.z<{before['z'] - 3}")["body"]
    assert after["z"] < before["z"]
    screenshot(page, path, "context-fallback")
    return {
        "reason": game(page)["fallbackReason"],
        "retained": before,
        "continued": after,
        "reloaded": False,
    }


def main():
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument(
        "--case",
        choices=[
            "viewer",
            "portable",
            "desktop",
            "loss",
            "ticket",
            "ticket-portable",
            "ticket-desktop",
            "controls",
        ],
        required=True,
    )
    ap.add_argument("--browser")
    ap.add_argument("--evidence", type=Path)
    cfg = ap.parse_args()
    path = cfg.evidence
    if path:
        path.mkdir(exist_ok=True, parents=True)
    with sync_playwright() as p, hosted() as url:
        args = [
            "--no-sandbox",
            "--disable-dev-shm-usage",
            "--disable-background-networking",
        ]
        args += (
            ["--disable-gpu", "--disable-webgl"]
            if cfg.case in ("portable", "ticket-portable")
            else ["--use-angle=swiftshader", "--enable-unsafe-swiftshader"]
        )
        browser = p.chromium.launch(executable_path=cfg.browser, args=args)
        phone = cfg.case in ["viewer", "portable", "ticket", "ticket-portable"]
        touch_device = phone or cfg.case == "controls"
        ctx = browser.new_context(
            viewport={
                "width": 390 if touch_device else 800,
                "height": 844 if touch_device else 450,
            },
            has_touch=touch_device,
            is_mobile=touch_device,
            device_scale_factor=2 if phone else 1,
        )
        net = []
        errors = []
        warnings = []

        def request(route):
            if urlparse(route.request.url).scheme not in ("http", "https"):
                return route.continue_()
            net.append(route.request.url)
            if phone or not route.request.url.startswith(url):
                route.abort()
            else:
                route.continue_()

        ctx.route("**/*", request)
        page = ctx.new_page()
        page.set_default_timeout(12000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda m: warnings.append([m.type, m.text])
            if m.type in ["warning", "error"]
            else None,
        )
        try:
            results = (
                viewer(
                    page,
                    ctx,
                    path,
                    cfg.case in ("portable", "ticket-portable"),
                    cfg.case.startswith("ticket"),
                )
                if phone
                else desktop(page, url, path)
                if cfg.case == "desktop"
                else desktop_ticket(
                    page, url, path, wait, game, real_key, track, screenshot
                )
                if cfg.case == "ticket-desktop"
                else controls(page, ctx, url, path, wait, game, screenshot)
                if cfg.case == "controls"
                else loss(page, url, path)
            )
            assert not errors and not warnings, (errors, warnings)
            assert net == ([] if phone else [url + "?inspect"]), net
            results.update(
                browser=browser.version,
                httpRequests=net,
                pageErrors=errors,
                console=warnings,
            )
            print(json.dumps(results, indent=2))
            if path:
                (path / (cfg.case + ".json")).write_text(json.dumps(results, indent=2))
        except Exception:
            if phone and page.frame(name="world-preview"):
                print(
                    "Gesture trace:",
                    page.frame(name="world-preview").evaluate(
                        "({events:window.touches,nub:document.querySelector('#nub')?.style.transform,state:document.body.dataset.state,metres:document.querySelector('#metres')?.textContent,focus:document.hasFocus()})"
                    ),
                    flush=True,
                )
            screenshot(page, path, "failed-" + cfg.case)
            print("Console:", errors, warnings, net, flush=True)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    main()
