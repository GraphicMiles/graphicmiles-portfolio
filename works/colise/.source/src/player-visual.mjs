import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

// Isolated transparent overlay renderer for the fully textured, original source GLB.
// The game remains authoritative for camera, body position and collisions.
export function createPlayerVisual(canvas) {
  const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' });
  renderer.setClearColor(0x000000, 0);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NoToneMapping;
  const scene = new THREE.Scene();
  scene.add(new THREE.HemisphereLight(0xfaf5e9, 0x514b47, 2.0));
  const key = new THREE.DirectionalLight(0xfff4df, 2.4); key.position.set(-3, 7, 4); scene.add(key);
  const fill = new THREE.DirectionalLight(0xdce5ff, 0.8); fill.position.set(4, 2, -4); scene.add(fill);
  const camera = new THREE.PerspectiveCamera(68, 1, 0.12, 660);
  let root = null, bones = [], rest = new Map(), loadError = null, lastYaw = 0;
  const loader = new GLTFLoader();
  const assetPath = location.pathname.includes('/.source/')
    ? '../assets/grand_theft_auto_vi_-_jason_duval_model_rip.glb'
    : './assets/grand_theft_auto_vi_-_jason_duval_model_rip.glb';
  let requested = false;
  function loadModel() {
    if (requested) return;
    requested = true;
    loader.load(new URL(assetPath, location.href).href, (gltf) => {
    root = gltf.scene;
    root.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(root), size = box.getSize(new THREE.Vector3());
    const height = Math.max(size.y, 0.01);
    root.scale.setScalar(1.78 / height);
    root.position.y = -box.min.y * root.scale.y;
    root.traverse(o => { if (o.isBone) { bones.push(o); rest.set(o, o.quaternion.clone()); } });
    // Face the same forward axis as the game's walk camera.
    root.rotation.y = Math.PI;
    scene.add(root);
    window.dispatchEvent(new Event('colise-player-ready'));
    }, undefined, (error) => { loadError = String(error?.message || error); console.error('Player GLB failed to load', error); });
  }
  function resize(width, height, dpr = devicePixelRatio || 1) {
    renderer.setPixelRatio(Math.min(1.5, dpr)); renderer.setSize(width, height, false);
    camera.aspect = width / Math.max(1, height); camera.updateProjectionMatrix();
  }
  function update({ gameCamera, body, dt = 0, visible = false, speed = 0, airborne = false }) {
    if (visible && !root) loadModel();
    if (!root) { renderer.clear(true, true, true); return; }
    root.position.x = body.x; root.position.z = body.z;
    root.position.y = body.y;
    // Rotate the character's local forward toward the movement/camera heading.
    root.rotation.y = Math.PI + body.yaw;
    const moving = Math.min(1, Math.max(0, speed / 8));
    const t = performance.now() * 0.001 * (moving > .65 ? 10 : 6.1);
    for (const [bone, q] of rest) bone.quaternion.copy(q);
    const pose = (part, axis, amount) => {
      const bone = bones.find(b => b.name.includes(part)); if (!bone) return;
      const v = axis === 'x' ? new THREE.Vector3(1,0,0) : axis === 'y' ? new THREE.Vector3(0,1,0) : new THREE.Vector3(0,0,1);
      bone.quaternion.multiply(new THREE.Quaternion().setFromAxisAngle(v, amount));
    };
    if (moving > .02) {
      const cycle = Math.sin(t) * moving;
      pose('L_Thigh', 'y', .26 * cycle); pose('R_Thigh', 'y', -.26 * cycle);
      pose('L_Calf', 'z', -.35 * Math.max(0, -cycle)); pose('R_Calf', 'z', .35 * Math.max(0, cycle));
      pose('L_UpperArm', 'y', -.12 * cycle); pose('R_UpperArm', 'y', .12 * cycle);
    }
    if (airborne) root.position.y += .04;
    if (visible) {
      camera.projectionMatrix.copy(gameCamera.projectionMatrix);
      camera.projectionMatrixInverse.copy(gameCamera.projectionMatrixInverse);
      camera.matrixWorld.copy(gameCamera.matrixWorld); camera.matrixWorldInverse.copy(gameCamera.matrixWorldInverse);
      camera.position.copy(gameCamera.position); camera.quaternion.copy(gameCamera.quaternion);
      renderer.clear(true, true, true); renderer.render(scene, camera);
    } else renderer.clear(true, true, true);
  }
  return { resize, update, get ready() { return !!root; }, get error() { return loadError; }, get boneCount() { return bones.length; }, dispose() { renderer.dispose(); } };
}
