// The Hall and the lab share species colors. Bound nucleons use the clay
// finish from Barns & Neutrons. Color and glyph size are visual conventions.
import { getParticle } from './catalog.js';

const tau = 2 * Math.PI;
const clamp = (n) => Math.max(0, Math.min(1, n));
export const particleColors = Object.freeze({
  proton: getParticle('proton').color,
  neutron: getParticle('neutron').color,
  boundProton: '#9e433b',
  boundNeutron: '#ddceb0',
  electron: getParticle('beta_minus').color,
  positron: getParticle('beta_plus').color,
  gamma: getParticle('gamma').color,
  neutrino: getParticle('neutrino').color,
  alpha: getParticle('alpha').color,
});

export function glow(c, x, y, r, tone, opacity = '50') {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, tone + opacity);
  g.addColorStop(1, tone + '00');
  c.fillStyle = g;
  c.fillRect(x - r, y - r, 2 * r, 2 * r);
}

// Shade an orthographic sphere once per material and level of detail. Keep
// the key and rim in screen space while a user turns the cluster. A broad
// key, fine grain and weak reflection distinguish clay from free particles.
const surfaces = new Map();
function surface(tone, n) {
  const key = tone + n;
  if (surfaces.has(key)) return surfaces.get(key);
  const clay = tone === particleColors.boundProton || tone === particleColors.boundNeutron;
  const rgb = parseInt(tone.slice(1), 16);
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = n;
  const ctx = canvas.getContext('2d');
  const image = ctx.createImageData(n, n);
  const px = image.data;
  for (let i = 0; i < n * n; i++) {
    const x = (2 * ((i % n) + 0.5)) / n - 1,
      y = 1 - (2 * (Math.floor(i / n) + 0.5)) / n,
      z2 = 1 - x * x - y * y;
    if (z2 <= 0) continue;
    const z = Math.sqrt(z2);
    const keyLight = clamp(0.54 * z + 0.66 * y - 0.52 * x);
    const fill = clamp(0.52 + 0.48 * y - 0.22 * x);
    const diffuse = 0.26 + 0.74 * keyLight + 0.24 * fill;
    const rim = clamp(0.78 * x - 0.62 * y) * Math.exp(-52 * (z - 0.28) ** 2);
    const reflection = clamp(0.873 * z + 0.38 * y - 0.305 * x);
    const shine = clay ? 27 * reflection ** 15 : 43 * reflection ** 18 + 102 * reflection ** 94;
    const grain = clay ? ((Math.imul(i ^ (i >>> 5), 0x9e3779b1) >>> 24) / 255 - 0.5) * 11 : 0;
    const edge = 49 * (1 - z) ** 3 + grain;
    px[4 * i] = (rgb >> 16) * diffuse + shine + edge + 34 * rim;
    px[4 * i + 1] = ((rgb >> 8) & 255) * diffuse + shine + edge + 70 * rim + 3;
    px[4 * i + 2] = (rgb & 255) * diffuse + shine + edge + 104 * rim + 13 * (1 - keyLight);
    px[4 * i + 3] = 255 * clamp((n * z2) / 4);
  }
  ctx.putImageData(image, 0, 0);
  surfaces.set(key, canvas);
  return canvas;
}

export function bead(c, x, y, r, tone, charge = 0) {
  if (r <= 0) return;
  if (r > 6) glow(c, x + r * 0.11, y + r * 0.19, r * 1.32, '#030918', 'd0');
  c.drawImage(surface(tone, r > 42 ? 384 : 96), x - r, y - r, r * 2, r * 2);
  if (!charge || r < 5) return;
  const plus = charge > 0;
  const dark = tone === particleColors.boundProton || tone === particleColors.proton;
  const d = 0.35 * r;
  c.save();
  c.beginPath();
  c.moveTo(x - d, y);
  c.lineTo(x + d, y);
  if (plus) {
    c.moveTo(x, y - d);
    c.lineTo(x, y + d);
  }
  c.lineCap = 'round';
  if (r > 11) {
    c.lineWidth = 0.18 * r;
    c.strokeStyle = dark ? '#38162266' : '#ffffff59';
    c.stroke();
  }
  c.lineWidth = Math.max(1.5, 0.125 * r);
  c.strokeStyle = dark ? '#fff4db' : '#07172e';
  c.stroke();
  c.restore();
}

const orders = new Map();
function order(a) {
  if (!orders.has(a)) {
    const indices = Array.from({ length: a }, (_, i) => i);
    // Mix the constituents without putting the same charge along every
    // spiral of the spherical layout. Scrubbing never reshuffles them.
    indices.sort((i, j) => Math.sin(i * 136.3) - Math.sin(j * 136.3));
    orders.set(a, indices);
  }
  return orders.get(a);
}

