"""Quality batch QA. Requires Playwright and the project's npm dependencies.

python tests/quality_checks.py --case comfort --browser /path/to/chrome --evidence /tmp/quality
python tests/quality_checks.py --case pixels --baseline /path/to/previous/source-root --evidence /tmp/quality
python tests/quality_checks.py --case pacing --baseline /path/to/previous/source-root --evidence /tmp/quality

Pacing is sequential A/B/B/A, software-renderer intervals, not a GPU benchmark.
The optional baseline needs src/ and vendor/; no reference-game source is used.
"""

import argparse
import hashlib
import json
import math
import subprocess
import tempfile
from pathlib import Path

from playwright.sync_api import sync_playwright
from browser_walk import hosted, game, wait

ROOT = Path(__file__).resolve().parents[1]


def summarize(rows):
    rows = sorted(rows)
    return {
        "samples": len(rows),
        "medianMs": rows[math.ceil(len(rows) * 0.5) - 1],
        "p95Ms": rows[math.ceil(len(rows) * 0.95) - 1],
        "hitchesOver50": sum(x > 50 for x in rows),
    }


def lab(page, baseline):
    with tempfile.TemporaryDirectory(prefix="colise-pixel-lab-") as temp:
        bundle = Path(temp) / "lab.js"
        subprocess.run(
            [
                str(ROOT / "node_modules/.bin/esbuild"),
                str(ROOT / "tests/quality_pixels.mjs"),
                "--bundle",
                "--format=iife",
                f"--outfile={bundle}",
                f"--alias:colise-baseline={baseline / 'src/ink-gl.mjs'}",
                f"--alias:colise-baseline-cpu={baseline / 'src/ink-cpu.mjs'}",
            ],
            check=True,
            capture_output=True,
        )
        page.set_content("<body><style>canvas{max-width:46vw}</style>")
        page.add_script_tag(content=bundle.read_text())


def pixels(page, baseline):
    lab(page, baseline)
    poses = page.evaluate("stairPoses()")
    rows = []
    for w, h in [(320, 180), (180, 320)]:
        for i, pose in enumerate(poses):
            r = page.evaluate(
                "({p,w,h})=>comparePixels(p,w,h)", {"p": pose, "w": w, "h": h}
            )
            rows.append({"poseIndex": i, "width": w, "height": h, **r})
            # The pen pass supersamples, so a centre-hit sliver the portal
            # culling hides can surface as a sub-perceptual rounding gap
            # (observed: a few channels at 1/255). Real culling breakage
            # produces thousands of channels at large deltas.
            assert r["differentChannels"] <= 64 and r["maxChannelDifference"] <= 4, rows[-1]
    fixed = json.loads((ROOT / "tests/fixtures/quality-poses.json").read_text())[
        "waypoints"
    ]
    details = []
    for name, pose in fixed:
        for cpu in [False, True]:
            r = page.evaluate(
                "({p,cpu})=>comparePixels(p,cpu?320:800,cpu?180:450,cpu)",
                {"p": pose, "cpu": cpu},
            )
            details.append({"name": name, "cpu": cpu, **r})
            if cpu:
                assert r["differentChannels"] == 0, details[-1]
            else:
                assert (
                    r["differentChannels"] <= 64 and r["maxChannelDifference"] <= 4
                ), details[-1]
    return {
        "protocol": "same camera, full RGBA channel comparison; frustum/portal bypass reference; GL bound 64 channels at delta 4 (supersampled pen), CPU exact",
        "poses": poses,
        "sweep": rows,
        "route": details,
    }


def pacing(page, baseline):
    lab(page, baseline)
    pose = json.loads((ROOT / "tests/fixtures/quality-poses.json").read_text())[
        "waypoints"
    ][1][1]
    runs = []
    for optimized in [False, True, True, False]:
        result = page.evaluate(
            "({p,o})=>timeRenderer(p,o)", {"p": pose, "o": optimized}
        )
        result["optimized"] = optimized
        runs.append(result)
        print("Timed run", optimized, summarize(result["milliseconds"]), flush=True)
    assert len({r["rgbaSha256"] for r in runs}) == 1
    return {
        "protocol": "forced redraw at 800x450 DPR1; ten warm-ups then forty intervals/run, A/B/B/A; no motion; readback outside timing",
        "runs": runs,
        "baseline": summarize(
            [ms for r in runs if not r["optimized"] for ms in r["milliseconds"]]
        ),
        "optimized": summarize(
            [ms for r in runs if r["optimized"] for ms in r["milliseconds"]]
        ),
    }


