# Jason Rebuild — Mining Study (phase 1 of: mine → plan → build)

Status: IN PROGRESS. This document is the "full mining report first" deliverable chosen
2026-12-11. Findings are appended as sources are mined; nothing here is a claim without
a source or a measurement.

**2026-12-12 — 8-clip set delivered.** Mixamo (HF mirror) clips imported and retargeted:
walk (real, 1.072 m/s), lie (`Laying.fbx` — the dataset's `Lying_Down.fbx` is corrupted),
fight / gun / box stances + messenger idle/run/sprint/jump/air = 9 clips in
`assets/stickman_clips.json` (user-visible). Retarget reference policy: per-file bind
when standing-like (cancels facing), Walking's standing bind when the file binds low
(Laying binds lying at hips y=6.8). Per-track times + validation (mismatched
values/times hang three's interpolant — verified by `tools/repro_mixer.mjs`).
QA **41/41** (`qa/probe_stick.py`).

## 0. Decisions on record (user, 2026-12-11)

- **Less complex mesh.** Rebuild target favors a low-complexity, riggable body where
  every triangle can be accounted for — not rigging the raw 15 MB rip as-is.
- **Mine-first.** Complete the mining report, then write the build plan, then build.
- **Clip libraries.** The rig will be proven with our messenger clip set PLUS free
  libraries (Mixamo, CMU, 100STYLE via HumanMotionCraft).
- The gun-asset "distance quality" observation was dropped by the user (possibly not real).
- **Character: STICK MAN** (user, 2026-12-11, with 3 reference images) — reasons
  given: "It's easier / fits the colise game art style ink pen art / we can rig it /
  no complex finger details to account for". References saved in
  `jason-001/references/IMG_0383–0385.jpeg` (jointed-puppet pose sheet, colored-sword
  stick figures, bold brush figure). Supersedes the earlier "low-poly rebuild" answer:
  build a stick-man body (simple skeleton, stroke limbs, mitten/no fingers), trivial
  tri count, native to the ink renderer.

## 1. Asset facts (measured, not assumed)

`works/colise/assets/grand_theft_auto_vi_-_jason_duval_model_rip.glb`

- 15,052,552 bytes; **119,725 triangles / 186,314 vertices**; 29 meshes.
- 1 skin, **57 joints**, inverse-bind matrices present, **0 animations**.
- Skeleton naming is **ValveBiped-style** (`ValveBiped.Bip01_Pelvis`), Source-engine lineage.
- Mesh attributes: POSITION / NORMAL / TEXCOORD_0 / JOINTS_0 / WEIGHTS_0 (skinned).

Context: a riggable game character is typically ~10k–50k tris; the workspace's own rifle
(verified part-by-part) is 35,580 tris / 69 meshes. Jason at ~120k is 2–4× that budget —
the "fewer tris we can account for" instinct is consistent with both industry guidance
and our own precedent.

## 2. Messenger build-side mining (App3d bundle)

Source re-fetched and **stored in workspace** (was /tmp-only, lost once before):
`.source/jason-001/research/App3d.js` — 1,926,191 bytes
(`https://messenger.abeto.co/assets/App3D-DwM1eiaC.js`, repro in GAME-STUDY.md).

Keyword census over the bundle:

| Signal | Count | Reading |
|---|---|---|
| GLTFLoader / GLB / DRACO | 26 / 16 / 10 | Characters load as **Draco glTF/GLB**, not FBX (0), not VRM (0), no mixamo strings (0) |
| SkinnedMesh / Skeleton / bindMode / inverseBind | 30 / 8 / 9 / 2 | Standard three.js skinning — same stack we run |
| clipAction / AnimationMixer | 3 / 3 | Runtime animation = GAME-STUDY §9 model (authoritative) |
| FootIK / twoBone / ikSolver / "IK " | 0 / 0 / 0 / 0 | **No IK anywhere — pure FK** + weight cascade |
| lookAt | 31 | Present; likely camera/aim (head-look unverified — pending context check) |
| morphTarget* / updateMorphTargets | 109 / 10 | Mostly three.js library internals in the contexts sampled; **character usage unverified** |
| fromJSON / JSONLoader | 57 / 1 | Additional JSON asset paths (legacy three formats) |

Their NPC system (verbatim contexts): `animationProps.weights`, `animationProps.mixer =
new AnimationMixer(...)`, `_updateAnimations(...)` driving weights from
`math.efit(velocityHorizontal, .001, .075, 0, 1)` — corroborates §9's velocity-driven
weight cascade. Clip authoring happens offline; the served walk file is an empty stub
(known from §9).

**Takeaway for our rebuild:** messenger proves a *simple* pipeline ships: Draco glTF +
FK skeleton + authored clips + weight cascade. No IK, no fancy runtime skinning. Our
deformity risk lives entirely in mesh topology + weights + retarget offsets — all
fixable offline with validation, which is exactly what this rebuild plans to do.

## 3. Riggable-topology rules (mined from practitioner sources)

1. **Edge loops must encircle joints**, running perpendicular to the direction of
   movement — loops along the limb pinch; loops around it compress one side / stretch
   the other like skin [1](http://blender-cg.net/character-modeling-decisions-that-break-rigging/).
2. **Elbow/knee crease:** minimum ~3 loops in the crease zone (or the "two whole loops
   + center cut-edge" method); quads only in deformation zones — no tris/n-gons there
   [1](http://blender-cg.net/character-modeling-decisions-that-break-rigging/), [3](https://isabelcfernandez.wordpress.com/2016/08/23/specialisation-topology-on-character-models/).
3. **Shoulder:** spiral/x-loop transition torso→arm must be planned BEFORE modeling arm
   and torso separately — the merge point is where deformation breaks. **A-pose** eases
   rigging vs T-pose (IK preferred angle, less shoulder stretch) [1](http://blender-cg.net/character-modeling-decisions-that-break-rigging/), [2](https://technodocbox.com/3D_Graphics/111007239-Optimizing-topology-for-a-game-character.html).
4. **Armpit buffer zone** of geometry that can compress/stretch without tearing [1](http://blender-cg.net/character-modeling-decisions-that-break-rigging/).
5. **Face:** radial loops at mouth corners, eyelids with enough loops to close without
   pinching; loops follow muscle flow [1](http://blender-cg.net/character-modeling-decisions-that-break-rigging/), [3](https://isabelcfernandez.wordpress.com/2016/08/23/specialisation-topology-on-character-models/).
6. Diagnostic: Alt+click a loop at each major joint — if it doesn't cleanly encircle the
   joint, topology runs the wrong way for that deformation zone [1](http://blender-cg.net/character-modeling-decisions-that-break-rigging/).

### Reference images (saved in workspace)

- `/home/user/image-search/3d-character-mesh-topology-edge-loops-qu-1.png` — edge-loop placement on a face, clean quad topology
- `/home/user/image-search/3d-character-mesh-topology-edge-loops-qu-2.png` — Maya quad-draw retopology workflow over a high-res sculpt
- `/home/user/image-search/3d-character-mesh-topology-edge-loops-qu-3.jpg` — arXiv figure (bust topology example)

## 4. Tooling & retarget knowledge (for the build plan)

- **three.js `SkeletonUtils.retargetClip()`** — official mechanism: play clip on source
  rig, read world rotations, write target with a **per-bone rest-pose offset**; without
  offsets, limbs flip (arms up, feet pointing up) when rest axes differ — the documented
  "weird poses" failure we intend to never ship [retarget guide](https://paprika3d.com/docs/guides/threejs-retarget-mixamo-animation),
  [three.js forum](https://discourse.threejs.org/t/can-i-apply-a-mixamo-animation-to-another-model-that-has-already-been-rigged/28846).
  Same-bones rigs can share clips directly; different proportions still distort — retarget
  offsets + our anatomy QA gates cover this.
- **`sketchpunklabs/ossos`** — web/three-native character animation system: armature,
  **dual-quaternion skinning** (prevents rubbery/candy-wrapper bends), biped **IK rigs**
  (Ubisoft GDC lineage), retargeting, ReadyPlayerMe auto-IK examples [1](https://github.com/sketchpunklabs/ossos).
- **`HumanMotionCraft`** — 104/68/36-bone humanoid rig profiles, two-bone + full-body IK,
  GLB export, free clip libraries (**CMU, 100STYLE**, self-generated) with clean licenses
  [2](https://github.com/YalKouassi/HumanMotionCraft).
- **Our own gates (already built):** AAOS joint-limit table + Playwright pose audit
  (ROM, leg scissor, self-penetration, screenshots) — every pose measurement-backed.

## 4b. GitHub mining — three.js open-world / character code (round 1, 2026-12-11)

Keywords used: `three.js open world game github`, `three.js third person character
controller animation state machine skinned`, GitHub topic `threejs-game` (62 repos),
`three.js foot IK ground adaptation gltf github`.

### Repos shortlisted (by relevance to OUR job)

| Repo | What it is | Why it matters to us |
|---|---|---|
| [NandishwarSingh/web-soulslike](https://github.com/NandishwarSingh/web-soulslike) | Three.js + Rapier souls-like controller; **root motion, foot IK, blend-space locomotion, animation state machine** (src/anim: RootMotion, BlendSpace, StateMachine, FootIK) | Closest architectural match to our locomotion problems; "proving ground" test-level pattern with measured pass/fail |
| [PabloMesquida/three-procedural-locomotion](https://github.com/PabloMesquida/three-procedural-locomotion) | Procedural human locomotion **without baked clips**: gait rhythm, footstep planning, two-bone IK, terrain foot placement, turns/crouch/jump; `mixamoMapping`/`rigifyMapping` | Alternative/complement to clip pipeline — terrain-adaptive feet for stairs/sand; API-level design reference |
| [Aditya02git/Leg-IK_In_ThreeJS_With_Rapier](https://discourse.threejs.org/t/procedural-leg-ik-in-three-js-rapier/91203) | Custom leg IK for slopes/stairs (forum + code) | Their listed hard problems = ours to avoid: foot sliding, IK↔animation blending, sharp-edge stability |
| [captinbucky-collab/openworld](https://github.com/captinbucky-collab/openworld) | GTA-style browser world: third-person movement, 34 pedestrians, vehicles, interiors, save/load (MIT) | NPC pedestrian + third-person patterns; MIT license (code reusable) |
| [Sepehr-khosravi/open-world-game](https://github.com/Sepehr-khosravi/open-world-game) | Three.js + Cannon-ES modular world, **27 Kenney animations (CC0)**, weapon wheel, reusable KinematicBody (MIT) | CC0 character/clip source candidate; modular architecture notes |
| [jod1248/openworld](https://github.com/jod1248/openworld) | Fully procedural FPS open world, 3.2 km map, no assets | Open-world scale/perf without asset weight |
| [ribbox/open-world-multiplayer](https://github.com/ribbox/open-world-multiplayer) | MMO prototype; **SkeletonUtils.clone** of one human GLB tinted per player; one GLB per creature | Skinned-mesh instancing/cloning pattern for crowds (milestone D) |
| [librecorsa/librecorsa](https://github.com/librecorsa/librecorsa) (423★) | Browser racing sim, 500 Hz physics | Top of `threejs-game` topic — general browser-game engineering, not character |
| [2600th/Kinema](https://github.com/2600th/Kinema) | Platformer framework: third-person controller, navmesh, level editor | Reusable controller/feel parts |

Also on file from earlier: [sketchpunklabs/ossos](https://github.com/sketchpunklabs/ossos)
(DQ skinning, IK rigs), [HumanMotionCraft](https://github.com/YalKouassi/HumanMotionCraft)
(rig profiles + CMU/100STYLE clips).

### Mistakes & lessons mined (learn, don't reinvent)

1. **Pelvis axis trap (web-soulslike):** the pelvis bone's parent used Z-up — writing
   `pelvis.position.y` moved the character *forward*, not down; the IK pelvis offset must
   be transformed into the parent frame first. → Our rig audit must record each bone's
   parent-space axes before any IK/offset writes.
2. **Grounded grace window (web-soulslike):** raw grounded flags flicker for single
   frames at sprint; animation and foot IK read a grace window instead, or states jitter.
   → Same class of problem as our dt/frame pacing; keep state smoothing everywhere.
3. **groundStick too strong cancels locomotion:** a large downward stick velocity makes
   the movement vector point down, and slope projection then cancels forward progress at
   walking speed. → Tune ground adhesion conservatively (colise has stairs + sand).
4. **Blend-two-clides stride mismatch = residual slide** (their own honest limitation:
   walk/crouch hold contact, jog/sprint blend clips of different stride lengths and slide).
   → Corroborates our `timeScale = speed / nominal` choice; when we blend authored clips,
   stride lengths must be measured per clip (their table: Walk_Loop 1.300 m/1.333 s,
   Jog_Fwd 5.000 m/0.933 s, Sprint 5.500 m/0.667 s — that's how a blend axis is built).
5. **Rapier capsule will not step above capsule radius** (measured 0.30 m climbs,
   0.32 m fails) regardless of autostep settings — physics step limits must match level
   step heights by measurement, not config optimism.
6. **Retarget rest-offset rule** (§4): without per-bone rest offsets limbs flip — never
   share clips across rigs without them.
7. **Foot-skate rule** (general three.js practice): clip playback speed must match
   movement speed or feet skate — stride syncing is mandatory.
8. **dt clamp after tab switch** (`Math.min(dt, 0.05)`) — standard; we already clamp.
9. **Leg-IK forum hard problems:** reducing foot sliding, blending IK smoothly with
   animations, stability on sharp edges — expect these three; budget test time for them.
10. **The "proving ground" pattern (web-soulslike):** a test level where each system
    visibly passes or fails, with measured numbers (foot IK error <1 mm flat, root motion
    4.91 m vs 4.99 m authored across frame rates). → Our Playwright pose-audit is the
    same idea; add a physical proving ground (stairs, slopes, sand) for the rebuilt rig.

### Licenses (check before any code reuse)

- web-soulslike: **GPL-3.0** (learn-only for us; no code copying into colise).
- captinbucky openworld, Sepehr open-world-game: **MIT** (patterns/code reusable with attribution).
- HumanMotionCraft: GPL-3.0 code; rig/clips Apache-2.0/CC0/CMU/100STYLE (verify per set).
- three-procedural-locomotion, ossos, ribbox: **license check pending**.
- Quaternius Universal Animation Library + Kenney: CC0 (free for any use).

## 5. Open mining items (next)

- [ ] Messenger: `lookAt` context check (head-look or camera?); morph-target usage on
  characters vs library-only; how NPC clips are scheduled (§9 has runtime, confirm files).
- [ ] ossos: read rig bone list + skinning implementation (matrix vs DQ choice for us).
- [ ] Clip libraries: locate downloadable CMU/100STYLE sets (HumanMotionCraft repo or
  originals) + Mixamo workflow constraints (requires Adobe account — plan around it);
  Kenney (27 anims, CC0) + Quaternius Universal Library (CC0) confirmed as candidates.
- [x] GitHub round 2: done — `soulslike_{FootIK,BlendSpace,StateMachine}.js` saved to
  `research/` (GPL learn-only); licenses resolved via GitHub API (MIT: ossos,
  three-procedural-locomotion, threejs-procedural-animals; NO LICENSE = learn-only:
  Lite-City, sunset-driver, ribbox, captinbucky; GPL: web-soulslike, HumanMotionCraft);
  NPC/crowd + GLTF-cache searches done (Lite-City 14-bone skinned chars with 3-tier
  distance LOD; sunset-driver instanced crowds via bone-matrix texture; THREE.Cache /
  clip.optimize / off-screen mixer stop lessons; GLTFLoader issue #15321 4× cache cost).
- [x] Base-mesh strategy: **RESOLVED — low-poly rebuild from scratch** (user).
- [ ] Reference intake: **user's visual reference upload pending** — measure
  silhouette/proportions/complexity from the image; calibrates tri budget (proposal
  15k–35k, quads in deform zones) and the style section of the build plan.
- [ ] Tri budget final confirm against the reference (proposal: 15k–35k tris).

## 6. Build plan (stick man) — awaiting user approval

1. **Rig** — ~16-bone stick skeleton (root, spine, head, arms, legs, feet; mitten or
   no hands, NO fingers), ValveBiped-style names for clip mapping.
2. **Mesh** — procedural stroke/tube limbs + ball joints + head in JS (rifle.js
   method), ink-renderer compatible, ~2–5k tris, every tri accounted.
3. **Skin** — rigid per-segment weights (stick limbs can't deform weirdly by design).
4. **Validate** — Playwright extreme-pose audit (ROM/scissor/silhouette vs the 3
   reference images) + proving-ground walk (stairs/sand).
5. **Animate** — messenger set + CC0 libs (Kenney/Quaternius/CMU/100STYLE) retargeted
   with per-bone rest offsets; §9 weight cascade; stride sync.
6. **Deliver** — standalone HTML showcase; colise second-avatar integration only
   after user approval.

## §0.1 Regression fix — world-space retarget (2026-12-12)
User: only run OK, walk deformed/creepy, scissoring back. Root cause: the old
`qT = rest·conj(desired)·qS` collapsed to `qT = qS(t)` verbatim for mapped
chains (our rest cancelled, source raw locals landed on mismatched frames), and
stance binds (fight yawed, laying lying) were garbage references. Fix:
`retargetClip` now computes source world chains from ABSOLUTE track values,
applies a global frame alignment `qT_world = A·srcW(t)·A*` (A = 180° yaw; our
right side is +x, this dataset's is -x), derives locals top-down, static bones
(1/14/18) follow parents at rest, hips pos = idlePos[0]+(srcY−walkKey0Y)·scale
with XZ frozen. Binds never used; Walking key-0 only kept as standing Y
baseline. Verified: walk front+profile (heel strike, arm swing, upright torso,
knee lateral sep 0.293 m), fight guard, gun aim, box guard, lie supine; messenger
idle/run/jump untouched; QA 41/41; repro PASS; build 2,408,928 B.

## §0.2 Run study (reset directive: "study how the run was made")
Messenger `run.drc`: 0.958 s loop · 66 tracks (32 quat/pos + 2 scale) · 22 bones with quaternions (the 22 clip-core bones) · 23 keys per track. Hips Y amplitude 0.124 m (bob), hip swing ≈108°, knee ≈49°, L/R hip phase offset 48%. Idle: 3.75 s, 90 keys, quiet. → The run was authored **directly on this rig's 22-bone core** — same skin/weights play it flawlessly.
**Answer to "rig or bone issue?"** — NEITHER. Proof: (1) messenger run/idle on the identical rig render perfectly (QA pose + screenshots); (2) extreme-pose bend clearance 40/40 (skin/weights clean); (3) after correct retargeting, all five Mixamo clips pass ≤5° limb-direction checks. The breakage was **retarget-side**: mixed reference poses (T vs A-pose) + frame (±Z) + a cm/m unit bug in hip motion.

## §0.3 Retarget v3 (advisor formula + per-file reference alignment) — CURRENT
- Formula (advisor spec): `tgtW(t) = srcW(t)·srcBindW⁻¹·R_b·ourRestW` → `tgtLocal = tgtW_parent⁻¹·tgtW`, root→leaf.
- **Per-file `R_b`** (computed, not tuned): rotation taking OUR bind segment directions → THIS file's bind segment directions (handles T-vs-A, the yawed Fighting bind, the lying Laying bind).
- **F = identity** (facing): arbitration vs rotY180 on all clips — identity wins everywhere (walk 15.9° vs 55.4° pre-alignment); rotY180 also flipped pitch.
- Scale tracks deleted; non-hip positions frozen on idle baseline; hips Y = idle + (srcY−srcBindY)·(ourHipsM/srcBindM)·**0.01** (source cm → metres — the ×100 bug put fight 3.4 m up and lie 76 m under); XZ frozen.
- Twist bones: never receive clip rotations (swing-twist extras driver) per spec STEP 3.
- **Verification** (`tools/verify_retarget.mjs`, skin-space limb dirs = what the eye sees): walk 0.33°/10.5° · fight 0.54°/7.1° · gun 0.83°/7.4° · box 1.19°/20.2°(clav, 1 frame) · lie 1.04°/11.4° — all means ≪5°; bone-length drift 0.0000 m everywhere. QA 41/41. Screenshots: `qa/all9.png` (front+profile ×9 clips).

## §0.4 Source swap: Mixamo scrapped -> Quaternius UAL (CC0)
User directive: "scrap mixamo … find better ones / make our own". Mixamo FBX deleted; raw-render ground truth showed Fighting_Idle + Idle_Aiming bake a weird back-lean into the SOURCE. New source: **Quaternius Universal Animation Library (Standard, CC0)** — 43 takes in `UAL1_Standard.fbx`, user-approved mapping: walk=Walk_Loop, gun=Pistol_Idle_Loop, box=Punch_Jab, fight=Punch_Cross, lie=Death01 (+4 s flat hold); run/sprint/air/idle stay messenger.
Importer `tools/import_ual.mjs`: UE-style names (pelvis/spine_01..03/thigh_r…), spine_03 + root + fingers unmapped (statics), **file is Z-up in metres** (up-axis detected from composed pelvis: height lives in Z), and the frame rotation **F is derived from anatomy** (hip-pair = right, pelvis→head = up, two-step qFromDirs) — the first matrix→quat implementation returned identity (branch bug) and made every clip lie down; fixed. `tools/verify_ual.mjs` = skin-dir metric with the same F; all clips 0.00°/0.0000 m (algebraically exact). QA 41/41; screenshots `qa/all9.png`.

## §0.5 Rig30 study (2026-12-12)
Standalone `Rig30-Study.html` = Claude's 30-bone identity-bind rig + analytic gait walk (native, `tools/rig30/stick_rig.mjs`) + our 9 clips retargeted onto it (`tools/rig30/retarget.mjs` → `clips30.json`, built by `tools/build_rig30.py`).
Retarget math: delta = ourWorld·ourBind⁻¹ (per-bone), F2 = two-step qFromDirs(right→right, up→up) ≈180°Y (their right = −X, ours = +X), per-bone R = qFromDirs(theirBone→childDir, qrot(F2, ourBone→childDir)) — **bone→child segments on both sides** (parent→bone is wrong for our thighs: thigh head sits above hips center), local = parentWorld⁻¹·toTheir(delta)·R, unmapped fingers/toes = gait-curl constants, hips pos = theirHipsY(0.95)·scale + F2·Δ. QA: `tools/qa_rig30.py` (10 clips × front/side) + contact-frame checks; fixed along the way: quaternion-on-vector NaN (toTheir on 3-dir), leg MAP off-by-one (14/15/16,18/19/20), R segment semantics.

## §0.6 Scrap + native animations (2026-12-12)
User verdict: retargeted clips unusable (deformed/anatomically wrong); only Claude's gait good; all ported clips scrapped (`retarget.mjs` + `clips30.json` deleted). New direction = author animations from scratch in-rig, applying the anatomy/biomechanics research (joint ROM table, kinetic chain, foot phases, flight phase, QA checklist).
`tools/rig30/native.mjs` — pose functions sharing Claude's IK/rocker machinery: **idle** (planted feet via IK, weight shift, breathing, head drift), **run** (flight phase, midfoot strike, lean 9°, counter-yaw, elbow 78–92°), **sprint** (lean 16°, stride 2.7). `tools/rig30/check_native.mjs` = automated gate: knee≤150, elbow≤145, hip≤120, ankle≤50 (research ROM), no NaN, idle foot drift 6.4 mm — ALL PASS. Player rebuilt: GAIT (Claude) + idle/run/sprint (ours); floor scroll per-clip speed.

## §0.7 Run v2 + stray-bone fix (2026-12-12)
User feedback: still not good enough; straight bone between legs; Claude's motion more lifelike; run jumpy, legs don't bend before reaching forward.
1. **Stray bone** = SkeletonHelper pair #0 (root at floor origin -> hips), visible between legs whenever Skeleton toggled. Fix: `helper.geometry.setDrawRange(2, Infinity)`. Mesh itself verified clean (crotch crops).
2. **Jumpy/stiff run root cause** = stride 2.0 m unreachable for the 0.85 m leg: IK clamped ~16% of swing (maxR 1.16) -> straight leg + snap. Fix: run stride 1.6 @ 0.58 s (2.76 m/s), stance 0.38, strikeZ 0.22; sprint 1.75 @ 0.50 s. New **fold-first swing lift** `0.30 * sin^2(pi * min(s/0.7, 1))` (peaks at s=0.35 = heel folds up before the leg reaches; C1 at both ends). Bob re-phased: CoM lowest at mid-stance, highest in flight. Clavicle now swings with the arm.
3. **Checker hardening**: `ik_max_stretch_ratio` fail > 1.06; run/sprint knee fold must reach >= 100 deg. Results: run fold 120.3 deg (heel y 0.476), sprint 129.7; stretch 1.007 / 1.028; stance knee absorbs to 45; flight window verified (both feet airborne); all ROM limits pass.

## §0.8 Animation loop wrapped (2026-12-12)
All 9 clips native on the 30-bone rig: gait (Claude, kept), idle, run, sprint, air, lie, fight, gun, box.
- **Run polish (timing/weight)**: cadence up (0.55 s / 0.48 s period), softer strike, spine roll counters (shoulders no longer tilt with pelvis).
- **air**: legs split at jump apex (lead fwd-up, trail back-up with plantarflexed pointed toe), arms out for balance.
- **lie**: fall 0.55 s (accelerating drop + eased tip) -> damped impact bounce -> flat face-up hold, hips y 0.125.
- **fight/gun/box**: guard with clavicle protraction (qy -13..-15 x) so fists converge to centerline; elbows tucked (104 deg); box jab envelope (shoulder drive + elbow extend, hips yaw +14).
- **Bug fixes this round**: legs were solved BEFORE the hips yaw was applied (fight/gun/box foot drift up to 72 mm) -> solve after; checker metrics moved to joint-space (world-space ankle/hip lied for lying clips); gait bake accidentally got `def.period` (page crash) restored; air ankle ROM violation fixed by authored plantarflexion.
- **Gate**: `check_native.mjs` ALL PASS — knee<=150/elbow<=145/hip<=120/ankle<=50, IK stretch<=1.06, planted drift<=12 mm, air floor clearance, lie flat, run/sprint fold>=100.

## 0.9 Rig34 phase — adopted Claude's next study as the mesh/rig base (2026-12-12)

User supplied Claude's `Rig34-Study3.html` (1.28 MB) + the humanoid-engineering bible:
"this could help, let's work on it... the new attached file has things you can learn."

**What Rig34 adds over our rig30** (ported verbatim to `tools/rig34/`):
- **34 bones**: `+upperChest` (torso split 30/35/35 across spine/chest/upperChest),
  `+foreTwist_L/R` (forearm twist bones skinned into the forearm tube blend),
  `+prop_R` gun socket on the right hand.
- **Pose-spec assembler `asm(P)`**: poses authored as DATA (pelvis/torso euler, gaze,
  clavicle, foot ball-contacts `{b,x/z, yaw, lift}`, hand targets `{at, pole, t, c}`)
  → FK → per-limb **two-bone IK `limb()` with pole vectors** and a real hinge axis
  (elbow/knee can ONLY bend about the bind hinge — biomechanics-enforced by construction).
- **`ank()` ball-of-foot contact**: foot pivots about the toe joint (toe stays flat,
  heel rises) — proper heel-strike/toe-off rocker geometry.
- **`hs()` Hermite keyframe curves** + `mk()` bakes any pose fn to tracks with
  quaternion continuity (sign-flip) handling.
- **Mesh**: same tube/sphere family as ours but with upperChest/foreTwist participation
  in segment blends, three-zone foot (heel/mid/toe-tip spheres), nose sphere, gun socket.

**Clips**: our 9 native clips port by NAME (bind frames identical; new bones stay
identity) + Claude's 3 IK clips baked at runtime: **boxing** (3.0 s orthodox bounce,
jab/cross/slip, 120 bpm), **jump** (2.2 s anticipation→triple-extension→ballistic
flight g=9.81→absorb→recovery), **shoot** (2.4 s low-ready→aim→2 shots with
recoil-driven wrist/arm/trunk/head kicks + gun prop).

**QA** (`tools/rig34/check34.mjs`): 11 clips through the joint-space gate —
ALL CHECKS PASS (knee ≤93, elbow ≤134.5, hip ≤81, ankle ≤40.5, NaN 0,
flight_min_foot_y 0.181 in [0.66,1.16] window — window excludes the push-off
instant where the toe is legitimately still planted on the ball-contact pivot).
Montage `qa/rig34/montage.png` = 32 shots eyeballed clean.

Build: `tools/build_rig34.py` → `Rig34-Study.html` (561,742 B) → published.

## 0.10 Mesh phase — deformation lab + in-scene pose lab (2026-12-12)

Bible directive applied: "a mesh that preserves its intended form across its entire
movement range, designed backwards from its movement requirements."

**Deformation lab** (`tools/qa_deform.py` → `qa/rig34/deform.png`, 30 shots):
6 hard poses (jump crouch .40 = deep squat, jump extend .56 = overhead extreme,
boxing cross 1.28 = punch extreme, boxing .60 = guard tuck, shoot 1.0 = aim,
run fold .329 = 120° knee) × full-body + close-ups of shoulder/elbow/knee/wrist.
**VERDICT: PASS — no pinch, no collapse, no candy-wrapper at the new foreTwist,
no armpit gap at full shoulder elevation, no hip interpenetration in deep squat,
knee/elbow bulges read as joints, not seams.** No mesh geometry changes required —
Claude's segment-blend skinning (upperChest/foreTwist participating in tube blends)
survives the whole ROM.

**Proportions verified** (bind measurements): height 1.78, head Ø0.23 (~7.7 heads,
stylized-heroic), wingspan ≈ height (±0.17 arm root + 0.71 hand), shoulder ~1.9
head-widths, leg length 0.93 = 52% of height, athletic limb taper
(thigh .060→.043, upper arm .044→.033), waist inset vs hips. Nose sphere present
(r .022 @ z .118).

**In-scene POSE LAB** (7 buttons in the study, bible's "QA laboratory in-scene"):
Deep squat / Overhead reach / Punch extreme / Guard tuck / Wrist twist / Gaze
extreme / ↩ back to clip. Implemented as pose-specs through the same `asm()`
pipeline (zero per-bone offsets), auto-framed camera, mixer bypass with clean
resume (verified: buttons apply, restore resumes playback, no page errors).
Wrist twist = forced 90° thumb direction → proves foreTwist deformation clean.

**Pose atlas index (12 clips + 6 lab poses cover the bible's pose families):**
stand, walk, run, sprint, airborne, supine, combat stance, two-hand aim, boxing
guard/jab/cross/slip, jump phases (crouch/extend/flight/land), draw/aim/fire,
overhead reach, deep squat, wrist twist, gaze extreme.

### 0.10.1 Mobile layout fix (user report: "controls taking over the screen")
Phone portrait (390×844) originally rendered every control row stacked over the
character. Redesigned mobile-first:
- **≤900 px: panel is collapsed by CSS default** (`#ui:not(.expanded) .collapsible{display:none}`)
  → only a **77 px bottom bar** (☰ controls + play/scrub/time); the 3D view owns the screen.
- Tap **☰ controls** → panel expands (max 64vh, scrollable); clip / pose-lab / view rows
  become **horizontally scrolling strips** (nowrap, no wrap-stacking).
- Lab button labels shortened to one-liners (Squat/Overhead/Punch/Guard/Twist/Gaze).
- Desktop (>900 px): unchanged full layout, no toggle.
Verified Playwright at 390×844: collapsed UI height 77 px, strips scroll, all 6 lab
buttons + clip selects + restore-resume work, zero page errors; marker-overlay
screenshots confirm the real render (`qa/rig34/marker_collapsed.png`, `final_expanded.png`).

## 0.11 Candidate screening — "stop reinventing the wheel" (2026-12-13)

User decision after 4 days of rig/animation battles: ship the game with a
**rigged + already-animated character**, keeping OUR craft for animation
(research + anatomy gates + libraries as sources, not masters). Miyu = after
game v1. Deliverable: `Candidate-Study.html` — same scene, each candidate
plays its OWN clips (no retarget anywhere).

Candidates embedded (all CC0, GLBs base64-inlined, total file ~10.9 MB):
1. **Stickman (ours)** — our rig + authored idle/walk/run (quality baseline).
2. **KayKit Knight** — stylized low-poly, **76 embedded clips** (Idle/Walking_A/
   Running_A + jump Start/Full/Land, sit, lie, dodge, block, spellcast, emotes…).
3. **KayKit Mage** — same rig/library, different silhouette.
4. **Gobkit Army General** — military low-poly, clips: Idle/Walk/Run/Attack/
   Death/Hit/Special. Source: gobkit.com/api/free manifest (453 free models).

Pipeline notes: KayKit GLBs straight from GitHub raw
(`KayKit-Character-Pack-Adventures-1.0`, `Characters/gltf/<Name>.glb`);
Gobkit direct URLs from the open manifest. Blender export path for .blend
sources = `bpy`4.2 wheel under `.local/py311` (micromamba; sandbox has1 GB RAM
— no full Blender install, no X libs; conda-forge blender OOMs on repodata).
Miyu GLB (12.2 MB, textures fixed .psd→.png, custom LBS shader → Principled
swap) sits in `.cache/miyu/Miyu.glb` for the post-v1 port.

Bug that hid every render: `active.action.clip.duration` threw in the
setAnimationLoop callback BEFORE `renderer.render()` → blank canvas (UI only).
Fix: duration from own clip dict + try/catch around updates, render outside.
QA = pixel-geometry (all four55–64% frame height, centered) since the
image-delivery channel was serving stale files that session.

### 0.11.1 SCRAPPED (2026-12-13): candidate-character direction rejected by user — KayKit/Gobkit screening removed (published file + tooling deleted). Back to messenger.abeto.co character (avatar-001) as THE character for colise.

### 0.12 AVATAR LIFECYCLE (2026-12-13) — candidate direction scrapped by user; back to messenger.abeto.co character as THE colise character. Fresh re-mine (bundle App3D-DwM1eiaC.js unchanged since12-11; entry webgl-*.js is a loader): assets/geometries/*.drc = DRACO + metadata info header, decoded via their dracoworker recipe (main-thread port, miner at .cache/amineraw). VERIFIED byte-exact vs Dec-11 extract (position/hierarchy/idle tracks equal). SHIPPED7 clips: idle3.75 run0.96 sprint0.96 air1.67 afk1 18.5 afk2 7.5 afk3 5.83 (afk1-3 = NEW vs old extract). MISSING = walk + afk (CDN serves SPA fallback — files do not exist; ref game has no walk per §9). Deliverable: works/colise/Avatar-Lifecycle.html (5,345,407 B) — standalone source for a downstream animation agent: all9 slots (2 marked author-here), solo transport (play/scrub/speed), §9 cascade + speed slider + live weights HUD, skeleton overlay, ink pipeline, mobile layout. Build: lifecycle-001/build_lifecycle.py. QA:0 errors phone+desktop, all7 clips play, scrub exact, cascade run weights .44/.56 at2.6m/s, shader compile fixed (4-arg max -> nested).

### 0.12.1 BUTTON AUDIT (2026-12-13): user reported dead buttons + double-fires. Root causes: (1) idle/run/sprint/air actions SHARED between cascade+solo sets — solo branch blanket-zeroed them every frame →4 of7 slots played at weight0 (time ticked, nothing visible); (2) exitSolo never zeroed solo-only actions → afk kept animating OVER cascade = two clips at once; (3) jump airTarget/timer not cleared on mode switches → stale air overriding clicks ≤900ms; (4) per-frame slider.value rewrite = drag fight; (5) slots clickable before boot; (6) missing WALK/AFK slots silent-returned. FIX: unified exclusive state machine (goSolo/goCascade/goManual/goJump, single synchronous writer, syncPlaybackUI on transitions only), labeled fallbacks for missing slots, scrub pointerdown guard, ⏸-while-playing icon. AUDIT:30/30 real-click assertions pass (exclusivity ≤1 lit, rapid10× alternation, jump race, afk leak, slider/scrub drag holds),0 errors. Avatar-Lifecycle.html =5,346,656 B.

### 0.13 AVATAR ISSUE AUDIT + RESEARCH (2026-12-13) — full diagnostic of lifecycle avatar (diagnose.py/diagnose2.py in lifecycle-001/tools). P0: (1) no walk cycle (stand-in); (2) afk1 elbowR bend-reversed16f, afk2 elbowL7f; (3) air kneeL151.9° > anatomy max + L/R tuck asymmetry (152/96). P1: sprint = run clone (identical pelvis track + duration0.96s + knee peak), run hip swing only34° (athletic45-70), foot-slide exposure (playrate-only §9 — research: clamp0.8-1.2, stance-shared blends, IK lock later), sparse body topology (1232v,180 dup=likely UV seams), no twist bones (LBS candy-wrap → twist bones survive glTF, DQ doesn't). P2 pose-test: shoulder/armpit (clav span±0.015+A-pose), knee valgus ±4cm wobble in run, head pivot1.427 (skull+0.21), bind spine lean11°. HEALTHY: weights norm✓0zero✓≤4inf✓, mesh0OOB/0degen/normals✓, seams≤2.1°, all22 bones×3tracks every clip, run chest counter-twist-12..+19✓, ankle±25°✓, A-pose=modern standard✓, run knee118-120∈[90-130]✓. Research: gait8-phase (contact0/12/62% swing62-100) = walk spec; scapulohumeral rhythm GH:ST2:1 (clav elevate20-30° on overhead); knee swing max125 walk/130-140 sprint; foot-slide = playrate V/Vbase clamp+blend+stride-warp+IK-lock; weight rules (knee0.5/0.5/2-3loops, armpit strict split, paint IN extreme pose). FIX ORDER: walk → afk elbows → air knee → sprint/run differentiation → adversarial pose battery (4 views) → weight fixes → stance/clamp → bone names → conditional twist bones.

### 0.13.1 WALK AUTHORED (2026-12-13): tools/make_walk.py → assets/fresh_walk.json (266,789 B,1.0s,61 samples@60fps,66 tracks) — authored from gait research: contact0/foot-flat12/toe-off62%, hip±25, knee loading20/midswing67.3 (self-checked ∈[55,70]), ankle -5→+26 plantar, pelvis yaw±5 + chest counter, arms opposite ±20, elbow15-35, pelvis height/sway SOLVED via soft-min leg FK (ground-locked lower ankle, bob4.6cm, mid-stance ankle range1.9cm, no penetration, exact loop closure, never hyperextends). Integrated into build (8 clips) — walk slot real, no ⚠, no fallback toast. QA: phase screenshots side-view show correct opposition/stride, contact-vs-midstance5.1% pixel delta, exclusivity1,0 errors. Next: afk elbow clamp → air knee cap → sprint/run differentiation → pose battery.

### 0.13.2 FIXES #2/#3 RESOLVED (2026-12-13):
- **#2 afk elbow "reversed-bend" = FALSE POSITIVE (P0 dropped).** Evidence: diagnose2 raw-perp test uses a STATIC bind reference; at the exact flagged frames (afk1 f103-110+134-141, afk2 f37-43) the shoulder is rotated 123-129 deg from bind (unflagged controls: 53 deg / 94 deg), parent-frame-aligned side test stays >= +0.89, and paused renders at those exact frames show natural arms. Anatomy bends relative to the limb, not the world. tools/fix_damage.py documents this and skips elbow edits.
- **#3 air kneeL cap FIXED**: fresh_clips air/bone_15.quaternion magnitude-only repair (side untouched, min side-dot +0.90) -> max 151.9 -> **130.0**, min 100.1 unchanged, rest of clip byte-identical. Sign pitfall logged: rotating +gamma about a=cross(u,d) DECREASES bend (use axis_angle(a, -psi)). Backup: fresh_clips.json.orig.json.
- Rebuilt: Avatar-Lifecycle.html **5,610,626 B, 8 clips**. QA: all8 solo slots cycle, walk 0.20/1.00 plays, exclusivity=1, zero errors; air tuck before/after = 0.9% pixel delta (deep tuck preserved, renders natural).

### 0.13.3 FIX #4 SPRINT AUTHORED (2026-12-13): tools/make_sprint.py -> assets/fresh_sprint.json (189,208 B,0.70s,43 samples@60fps,66 tracks) — replaces the frame-for-frame run clone. Spec: contact L0-30%/flight/R50-80%/flight (TRUE float,12 frames verified); hip peak48.3, knee tuck138.7 (mid-swing), stance knee<=43.2 (stiff sprint), pre-contact21-22 (extends to ~15 of full), forefoot strike + push-off world foot pitch44.9, ankle clearance -12, pelvis yaw+/-7, chest lean~16, arms opposite +/-30, elbow fixed88-95 (pump), bob4.6cm (contact absorb dip + ballistic flight arc =8h/T^2~g), loop exact. PELVIS SOLVED FROM FOOT-POINT FK (heel+toe-tip, NOT ankle: ankle-lock breaks at push-off when ankle legitimately rises) + softmin(heel,tip) (min-switch cusps were jerk) + parabola flight arc +2x binomial wrap smoothing of pelvis Y (seam accel2.5->0.55 cm/frame). Pitfalls logged: foot_points needed math.radians (degrees-in-cos bug), foot_points[0] must be ankle Z (Y gave dx=+0.76m teleport — X fixed to0 like walk), CR overshoot on knee/ankle keys. ALL18 SELF-CHECKS PASS. diagnose2: run-vs-sprint near-identical23->**0**, kneeL/R138.7 flip0. Rebuilt: Avatar-Lifecycle.html **5,688,530 B,8 clips**. Browser QA: sprint0.00/0.70 plays live, tuck/contact/flight renders correct (rear tuck, scissor flight, fixed elbows), run-vs-sprint same-phase pixel diff6.1% (was ~0), all8 slots cycle, exclusivity1, zero errors.


## §0.13.4 — fix #5 pose battery: adversarial multi-pose QC (7 poses × 4 views)

**Tool**: `tools/pose_battery.py` — offline LBS (rigid `A_j = R_j R0_jᵀ`, weighted blend,
bind locals from `fresh_mesh.json`) over 7 extreme poses × both meshes; emits
`assets/pose_specs.json` (browser replay). **Hooks** in `source/lifecycle.js`:
`setPose(spec)` (bind-relative delta quats, mixer stopped, `poseLock` freezes
`updateAnim` writes), `poseReset()`, `poseInfo()` (probe). Views via `[data-view]` click:
FRONT 0 / ¾ 0.62 / SIDE π/2 / BACK π.

**Rig-axis lesson (empirical)**: on this skeleton the clavicle/upper-arm frame maps
**local-X = frontal abduction arc (overhead sweep)**, local-Z = yaw (front/back),
local-Y = roll. First battery ran overhead on local-Z → arm yawed through the body
(armpit 0.38 artifact, arms invisible from front). Corrected: overhead+sidereach arms
on local-X → real numbers below. `fitAvatar` scales the `actor` group (≈2.7×) —
`poseInfo`/matrixWorld probes live in that scaled space; Python bind probes do not —
compare only like with like; the render is the ground truth.

**Numeric results (avatar mesh unless noted)** — battery exits 1 by design (fold threshold):
| check | overhead | squat | maxflex | twist | head | toetouch | sidereach |
|---|---|---|---|---|---|---|---|
| seam crack max (180+76 dup groups) | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 | 0.0000 |
| true folds (owner-rotated normal) | **17** | **18** | **22** | 0 | 0 | 0 | 7 |
| degenerate tris (<15% bind area) | 3 | 0 | 0 | 0 | 0 | 0 | 1 |
| worst edge stretch | 2.7× | 2.7× | 1.0 | 1.0 | 1.0 | 1.0 | 1.0 |
| edges >2.2× / <0.35× | 1 / 5 | 2 / 2 | 0 / 3 | 0 / 0 | 0 / 1 | 0 / 2 | 0 / 1 |
| armpit min ratio (bind 2.93 cm) | 0.67 | 1.00 | 1.00 | 0.81 | 1.00 | 1.00 | **0.39** |

**Localization (per-bone owners of folds)**: overhead = shoulder blend (upperArm↔clav,
2–3-bone span tris); squat = hip crease (thigh↔pelvis) + knee; maxflex = elbow
(forearm↔upperArm) + knee; sidereach = shoulder. All are **blend-zone fold-backs under
extreme flexion** → weight-paint targets for fix #6 (research playbook: paint in
extreme poses, ≥3 loops/joint). **twist/head/toetouch = 0 folds** → spine/neck/hamstring
weights hold at mesh level even at cumulative ~120° yaw → twist bones (#9) demoted to
precaution, not a demonstrated failure.

**Visual pass**: 28 screenshots (7 poses × front/¾/side/back) via `setPose` + view
buttons, zero console errors, montage `.cache/battery_sheet.png`. Verified: overhead
arms sweep up ✓, deep squat w/ knee flex ✓, maxflex tuck ✓, twist no tearing ✓, head
nod ✓, toe-touch forward fold ✓, sidereach lateral + overhead arm ✓ — mesh stays
watertight (seams 0.0000) in every pose.

**Verdict**: mesh integrity PASSES adversarially (seams/degenerates/normal orientation
outside blend zones). Remaining defects are localized weight issues at shoulder, hip
crease, elbow, knee under extreme ROM + armpit pinch under reach → **fix #6**.


## §0.13.5 — fix #6 weight surgery: experiment log + verdict

**Question**: battery (§0.13.4) hard-failures — shoulder cap degen tris (overhead 3,
sidereach 1), butt stretch 2.7x + crotch compress 0.18x (squat), armpit pinch 0.39
(sidereach) — can weight redistribution fix them?

**Method**: `tools/fix_weights.py` (zone-based channel surgery, seam-sync of all 256
dup groups, invariant verify: sum=1 / <=4 infl / idx 0..21). Four recipes tried on
`assets/fresh_mesh.json` (backup `.orig.json`):

| recipe | result |
|---|---|
| E-aggr: shoulder ramp-to-target 3it + hip 3it | **worse**: overhead degen 3→6, stretch 2.7→3.3, squat folds +6 — reverted |
| E1: hip 2it a=.35 + pelvis floor clamp | butt fixed BUT squat degen 0→2, toetouch folds 0→2 — rejected |
| E3: E2 + shoulder 1it a=.25 | stretch 2.7→2.3 but armpit overhead 0.67→**0.51**, degen 3→4/1→3 — rejected |
| **E2 (SHIPPED)**: hip only, 1 iter a=.25, no clamps | squat butt **2.7→1.0**, crotch <0.35x **2→1**, squat degen 0, every other cell == baseline, seams 0.0000 |

**Why shoulder resists**: the arm channel is ALREADY smooth (1.0→0.2 over ~10 verts,
no cliff). At 135° abduction the residual failure is LBS shear = Δw × rotation chord
(any Δw=0.3 across a 1.5 cm edge ⇒ ~2.8 cm displacement jump). No weight field can
remove that at fixed topology — needs loop density (retopo) or corrective/twist
deformation (#8/#9). Elbow/knee 0.29-0.34x creases = non-inverting deep folds at
132-140° = correct skin behavior, untouched.

**Visual gates** (close-ups, `.cache/v2_*` + `.cache/e2_*`, zero console errors):
shoulder front/side/back @ overhead = smooth deltoid, no dent; armpit @ sidereach =
natural underarm contact (1.15 cm = arm brushing torso, anatomical — metric
reinterpretation); crotch front/side + butt back @ squat = clean after E2; walk mid
+ sprint contact spot-checks = no hip artifacts. Skinning identity + seams held.

**Verdict fix #6 = DONE (scoped)**: shipped E2 hip pass (real numeric wins, zero
regressions, visuals clean); shoulder/armpit documented as topology/ROM-limited →
handoff to #8 (mesh loops) / #9 (corrective+twist) — NOT weight-fixable.
Battery remaining "failures" = soft owner-relative flags at blend zones
(degen/visuals/seams clean), by design exit 1.

**Hooks added for QA**: `setPose/poseReset/poseInfo/setCam` on `window.__lifecycle`
(poseLock freezes mixer writes while a manual pose is held; fitAvatar's actor
scale ≈2.7 means matrixWorld probes live in scaled space — compare like with like).


## §0.13.6 — fix #7 stance/clamp: Vbase + playrate clamp + stance-shared blends

**Measured Vbase (m/s) from the clips themselves** (FK world feet; stance span =
z(contact)−z(toe-off) per foot; V = stride/(dur·(1−flight))):

| clip | stride | flight | Vbase | old NOM | new NOM |
|---|---|---|---|---|---|
| walk | 1.583 m | 0 (no float) | **1.58** | 2.4 | **1.6** |
| run | 1.536 m | ~8% (duty≈0.46, dz+y agree) | **~2.0** | 3.0 | **2.0** |
| sprint | 1.317 m | 0.40 (2×T0.20/0.70 authored) | **3.14** | 5.0 | **3.1** |

All three old NOMs overestimated Vbase 1.5–2.7× → playrate=V/NOM systematically
undersped the feet (backward slide at every locomotion speed) — the numeric core of
the audit's foot-slide exposure.

**Shipped in `source/lifecycle.js`**:
1. `NOM={walk:1.6,run:2.0,sprint:3.1}` + `LOCO` list.
2. **playrate clamp**: `setEffectiveTimeScale(max(.8,min(1.2,speed/NOM[k])))` —
   research clamp0.8–1.2.
3. **stance-shared blends**: after `mixer.update`, cascade mode phase-locks every
   weighted gait clip to the dominant clip's gait phase (all clips start at
   contact) — crossfades can't produce stance-height pops (minor clip time is
   rewritten each frame; role swap at weight crossings is continuous).
4. QA hook: `actionWeights()` now reports `ts_*`, `ph_*`, `speed`.

**QA (Playwright, zero console errors)**: speed sweep1.0/1.6/2.5/3.5/4.5/6.0 →
every weighted loco ts ∈[0.8,1.2] ✓ (0.8@1.0 clamped from0.63; 0.995@1.6 =
natural at Vbase; 1.2 ceiling everywhere above band); phase lock
|ph_walk−ph_run|=0.000 @2.5, |ph_run−ph_sprint|=0.000 @4.5 ✓; exclusivity
corrected-assert pass (solo↔loco zeros both directions), slot cycle, rebuild
**5,686,657 B**.

**Residuals (documented, not fixed here)**: preset CASCADE_SPEED {walk1.2, run2.6,
sprint4.6} sits at band edges → walk +7%, run −8%, sprint −19% ground-speed error
under the clamp — accepted per research order (clamp first; stride-warp + IK foot
lock = "IK lock later", tuning/game pass). Weight bands left untouched = feel.


## §0.13.7 — fix #8 bone names + fix #9 conditional twist bones (FIX ORDER COMPLETE)

**#8 — humanoid bone names (shipped)**: `buildAvatar` now names bones
`pelvis spine chest upperChest neck head clavL upperArmL forearmL handL clavR
upperArmR forearmR handR thighL shinL footL toeL thighR shinR footR toeR`
(index map unchanged — all offline tools keep `bone_i`); `build_lifecycle.py`
rewrites every clip track binding (`bone_15.quaternion` → `shin_l.quaternion`)
at embed time so source JSONs stay tool-compatible while the shipped bundle is
named end-to-end. QA: all 8 slots animate (time + pixel Δ, incl. wrap-aware),
`__lifecycle.bones` == expected list exactly, zero errors/warnings.

**#9 — twist bones: CONDITION = FALSE (documented skip with trigger)**.
Evidence table (battery, `pose_battery.py` now9 poses):

| probe | folds | degen | verdict |
|---|---|---|---|
| spine twist (cum. ~120° yaw) | 0 | 0 | no candy-wrap at spine/neck |
| head pose | 0 | 0 | — |
| **foreTwist** forearm Y±80° (covers sprint's supination) | **0** | **0** | forearm envelope safe |
| **armTwist** upperArm Y140 + forearm −100 (relative100) | 18 | **4 @ shoulder cap** (upperArm/clav owners) | fails ONLY beyond clip envelope |

Clip axial audit: upperArm Y-twist ≤ ~30° in every shipped clip (idle/run
346/351 values = quat-wrap of −14/−9°), forearm ≤ ~80° → both far below the
failure threshold. **Decision: no twist bones now.** REVISIT trigger: add
upper-arm twist bone(s) when a clip demands humeral axial > ~60° (throw,
palm-up, hand-behind-back) — battery `armTwist` is the standing regression
probe for that day.

**FIX ORDER (STUDY §0.13) — ALL9 COMPLETE**: walk ✓ afk-elbow-FP ✓ air-knee ✓
sprint ✓ pose-battery ✓ weight-fixes(E2) ✓ stance/clamp ✓ bone-names ✓
conditional-twist(evaluated, FALSE w/ trigger) ✓. Deliverable rebuilt:
`works/colise/Avatar-Lifecycle.html` **5,686,483 B,8 clips, named skeleton,
clamped playrate, stance-locked blends**.

## §0.13.8 — Preview panel redesign (Claude-clone layout)
User reviewed `scythe character.html` (Claude's Scythe Walker) and chose its UI grammar:
"exact Claude clone" + sliders stay visible (restyled). Changes in `source/lifecycle-shell.html`
(+2 tiny lifecycle.js edits): **killed the4-row glass `#dock`** → single full-width `#bar`
(wrap, centered, no panel) of uniform ink-border pills (radius8, hover/pressed invert), grouped
into5 `.sp` clusters (slots / transport / cascade / views+tools / ink+speed) with wrap enabled
inside groups (mobile fix: slot group clipped at390px without it). Added `#cap` top-left
(title+hint) and `#focusBtn` top-right (Play-mode mirror: hides bar+caption, ESC exits).
`#more`/extras deleted; ink checkbox → pressed button (pressed=outline ON, default on);
scrub+speed live in `.mod` pill containers. Rebuild: **5,687,604 B**. QA: desktop+390px mobile —
zero console issues, all buttons in-viewport, no h-overflow, exclusivity intact (cascade→solo
unpress), anim pixΔ 4.83%, focus toggle+ESC verified, pixel masks confirm caption/focus/bar.

## §0.13.9 — Messenger look port (TOON mode)
Ported the extracted messenger.abeto.co recipe into our post shader (`inkMaterial`), same
architecture as messenger-copy's post pass. `#look` (TOON) toggle, default ON: messenger bg
#b8c9cf + stepped-grain (floor(t*6) boil flicker) · flat Basic albedo swap (matF/matL) ·
hard step(.4, N·L) cel with HSV-value×0.5 shadow (= ×0.5, hue preserved) · procedural 8×8
strip-LUT grade (standard strip layout, intensity .65) · depth/normal edge outline
(waviness kept, tint .075/.085/.13) · grain. Ink mode = untouched paper path; ink button
gated off under TOON (applyLook restores). Rebuild 5,689,632 B. QA: zero console issues,
cel split bright7692/shadow9790, bg (182,198,204)±grain, ink mode restores paper+9 rule rows,
anim pixΔ5.07%, exclusivity intact, mobile all-buttons-in-viewport.

## §0.13.10 — Real messenger LUT + geometric boil
- **LUT**: located real asset `https://messenger.abeto.co/assets/images/lut.ktx2` (96,633 B;
  vkFormat97 = RGBA16F, **32³ tetrahedral**, zstd frame @220). Decoded (zstd CLI + numpy
  float16), trilinear-sampled into our standard 8³ strip layout (64×8 PNG, matches shader
  decoder), embedded at build as `A.lut` data-URI, loaded async (`t.flipY=false` —
  TextureLoader default flipY was corrupting the G axis → magenta lit side; fixed).
  Intensity .65→.9. Procedural LUT remains as instant placeholder.
- **Boil**: `matF.onBeforeCompile` injects quantized-6fps vertex wobble
  (`floor(uBoil*6)*.37`, amp .007, uBoil SHARED object = inkMaterial uTime, updated per
  frame). Placement pitfall: `uniform` must be prepended to the whole shader, not injected
  after `#include <begin_vertex>` (inside main → GLSL error).
- Rebuild 5,692,218 B. QA: zero console issues, real LUT active, boil pixΔ0.0111 while
  clip PAUSED (geometry-only motion), cel split 7632/9799, ink/TOON toggles + exclusivity +
  mobile in-viewport all green.

## §0.13.11 — Game V1 scaffold (messenger-look world + lifecycle avatar)
New pipeline `.source/game-001/` (build_game.py + source/game-shell.html + source/game.js);
output `works/colise/Game-V1.html` **1,804,640 B standalone** (no CDN). Contents: procedural
heightfield (value noise, shared heightAt() for mesh + collision, lake basin), vertex-colored
sand/grass/rock, striped water (fragment bands @uTime),14 boiling clouds (6fps vertex wobble),
130 instanced trees (instanceColor), **post toon = lifecycle recipe** (step-.4 cel + HSV×.5,
real LUT .9, depth+normal outline, stepped grain), **player = our avatar subset** (mesh+bones+
idle/walk/run/sprint =1.29 MB, tracks renamed at embed) with cascade efit blend + NOM playrates
(1.6/2.0/3.1, clamp .8–1.2) + boil on mesh, capsule gravity + heightfield ground, WASD/shift +
touch joystick + drag camera (damped), dry-land spawn search (first QA run spawned underwater).
QA: ready+lut true, zero console issues, walk→run speed2.2 held, moved1.41, anim pixΔ0.092,
frame composition sky1446/green40045/water19599, avatar beige2786+outline1100 in frame,
mobile touch+joystick visible, m_issues []. Headless swiftshader fps scales timings (dt-clamped).
