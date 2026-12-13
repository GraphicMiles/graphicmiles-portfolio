# avatar-001 → colise: integration plan

> Goal: put the messenger-grade character (rig + clips + weight blend) into the colise
> game as a playable third-person avatar, rendered in colise's own ink style.
> Jason/character-001 is **parked** (QA stays green, no further investment).

## What we bring (already built & verified)

| Piece | Where | Status |
|---|---|---|
| Rig + clips extraction (22 bones, idle/run/sprint/air @24 fps) | `avatar-001/assets/*.json` | ✅ 0 errors |
| Weight blend `[idle, walk, run, sprint, air]`, speed-keyed cascade, air replace, speed-matched timeScale | `avatar-001/source/viewer.js` (`updateAnim`) | ✅ verified |
| Standalone viewer + ink pipeline | `Avatar-001.html` (2.0 MB) | ✅ |
| Messenger animation model (authoritative) | `character-001/GAME-STUDY.md` §3 + §9 | ✅ |

## What colise gives us

- **Controller**: `stepWalk(body, input, dt)` → `{x, z, y, yaw, pitch, vy, grounded,
  jumpBuffer}` — vault/stairs/decks/jump all solved (`walk.mjs`)
- **Views**: `createView` → `'walk'` (first-person body) or `'survey'` (orbit) —
  a **`'follow'` mode slots in here** (`view.mjs`)
- **Renderer**: `glInk(canvas, batches)` + `batch(name, geom, frames)` — named
  geometry batches; no skinning yet (see below)
- **Release**: `scripts/pack.mjs` esbuilds `src/game.mjs` → single `index.html`

## The three engineering questions + answers

### 1 · How does a skinned character enter a batch renderer?
**CPU skinning into a dynamic batch.** 1,232 verts × ≤4 bone influences per frame in
JS ≈ nothing (well under 1 ms). Each frame: blend rest positions/normals by
`skinIndex/skinWeight` using current bone matrices → write into a preallocated
`BufferGeometry` → one buffer re-upload (1232 verts). Same for the accessory mesh.
No WebGL-skinning path needed; the avatar flows through the *existing* ink pipeline
(pen strokes, hatching, contours) so it looks native to colise.

### 2 · How does the camera work?
New view mode **`'follow'`** (messenger-style third person):
- position = body position + smoothed backward offset (yaw-relative), height ~1.4×
- look-at = body + eye height + **look-ahead** along velocity
- smoothing = frame-rate-independent damp (messenger `lerpFPS` family:
  `1 − exp(−dt·k)`, k ≈ 6 position / 10 rotation)
- keep `orbit` as look-around around the avatar; `magnify` → follow distance clamp

### 3 · What drives the blend?
Direct mapping from `stepWalk` output (messenger policy: controller owns translation):

| colise signal | avatar input |
|---|---|
| `\|Δ(x,z)\| / dt` (smoothed) | `speedTarget` → weight cascade (walk band .15–.8, run 2.2–2.9, sprint 4.2–5.0) |
| `vy` / `!grounded` | `airTarget` (air clip replaces locomotion; mixer locomotion weights → 0) |
| landing (`grounded` ↑ after air) | land dip impulse (decay `exp(−7·dt)`) |
| `body.yaw` | avatar actor rotation |
| `jumpBuffer` (0.15 s, `walk.mjs`) | `airTarget = true` on press, release at ~0.9 s or touchdown |
| shift (`character_controls_shift_press` pattern) | `sprint` target 5.0 |

## Build steps (in order)

- **A1** `src/avatar.mjs` — load embedded JSON, build skeleton + SkinnedMesh,
  `updateAvatar(dt, body)` = CPU-skin + blend (port `updateAnim` + `fit` + NOM)
- **A2** `src/view.mjs` — add `'follow'` mode (camera damp + look-ahead); keep
  first-person `'walk'` untouched (station list unchanged)
- **A3** `game.mjs` — spawn avatar in walk/follow views, feed `stepWalk` body each
  frame, actor yaw from `body.yaw`
- **A4** `pack.mjs` — embed `avatar_*.json` (~1 MB) into the release; size check
  (release ≈ current + ~1.3 MB)
- **A5** QA: Playwright on the packed release — walk vault/stairs with weights
  sampled live (`window.__avatar.weights`), scissor/interpenetration frames, 0 errors
- **B** author the real **walk clip** (gait formulas on their rig → AnimationClip in
  clip-JSON format) — replaces the run-slowed stand-in everywhere
- **C** palette (colors) — either extract messenger's material colors or assign a
  colise palette by garment region (needs UV-island study)
- **D** NPC use: idle/afk clips for crowd figures at stations (global-time mixer,
  §9 NPC model)

## Risks / notes

- Colise `index.html` release must stay standalone (pack.mjs already inlines) ✓
- First-person mode must keep working — avatar only in `'follow'` initially
- Walk stand-in (run@0.55×) ships in milestone A; B replaces it — no blocker
- Workspace budget: current 99.6/100 MB — A4 adds ~1.3 MB → must free ~2 MB
  (candidate: trim character-001 qa evidence to essentials, or gzip asset JSONs)
