import { lightProperties, hcEVnm } from './photon-field.js';
import { electronWavelengthNm } from './energy.js';
import { packetLabel, say } from './readout.js';
import { matterWave, photonPacket, particleColors, bead } from '../material.js';

// Orthographic view of an ideal, unreconstructed Na (001) face with the
// outward normal along +y in this scene (cubic axes interchangeable).
// Source for the 300 K spacing in the lesson's references.
export const cellPm = 428.8;
export const workEV = 2.46;
export function sodiumSites(nx, ny, nz) {
  const sites = [];
  // Half-cell coordinates. All three indices have the same parity.
  for (let i = 0; i <= 2 * nx; i++)
    for (let j = i % 2; j <= 2 * ny; j += 2)
      for (let k = i % 2; k <= 2 * nz; k += 2)
        sites.push({ x: (i - nx) / 2, y: (j - ny) / 2, z: (k - nz) / 2 });
  return sites;
}
// Wavelength is the slider only in the tuning activity. The two fixed
// comparisons run in slow motion to isolate brightness from photon energy.
export const tunePosition = 0.133;
export function photoemission(v, t = tunePosition) {
  if (v < 0 || v > 2) return null;
  const nm = v === 0 ? Math.round(700 - 300 * t) : v === 2 ? 440 : 660;
  const { energyEV, hz } = lightProperties(nm);
  const maximumKineticEV = energyEV > workEV ? energyEV - workEV : null;
  return {
    nm,
    photons: v === 1 ? 3 : 1,
    energyEV,
    frequencyHz: hz,
    workEV,
    maximumKineticEV,
    minimumWavelengthNm: maximumKineticEV === null ? null : electronWavelengthNm(maximumKineticEV),
  };
}

export function emissionReading(t, v) {
  const p = photoemission(v, t);
  return [
    p.nm + ' nm',
    (p.frequencyHz / 1e12).toFixed(1) + ' THz',
    p.energyEV.toFixed(3) + ' eV per photon',
    p.maximumKineticEV === null
      ? 'No emission'
      : 'Maximum electron kinetic energy ' +
        (p.maximumKineticEV < 0.001 ? 'below 0.001' : p.maximumKineticEV.toFixed(3)) +
        ' eV, minimum electron wavelength ' +
        Number(p.minimumWavelengthNm.toPrecision(3)) +
        ' nm',
  ].join(', ');
}
const slab = sodiumSites(8, 2, 4);
const clamp = (x) => Math.max(0, Math.min(x, 1)),
  tau = Math.PI * 2;
const mint = '#81ffdb',
  white = '#eaf6ff',
  gold = '#ffd289';

