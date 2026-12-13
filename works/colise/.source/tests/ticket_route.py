"""New XII journeys for the single-file acceptance harness. Physical input only."""

import math
from polish_checks import separate


def touch_button(f, points, selector):
    # The child compositor owns the button just as it owns the joystick. A
    # parent-frame Playwright tap may use the outer DPR after a screenshot.
    node = f.locator(selector)
    node.wait_for(state="visible")
    node.scroll_into_view_if_needed()
    x, y = node.evaluate(
        "el=>{const r=el.getBoundingClientRect(),x=r.x+r.width/2,y=r.y+r.height/2;if(!el.contains(document.elementFromPoint(x,y)))throw Error('Control obscured: '+el.id);return [x,y]}"
    )
    points("touchStart", (8, x, y))
    points("touchEnd")


def phone_ticket(page, f, path, expected, points, x, y, radius, wait, screenshot):
    loc = "document.querySelector('#location').textContent"
    m = "+document.querySelector('#metres').textContent"
    button = "!document.querySelector('#seatAction').hidden"
    marks = []

    def drive(side, forward, until):
        points("touchStart", (1, x + side * radius, y - forward * radius))
        try:
            wait(
                f,
                "document.querySelector('#nub').style.transform.startsWith('translate')",
                4000,
            )
            wait(f, until)
        finally:
            points("touchEnd")
        marks.append(
            [
                f.locator("#location").inner_text(),
                f.locator("#metres").inner_text(),
                f.locator("#goal").inner_text(),
            ]
        )

    # Enter through the central bay and take the signed turn inside the arcade.
    drive(0, 1, loc + "==='Lower arcade'")
    drive(0, 0.63, loc + "==='Lower arcade' && " + m + "<=8")
    drive(0.70, 0.28, loc + "==='Lower arcade' && " + m + "<=2")
    drive(0, 0.82, loc + "==='Spectator stair' && " + m + "<23")
    screenshot(page, path, "flight-" + expected)
    drive(0, 0.83, loc + "==='Open stair'")
    screenshot(page, path, "daylight-" + expected)
    drive(0, 0.76, loc + "==='Lower seating aisle'")
    drive(0.77, 0.35, button)
    assert not f.locator("#jump").is_visible()
    assert f.locator("#seatVerb").inner_text() == "Sit here"
    touch_button(f, points, "#seatAction")
    wait(
        f,
        "document.body.dataset.seated==='true' && document.querySelector('#gaugeName').textContent==='XII · stamped'",
    )
    f.evaluate("() => new Promise(r=>setTimeout(r,750))")
    screenshot(page, path, "seat-" + expected)
    touch_button(f, points, "#pause")
    touch_button(f, points, "#menuOrbit")
    touch_button(f, points, "#resume")
    wait(f, "document.body.dataset.mode==='survey'")
    assert not f.locator("#seatAction").is_visible()
    touch_button(f, points, "#walkSlot")
    wait(f, "document.body.dataset.seated==='true'")
    for w, h in [(844, 390), (320, 568), (390, 844)]:
        page.set_viewport_size({"width": w, "height": h})
        wait(f, f"innerWidth==={w}&&innerHeight==={h}")
        r = f.locator("#seatAction").bounding_box()
        assert (
            r
            and 0 <= r["x"] < w
            and r["x"] + r["width"] <= w
            and r["y"] + r["height"] <= h
        )
        assert not f.locator("#pad").is_visible()
        assert (
            not f.locator("#jump").is_visible()
            and f.locator("#seatVerb").inner_text() == "Stand up"
        )
        separate(f, "#journey", "#seatAction")
        if w == 844:
            screenshot(page, path, "seat-landscape-" + expected)
    touch_button(f, points, "#seatAction")
    wait(f, "document.body.dataset.seated==='false'")
    drive(-0.72, 0, loc + "==='Lower seating aisle' && " + m + "<=1")
    drive(0, -0.74, loc + "==='Spectator stair' && " + m + "<22")
    drive(0, -0.85, loc + "==='Lower arcade'")
    drive(0, -0.73, loc + "==='South approach'")
    seen = f.evaluate("window.seen")
    want = [
        "South approach",
        "Lower arcade",
        "Spectator stair",
        "Open stair",
        "Lower seating aisle",
        "Seat XII · ringside",
        "Exterior orbit",
        "Seat XII · ringside",
        "Lower seating aisle",
        "Open stair",
        "Spectator stair",
        "Lower arcade",
        "South approach",
    ]
    assert seen == want, seen
    assert f.locator("#gaugeName").inner_text() == "XII · stamped"
    assert not f.locator("#seatAction").is_visible()
    return {
        "sandbox": "allow-scripts",
        "origin": "null",
        "offline": True,
        "renderer": expected,
        "visited": seen,
        "waypoints": marks,
        "stampRetained": True,
        "fit": ["390×844", "844×390", "320×568"],
    }


