// Orthographic helium-4 model. The camera moves around a frozen sample.
// Nucleon packing and the large size of the nucleus are illustrative.
import { bead, glow, matterWave, particleColors as colors } from '../material.js';
import { chargeFor } from './investigate.js';

const tau = Math.PI * 2;
const count = 6000;
export const cloudCount = (t) => Math.ceil(t * count);

// A screened 1s approximation, not a correlated two-electron calculation.
// In units of the density decay length, p(r) ∝ r² exp(-r). Draw the radius
// as the sum of three exponentials and pick a uniform direction on a sphere.
// Keep one realization in memory so rotating or scrubbing never resamples it.
let realization;
function measurements(sample) {
  if (realization?.sample === sample) return realization;
  let seed = 4753 + Math.imul(sample, 374761393);
  const random = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) + 0.5) / 4294967296;
  const points = Array.from({ length: count }, () => {
    const r = -0.148 * Math.log(random() * random() * random());
    const z = 2 * random() - 1;
    const a = random() * tau;
    const d = r * Math.sqrt(1 - z * z);
    return { x: d * Math.cos(a), y: d * Math.sin(a), z: r * z };
  });
  // Pick two examples that clear the enlarged nucleus and fit the default
  // view. Only the large markers are selected for visibility.
  const markers = [-1, 1].map((sign) =>
    points.find(({ x, y, z }) => {
      const d = Math.hypot(x, y);
      return x * sign > 0.27 && d > 0.64 && d < 0.83 && Math.abs(z) < 0.35;
    }),
  );
  realization = { points, markers, sample };
  return realization;
}

// The four alternate corners of a cube form a regular tetrahedron. Roll it
// slightly so the two front protons sit on a diagonal at the home angle.
const core = [
  [-1, -1, 1],
  [1, 1, 1],
  [1, -1, -1],
  [-1, 1, -1],
].map(([x, y, z]) => ({
  x: (x * Math.cos(0.3) + y * Math.sin(0.3)) * Math.SQRT1_2,
  y: (y * Math.cos(0.3) - x * Math.sin(0.3)) * Math.SQRT1_2,
  z: z * Math.SQRT1_2,
  kind: z > 0 ? 'proton' : 'neutron',
}));

function camera(yaw, pitch) {
  const ca = Math.cos(yaw),
    sa = Math.sin(yaw);
  const cb = Math.cos(pitch),
    sb = Math.sin(pitch);
  return ({ x, y, z }) => {
    const front = z * ca - x * sa;
    return { x: x * ca + z * sa, y: y * cb + front * sb, z: front * cb - y * sb };
  };
}

// Paint translucent flecks in batches by depth. Distant points are blue
// and fine, nearer points pick up the pale blue of the electron markers.
function cloud(c, cx, cy, r, project, points, n, emphasis) {
  c.save();
  c.globalAlpha *= emphasis;
  glow(c, cx, cy, 1.16 * r, '#2561d7', 'a4');
  glow(c, cx, cy, 0.68 * r, '#47baff', '9c');
  c.globalCompositeOperation = 'lighter';
  const tints = ['#2656d7', '#3682eb', '#61bfff', '#cceaff'];
  const layers = tints.map(() => new Path2D());
  const size = Math.max(0.72, r / 175);
  for (let i = 0; i < n; i++) {
    const p = project(points[i]);
    const d = p.x * p.x + p.y * p.y;
    if (d > 1.32) continue;
    const k = p.z < -0.16 ? 0 : p.z < 0.08 ? 1 : p.z < 0.32 ? 2 : 3;
    const radius = size * (0.58 + k * 0.14 + (i % 5) * 0.058) * Math.min(1, (1.32 - d) * 1.45);
    const x = cx + p.x * r,
      y = cy + p.y * r;
    layers[k].moveTo(x + radius, y);
    layers[k].arc(x, y, radius, 0, tau);
  }
  for (const [k, path] of layers.entries()) {
    c.fillStyle = tints[k];
    c.fill(path);
  }
  // Cool bloom around the brightest foreground flecks.
  c.strokeStyle = '#4a9cff21';
  c.lineWidth = size * 2.8;
  c.stroke(layers[3]);
  c.restore();
}

