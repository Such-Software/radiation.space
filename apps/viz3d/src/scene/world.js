/**
 * The world around the camera: the Sun, the planets and the Moon with their orbits, the deep-space
 * probes (scene/probetracks.js), the stars, the Parker spiral, Earth's system and the space station.
 * Everything heliocentric hangs in one group shifted by the floating origin. Frame steps 2, 5, 8, 9,
 * 10, 11 (the probes) and 12.
 */
import { loadGlobeMaps } from '../globe.js';
import * as THREE from 'three';
import { disposeTree } from './dispose.js';
import {
  PLANETS,
  helio,
  orbitPath,
  R_E_AU,
  R_SUN_AU,
  OMEGA_SUN,
  AU_KM,
  rng,
  isoDir,
  moonGeo,
  MOON,
} from '../astro.js';
import { PROBES } from '../spacecraft.js';
import { parkerSpiral } from '../helio.js';
import { EarthSystem, zSphere } from '../earth.js';
import { Station } from '../station.js';
import { moonPos, probePos } from './probes3d.js';
import { installProbeTracks } from './probetracks.js';

const D2R = Math.PI / 180;

/** Install the world on the app: publishes world, bodies, buildOrbits, earth, station; returns them and the frame steps. */
export function installWorld(app) {
  const { st } = app;
  const { scene, camera, controls, sunLight } = app.three;
  const world = new THREE.Group();
  scene.add(world); // heliocentric objects, shifted by -origin
  const sunMat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 } },
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN; varying vec3 vP; void main(){ vN = normalize(normalMatrix * normal); vP = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform float uT; varying vec3 vN; varying vec3 vP;
float h(vec3 p){ return fract(sin(dot(p, vec3(12.9898, 78.233, 37.719))) * 43758.5453); }
float n3(vec3 p){ vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(h(i), h(i + vec3(1,0,0)), f.x), mix(h(i + vec3(0,1,0)), h(i + vec3(1,1,0)), f.x), f.y),
             mix(mix(h(i + vec3(0,0,1)), h(i + vec3(1,0,1)), f.x), mix(h(i + vec3(0,1,1)), h(i + vec3(1,1,1)), f.x), f.y), f.z); }
