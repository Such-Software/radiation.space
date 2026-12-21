import { packing } from './nucleus.js';
import { familyColors } from './orbitals.js';
import { drawNuclearDensity } from './nuclear-density.js';
import { spheres, mist } from './atom-gpu.js';
import { shells, overviewScale } from './shells.js';
import { atomStage } from './timeline.js';
// Orthographic helium-4 model. The camera moves around a frozen sample.
// Nucleon packing and the large size of the nucleus are illustrative.
import { bead, glow, matterWave, photonPacket, particleColors as colors } from '../material.js';

const tau = Math.PI * 2;
const count = 6000;
export const cloudCount = (t) => atomStage(t).count;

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
    c.globalAlpha *= emphasis;
    glow(c, cx, cy, 0.44 * r, '#28c9ff', '86');
    glow(c, cx, cy, 0.23 * r, '#ffbd89', 'bf');
    c.restore();
  }
  c.save();
  c.globalAlpha *= emphasis * (volume ? 0.24 : 1);
  glow(c, cx, cy, 1.16 * r, '#2561d7', 'a4');
  glow(c, cx, cy, 0.68 * r, '#47baff', '9c');
  // Without the GPU haze pass, keep the glow but soften the sample points
  // so they don't overpower the much smaller shell markers on phones.
  if (diffuse && !volume) c.globalAlpha *= 0.52;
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
    for (const b of electrons) glow(c, b.x, b.y, b.r * 2, familyColors[b.l] ?? '#1e92ff', '59');
    if (spheres(c, bodies, cx, cy, focus)) return bodies;
  }
  for (const [i, { x, y, z, r, kind, l }] of bodies.entries()) {
    c.save();
    if (focus && !selected(kind)) c.globalAlpha *= 0.24;
    if (kind === 'electron') glow(c, x, y, r * 2, familyColors[l] ?? '#47b7ff', '66');
    if (selected(kind)) glow(c, x, y, r * 1.58, colors[kind], 'bc');
    bead(c, x, y, r, familyColors[l] ?? tones[kind], signs[kind]);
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
      const opacity = c.globalAlpha;
      for (const other of bodies.slice(i + 1)) {
        if (other.kind === 'electron') continue;
        c.globalAlpha = opacity * Math.min(1, (other.z - z) / r);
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

const helium = { id: 'He-4', a: 4, z: 2 };

function drawLabel(c, { label, x, y, r, halfHeight, l }, active = false) {
  c.fillStyle = active ? familyColors[l] : '#091624';
  c.beginPath();
  c.roundRect(x - r, y - halfHeight, r * 2, halfHeight * 2, 5);
  c.fill();
  c.fillStyle = active ? '#091624' : familyColors[l] + 'da';
  c.fillText(label, x, y);
}

// One name per occupied subshell. Use empty arc space, dropping labels
// before they can cover a counting marker, the nucleus or another name.
function shellLabels(c, w, h, cx, cy, r, core, bands, markers) {
  const font = Math.min(18, Math.max(14, r * 0.048));
  const placed = [],
    named = new Set();
  c.save();
  c.font = '600 ' + font + 'px system-ui,sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  for (const { n, l, d, a, angle } of bands) {
    const label = n + 'spdf'[l];
    if (named.has(label)) continue;
    const dx = c.measureText(label).width / 2 + 3,
      dy = font * 0.58;
    if (d * r < core + Math.hypot(dx, dy)) continue;
    for (const shift of [0.46, -0.46, 0.34, -0.34, 0.22, -0.22]) {
      const az = a + angle * shift,
        x = cx + d * r * Math.cos(az),
        y = cy + d * r * Math.sin(az);
      if (x < dx || x > w - dx || y < dy || y > h - dy) continue;
      if (placed.some((p) => Math.abs(x - p.x) < dx * 2 + 4 && Math.abs(y - p.y) < dy * 2 + 3)) continue;
      if (
        markers.some(
          (p) =>
            Math.hypot(Math.max(0, Math.abs(x - p.x) - dx), Math.max(0, Math.abs(y - p.y) - dy)) < p.r + 2,
        )
      )
        continue;
      const tag = { x, y, r: dx, halfHeight: dy, kind: 'electron', label, l, font: c.font };
      drawLabel(c, tag);
      named.add(label);
      placed.push(tag);
      break;
    }
  }
  c.restore();
  return placed;
}

// A shell is a counting key, not a path through the probability samples.
// As samples take over, shrink the electron symbols to small, still-selectable
// marks. The diagram and the markers share exactly the same hit coordinates.
function drawTicks(c, markers, opacity) {
  c.save();
  c.globalAlpha *= opacity;
  for (const p of markers) {
    c.beginPath();
    c.arc(p.x, p.y, p.r, 0, tau);
    c.fillStyle = familyColors[p.l];
    c.strokeStyle = '#071527';
    c.lineWidth = Math.min(2, 0.7 * p.r);
    c.stroke();
    c.fill();
  }
  c.restore();
}

// Restore the selected markers over the subdued shell diagram and the
// projected density. Keep each electron countable even on a crowded ring.
export function highlightElectrons(c, bodies, selection, cloud) {
  const markers = bodies.filter((p) => selection.indices.includes(p.orbital));
  const color = familyColors[selection.l];
  if (cloud) drawTicks(c, markers, 1);
  for (const { x, y, r } of markers) {
    if (!cloud) bead(c, x, y, r, color, -1);
    c.beginPath();
    c.arc(x, y, r + (cloud ? Math.min(2.5, r * 0.6) : Math.min(3, r * 0.12)), 0, tau);
    c.lineWidth = Math.min(2, r * 0.55);
    c.strokeStyle = color;
    c.stroke();
  }
  const tag = bodies.find((p) => p.label === selection.label);
  if (tag) {
    c.font = tag.font;
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    drawLabel(c, tag, true);
  }
}

export function drawAtom(c, w, h, t, v, view = {}) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0, sample = 0, focus, atom: selected } = view;
  const atom = selected ?? helium;
  const cx = w / 2 + panX,
    cy = h / 2 + panY;
  const r = Math.min(w, h) * 0.48 * zoom;
  const film = v === 2;
  const stage = atomStage(t);
  const turn = film ? stage.turn : t;
  const project = camera(
    yaw + 0.72 * (turn - 1) + (film ? 0.58 * turn : 0),
    pitch + 0.22 * Math.sin(Math.PI * turn) + (film ? 0.37 * turn : 0),
  );
  const sites = packing(atom);
  const extent = 1 + Math.max(...sites.map((p) => Math.hypot(p.x, p.y, p.z)));
  const scale = overviewScale(atom.z);
  // Logarithmic zoom keeps the apparent speed even across different elements.
  let size = 0.92 * r;
  if (film) size *= ((0.24 * scale) / 0.92) ** stage.pullback;
  else if (v === 0) size = r * (atom.id === helium.id ? 0.213 * extent : 0.34 * scale);
  const markers = [],
    labels = [];
  const dissolve = film ? stage.dissolve : 0;
  const reveal = film ? stage.reveal : 1;
  if (v !== 1 && reveal > 0) {
    const sampleSet = shells(atom.z, sample, view.shellTurn);
    const count = film ? stage.count : 0;
    if (count) {
      const brightness = 0.54 * Math.sqrt(dissolve);
      cloud(
        c,
        cx,
        cy,
        r,
        camera(yaw + 0.58, pitch + 0.37),
        sampleSet.points,
        count,
        brightness * (focus === 'electron' ? 1.25 : focus ? 0.28 : 1),
        film,
      );
    }
    c.save();
    c.globalAlpha *= reveal * (focus ? 0.12 : 0.52 - 0.19 * dissolve);
    c.lineCap = 'round';
    for (const { d, a, angle, l } of sampleSet.bands) {
      c.beginPath();
      c.strokeStyle = familyColors[l];
      c.lineWidth = Math.max(1, r * 0.004);
      const half = angle * 0.46;
      c.arc(cx, cy, d * r, a - half, a + half);
      c.stroke();
    }
    c.restore();
    for (const p of sampleSet.markers) {
      const radius = p.r * r;
      const tick = Math.min(3.6, radius * 0.62);
      markers.push({
        orbital: p.orbital,
        l: p.l,
        x: cx + p.x * r,
        y: cy + p.y * r,
        z: p.z * r,
        r: Math.sqrt(reveal) * (radius + (tick - radius) * dissolve),
        kind: 'electron',
      });
    }
    if (dissolve) drawTicks(c, markers, dissolve * (focus ? 0.25 : 0.92));
    if (!focus && (!film || t === 1))
      labels.push(...shellLabels(c, w, h, cx, cy, r, size, sampleSet.bands, markers));
  }

  glow(c, cx, cy, size * 1.22, '#fe9059', '58');
  if (v === 1 && view.density) {
    drawNuclearDensity(c, cx, cy, size, sites, project, 1, focus, view.dragging ? 224 : 384);
    return [];
  }
  if (!film || !stage.merge || (focus && focus !== 'electron'))
    return cluster(c, cx, cy, size / extent, project, focus, markers, sites).concat(labels);

  // Hand off the lighting to the density surface while it still hugs
  // individual nucleons. The field itself then fills in the gaps.
  const opacity = Math.min(1, stage.merge * 4);
  if (opacity < 1) {
    c.save();
    c.globalAlpha *= 1 - opacity ** 4;
    cluster(c, cx, cy, size / extent, project, focus, [], sites);
    c.restore();
  }
  c.save();
  c.globalAlpha *= opacity * (focus ? 0.24 : 1);
  drawNuclearDensity(c, cx, cy, size, sites, project, stage.merge);
  c.restore();
  if (dissolve === 1) return markers.concat(labels);
  if (!markers.length) return [];
  c.save();
  c.globalAlpha *= stage.reveal * (1 - stage.dissolve);
  const bodies = cluster(c, cx, cy, size, project, focus, markers, []);
  c.restore();
  return bodies;
}

