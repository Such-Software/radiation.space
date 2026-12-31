import { highlightReadout, leader, say } from './readout.js';
import { packing } from './nucleus.js';
import { heliumTransfer } from './energy.js';
import { densityLength, drawIonField } from './ion-field.js';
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
    const r = -densityLength * Math.log(random() * random() * random());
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
      return y * sign > 0.63 && d < 0.8 && Math.abs(x) < 0.27 && Math.abs(z) < 0.35;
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
    // Keep the cached view through small zoom steps. Give a large, still
    // close-up more samples once its diameter exceeds twice the usual raster.
    const diameter = 2 * size * c.getTransform().a;
    const pixels = view.dragging ? 224 : diameter > 2 * 384 ? 512 : 384;
    drawNuclearDensity(c, cx, cy, size, sites, project, 1, focus, pixels);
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
const first = 0.28,
  handoff = 0.5,
  second = 0.64,
  summary = 0.86;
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
  const both = v !== 0 && t >= summary;
  const stage = transferIndex(t, v) + Number(recombine);
  const names = ['He', 'He⁺', 'He²⁺'];
  const source = both ? (recombine ? 'He²⁺' : 'He') : names[stage];
  const product = both ? (recombine ? 'He' : 'He²⁺') : names[stage + (recombine ? -1 : 1)];
  const electron = both ? '2e⁻' : 'e⁻',
    photon = both ? '2γ' : 'γ';
  return [source, '+', recombine ? electron : photon, '→', product, '+', recombine ? photon : electron];
}

