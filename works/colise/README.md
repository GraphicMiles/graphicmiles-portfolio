# Colise · Seat XII

**[Play the Colosseum in ballpoint](https://designedbymiles.vercel.app/colise)**, or open `index.html` directly. The release is a self-contained 3D game; there is no install, title screen, or network request for its art or fonts.

Find **XII** one arch to the right of centre, climb the two flights, and turn right along the rail. At the matching seat, press **E** or tap **Sit here**. The centre arch leads through a separate vaulted passage to the sand. Both routes are walkable in both directions. XII and the stair layout are gameplay wayfinding, not a surveyed reconstruction.

- **Desktop:** WASD to move, Shift to run, drag or arrow keys to look, Space to jump, E to sit/stand, V to toggle the third-person follow camera (first-person remains available), P or Escape for pause. Orbit is optional.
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

The world renderer remains a self-contained single HTML entry with no remote art/font dependencies. Third-person mode additionally loads the supplied Jason Duval GLB from the sibling `assets/` directory and renders it on a transparent WebGL layer; its original geometry, rig, and textures are retained. The current in-game locomotion is a preliminary procedural pose on the existing skeleton, not an authored/validated production animation set. The first-person mode, movement state, and collision path remain the game's existing implementation. The [original entry](https://github.com/GraphicMiles/graphicmiles-portfolio/blob/c90ea71d74e02f5c34dd8991c2917db83552ba96/works/colise/index.html) is retained in Git history.

The Jason Duval model is by big j, sourced from [Sketchfab](https://sketchfab.com/3d-models/grand-theft-auto-vi-jason-duval-model-rip-c4a15b83819c4a7b99a8c1307b818936), licensed CC BY 4.0. The asset is used with its attribution metadata retained in the GLB.

## Quality update

The release preserves the ballpoint world, ticket, existing routes and first-person movement/collision behavior. Third-person rendering and camera-follow mode are an additive preview integration; they still require visual/browser acceptance before being treated as release-validated.
