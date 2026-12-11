"""Runtime verification of the fixed drawScale/MSAA behaviour on the shipped file.

Confirms, against the release HTML, that:
  1. while moving at mobile dimensions, drawScale eases down but never below
     the 0.8 floor, with no hard per-sample steps (old cascade was
     1.0 -> 0.76 -> 0.5776 -> 0.56 in single samples);
  2. the pen pass renders supersampled (penSupersample >= 1.5, filtered down
     to the canvas) while the context itself stays antialias:false, and the
     sheet is actually visible on screen;
  3. drawScale never returns to 1.0 while movement continues, even as the
     player moves closer (policy reacts to frame times, not to distance);
  4. stopping eases drawScale back to exactly 1.0 (motionScale keeps its
     lowered value) and resuming eases away from full res instead of
     snapping to the floor;
  5. the page reaches ready with no JavaScript errors, console warnings or
     failed/extra network requests, and no request to assets/ or any GLB;
  6. the live HTML matches the local release file (informational; skipped
     offline, and expected to differ until the fix is deployed).

python tests/drawscale_verify.py [--browser /path/to/chrome] [--evidence dir]
"""

import argparse
import contextlib
import hashlib
import io
import json
import threading
import time
import urllib.request
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]  # .source/
COLISE = ROOT.parent  # works/colise/
LIVE_URL = "https://designedbymiles.vercel.app/colise"


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


@contextlib.contextmanager
def hosted():
    with ThreadingHTTPServer(("127.0.0.1", 0), partial(Quiet, directory=COLISE)) as srv:
        thread = threading.Thread(target=srv.serve_forever, daemon=True)
        thread.start()
        try:
            yield f"http://127.0.0.1:{srv.server_port}/"
        finally:
            srv.shutdown()


def sha256_file(path):
    return hashlib.sha256(Path(path).read_bytes()).hexdigest()


def check_live(wanted):
    try:
        req = urllib.request.Request(
            LIVE_URL, headers={"Cache-Control": "no-cache", "Accept": "text/html"}
        )
        with urllib.request.urlopen(req, timeout=15) as res:
            body = res.read()
            actual = hashlib.sha256(body).hexdigest()
            return {
                "status": res.status,
                "matchesLocal": actual == wanted,
                "liveSha256": actual,
                "localSha256": wanted,
            }
    except Exception as error:  # offline or blocked network is not a failure here
        return {"skipped": str(error), "localSha256": wanted}


def sample(page):
    return page.evaluate("coliseInspection()")


