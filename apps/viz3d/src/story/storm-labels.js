/**
 * Follow one visible tracer from the actual seeded buffers. Projection of a
 * representative tracer is only a label anchor. Probe uses the spectrum engine.
 */
import { C_AU_S, OMEGA_SUN, R_SUN_AU, SPIRAL_A } from '../astro.js';

// Keep in step with the event shaders in helio.js and spiralR in tracers.js.
export function tracerPosition(layer, i, tau, lon) {
  const { aS, aP, aT, aD } = layer.obj.geometry.attributes;
  if (aS) {
    const t = tau - aS.getX(i);
    if (t < 0) return null;
    const d = t * layer.obj.material.uniforms.uBeta.value * C_AU_S * aS.getW(i);
    const s = d / Math.sqrt(1 + d / 0.3) + 0.02;
    let r = s / Math.hypot(1, (SPIRAL_A * s) / 1.6);
    for (let j = 0; j < 4; j++) {
      const q = Math.hypot(1, SPIRAL_A * r);
      r -= (0.5 * (r * q + Math.asinh(SPIRAL_A * r) / SPIRAL_A) - s) / q;
    }
    const ph = lon + aS.getY(i) + OMEGA_SUN * tau - SPIRAL_A * r,
      lat = aS.getZ(i);
    return [r * Math.cos(lat) * Math.cos(ph), r * Math.cos(lat) * Math.sin(ph), r * Math.sin(lat)];
  }
  const t = tau - (aP ? aP.getY(i) : aT.getX(i));
  if (t < 0 || (aP && t > aP.getZ(i))) return null;
  const dx = aD.getX(i),
    dy = aD.getY(i);
  if (dx * Math.cos(lon) + dy * Math.sin(lon) < 0) return null;
  const r = R_SUN_AU * 1.02 + C_AU_S * t * (aP ? aP.getX(i) : 1);
  return [dx * r, dy * r, aD.getZ(i) * r];
}

const names = ['', 'Coronal loops', 'Solar flare', 'X-ray photon', 'Solar neutron', 'Solar proton'];
const layers = ['', '', '', 'flare|1', 'sn|0', 'sep|1'];

export function stormLabels(app) {
  const tag = app.$('storm-tag'),
    name = app.$('storm-name'),
    line = app.$('storm-line');
  let stage = -1,
    index = -1;
  return (n, tau, lon) => {
    if (n !== stage) {
      stage = n;
      index = -1;
      name.textContent = names[n];
    }
    if (!n || app.sampling.enabled() || app.flight) return void (tag.hidden = true);
    const w = innerWidth,
      h = innerHeight;
    let point;
    const layer = app.layers[layers[n]];
    if (n < 3) {
      const radius = R_SUN_AU * (n === 1 ? 1.25 : 1.09);
      point = app.project([
        radius * Math.cos(lon) - app.origin[0],
        radius * Math.sin(lon) - app.origin[1],
        0,
      ]);
    } else if (layer) {
      const tracer = (i) => {
        const p = tracerPosition(layer, i, tau, lon);
        const q = p && app.project(p);
        if (!q?.ok || q.x < 18 || q.x > w - 18 || q.y < h * 0.19 || q.y > h * 0.78) return null;
        return q;
      };
      point = index >= 0 ? tracer(index) : null;
      if (!point) {
        let min = Infinity;
        for (let i = 0; i < 768; i++) {
          const q = tracer(i);
          if (!q) continue;
          const score = Math.hypot(q.x - w * 0.61, q.y - h * 0.38);
          if (score < min) {
            min = score;
            index = i;
            point = q;
          }
        }
      }
    }
    if (!point?.ok) return void (tag.hidden = true);
    tag.hidden = false;
    const { x, y } = point;
    const small = w < 620;
    const left = small ? Math.max(10, Math.min(w - 154, x - 72)) : x > w / 2 ? x - 217 : x + 72;
    const top = small
      ? Math.max(100, y - 94)
      : Math.max(app.$('storm-clock').getBoundingClientRect().bottom + 20, y - 66);
    const dx = left + 70 - x,
      dy = top + 16 - y;
    tag.style.setProperty('--tone', layer?.row.color || '#ffca78');
    tag.style.transform = 'translate(' + x + 'px,' + y + 'px)';
    line.style.width = Math.hypot(dx, dy) + 'px';
    line.style.transform = 'rotate(' + Math.atan2(dy, dx) + 'rad)';
    name.style.transform = 'translate(' + (left - x) + 'px,' + (top - y) + 'px)';
  };
}