// Use a shallow tilt for helium so all four constituents stay visible.
// Larger nuclei rotate as a depth-sorted cluster of A spheres, Z marked +.
export function nucleus(c, x, y, radius, z, a, angle, spread = 0) {
  glow(
    c,
    x,
    y,
    1.6 * radius,
    a === 4 ? particleColors.alpha : a > 4 ? '#b297ff' : particleColors.proton,
    '48',
  );
  if (a === 1) return bead(c, x, y, radius, z ? particleColors.proton : particleColors.neutron, z);
  const r = radius * (a === 4 ? 0.5 : 1.07 / Math.cbrt(a));
  const points = [];
  for (let i = 0; i < a; i++) {
    const latitude = a === 4 ? 0 : (2 * i + 1) / a - 1;
    const phi = a === 4 ? (i * tau) / 4 + 0.485 + 0.18 * Math.sin(angle) : i * 2.39996 + angle;
    const ring = Math.sqrt(1 - latitude ** 2);
    const side = ring * Math.cos(phi);
    const up = a === 4 ? Math.sin(phi) : latitude;
    const depth = a === 4 ? 0.25 * (1 - (i % 2)) : ring * Math.sin(phi);
    const proton = a === 4 ? i % 2 === 0 : order(a)[i] < z;
    points.push({ side, up, depth, proton, index: i });
  }
  for (const p of points.sort((u, v) => u.depth - v.depth)) {
    let px = x + (radius - r) * p.side;
    let py = y + (radius - r) * p.up;
    // Unpack iron into two countable arrays. Preserve the identity of
    // every constituent through the change from nucleus to diagram.
    if (spread) {
      const i = order(a)[p.index] - (p.proton ? 0 : z);
      const step = radius * 0.337;
      const column = (i % 5) + (p.proton ? -5.25 : 1.25);
      const row = Math.floor(i / 5) - 2.5;
      px += (x + column * step - px) * spread;
      py += (y + row * step - py) * spread;
    }
    const size = r * (1 - 0.46 * spread);
    bead(c, px, py, size, p.proton ? particleColors.boundProton : particleColors.boundNeutron, +p.proton);
    if (p.depth < 0 && spread < 1) {
      c.beginPath();
      c.arc(px, py, size, 0, tau);
      c.fillStyle = 'rgba(7,19,36,' + -p.depth * 0.42 * (1 - spread) + ')';
      c.fill();
    }
  }
}

// The grain around a shell represents diffuse density. It does not count electrons.
const cloud = Array.from({ length: 900 }, (_, i) => {
  const a = i * 2.39996323,
    r = Math.sqrt((i + 0.5) / 900);
  return [Math.cos(a) * r, Math.sin(a) * r, 0.5 + 0.5 * Math.cos(47 * a)];
});
export function silicon(c, x, y, len, phase, photo) {
  c.save();
  const size = len * 0.78;
  glow(c, x, y, 1.45 * size, '#548fff', '50');
  const radii = [0.335, 0.52, 0.745];
  for (const [i, radius] of radii.entries()) {
    const r = len * radius;
    const halo = c.createRadialGradient(x, y, r * 0.75, x, y, r * 1.08);
    halo.addColorStop(0, '#457dff00');
    halo.addColorStop(0.75, '#68c9ff1f');
    halo.addColorStop(1, '#6fafff00');
    c.beginPath();
    c.arc(x, y, r * 1.08, 0, tau);
    c.fillStyle = halo;
    c.fill();
    c.beginPath();
    c.arc(x, y, r, 0, tau);
    c.strokeStyle = '#a7ccff50';
    c.lineWidth = 1;
    c.stroke();
    const count = [2, 8, 4][i];
    for (let j = 0; j < count; j++) {
      if (photo && i === 0 && j === 0) continue;
      const a = (tau * j) / count - Math.PI / 2 + i * 0.47;
      const X = x + Math.cos(a) * r,
        Y = y + Math.sin(a) * r;
      glow(c, X, Y, Math.max(8, len * 0.088), '#71baff', 'b0');
      bead(c, X, Y, Math.max(2, len * 0.017), particleColors.electron, -1);
    }
  }
  for (const [a, b, k] of cloud) {
    c.fillStyle = 'rgba(141,199,252,' + (0.08 + 0.19 * k) + ')';
    c.fillRect(x + a * size, y + b * size, 0.65 + k * size * 0.006, 0.65 + k * size * 0.006);
  }
  // Si-28. Rotate the drawing without implying a nuclear spin rate.
  nucleus(c, x, y, len * 0.198, 14, 28, phase * 0.34);
  c.restore();
}

