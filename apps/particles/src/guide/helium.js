import { drawNuclearDensity } from './nuclear-density.js';
import { spheres, mist } from './atom-gpu.js';
import { shells } from './shells.js';
// Orthographic helium-4 model. The camera moves around a frozen sample.
// Nucleon packing and the large size of the nucleus are illustrative.
import { bead, glow, matterWave, photonPacket, particleColors as colors } from '../material.js';

const tau = Math.PI * 2;
const count = 6000;
export const cloudCount = (t) => Math.round(count * t ** 3);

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
function cloud(c, cx, cy, r, project, points, n, emphasis, diffuse = false) {
  let volume = false;
  if (diffuse) {
    volume = mist(c, cx, cy, r, points, n, project, emphasis);
    c.save();
    c.globalCompositeOperation = 'lighter';
    c.globalAlpha = emphasis;
    glow(c, cx, cy, 0.44 * r, '#28c9ff', '86');
    glow(c, cx, cy, 0.23 * r, '#ffbd89', 'bf');
    c.restore();
  }
  c.save();
  c.globalAlpha *= emphasis * (volume ? 0.24 : 1);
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
const signs = { proton: 0, neutron: 0, electron: -1 };
function cluster(c, cx, cy, radius, project, focus, electrons = [], sites = core) {
  const bodies = sites.map((p) => {
    const { x, y, z } = project(p);
    return { x: cx + x * radius, y: cy + y * radius, z: z * radius, r: radius, kind: p.kind };
  });
  bodies.push(...electrons);
  const selected = (kind) => (focus === 'nucleon' ? kind !== 'electron' : kind === focus);
  // Selected particles remain visible through the translucent shell.
  bodies.sort((a, b) => Number(selected(a.kind)) - Number(selected(b.kind)) || a.z - b.z);
  if (sites !== core) {
    for (const b of electrons) glow(c, b.x, b.y, b.r * 2.2, '#1e92ff', '88');
    if (spheres(c, bodies, cx, cy, focus)) return bodies;
  }
  for (const [i, { x, y, z, r, kind }] of bodies.entries()) {
    c.save();
    if (focus && !selected(kind)) c.globalAlpha *= 0.24;
    if (kind === 'electron') glow(c, x, y, r * 2.45, '#47b7ff', 'b8');
    if (selected(kind)) glow(c, x, y, r * 1.58, colors[kind], 'bc');
    bead(c, x, y, r, tones[kind], signs[kind]);
    if (selected(kind)) {
      c.strokeStyle = kind === 'proton' ? '#ff9886' : kind === 'neutron' ? '#f9e8c4' : '#9ad0ff';
      c.lineWidth = Math.max(1.5, r * 0.033);
      c.beginPath();
      c.arc(x, y, r * 1.035, 0, tau);
      c.stroke();
    }
    // Contact shadows where the tightly packed beads meet. The key
    // light in material.js comes from the upper left.
    if (kind !== 'electron' && !focus && sites.length <= 40) {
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

// Relax a seeded, isotropic cluster under a weak central pull. Pairwise
// contact corrections preserve individual spheres without rows of aligned sites.
const clusters = new Map();
function relax(a) {
  const sites = Array.from({ length: a }, (_, i) => {
    const t = i * 2.399963,
      u = 2 * ((i * 0.754877666 + 0.5) % 1) - 1;
    const r = Math.cbrt(i) * 1.22,
      d = r * Math.sqrt(1 - u * u);
    return { x: d * Math.cos(t), y: d * Math.sin(t), z: r * u };
  });
  for (let step = 0; step < 80; step++) {
    const pull = step < 55 ? 0.987 : 1;
    for (const p of sites) {
      p.x *= pull;
      p.y *= pull;
      p.z *= pull;
    }
    for (let i = 1; i < a; i++) {
      const p = sites[i];
      for (let j = 0; j < i; j++) {
        const q = sites[j],
          x = p.x - q.x,
          y = p.y - q.y,
          z = p.z - q.z;
        const d = x * x + y * y + z * z;
        if (d >= 4) continue;
        const k = 1 / Math.sqrt(d) - 0.5;
        p.x += x * k;
        p.y += y * k;
        p.z += z * k;
        q.x -= x * k;
        q.y -= y * k;
        q.z -= z * k;
      }
    }
  }
  for (const key of ['x', 'y', 'z']) {
    const mean = sites.reduce((sum, p) => sum + p[key], 0) / a;
    for (const p of sites) p[key] -= mean;
  }
  return sites;
}
export function packing({ a, z }) {
  if (!clusters.has(a)) clusters.set(a, relax(a));
  return clusters.get(a).map((p, i) => ({
    ...p,
    kind: Math.round(((i + 1) * z) / a) > Math.round((i * z) / a) ? 'proton' : 'neutron',
  }));
}

function cloudNucleus(c, cx, cy, size, sites, project, points, cloudProject, r, count) {
  drawNuclearDensity(c, cx, cy, size, sites, project);
  const bodies = [];
  bodies.targets = [];
  for (let i = 0; i < count; i += 3) {
    const point = points[i];
    const { x, y } = cloudProject(point);
    if (x * x + y * y < 1.02)
      bodies.targets.push({ x: cx + x * r, y: cy + y * r, orbital: point.orbital ?? 0 });
  }
  return bodies;
}

function schematic(c, cx, cy, r, project, v, t, { atom, focus, sample = 0, yaw = 0, pitch = 0 }) {
  const sites = packing(atom);
  const extent = 1 + Math.max(...sites.map((p) => Math.hypot(p.x, p.y, p.z)));
  const fade = v === 2 ? Math.min(1, t / 0.32) : 0;
  const size = r * (v === 1 ? 0.92 : 0.34 - 0.17 * fade);
  const markers = [];
  if (v !== 1) {
    const sampleSet = shells(atom.z, sample);
    const shellProject = camera(yaw + 0.58, pitch + 0.37);
    const brightness = v === 2 ? 0.88 * Math.sqrt(t) : 0.13;
    cloud(
      c,
      cx,
      cy,
      r,
      shellProject,
      sampleSet.points,
      v === 2 ? cloudCount(t) : 1800,
      brightness * (focus === 'electron' ? 1.25 : focus ? 0.28 : 1),
      v === 2,
    );
    if (v === 2 && fade === 1 && !focus)
      return cloudNucleus(c, cx, cy, size, sites, project, sampleSet.points, shellProject, r, cloudCount(t));
    if (fade < 1)
      for (const site of sampleSet.markers) {
        const { x, y, z } = project(site);
        markers.push({
          orbital: site.orbital,
          x: cx + x * r,
          y: cy + y * r,
          z: z * r,
          r: r * Math.min(0.115, 0.39 / Math.sqrt(atom.z)) * (1 - fade),
          kind: 'electron',
        });
      }
  }
  glow(c, cx, cy, size * 1.22, '#fe9059', '58');
  return cluster(c, cx, cy, size / extent, project, focus, markers, sites);
}

export function drawAtom(c, w, h, t, v, view = {}) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0, sample = 0, focus } = view;
  const cx = w / 2 + panX,
    cy = h / 2 + panY;
  const r = Math.min(w, h) * 0.48 * zoom;
  const project =
    v === 2 ? camera(yaw, pitch) : camera(yaw + 0.72 * (t - 1), pitch + 0.22 * Math.sin(Math.PI * t));
  if (view.atom && view.atom.id !== 'He-4') return schematic(c, cx, cy, r, project, v, t, view);
  if (v === 1) {
    glow(c, cx, cy, r * 1.03, '#fe9059', '58');
    return cluster(c, cx, cy, r * 0.45, project, focus, [], view.atom ? [...core] : core);
  }
  const { points, markers } = measurements(sample);
  const diffuse = v === 2;
  const fade = diffuse ? Math.min(1, t / 0.29) : 0;
  const intensity = diffuse ? 0.76 * Math.sqrt(t) : 0.28;
  cloud(
    c,
    cx,
    cy,
    r,
    project,
    points,
    diffuse ? cloudCount(t) : 2400,
    intensity * (focus === 'electron' ? 1.4 : focus ? 0.3 : 1),
    v === 2 && !!view.atom,
  );
  if (view.atom && diffuse && fade === 1 && !focus)
    return cloudNucleus(c, cx, cy, r * 0.17, core, project, points, project, r, cloudCount(t));
  const bound =
    diffuse && fade === 1
      ? []
      : markers.map((p) => {
          const { x, y, z } = project(p);
          return { x: cx + x * r, y: cy + y * r, z: z * r, r: r * 0.135 * (1 - fade), kind: 'electron' };
        });
  return cluster(c, cx, cy, r * (0.213 - 0.138 * fade), project, focus, bound, view.atom ? [...core] : core);
}

// Fractions of the playback, shared by the model and its charge readout.
const first = 0.36,
  second = 0.64,
  capture = 0.5;
export function ionCharge(t, v) {
  if (v === 2) return t < capture ? 1 : 0;
  if (t < first) return 0;
  return v === 1 && t >= second ? 2 : 1;
}

const clamp = (u) => Math.max(0, Math.min(1, u));

export function drawIon(c, w, h, t, v, view = {}) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0, sample = 0, focus } = view;
  const project = camera(yaw, pitch);
  const r = Math.min(w * 0.31, h * 0.44) * zoom;
  const cx = w / 2 + panX - w * 0.145 * zoom,
    cy = h / 2 + panY;
  const { points, markers } = measurements(sample);
  const recombine = v === 2;
  const q = ionCharge(t, v);
  // The remaining 1s electron is held more tightly without screening.
  // Ease the change of scale, keeping the same sample and nucleus.
  const contraction = recombine ? 1 - clamp((t - capture) / 0.09) : clamp((t - first) / 0.09);
  const shell = r * (1 - 0.15 * contraction);
  if (q < 2) {
    const opacity = focus && focus !== 'electron' ? 0.09 : q ? 0.32 : 0.45;
    cloud(c, cx, cy, shell, project, points, q ? 1400 : 2400, opacity);
  } else glow(c, cx, cy, r, colors.alpha, '55');
  // Align each interaction with its projected electron marker. As in the
  // photoionization diagram, packet travel is in the picture plane.
  const sites = [markers[1], markers[0]].map((p, i) => {
    const { x, y, z } = project(p);
    const size = i ? shell : r;
    return { x: cx + x * size, y: cy + y * size, z: z * size, r: r * 0.13, kind: 'electron' };
  });
  const bodies = cluster(c, cx, cy, r * 0.215, project, focus, sites.slice(q));
  c.save();
  if (focus && focus !== 'electron') c.globalAlpha *= 0.24;
  const phase = t * tau * 5;
  for (let i = 0; i < (v === 1 ? 2 : 1); i++) {
    const site = sites[i];
    const dt = t - (recombine ? capture : i ? second : first);
    if (i && t < first) continue;
    const flash = clamp(1 - Math.abs(dt) / 0.08);
    if (flash) {
      c.save();
      c.globalAlpha *= flash;
      glow(c, site.x, site.y, r * 0.55, colors.gamma, 'e0');
      glow(c, site.x, site.y, r * 0.18, '#ffffff', 'ff');
      c.restore();
    }
    if (i < q) {
      const dx = cx + w * zoom * 0.46 - site.x;
      const dy = cy + r * (i ? -0.74 : 0.68) - site.y;
      const u = clamp(Math.abs(dt) / (recombine ? capture : i ? 0.32 : 0.54));
      const x = site.x + dx * u,
        y = site.y + dy * u;
      const angle = Math.atan2(dy, dx) + (recombine ? Math.PI : 0);
      matterWave(c, x, y, angle, r * 0.86, colors.electron, phase);
      bodies.push({ x, y, r: r * 0.23, kind: 'electron', free: true });
    } else {
      const dx = cx + w * zoom * 0.595 - site.x;
      const dy = cy - r * (i ? 0.89 : 0.27) - site.y;
      const angle = Math.atan2(dy, dx) + (recombine ? 0 : Math.PI);
      // Anchor the leading tip. Keep the crest spacing fixed as a new
      // photon emerges, and fit the incoming packet inside the canvas.
      const distance = Math.hypot(dx, dy);
      const length = r * 0.82;
      const u = recombine ? clamp(dt / 0.4) : (-dt / (i ? second - first : first)) * (1 - length / distance);
      const size = recombine ? Math.min(length, u * distance) : length;
      const cycles = (i ? 6 : 3) * (size / length);
      photonPacket(c, site.x + u * dx, site.y + u * dy, angle, size, colors.gamma, cycles, phase);
    }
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