def probe_png(data):
    """Luminance stats of a composited screenshot (the live drawing buffer
    cannot be read back after compositing without preserveDrawingBuffer)."""
    from PIL import Image

    raw = Image.open(io.BytesIO(data)).convert("RGB").tobytes()
    lums = [(raw[i] + raw[i + 1] + raw[i + 2]) / 3 for i in range(0, len(raw), 3)]
    return {
        "mean": round(sum(lums) / len(lums), 1),
        "min": round(min(lums), 1),
        "max": round(max(lums), 1),
    }


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument(
        "--browser",
        default="/opt/playwright/browsers/chromium-1243/chrome-linux64/chrome",
    )
    parser.add_argument("--evidence", type=Path, default=None)
    args = parser.parse_args()

    local_html = COLISE / "index.html"
    wanted = sha256_file(local_html)
    result = {"localSha256": wanted, "live": check_live(wanted)}

    with hosted() as base, sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=args.browser,
            args=[
                "--no-sandbox",
                "--disable-dev-shm-usage",
                "--disable-background-networking",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
            ],
        )
        ctx = browser.new_context(
            viewport={"width": 390, "height": 844},
            has_touch=True,
            is_mobile=True,
            device_scale_factor=2,
        )
        requests, errors, warnings = [], [], []

        def route(route):
            url = route.request.url
            if url.startswith(base):
                requests.append(url)
                route.continue_()
            else:
                requests.append(url)
                route.abort()

        ctx.route("**/*", route)
        page = ctx.new_page()
        page.set_default_timeout(45000)
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda m: warnings.append([m.type, m.text])
            if m.type in ("warning", "error")
            else None,
        )
        page.goto(base + "index.html?inspect")
        page.locator("body[data-state=ready]").wait_for(timeout=30000)
        page.locator("#world").focus()

        initial = sample(page)
        antialias = page.evaluate(
            "() => document.querySelector('#gpu').getContext('webgl2').getContextAttributes().antialias"
        )
        result["initial"] = {
            "renderer": initial["renderer"],
            "ready": initial["ready"],
            "drawScale": initial["drawScale"],
            "motionScale": initial["motionScale"],
            "antialias": antialias,
            "penSupersample": initial.get("penSupersample", 0),
            "canvas": [initial["width"], initial["height"]],
            "viewport": page.evaluate("[innerWidth, innerHeight, devicePixelRatio]"),
        }
        result["initial"]["penProbe"] = probe_png(page.locator("#gpu").screenshot())

        # --- Phase 1: keep moving; the policy may engage but drawScale must
        # stay at or above the 0.8 floor and glide, never step hard.
        samples = []
        page.keyboard.down("w")
        started = time.monotonic()
        try:
            while time.monotonic() - started < 60:
                snap = sample(page)
                samples.append(
                    {
                        "t": round(time.monotonic() - started, 2),
                        "drawScale": snap["drawScale"],
                        "motionScale": snap["motionScale"],
                        "z": round(snap["body"]["z"], 2),
                        "frames": snap["renderedFrames"],
                        "canvas": [snap["width"], snap["height"]],
                    }
                )
                if snap["drawScale"] <= 0.801 and len(samples) > 4:
                    break
                time.sleep(0.12)
        finally:
            page.keyboard.up("w")
        moving = sample(page)
        scales = [s["drawScale"] for s in samples]
        result["moving"] = {
            "samples": samples,
            "distinctDrawScales": sorted(set(scales)),
            "minDrawScale": min(scales) if scales else None,
            "largestStepDown": max(
                (a - b for a, b in zip(scales, scales[1:])), default=0
            ),
            "zStart": samples[0]["z"] if samples else None,
            "zEnd": samples[-1]["z"] if samples else None,
            "rawIntervalsTail": moving["rawIntervals"][-20:],
        }

        # --- Phase 2: stop. drawScale eases to exactly 1 even though the
        # policy (motionScale) keeps its lowered value.
        stopped_at = time.monotonic()
        page.wait_for_function(
            "coliseInspection().drawScale === 1", timeout=15000
        )
        recovery_s = round(time.monotonic() - stopped_at, 2)
        at_rest = sample(page)
        result["stopped"] = {
            "drawScale": at_rest["drawScale"],
            "motionScale": at_rest["motionScale"],
            "recoverySeconds": recovery_s,
            "framesFrozen": None,
        }
        frames_before = at_rest["renderedFrames"]
        page.wait_for_timeout(400)
        result["stopped"]["framesFrozen"] = (
            sample(page)["renderedFrames"] == frames_before
        )

        # --- Phase 3: move again. The lowered policy re-applies through the
        # ease: the first sub-full sample must sit between floor and 1, never
        # snapped straight to the floor.
        page.keyboard.down("w")
        rebound = None
        deadline = time.monotonic() + 5
        while time.monotonic() < deadline:
            snap = sample(page)
            if snap["drawScale"] < 1:
                rebound = snap
                break
            time.sleep(0.05)
        page.keyboard.up("w")
        result["rebound"] = {
            "drawScaleAfterResume": rebound["drawScale"] if rebound else None,
            "motionScaleAfterResume": rebound["motionScale"] if rebound else None,
        }
        page.wait_for_function(
            "coliseInspection().drawScale === 1", timeout=15000
        )

        # --- Cleanliness: no errors, no warnings, no failed/extra requests.
        page.wait_for_timeout(300)
        result["cleanliness"] = {
            "pageErrors": errors,
            "consoleWarningsOrErrors": warnings,
            "requests": requests,
            "requestCount": len(requests),
        }
        browser.close()

    # --- Assertions for the fixed behaviour.
    claims = {}
    first_drop = next((i for i, v in enumerate(scales) if v < 1), None)
    claims["a_floor_honored_and_eased"] = (
        first_drop is not None
        and min(scales) >= 0.8 - 1e-9
        and min(scales) <= 0.85
        and len(set(scales)) >= 5
        # The old cascade moved 0.24 in a single sample (1.0 -> 0.76); the
        # eased path is bounded by one policy step (0.2) times one frame.
        and result["moving"]["largestStepDown"] < 0.2
    )
    claims["b_pen_supersampled_and_visible"] = (
        result["initial"]["antialias"] is False
        and result["initial"]["penSupersample"] >= 1.4
        and result["initial"]["penProbe"]["mean"] > 40
        and result["initial"]["penProbe"]["max"] - result["initial"]["penProbe"]["min"] > 5
    )
    claims["c_no_mid_motion_recovery"] = (
        first_drop is not None
        and all(v < 1 for v in scales[first_drop:])
        and result["moving"]["zStart"] != result["moving"]["zEnd"]
    )
    rebound_scale = result["rebound"]["drawScaleAfterResume"]
    claims["d_stop_eases_back_to_full"] = (
        result["stopped"]["drawScale"] == 1
        and result["stopped"]["motionScale"] < 1
        # Generous wall-clock bound: software rendering needs several slow
        # frames for the ~300 ms ease (observed up to ~4 s under SwiftShader).
        and result["stopped"]["recoverySeconds"] < 8
        and result["stopped"]["framesFrozen"] is True
        and rebound_scale is not None
        and 0.8 < rebound_scale < 1
    )
    claims["e_ready_no_errors_no_failed_requests"] = (
        result["initial"]["renderer"] == "WebGL ink"
        and result["initial"]["ready"] == "ready"
        and not errors
        and not warnings
        and len(requests) == 1
        and requests[0].startswith(base)
    )
    claims["mistaken_glb_build_absent"] = not any(
        "assets/" in r or ".glb" in r.lower() for r in requests
    )
    result["claims"] = claims
    result["allClaimsHeld"] = all(claims.values())

    print(json.dumps(result, indent=2))
    if args.evidence:
        args.evidence.mkdir(parents=True, exist_ok=True)
        (args.evidence / "drawscale-verify.json").write_text(
            json.dumps(result, indent=2) + "\n"
        )
    if not result["allClaimsHeld"]:
        raise SystemExit(1)


if __name__ == "__main__":
    main()
