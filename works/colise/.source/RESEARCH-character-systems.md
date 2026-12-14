# RESEARCH — browser-native character systems (colise-first)

Goal: upgrade the colise messenger character. Method: GitHub-verified, source/commit-level
inspection — not feature-list repetition. Date: 2026-12-13.

## Verified inventory

| Project | Verified | License | What it is | Take for colise |
|---|---|---|---|---|
| Sheggyb/AnimStudio | ✓ | AGPL-3.0 (per plan; confirm before reuse) | Browser rig+anim studio: GLB load, auto30-bone skeleton, auto skin weights, weight heat-view, animation packs, GLB export | Study only (AGPL): weight-check UX, "head moves as one piece" game-rig convention |
| ekza-space/ekza-studio | ✓ (1,859 commits, v0.7.0 Oct 2026, live studio.ekza.io) | MIT | Modelling + Rig & Skin workspace (joint placement front/side → VRM skeleton → one-click skin), dope sheet/graph editor (Maya tangents), byte-preserving clip bake, VRM1 export | THE reference for future browser rigging/skinning tooling; MIT = reusable patterns |
| marmelab/sculpt-3D | ✓ | MIT | React+TS sculpting: add/subtract/push brushes, adaptive tessellation near brush, symmetric subdivision, geometry versioning, undo | Brush/subdivision architecture reference for a future sculpt module |
| three.js **Sculptor** (mrdoob PR #33164, merged Sep 2026) | ✓ | three.js license | OFFICIAL examples/jsm/sculpt addon:9 tools (Clay, Inflate, Smooth, Flatten, Pinch, Crease, Drag…), auto subdivision+decimation, WebGL/WebGPU/XR | Prefer over hand-rolling: study `examples/jsm/sculpt/Sculpt.js` first when mesh editing is needed |
| matmont/meadow ("Meadow Waltz") | ✓ | **no project license → study only** | Three.js+TS+Rapier third-person: state-based GLB transitions, full-body tool-use anims, Rapier controller (gravity, slopes, **autostep**), frame-rate-independent follow camera, clamped delta | Follow-camera damping patterns (we shipped our own), autostep comparison vs stepWalk |
| kamilch1k/top-down-character-demo | ✓ (0★ but full source + live demo) | — | Vanilla JS+Three controller: GLB repair at load, procedural clip synthesis, measured-stride playback, ground-lock hip drop,6-state machine | **Highest-value shortlist — see deep dive below** |
| senthilnayagam/humans | ✓ via search (not yet source-read) | — | Best match for the plan's "3engine": built-in-code skinned humans, procedural locomotion (heel-strike/toe-off + two-bone leg IK), PBD cloth, cannon-es ragdoll (cone-twist limits, get-up blend) | Next to source-read: foot-roll + ragdoll architecture |
| swift502/Sketchbook | ✓ (earlier pass) | MIT | Archived Oct 2024, cannon.js | Historical only |

Unverified this pass: human_doll, Third Person Controller Demo, AnimStudio's exact license text,
"3engine" as a distinct repo (likely the humans repo or a renamed project).

## Deep dive — top-down-character-demo (what the implementation actually does)

From README/commit-level source notes (single commit, Sep 2026):

1. **Measured stride playback** (replaces guessing clip speed): for each gait clip, sample the
   foot's hip-relative XZ path → its diameter = stride length; one stance phase = half cycle;
   scale by model world scale → playback rate = actualSpeed / measuredSpeed (range0.6–3.0).
   Our current approach: fixed NOM constants (walk1.6 / run2.0 / sprint3.1), ts = speed/NOM.
   → **Action C1: measure stride offline from our `fresh_clips.json` foot tracks and derive NOM
   per clip instead of hand-tuning constants.**
2. **Ground lock**: hips lowered by exactly the amount needed to keep the lowest foot planted →
   physically plausible walk/run bob on uneven ground/stairs for free.
   → **Action C2: adopt for the colise avatar on stair treads (body.y follows stairFloor;
   feet currently rigid — hip drop would plant the downhill foot).**
3. **State machine**: priority Jump/Fall → Land → Run → Walk → Idle; crossfade0.12–0.25 s;
   active action never restarted per frame. Weights-based continuous blend (our avatar.mjs)
   avoids snaps but has no contact/land states.
   → **Action C3: add land-contact response (we already detect `landed`+impact in stepWalk —
   feed it into the rig as a short weight/pose bias).**
4. **GLB repair gotchas** (directly relevant to our fresh_mesh/avatar data): identity rest
   transforms vs real inverse-bind matrices; axis-mismatch fix by aligning joints to weighted
   vertex centroids (24 axis-aligned candidates); mixer root must expose `.skeleton` because
   tracks bind as `.bones[Name].<prop>`; bones as siblings of the skinned mesh → stale
   updateMatrixWorld → wrong stride reads. Our pipeline already avoids these (own CPU rig),
   but any future GLB import must check them.
5. **Bugs found only by browser testing** (arm abduction sign flip under yaw offset, retarget
   silently freezing without an identity name map) — validates the adversarial-probe methodology.

## Supporting finds

- **IK-test** (MULUALEM-TEKLE): foot locking = toe contact detection (velocity+height
  thresholds,5-frame vote), inertialized locks (spring-damper, no pops), two-bone IK, playback
  speed matched by measured stance velocity. → later phase C4 (stairs foot planting).
- **animouse** (MIT): AnimationMachine + LinearBlendTree for three.js — reference for a proper
  state machine if weight-blending proves insufficient.
- **Ekza Rig & Skin**: joint placement → VRM skeleton → one-click skin loop; MIT.

## Ordered plan (colise-first)

- C1: measured-stride NOM (offline script over fresh_clips → new NOM table in avatar.mjs)
- C2: stair ground-lock hip adjustment
- C3: land-contact pose bias (uses existing stepWalk `landed`/`impact`)
- C4: foot-lock/two-bone IK (bigger; after C1–C3 validated by probes)
- Tooling (later): rig/skin lab informed by Ekza (MIT) + three Sculptor; AnimStudio study-only.

Licenses: AnimStudio AGPL → never copy code. meadow/humans license status → study only until
confirmed. Ekza/sculpt-3D/three → MIT-compatible.
