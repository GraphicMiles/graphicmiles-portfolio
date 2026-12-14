#!/usr/bin/env python3
"""Full-position visual review: every mode, perspective, action + control divergence."""
import json
import math
import pathlib
import sys
import time

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).resolve().parents[2]
BASE = ROOT.joinpath("index.html").as_uri()
OUT = pathlib.Path(__file__).resolve().parent / "out" / "review"
OUT.mkdir(parents=True, exist_ok=True)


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

        def snap():
            return page.evaluate("coliseInspection()")

        def shot(name):
            page.screenshot(path=str(OUT / f"{name}.png"))

        def boot(url):
            page.goto(url)
            page.wait_for_function(
                "coliseInspection && (coliseInspection().renderedFrames||0) >= 25",
                timeout=30000,
            )
            time.sleep(0.4)

        def drag(dx, dy, steps=14):
            page.mouse.move(640, 400)
            page.mouse.down()
            page.mouse.move(640 + dx, 400 + dy, steps=steps)
            page.mouse.up()
            time.sleep(0.5)

        # ===== THIRD PERSON (default) =====
        boot(BASE + "?view=gate&inspect")
        shot("01_follow_spawn_idle")

        # rebellion test: divergence between camera view axis and movement right after a turn
        y0 = snap()["bodyYaw"]
        drag(240, 0)  # turn body ~57 deg (rate .0042)
        divs = []
        page.keyboard.down("w")
        for _ in range(6):
            time.sleep(0.1)
            s = snap()
            b = s["body"]
            cam = s["camera"]
            # camera view axis = from camera toward look target ~ body ahead
            view_az = math.atan2(b["x"] - cam[0], b["z"] - cam[2])
            move_az = math.atan2(
                b["x"] - (b["x"] - math.sin(b["yaw"])),
                b["z"] - (b["z"] - math.cos(b["yaw"])),
            )
            # divergence: angle between camera-forward (horizontal) and body-forward
            cam_fwd = math.atan2(b["x"] - cam[0], b["z"] - cam[2])
            body_fwd = math.atan2(-math.sin(b["yaw"]), -math.cos(b["yaw"]))
            d = abs((cam_fwd - body_fwd + math.pi) % (2 * math.pi) - math.pi)
            divs.append(round(math.degrees(d), 1))
        page.keyboard.up("w")
        time.sleep(0.6)
        result["turn_divergence_deg"] = divs
        if max(divs) > 25:
            fail(f"movement vs camera divergence {max(divs)} deg after turn")
        shot("02_follow_after_turn")

        # vertical drag high angle
        drag(0, 200)
        shot("03_follow_cam_high")
        drag(0, -300)  # back / below
        shot("04_follow_cam_low")

        # strafe visual (moonwalk check)
        page.keyboard.down("a")
        time.sleep(0.7)
        shot("05_follow_strafe_A")
        page.keyboard.up("a")

        # sprint
        page.keyboard.down("Shift")
        page.keyboard.down("w")
        time.sleep(1.0)
        shot("06_follow_sprint")
        page.keyboard.up("w")
        page.keyboard.up("Shift")

        # jump mid-air
        page.keyboard.press("Space")
        time.sleep(0.28)
        shot("07_follow_jump_air")
        time.sleep(1.0)

        # front view impossible in follow (camera locked behind) — turn fully around
        drag(660, 0)
        shot("08_follow_turned_180")

        # ===== STAIRS =====
        boot(BASE + "?view=gate&inspect")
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
        got_stairs = got_tier = False
        for _ in range(170):
            time.sleep(0.25)
            b = snap()["body"]
            if b["z"] > 94:
                steer("a" if b["x"] > 1.5 else ("d" if b["x"] < -1.5 else None))
            elif b["z"] > 74:
                steer("d" if b["x"] < 6.5 else ("a" if b["x"] > 8.5 else None))
            else:
                steer("d" if b["x"] < 2.0 else ("a" if b["x"] > 11 else None))
            if b["deck"] == "stairs" and not got_stairs:
                steer(None)
                time.sleep(0.5)
                shot("09_stairs_climb_back")
                drag(700, 0)  # turn around on the stairs
                shot("10_stairs_climb_front")
                drag(700, 0)  # face up-flight again
                got_stairs = True
                page.keyboard.down("w")
            if b["deck"] == "tier" and not got_tier:
                steer(None)
                time.sleep(0.6)
                shot("11_tier_arrival")
                drag(0, 220)  # look down over the bowl
                shot("12_tier_look_down")
                got_tier = True
                break
        steer(None)
        page.keyboard.up("w")
        if not got_stairs:
            fail("never reached stairs for capture")
        if not got_tier:
            fail("never reached tier for capture")

        # ===== FIRST PERSON =====
        boot(BASE + "?view=gate&fp&inspect")
        shot("13_fp_spawn")
        drag(0, 260)  # look down — is the body/avatar visible?
        shot("14_fp_look_down")
        drag(0, -360)
        shot("15_fp_look_up")
        page.keyboard.down("w")
        time.sleep(0.8)
        shot("16_fp_walking")
        page.keyboard.up("w")
        # F toggles FP -> follow
        page.keyboard.press("f")
        time.sleep(0.7)
        s = snap()
        result["after_F"] = s["mode"]
        shot("17_fp_F_to_follow")
        if s["mode"] != "follow":
            fail(f"F from fp gave mode {s['mode']}")
        # Digit1 back to walk
        page.keyboard.press("Digit1")
        time.sleep(0.7)
        s = snap()
        result["after_Digit1"] = s["mode"]
        shot("18_follow_Digit1_to_fp")
        if s["mode"] != "walk":
            fail(f"Digit1 gave mode {s['mode']}")

        # ===== SURVEY =====
        page.keyboard.press("Digit2")
        time.sleep(0.8)
        s = snap()
        result["after_Digit2"] = s["mode"]
        shot("19_survey")
        if s["mode"] != "survey":
            fail(f"Digit2 gave mode {s['mode']}")

        result["errors"] = errors
        if errors:
            fail(f"console errors: {errors[:3]}")
        browser.close()

    result["issues"] = issues
    print(json.dumps(result, indent=2, default=str))
    print("REVIEW:", "PASS" if not issues else "ISSUES")
    return 1 if issues else 0


if __name__ == "__main__":
    sys.exit(main())
