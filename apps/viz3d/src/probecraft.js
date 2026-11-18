/**
 * A schematic deep-space probe in the style of Voyager and Pioneer: a high-gain dish, the bus
 * behind it, a boom to the radioisotope generators and a long magnetometer boom. It is drawn at a
 * fixed size on screen, never to scale, with the dish pointed at Earth as the real probes keep it.
 */
import * as THREE from 'three';

export class ProbeCraft {
  constructor(parent) {
    this.root = new THREE.Group();
    const white = new THREE.MeshStandardMaterial({
      color: 0xf2f0ea,
      emissive: 0x3a3a3a,
      roughness: 0.55,
      metalness: 0.1,
    });
    const gold = new THREE.MeshStandardMaterial({
      color: 0xc9a24a,
      emissive: 0x3a2c10,
      roughness: 0.4,
      metalness: 0.6,
    });
    const dark = new THREE.MeshStandardMaterial({
      color: 0x5a5c60,
      emissive: 0x202124,
      roughness: 0.7,
      metalness: 0.3,
    });
    const g = new THREE.Group(); // model frame: +z is the dish axis, toward Earth; unit = dish radius
    // Dish: a shallow paraboloid of revolution, opening toward +z
    const prof = [];
    for (let i = 0; i <= 12; i++) {
      const r = i / 12;
      prof.push(new THREE.Vector2(r, 0.28 * r * r));
    }
    const dish = new THREE.Mesh(new THREE.LatheGeometry(prof, 40), white);
    dish.material.side = THREE.DoubleSide;
    dish.rotation.x = Math.PI / 2; // lathe axis y -> z
    g.add(dish);
    const feed = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.5, 8), dark);
    feed.rotation.x = Math.PI / 2;
    feed.position.z = 0.25;
    g.add(feed);
    // Bus: the ten-sided equipment ring behind the dish
    const bus = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10), gold);
    bus.rotation.x = Math.PI / 2;
    bus.position.z = -0.2;
    g.add(bus);
    // RTG boom with three generators, and the opposite science boom
    const boom = (len, dir, mat, r = 0.02) => {
      const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, 6), mat);
      m.position.copy(dir.clone().multiplyScalar(len / 2));
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      m.position.z -= 0.25;
      g.add(m);
      return m;
    };
    const rtgDir = new THREE.Vector3(-1, 0, -0.15).normalize();
    boom(1.3, rtgDir, dark);
    for (let k = 0; k < 3; k++) {
      const rtg = new THREE.Mesh(new THREE.CylinderGeometry(0.09, 0.09, 0.22, 10), dark);
      rtg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), rtgDir);
      rtg.position.copy(rtgDir.clone().multiplyScalar(0.75 + 0.24 * k));
      rtg.position.z -= 0.25;
      g.add(rtg);
    }
    boom(1.1, new THREE.Vector3(1, 0, -0.1).normalize(), white, 0.025);
    boom(3.2, new THREE.Vector3(0.2, 1, -0.2).normalize(), white, 0.008); // magnetometer
    this.model = g;
    this.root.add(g);
    this.root.visible = false;
    parent.add(this.root);
  }

  /**
   * show: draw it; pos: probe position relative to the view origin (scene units, AU);
   * toEarth: unit vector to Earth; px: dish diameter in pixels; pxSize: AU per pixel at the probe.
   */
  update(show, { pos, toEarth, px = 36, pxSize }) {
    this.root.visible = show;
    if (!show) return;
    this.root.position.set(pos[0], pos[1], pos[2]);
    this.root.scale.setScalar((px / 2) * pxSize);
    this.root.quaternion.setFromUnitVectors(
      new THREE.Vector3(0, 0, 1),
      new THREE.Vector3(toEarth[0], toEarth[1], toEarth[2]).normalize(),
    );
  }
}
