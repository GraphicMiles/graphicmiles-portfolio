# Character 001 → Colise implementation roadmap

## Scope (updated at user's explicit direction)

Continue preserving Jason Duval's supplied identity, geometry, materials, source skeleton and texture assets. Proceed beyond the standalone study into rig assessment/repair as needed, authored animation, in-game character integration, and player control. The Colise game may now be modified specifically for this character/player feature; unrelated Colise systems and original source assets stay protected. The previous standalone page remains the reference sandbox and rollback baseline.

## Milestones and gates

### 0 — Diagnose source and stabilize baseline — IN PROGRESS

- [x] Parse source model's extracted geometry without loading a runtime GLB.
- [x] Produce per-mesh topology diagnostic report and ink-edge candidate breakdown.
- [x] Verify extracted model data still byte-matches the original GLB (175 accessors, 26 images).
- [ ] Compare highlighted anomalies visually in front/quarter/profile and face/hand close-ups.
- [ ] Trace artifact source: source topology vs mesh/material partitions vs generated pen edges. Current approximate ink-edge candidate estimator is 60 strokes short of the actual builder; resolve before using it to change line inclusion.
- [x] Keep original accessor data byte-identical; no destructive cleanup (verified against source SHA-256).

### 1 — Rig quality and deformation validation — IN PROGRESS

- [x] Confirm source inventory: one skin, 57 joints, 29 source skinned meshes, zero source animation clips.
- [x] Validate all 186,314 source vertices have valid bone indices and normalized weights (max sum error 8.94e-8); eight shoulder/elbow/wrist/hip/knee/finger pose probes deform finite vertices.
- [x] Compare reconstructed geometry/rig to GLTFLoader reference: all 29 meshes matched; max attribute error 5.96e-8; sampled joint-pose parity max 5.96e-8 (`qa/loader-parity.json`).
- [ ] Visually inspect deformations in rendered pose captures at hands, shoulders, hips, knees and face.
- The source already contains a valid 57-bone skin and reconstructed skinned meshes; animation clips are absent. So current rigging work is validation/refinement, then authoring animations, not claiming the model needs a new skeleton.
- Test pose set: neutral, walk contacts, run, jump, land, turn, reach, crouch/sit, hand/finger close-up. Capture screenshots and numerical skin parity where the untouched source rig is expected.
- Flag clothing/hair clipping, joint collapse, vertices with zero/invalid weights, and pen-ribbon skin mismatch. Repair only after report + screenshot proves a specific defect.

### 2 — Animation authoring — BLOCKED ON GATE 1

- Use source skeleton; save poses/clips separately from original model payload.
- Start with a readable locomotion cycle (walk/run), then jump/land and idle/turn; add transition blending and foot-contact checks.
- Provide deterministic timeline/pose test hooks and reduced-motion pause behavior.
- Verify loop seams, foot sliding, pelvis/head stability, cloth/accessory intersections, and all skinned ink strokes at the actual game camera scale.

### 3 — Colise player integration — IN PROGRESS (camera foundation only; character visual not yet integrated)

- Colise is not a normal Three.js scene. It uses custom `PerspectiveCamera`, fixed-step movement state in `walk.mjs`, renderer passes in `ink-gl.mjs`/`ink-cpu.mjs`, and geometry batches created by `buildLevel()` in `architecture.mjs`. Current walk mode positions a first-person camera from a procedural body state; there is no imported animated player render path.
- Added a preliminary third-person follow-camera toggle (`V`) to the walk view without changing `view.body`, movement, or collisions. It currently follows an invisible player placeholder: the supplied character visual is NOT integrated yet, so this is a camera foundation, not completed game integration. Camera collision/occlusion and full-game visual/UX validation remain outstanding.
- Integration decision (user selected both): keep movement/collision authoritative in existing `view.body`; add a third-person follow view plus a toggle back to existing first-person. Keep existing movement physics and first-person behavior intact; drive a separate animated character visual from the same body state. No change to arena collision or world layout.
- Build an adapter that samples animation state from velocity/grounded/jump/sit and updates the character pose on the game's fixed clock. Add skinned mesh rendering through the game renderer or a carefully isolated character renderer; the custom game renderer's GPU and Canvas fallback behavior must be covered.
- Test collision remains independent of visual mesh bounds; verify game input, movement, jump, sit, pause, reduced motion, context loss/fallback, desktop and touch.

### 4 — Finish visual integration and release validation — BLOCKED ON 2/3

- Match Colise pen/paper renderer without sacrificing source character detail.
- Profile draw calls, triangles, texture memory, and frame pacing on desktop/mobile; establish fallback behavior.
- Capture before/after and active gameplay evidence; run game suite and standalone suite.
- Update only intended Colise files and preserve original project/model assets.

## First diagnostic result (per unique extracted mesh)

Generated report: `qa/mesh-diagnostics.json`; reproducible via `node tools/mesh-diagnostics.mjs`.

- 29 source mesh definitions, 119,725 triangles; 0 degenerate triangles at the stated `area < 1e-10` threshold.
- Raw indexed-edge pass: 0 non-manifold edges, 19 inconsistent-winding shared edges (16 in `head`; one each in `shoescanvas_c4c4c4`, `shortscargo_545464`, `shoescanvas_d4d4cc`); 169,635 boundary edges across all meshes.
- Most boundary counts are not evidence of bad closed character surfaces: hair/stubble cards (`fur_hair`, `fur_stubble`) are intentionally open planes, and many submeshes are open/separate surfaces by design. Never weld/repair based on raw totals.
- 4,609 position duplicates at 1e-5 quantization. A naive positional-weld experiment produced many non-manifold edge candidates (447); this can merge overlapping/separate surfaces and is NOT accepted as a defect count. Visual/topology-context review is required.
- This is a purpose-built initial diagnostic inspired by Tiger Abrodi's GLB analyzer; it is not a full port of that tool's self-intersection, vertex-fan, or overlay implementation. It reports indexed edges, simple duplicate positions, and degenerate-area counts only. The current report does not prove seam strokes are caused by source mesh defects.
- The diagnostic's selected-boundary/crease estimate totals 5,453; the actual builder reports 5,513 ribbons. That 60-edge mismatch means the diagnostic estimator does not yet exactly duplicate the production edge-building rules. Treat its per-edge breakdown as investigative, not authoritative; resolve before using it to suppress or retopologize any lines.

## Change control

- Keep original source GLB and generated accessor/image payloads unchanged.
- New animation clips and in-game adapter code should be additive and isolated, with a clean baseline switch/rollback.
- No character substitution, destructive simplification, unrequested redesign, or unrelated game changes.