// Render a reusable orthographic sphere impostor. Normals, key, rim,
// softbox reflections and grazing response are all in view coordinates.
// Equal-radius, nonintersecting spheres permit exact center-depth sorting.
let sprite;
function silver() {
  if (sprite) return sprite;
  const n = 192;
  sprite = document.createElement('canvas');
  sprite.width = sprite.height = n;
  const ctx = sprite.getContext('2d'),
    pixels = ctx.createImageData(n, n);
  for (let i = 0; i < n * n; i++) {
    const x = (2 * ((i % n) + 0.5)) / n - 1,
      y = 1 - (2 * (Math.floor(i / n) + 0.5)) / n;
    const r = Math.hypot(x, y);
    if (r > 1) continue;
    const z = Math.sqrt(1 - r * r);
    const sky = clamp(0.44 + 0.54 * y - 0.22 * x);
    const edge = (1 - z) ** 2;
    const key = Math.max(0, -0.38 * x + 0.52 * y + 0.765 * z);
    const strip = Math.exp(-((x + 0.39) ** 2 / 0.01 + (y - 0.44) ** 2 / 0.055));
    const rim = Math.exp(-((z - 0.32) ** 2 / 0.02)) * clamp(0.4 + x * 0.75 + y * 0.25);
    const v = 12 + 89 * sky ** 2 + 30 * key ** 2 + 82 * key ** 19 + 105 * strip + 53 * edge;
    pixels.data.set(
      [v + 30 * rim, v * 1.06 + 10 + 68 * rim, v * 1.1 + 26 + 105 * rim, 255 * clamp((n * (1 - r)) / 2)],
      i * 4,
    );
  }
  ctx.putImageData(pixels, 0, 0);
  return sprite;
}
export function sodium(c, w, h, t, v, view = {}) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0 } = view;
  const model = photoemission(v, t);
  const emits = model.maximumKineticEV !== null;
  const progress = v === 0 ? 1 : t;
  const a = 0.255 + yaw,
    b = 0.445 + pitch;
  const ca = Math.cos(a),
    sa = Math.sin(a),
    cb = Math.cos(b),
    sb = Math.sin(b);
  const fs = Math.max(16, Math.min(w / 26, h / 15, 28)),
    pad = fs * 0.9;
  const available = Math.max(1, h - fs * 5.7);
  // Keep the front corner clear of the energy scale, even at high pitch.
  const span = 4 * Math.abs(sa) + 2 * Math.abs(ca);
  const height = 2 * (0.98 + span * sb + cb + 0.35);

  const unit = zoom * Math.min(w / 10.3, available / Math.max(7.2, height));
  const cx = w / 2 + panX,
    cy = h / 2 + panY + 0.98 * unit + 0.15 * fs;
  function project({ x, y, z }) {
    const front = z * ca - x * sa;
    return {
      x: cx + unit * (x * ca + z * sa),
      y: cy + unit * (front * sb - y * cb),
      depth: y * sb + front * cb,
    };
  }
  function line(points, color, width, opacity = 1) {
    c.globalAlpha = clamp(opacity);
    c.strokeStyle = color;
    c.lineWidth = width;
    c.beginPath();
    c.moveTo(points[0].x, points[0].y);
    for (const p of points.slice(1)) c.lineTo(p.x, p.y);
    c.stroke();
    c.globalAlpha = 1;
  }
  function glow({ x, y }, r, color, opacity) {
    c.globalAlpha = clamp(opacity);
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, color);
    g.addColorStop(0.24, color + '88');
    g.addColorStop(1, color + '00');
    c.fillStyle = g;
    c.fillRect(x - r, y - r, 2 * r, 2 * r);
    c.globalAlpha = 1;
  }
  function label(text, x, y, color, align = 'left', size = fs) {
    c.font = '600 ' + size + 'px system-ui';
    c.textBaseline = 'middle';
    c.textAlign = align;
    c.lineWidth = 4;
    c.strokeStyle = '#08121dee';
    c.strokeText(text, x, y);
    c.fillStyle = color;
    c.fillText(text, x, y);
  }
  c.save();
  c.lineCap = 'round';
  c.imageSmoothingQuality = 'high';
  const light = lightProperties(model.nm).color;
  const r = unit * 0.323;
  const center = project({ x: 0, y: 0, z: 0 });
  glow(center, unit * 5, '#286c94', 0.43);
  const geom = slab.map((p) => ({ ...project(p), site: p })).sort((p, q) => p.depth - q.depth);
  for (const p of geom) {
    c.drawImage(silver(), p.x - r, p.y - r, 2 * r, 2 * r);
    // Attenuate buried sites without showing rear atoms through a nearer sphere.
    const intensity = 0.65 + 0.041 * p.depth + 0.18 * p.site.y;
    c.fillStyle = '#041428';
    c.globalAlpha = clamp(1 - intensity);
    c.beginPath();
    c.arc(p.x, p.y, r, 0, tau);
    c.fill();
    c.globalAlpha = 1;
  }
  // The optical directions stay in the plane facing the viewer. Rotating the
  // specimen under this plane changes its azimuth. The wave and travel times
  // illustrate a single-photon process, with no implied scale or quantum yield.
  const impact = 0.45;
  const count = model.photons;
  let incident, emitted;
  for (let i = 0; i < count; i++) {
    const offset = i - (count - 1) / 2;
    const target = project({ x: offset * ca, y: 1.36, z: offset * sa });
    const delay = i * 0.072;
    if (progress < delay) continue;
    const arrival = impact + delay;
    const f = clamp((progress - delay) / impact);
    const start = { x: target.x - 2.7 * unit, y: cy - 4.24 * unit };
    const dx = target.x - start.x,
      dy = target.y - start.y,
      len = Math.hypot(dx, dy);
    const at = (u) => ({ x: start.x + u * dx, y: start.y + u * dy });
    const d = Math.max(0, progress - arrival);
    const flash = progress >= arrival ? Math.exp(-d * 11) : 0;
    const head = at(f);
    line([start, head], light, fs * 0.5, 0.08);
    line([start, head], light, fs * 0.085, 0.6);
    // Tune color is a static comparison. In slow motion, absorption ends
    // the incident packet, leaving only its track and a fading surface glow.
    if (!v || progress < arrival) {
      photonPacket(c, head.x, head.y, Math.atan2(dy, dx), len * f, light, (2640 / model.nm) * f, f * tau * 2);
      glow(head, unit * 0.8, light, 0.65);
      glow(head, unit * 0.22, white, 0.94);
      incident = [head.x - dx * f * 0.45, head.y - dy * f * 0.45, len * f * 0.08];
    }
    if (progress >= arrival) {
      glow(target, unit * 2, light, flash * 0.85);
      if (emits) {
        // At a fixed observation time the maximum speed varies as √K.
        const k = (d / (1 - arrival)) * Math.sqrt(model.maximumKineticEV / 0.64);
        const electron = { x: target.x + unit * 3.07 * k, y: target.y - unit * 2.87 * k };
        line([target, electron], mint, fs * 0.61, 0.12);
        line([target, electron], mint, fs * 0.098, 0.97);
        const span = Math.min(1.8, 8 * k);
        matterWave(
          c,
          electron.x,
          electron.y,
          Math.atan2(-2.87, 3.07),
          unit * span,
          particleColors.electron,
          k * tau * 3,
          span / (0.22 * model.minimumWavelengthNm),
        );
        const radius = Math.min(0.3 * unit, fs * 0.65);
        bead(c, electron.x, electron.y, radius, particleColors.electron, -1);
        emitted = [electron.x, electron.y, radius];
      }
    }
  }
  const near = Math.abs(model.energyEV - workEV) < 0.015;
  const amount = (energy) => energy.toFixed(near ? 3 : 2) + ' eV';
  const type = Math.min(fs, Math.max(14, w / 23));
  const row = type * 1.55;
  const inView = (p) =>
    p && p[0] > 0 && p[0] < w && p[1] > row + 1.5 * type && p[1] < h - pad - 1.5 * fs ? p : null;
  packetLabel(
    c,
    w,
    w * 0.247,
    row,
    [
      model.nm + ' nm · ' + Math.round(model.frequencyHz / 1e12) + ' THz',
      amount(model.energyEV) + (v === 1 ? ' each' : ' per photon'),
    ],
    light,
    type,
    inView(incident),
  );
  packetLabel(
    c,
    w,
    w * 0.753,
    row,
    [
      emits
        ? say('Wave ≥ ', 'e⁻ λ ≥ ') + Number(model.minimumWavelengthNm.toPrecision(3)) + ' nm'
        : 'No emission',
      emits
        ? say('Electron ', 'KE ') +
          (model.maximumKineticEV < 0.001 ? '< 0.001 eV' : '≤ ' + amount(model.maximumKineticEV))
        : amount(model.workEV - model.energyEV) + ' short',
    ],
    emits ? mint : gold,
    type,
    inView(emitted),
  );
  // Use the very same scale as the wavelength slider. The work function
  // fixes λ₀=hc/φ, independently of the incoming photon flux.
  const width = Math.min(w - 2 * pad, fs * 26);
  const left = (w - width) / 2,
    y = h - pad - 1.43 * fs;
  const mark = (nm) => left + (width * (700 - nm)) / 300;
  const threshold = mark(hcEVnm / workEV);
  const gradient = c.createLinearGradient(left, 0, left + width, 0);
  for (let i = 0; i <= 60; i++) gradient.addColorStop(i / 60, lightProperties(700 - i * 5).color);
  c.fillStyle = gradient;
  c.beginPath();
  c.roundRect(left, y, width, fs * 0.29, fs * 0.15);
  c.fill();
  line(
    [
      { x: threshold, y: y - fs * 0.35 },
      { x: threshold, y: y + fs * 0.6 },
    ],
    white,
    fs * 0.085,
  );
  const marker = mark(model.nm);
  glow({ x: marker, y: y + fs * 0.14 }, fs, light, 0.6);
  c.beginPath();
  c.arc(marker, y + fs * 0.14, fs * 0.34, 0, tau);
  c.fillStyle = light;
  c.fill();
  c.strokeStyle = white;
  c.lineWidth = 2;
  c.stroke();
  label(
    'Na  ·  ' + workEV + ' eV  ·  ' + Math.round(hcEVnm / workEV) + ' nm',
    w / 2,
    h - pad,
    gold,
    'center',
  );
  c.restore();
}
