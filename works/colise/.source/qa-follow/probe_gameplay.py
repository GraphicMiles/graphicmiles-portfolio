#!/usr/bin/env python3
"""Adversarial gameplay probe: controls, follow-camera containment, pose/zoom input."""
import json
import math
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
URL = ROOT.joinpath("index.html").as_uri() + "?view=gate&inspect"
OUT = pathlib.Path(__file__).resolve().parent / "out"
OUT.mkdir(exist_ok=True)


def main():
    result, issues = {}, []

    def fail(msg):
        issues.append(msg)

    with sync_playwright() as pw:
        browser = pw.chromium.launch(
            executable_path="/opt/playwright/browsers/chromium-1243/chrome-linux64/chrome",
            args=[
                "--no-sandbox",
                "--enable-unsafe-swiftshader",
                "--use-gl=angle",
                "--use-angle=swiftshader",
            ],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.on(
            "console",
            lambda m: errors.append(m.text) if m.type == "error" else None,
        )
        page.goto(URL)
        page.wait_for_function(
            "coliseInspection && (coliseInspection().renderedFrames||0) >= 20",
            timeout=30000,
        )

        def snap():
            return page.evaluate("coliseInspection()")

        # --- 1. direction map: WASD vs body frame -------------------------
        yaw0 = snap()["bodyYaw"]
        fwd = (-math.sin(yaw0), -math.cos(yaw0))
        right = (math.cos(yaw0), -math.sin(yaw0))
        dirs = {}
        for key, axis in (("w", "fwd"), ("s", "back"), ("d", "right"), ("a", "left")):
            p0 = snap()["body"]
            page.keyboard.down(key)
            time.sleep(1.0)
            page.keyboard.up(key)
            time.sleep(0.3)
            p1 = snap()["body"]
            dx, dz = p1["x"] - p0["x"], p1["z"] - p0["z"]
            dist = math.hypot(dx, dz)
            want = {
                "fwd": fwd,
                "back": (-fwd[0], -fwd[1]),
                "right": right,
                "left": (-right[0], -right[1]),
            }[axis]
            dot = (dx * want[0] + dz * want[1]) / dist if dist > 0.05 else 0
            dirs[key] = {"moved": round(dist, 2), "align": round(dot, 2)}
            if dist < 1.5:
                fail(f"direction {key}: barely moved ({dist:.2f} m)")
            if dot < 0.85:
                fail(f"direction {key}: wrong way (align {dot:.2f})")
        result["directions"] = dirs

        # camera must sit behind the body on the open approach (spawn regression:
        # envelope clamp once collapsed it inside the avatar)
        s = snap()
        d = math.hypot(s["camera"][0] - s["body"]["x"], s["camera"][2] - s["body"]["z"])
        result["spawn_cam_dist"] = round(d, 2)
        if not 3.0 <= d <= 6.5:
            fail(f"spawn camera distance {d:.2f} m (expected ~4.15)")

        # --- 2. vertical drag orbits the camera (was dead) ----------------
        c0 = snap()
        page.mouse.move(640, 400)
        page.mouse.down()
        page.mouse.move(640, 620, steps=12)  # drag down
        page.mouse.up()
        time.sleep(0.6)
        c1 = snap()
        dy_cam = c1["camera"][1] - c0["camera"][1]
        dp = c1["camPitch"] - c0["camPitch"]
        result["drag_down"] = {"dPitch": round(dp, 3), "dCamY": round(dy_cam, 3)}
        if dp < 0.05 or dy_cam < 0.03:
            fail(f"vertical drag dead: dPitch {dp:.3f}, dCamY {dy_cam:.3f}")
        page.screenshot(path=str(OUT / "g2_drag_pitch.png"))

        # --- 3. wheel zooms the follow camera (was dead) ------------------
        d0 = snap()["followDist"]
        page.mouse.move(640, 400)
        page.mouse.wheel(0, -500)
        time.sleep(0.5)
        d1 = snap()["followDist"]
        result["wheel"] = {"from": d0, "to": d1}
        if abs(d1 - d0) < 0.2:
            fail(f"wheel dead in follow: {d0} -> {d1}")

        # --- 4. stairs: camera stays in the hall and above stone -----------
        page.goto(URL)
        page.wait_for_function(
            "coliseInspection && (coliseInspection().renderedFrames||0) >= 20",
            timeout=30000,
        )
        decks, checked, bad = set(), 0, []
        y0, ymax, shot = None, None, False
        tap = [None, 0.0]

        def steer(tap_key):
            now = time.time()
            if tap[0] != tap_key:
                if tap[0]:
                    page.keyboard.up(tap[0])
                if tap_key:
                    page.keyboard.down(tap_key)
                tap[0] = tap_key
                tap[1] = now
            elif tap_key and now - tap[1] > 0.28:
                page.keyboard.up(tap_key)
                tap[0] = None

        page.keyboard.down("w")
        end = None
        for _ in range(170):
            time.sleep(0.25)
            s = snap()
            b, cam = s["body"], s["camera"]
            end = [round(b["x"], 1), round(b["z"], 1)]
            if y0 is None:
                y0 = b["y"]
            decks.add(b.get("deck"))
            ymax = b["y"] if ymax is None else max(ymax, b["y"])
            # closed-loop route: bollard gap -> east to x~7 -> mouth -> stairs
            if b["z"] > 94:
                steer("a" if b["x"] > 1.5 else ("d" if b["x"] < -1.5 else None))
            elif b["z"] > 74:
                steer("d" if b["x"] < 6.5 else ("a" if b["x"] > 8.5 else None))
            else:
                steer("d" if b["x"] < 2.0 else ("a" if b["x"] > 11 else None))
            if b.get("deck") in ("stairs", "tier"):
                steer(None)
                checked += 1
                ok = page.evaluate(
                    "([x,z,b]) => coliseGeo.followAllowed(x, z, b)",
                    [cam[0], cam[2], b],
                )
                floor = page.evaluate(
                    "([x,z,d]) => coliseGeo.feetAt(x, z, d)",
                    [cam[0], cam[2], b["deck"]],
                )
                if not ok:
                    bad.append(["outside", [round(v, 1) for v in cam], b["deck"]])
                if cam[1] < floor + 0.15:
                    bad.append(["below_stone", round(cam[1], 2), round(floor, 2)])
                if not shot and b.get("deck") == "stairs":
                    page.screenshot(path=str(OUT / "g3_stairs_cam.png"))
                    shot = True
                if b.get("deck") == "tier" and checked > 10:
                    break
        steer(None)
        page.keyboard.up("w")
        result["stairs"] = {
            "decks": sorted(d for d in decks if d),
            "checked": checked,
            "y_gain": round((ymax or 0) - (y0 or 0), 2),
            "end": end,
            "violations": bad[:8],
        }
        if checked < 6:
            fail(f"stairs: only {checked} in-hall samples (route missed the flight)")
        if bad:
            fail(f"stairs camera violations: {bad[:3]}")
        if not {"stairs", "tier"} & set(result["stairs"]["decks"]):
            fail("stairs: never reached stairs/tier deck")
        page.screenshot(path=str(OUT / "g4_tier.png"))

        # --- 5. passage: camera must not clip the side wall ---------------
        page.goto(URL)
        page.wait_for_function(
            "coliseInspection && (coliseInspection().renderedFrames||0) >= 20",
            timeout=30000,
        )
        page.keyboard.down("w")
        for _ in range(40):
            time.sleep(0.4)
            if (snap()["body"]["z"] or 99) < 55:
                break
        page.keyboard.up("w")
        b = snap()["body"]
        # turn to face along +x / -x so the camera sits across the corridor
        yaw = b["yaw"]
        target = -math.pi / 2
        need = (yaw - target) / 0.0042  # yaw -= rate * dx
        page.mouse.move(640, 400)
        page.mouse.down()
        page.mouse.move(640 + need, 400, steps=16)
        page.mouse.up()
        time.sleep(0.8)
        s = snap()
        cam, b = s["camera"], s["body"]
        result["passage"] = {
            "body": [round(b["x"], 2), round(b["z"], 2), b["deck"]],
            "yaw": round(b["yaw"], 2),
            "cam": [round(v, 2) for v in cam],
            "allowed": page.evaluate(
                "([x,z,bd]) => coliseGeo.followAllowed(x, z, bd)",
                [cam[0], cam[2], b],
            ),
        }
        if abs(cam[0]) > 1.85:
            fail(f"passage camera through wall: cam.x {cam[0]:.2f}")
        if not result["passage"]["allowed"]:
            fail("passage camera not followAllowed")
        page.screenshot(path=str(OUT / "g5_passage_cam.png"))

        # --- console ------------------------------------------------------
        result["errors"] = errors
        if errors:
            fail(f"console errors: {errors[:3]}")
        browser.close()

    result["issues"] = issues
    print(json.dumps(result, indent=2, default=str))
    print("QA:", "PASS" if not issues else "FAIL")
    return 1 if issues else 0


if __name__ == "__main__":
    sys.exit(main())
