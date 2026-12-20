import { glow, bead, particleColors, photonPacket } from '../material.js';
const mint = '#88f7d5',
  amber = '#ffd283',
  red = '#ff9886',
  white = '#eaf5ff',
  tau = Math.PI * 2;
const epa = ['EPA · Radiation basics', 'https://www.epa.gov/radiation/radiation-basics'];
const nasa = ['NASA · Electromagnetic waves', 'https://science.nasa.gov/ems/02_anatomy/'];
const constants = [
  'NIST · Fundamental constants',
  'https://physics.nist.gov/cuu/Constants/Table/allascii.txt',
];
const lerp = (a, b, u) => a + (b - a) * u;
function hash(x, y) {
  let a = Math.imul(x, 23209) + Math.imul(y, 57383);
  a = Math.imul(a ^ (a >>> 16), 0x45d9f3b);
  return ((a ^ (a >>> 16)) >>> 0) / 4294967296;
}
function noise(x, y) {
  const i = Math.floor(x),
    j = Math.floor(y),
    u = x - i,
    v = y - j;
  return lerp(
    lerp(hash(i, j), hash(i + 1, j), u * u * (3 - 2 * u)),
    lerp(hash(i, j + 1), hash(i + 1, j + 1), u * u * (3 - 2 * u)),
    v * v * (3 - 2 * v),
  );
}
// A stylized cross-section of the solar limb. Cache only the still surface.
let texture;
export function solarSurface() {
  if (texture) return texture;
  const N = 760;
  texture = document.createElement('canvas');
  texture.width = texture.height = N;
  const ctx = texture.getContext('2d'),
    image = ctx.createImageData(N, N);
  for (let y = 0; y < N; y++)
    for (let x = 0; x < N; x++) {
      const X = (x / (N - 1)) * 2 - 1,
        Y = (y / (N - 1)) * 2 - 1,
        r = X * X + Y * Y;
      if (r > 1) continue;
      const z = Math.sqrt(1 - r),
        a = 58 * X + 6 * noise(X * 9, Y * 9),
        b = 58 * Y + 4 * noise(X * 14, Y * 14);
      const F = noise(a, b) * 0.48 + noise(a * 2.81, b * 2.81) * 0.29 + noise(a * 0.24, b * 0.24) * 0.23;
      const hot = Math.pow(F, 1.9) * 1.9 + 0.28 * z,
        edge = Math.exp(-68 * z * z);
      const i = 4 * (y * N + x);
      image.data[i] = 161 + hot * 171 + edge * 134;
      image.data[i + 1] = 31 + hot * 147 + edge * 129;
      image.data[i + 2] = 5 + hot * hot * 33 + edge * 89;
      image.data[i + 3] = 255;
    }
  ctx.putImageData(image, 0, 0);
  return texture;
}
function label(c, text, x, y, size, color = white, align = 'left') {
  c.font = '600 ' + size + 'px "IBM Plex Sans", sans-serif';
  c.textAlign = align;
  c.textBaseline = 'middle';
  c.strokeStyle = '#040a12';
  c.lineWidth = 4;
  c.lineJoin = 'round';
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
}
export const radiation = {
  id: 'radiation',
  title: 'Radiation',
  short: 'Radiation',
  body: 'Radiation carries energy away from a source as light or particles.',
  detail:
    'Light includes visible sunlight and invisible X-rays. It carries energy in packets called photons. The Sun can also accelerate protons, which have mass and positive charge. The colors and paths here are illustrative. We slow the motion by different amounts.',
  refs: [epa, nasa, ['NASA · Solar storms', 'https://science.nasa.gov/sun/solar-storms-and-flares/']],
  variants: ['Sunlight', 'X-rays', 'Protons'],
  caption: [
    'Sunlight travels in straight lines through space.',
    'X-rays travel just as fast as visible light.',
    'Magnetic fields bend the paths of charged protons.',
  ],
  before: (t, v) =>
    t < 0.34 && (v === 2 ? 'Follow the curved proton tracks.' : 'Follow a photon away from the Sun.'),
  draw(c, w, h, t, v) {
    const size = Math.min(w, h * 1.4),
      r = size * 0.46,
      x = w * 0.28 - r,
      y = h * 0.5;
    const color = [amber, mint, red][v],
      fs = Math.max(14, Math.min(26, size * 0.033));
    for (let i = 0; i < 200; i++) {
      c.fillStyle = 'rgba(180,215,255,' + (0.1 + 0.36 * hash(i, 1)) + ')';
      c.fillRect(hash(i, 2) * w, hash(i, 3) * h, 1 + hash(i, 4), 1 + hash(i, 4));
    }
    glow(c, x, y, r * 1.75, '#ff7834', 'bd');
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 1150; i++) {
      const a = (hash(i, 3) - 0.5) * Math.PI,
        q = r * (1.02 + hash(i, 5) ** 4 * 0.19);
      c.strokeStyle = '#ff832319';
      c.lineWidth = 0.45 + hash(i, 14);
      c.beginPath();
      c.moveTo(x + r * 0.99 * Math.cos(a), y + r * 0.99 * Math.sin(a));
      c.quadraticCurveTo(
        x + q * Math.cos(a),
        y + q * Math.sin(a),
        x + q * Math.cos(a + 0.035),
        y + q * Math.sin(a + 0.035),
      );
      c.stroke();
    }
    for (let i = 0; i < 58; i++) {
      const k = hash(i, 3),
        height = r * (0.08 + 0.18 * k);
      c.lineWidth = 0.4 + hash(i, 4) * 2;
      c.strokeStyle = i % 4 ? '#fc652833' : '#ffcd6e88';
      c.beginPath();
      c.moveTo(x + r * 0.87, y - r * 0.45);
      c.bezierCurveTo(
        x + r + height,
        y - r * 0.85,
        x + r + height * 1.6,
        y - r * 0.15,
        x + r * 0.94,
        y - r * 0.22,
      );
      c.stroke();
    }
    c.restore();
    c.drawImage(solarSurface(), x - r, y - r, r * 2, r * 2);
    const start = w * 0.276,
      end = w * 0.933,
      base = y - (v ? r * 0.28 : 0);
    glow(c, start, base, r * (v ? 0.26 : 0.18), '#ffe79d', 'f3');
    for (let i = 0; i < 7; i++) {
      const offset = (i - 3) / 3;
      const point = (u) => [
        lerp(start, end, u),
        base +
          offset * (r * 0.05 + u * h * 0.18) +
          (v === 2 ? Math.sin(4.3 * u) * -0.12 * h + u * h * 0.13 : 0),
      ];
      // A common wavefront for both colors in vacuum. Only massive
      // particles have an illustrative spread of speeds.
      const dx = end - start,
        dy = offset * h * 0.18;
      const progress = v === 2 ? Math.min(1, t * (1.06 + hash(i, 13) * 0.13)) : (t * dx) / Math.hypot(dx, dy);
      c.beginPath();
      for (let n = 0; n <= 80; n++) c.lineTo(...point((n * progress) / 80));
      const g = c.createLinearGradient(start, 0, end, 0);
      g.addColorStop(0, color + '25');
      g.addColorStop(0.85, color + 'bd');
      g.addColorStop(1, color + 'ff');
      c.strokeStyle = g;
      c.lineWidth = i === 3 ? 2.5 : 1;
      c.stroke();
      const [a, b] = point(progress);
      glow(c, a, b, fs * 1.4, color, 'aa');
      if (v === 2) bead(c, a, b, fs * 0.39, particleColors.proton, 1);
      else {
        const [a0, b0] = point(0);
        photonPacket(
          c,
          a,
          b,
          Math.atan2(b - b0, a - a0),
          Math.min(progress * (end - start), size * 0.18),
          v ? particleColors.gamma : color,
          v ? 5 : 2.5,
          t * tau * 3,
        );
      }
    }
    label(c, 'Sun', w * 0.045, y, fs, white);
    label(c, v === 2 ? 'Charge +1' : 'Photons · no charge', w * 0.94, h * 0.9, fs, color, 'right');
    label(c, ['Visible light', 'X-rays', 'Protons'][v], w * 0.94, h * 0.1, fs, color, 'right');
  },
};
export function wavelengthNm(energyEv) {
  if (!Number.isFinite(energyEv) || energyEv <= 0)
    throw new RangeError('Photon energy must be positive and finite');
  return ((6.62607015e-34 * 299792458) / (energyEv * 1.602176634e-19)) * 1e9;
}
const bands = [
  ['Infrared', 0.1, '#fb8659'],
  ['Visible', 2.25, '#93ec86'],
  ['UV', 15, '#c099fe'],
  ['X-ray', 1e4, '#75ccff'],
  ['Gamma', 2e6, mint],
];
export function spectrumReading(t) {
  const E = 10 ** (9 * t - 2),
    nm = wavelengthNm(E);
  const wavelength =
    nm >= 1000
      ? (nm / 1000).toPrecision(3) + ' μm'
      : nm < 1
        ? (nm * 1000).toPrecision(3) + ' pm'
        : Number(nm.toPrecision(3)) + ' nm';
  const value =
    E >= 1e6
      ? Number((E / 1e6).toPrecision(3)) + ' MeV'
      : E >= 1e3
        ? Number((E / 1e3).toPrecision(3)) + ' keV'
        : Number(E.toPrecision(3)) + ' eV';
  return { wavelength, value, energyEv: E, wavelengthNm: nm };
}
export const spectrum = {
  id: 'spectrum',
  title: 'One spectrum',
  short: 'Spectrum',
  body: 'As photon energy rises, the distance between wave peaks shrinks.',
  detail:
    'Each step multiplies photon energy by ten and divides wavelength by ten. Colors outside visible light are illustrative. A nanometer (nm) is a billionth of a meter. A picometer (pm) is a thousandth of a nanometer. X-rays and gamma rays can overlap in energy.',
  refs: [nasa, constants, epa],
  position: (v) => (Math.log10(bands[v][1]) + 2) / 9,
  variants: bands.map(([name]) => name),
  caption: [
    'Infrared wavelengths exceed those of visible red light.',
    'Green light has a wavelength around 550 nanometers.',
    'Ultraviolet photons carry more energy than visible photons.',
    'This X-ray’s wavelength is shorter than ultraviolet.',
    'This gamma ray has the shortest wavelength here.',
  ],
  draw(c, w, h, t, v) {
    const fs = Math.max(14, Math.min(25, w / 36, h / 18)),
      pad = w * 0.07,
      W = w - 2 * pad;
    const x = (e) => pad + (W * (Math.log10(e) + 2)) / 9;
    const [name, example, tone] = bands[v],
      { energyEv: E, wavelength, value } = spectrumReading(t);
    const col = Math.abs(Math.log10(E / example)) < 0.00001 ? tone : white;
    label(c, 'Photon energy', pad, h * 0.1, fs);
    label(c, value, w - pad, h * 0.1, fs, col, 'right');
    const band = c.createLinearGradient(pad, 0, pad + W, 0);
    for (const [e, color] of [
      [0.01, '#632538'],
      [1.6, '#ff5032'],
      [1.99, '#ffc254'],
      [2.3, '#80ff83'],
      [2.65, '#2885ff'],
      [3.26, '#7653fb'],
      [15, '#9769e4'],
      [1e4, '#58beee'],
      [1e7, '#91fbd4'],
    ])
      band.addColorStop((Math.log10(e) + 2) / 9, color);
    for (let i = 0; i < 118; i++) {
      const Y = h * (0.25 + (i / 118) * 0.24);
      c.globalAlpha = 0.07 + 0.87 * Math.sin((i * Math.PI) / 118) ** 3 * (0.8 + 0.2 * hash(i, 2));
      c.fillStyle = band;
      c.fillRect(pad, Y, W, (h * 0.24) / 118 + 1);
    }
    c.globalAlpha = 1;
    for (let j = 0; j <= 9; j++) {
      c.fillStyle = white;
      c.fillRect(pad + (W * j) / 9, h * 0.49, 1, h * 0.027);
      if (j % 3 === 0)
        label(
          c,
          ['0.01 eV', '10 eV', '10 keV', '10 MeV'][j / 3],
          pad + (W * j) / 9,
          h * 0.6,
          fs,
          '#c9daea',
          j === 0 ? 'left' : j === 9 ? 'right' : 'center',
        );
    }
    glow(c, x(E), h * 0.36, fs * (2.6 + 0.25 * Math.sin(t * tau)), col, '90');
    c.fillStyle = white;
    c.fillRect(x(E) - 1, h * 0.22, 2, h * 0.262);
    // The five reference energies stay visible during continuous scans.
    for (const [, energy, color] of bands) {
      const at = x(energy);
      c.fillStyle = color;
      c.beginPath();
      c.moveTo(at - 5, h * 0.233);
      c.lineTo(at + 5, h * 0.233);
      c.lineTo(at, h * 0.233 + 7);
      c.fill();
    }
    if (col === tone) label(c, name, x(E), h * 0.185, fs, col, 'center');
    label(c, 'Wavelength', pad, h * 0.83, fs);
    label(c, wavelength, w - pad, h * 0.83, fs, col, 'right');
  },
};
