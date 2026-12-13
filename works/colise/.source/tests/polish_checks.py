"""Physical input regressions for the ticket HUD and thumb response.

Use via browser_walk.py --case controls. The optional inspection surface is
read-only. No pose setters, virtual time, screenshots in place of assertions,
or page-script event dispatches for movement, cancellation or button presses.
"""

import math


def separate(f, a, b):
    first, second = (f.locator(n).bounding_box() for n in (a, b))
    assert first and second, (a, first, b, second)
    A, B = first, second
    gap = max(
        A["x"] - B["x"] - B["width"],
        B["x"] - A["x"] - A["width"],
        A["y"] - B["y"] - B["height"],
        B["y"] - A["y"] - A["height"],
    )
    assert gap >= 2, (a, b, gap)
    return round(gap, 1)


def controls(page, ctx, url, path, wait, game, screenshot):
    page.goto(url + "?inspect")
    page.locator("body[data-state=ready]").wait_for()
    page.evaluate("document.fonts.ready")
    assert game(page)["renderer"] == "WebGL ink"
    cdp = ctx.new_cdp_session(page)

    def touch(event, *pts):
        cdp.send(
            "Input.dispatchTouchEvent",
            {
                "type": event,
                "touchPoints": [
                    {"x": x, "y": y, "id": i, "radiusX": 3, "radiusY": 3}
                    for i, x, y in pts
                ],
            },
        )

    def body():
        return game(page)["body"]

    page.locator("#world").focus()
    page.keyboard.down("w")
    try:
        wait(page, "coliseInspection().body.z<121.4")
        page.keyboard.press("p")
        page.locator("#menu[open]").wait_for()
        frozen = body()
        page.keyboard.press("p")
        assert not page.locator("#menu").is_visible()
        page.keyboard.down("w")  # Autorepeat from the original still-held key.
        page.wait_for_timeout(400)
        assert body() == frozen
    finally:
        page.keyboard.up("w")
    before_reset = game(page)["renderedFrames"]
    page.keyboard.press("r")
    wait(
        page,
        f"coliseInspection().body.z===122 && coliseInspection().camera[2]===122 && coliseInspection().renderedFrames>{before_reset} && coliseInspection().drawScale===1",
    )
    box = page.locator("#pad").bounding_box()
    x, y = box["x"] + box["width"] / 2, box["y"] + box["height"] / 2
    neutral = body()
    frames = game(page)["renderedFrames"]
    touch("touchStart", (1, x + 2, y))
    page.wait_for_timeout(1450)
    touch("touchEnd")
    still = body()
    drift = math.hypot(still["x"] - neutral["x"], still["z"] - neutral["z"])
    assert drift == 0 and game(page)["renderedFrames"] == frames, (
        drift,
        frames,
        game(page)["renderedFrames"],
        neutral,
        still,
    )
    stick = (1, x, y - box["width"] * 0.27)
    touch("touchStart", stick)
    wait(page, "coliseInspection().body.z<120.8")
    touch("touchStart", stick, (2, 195, 360))
    touch("touchMove", stick, (2, 246, 349))
    wait(page, "coliseInspection().body.yaw<-.25 && coliseInspection().body.z<120.4")
    moving = body()
    touch("touchCancel")
    wait(page, "document.querySelector('#nub').style.transform==='none'")
    halted = body()
    page.wait_for_timeout(500)
    assert body() == halted
    wait(page, "coliseInspection().drawScale===1")
    n = game(page)["renderedFrames"]
    page.wait_for_timeout(340)
    assert game(page)["renderedFrames"] == n
    # Jump acts on press, not on release. Hold until actually airborne.
    box = page.locator("#jump").bounding_box()
    touch("touchStart", (3, box["x"] + box["width"] / 2, box["y"] + box["height"] / 2))
    wait(page, "!coliseInspection().body.grounded && coliseInspection().body.y>.1")
    touch("touchEnd")
    wait(page, "coliseInspection().body.grounded")
    # Use the control as a keyboard user. Its arrows change the range, not the
    # camera, and look speed applies to subsequent real thumb motion.
    page.keyboard.press("p")
    page.locator("#speed").focus()
    page.keyboard.press("End")
    assert page.locator("#speedValue").inner_text() == "1.8×"
    page.keyboard.press("Escape")
    assert not page.locator("#menu").is_visible()
    y0 = body()["yaw"]
    touch("touchStart", (2, 195, 360))
    touch("touchMove", (2, 246, 360))
    touch("touchEnd")
    yawAtHighSpeed = abs(y0 - body()["yaw"])
    yawAtBaseSpeed = abs(moving["yaw"] - neutral["yaw"])
    assert abs(yawAtHighSpeed / yawAtBaseSpeed - 1.8) < 0.035
    layouts = []
    for w, h in [(390, 844), (720, 360), (320, 568)]:
        page.set_viewport_size({"width": w, "height": h})
        wait(page, f"innerWidth==={w} && innerHeight==={h}")
        g = separate(page, "#journey", "#pad")
        separate(page, "#journey", "#jump")
        before_orbit = body()
        page.locator("#pause").tap()
        page.locator("#menu[open]").wait_for()
        summary = page.locator("#help summary")
        summary.tap()
        assert page.locator("#touchGuide").is_visible()
        page.locator("#menuOrbit").tap()
        assert summary.inner_text() == "Orbit controls"
        assert "Pinch" in page.locator("#touchGuide").inner_text()
        page.locator("#resume").tap()
        assert not page.locator("#journey").is_visible()
        assert (
            not page.locator("#pad").is_visible()
            and not page.locator("#jump").is_visible()
        )
        o = separate(page, "#zoomControls", "#walkSlot")
        page.locator("#walkSlot").tap()
        assert body() == before_orbit
        assert (
            page.locator("body").get_attribute("data-mode") == "walk"
            and not page.locator("#walkSlot").is_visible()
        )
        layouts.append(
            {"viewport": [w, h], "ticketPadGapPx": g, "orbitControlGapPx": o}
        )
        if w == 320:
            screenshot(page, path, "narrow-in-play")
    return {
        "pauseResumeWhileKeyHeld": "no resumed movement until fresh press",
        "twoPxPadDriftMetres": drift,
        "idleFramesAddedDuring1450msNeutralHold": 0,
        "twoThumbYawDeltaRad": round(yawAtBaseSpeed, 5),
        "lookSpeedRatioMeasured": round(yawAtHighSpeed / yawAtBaseSpeed, 4),
        "pointerCancelStoppedImmediately": True,
        "jumpOnPress": True,
        "layouts": layouts,
    }
