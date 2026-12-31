import { bead, matterWave, particleColors } from '../material.js';
import { alphaLines } from './alpha-lines.js';
import { packetLabel, say } from './readout.js';
import { drawDrop } from './drop.js';
import { isotopes, transitions } from './nuclides.js';
import { packing } from './nucleus.js';
import { spheres } from './atom-gpu.js';

// These are explanatory diagrams. Time, track density, radii and angles
// are chosen for visibility and do not come from a transport calculation.
const mint = '#88f7d5';
const gold = '#ffd283';
const coral = '#ff9886';
const ivory = '#f6ebd1';
const iris = '#c4abff';
const blue = '#89c9ff';
const pearl = '#dae8fa';
const tau = 2 * Math.PI;
const clamp = (n) => Math.max(0, Math.min(1, n));
const hydrogen = [
  'NIST · Hydrogen',
  'https://physics.nist.gov/PhysRefData/Handbook/Tables/hydrogentable1.htm',
];
const hydrogenEV = 13.598433;

function disk(c, x, y, r, color) {
  c.fillStyle = color;
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fill();
}

function glow(c, x, y, r, color, opacity = '5c') {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color + opacity);
  g.addColorStop(1, color + '00');
  disk(c, x, y, r, g);
}

function line(c, x, y, a, b, color, width = 1) {
  c.strokeStyle = color;
  c.lineWidth = width;
  c.beginPath();
  c.moveTo(x, y);
  c.lineTo(a, b);
  c.stroke();
}

function track(c, x, y, a, b, color, s) {
  line(c, x, y, a, b, color + '13', 14 * s);
  line(c, x, y, a, b, color + '45', 5 * s);
  line(c, x, y, a, b, color, 1.8 * s);
}

