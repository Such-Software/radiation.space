import * as T from 'three';

export const latticeSources = [
  {
    label: 'University of Pisa · Diamond structure of silicon',
    url: 'https://cmp.df.unipi.it/roddaro/SSPnotes/ch01-bravais.html',
  },
  {
    label: 'M. Krammer · Silicon detectors, point defects (p. 22)',
    url: 'https://indico.cern.ch/event/1068553/contributions/4537999/attachments/2334020/3978045/Silicon-Detector-Basics.pdf#page=22',
  },
];

export function phase(u) {
  if (u < 0.4) return 'Follow the bright alpha particle toward a silicon atom.';
  if (u < 0.55) return 'The alpha particle transfers momentum to a silicon nucleus.';
  if (u < 0.78) return 'The recoiling atom leaves a vacancy at the pink ring.';
  return 'The vacancy and the interstitial atom form a Frenkel pair.';
}

// Diamond cubic in quarter-cell units. One FCC sublattice has even
// coordinates summing to 0 mod 4. The other adds (1,1,1) to each site.
export function silicon() {
  const sites = [];
  const bonds = [];
  const index = new Map();
  for (let x = -7; x <= 7; x++)
    for (let y = -4; y <= 3; y++)
      for (let z = -4; z <= 2; z++) {
        const offset = x & 1;
        if ((y & 1) !== offset || (z & 1) !== offset || (x + y + z - 3 * offset) % 4) continue;
        index.set([x, y, z].join(), sites.length);
        sites.push(new T.Vector3(x, y, z));
      }
  for (const [i, site] of sites.entries()) {
    const { x, y, z } = site;
    if (x & 1) continue;
    for (const a of [-1, 1])
      for (const b of [-1, 1]) {
        const j = index.get([x + a, y + b, z + a * b].join());
        if (j !== undefined) bonds.push([i, j]);
      }
  }
  return { sites, bonds, origin: index.get('0,0,0'), interstitial: new T.Vector3(2, -2, 2) };
}

const smooth = T.MathUtils.smoothstep;
const vector = (...args) => new T.Vector3(...args);
const hit = 0.4;

// Instanced crystal with a view-space key, a cool rim, and transient
// illumination by the selected impact. Sphere sizes are symbolic.
function crystal(geometry, n) {
  const mesh = new T.InstancedMesh(
    geometry,
    new T.ShaderMaterial({
      vertexShader: `
    varying vec3 N, hue;
    void main(){
      N=normalMatrix*mat3(instanceMatrix)*normal;
      hue=instanceColor;
      gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);
    }`,
      fragmentShader: `
    varying vec3 N,hue;
    void main(){
      vec3 n=normalize(N);
      float key=max(0.,dot(n,normalize(vec3(-.55,.8,.37))));
      float rim=pow(clamp(1.-n.z,0.,1.),2.);
      float shine=pow(max(0.,dot(n,normalize(vec3(-.38,.48,.8)))),28.);
      vec3 rgb=hue*(.21+.78*key+1.05*rim)+vec3(.65,.83,1.)*shine*min(1.,hue.b*1.4);
      gl_FragColor=vec4(rgb,1.);
    }`,
    }),
    n,
  );
  mesh.frustumCulled = false;
  return mesh;
}