// Fractions of the playback, shared by the model and its charge readout.
const first = 0.36,
  second = 0.64;
export function ionCharge(t, v) {
  const exchanged = Number(t >= first) + Number(t >= second);
  if (v === 2) return 2 - exchanged;
  return v === 1 ? exchanged : Math.min(1, exchanged);
}

const clamp = (u) => Math.max(0, Math.min(1, u));

// At the final hold, show the sum of the two sequential reactions.
// During the animation name the current step so both captures are explicit.
export function ionEquation(t, v) {
  const recombine = v === 2;
  const both = v !== 0 && t >= 0.86;
  const q = ionCharge(t, v);
  const stage = recombine ? Math.max(1, q) : v === 1 && q >= 1 ? 1 : 0;
  const names = ['He', 'He⁺', 'He²⁺'];
  const source = both ? (recombine ? 'He²⁺' : 'He') : names[stage];
  const product = both ? (recombine ? 'He' : 'He²⁺') : names[stage + (recombine ? -1 : 1)];
  const electron = both ? '2e⁻' : 'e⁻',
    photon = both ? '2γ' : 'γ';
  return [source, '+', recombine ? electron : photon, '→', product, '+', recombine ? photon : electron];
}

function reaction(c, w, h, t, v) {
  const size = Math.min(24, Math.max(15, Math.min(w / 25, h / 16)));
  const formula = ionEquation(t, v);
  const y = h - size * 1.2;
  c.save();
  c.font = '600 ' + size + 'px "IBM Plex Sans",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const widths = formula.map((symbol) => c.measureText(symbol).width + size * 0.42);
  const span = widths.reduce((a, b) => a + b, 0);
  let x = (w - span) / 2;
  c.beginPath();
  c.roundRect(x - size * 0.5, y - size, span + size, size * 2, size);
  c.fillStyle = '#081427e6';
  c.fill();
  c.strokeStyle = '#274160';
  c.lineWidth = 1;
  c.stroke();
  for (const [i, symbol] of formula.entries()) {
    c.fillStyle = symbol.endsWith('e⁻')
      ? '#91cdff'
      : symbol.endsWith('γ')
        ? '#88f7d5'
        : i % 2
          ? '#96acc7'
          : '#fff1d8';
    c.fillText(symbol, x + widths[i] / 2, y);
    x += widths[i];
  }
  c.restore();
}

