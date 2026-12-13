# GAME-STUDY — Reverse-engineering messenger.abeto.co

> **What**: the user's own game (https://messenger.abeto.co/), studied by (a) mining its
> production bundle and (b) driving it headless with Playwright after **stripping the
> title gate**. Goal: extract mechanics, character work, and animation architecture for
> transfer into `character-001`.
>
> **Evidence**: `qa/game-study/` — screenshots (`p7`, `q8`, `q11`, `q17`, …), the full
> bundle `app3d.js` (1,926,191 B), and every probe/mining script (re-runnable).

---

## 1 · Stack & architecture

| Layer | Finding (from source) |
|---|---|
| Engine | **three.js** app, Vite build: entry `webgl-*.js` (loader) → `App3D-*.js` (1.9 MB, all game logic) |
| Scenes | `scenes = { intro: introScene, present: presentScene }` — title/intro scene vs game world, switched by `mainController.switchToPresent` |
| UI | Svelte DOM overlay (`side-button` ×4, `dialog-button`, `continue-button`) + canvas-drawn 3D text (`meshText`) |
| Events | Central `events$1` bus (`emit/on/once/off`) — **100+ named events** glue every system (§4) |
| Physics | Custom, in `charactergeoworker`-driven character controller — sphere-planet collision (`_updateNearestVerticalPoint`, GROUND/AIR mediums) |
| Raycast | `acceleratedRaycast` on `collider` meshes — **BVH-style** worker (`collisionworker-*.js`) for click picking through dense geometry |
| Crowds | Characters are **BatchedMesh** (`Mt.MAX_CHARS`, shared vertex/index budgets) — hundreds of NPCs in one draw pipeline, per-char `animationProps` |
| Networking | `microrealm_join_room`, `character_broadcast_position`, `character_network_event` — **multiplayer presence** |
| Audio | Event-driven (`webgl_play_audio`, positional play/stop, per-zone ambience volumes: forest/city/beach/factory/waterfalls/temple) |
| Storage | `localStorage["App3D_data"]` (Proxy-backed settings), `questProgress`, `modelFiles` |

## 2 · Mechanics (verified live + source)

**Input map**
- **Click / tap** → raycast to surface → move target (click-to-move; no WASD/PointerLock anywhere in bundle)
- **Space** → jump (`_jumpRequested` → impulse + `character_physics_jump` event → "jump" sound; landing → `character_physics_land` → "land")
- **E** → interact (NPC dialog / quest interaction) — verified: dialog opened with cinematic camera (screenshot `q17_dialog.png`)
- **Shift** → sprint (`character_controls_shift_press` event)
- **Escape**, mouse **wheel** (camera zoom), **touch2** (second pointer = camera drag), **gamepad** supported
- Emotes (`ui_emojis_toggle`, `character_emoji_display`), quest log (`ui_quest_log_toggle`)

**Physics constants (per-substep; `substeps = 3`)**
```js
positionForce : 0.0045     // spring toward move target
jumpForce     : 0.2        // impulse along surface normal (up)
gravity       : -0.00981   // per-substep, scaled from -9.81
directionLerp : 0.075      // heading smoothing (turn rate)
velPhysicsDamp: (damping)
medium        : GROUND | AIR   // drives anim weight[3] + audio
```
Motion = **velocity toward target + heading lerp + normal-aligned gravity** on a
sphere-planet — i.e. *the controller owns translation; animation only reacts*.

## 3 · Character & animation architecture (the core)

### 3.1 Player locomotion: 4-layer weight blending over in-place clips
`_updateAnimations(character, s, a)` — verbatim logic from the bundle:
```js
const w   = character.animationProps.weights;          // [idle, walk, run, air]
const spd = math.efit(character.velocityHorizontal, 0.001, 0.075, 0, 1); // speed→walk factor
w[0] = lerp(w[0], fit(spd, 0, 1, 1, 0), s);            // idle  = inverse of movement
w[2] = lerp(w[2], fit(spd, 1.8, 2.1, 0, 1), a);        // run   = kicks in at speed 1.8–2.1
w[1] = 1 - w[2];                                       // walk  = complement of run
const gate = 1 - w[0]; w[1] *= gate; w[2] *= gate;      // idle gates walk+run (cascade)
w[3] = lerp(w[3], medium === AIR ? 1 : 0, s);          // air   = jump/fall pose
```
- Clips play **continuously** (`x.play()`), `enabled=false` until their weight matters;
  `setEffectiveTimeScale(perClipOptions.speed ?? 1)` — per-clip speed multipliers.
