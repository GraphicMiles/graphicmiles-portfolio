#!/usr/bin/env python3
"""Colise follow-mode QA: avatar presence, weight cascade, camera, screenshots."""
import json, sys, time
from playwright.sync_api import sync_playwright

ROOT = "/home/user/graphicmiles-portfolio/works/colise"
URL = f"file://{ROOT}/index.html"
OUT = f"{ROOT}/.source/qa-follow"

def main():
    result = {"console": [], "page_errors": []}
    with sync_playwright() as p:
        browser = p.chromium.launch(
            executable_path="/opt/playwright/browsers/chromium-1243/chrome-linux64/chrome",
            args=["--no-sandbox", "--disable-dev-shm-usage", "--enable-unsafe-swiftshader",
                  "--use-gl=angle", "--use-angle=swiftshader"],
        )
        page = browser.new_page(viewport={"width": 1280, "height": 800})
        page.on("console", lambda m: result["console"].append(f"{m.type}: {m.text}"))
        page.on("pageerror", lambda e: result["page_errors"].append(str(e)))

        # ── follow mode ─────────────────────────────────────────────
        page.goto(f"{URL}?follow&inspect")
        page.wait_for_selector("body[data-state=ready]", timeout=20000)
        # avatar inflates async — wait for it
        avatar = None
        for _ in range(60):
            avatar = page.evaluate("window.coliseInspection?.()?.avatar ?? null")
            if avatar:
                break
            time.sleep(0.25)
        result["avatar_present"] = avatar is not None
        result["idle_weights"] = avatar and avatar["weights"]
        result["mode"] = page.evaluate("coliseInspection().mode")
        insp = page.evaluate("coliseInspection()")
        result["renderer"] = insp["renderer"]
        result["body0"] = insp["body"]
        result["camera0"] = insp["camera"]
        # camera should sit behind body: offset ≈ (sin yaw*4.15, ~1.8, cos yaw*4.15)
        b, c = insp["body"], insp["camera"]
        import math
        dx, dy, dz = c[0] - b["x"], c[1] - b["y"], c[2] - b["z"]
        result["cam_offset"] = [round(dx, 2), round(dy, 2), round(dz, 2)]
        result["cam_dist_xz"] = round(math.hypot(dx, dz), 2)
        page.screenshot(path=f"{OUT}/f0_idle.png")
        # idle breath: follow must keep drawing while standing still
        f_a = page.evaluate("coliseInspection().renderedFrames")
        time.sleep(1.2)
        f_b = page.evaluate("coliseInspection().renderedFrames")
        result["idle_frames"] = [f_a, f_b]

        # walk: hold W ~2 s
        page.keyboard.down("w")
        time.sleep(2.2)
        insp = page.evaluate("coliseInspection()")
        result["walk"] = {
            "weights": insp["avatar"] and insp["avatar"]["weights"],
            "speed": insp["avatar"] and round(insp["avatar"]["speed"], 2),
            "bodyMoved": round(math.hypot(insp["body"]["x"] - b["x"], insp["body"]["z"] - b["z"]), 2),
            "grounded": insp["body"]["grounded"],
        }
        page.screenshot(path=f"{OUT}/f1_walk.png")
        # jump mid-air
        page.keyboard.press("Space")
        time.sleep(0.35)
        insp = page.evaluate("coliseInspection()")
        result["jump"] = {
            "weights": insp["avatar"] and insp["avatar"]["weights"],
            "grounded": insp["body"]["grounded"],
            "y": round(insp["body"]["y"], 3),
        }
        page.screenshot(path=f"{OUT}/f2_jump.png")
        page.keyboard.up("w")
        time.sleep(1.5)
        insp = page.evaluate("coliseInspection()")
        result["settled"] = {"weights": insp["avatar"] and insp["avatar"]["weights"], "speed": insp["avatar"] and round(insp["avatar"]["speed"], 2)}

        # sprint: hold Shift+W
        page.keyboard.down("Shift")
        page.keyboard.down("w")
        time.sleep(3.0)
        insp = page.evaluate("coliseInspection()")
        result["sprint"] = {
            "weights": insp["avatar"] and insp["avatar"]["weights"],
            "speed": insp["avatar"] and round(insp["avatar"]["speed"], 2),
        }
        page.screenshot(path=f"{OUT}/f3_sprint.png")
        page.keyboard.up("w")
        page.keyboard.up("Shift")
        time.sleep(1.0)

        # stairs: fresh spawn so the approach is intact — steer east into the
        # intake mouth (x 1..13, z 68..72), then walk north up onto the tier
        page.goto(f"{URL}?view=gate&inspect")
        page.wait_for_function(
            "document.body.dataset.state==='ready' && typeof coliseInspection==='function'",
            timeout=30000,
        )
        time.sleep(1.2)
        decks, y0, ymax = set(), None, None
        path, locs = [], []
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
        for _ in range(170):
            time.sleep(0.25)
            ins = page.evaluate("coliseInspection()")
            b = ins["body"]
            if y0 is None:
                y0 = b["y"]
            decks.add(b.get("deck"))
            ymax = b["y"] if ymax is None else max(ymax, b["y"])
            path.append([round(b.get("x", 0), 1), round(b.get("z", 0), 1)])
            locs.append(page.evaluate("document.querySelector('#hud .location')?.textContent || ''"))
            # closed-loop route: bollard gap -> east to x~7 -> mouth -> stairs
            if b["z"] > 94:
                steer("a" if b["x"] > 1.5 else ("d" if b["x"] < -1.5 else None))
            elif b["z"] > 74:
                steer("d" if b["x"] < 6.5 else ("a" if b["x"] > 8.5 else None))
            else:
                steer("d" if b["x"] < 2.0 else ("a" if b["x"] > 11 else None))
            if b.get("deck") in ("stairs", "tier"):
                steer(None)
                if b.get("deck") == "tier":
                    break
        steer(None)
        page.keyboard.up("w")
        result["stairs"] = {
            "decks": sorted(d for d in decks if d),
            "y_gain": round((ymax or 0) - (y0 or 0), 2),
            "y_max": round(ymax or 0, 2),
            "end": path[-1] if path else None,
            "path_head": path[:4],
            "loc": locs[-1] if locs else "",
        }
        page.screenshot(path=f"{OUT}/f3b_stairs.png")

        # toggle C → survey, C → back (should stay follow)
        page.keyboard.press("c")
        time.sleep(0.6)
        result["after_c1"] = page.evaluate("coliseInspection().mode")
        page.keyboard.press("c")
        time.sleep(0.6)
        result["after_c2"] = page.evaluate("coliseInspection().mode")
        result["frames"] = page.evaluate("coliseInspection().renderedFrames")

        # ── first-person regression (no follow param) ───────────────
        page2 = browser.new_page(viewport={"width": 1280, "height": 800})
        errs2 = []
        page2.on("console", lambda m: errs2.append(f"{m.type}: {m.text}") if m.type == "error" else None)
        page2.on("pageerror", lambda e: errs2.append(str(e)))
        page2.goto(f"{URL}?view=gate&fp&inspect")
        page2.wait_for_selector("body[data-state=ready]", timeout=20000)
        time.sleep(1.0)
        insp2 = page2.evaluate("coliseInspection()")
        result["fp"] = {
            "mode": insp2["mode"],
            "renderer": insp2["renderer"],
            "camY": round(insp2["camera"][1], 2),
            "bodyY": round(insp2["body"]["y"], 2),
            "errors": errs2,
        }
        page2.screenshot(path=f"{OUT}/f4_firstperson.png")

        result["follow_errors"] = [c for c in result["console"] if c.startswith("error")] + result["page_errors"]
        browser.close()
    print(json.dumps(result, indent=2))
    ok = (
        result["avatar_present"]
        and result["mode"] == "follow"
        and not result["follow_errors"]
        and not result["fp"]["errors"]
        and result["fp"]["mode"] == "walk"
        and 1.0 < (result["walk"]["speed"] or 0) < 8.0
        and result["walk"]["bodyMoved"] > 1.5
        and result["jump"]["grounded"] is False
        and result["after_c1"] == "survey"
        and result["after_c2"] == "follow"
        and ((result["stairs"]["decks"] or []) and set(result["stairs"]["decks"]) & {"stairs", "tier"})
        and (result["stairs"]["y_gain"] or 0) > 1.0
        and result["idle_frames"][1] > result["idle_frames"][0]
        and (result["settled"]["speed"] if result["settled"]["speed"] is not None else 99) < 1.0
    )
    print("QA:", "PASS" if ok else "FAIL")
    sys.exit(0 if ok else 1)

if __name__ == "__main__":
    main()