def comfort(page, url, evidence):
    page.goto(url + "?inspect")
    wait(page, "coliseInspection().ready==='ready'")
    initial = game(page)
    assert initial["audio"]["state"] == "locked", initial["audio"]
    page.keyboard.down("w")
    wait(page, "coliseInspection().body.z<119")
    page.keyboard.up("w")
    wait(
        page,
        "coliseInspection().feedback.fov===0 && coliseInspection().feedback.offset===0 && coliseInspection().drawScale===1",
    )
    walking = game(page)
    assert walking["audio"]["played"] > 0 and walking["audio"]["state"] == "running", (
        walking
    )
    page.keyboard.press("Space")
    wait(page, "!coliseInspection().body.grounded")
    wait(
        page,
        "coliseInspection().body.grounded && coliseInspection().feedback.offset===0",
    )
    landed = game(page)
    assert landed["audio"]["played"] > walking["audio"]["played"]
    page.keyboard.press("p")
    wait(
        page,
        "document.querySelector('#menu').open && coliseInspection().audio.state==='suspended'",
    )
    assert game(page)["audio"]["voices"] == 0
    page.locator("#comfort summary").click()
    page.locator("#contactSound").uncheck()
    page.locator("#stableCamera").check()
    if evidence:
        page.screenshot(path=evidence / "comfort-desktop.jpg", type="jpeg", quality=88)
    page.keyboard.press("p")
    wait(page, "!document.querySelector('#menu').open")
    muted_count = game(page)["audio"]["played"]
    page.keyboard.down("w")
    wait(page, "coliseInspection().body.z<115")
    page.keyboard.up("w")
    stable = game(page)
    assert stable["feedback"] == {"offset": 0, "bob": 0, "fov": 0}, stable["feedback"]
    assert (
        stable["audio"]["played"] == muted_count and stable["body"]["jumpBuffer"] == 0
    )
    page.keyboard.press("p")
    page.locator("#contactSound").check()
    page.keyboard.press("p")
    page.keyboard.press("Space")
    wait(page, "!coliseInspection().body.grounded")
    wait(page, "coliseInspection().body.grounded")
    unmuted = game(page)
    assert unmuted["audio"]["played"] > muted_count
    page.reload()
    wait(page, "coliseInspection().ready==='ready'")
    persisted = game(page)
    assert persisted["stableCamera"] and persisted["audio"]["state"] == "locked"
    # System reduced motion is respected before any movement or storage access.
    page.evaluate("localStorage.clear()")
    page.emulate_media(reduced_motion="reduce")
    page.reload()
    wait(page, "coliseInspection().ready==='ready'")
    assert game(page)["stableCamera"]
    page.keyboard.press("p")
    page.locator("#comfort summary").click()
    layouts = []
    for w, h in [(390, 844), (720, 360), (320, 568)]:
        page.set_viewport_size({"width": w, "height": h})
        page.locator("#stableCamera").scroll_into_view_if_needed()
        box = page.locator("#stableCamera").bounding_box()
        assert box and 0 <= box["y"] < h - 18, box
        if evidence:
            page.screenshot(
                path=evidence / f"comfort-{w}x{h}.jpg", type="jpeg", quality=88
            )
        page.locator("#resume").scroll_into_view_if_needed()
        box2 = page.locator("#resume").bounding_box()
        assert box2 and 0 <= box2["y"] < h - 20, box2
        layouts.append({"viewport": [w, h], "stableControl": box, "resume": box2})
    # Missing Web Audio is a silent optional feature, never a fatal error.
    page.add_init_script(
        "window.AudioContext=undefined;window.webkitAudioContext=undefined"
    )
    page.reload()
    wait(page, "coliseInspection().ready==='ready'")
    page.keyboard.press("ArrowRight")
    missing = game(page)
    assert not missing["audio"]["available"] and missing["ready"] == "ready"
    return {
        "initial": initial,
        "walking": walking,
        "landed": landed,
        "stableMuted": stable,
        "unmuted": unmuted,
        "persisted": persisted,
        "layouts": layouts,
        "missingAudio": missing,
    }


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument(
        "--case", choices=["comfort", "pixels", "pacing"], required=True
    )
    parser.add_argument(
        "--browser",
        default="/opt/playwright/browsers/chromium-1243/chrome-linux64/chrome",
    )
    parser.add_argument("--baseline", type=Path, default=ROOT)
    parser.add_argument("--evidence", type=Path)
    cfg = parser.parse_args()
    if cfg.evidence:
        cfg.evidence.mkdir(parents=True, exist_ok=True)
    with hosted() as url, sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path=cfg.browser,
            args=[
                "--no-sandbox",
                "--use-angle=swiftshader",
                "--enable-unsafe-swiftshader",
            ],
        )
        ctx = browser.new_context(
            viewport={"width": 800, "height": 450}, device_scale_factor=1
        )
        ctx.route("**/favicon.ico", lambda route: route.fulfill(status=204))
        page = ctx.new_page()
        page.set_default_timeout(45000)
        errors, warnings = [], []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda m: warnings.append([m.type, m.text])
            if m.type in ["warning", "error"]
            else None,
        )
        try:
            if cfg.case != "comfort":
                page.goto(url + "tests/fixtures/quality-poses.json")
            result = (
                comfort(page, url, cfg.evidence)
                if cfg.case == "comfort"
                else pixels(page, cfg.baseline.resolve())
                if cfg.case == "pixels"
                else pacing(page, cfg.baseline.resolve())
            )
            assert not errors and not warnings, (errors, warnings)
            result.update(
                browser=browser.version,
                pageErrors=errors,
                console=warnings,
                candidateSha256=hashlib.sha256(
                    (ROOT / "index.html").read_bytes()
                ).hexdigest(),
            )
            if cfg.evidence:
                (cfg.evidence / (cfg.case + ".json")).write_text(
                    json.dumps(result, indent=2) + "\n"
                )
            print(
                json.dumps(
                    {
                        "case": cfg.case,
                        "passed": True,
                        "browser": browser.version,
                        "errors": errors,
                        "warnings": warnings,
                    }
                )
            )
        except Exception:
            if cfg.evidence:
                page.screenshot(path=cfg.evidence / ("failed-" + cfg.case + ".jpg"))
            print("Errors", errors, "Warnings", warnings, flush=True)
            raise
        finally:
            browser.close()


if __name__ == "__main__":
    main()