export function drawIon(c, w, h, t, v, view = {}) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0, sample = 0, focus } = view;
  const project = camera(yaw, pitch);
  const r = Math.min(w * 0.3, h * 0.37) * zoom;
  const cx = w / 2 + panX - w * 0.17 * zoom,
    cy = h * 0.44 + panY;
  const { points, markers } = measurements(sample);
  const recombine = v === 2;
  const q = ionCharge(t, v);
  // Screening weakens the attraction to the nucleus when a second
  // electron binds. Keep the same orientation and realization throughout.
  const contraction = recombine ? 1 - clamp((t - second) / 0.09) : clamp((t - first) / 0.09);
  const shell = r * (1 - 0.15 * contraction);
  if (q < 2) {
    const opacity = focus && focus !== 'electron' ? 0.09 : q ? 0.48 : 0.65;
    cloud(c, cx, cy, shell, project, points, q ? 2200 : 4000, opacity, true);
  } else glow(c, cx, cy, r, colors.alpha, '55');
  // The first electron removed is the last to be captured. Its site
  // corresponds to neutral helium. The other contracts with the cloud.
  const sites = [markers[1], markers[0]].map((p, i) => {
    const { x, y, z } = project(p);
    const size = i ? shell : r;
    return { x: cx + x * size, y: cy + y * size, z: z * size, r: r * 0.13, kind: 'electron' };
  });
  const bodies = cluster(c, cx, cy, r * 0.215, project, focus, sites.slice(q));
  c.save();
  if (focus && focus !== 'electron') c.globalAlpha *= 0.24;
  const phase = t * tau * 5;
  for (let i = 0; i < (v === 0 ? 1 : 2); i++) {
    const site = sites[i];
    const later = recombine ? !i : !!i;
    const dt = t - (later ? second : first);
    const incoming = dt < 0;
    const span = incoming ? (later ? second - first : first) : v === 0 ? 0.46 : 0.32;
    const flash = clamp(1 - Math.abs(dt) / 0.08);
    if (flash) {
      c.save();
      c.globalAlpha *= flash;
      glow(c, site.x, site.y, r * 0.55, colors.gamma, 'e0');
      glow(c, site.x, site.y, r * 0.18, '#ffffff', 'ff');
      c.restore();
    }
    // Both ambient electrons are present before capture. The second
    // incident photon only enters after the first electron has escaped.
    if (later && t < first && !recombine) continue;
    const electron = i < q;
    const dx = cx + w * zoom * (electron ? 0.5 : 0.6) - site.x;
    const dy = cy + r * (electron ? (i ? -0.65 : 0.63) : i ? -0.83 : 0.15) - site.y;
    const angle = Math.atan2(dy, dx) + (incoming ? Math.PI : 0);
    const distance = Math.hypot(dx, dy);
    const length = Math.min(r * 0.84, distance * 0.68);
    const u = clamp(Math.abs(dt) / span) * (incoming && !electron ? 1 - length / distance : 1);
    const x = site.x + dx * u,
      y = site.y + dy * u;
    const glowColor = electron ? '#89c9ff' : '#88f7d5';
    c.save();
    const beam = c.createLinearGradient(site.x, site.y, site.x + dx, site.y + dy);
    beam.addColorStop(0, glowColor + '10');
    beam.addColorStop(1, glowColor + 'ac');
    c.lineWidth = Math.max(1, r * 0.009);
    c.strokeStyle = beam;
    c.beginPath();
    c.moveTo(x, y);
    c.lineTo(site.x + (incoming ? dx : 0), site.y + (incoming ? dy : 0));
    c.stroke();
    c.restore();
    if (electron) {
      matterWave(c, x, y, angle, length, colors.electron, phase);
      bead(c, x, y, Math.max(6, r * 0.09), colors.electron, -1);
      bodies.push({ x, y, r: r * 0.23, kind: 'electron', free: true });
    } else {
      const size = incoming ? length : Math.min(length, u * distance);
      const cycles = (i ? 5 : 2.5) * (size / length);
      photonPacket(c, x, y, angle, size, colors.gamma, cycles, phase);
    }
  }
  c.restore();
  if (!focus) reaction(c, w, h, t, v);
  return bodies;
}

// The photoionization diagram aligns its electron markers to a ray.
export function heliumTarget(c, x, y, r, hit) {
  const project = camera(0, 0);
  cloud(c, x, y, hit ? 0.8 * r : r, project, measurements(0).points, hit ? 1000 : 2000, 0.5);
  cluster(c, x, y, r * 0.145, project);
}
