# Character 001 — editable Three.js reconstruction

An isolated study for the existing Colise project. The original game and supplied GLB are untouched.

## Files

- `Character-001.html` — generated standalone review page (not checked in to avoid a second 21 MB copy of model data). Rebuild it with `./tools/build-standalone.sh` from this directory.
- `source/model-data.js` — the preserved extracted typed accessor bytes and original GLTF metadata represented as JavaScript data. This is the custom reconstruction's source payload; runtime does not parse/load the GLB.
- `source/character.js` — builds editable BufferGeometry, scene nodes, 57-bone skeleton, skin weights, materials, and embedded-image textures as normal Three.js objects.
- `source/viewer.js` / `source/viewer-shell.html` — review scene and the standalone page shell.
- `tools/extract-model.py` — regenerates the source data from the untouched original GLB.
- `tools/verify-source.py` — verifies every extracted accessor and embedded image against the supplied GLB.
- `tools/compare-loader.mjs` — test-only parity check against Three.js GLTFLoader and selected joint deformations.
- `FORENSIC-STATUS.md` — actual findings, test results, and outstanding work.

## Rebuild the standalone page (without a server or package manifest)

From the Colise source root, run `npm ci` once to install the locked Three.js/esbuild toolchain. Then, from this character directory:

```sh
./tools/build-standalone.sh
```

The script bundles into one inline classic script and writes `Character-001.html`; it does not create a package manifest or run a server.

## Re-extract and verify model data

```sh
python tools/extract-model.py
python tools/verify-source.py
```

The parity test requires the Colise source's existing Three.js dependency. It creates only a temporary `node_modules` symlink, which should be removed after the test. Optional browser QA scripts in `qa/` also require Playwright and a local Chromium executable; Playwright is not a production game dependency.

```sh
ln -s ../node_modules node_modules
node tools/compare-loader.mjs
rm node_modules
```

The `compare-loader.mjs` reference import is test-only. The delivered HTML does not include or invoke GLTFLoader and does not fetch the GLB.

## Review controls and manipulation API

The page supports orbit by drag, zoom by scroll/pinch, front/three-quarter/profile/back presets, reset, turntable, and a source-material toggle. In the page's browser console:

- `window.character001.root` returns the reconstructed root.
- `window.character001.bones` returns the original ordered 57-joint array.
- `window.character001.setBone(name, [x, y, z, w])` sets a joint's local quaternion.
- `window.character001.reset()` returns the presentation to its default framing.

Playwright visual/runtime QA is recorded in `FORENSIC-STATUS.md` and screenshots in `qa/`. It passed the browser interaction and mobile checks, but the 2D paper-art direction is not approved: the current illustration still visibly retains source-model shading. An experimental stroke-reduction/flattening pass was reverted after review; the current build preserves the full 5,513 skinned strokes and original wash/pen intensity. This remains an iterative study. Visual deformation assessment and GLB export remain outstanding.