// One quad per luminous line. The thickness faces the camera as the user
// rotates the lattice. The endpoints remain in 3D, including after a rewind.
function rays(capacity) {
  const geometry = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(2, 2);
  geometry.index = quad.index;
  geometry.setAttribute('position', quad.attributes.position);
  const a = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const b = new T.InstancedBufferAttribute(new Float32Array(capacity * 4), 4);
  const hue = new T.InstancedBufferAttribute(new Float32Array(capacity * 3), 3);
  for (const [name, data] of Object.entries({ a, b, hue })) geometry.setAttribute(name, data);
  const mesh = new T.Mesh(
    geometry,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: T.AdditiveBlending,
      vertexShader: `
    attribute vec4 a,b;
    attribute vec3 hue;
    varying vec3 local,color;
    void main(){
      vec4 start=modelViewMatrix*vec4(a.xyz,1.), end=modelViewMatrix*vec4(b.xyz,1.);
      vec2 d=end.xy-start.xy;
      float len=length(d);
      vec2 dir=len>.00001?d/len:vec2(1.,0.);
      float u=position.x*.5+.5;
      vec4 center=mix(start,end,u);
      center.xy+=(position.x*dir+position.y*vec2(-dir.y,dir.x))*a.w;
      gl_Position=projectionMatrix*center;
      local=vec3((u-1.)*len/a.w+position.x,position.y,len/a.w);
      color=hue*b.w;
    }`,
      fragmentShader: `
    varying vec3 local,color;
    void main(){
      float x=max(local.x,-local.x-local.z);
      float d2=local.y*local.y+pow(max(x,0.),2.);
      float head=exp(-dot(local.xy,local.xy)*10.);
      float line=exp(-d2*95.)+.18*exp(-d2*4.);
      gl_FragColor=vec4(color*(line+head*.94),1.);
    }`,
    }),
  );
  mesh.frustumCulled = false;
  mesh.renderOrder = 5;
  let n;
  return {
    mesh,
    begin() {
      n = 0;
    },
    add(from, to, width, color, alpha) {
      if (alpha <= 0) return;
      a.setXYZW(n, from.x, from.y, from.z, width);
      b.setXYZW(n, to.x, to.y, to.z, alpha);
      hue.setXYZ(n, ...color);
      n++;
    },
    end() {
      geometry.instanceCount = n;
      a.needsUpdate = b.needsUpdate = hue.needsUpdate = true;
    },
  };
}

const amber = [1, 0.68, 0.18],
  mint = [0.23, 1, 0.82];
const maxTracks = 512;
const scatter = (n) => T.MathUtils.euclideanModulo(Math.sin(n * 321.17) * 7843.23, 1);

