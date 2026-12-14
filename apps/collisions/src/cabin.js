import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import bytes from '../assets/cabin.glb';

// A cutaway for scale. Only the aluminum and air enter the transport calculation.
export async function cabinModel() {
  const { scene } = await new GLTFLoader().parseAsync(
    bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
    '',
  );
  const key = new T.DirectionalLight(0x9bcaff, 0.36);
  key.position.set(2, 3, 4);
  const fill = new T.DirectionalLight(0xffbe82, 0.21);
  fill.position.set(-3, 0, 2);
  const strip = new T.PointLight(0x52beff, 0.48, 1.5);
  strip.position.set(-0.26, -0.1, 0.08);
  const edge = new T.PointLight(0x78e7ff, 0.29, 1.1);
  edge.position.set(0.53, -0.7, 0.11);
  scene.add(strip, edge, key, fill, new T.HemisphereLight(0x93beff, 0x425271, 0.39));
  return scene;
}

// The simulation keeps its 1.3 m target at y=0. An illustrative coaming
// connects it to the larger Blender shell without changing any track.
export function roofFrame() {
  const frame = new T.Group();
  const alloy = new T.MeshStandardMaterial({ color: 0x8199ad, metalness: 0.35, roughness: 0.56 });
  const carbon = new T.MeshStandardMaterial({ color: 0x253343 });
  const lamps = new T.MeshBasicMaterial({ color: 0xb3eaff });
  const batches = new Map();
  function box(mat, x, y, z, w, h, d) {
    if (!batches.has(mat)) batches.set(mat, []);
    batches.get(mat).push(new T.BoxGeometry(w, h, d).translate(x, y, z));
  }
  for (const side of [-1, 1]) {
    const x = side * 0.96;
    box(alloy, x, 0, 0.08, 0.62, 0.02, 1.62);
    box(carbon, x, -0.032, 0.08, 0.62, 0.044, 1.62);
    box(carbon, side * 1.196, -0.112, -0.04, 0.11, 0.2, 1.38);
    for (const z of [-0.62, -0.23, 0.16, 0.55]) {
      box(alloy, side * 1.133, -0.112, z, 0.025, 0.19, 0.18);
      box(alloy, x, 0.011, z, 0.56, 0.004, 0.008);
    }
    for (const edge of [0.667, 0.7, 1.22]) box(carbon, side * edge, 0.011, 0.08, 0.009, 0.004, 1.62);
    box(lamps, side * 0.755, -0.055, 0.03, 0.033, 0.006, 1.27);
    box(carbon, side * 0.96, -0.02, 0.883, 0.62, 0.052, 0.015);
    box(lamps, side * 0.96, -0.012, 0.892, 0.35, 0.004, 0.004);
    for (let i = 0; i < 13; i++) box(carbon, side * 1.12, 0.012, -0.555 + i * 0.102, 0.094, 0.003, 0.016);
  }
  box(alloy, 0, 0, -0.69, 1.3, 0.02, 0.08);
  box(carbon, 0, -0.105, -0.683, 2.31, 0.19, 0.07);
  box(alloy, 0, -0.077, -0.633, 2.26, 0.055, 0.03);
  box(alloy, 0, 0, 0.77, 1.3, 0.02, 0.24);
  box(carbon, 0, -0.023, 0.881, 1.3, 0.025, 0.022);
  for (const [mat, parts] of batches) frame.add(new T.Mesh(mergeGeometries(parts), mat));
  return frame;
}