function arrow(c, x, y, radians, size, color) {
  c.save();
  c.translate(x, y);
  c.rotate(radians);
  c.beginPath();
  c.moveTo(0, 0);
  c.lineTo(-size, -size * 0.55);
  c.lineTo(-size * 0.75, 0);
  c.lineTo(-size, size * 0.55);
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function diagram(paint) {
  return (c, w, h, t, v) => {
    const s = Math.min(w / 320, h / 246);
    const size = Math.max(16, Math.min(24, 14 * s));
    c.save();
    c.lineCap = 'round';
    c.font = '600 ' + size + 'px "IBM Plex Sans", sans-serif';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    function label(text, x, y, color = pearl) {
      const half = c.measureText(text).width / 2 + 6;
      x = Math.max(half, Math.min(w - half, x));
      y = Math.max(size * 0.65, Math.min(h - size * 0.65, y));
      c.strokeStyle = '#071323';
      c.lineWidth = 4;
      c.lineJoin = 'round';
      c.strokeText(text, x, y);
      c.fillStyle = color;
      c.fillText(text, x, y);
    }
    paint({ c, w, h, s, size, label }, t, v);
    c.restore();
  };
}

// Use the atom viewer’s relaxed sites and lighting. Cache the few isotopes
// in this lesson so an encounter with two nuclei never reruns the solver.
const models = new Map();
function nucleus(c, x, y, radius, z, a, turn, spread = 0) {
  if (a === 1) return bead(c, x, y, radius, particleColors.proton, 1);
  const key = z + '-' + a;
  if (!models.has(key)) {
    const sites = packing({ z, a });
    const extent = 1 + Math.max(...sites.map((p) => Math.hypot(p.x, p.y, p.z)));
    models.set(key, { sites, extent });
  }
  const { sites, extent } = models.get(key);
  const angle = a === 4 ? 1.1 + Math.sin(turn) * 0.26 : turn;
  const co = Math.cos(angle),
    si = Math.sin(angle),
    r = radius / extent;
  const next = { proton: 0, neutron: 0 };
  const bodies = sites.map((p) => {
    const index = next[p.kind]++;
    const step = radius * 0.342;
    const column = (index % 5) + (p.kind === 'proton' ? -5.25 : 1.25);
    const row = Math.floor(index / 5) - 2.5;
    return {
      x: x + (p.x * co + p.z * si) * r * (1 - spread) + column * step * spread,
      y: y + p.y * r * (1 - spread) + row * step * spread,
      z: (p.z * co - p.x * si) * r * (1 - spread),
      kind: p.kind,
      r: r * (1 - spread) + step * 0.435 * spread,
    };
  });
  glow(c, x, y, 1.64 * radius, a === 4 ? gold : iris);
  // Once separated into counting grids, fade away occlusion shading.
  const shaded = spread < 1 && spheres(c, bodies, x, y);
  if (shaded && spread <= 0.8) return;
  c.save();
  if (shaded) c.globalAlpha *= (spread - 0.8) / 0.2;
  for (const b of bodies.sort((p, q) => p.z - q.z))
    bead(c, b.x, b.y, b.r, b.kind === 'proton' ? particleColors.boundProton : particleColors.boundNeutron);
  c.restore();
}

// Release the same positive probe from rest beside each fixed nucleus.
// Integrate Coulomb repulsion in units of the initial separation. The
// common playback interval is chosen to keep both trajectories in frame.
function separation(z, t) {
  const dt = (1.3 * t) / 48;
  let r = 1,
    speed = 0;
  for (let i = 0; i < 48; i++) {
    speed += (0.5 * dt * z) / (r * r);
    r += dt * speed;
    speed += (0.5 * dt * z) / (r * r);
  }
  return r;
}

// Coulomb force on a +e probe, with r₀ = 100 pm in vacuum.
// k e² ≈ 2.30708 × 10⁻²⁸ N m².
export function probeReading(z, t) {
  const r = separation(z, t);
  return { distancePm: 100 * r, forceNn: (23.0708 * z) / (r * r) };
}

const identity = diagram(({ c, w, h, s, label }, t, v) => {
  const [z, a, symbol] = [
    [1, 1, 'Hydrogen-1'],
    [2, 4, 'Helium-4'],
    [26, 56, 'Iron-56'],
  ][v];
  const x = w * (v === 2 ? 0.5 : 0.295),
    y = h / 2;
  const r = [43, 58, 72][v] * s;
  const beams = [8, 16, 32][v];
  const f = v === 2 ? clamp((t - 0.32) / 0.42) : 0;
  const spread = f * f * (3 - 2 * f);
  c.save();
  c.globalAlpha = 1 - spread;
  // Arrows point away from positive charge. The count is illustrative.
  glow(c, x, y, 142 * s, gold, '25');
  for (let i = 0; i < beams; i++) {
    const angle = (tau * (i + 0.5)) / beams;
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const end = Math.min((x - w * 0.045) / Math.abs(dx), (h * 0.32) / Math.abs(dy));
    const start = r + s * 6;
    if (end - start < 10 * s) continue;
    const dist = start + (end - start) * 0.64;
    const g = c.createLinearGradient(x + start * dx, y + start * dy, x + end * dx, y + end * dy);
    g.addColorStop(0, gold + '16');
    g.addColorStop(0.5, gold + 'a3');
    g.addColorStop(1, gold + '00');
    line(c, x + start * dx, y + start * dy, x + end * dx, y + end * dy, g, 1.3 * s);
    arrow(c, x + dist * dx, y + dist * dy, angle, 7 * s, gold);
  }
  c.restore();
  nucleus(c, x, y, r, z, a, t * tau, spread);
  if (v !== 2) {
    const probe = (u) => x + 0.27 * w * separation(z, u);
    const at = probe(t);
    const { distancePm, forceNn } = probeReading(z, t);
    label('+e probe', 0.73 * w, 0.275 * h, gold);
    label(Math.round(distancePm) + ' pm', 0.73 * w, 0.67 * h, pearl);
    label(forceNn.toFixed(1) + ' nN', 0.73 * w, 0.756 * h, gold);
    line(c, probe(0), y, 0.95 * w, y, gold + '66', 1.4 * s);
    line(c, probe(0), y, at, y, gold, 2 * s);
    for (let i = 0; i <= 5 * t; i++) disk(c, probe(i / 5), y, 2.5 * s, ivory);
    // Draw the force on a separate rail, proportional to 1/r².
    const start = probe(0),
      tip = start + (0.34 * w * forceNn) / 46.1416;
    const rail = y - 0.12 * h;
    line(c, start, rail, tip, rail, gold, Math.max(2, 2 * s));
    arrow(c, tip, rail, 0, Math.min(10 * s, (tip - start) / 2), gold);
    glow(c, at, y, 33 * s, gold, 'ad');
    bead(c, at, y, 12 * s, gold, 1);
  }
  label(symbol + ' nucleus   ·   +' + (z === 1 ? '' : z) + 'e', w / 2, h * 0.105, mint);
  label(z + (z === 1 ? ' proton' : ' protons'), w * 0.29, h * 0.895, coral);
  label(a - z + ' neutrons', w * 0.71, h * 0.895, ivory);
});

function atomCloud(c, x, y, radius) {
  glow(c, x, y, radius, blue, '7e');
  for (let i = 0; i < 380; i++) {
    const d = radius * ((i + 1) / 380) ** 0.8;
    const angle = i * 2.39996;
    disk(c, x + Math.cos(angle) * d, y + Math.sin(angle) * d, radius / 86, blue + '55');
  }
}

// One proton starts at 250 keV and gains 1 MeV in a 1 MV drop.
// Uniform electric field along the motion, so dp/dt is constant.
// Perpendicular entry into the next, 1 T, magnetic field gives r=p/eB.
const restMev = 938.272;
const pc = (kinetic) => Math.sqrt(kinetic * (kinetic + 2 * restMev));
export function beamReading(t) {
  const momentum = pc(0.25) + (pc(1.25) - pc(0.25)) * t;
  const kinetic = momentum ** 2 / (Math.hypot(momentum, restMev) + restMev);
  return { kinetic, progress: clamp(kinetic - 0.25), radiusCm: (100 * pc(1.25)) / 299.792458 };
}
// Strip He in two steps. The second threshold belongs to He⁺. Show the
// extraction field because the source supplies the separating impulse.
const stripFirst = 0.15,
  stripLast = 0.52,
  extracted = 0.87;
function stripping(t) {
  const first = clamp((t - stripFirst) / 0.32);
  const second = clamp((t - stripLast) / 0.32);
  return { first, second, charge: Number(first > 0) + Number(second > 0) };
}
// Normalize each track to the display. He⁺ already accelerates while it
// holds its last electron. The acceleration doubles when that electron leaves.
function extraction(t, z) {
  const travel = (time) =>
    Math.max(0, time - stripFirst) ** 2 + (z === 2 ? Math.max(0, time - stripLast) ** 2 : 0);
  return clamp(travel(t) / travel(extracted));
}
const accelerator = diagram(({ c, w, h, s, size, label }, t, v) => {
  const y = h * 0.5;
  if (v === 0) {
    const x = 0.42 * w;
    const { first, second, charge } = stripping(t);
    for (const z of [1, 2]) {
      const row = (z === 1 ? 0.285 : 0.715) * h;
      const color = z === 1 ? coral : gold;
      const xp = x + extraction(t, z) * w * 0.39;
      c.save();
      c.globalAlpha = z === 1 ? 1 - first : 1 - (first + second) / 2;
      atomCloud(c, xp, row, 42 * s);
      c.restore();
      for (let i = 0; i < z; i++) {
        const q = i ? second : first;
        const from = (i ? x + extraction(Math.min(t, stripLast), z) * w * 0.39 : x) - 29 * s;
        const xe = from - q * (from - w * 0.1);
        const dy = z === 1 ? 0 : (i ? 1 : -1) * s;
        const ye = row + dy * (11 + 12 * q);
        track(c, from, row + dy * 11, xe, ye, blue, s);
        glow(c, xe, ye, 21 * s, blue);
        if (q) {
          const length = Math.min(56 * s, 2 * (from - xe) + 18 * s);
          matterWave(
            c,
            xe,
            ye,
            Math.atan2(dy * 12, -(from - w * 0.1)),
            length,
            particleColors.electron,
            q * tau * 2,
            (length / (56 * s)) * 2.5,
          );
        } else bead(c, xe, ye, 7 * s, particleColors.electron, -1);
      }
      track(c, x, row, xp, row, color, s);
      nucleus(c, xp, row, (z === 1 ? 14 : 22) * s, z, z === 1 ? 1 : 4, t * tau);
    }
    label('H  ·  ' + hydrogenEV.toFixed(1) + ' eV', w * 0.35, h * 0.09);
    if (charge) label('H⁺', w * 0.81, h * 0.09, coral);
    label('Electrons', w * 0.16, y, blue);
    label('Electric field', w * 0.52, y, mint);
    line(c, w * 0.72, y, w * 0.91, y, mint, 1.6 * s);
    arrow(c, w * 0.91, y, 0, 8 * s, mint);
    label('He  ·  24.6 + 54.4 eV', w * 0.35, h * 0.91);
    if (charge) label(charge === 1 ? 'He⁺' : 'He²⁺', w * 0.81, h * 0.91, gold);
    return;
  }
  const bend = v === 2;
  const distance = (u) => (bend ? u : beamReading(u).progress);
  const progress = distance(t);
  const turn = Math.min(1.2, 2 * Math.atan((0.48 * h) / (0.84 * w)));
  const radius = (0.84 * w) / Math.sin(turn);
  const reach = (radius * (1 - Math.cos(turn))) / 2;
  const point = (f) => {
    if (!bend) return [w * (0.07 + 0.86 * f), y];
    return [w * 0.08 + radius * Math.sin(turn * f), y + reach - radius * (1 - Math.cos(turn * f))];
  };
  if (bend) {
    // Crosses indicate a magnetic field into the page. A positive
    // charge moving right bends upward, with constant speed.
    for (let i = 0; i < 9; i++) {
      for (let j = 0; j < 5; j++) {
        const px = w * (0.1 + 0.1 * i),
          py = h * (0.23 + 0.134 * j),
          a = 2.5 * s;
        disk(c, px, py, a * 3, blue + '15');
        line(c, px - a, py - a, px + a, py + a, blue + '85', 1.5 * s);
        line(c, px - a, py + a, px + a, py - a, blue + '85', 1.5 * s);
      }
    }
    label('×  1 T into the screen', w * 0.5, h * 0.1, blue);
    label('1.25 MeV   ·   r ≈ ' + beamReading(1).radiusCm.toFixed(1) + ' cm', w * 0.5, h * 0.9, coral);
  } else {
    for (let i = 0; i < 3; i++) {
      const x = (0.23 + i * 0.27) * w;
      const active = Math.abs(point(progress)[0] - x) < w * 0.11;
      const color = active ? mint : blue;
      glow(c, x, y, 63 * s, color, active ? '72' : '21');
      for (const side of [-1, 1]) {
        const a = x - w * 0.103,
          b = x + w * 0.103;
        const y0 = y + 20 * side * s,
          y1 = y + 66 * side * s;
        const fill = c.createLinearGradient(x, y0, x, y1);
        fill.addColorStop(0, color);
        fill.addColorStop(0.16, '#416282');
        fill.addColorStop(0.55, '#1a344f');
        fill.addColorStop(1, '#587692');
        c.beginPath();
        c.roundRect(a, Math.min(y0, y1), b - a, Math.abs(y1 - y0), 7 * s);
        c.fillStyle = fill;
        c.fill();
        line(c, a + 13 * s, (y1 + y0) / 2, b - 13 * s, (y1 + y0) / 2, color, 1.8 * s);
        arrow(c, b - 10 * s, (y1 + y0) / 2, 0, 8 * s, color);
      }
    }
    label('1 MV potential drop', w * 0.5, h * 0.1, mint);
    const [px, py] = point(progress);
    packetLabel(
      c,
      w,
      px,
      h * 0.89,
      ['Proton  ·  ' + beamReading(t).kinetic.toFixed(2) + ' MeV'],
      coral,
      size,
      [px, py, 8 * s],
    );
  }
  for (const [extent, color, thickness] of [
    [1, pearl + '70', 1],
    [progress, coral + '33', 10],
    [progress, coral, 2],
  ]) {
    c.beginPath();
    for (let i = 0; i <= 60; i++) c.lineTo(...point((i / 60) * extent));
    c.lineWidth = thickness * s;
    c.strokeStyle = color;
    c.stroke();
  }
  // Mark equal time intervals on both trajectories.
  for (let i = 0; i < 10; i++) {
    const [px, py] = point(distance(i / 10));
    disk(c, px, py, 3.8 * s, '#071324');
    disk(c, px, py, 2.5 * s, i / 10 <= t ? pearl : '#627997');
  }
  arrow(c, ...point(1), bend ? -turn : 0, 9 * s, pearl);
  const [x, py] = point(progress);
  if (bend) {
    const a = -turn * progress - Math.PI / 2;
    const u = x + Math.cos(a) * 40 * s,
      v = py + Math.sin(a) * 40 * s;
    line(c, x, py, u, v, mint, 2 * s);
    arrow(c, u, v, a, 9 * s, mint);
    label('F', u + 15 * s * Math.cos(turn * progress), v - 15 * s * Math.sin(turn * progress), mint);
  }
  glow(c, x, py, 25 * s, coral);
  bead(c, x, py, 8 * s, particleColors.proton, 1);
});

const decays = ['Am-241', 'Th-232', 'Po-210'].map((id) => {
  const atom = isotopes.get(id);
  const { daughter } = transitions(atom).find(({ mode }) => mode.actor === 'alpha');
  const { kinetic, recoil, excitation, source } = alphaLines[id];
  return {
    atom,
    daughter,
    source,
    excitation,
    label: 'α ' + (kinetic / 1000).toFixed(3) + ' MeV   ·   Recoil ≈ ' + recoil.toPrecision(3) + ' keV',
  };
});
const decay = diagram(({ c, w, h, label }, t, v) => {
  const { atom, daughter, excitation, label: energies } = decays[v];
  const phase = Math.min(1, t / 0.9);
  drawDrop(c, w, h, { atom, zoom: 0.84 }, phase, true, daughter);
  const split = phase >= 0.48;
  const current = split ? daughter : atom;
  const symbol = current.id + (split && excitation ? '*' : '');
  label(symbol + '   ·   ' + current.z + ' p + ' + (current.a - current.z) + ' n', w / 2, 0.085 * h, mint);
  label(phase < 0.48 ? 'Half-life   ·   ' + atom.life : energies, w / 2, 0.92 * h, gold);
});

// NIST PSTAR ranges in liquid water at 1 g/cm³. The shared distance
// scale is quantitative. The normalized Bragg envelopes are illustrative.
export const protonRanges = [
  { mev: 100, cm: 7.718 },
  { mev: 150, cm: 15.77 },
];
const penetration = (t) => 1 - (1 - clamp(t / 0.86)) ** 1.4;

// One possible nonrelativistic event, H initially at rest. Choose a
// forward projectile and purely transverse H⁺ recoil. In units of mₑ
// and eV, the electron takes the projectile's lost forward momentum.
// The two products have opposite transverse momenta of equal magnitude.
function hydrogenImpact() {
  const mass = 1836.152673;
  const incoming = 50000;
  const loss = 25;
  const px = Math.sqrt(2 * mass * incoming) - Math.sqrt(2 * mass * (incoming - loss));
  const recoil = (loss - hydrogenEV - px ** 2 / 2) / (mass + 1);
  const py = Math.sqrt(2 * mass * recoil);
  return {
    incoming,
    loss,
    binding: hydrogenEV,
    electron: (px ** 2 + py ** 2) / 2,
    recoil,
    angle: Math.atan2(-py, px),
  };
}
export const impact = hydrogenImpact();
const collision = 0.46;
const stopping = diagram(({ c, w, h, s, size, label }, t, v) => {
  const x0 = w * 0.07,
    x = x0 + w * 0.86 * collision;
  if (v === 0) {
    const y = h * 0.515;
    const hit = t >= collision;
    const q = clamp((t - collision) / 0.46);
    const end = x0 + w * 0.86 * t;
    const target = y + 27 * s;
    const recoilY = target + 28 * s * q;
    const distance = 66 * s * q;
    const ey = y - 9 * s + distance * Math.sin(impact.angle),
      ex = x + distance * Math.cos(impact.angle);
    c.save();
    c.globalAlpha = clamp(1 - q * 4);
    atomCloud(c, x, target, 63 * s);
    c.restore();
    track(c, x0, y, end, y, coral, s);
    nucleus(c, end, y, 11 * s, 1, 1, 0);
    if (hit) {
      track(c, x, target, x, recoilY, mint, s);
      track(c, x, y - 9 * s, ex, ey, blue, s);
      glow(c, x, y, 36 * s * clamp(1 - q * 5), mint, 'b0');
    }
    nucleus(c, x, recoilY, 11 * s, 1, 1, 0);
    glow(c, ex, ey, 26 * s, blue);
    if (hit) {
      const length = Math.min(48 * s, 2 * distance + 18 * s);
      matterWave(c, ex, ey, impact.angle, length, particleColors.electron, q * tau * 3, length / (19 * s));
    } else bead(c, ex, ey, 7 * s, particleColors.electron, -1);
    packetLabel(
      c,
      w,
      w * 0.26,
      h * 0.1,
      [hit ? 'Proton loses ' + impact.loss + ' eV' : 'Proton  ' + impact.incoming / 1000 + ' keV'],
      coral,
      size,
      hit ? null : [end, y, 11 * s],
    );
    packetLabel(
      c,
      w,
      w * 0.76,
      h * 0.1,
      [
        hit
          ? say('Electron ', 'e⁻  ') + impact.electron.toFixed(1) + ' eV'
          : say('Bound electron', 'Bound e⁻'),
      ],
      blue,
      size,
      hit ? [ex, ey, 8 * s] : null,
    );
    label(
      hit ? 'Ionization ' + impact.binding.toFixed(1) + ' eV  ·  H⁺ recoils' : 'Hydrogen atom',
      w * 0.5,
      h * 0.9,
      mint,
    );
    return;
  }

  // The two energy settings share a depth axis. A proton slows and
  // leaves a denser trail near its endpoint. The envelope underneath
  // represents many protons, separate from the single animated track.
  const y = h * 0.36,
    base = h * 0.8;
  const { cm, mev } = protonRanges[v - 1];
  const pixelsPerCm = (0.86 * w) / 18;
  const length = cm * pixelsPerCm;
  const comparison = protonRanges[2 - v].cm * pixelsPerCm;
  const f = penetration(t);
  const end = x0 + f * length;
  const n = v === 1 ? 31 : 50;
  const water = c.createLinearGradient(0, 0.18 * h, 0, 0.535 * h);
  water.addColorStop(0, '#369ac83b');
  water.addColorStop(0.47, '#104d7877');
  water.addColorStop(1, '#0f294366');
  c.fillStyle = water;
  c.beginPath();
  c.roundRect(x0, h * 0.18, w * 0.86, h * 0.355, s * 8);
  c.fill();
  c.lineWidth = 1;
  c.strokeStyle = blue + '3a';
  c.stroke();
  for (const cm of [0, 5, 10, 15]) {
    const x = x0 + cm * pixelsPerCm;
    line(c, x, h * 0.18, x, base, blue + '26');
    line(c, x, base, x, base + s * 4, pearl);
    label(cm + '', x, 0.89 * h);
  }
  line(c, x0, y, 0.92 * w, y, blue + '45');
  track(c, x0, y, end, y, coral, s);
  for (let i = 1; i <= n; i++) {
    const u = 1 - (1 - i / n) ** 1.7;
    if (u > f) break;
    const a = x0 + u * length;
    const b = Math.min(a + 8 * s, a + (f - u) * w);
    const dy = (i % 2 ? 1 : -1) * (8 + 31 * Math.sin(i * 7) ** 2);
    const py = y + dy * s * clamp((f - u) * 15);
    line(c, a, y, b, py, blue + '9c', 1.2 * s);
    disk(c, b, py, 1.8 * s, blue);
    disk(c, a, y, 1.65 * s, '#fff');
  }
  glow(c, end, y, 24 * s, coral);
  bead(c, end, y, 7 * s, particleColors.proton, 1);
  label(mev + ' MeV   ·   Range ≈ ' + Number(cm.toPrecision(3)) + ' cm', w / 2, h * 0.095, coral);
  line(c, x0, base, w * 0.93, base, pearl + 'b0');
  arrow(c, w * 0.93, base, 0, 7 * s, pearl);
  const curveY = (u) => {
    const height =
      (0.24 + 0.18 * u ** 2 + 0.63 * Math.exp(-(((u - 0.974) / 0.042) ** 2))) *
      (1 - clamp((u - 0.985) / 0.055));
    return base - height * 0.19 * h;
  };
  for (const active of [false, true]) {
    c.beginPath();
    const span = active ? length : comparison;
    for (let i = 0; i <= 140; i++) {
      const u = (i * 1.06) / 140;
      c.lineTo(x0 + u * span, curveY(u));
    }
    c.strokeStyle = active ? mint : pearl + '92';
    c.setLineDash(active ? [] : [4 * s, 4 * s]);
    c.lineWidth = (active ? 2 : 1.4) * s;
    c.stroke();
    if (active) {
      c.lineTo(x0, base);
      c.fillStyle = mint + '24';
      c.fill();
    }
  }
  line(c, end, y + 8 * s, end, curveY(f), coral + 'aa', 1.5 * s);
  glow(c, end, curveY(f), 13 * s, coral);
  disk(c, end, curveY(f), 4 * s, coral);
  label('Relative dose', w * 0.227, h * 0.607, mint);
  label('cm', w * 0.935, h * 0.89);
});

const fragments = diagram(({ c, w, h, s, label }, t, v) => {
  if (v === 2) {
    label('Same speed in aluminum', w / 2, h * 0.09);
    const start = w * 0.315,
      end = start + 0.6 * w * t;
    // Relative density only. The display deliberately compresses the
    // large range of ionization densities into three visible tracks.
    for (const [name, row, count, z, a, color] of [
      ['p⁺   +e', 0.29, 9, 1, 1, coral],
      ['α   +2e', 0.55, 23, 2, 4, gold],
      ['Fe   +26e', 0.81, 90, 26, 56, iris],
    ]) {
      const y = h * row;
      label(name, w * 0.126, y, color);
      track(c, start, y, end, y, color, s);
      for (let i = 0; i < count * t; i++) {
        const px = start + w * 0.6 * (i / count);
        const py = y + (i % 2 ? -1 : 1) * (4 + Math.sin(i * 4.1) ** 2 * 16) * s;
        line(c, px, y, px + s * 6, py, blue + '70', s);
        disk(c, px + s * 6, py, s * 1.6, blue);
      }
      nucleus(c, end, y, s * (a === 1 ? 8 : a === 4 ? 13 : 18), z, a, t * 2);
    }
    return;
  }
  const x = w * 0.445,
    y = h / 2;
  const hit = v === 0,
    q = clamp((t - 0.42) / 0.58);
  const beamY = hit ? y : y - s * 42;
  const end = w * 0.09 + (x - w * 0.09) * clamp(t / 0.42) + (hit ? 0.245 : 0.445) * w * q;
  const alY = y + (hit ? 38 * s * q : 15 * s);
  const alX = x + (hit ? 18 * s * q : 0);
  // The two light products deflect to opposite sides. Give Mn-54 a
  // smaller sideways kick opposite the lighter Al-27 target's recoil.
  const fragmentY = hit ? y - (alY - y) / 2 : beamY;
  atomCloud(c, x, y, 78 * s);
  if (hit && q) track(c, x, y, alX, alY, blue, s * 0.7);
  nucleus(c, alX, alY, 19 * s, 13, 27, 0.2 * t);
  track(c, w * 0.09, beamY, hit ? Math.min(x, end) : end, beamY, iris, s);
  if (hit && q) track(c, x, y, end, fragmentY, iris, s);
  for (let i = 1; i < 31; i++) {
    const px = w * (0.09 + (i / 31) * 0.8);
    if (px > end) break;
    const start = hit && px > x ? y + ((px - x) / (end - x)) * (fragmentY - y) : beamY;
    const py = start + (i % 2 ? 1 : -1) * (4 + Math.sin(i * 15) ** 2 * 19) * s;
    line(c, px, start, px + s * 6, py, blue + '78', s);
    disk(c, px + s * 6, py, 1.6 * s, blue);
  }
  if (hit && q) {
    // One possible channel. Fe-56 → Mn-54 + p + n conserves charge
    // and nucleon count. The recoiling Al nucleus remains intact.
    const py = y - 0.25 * h * q,
      ny = y + 0.25 * h * q;
    glow(c, x, y, (12 + 69 * Math.exp(-q * 12)) * s, mint);
    track(c, x, y, end, py, coral, s * 0.6);
    bead(c, end, py, 6.5 * s, particleColors.proton, 1);
    c.setLineDash([4 * s, 5 * s]);
    line(c, x, y, end, ny, pearl + 'ce', 1.4 * s);
    c.setLineDash([]);
    bead(c, end, ny, 6.5 * s, particleColors.neutron);
    for (const [y2, target, color] of [
      [py, 0.25, coral],
      [ny, 0.75, ivory],
      [fragmentY, 0.5, mint],
    ]) {
      const rx = w * 0.89;
      const half = c.measureText('Neutron').width / 2;
      line(c, end + 8 * s, y2, rx - half - 4, target * h, color + '60');
    }
    label('Proton', w * 0.89, h * 0.25, coral);
    label('Neutron', w * 0.89, h * 0.75, ivory);
    label('Mn-54', w * 0.89, h * 0.5, mint);
  }
  const split = hit && q > 0;
  nucleus(c, end, fragmentY, 24 * s, split ? 25 : 26, split ? 54 : 56, t * 1.5);
  label(split ? '⁵⁶Fe + ²⁷Al → ⁵⁴Mn + p + n + ²⁷Al' : 'Iron-56', split ? w / 2 : w * 0.19, h * 0.11, iris);
  label(split ? 'Al-27 recoil' : 'Al-27', w * 0.39, h * 0.88, blue);
});

export const ions = [
  {
    id: 'protons',
    title: 'What is a proton?',
    short: 'Protons',
    body: 'A proton is the hydrogen-1 nucleus. Its charge is +e.',
    duration: 8600,
    detail:
      'Field arrows point outward. A +e probe starts at rest 100 picometers from each fixed light nucleus. Dots mark equal times. Double the separation and the force falls to one quarter. Force is in nanonewtons. Nuclei are enlarged.',
    refs: [
      ['DOE nuclei', 'https://www.energy.gov/science/doe-explainsnuclei'],
      [
        'OpenStax · Coulomb’s law',
        'https://openstax.org/books/university-physics-volume-2/pages/5-3-coulombs-law',
      ],
      ['EPA radiation basics', 'https://www.epa.gov/radiation/radiation-basics'],
      ['NIST iron isotopes', 'https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ele=Fe'],
      ['NASA heavy ions', 'https://osdr.nasa.gov/bio/repo/data/payloads/Heavy_Ion_HZE_Irradiation'],
    ],
    variants: ['Proton', 'Alpha', 'Iron-56'],
    reading(t, v) {
      if (v === 2) return 'Iron-56, 26 protons and 30 neutrons in groups of five.';
      const { distancePm, forceNn } = probeReading(v + 1, t);
      return Math.round(distancePm) + ' picometers, repulsive force ' + forceNn.toFixed(1) + ' nanonewtons';
    },
    caption: [
      'Repulsion weakens as the gap widens.',
      'Twice the charge doubles the initial force.',
      'Count 26 protons and 30 neutrons.',
    ],
    before: (t, v) =>
      t < 0.32 && (v === 2 ? 'How many nucleons make up iron-56?' : 'Watch the gold probe start from rest.'),
    draw: identity,
  },
  {
    id: 'beams',
    title: 'How to make a beam',
    short: 'Beams',
    body: 'Strip electrons, accelerate the ions, then steer them.',
    duration: 8500,
    detail:
      'Each ionization energy is a minimum. An electric field separates opposite charges. A proton gains 1 MeV across 1 MV. In a perpendicular magnetic field, force F bends its path without changing speed. Dots mark equal times.',
    refs: [
      [
        'OpenStax · Magnetic force and radius',
        'https://openstax.org/books/university-physics-volume-2/pages/11-3-motion-of-a-charged-particle-in-a-magnetic-field',
      ],
      ['CERN accelerators', 'https://home.cern/science/accelerators/how-accelerator-works'],
      hydrogen,
      ['NIST helium', 'https://physics.nist.gov/PhysRefData/Handbook/Tables/heliumtable1.htm'],
      ['Brookhaven ion beams', 'https://www.bnl.gov/nsrl/userguide/beam-ion-species-and-energies.php'],
    ],
    variants: ['Source', 'Accelerate', 'Steer'],
    reading(t, v) {
      if (!v)
        return [
          'Neutral hydrogen and helium',
          'Hydrogen loses an electron at 13.6 eV and helium at 24.6 eV.',
          'Removing the last electron from helium takes 54.4 eV. A proton and an alpha particle remain.',
        ][stripping(t).charge];
      if (v === 1) return 'Proton kinetic energy ' + beamReading(t).kinetic.toFixed(2) + ' MeV';
      return '1.25 MeV proton, bending radius ' + beamReading(1).radiusCm.toFixed(1) + ' centimeters';
    },
    caption: [
      'Hydrogen gives a proton, helium an alpha.',
      'The proton gains 1 MeV across 1 MV.',
      'A sideways force bends the path at constant speed.',
    ],
    before: (t, v) =>
      v
        ? t < 0.43 && 'Dots mark equal time steps.'
        : t < stripLast
          ? 'Compare the energy to free the first electron.'
          : t < 0.75 && 'Removing the last e⁻ from He⁺ takes 54.4 eV.',
    draw: accelerator,
  },
  {
    id: 'alpha-sources',
    title: 'Inside an alpha source',
    short: 'Alpha decay',
    body: 'Some heavy nuclei eject an alpha particle, a helium-4 nucleus.',
    duration: 14200,
    detail:
      'An alpha tunnels out. The daughter recoils with equal and opposite momentum. We show the strongest alpha line for each source. An asterisk marks excited neptunium-237, which still has 59.54 keV to release. Size and timing are illustrative.',
    refs: [
      ['IAEA sealed sources', 'https://www.iaea.org/sites/default/files/gc/gc56inf-3-att6_en.pdf'],
      ...decays.map(({ atom, source }) => ['DDEP · ' + atom.id + ' alpha lines', source]),
    ],
    variants: decays.map(({ atom }) => atom.id),
    caption: decays.map(
      ({ atom, daughter }) => atom.id + ' loses two protons and two neutrons → ' + daughter.id + '.',
    ),
    before: (t) =>
      t < 0.24
        ? 'Half-life describes many nuclei.'
        : t < 0.49
          ? 'The alpha tunnels through the energy barrier.'
          : t < 0.71 && 'Count two protons and two neutrons.',
    reading(t, v) {
      const { atom, daughter, label, excitation } = decays[v];
      if (t < 0.432) return atom.id + ', half-life ' + atom.life;
      return daughter.id + (excitation ? ' excited, ' : ', ') + label;
    },
    draw: decay,
  },
  {
    id: 'stopping',
    title: 'Where the energy goes',
    short: 'Stopping',
    body: 'Protons give up energy in many small collisions, most of it near the end.',
    duration: 9500,
    detail:
      'Here H⁺ takes about 0.003 eV of recoil energy. Its motion is enlarged. Stopping power measures energy lost per distance. In water the Bragg peak lies near the end of the range. Curves illustrate NIST PSTAR ranges. Dashes show the other beam.',
    refs: [
      hydrogen,
      ['NIST · Proton–electron mass ratio', 'https://physics.nist.gov/cuu/pdf/JPCRD2022CODATA.pdf#page=44'],
      ['UCL · NIST PSTAR water ranges', 'https://www.hep.ucl.ac.uk/pbt/wiki/Proton_ranges'],
      ['Brookhaven Bragg curves', 'https://www.bnl.gov/nsrl/userguide/bragg-curves-and-peaks.php'],
      ['NIST stopping powers', 'https://physics.nist.gov/PhysRefData/Star/Text/intro.html'],
    ],
    variants: ['One atom', '100 MeV', '150 MeV'],
    caption: [
      'H⁺ gains only ≈0.003 eV. Recoil is enlarged.',
      'The Bragg peak lies near the end of the range.',
      'More starting energy moves the peak deeper.',
    ],
    before: (t, v) =>
      v
        ? t < 0.51 && 'Follow the proton through liquid water.'
        : t < collision && 'Ionizing hydrogen takes at least 13.6 eV.',
    reading(t, v) {
      if (!v)
        return t < collision
          ? 'A 50 keV proton approaches hydrogen.'
          : 'The proton loses 25 eV. Ionization costs 13.6 eV. The electron takes about 11.4 eV and the ion recoils.';
      const { mev, cm } = protonRanges[v - 1];
      return mev + ' MeV proton, depth ' + (cm * penetration(t)).toFixed(2) + ' centimeters in water.';
    },
    draw: stopping,
  },
  {
    id: 'fragments',
    title: 'When nuclei collide',
    short: 'Fragments',
    body: 'Ionization removes electrons. Fragmentation changes nuclei.',
    duration: 9200,
    detail:
      'At the same high speed in aluminum, alphas ionize more densely than protons. Bare iron nuclei leave even denser tracks. In one possible collision, iron-56 loses one proton and one neutron, leaving manganese-54. Angles and track densities are illustrative.',
    refs: [
      ['Brookhaven fragmentation', 'https://www.bnl.gov/nsrl/userguide/beam-fragmentation.php'],
      ['Brookhaven measurements', 'https://www.bnl.gov/nsrl/docs/pdf/Fragmentation_Physics.pdf'],
      [
        'Particle Data Group stopping power',
        'https://pdg.lbl.gov/2025/reviews/rpp2025-rev-passage-particles-matter.pdf',
      ],
    ],
    variants: ['Breakup', 'Pass', 'Compare'],
    caption: [
      'Iron loses one proton and one neutron.',
      'Iron ionizes aluminum and stays intact.',
      'Higher charge makes a denser track here.',
    ],
    before: (t, v) => v !== 2 && t <= 0.42 && 'Will the iron nucleus stay intact?',
    reading(t, v) {
      if (v === 2)
        return 'Proton, alpha and iron-56 tracks at the same speed, in order of increasing charge.';
      if (t <= 0.42) return 'Iron-56 approaches aluminum-27.';
      return v === 0
        ? 'Manganese-54, proton, neutron and recoiling aluminum-27.'
        : 'The iron-56 nucleus remains intact.';
    },
    draw: fragments,
  },
];