function reaction(c, w, h, t, v, size) {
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

// Keep the equation and energy of each encounter on screen through its
// products. The marker in the second lane travels in the opposite y direction.
function transferIndex(t, v) {
  if (v === 0) return 0;
  const step = t < handoff ? 0 : 1;
  return v === 2 ? 1 - step : step;
}
const lanes = [25, 55].map((energy, i) => {
  const angle = i ? -0.16 : 0.16;
  return {
    angle,
    loss: heliumTransfer(i, energy, angle),
    gain: heliumTransfer(i, energy, angle, true),
  };
});
export function ionLight(t, v) {
  const [first, second] = energyRows(t, v);
  if (second) return 'EUV · ' + first.photon.toFixed(0) + ' eV then ' + second.photon.toFixed(0) + ' eV';
  const { photon, photonNm } = first;
  return 'Extreme UV · ' + photon.toFixed(0) + ' eV · ' + photonNm.toFixed(1) + ' nm';
}

// Use the very same kinematics as the emitted packets. Both rows remain
// available at the end, including when reduced motion skips playback.
function energyRows(t, v) {
  const capture = v === 2;
  const indices = v && t >= summary ? (capture ? [1, 0] : [0, 1]) : [transferIndex(t, v)];
  return indices.map((i) => lanes[i][capture ? 'gain' : 'loss']);
}

function electronNm(row) {
  return row.electronNm.toPrecision(3) + ' nm';
}

export function ionReading(t, v) {
  const rows = energyRows(t, v).map(
    (row) =>
      row.binding.toFixed(1) +
      ' eV binding, ' +
      row.kinetic.toFixed(1) +
      ' eV electron kinetic energy, electron wavelength ' +
      electronNm(row),
  );
  const { electron, incoming, progress } = encounter(t, v);
  const active =
    progress < (electron ? edge : 1)
      ? (incoming ? 'Incoming ' : 'Outgoing ') + (electron ? 'electron. ' : 'photon. ')
      : '';
  return active + ionLight(t, v) + '. ' + rows.join('. Then ') + '. ' + fieldLabel(t, v);
}

// Read the same balance in both directions. Light stays at the left
// (where the photon enters or leaves), the free electron at the right.
function energyDiagram(c, w, y, size, t, v, target) {
  const rows = energyRows(t, v);
  const span = Math.min(w - 4, size * 32);
  const small = Math.max(14, size * 0.84);
  const compact = span < small * 29;
  const stacked = rows.length > 1 && compact;
  const tones = ['#88f7d5', '#ffcf86', '#90ccff'];
  const labels = compact
    ? [say('Extreme UV', 'EUV photon'), 'Binding', 'Electron']
    : ['Extreme UV photon', 'Binding energy', say('Electron', 'e⁻ kinetic energy')];
  const [wave, light, motion] = say(compact ? ['', '', ''] : ['Wavelength ', 'Energy ', 'Energy '], [
    'λ = ',
    'E = ',
    'KE = ',
  ]);
  const center = (i) => w / 2 + (i - 1) * span * 0.33;
  const side = span * 0.336;
  const line = stacked ? small * 1.08 : size * 1.16;
  const top = y + (stacked ? small * 0.65 : size * 0.86);
  const height = line * 2 + size * 1.63;
  c.save();
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  function write(value, x, row, color, font = small) {
    c.font = '600 ' + font + 'px "IBM Plex Sans",sans-serif';
    c.fillStyle = color;
    c.fillText(value, x, top + line * row);
  }
  if (target) {
    const slot = target.electron ? 2 : 0;
    const x = center(slot);
    const mid = top + line;
    highlightReadout(c, x, mid, side, height, tones[slot], target.opacity);
    leader(c, x, mid + height / 2, target.x, target.y, tones[slot], size, target.opacity, target.bend);
  }
  for (const [i, label] of labels.entries()) write(label, center(i), 0, tones[i]);
  for (const [j, row] of rows.entries()) {
    const photon = row.photon.toFixed(0) + ' eV';
    const wavelength = row.photonNm.toFixed(1) + ' nm';
    const kinetic = row.kinetic.toFixed(1) + ' eV';
    const binding = row.binding.toFixed(1) + ' eV';
    const index = rows.length === 1 ? transferIndex(t, v) : v === 2 ? 1 - j : j;
    const ions = ['He', 'He⁺', 'He²⁺'];
    const transition =
      v === 2 ? ions[index + 1] + ' → ' + ions[index] : ions[index] + ' → ' + ions[index + 1];
    const detail = rows.length === 1 || stacked;
    const n = detail ? 2 * (j + 1) : j + 1;
    if (detail) {
      write(wave + wavelength, center(0), n - 1, '#b0d9cf');
      write(transition, center(1), n - 1, '#e3c89f');
      write(wave + electronNm(row), center(2), n - 1, '#bbd9f7');
    }
    const values = detail
      ? [light + photon, binding, motion + kinetic]
      : [wavelength + ' · ' + photon, binding, electronNm(row) + ' · ' + kinetic];
    for (const [i, value] of values.entries())
      write(value, center(i), n, tones[i], detail && !stacked ? size : small);
    for (const [i, op] of ['≈', '+'].entries())
      write(op, w / 2 + (2 * i - 1) * span * 0.14, n, '#c3d9ed', size);
  }
  c.restore();
}

// The center of the free packet crosses the right edge at the same
// fraction on every screen. Reserve the rest for the trailing wave.
const edge = 0.8;
function encounter(t, v) {
  const early = !v || t < handoff;
  const at = early ? first : second;
  const start = early ? 0 : handoff;
  const end = !v ? 0.76 : early ? handoff : summary;
  const dt = t - at;
  const incoming = dt < 0;
  const span = incoming ? at - start : end - at;
  return { dt, incoming, electron: incoming === (v === 2), progress: Math.abs(dt) / span };
}

function fieldLabel(t, v) {
  const q = ionCharge(t, v);
  if (!q) return 'He · neutral · screened';
  const { electron, progress } = encounter(t, v);
  if (electron && progress < edge) {
    return q === 1 ? 'He⁺ + e⁻ · net 0' : 'He²⁺ + e⁻ · net +e';
  }
  return q === 1 ? 'He⁺ · +e · radial field' : 'He²⁺ · +2e · radial field';
}

function ionKey(c, w, y, size, text, color) {
  c.save();
  c.font = '600 ' + size + 'px "IBM Plex Sans",sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  c.strokeStyle = '#071425';
  c.lineJoin = 'round';
  c.lineWidth = 4;
  c.strokeText(text, w / 2, y);
  c.fillStyle = color;
  c.fillText(text, w / 2, y);
  c.restore();
}

export function drawIon(c, w, h, t, v, view = {}) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0, sample = 0, focus } = view;
  const project = camera(yaw, pitch);
  const fs = Math.min(23, Math.max(15, Math.min(w / 25, h / 16)));
  const margin = Math.max(0, (h - w * 1.11) / 2);
  const top = margin + fs * 4.42;
  const bottom = h - margin - 3.68 * fs;
  const r = Math.max(1, Math.min(w * 0.285, (bottom - top) * 0.39)) * zoom;
  const ox = w / 2 + panX + 0.09 * r,
    oy = (top + bottom) / 2 + panY;
  const { points, markers } = measurements(sample);
  const recombine = v === 2;
  const q = ionCharge(t, v);
  // Integrate both impulse vectors on an exaggerated displacement scale.
  // Keep projecting the escaped packets from the encounter point, even
  // after the recoiling ion has moved on.
  // Flatten the launch angles on very wide canvases to keep both lanes
  // in view. Recompute the recoil for those same angles.
  const events = lanes.slice(0, v ? 2 : 1).map(({ angle, gain, loss }, i) => {
    const later = recombine ? !i : !!i;
    const slope = Math.min(Math.abs(angle), (0.24 * r) / (0.5 * w));
    const heading = Math.sign(angle) * slope;
    const target =
      heading === angle ? (recombine ? gain : loss) : heliumTransfer(i, loss.photon, heading, recombine);
    return { angle: heading, at: later ? second : first, ...target };
  });
  function center(u) {
    let x = ox,
      y = oy;
    for (const e of events) {
      const dt = Math.max(0, u - e.at);
      x += (r * dt * e.px) / 1800;
      y += (r * dt * e.py) / 1800;
    }
    return { x, y };
  }
  const { x: cx, y: cy } = center(t);
  const contraction = recombine ? 1 - clamp((t - second) / 0.09) : clamp((t - first) / 0.09);
  const shell = r * (1 - 0.15 * contraction);
  const offsets = [markers[1], markers[0]].map(project);
  function site(i, x, y, scale) {
    const p = offsets[i];
    return { x: x + p.x * scale, y: y + p.y * scale, z: p.z * scale, r: r * 0.13, kind: 'electron' };
  }
  const i = transferIndex(t, v);
  const e = events[i];
  const { dt, incoming, electron, progress } = encounter(t, v);
  const origin = center(e.at);
  const point = site(i, origin.x, origin.y, r * (i ? 0.85 : 1));
  const length = Math.min(w * 0.29, r * 1.13);
  // The electron is centered on its packet. The photon travels tip first.
  const distance = electron
    ? Math.max(0, w - point.x) / edge
    : Math.max(0.3 * length, point.x + (incoming ? -1.07 : 1.07) * length);
  const d = distance * progress;
  const x = point.x + (electron ? d : -d);
  const y = point.y + (electron ? Math.tan(e.angle) * d : 0);
  if (!focus) {
    // Blend a local packet into the spherical density at capture (reverse
    // at release). Once outside the view, retain only the local ion field.
    const mobile = electron && progress < 1;
    const fraction = mobile ? clamp(Math.abs(dt) / 0.03) : 1;
    const weight = mobile ? fraction * clamp((w - x + 0.35 * length) / (0.63 * length)) : 0;
    drawIonField(
      c,
      cx,
      cy,
      r,
      {
        charge: q - (1 - fraction),
        shell: shell / r,
        free: weight > 0 ? { x: (x - cx) / r, y: (y - cy) / r, weight } : null,
      },
      w,
      top,
      bottom,
    );
  }
  if (q < 2) {
    const opacity = focus && focus !== 'electron' ? 0.09 : q ? 0.68 : 0.79;
    cloud(c, cx, cy, shell, project, points, q ? 2600 : 4000, opacity, true);
  } else glow(c, cx, cy, r, colors.alpha, '55');
  const sites = [site(0, cx, cy, r), site(1, cx, cy, shell)];
  const bodies = cluster(c, cx, cy, r * 0.215, project, focus, sites.slice(q));
  let target;
  if (progress < 1 || (incoming && !electron)) {
    c.save();
    if (focus && focus !== 'electron') c.globalAlpha *= 0.24;
    const flash = clamp(1 - Math.abs(dt) / 0.04);
    if (flash) {
      c.save();
      c.globalAlpha *= flash;
      glow(c, point.x, point.y, r * 0.55, colors.gamma, 'e0');
      glow(c, point.x, point.y, r * 0.18, '#ffffff', 'ff');
      c.restore();
    }
    const angle = (electron ? e.angle : Math.PI) + (incoming ? Math.PI : 0);
    const size = incoming ? length : Math.min(length, d * (electron ? 1.9 : 1));
    const phase = dt * tau * (electron ? 10 : 15);
    if (electron || (incoming && e.at === second)) c.globalAlpha *= clamp((1 - progress) / 0.16);
    if (electron) {
      matterWave(c, x, y, angle, size, colors.electron, phase, ((size / length) * 5) / e.electronNm);
      const radius = Math.max(6, r * 0.09);
      bead(c, x, y, radius, colors.electron, -1);
      if (x - radius < w) bodies.push({ x, y, r: radius, kind: 'electron', free: true });
      if (x >= 0 && x <= w)
        target = {
          electron,
          x,
          y: y - radius - fs * 0.42,
          opacity: clamp(Math.min(x, w - x) / fs) * c.globalAlpha,
        };
    } else {
      photonPacket(c, x, y, angle, size, colors.gamma, ((size / length) * 137) / e.photonNm, phase);
      // The tip reverses direction on capture. Track the visible ribbon
      // until its tail has cleared the frame.
      const left = Math.max(0, incoming ? x - size : x);
      const right = Math.min(w, incoming ? x : x + size);
      if (right > left)
        target = {
          electron,
          x: (left + right) / 2,
          y: y - size * 0.082 - fs * 0.4,
          opacity: clamp((right - left) / (fs * 1.5)) * c.globalAlpha,
        };
    }
    c.restore();
  }
  if (!focus) {
    if (target && (target.y < top || target.y > bottom)) target = null;
    // Route around the nucleus when the active packet is in the lower lane.
    if (target && target.y > cy) {
      target.bend = electron ? Math.max(target.x, cx + r) : Math.min(target.x, cx - r);
    }
    energyDiagram(c, w, margin, fs, t, v, target);
    ionKey(c, w, h - margin - fs * 3, fs, fieldLabel(t, v), q ? '#ffd283' : '#b2c7df');
    reaction(c, w, h - margin, t, v, fs);
  }
  return bodies;
}

// The photoionization diagram aligns its electron markers to a ray.
export function heliumTarget(c, x, y, r, hit) {
  const project = camera(0, 0);
  cloud(c, x, y, hit ? 0.8 * r : r, project, measurements(0).points, hit ? 1000 : 2000, 0.5);
  cluster(c, x, y, r * 0.145, project);
}