// This is a schematic sequence. No MD potential, ionization history,
// physical time, fluence or probability of a surviving defect is implied.
export function createLattice(scene) {
  const group = new T.Group();
  scene.add(group);
  const { sites, bonds, origin, interstitial } = silicon();
  const tilt = new T.Euler(0.29, 0.39, -0.065);
  const scale = 0.52;
  const positions = sites.map((p) => p.clone().multiplyScalar(scale).applyEuler(tilt));
  const atoms = crystal(new T.SphereGeometry(1, 24, 16), sites.length);
  const links = crystal(new T.CylinderGeometry(1, 1, 1, 8), bonds.length);
  const rays3d = rays(maxTracks + 10);
  group.add(atoms, links, rays3d.mesh);
  const marker = (color) => {
    const ring = new T.Mesh(
      new T.RingGeometry(0.32, 0.35, 64),
      new T.MeshBasicMaterial({
        color,
        transparent: true,
        depthTest: false,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    );
    ring.renderOrder = 6;
    // Always face the camera in the local axes of the orbiting group.
    const rotation = new T.Quaternion();
    ring.onBeforeRender = (_r, _s, camera) => {
      group.getWorldQuaternion(rotation).invert();
      ring.quaternion.copy(rotation).multiply(camera.quaternion);
      ring.updateMatrixWorld();
    };
    group.add(ring);
    return ring;
  };
  const vacancy = marker('#ff7b9f'),
    displaced = marker('#83ffda');
  const matrix = new T.Matrix4(),
    rotation = new T.Quaternion(),
    up = vector(0, 1, 0);
  const sz = vector(),
    mid = vector(),
    direction = vector(),
    color = new T.Color();
  const zero = vector(),
    recoil = interstitial.clone().multiplyScalar(scale).applyEuler(tilt);
  const incident = vector(0.14, -1, 0.04).normalize();
  const normal = recoil.clone().normalize();
  // A classical elastic encounter sets the alpha's outgoing direction
  // and relative speed. Use mass numbers as approximate masses and a
  // stationary Si-28 target. The subsequent recoil path is illustrative.
  const exit = incident.clone().addScaledVector(normal, ((-2 * 28) / (4 + 28)) * incident.dot(normal));
  const start = incident.clone().multiplyScalar(-4.6);
  const alphaSpeed = start.length() / hit;
  const alpha = vector(),
    tail = vector(),
    head = vector();
  function draw(t, count = 1) {
    const u = T.MathUtils.clamp(t, 0, 1);
    const n = T.MathUtils.clamp(Math.round(count), 1, maxTracks);
    const release = smooth(u, hit, 0.46);
    const settle = smooth(u, hit, 0.78);
    const flash = Math.exp(-Math.pow((u - hit) / 0.026, 2));
    const atom = positions[origin].copy(recoil).multiplyScalar(settle);
    const bondsLeft = 1 - release;
    let k = 0;
    for (const [i, p] of positions.entries()) {
      const depth = T.MathUtils.clamp(0.74 + p.z * 0.16, 0.29, 1);
      const bright = flash * Math.exp(-p.lengthSq() * 0.42);
      const focus = i === origin;
      const r = focus ? 0.235 : 0.169;
      atoms.setMatrixAt(i, matrix.makeScale(r, r, r).setPosition(p));
      color.setRGB(0.31 * depth + bright, 0.65 * depth + 0.45 * bright, 0.94 * depth + 0.1 * bright);
      if (focus) color.setRGB(0.25 + bright, 1, 0.81);
      atoms.setColorAt(i, color);
    }
    for (const [i, j] of bonds) {
      const strength = i === origin || j === origin ? bondsLeft : 1;
      if (!strength) continue;
      const p = positions[i],
        q = positions[j];
      direction.subVectors(q, p);
      sz.set(0.029 * strength, direction.length(), 0.029 * strength);
      mid.addVectors(p, q).multiplyScalar(0.5);
      rotation.setFromUnitVectors(up, direction.normalize());
      links.setMatrixAt(k, matrix.compose(mid, rotation, sz));
      links.setColorAt(
        k++,
        color.setRGB(0.25, 0.53, 0.71).multiplyScalar(T.MathUtils.clamp(0.66 + mid.z * 0.17, 0.22, 1)),
      );
    }
    links.count = k;
    for (const mesh of [atoms, links]) {
      mesh.instanceMatrix.needsUpdate = mesh.instanceColor.needsUpdate = true;
    }
    vacancy.material.opacity = smooth(u, 0.47, 0.54);
    displaced.position.copy(atom);
    displaced.material.opacity = 1 - smooth(u, 0.34, 0.4) + smooth(u, 0.53, 0.61);
    rays3d.begin();
    // Repeatable background tracks change only in number when count changes.
    const attenuation = Math.pow(n, -0.24);
    for (let i = 1; i < n; i++) {
      const a = 1.45 * u + 0.22 - scatter(i + 13) * 0.93;
      if (a < 0 || a > 1) continue;
      const x = (scatter(i * 3) - 0.5) * 9.1,
        z = (scatter(i * 5) - 0.5) * 4;
      head.set(x + 0.85 * a, 4.1 - 9.3 * a, z);
      tail.set(head.x - 0.19, head.y + 2, head.z);
      const weight = (1 - smooth(a, 0.83, 1)) * (0.48 + 0.42 * scatter(i + 121)) * attenuation;
      rays3d.add(tail, head, 0.058, amber, weight);
    }
    if (u < hit) {
      alpha.lerpVectors(start, zero, u / hit);
      rays3d.add(start, alpha, 0.17, amber, 1.3);
    } else {
      alpha.copy(exit).multiplyScalar((u - hit) * alphaSpeed);
      rays3d.add(start, zero, 0.13, amber, 0.56 * (1 - smooth(u, 0.43, 0.98)));
      rays3d.add(zero, alpha, 0.13, amber, 1.15 * (1 - smooth(u, 0.68, 0.94)));
      rays3d.add(zero, atom, 0.089, mint, 0.72 * release);
    }
    rays3d.add(alpha, alpha, 0.59, amber, 0.66 * (1 - smooth(u, 0.68, 0.94)));
    rays3d.add(zero, zero, 1.42, amber, flash);
    rays3d.add(atom, atom, 0.64, mint, 0.17);
    rays3d.end();
  }
  function dispose() {
    group.removeFromParent();
    for (const mesh of group.children) {
      mesh.geometry.dispose();
      mesh.material.dispose();
      if (mesh.isInstancedMesh) mesh.dispose();
    }
  }
  draw(0);
  return { draw, dispose };
}