def desktop_ticket(page, url, path, wait, game, real_key, track, screenshot):
    page.goto(url + "?inspect")
    page.locator("body[data-state=ready]").wait_for()
    page.locator("#world").focus()
    track(page)
    poses = []

    def key(k, expr, run=False):
        snap = real_key(page, k, expr, run)
        poses.append([snap["location"], snap["body"]])
        return snap

    def turn(dx):
        page.mouse.move(20, 205)
        page.mouse.down()
        page.mouse.move(20 + dx, 205, steps=10)
        page.mouse.up()

    assert page.locator("#hint").is_visible()
    turn(0.152089 / 0.0042)
    assert (
        not page.locator("#lookHint").is_visible()
        and page.locator("#moveHint").is_visible()
    )
    key("w", "coliseInspection().body.z<92", True)
    assert not page.locator("#hint").is_visible()
    screenshot(page, path, "arch-xii")
    key(
        "w",
        "coliseInspection().body.deck==='stairs' && coliseInspection().body.y>4.3",
        True,
    )
    screenshot(page, path, "climb")
    key("w", "coliseInspection().location==='Open stair'", False)
    screenshot(page, path, "mouth")
    key("w", "coliseInspection().body.deck==='tier' && coliseInspection().body.z<40.7")
    page.keyboard.down("w")
    try:
        key("d", "!document.querySelector('#seatAction').hidden")
    finally:
        page.keyboard.up("w")
    page.keyboard.press("e")
    wait(
        page,
        "coliseInspection().seated && coliseInspection().seatBlend===1 && coliseInspection().drawScale===1",
    )
    seat = game(page)
    screenshot(page, path, "ringside")
    page.keyboard.down("w")
    page.wait_for_timeout(400)
    page.keyboard.up("w")
    assert game(page)["body"] == seat["body"]
    page.keyboard.press("e")
    wait(page, "!coliseInspection().seated && coliseInspection().seatBlend===0")
    assert game(page)["body"] == seat["body"]
    key("a", "coliseInspection().body.x<6.25")
    turn((math.pi + game(page)["body"]["yaw"]) / 0.0042)
    key(
        "w",
        "coliseInspection().body.deck==='stairs' && coliseInspection().body.y<7",
        True,
    )
    key(
        "w",
        "coliseInspection().body.deck==='ground' && coliseInspection().body.z>85",
        True,
    )
    assert page.locator("#gaugeName").inner_text() == "XII · stamped"
    # Walk through the original arch on the same ticket, without resetting.
    turn(math.pi / 0.0042)
    key("a", "coliseInspection().body.x<.65")
    key("w", "coliseInspection().location==='Arena floor'", True)
    key("s", "coliseInspection().body.z>82", True)
    assert page.locator("#goal").inner_text() == "Both routes complete"
    return {
        "waypoints": poses,
        "seatedCamera": seat["camera"],
        "standingPosition": seat["body"],
        "seatedTriangles": seat["worldTriangles"],
        "seatedCalls": seat["calls"],
        "visited": page.evaluate("seen"),
        "return": "outside on foot",
        "sameVisit": "Both routes complete",
    }
