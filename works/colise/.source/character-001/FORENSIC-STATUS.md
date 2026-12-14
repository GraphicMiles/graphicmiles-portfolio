# Character 001 — forensic status

This is a work log, not an acceptance report. No character conversion is claimed complete.

## Confirmed scope

- Target: Colise, whose editable game source is the parent directory (`../`); the character is for Colise, not DoodleShooter.
- Build an editable Three.js-code representation of the supplied figure from its actual mesh, node, skin, material and texture data; do not load the GLB at runtime in the deliverable.
- Adapt Colise's implemented ink-on-paper treatment to the character; current paper wash and ink approximation remain under visual review, not accepted as a final match.
- The unrelated spherical-head/muscular-stick-figure requirements are out of scope for this character.
- Preserve the original GLB and production Colise game. Experiments belong in this separate `character-001` area.
- The visible deliverable should be one standalone HTML file; no preview server or project `package.json`.

## First source-code pass: Colise rendering

Read `src/game.mjs`, `src/ink-gl.mjs`, `src/ink-cpu.mjs`, `src/mesh.mjs`, `src/architecture.mjs`, `src/view.mjs`, `src/site.mjs`, and `src/shell.html` in `../`.

- `game.mjs` constructs the architectural scene using `buildLevel()`, then selects `glInk()` or `cpuInk()`; the game is not a conventional Three.js `WebGLRenderer` scene.
- `mesh.mjs` creates authored triangle geometry in `BufferGeometry`, with custom `position`, `normal`, and `paperProps` attributes. Architecture is deliberately generated as geometry, then batched/instanced.
- `ink-gl.mjs` is a two-pass WebGL2 renderer: a geometry pass writes encoded normals, tone, depth, and surface categories to targets; a screen-space pass derives contours and lighting discontinuities, adds blue cross-hatching and ink marks, and paints the ruled warm-paper sheet with restrained red/ochre accents. It uses no external images for that rendering treatment.
- `ink-cpu.mjs` rasterizes the same authored triangles as a fallback. It is not a Three.js renderer fallback that can directly draw arbitrary skinned GLB meshes.
- Therefore matching Colise means adapting its actual screen-space pen/paper logic and surface categorization to the character. Merely swapping to `MeshToonMaterial`, adding an outline pass, or tinting the GLB is not a faithful style transfer.

## GLB structural inventory (direct GLB JSON/BIN parsing)

The supplied source GLB used only as editable source data is at `../../assets/grand_theft_auto_vi_-_jason_duval_model_rip.glb`; the custom character runtime does not load the GLB.

- GLB 2.0, 15,052,552 bytes; embedded binary and embedded images.
- 120 scene nodes; 29 mesh primitives, each indexed triangles and each attached to the skin.
- 186,314 submitted vertices and 119,725 triangles across those primitives. Many vertices are intentionally duplicated across material/UV/surface boundaries; these are not a count of unique welded geometric points.
- 57-joint skin; 56 joints receive nonzero weights. The joint hierarchy includes the spine, clavicles, upper/lower arms, hands, legs, feet, and three segments for each of five digits per hand (thumb plus four fingers).
- Skin weights are normalized to approximately 1.0. Per vertex: 146,062 have one nonzero influence, 38,036 have two, and 2,216 have three; no more than three nonzero influences were found in the four-slot accessor.
- 26 materials and 26 embedded images (~3.12 MB image payload). Material groups include clothing, shoes, hat, eyes, teeth, head, upper/lower body, hair, and stubble.
- Zero animation clips. This is a posed rigged model, not a walk-cycle asset.
- Index-connectivity counts vary greatly by primitive. In particular, the hair/stubble primitives contain large numbers of tiny disconnected indexed components (often individual triangles); these need separate visual/topology classification rather than being misreported as one continuous skin surface.

## Work completed since the initial inventory

### Exact editable Three.js reconstruction