void main(){
  #include <logdepthbuf_fragment>
  float mu = clamp(abs(vN.z), 0.0, 1.0);
  float limb = 0.35 + 0.65 * pow(mu, 0.45);
  vec3 q = normalize(vP) * 9.0;
  float g = 0.65 * n3(q + uT * 0.02) + 0.35 * n3(q * 2.3 - uT * 0.03);
  vec3 c = mix(vec3(1.0, 0.55, 0.18), vec3(1.0, 0.92, 0.7), g) * limb;
  gl_FragColor = vec4(c, 1.0);
}`,
  });
  const sun = new THREE.Mesh(new THREE.SphereGeometry(R_SUN_AU, 64, 32), sunMat);
  sun.layers.enable(1); // GLOW
  world.add(sun);
  const glowTex = (() => {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,220,160,0.9)');
    gr.addColorStop(0.15, 'rgba(255,170,80,0.35)');
    gr.addColorStop(1, 'rgba(255,140,40,0)');
    g.fillStyle = gr;
    g.fillRect(0, 0, 256, 256);
    return new THREE.CanvasTexture(c);
  })();
  const sunGlow = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTex,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      transparent: true,
    }),
  );
  world.add(sunGlow);

  const bodies = {};
  for (const p of PLANETS) {
    if (p.key === 'earth') continue;
    const g = new THREE.Group();
    const mesh = new THREE.Mesh(
      zSphere(1, 48, 24),
      new THREE.MeshStandardMaterial({ color: p.color, roughness: 0.95, metalness: 0 }),
    );
    g.add(mesh);
    if (p.key === 'saturn') {
      const ring = new THREE.Mesh(
        new THREE.RingGeometry(1.24, 2.27, 96),
        new THREE.MeshBasicMaterial({
          color: 0xcdbb8f,
          side: THREE.DoubleSide,
          transparent: true,
          opacity: 0.55,
        }),
      );
      ring.rotation.x = 26.7 * D2R;
      g.add(ring);
    }
    world.add(g);
    bodies[p.key] = { def: p, group: g, r_AU: p.r_km / AU_KM };
  }
  const orbitLines = new THREE.Group();
  world.add(orbitLines);
  function buildOrbits() {
    // Rebuilt every 30 simulated days and on each time jump: free the old lines' buffers.
    disposeTree(orbitLines);
    orbitLines.clear();
    for (const p of PLANETS) {
      const pts = orbitPath(p.key, st.ms, 512).map((v) => new THREE.Vector3(...v));
      const l = new THREE.Line(
        new THREE.BufferGeometry().setFromPoints(pts),
        new THREE.LineBasicMaterial({ color: 0x5d6470, transparent: true, opacity: 0.55, depthWrite: false }),
      );
      l.frustumCulled = false;
      orbitLines.add(l);
    }
  }
  buildOrbits();

  // The Moon: a lit sphere at its true geocentric position, with its orbit over one sidereal month.
  {
    const g = new THREE.Group();
    g.add(
      new THREE.Mesh(
        zSphere(1, 48, 24),
        new THREE.MeshStandardMaterial({ color: MOON.color, roughness: 1, metalness: 0 }),
      ),
    );
    world.add(g);
    bodies.moon = { def: MOON, group: g, r_AU: MOON.r_km / AU_KM, magK: 0.0035 };
  }
  const moonOrbit = new THREE.Line(
    new THREE.BufferGeometry(),
    new THREE.LineBasicMaterial({ color: 0x8a8780, transparent: true, opacity: 0.45, depthWrite: false }),
  );
  moonOrbit.frustumCulled = false;
  world.add(moonOrbit);
  let moonOrbitMs = null;
  function buildMoonOrbit() {
    const pts = [];
    for (let k = 0; k <= 160; k++)
      pts.push(new THREE.Vector3(...moonGeo(st.ms + (k / 160 - 0.5) * 27.32 * 86400e3)));
    moonOrbit.geometry.dispose();
    moonOrbit.geometry = new THREE.BufferGeometry().setFromPoints(pts);
    moonOrbitMs = st.ms;
  }

  const tracks = installProbeTracks(app, world);
  const { probeGroup, probeObjs } = tracks;
  const stars = (() => {
    const r = rng(99),
      n = 6000,
      pos = new Float32Array(n * 3),
      col = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      const d = isoDir(r),
        R = 2e4;
      pos.set(
        d.map((x) => x * R),
        3 * i,
      );
      const b = 0.25 + 0.75 * Math.pow(r(), 6);
      col.set([b, b * (0.9 + 0.1 * r()), b * (0.85 + 0.2 * r())], 3 * i);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    const m = new THREE.Points(
      g,
      new THREE.PointsMaterial({ size: 1.4, sizeAttenuation: false, vertexColors: true, depthWrite: false }),
    );
    m.frustumCulled = false;
    return m;
  })();
  scene.add(stars);

  const spiral = parkerSpiral({});
  world.add(spiral);
  const earth = new EarthSystem();
  scene.add(earth.root);
  // The photographs of the Earth start downloading now and go on the globe when they arrive; the
  // drawn map shows until then (globe.js).
  loadGlobeMaps(earth.globe.material, {
    tier: app.tier,
    anisotropy: app.three.renderer.capabilities.getMaxAnisotropy(),
  });
  const station = new Station(scene);
  const ISS_KEY = 'c_400_51.6';

  let lastOrbitRebuild = st.ms;
  /** Frame step 2: the planet orbits are redrawn every 30 simulated days. */
  function rebuildOrbits(F) {
    if (Math.abs(st.ms - lastOrbitRebuild) > 30 * 86400e3) {
      buildOrbits();
      lastOrbitRebuild = st.ms;
    }
  }
  /** Frame step 5: where the Sun, the planets, the Moon and the probes are (F.pos). */
  function positions(F) {
    const pos = { sun: [0, 0, 0], free: st.free };
    for (const p of PLANETS) pos[p.key] = helio(p.key, st.ms);
    pos.moon = moonPos(st.ms);
    for (const p of PROBES) pos[p.key] = probePos(p.key, st.ms) || pos.earth;
    Object.assign(F, { pos });
  }
  /** Frame step 8: the world around the focus; the Sun and bodies enlarged to stay visible. */
  function place(F) {
    const { pos } = F;
    world.position.set(-app.origin[0], -app.origin[1], -app.origin[2]);
    sunLight.position.set(-app.origin[0], -app.origin[1], -app.origin[2]);
    const camDist = camera.position.length();
    controls.minDistance = st.follow ? 3e-7 : app.bodyRadiusAU(st.focus) * 1.15;
    const camW = [
      camera.position.x + app.origin[0],
      camera.position.y + app.origin[1],
      camera.position.z + app.origin[2],
    ];
    const dist = (p) => Math.hypot(p[0] - camW[0], p[1] - camW[1], p[2] - camW[2]);
    const mag = (key, R) => (st.magnify ? Math.max(1, (0.006 * dist(pos[key])) / R) : 1);

    const sSun = st.magnify ? Math.max(1, (0.0035 * dist([0, 0, 0])) / R_SUN_AU) : 1;
    sun.scale.setScalar(sSun);
    sunGlow.scale.setScalar(R_SUN_AU * sSun * 9);
    sunMat.uniforms.uT.value = st.flow;
    const dispR = { sun: R_SUN_AU * sSun };
    for (const [key, B] of Object.entries(bodies)) {
      const p = pos[key],
        m = B.magK ? (st.magnify ? Math.max(1, (B.magK * dist(p)) / B.r_AU) : 1) : mag(key, B.r_AU);
      B.group.position.set(p[0], p[1], p[2]);
      B.group.scale.setScalar(B.r_AU * m);
      dispR[key] = B.r_AU * m;
    }
    const eP = pos.earth;
    const sE = st.magnify ? Math.max(1, (0.006 * dist(eP)) / R_E_AU) : 1;
    dispR.earth = R_E_AU * sE;
    Object.assign(F, { camDist, camW, dist, sSun, dispR, eP, sE });
  }
  /** Frame step 9: Earth's system at the clock's time. */
  function earthStep(F) {
    const { eP, sE } = F;
    const sunDir = [-eP[0], -eP[1], -eP[2]];
    earth.update(st.ms, sunDir, eP, app.origin, sE * R_E_AU, st.playing ? st.rate * 0.6 : 0);
    app.prevSE = sE;
  }
  /** Frame step 10: what is shown near Earth, the orbits and spiral fading near a body, the Moon. */
  function context(F) {
    const { pos, camDist, dist, dispR, eP, sE } = F;
    const near = sE < 40;
    earth.context.field.visible = st.ctx.has('field') && near;
    earth.context.mp.visible = st.ctx.has('mp') && near;
    earth.context.orbits.visible = st.ctx.has('sats') && near;
    // Planet orbits and the Parker spiral fade out as the camera closes in on a body: seen from inside
    // the ecliptic, at planetary distances, they are long straight lines across the whole view.
    const helioFade = Math.min(1, Math.max(0, (Math.log10(camDist) + 2.3) / 1.0));
    orbitLines.visible = st.ctx.has('orbits') && helioFade > 0.02;
    orbitLines.children.forEach((l) => {
      l.material.opacity = 0.55 * helioFade;
    });
    spiral.visible = st.ctx.has('spiral') && helioFade > 0.02;
    spiral.rotation.z = ((OMEGA_SUN * st.ms) / 1000) % (2 * Math.PI);
    spiral.children.forEach((l) => {
      l.material.opacity = 0.3 * helioFade;
    });
    // The Moon disappears into a magnified Earth when zoomed far out; its orbit shows near Earth only.
    const eDisp = R_E_AU * sE,
      mGeo = Math.hypot(pos.moon[0] - eP[0], pos.moon[1] - eP[1], pos.moon[2] - eP[2]);
    bodies.moon.group.visible = eDisp + dispR.moon < 0.8 * mGeo;
    if (moonOrbitMs === null || Math.abs(st.ms - moonOrbitMs) > 86400e3) buildMoonOrbit();
    moonOrbit.position.set(eP[0], eP[1], eP[2]);
    moonOrbit.visible = st.ctx.has('orbits') && bodies.moon.group.visible && dist(eP) < 0.08;
  }
  /** Frame step 12: the stars; the hole the heliosphere's tracers leave around Earth (F.holeR). */
  function sky(F) {
    const { sE } = F;
    stars.visible = st.ctx.has('stars');
    const holeR = (earth.mp ? earth.mp.r0 * 1.15 : 11) * sE * R_E_AU;
    Object.assign(F, { holeR });
  }
  Object.assign(app, { world, bodies, buildOrbits, earth, station, ISS_KEY, probeObjs });
  return {
    world,
    bodies,
    buildOrbits,
    earth,
    station,
    ISS_KEY,
    probeGroup,
    probeObjs,
    rebuildOrbits,
    positions,
    place,
    earthStep,
    context,
    probes: tracks.update,
    sky,
  };
}
