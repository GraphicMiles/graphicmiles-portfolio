# Preserved gun asset

This is the accepted rifle from static-05, isolated before deleting the rejected character work. No body, head, character hands, or conformal body sling is included.

- `Rifle.glb`: portable gun-only 3D export, exported and reloaded successfully.
- `rifle.js`: editable original procedural construction; `createRifle()` returns the rifle group. Dimensions, materials, receiver, barrel, sights, stock, grip and magazine remain editable. Original mounting transform retained.
- `vendor/three.module.js`, `vendor/BufferGeometryUtils.js`, `vendor/LICENSE`: self-contained source dependencies, Three.js r170 / MIT. No Blender required.
- `preservation.json`: gun extraction/export verification. All 69 original gun mesh vertex/triangle counts matched the retained original character export before that export was deleted. 35,362 vertices / 35,580 triangles. GLB normals normalized by standard exporter where needed.

Import `createRifle` from `./rifle.js` in an ES module application served over HTTP. The GLB is usable separately in compatible 3D software. Stored as a standalone Colise asset only; it is not loaded by or integrated into gameplay.

Reference-visible mechanical elements were modelled; unseen stock, grip and magazine remain conservative interpretations, not a claim of exact manufacturer reconstruction. The small steel sling swivels are gun hardware; no character strap surface is retained.