- `source/model-data.js` contains extracted accessor payloads (not a runtime GLB) plus source node, skin, material, sampler and texture metadata. It also retains exact original images alongside generated, downsampled, softened warm-paper wash maps for the illustrated mode. `source/character.js` constructs `BufferGeometry`, Three.js materials/textures, the original scene-node hierarchy, `Bone` objects, `Skeleton` instances and `SkinnedMesh` objects from those code data.
- The illustrated character now also builds 5,513 skinned ribbon strokes from indexed boundary and crease edges of the source meshes. These are geometry attached to the same bones, not a screenshot overlay; original hair/stubble cards are excluded from this edge pass to avoid a hairball of triangle outlines. The two-pass Colise-inspired sheet renderer supplies the page, variable hatch and view-dependent silhouette/crease ink.
- `tools/extract-model.py` generates that data from the preserved source GLB. SHA-256: `99d4a1ae2d3c9758e5787eb325be1ceae0520f519c9e23471c66cbf96644dad2`.
- `tools/verify-source.py` passed byte-for-byte checks for all 175 accessors and all 26 embedded images. The source files remain unchanged.
- `tools/compare-loader.mjs` independently loads a texture-stripped reference through Three.js GLTFLoader for test-only comparison, then compares it against the constructed code model. It passed for all 29 skinned meshes: max attribute difference `5.96e-8`, node world-matrix difference `0`, bind-pose deformed vertex difference `7.30e-6`, and world-bounds difference `0`.
- The comparison follows GLTFLoader's `SkinnedMesh.bind(skeleton, identityMatrix)` convention. Using the mesh world matrix instead initially appeared to make the bind pose trivially identity in local space; that was the wrong parity check and has been corrected.
- Eight isolated bone-pose checks (left shoulder, elbow, wrist, hip, knee, proximal/middle index, thumb) produced nonzero vertex movement and matched the loader's deformed vertices to a maximum of `5.96e-8`. These checks establish code reconstruction parity and that the sampled joints influence geometry; they do **not** establish that the resulting extreme pose looks anatomically good.

### Topology screening (indexed edges only)

- The 29 triangle primitives were screened for triangle area and edge incidence. No zero-area triangles and no indexed edges shared by more than two triangles were found in this pass.
- Boundary edges and disconnected components are numerous. This is expected for the hair/stubble card-like primitives, and can also arise at UV/material splits and between separate objects. Indexed-edge counts do not prove that surfaces are watertight or that separately indexed borders are gaps; geometric weld/overlap review remains necessary.
- Hair/stubble specifics: `fur_hair` has 12,000 and 7,486 indexed components; `fur_stubble` has 20,000 and 1,846. The first two are predominantly tiny triangle cards, not continuous scalp surfaces. This is construction detail to preserve/understand, not a defect to “repair” without visual evidence.

### Current inspectable prototype

- `Character-001.html` is generated on demand as a single HTML file with inlined Three.js bundle, embedded editable mesh data, embedded textures, orbit interaction, angle presets, reset, turntable, and an original-material toggle. It is omitted from Git because it duplicates the 20.5 MB `source/model-data.js` payload.
- Its second screen pass uses Colise’s ruled warm paper, red margin, world-oriented surface hatch, pen-lift breakup, contours from normal/depth differences, and tapered nib coverage. The initial prototype incorrectly filled the whole figure with blue and the original-material checkbox applied the wrong mode; that was a failed visual direction. The current pass keeps muted source-material hues as a warm wash and reserves blue for hatching and contours, with the source-material switch corrected. The model data is rendered as skinned Three.js geometry; there is no runtime GLB loader or external stylesheet/script/model request. Source implementation is in `source/viewer.js` and `source/viewer-shell.html`.
- `window.character001` exposes the reconstructed root, bone list, a named-bone quaternion setter, and reset hook for further rig experiments.
- Previous local QA opened the Colise page and the generated character HTML directly with `file://`—no server. QA screenshots are regenerable and omitted from Git; scripts under `qa/` write them to that folder.
- The character page loaded WebGL at 1280×900 with 29 editable source meshes, 57 bones, and 5,513 topology-derived pen ribbons. Playwright previously exercised source-material toggle, profile preset, turntable, reset, drag orbit, scroll zoom, and 390×844 mobile; mobile had no overflow; no JavaScript errors or failed requests. Captures are generated locally by `qa/playwright.mjs`, and are not checked in.
- Rendering is paper-toned with softened source-color washes, a two-pass Colise-inspired contour/hatching treatment, and actual skinned ribbon strokes derived from mesh boundaries/creases. The first solid-blue pass was rejected and corrected; this version is still not user-approved, and aesthetic tuning against the actual Colise screenshot remains active.

## Still outstanding

- A deeper geometrical review of semantic surfaces and boundary overlaps, especially hands, shoulders, torso seams, head/hair and joints. The indexed-edge screen above is not a substitute for this.
- Visual evaluation of the eight test poses for pinching, volume loss, unnatural twisting or accessory clipping. No animation clips exist, and no animation quality is claimed.
- Colise in-game integration is not attempted; current work is isolated as requested. The game's actual runtime is a custom WebGL2/Canvas geometry pipeline, not a stock Three.js scene, so a faithful in-game adaptation needs a deliberate bridge and must not change game systems unrelated to the character.
- Exported GLB asset and an export/import parity test are not complete.