- Weights drive **both** the mixer and game feel: walk/ambience audio volume =
  `clamp(weights[1] + weights[2]) × grounded`.
- Result: seamless idle→walk→run→air crossfades with **no discrete state machine** on the
  player — pure speed-keyed blending (same philosophy as our speed-keyed phase!).

### 3.2 NPCs: explicit 4-state machine with fades
```js
["idle", "talk", "idleTalk", "walk"].forEach(...)   // actions built from 4 clips
// selection each frame:
talking        ? (talkPlaying ? talk : idleTalk)
: isClose      ? idle            // face/stand near player
: onCurve      ? walk            // walk path (spline) between points
:               idle
// crossfade 0.5 s (1.0 s when entering/leaving talk)
```
NPCs walk **curves** (waypoint splines), turn to face the player when close, and have a
dedicated talk/idle-talk pair — the dialogue "talking head" loop.

### 3.3 Events tied to animation
`character_physics_jump/land` → sound; `npc_talk_update`, `npc_dialog_*` → talk state;
`character_emoji_display` → emotes (e.g. `open-box-emote`); VFX like `Jump Circle`.
NPC types seen: `office-worker-2`, `factory-worker-a`, beach/factory/temple personas —
crowd NPCs share the BatchedMesh pipeline with per-character clip sets.

## 4 · Systems inventory (event bus highlights)

- **Quests**: `quest_enable_id/disable_id`, `quest_step_check`, `quest_step_completed`,
  `quest_completed`, `quest_give_model`/`quest_receive_model`, checklist UI, `quest_box_*`
- **NPC dialogs**: open/close/show/hide, `npc_force_next_dialog`, `npc_force_close_dialog`,
  interrupted/finished, bubbles (`npc_bubble_*`), typewriter (`*_text_starts/ends`)
- **Character customization**: `character_change_traits_*`, `character_accessories_set`,
  `character_tag_set`, emoji display
- **Flow**: `switch_to_present_scene`, `end_screen_show/hide` (with CONTINUE screen),
  `toggle_loader`, `overlay`, `visibility_change`, adaptive DPR/FPS (`average_fps_update`)
- **UI**: side icons, quest log toggle, audio mute/global volume, topicon change

## 5 · Stripping the gate (reproducible)

**The gate**: title scene's `Button` (3D mesh + `meshText("BEGIN"/"ENTER")`, hit via
`"Title Hitmesh"` BatchedMesh) → `click(e){ events$1.emit("switch_to_present_scene") }`,
and `mainController.init()` does `events$1.once("switch_to_present_scene", this.switchToPresent, this)`.
The bus lives in module closure — nothing on `window`.

**Patch** (Playwright `page.route` serves a modified bundle; site + all other assets untouched):
```python
TARGET = 'events$1.once("switch_to_present_scene",this.switchToPresent,this)'
PATCHED = orig.replace(TARGET, TARGET +
    ',setTimeout(()=>events$1.emit("switch_to_present_scene"),2500)', 1)
pg.route("**/App3D-*.js", lambda r: r.fulfill(
    status=200, content_type="application/javascript", body=PATCHED))
```
2.5 s after `init()` the scene auto-switches — no button clicking, no timing races.
Scripts: `qa/game-study/probe8.py` (entry) and `probe9.py` (full capture run).

## 6 · Live capture evidence

| Screenshot | Proves |
|---|---|
| `g1_entered` / `g3_moving_b` | intro camera flythrough (zoom into island, pull to planet view) |
| `p3_zoomed` | transition into present scene after gate strip (title gone) |
| `p7_jump` | **in-game third-person**: player + NPC + harbor street |
| `q8_front_1` | click-to-move repositioned the character (movement works) |
| `q11_jump_1` | side profile: bag, mask, red sneakers — camera orbit works |
| `q17_dialog` | **E-interact → dialog**: cinematic front camera, nameplate "MESSENGER", quest line *"Looks like I slept in… I better start today's deliveries."* |

