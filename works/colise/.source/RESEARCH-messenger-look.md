# Messenger look — extracted recipe (from arafays/messenger-copy, verified fetches)

Source: github.com/arafays/messenger-copy (MIT code; reference assets = captured bundles).
Extraction: `pnpm reference:shaders` scrapes template-literal GLSL out of the real App3D bundle.

## Cel material (world) — `shaders/messengerMaterials.glsl.ts`
- Albedo from atlas texture; NO three.js lights — single `uLightPosition` uniform on each ShaderMaterial.
- Shadow color = **same color, HSV value ×0.5** (hue/sat kept — never gray/black shadows).
- Terrain/props: hard toon edge — `shadow = 1 - step(0.4, dot(N,L))`, applied `mix(base, shadowCol, shadow*0.85)`.
- Water/clouds: softer band `smoothstep(0.2, 0.55, shade)`.
- Water: animated white wave stripes = noise tex + `fract(noise*.7 + dist*3 + t*.1)` + step bands, cyan shore glow, alpha .92.
- **Boil/flicker (the forum mystery)**: vertex wobble `pos += normalize(pos)*sin(noise*180 + floor(uTime*6)*.25)*.08` — `floor(uTime*6)` = **6 fps quantized time** → hand-drawn boil. Props: `pos += normal * noise * .04` at `uTime*.02`.

## Post pass — `shaders/postProcessing.glsl.ts` (RenderPass + 1 ShaderPass)
- **Depth-edge outline**: linearize depth, diff vs right/down neighbors, `edge = smoothstep(0.02, 0.18, Σ|Δ|)` → `mix(color, uOutlineColor, edge*uOutlineStrength)`.
- **8×8 strip LUT** grade (`applyStripLUT`, blue-slice) blended by `uLUTIntensity`.
- tDepth = readBuffer.depthTexture wired each frame in `postPass.render` override.

## Architecture
- Scene modes (intro/gameplay/npcs) = presets {bg color, camera, min/max dist, autoRotate} + dynamic import per mode (code split).
- dpr capped at 2; shadow maps ONLY in npc mode (1024²).
- Gameplay water renders scene to `sceneDepthTarget` (depth texture) first each frame, then composer.
- BatchedMesh for repeated stuff; Draco .drc assets (same recipe we already mapped: attributes + frames/fps userData).

## Companion repos (paste claims verified against READMEs)
- bridge-mind/leonida: GTA-style, Rapier, TS, systems/folder architecture, `npm run smoke` headless boot + URL-param autotests/debug actions. No mobile support.
- NafisRayan/3D-Game-Template-Ultimate: capsule + THREE.Octree world collision, Mixamo Idle/Walk/Run with **gait-preserving time alignment on crossfade** (align clip times before fade).
- obecerra3/OpenWorldJS: ammo.js, GPGPU terrain chunks (CDLOD), instanced meshes, rich animation FSM (walk/run/strafe/crouch/jump states).
- threejsresources.com/games: real, **47 games** (paste said 28+), recommends Rapier first among physics engines.
- discourse.threejs.org/t/…abeto-co…/87264: exists but **no answers yet** (question only) — recipe above answers it.
- commarts.com/webpicks/messenger: fetch failed (unverified). EverRealm: no URL in paste (unverified).
