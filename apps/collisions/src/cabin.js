import * as T from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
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