Console: only `🌎🌍🌏 by https://abeto.co` + a harmless
`KHR_parallel_shader_compile not supported` warning — zero errors across all runs.

**Dialog auto-triggers on first walk**: `q12`/`q15` show the intro quest dialog seizing
control mid-run — cinematic front camera cut, nameplate, typewriter effect caught
mid-word (*"Looks like I slep…"*), advance button. Because of this, the jump/sprint
keypresses (`q10–q16`) were consumed by the dialog, not the character — **jump apex still
uncaptured live**. Next run: press Space *before* the first walk (or after advancing the
dialog), sampling at 60 ms around the expected ~0.3 s apex. Source-side the jump is
certain: `_jumpRequested → jumpForce 0.2 impulse → character_physics_jump → sound`.

## 7 · What we take for character-001

1. **Blend-weight locomotion beats a discrete state machine** for the player: speed-keyed
   `[idle, walk, run, air]` weights with cascade gating — exactly the direction our
   speed-keyed phase already points; it formalizes *how* (fit ranges + lerp rates).
2. **Controller owns translation, animation reacts** — matches our in-place clips +
   controller policy (backlog §E); messenger proves it ships fine without root motion.
3. **Per-clip time-scale multipliers** (`options.speed`) — cheap way to tune stride
   frequency against controller speed before any retarget work.
4. **Audio follows animation weights** — walk volume from `weights[1]+weights[2]` is a
   one-liner we should steal for `character-001`.
5. **NPC talk state pair** (`talk` + `idleTalk`) with 0.5/1.0 s fades — the same pattern
   our M3 dialogue work will need.
6. **No foot IK anywhere** in the shipping game — ground is handled by controller +
   blend; IK (Holden/three-procedural-locomotion) remains *our* quality upgrade over
   this baseline, not a requirement (see PROJECT-BACKLOG §E).

## 8 · Repro checklist

```
qa/game-study/
├── mine.py mine2.py mine3.py  # source mining (events, blends, gate)
├── probe8.py                 # gate-strip entry
├── probe9.py                 # full gameplay capture (18 frames)
└── *.png                     # evidence (title → world → dialog)
```
Bundle: re-fetchable in one line when needed —
`curl -o app3d.js https://messenger.abeto.co/assets/App3D-DwM1eiaC.js`
(mined copy dropped post-study to hold the <100 MB workspace budget).
Requires: Playwright + chromium-1243 path (as used in `qa/`), network to messenger.abeto.co.

---

## 9 · Complete animation model (second mining pass — authoritative)

All confirmed from the bundle; this supersedes any gaps in §3:

**Player (local character)**
- Actions: `clipAction(clip.clone())` per layer, `play()` immediately, **`enabled=false`
  until weight > 0** — the mixer only evaluates what's weighted.
- Per-clip options: `_animationOptions[i].speed` → `setEffectiveTimeScale()` — fixed
  per-clip speed multipliers (our build goes further: live timeScale = speed/nominal).
- Weights: the §3.1 cascade, recomputed every frame from `velocityHorizontal` and
  `medium` (GROUND/AIR). No `crossFade` anywhere on the player — pure weight blending.
- Smoothing: `lerpFPS(a, b, k)` = frame-rate-independent exponential damp
  (`1 − exp(ln(1−k)·ratio)`) — same family as our `1 − exp(−dt·k)`.
- Air: flag `animationsWhileInAir` (default **false**) — locomotion mixer updates pause
  while airborne; walk audio volume = `clamp(weights[1]+weights[2]) × grounded`.
- Grounded gating everywhere: animation state, audio, and physics share `medium`.

**NPCs**
- 4 clips (`idle, talk, idleTalk, walk`), selection per frame (§3.2), crossfades
  **0.5 s normally, 1.0 s entering/leaving talk** (scheduled weight fades, not crossFade).
- **Mixer clock = global time** (`mixer.setTime(renderInfo.time + randomOffset)`) —
  all NPCs sync to one timeline (network/determinism friendly), random offset de-syncs
  their cycles.

**What we have NOT needed from them**: their walk file is an empty stub — even the
reference game has no authored walk cycle; our authored-walk work is an upgrade over
messenger, not a copy.
