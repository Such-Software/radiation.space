/**
 * The deep-space probes drawn in the 3D view: each probe's JPL Horizons track (past bright, future
 * faint) and marker, the heliosphere boundaries, and the schematic craft at a focused probe (frame
 * step 11). Where the probes are, and what the panel says about them, is scene/probes3d.js.
 */
import * as THREE from 'three';
import { PROBES, probeState, trackPoints, TS_MODEL_AU, HP_MODEL_AU } from '../spacecraft.js';
import { ProbeCraft } from '../probecraft.js';
import { probePos } from './probes3d.js';

const D2R = Math.PI / 180;

/** Install the probes' tracks in the heliocentric group `world`; returns them and frame step 11. */
export function installProbeTracks(app, world) {
  const { st } = app;
  const { scene, camera, canvas } = app.three;
  // Deep-space probes: the JPL Horizons trajectory (past bright, future faint), a marker, and the
  // heliosphere boundaries they crossed.
  const probeGroup = new THREE.Group();
  world.add(probeGroup);
  const probeObjs = {};
  for (const p of PROBES) {
    const attr = new THREE.BufferAttribute(trackPoints(p), 3);
    const mk = (op) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', attr);
      const l = new THREE.Line(
        g,
        new THREE.LineBasicMaterial({ color: p.color, transparent: true, opacity: op, depthWrite: false }),
      );
      l.frustumCulled = false;
      probeGroup.add(l);
      return l;
    };
    const past = mk(0.55),
      future = mk(0.16);
    const mg = new THREE.BufferGeometry();
    mg.setAttribute('position', new THREE.BufferAttribute(new Float32Array(3), 3));
    const marker = new THREE.Points(
      mg,
      new THREE.PointsMaterial({ color: p.color, size: 7, sizeAttenuation: false, depthWrite: false }),
    );
    marker.frustumCulled = false;
    probeGroup.add(marker);
    const cross = p.crossings.map((c) => ({ ...c, pos: probeState(p, c.ms).pos }));
    probeObjs[p.key] = { p, past, future, marker, cross };
  }
  function boundaryRing(r, op) {
    const pts = [];
    for (let k = 0; k <= 256; k++) {
      const a = (k / 256) * 2 * Math.PI;
      pts.push(new THREE.Vector3(r * Math.cos(a), r * Math.sin(a), 0));
    }
    const l = new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineDashedMaterial({
        color: 0x8fa4c4,
        transparent: true,
        opacity: op,
        dashSize: r / 40,
        gapSize: r / 60,
        depthWrite: false,
      }),
    );
    l.computeLineDistances();
    l.frustumCulled = false;
    probeGroup.add(l);
    return l;
  }
  const tsRing = boundaryRing(TS_MODEL_AU, 0.22),
    hpRing = boundaryRing(HP_MODEL_AU, 0.3);
  const probeCraft = new ProbeCraft(scene);
  /** Frame step 11: tracks split at the clock's time, markers, the craft when a probe is in focus. */
  function update(F) {
    const { pos, camDist, eP, dist } = F;
    // Probes: past and future track split at the current sample, marker, schematic craft when focused
    const showProbes = st.ctx.has('probes');
    probeGroup.visible = showProbes;
    const far = Math.min(1, Math.max(0, (Math.log10(camDist) - 0.3) / 0.7));
    tsRing.visible = hpRing.visible = showProbes && far > 0.02;
    tsRing.material.opacity = 0.22 * far;
    hpRing.material.opacity = 0.3 * far;
    const td = (st.ms - Date.UTC(2000, 0, 1, 12)) / 86400e3;
    for (const o of Object.values(probeObjs)) {
      const q = probePos(o.p.key, st.ms),
        on = showProbes && !!q;
      o.marker.visible = o.past.visible = on;
      o.future.visible = showProbes;
      if (!showProbes) continue;
      let i = o.p.t.findIndex((x) => x > td);
      if (i < 0) i = o.p.t.length;
      o.past.geometry.setDrawRange(0, i);
      o.future.geometry.setDrawRange(Math.max(0, i - 1), o.p.t.length);
      if (q) o.marker.position.set(q[0], q[1], q[2]);
    }
    const fp = app.isProbe(st.focus) && pos[st.focus] !== pos.earth ? pos[st.focus] : null;
    probeCraft.update(!!fp && showProbes && camDist < 3, {
      pos: fp ? [fp[0] - app.origin[0], fp[1] - app.origin[1], fp[2] - app.origin[2]] : [0, 0, 0],
      toEarth: fp ? [eP[0] - fp[0], eP[1] - fp[1], eP[2] - fp[2]] : [0, 0, 1],
      px: 40,
      pxSize: fp ? (2 * Math.tan((camera.fov * D2R) / 2) * dist(fp)) / canvas.clientHeight : 1,
    });
  }
  return { probeGroup, probeObjs, tsRing, hpRing, probeCraft, update };
}