// In the Hall's PhotonRay a traveling transverse field narrows to a point.
// MatterWave adds a stationary, pulsing probability core at the center of
// the moving packet. Only the phase travels along the ribbon. The center of
// the particle stays on the trajectory supplied by the experiment.
function ribbon(c, length, color, cycles, phase, matter) {
  const samples = Math.ceil(Math.max(24 * cycles, length * 0.42));
  const amplitude = length * (matter ? 0.082 : 0.073);
  const stroke = Math.max(1.35, Math.min(length * 0.026, (length / cycles) * 0.095));
  const tip = Math.min(length * 0.08, 4 * stroke);
  const ramp = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x));
  const light = c.createLinearGradient(0, 0, length, 0);
  light.addColorStop(0, color + '00');
  light.addColorStop(0.2, color + 'a6');
  light.addColorStop(matter ? 0.5 : 0.8, color);
  light.addColorStop(1, color + (matter ? 'c0' : 'ff'));
  c.lineCap = c.lineJoin = 'round';
  c.beginPath();
  for (let i = 0; i <= samples; i++) {
    const f = (i / samples) * (1 - (0.6 * tip) / length);
    const tips = ramp(f * 6) * ramp((1 - f - (0.6 * tip) / length) * 6);
    const envelope = matter ? 0.18 + 0.82 * ramp(Math.abs(f - 0.5) * 5) : 1;
    c.lineTo(f * length, amplitude * tips * envelope * Math.sin(f * tau * cycles - phase));
  }
  c.strokeStyle = light;
  const opacity = c.globalAlpha;
  // A tight, bright filament falls off to a diffuse outer ribbon.
  for (let layer = 9; layer >= 0; layer--) {
    c.globalAlpha = opacity * (layer ? 0.48 * Math.exp(-0.45 * layer) : 1);
    c.lineWidth = (1 + 0.48 * layer + 0.04 * layer ** 2) * stroke;
    c.stroke();
  }
  // A highlight moves with the phase, without moving the packet center.
  const crest = (((phase / tau) % 1) + 1) % 1;
  const shimmer = c.createLinearGradient((crest - 0.18) * length, 0, (crest + 0.18) * length, 0);
  shimmer.addColorStop(0, '#ffffff00');
  shimmer.addColorStop(0.5, '#ffffffbc');
  shimmer.addColorStop(1, '#ffffff00');
  c.strokeStyle = shimmer;
  c.globalAlpha = opacity * Math.sin(Math.PI * crest);
  c.lineWidth = stroke * 0.65;
  c.stroke();
  c.globalAlpha = opacity;
  c.fillStyle = color;
  c.beginPath();
  c.moveTo(length, 0);
  c.lineTo(length - tip, -tip * 0.48);
  c.lineTo(length - tip * 0.72, 0);
  c.lineTo(length - tip, tip * 0.48);
  c.fill();
}

// A photon's anchor is the leading tip. Phase and angle are in radians.
export function photonPacket(c, x, y, angle, length, color = particleColors.gamma, cycles = 4, phase = 0) {
  if (length < 1) return;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.translate(-length, 0);
  ribbon(c, length, color, cycles, phase, false);
  glow(c, length, 0, length * 0.115, color, '9a');
  c.restore();
}

// A matter packet is centered on the tracked position. Its extent and
// crest spacing can be chosen independently. Neither models a track width.
export function matterWave(c, x, y, angle, length, color = particleColors.electron, phase = 0, cycles = 2.5) {
  if (length < 1) return;
  const ghost = color === particleColors.neutrino;
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  if (ghost) c.globalAlpha *= 0.64;
  c.translate(-length / 2, 0);
  ribbon(c, length, color, cycles, phase, true);
  c.translate(length / 2, 0);
  const radius = length * (ghost ? 0.079 : 0.144) * (1 + 0.08 * Math.sin(phase));
  const core = c.createRadialGradient(0, 0, 0, 0, 0, radius);
  core.addColorStop(0, '#ffffff');
  core.addColorStop(0.15, color);
  core.addColorStop(0.35, color + 'bb');
  core.addColorStop(0.65, color + '37');
  core.addColorStop(1, color + '00');
  c.globalCompositeOperation = 'lighter';
  c.fillStyle = core;
  c.fillRect(-radius, -radius, 2 * radius, 2 * radius);
  glow(c, 0, 0, radius * 2.3, color, '50');
  c.restore();
}