const tones = { proton: colors.boundProton, neutron: colors.boundNeutron, electron: colors.electron };
const signs = { proton: 1, neutron: 0, electron: -1 };
function cluster(c, cx, cy, radius, project, focus, electrons = []) {
  const bodies = core.map((p) => {
    const { x, y, z } = project(p);
    return { x: cx + x * radius, y: cy + y * radius, z: z * radius, r: radius, kind: p.kind };
  });
  bodies.push(...electrons);
  // Selected particles remain visible through the translucent shell.
  bodies.sort((a, b) => Number(a.kind === focus) - Number(b.kind === focus) || a.z - b.z);
  for (const [i, { x, y, z, r, kind }] of bodies.entries()) {
    c.save();
    if (focus && focus !== kind) c.globalAlpha *= 0.24;
    if (kind === 'electron') glow(c, x, y, r * 2.45, '#47b7ff', 'b8');
    if (focus === kind) glow(c, x, y, r * 1.58, colors[kind], 'bc');
    bead(c, x, y, r, tones[kind], signs[kind]);
    // Contact shadows where the tightly packed beads meet. The key
    // light in material.js comes from the upper left.
    if (kind !== 'electron' && !focus) {
      c.beginPath();
      c.arc(x, y, r, 0, tau);
      for (const other of bodies.slice(i + 1)) {
        if (other.kind === 'electron') continue;
        c.globalAlpha = Math.min(1, (other.z - z) / r);
        const u = other.x + r * 0.12,
          v = other.y + r * 0.17;
        const shade = c.createRadialGradient(u, v, r * 0.88, u, v, r * 1.42);
        shade.addColorStop(0, '#1d091db0');
        shade.addColorStop(1, '#17122000');
        c.fillStyle = shade;
        c.fill();
      }
    }
    c.restore();
  }
  return bodies;
}

export function drawAtom(c, w, h, t, v, view = {}) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0, sample = 0, focus } = view;
  const cx = w / 2 + panX,
    cy = h / 2 + panY;
  const r = Math.min(w, h) * 0.48 * zoom;
  const project = camera(yaw + 0.72 * (t - 1), pitch + 0.22 * Math.sin(Math.PI * t));
  if (v === 1) {
    glow(c, cx, cy, r * 1.03, '#fe9059', '58');
    return cluster(c, cx, cy, r * 0.45, project, focus);
  }
  const { points, markers } = measurements(sample);
  const dots = v === 2;
  const intensity = dots ? 0.76 * Math.sqrt(t) : 0.42;
  cloud(
    c,
    cx,
    cy,
    r,
    project,
    points,
    dots ? cloudCount(t) : 2400,
    intensity * (focus === 'electron' ? 1.4 : focus ? 0.3 : 1),
  );
  const bound = dots
    ? []
    : markers.map((p) => {
        const { x, y, z } = project(p);
        return { x: cx + x * r, y: cy + y * r, z: z * r, r: r * 0.135, kind: 'electron' };
      });
  return cluster(c, cx, cy, r * (dots ? 0.075 : 0.213), project, focus, bound);
}

export function drawIon(c, w, h, t, v, view = {}) {
  const lost = chargeFor('ion', v);
  if (!lost) return drawAtom(c, w, h, t, 0, view);
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0, sample = 0, focus } = view;
  const project = camera(yaw + 0.26 * (t - 1), pitch);
  const r = Math.min(w * 0.33, h * 0.47) * zoom;
  const cx = w / 2 + panX - w * 0.16 * zoom,
    cy = h / 2 + panY;
  const bound = [];
  if (lost === 1) {
    const { points, markers } = measurements(sample);
    cloud(c, cx, cy, r, project, points, 1600, focus && focus !== 'electron' ? 0.09 : 0.32);
    const { x, y, z } = project(markers[0]);
    bound.push({ x: cx + x * r, y: cy + y * r, z: z * r, r: r * 0.13, kind: 'electron' });
  } else glow(c, cx, cy, r, colors.alpha, '55');
  const bodies = cluster(c, cx, cy, r * (lost === 1 ? 0.21 : 0.32), project, focus, bound);
  // The ejected packets stay in the picture plane while the core turns.
  c.save();
  if (focus && focus !== 'electron') c.globalAlpha *= 0.24;
  for (let i = 0; i < lost; i++) {
    const offset = lost === 1 ? -0.21 : i ? 0.49 : -0.49;
    const x = r * 0.67 * (1 - t) + w * zoom * 0.435 * t;
    const y = r * offset * (0.55 + 0.45 * t);
    bodies.push({ x: cx + x, y: cy + y, r: r * 0.28, kind: 'electron' });
    matterWave(c, cx + x, cy + y, Math.atan2(y, x), r * 0.92, colors.electron, t * tau * 3);
  }
  c.restore();
  return bodies;
}

// The photoionization diagram aligns its electron markers to a ray.
export function heliumTarget(c, x, y, r, hit) {
  const project = camera(0, 0);
  cloud(c, x, y, hit ? 0.8 * r : r, project, measurements(0).points, hit ? 1000 : 2000, 0.5);
  cluster(c, x, y, r * 0.145, project);
}
