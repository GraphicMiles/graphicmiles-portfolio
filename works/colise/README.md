# Colise · Seat XII

**[Play the Colosseum in ballpoint](https://designedbymiles.vercel.app/colise)**, or open `index.html` directly. The release is a self-contained 3D game; there is no install, title screen, or network request for its art or fonts.

Find **XII** one arch to the right of centre, climb the two flights, and turn right along the rail. At the matching seat, press **E** or tap **Sit here**. The centre arch leads through a separate vaulted passage to the sand. Both routes are walkable in both directions. XII and the stair layout are gameplay wayfinding, not a surveyed reconstruction.

- **Desktop:** WASD to move, Shift to run, drag or arrow keys to look, Space to jump, E to sit/stand, P or Escape for pause. Orbit is optional.
- **Touch:** move with the left pad and drag the world with the other thumb. Push to the rim to run.

## Rebuild and publish

[`.source/`](.source/) contains the editable game, deterministic bundler, tests, and dependency licenses. The portfolio's static builder skips dot directories and README files. It maps the checked-in `works/colise/index.html` to `dist/colise/index.html`; there is no separate build step required on Vercel for this game.

From `works/colise/.source/` (Node 20+):

```sh
npm ci
npm run release:entry  # build locally, test, then update ../index.html
```

Commit changes **only under `works/colise/`** and push normally to `main`. Once the production deployment finishes, run `npm run verify:live`. This compares the SHA-256 of the public **/colise** response to the checked-in release, rather than accepting any HTTP 200. Open the public game and check that the ticket appears and walking responds.

The browser acceptance harness in [`.source/tests/`](.source/tests/) uses Python Playwright and Chromium; after building, run e.g. `python tests/browser_walk.py --case ticket --browser /path/to/chrome` from `.source/`. The `ticket-portable` case exercises the same offline, sandboxed route with WebGL disabled.

The original `assets/` and runtime texture maps are retained; the game does not load the supplied GLB as its player character. The [original entry](https://github.com/GraphicMiles/graphicmiles-portfolio/blob/c90ea71d74e02f5c34dd8991c2917db83552ba96/works/colise/index.html) is retained in Git history.

## Quality update

This release adds conservative stair visibility, per-bay culling, contact-driven movement and sound, jump buffering, and Sound & comfort controls (mute and Stable camera). It preserves the ballpoint world, ticket, and both two-way routes. The editable custom Three.js ink-character reconstruction and its preliminary animation source are now handed off under [`.source/character-001/`](.source/character-001/); this is a standalone study, not yet integrated into the game runtime.
