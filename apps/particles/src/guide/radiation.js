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

// A small, sunlit Earth shared by the near-Sun and eruption scenes.
// This stylized limb uses procedural cloud decks and an atmospheric rim.
let planet;
export function earthDisk(c, x, y, r) {
  if (!planet) {
    const size = 304;
    planet = document.createElement('canvas');
    planet.width = planet.height = size;
    const ctx = planet.getContext('2d');
    const image = ctx.createImageData(size, size);
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const X = (2 * (i + 0.5)) / size - 1,
          Y = (2 * (j + 0.5)) / size - 1;
        const d = X * X + Y * Y;
        if (d > 1) continue;
        const z = Math.sqrt(1 - d);
        const u = Math.atan2(X, z),
          v = Math.asin(Y);
        const terrain =
          noise(6 * u, 5 * v) * 0.56 + noise(19 * u, 13 * v) * 0.31 + noise(58 * u, 66 * v) * 0.13;
        const land = terrain > 0.58;
        const latitude = v + 0.19 * Math.sin(3 * u + v * 5);
        const cloud = Math.min(
          1,
          Math.max(0, (noise(u * 7, latitude * 22) * 0.6 + noise(u * 37, v * 68) * 0.4 - 0.44) * 2.7),
        );
        const light = 0.08 + 0.92 * Math.max(0, z * 0.32 - X * 0.92 - Y * 0.18) ** 0.47;
        const limb = (1 - z) ** 2.4 * (1 - X * 0.56);
        const sea = [14, 89, 178],
          soil = [91, 140, 94],
          sky = [92, 190, 255];
        const b = 4 * (j * size + i);
        for (let k = 0; k < 3; k++)
          image.data[b + k] = lerp((land ? soil : sea)[k], 251, cloud) * light + sky[k] * limb;
        image.data[b + 3] = 255;
      }
    ctx.putImageData(image, 0, 0);
  }
  glow(c, x, y, r * 1.74, '#418dff', '99');
  c.drawImage(planet, x - r, y - r, 2 * r, 2 * r);
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.strokeStyle = '#97ddff9e';
  c.lineWidth = Math.max(0.8, r / 65);
  c.stroke();
}

function stars(c, w, h) {
  for (let i = 0; i < 240; i++) {
    const size = 0.3 + 1.6 * hash(i, 4) ** 3;
    c.fillStyle = 'rgba(186,220,255,' + (0.09 + 0.37 * hash(i, 1)) + ')';
    c.fillRect(hash(i, 2) * w, hash(i, 3) * h, size, size);
  }
}

function ray(c, points, color, style = 1) {
  c.save();
  c.lineCap = 'round';
  c.beginPath();
  for (const point of points) c.lineTo(...point);
  for (const [line, alpha] of [
    [9, '0f'],
    [3, '38'],
    [1, 'c6'],
  ]) {
    c.strokeStyle = color + alpha;
    c.lineWidth = line * style;
    c.stroke();
  }
  c.restore();
}

// A symmetric cut through a gravitational lens. Both light paths connect
// the same source and observer. The curvature is enlarged for visibility.
function drawLens(c, w, h, t, fs) {
  const x = w / 2,
    y = h / 2,
    r = Math.min(w, h) * 0.12;
  const source = w * 0.09,
    observer = w - source;
  c.save();
  c.translate(x, y);
  c.rotate(-0.32);
  c.scale(1, 0.55);
  glow(c, 0, 0, 2.15 * r, '#778bfb', 'b0');
  glow(c, 0, 0, 1.4 * r, '#fad9ab', 'c0');
  for (let i = 0; i < 1650; i++) {
    const d = hash(i, 23) ** 1.4 * 1.6 * r;
    const a = hash(i, 14) * tau;
    c.fillStyle = i % 3 ? '#ffe1b078' : '#c2deff91';
    c.fillRect(Math.cos(a) * d, Math.sin(a) * d, 1 + r / 150, 1 + r / 150);
  }
  c.restore();
  glow(c, x, y, r * 0.65, '#ffe9c0', 'd5');
  glow(c, x, y, r * 0.28, '#ffffff', 'ff');
  glow(c, source, y, r * 0.8, '#8dc6ff', 'ec');
  glow(c, source, y, r * 0.23, '#ffffff', 'ff');
  earthDisk(c, observer, y, r * 0.44);
  for (const sign of [-1, 1]) {
    const b = 0.065;
    const curve = (u) => [
      lerp(source, observer, u),
      y + (sign * h * 0.24 * (Math.hypot(0.5, b) - Math.hypot(u - 0.5, b))) / (Math.hypot(0.5, b) - b),
    ];
    const progress = Math.min(1, t / 0.78);
    const track = (t) => Array.from({ length: 89 }, (_, i) => curve((t * i) / 88));
    c.save();
    c.globalAlpha = 0.2;
    ray(c, track(1), mint);
    c.restore();
    const points = track(progress);
    ray(c, points, mint, Math.max(1, fs * 0.075));
    const [a, d] = points.at(-1);
    const [u, v] = points.at(-2);
    if (progress < 1) {
      const length = Math.min(r * 1.5, progress * w * 0.7);
      photonPacket(c, a, d, Math.atan2(d - v, a - u), length, mint, (3.5 * length) / (r * 1.5), t * tau * 5);
    } else glow(c, observer - r * 0.43, y, r * 0.54, mint, 'b8');
  }
  label(c, 'Star', source, y + h * 0.16, fs, white, 'center');
  label(c, 'Earth', observer, y + h * 0.16, fs, white, 'center');
  label(c, 'Massive galaxy', x, h * 0.1, fs, amber, 'center');
  label(c, 'Two paths from one star', x, h * 0.9, fs, mint, 'center');
}

// Representative photons in sunlight and in a GOES solar X-ray passband.
function solarPhoton(v) {
  const nm = v ? 0.2 : 590;
  return nm + ' nm · ' + unit(forNm(nm), 'eV');
}

export const radiation = {
  id: 'radiation',
  title: 'What radiation is',
  short: 'Radiation',
  body: 'Radiation is energy on the move, carried by photons or by particles with mass.',
  detail:
    'One astronomical unit (AU) approximates the average Sun–Earth distance. In vacuum, light follows locally straight paths in curved spacetime. A massive galaxy can produce multiple images of a star. Sizes, wave spacing, bending and timing are schematic.',
  refs: [
    epa,
    nasa,
    [
      'NASA · Light travel time',
      'https://science.nasa.gov/mission/voyager/voyager-1/voyager-1-what-is-a-light-day/',
    ],
    [
      'NASA · Gravitational lenses',
      'https://science.nasa.gov/mission/hubble/science/universe-uncovered/hubbles-gravitational-lenses/',
    ],
    ['IAU · Astronomical unit', 'https://www.iau.org/static/resolutions/IAU2012_English.pdf#page=3'],
    ['NASA · Solar storms', 'https://science.nasa.gov/sun/solar-storms-and-flares/'],
    ['NOAA · Solar X-ray bands', 'https://www.swpc.noaa.gov/products/goes-x-ray-flux'],
  ],
  variants: ['Sunlight', 'X-rays', 'Protons', 'Lensing'],
  duration: 10600,
  caption: [
    'Sunlight takes about 8 minutes 19 seconds.',
    'Visible and X-ray photons share the same vacuum speed.',
    'Magnetic fields bend the paths of charged protons.',
    'Gravity bends light by curving spacetime.',
  ],
  describe: (v) => (v < 2 ? solarPhoton(v) + ' per photon.' : ''),
  before(t, v) {
    if (v === 3) return t < 0.48 && 'Follow two rays past this galaxy.';
    if (v === 2) return t < 0.44 && 'Protons spiral around magnetic field lines.';
    return t < 0.38 && (v ? 'A hot solar flare emits X-rays.' : 'Follow light from the Sun to Earth.');
  },
  draw(c, w, h, t, v) {
    const size = Math.min(w, h * 1.4),
      fs = Math.max(15, Math.min(25, size * 0.033));
    stars(c, w, h);
    if (v === 3) return drawLens(c, w, h, t, fs);
    const r = size * 0.46,
      x = w * 0.255 - r,
      y = h * 0.5;
    const color = [amber, mint, red][v];
    glow(c, x, y, r * 1.77, '#ff7834', 'bd');
    c.save();
    c.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 680; i++) {
      const a = (hash(i, 3) - 0.5) * Math.PI,
        q = r * (1.02 + hash(i, 5) ** 4 * 0.17);
      c.strokeStyle = '#ff832329';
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
    for (let i = 0; i < 38; i++) {
      const height = r * (0.09 + 0.2 * hash(i, 3));
      c.lineWidth = 0.4 + hash(i, 4) * 2;
      c.strokeStyle = i % 4 ? '#fc652841' : '#ffcd6eae';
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
    const start = w * 0.249,
      earthX = w * 0.876,
      earthR = Math.min(w, h) * 0.092,
      end = earthX - earthR;
    const base = y - (v ? r * 0.22 : 0);
    glow(c, start, base, r * (v ? 0.31 : 0.22), '#ffe79d', 'e4');
    earthDisk(c, earthX, y, earthR);
    const proton = v === 2,
      progress = Math.min(1, t / (proton ? 0.96 : 0.76));
    const along = (u) => lerp(start, end, u);
    const guide = (u) => lerp(base, y, u) + (proton ? h * 0.19 * Math.sin(u * Math.PI) : 0);
    const field = Array.from({ length: 101 }, (_, i) => [along(i / 100), guide(i / 100)]);
    c.save();
    c.setLineDash([4, 6]);
    c.strokeStyle = proton ? '#95c5ffff' : '#ffe0a177';
    c.lineWidth = 1.4;
    c.beginPath();
    for (const point of field) c.lineTo(...point);
    c.stroke();
    c.restore();
    const wave = (u) => [along(u), guide(u) + (proton ? size * 0.035 * Math.sin(tau * 4 * u) : 0)];
    const track = Array.from({ length: 151 }, (_, i) => wave((progress * i) / 150));
    ray(c, track, color, Math.max(1.2, fs * 0.063));
    const [px, py] = track.at(-1);
    if (proton) {
      glow(c, px, py, fs * 1.55, color, 'd2');
      bead(c, px, py, fs * 0.62, particleColors.proton, 1);
    } else if (progress < 1) {
      const distance = Math.hypot(end - start, y - base);
      const length = Math.min(progress * distance, size * 0.22);
      const angle = Math.atan2(y - base, end - start);
      photonPacket(c, px, py, angle, length, color, ((v ? 6 : 2.5) * length) / (size * 0.22), t * tau * 6);
    } else glow(c, end, y, earthR * 1.1, color, 'd0');
    label(c, 'Sun', w * 0.043, y, fs, white);
    label(c, 'Earth', earthX, y + earthR + 1.15 * fs, fs, white, 'center');
    const title = ['Visible light', 'X-rays', 'Energetic proton'][v];
    label(c, title, w * 0.95, h * 0.105, fs, color, 'right');
    if (!proton) label(c, solarPhoton(v), w * 0.95, h * 0.105 + fs * 1.25, fs, white, 'right');
    const time = Math.round(lightSeconds * progress);
    const clock = Math.floor(time / 60) + ' min ' + String(time % 60).padStart(2, '0') + ' s';
    label(c, proton ? 'Along a magnetic field' : '1 AU  ·  ' + clock, w * 0.95, h * 0.9, fs, color, 'right');
  },
};
const speed = 299792458;
export const lightSeconds = 149597870700 / speed;
const planck = 6.62607015e-34 / 1.602176634e-19;
export function wavelengthNm(energyEv) {
  if (!Number.isFinite(energyEv) || energyEv <= 0)
    throw new RangeError('Photon energy must be positive and finite');
  return (planck * speed * 1e9) / energyEv;
}
const forNm = (nm) => (planck * speed * 1e9) / nm;
const bands = [
  ['Radio', planck * 1e8, '#84a9ff', 'FM stations broadcast near 100 MHz.'],
  ['Microwave', planck * 2.45e9, '#d7a2ff', 'Microwave ovens commonly use 2.45 GHz.'],
  ['IR', forNm(10000), '#ff9a73', 'Thermal cameras detect infrared from warm objects.'],
  ['Visible', forNm(550), '#93ec86', 'Your eyes detect green light near 550 nm.'],
  ['UV', forNm(365), '#c099fe', 'UV lamps make some materials fluoresce.'],
  ['X-ray', 60000, '#75ccff', 'Medical scanners use X-rays to image tissue.'],
  ['Gamma', 511000, mint, 'PET scanners detect 511 keV annihilation photons.'],
];
// Illustrative bands. Microwaves are part of radio. High-energy photon
// names can also reflect the production mechanism rather than energy.
const divisions = [planck * 3e8, planck * 3e11, forNm(780), forNm(380), forNm(10), 1e5];
const examples = [
  'Antennas transmit and receive radio waves.',
  'Weather radar uses reflected microwaves.',
  'Infrared telescopes reveal cool dust.',
  'Visible light lets us see.',
  'Hot stars emit ultraviolet light.',
  'Hot solar plasma emits X-rays.',
  'Pulsars can emit gamma rays.',
];
const position = (e) => (Math.log10(e) + 12) / 24;
const prefixes = ['a', 'f', 'p', 'n', 'μ', 'm', '', 'k', 'M', 'G', 'T', 'P', 'E', 'Z', 'Y'];
function unit(value, suffix) {
  const amount = Number(value.toPrecision(3));
  const n = Math.min(8, Math.max(-6, Math.floor(Math.log10(amount) / 3)));
  if (suffix === 'm' && n > 1) return Number((amount / 1000).toPrecision(3)) + ' km';
  return Number((amount / 10 ** (3 * n)).toPrecision(3)) + ' ' + prefixes[6 + n] + suffix;
}
export function spectrumReading(t) {
  const energyEv = 10 ** (24 * t - 12);
  const wavelength = wavelengthNm(energyEv);
  const index = divisions.filter((bound) => energyEv >= bound).length;
  return {
    value: unit(energyEv, 'eV'),
    wavelength: unit(wavelength * 1e-9, 'm'),
    frequency: unit(energyEv / planck, 'Hz'),
    example: examples[index],
    index,
    energyEv,
    wavelengthNm: wavelength,
  };
}
export const spectrum = {
  id: 'spectrum',
  title: 'One spectrum',
  short: 'Spectrum',
  body: 'It is all light. More energy per photon means a shorter wavelength.',
  detail:
    'Each tick multiplies photon energy and frequency by ten. Wavelength falls tenfold. Microwaves are a radio band. X-rays and gamma rays overlap in energy and can be named by origin. Boundaries and colors are illustrative.',
  refs: [
    nasa,
    constants,
    ['NCBI · PET scanners', 'https://www.ncbi.nlm.nih.gov/books/NBK582124/'],
    ['NASA · Tour of the spectrum', 'https://science.nasa.gov/ems/'],
    ['NASA · X-ray and gamma-ray boundaries', 'https://imagine.gsfc.nasa.gov/ask_astro/xrays.html'],
  ],
  duration: 24000,
  position: (v) => position(bands[v][1]),
  variants: bands.map(([name]) => name),
  caption: bands.map(([, , , caption]) => caption),
  draw(c, w, h, t) {
    const fs = Math.max(15, Math.min(24, w / 29, h / 16));
    const pad = w * 0.07,
      span = w - 2 * pad;
    const at = (u) => pad + u * span;
    const { index, value, wavelength, frequency } = spectrumReading(t);
    const [band, , tone] = bands[index];
    const x = at(t);
    label(
      c,
      band === 'IR' ? 'Infrared' : band === 'UV' ? 'Ultraviolet' : band,
      pad,
      h * 0.1,
      fs * 1.13,
      tone,
    );
    label(c, value, w - pad, h * 0.1, fs * 1.13, white, 'right');
    const gradient = c.createLinearGradient(pad, 0, w - pad, 0);
    for (const [e, color] of [
      [1e-12, '#5188eb'],
      [1e-6, '#839afc'],
      [1e-4, '#aa75ef'],
      [0.02, '#e56c7d'],
      [1.6, '#ff5d35'],
      [1.99, '#ffc254'],
      [2.3, '#80ff83'],
      [2.65, '#2885ff'],
      [3.26, '#7653fb'],
      [15, '#9769e4'],
      [1e4, '#58beee'],
      [1e7, '#91fbd4'],
      [1e12, '#38c9ac'],
    ])
      gradient.addColorStop(position(e), color);
    c.save();
    const y = h * 0.36;
    glow(c, x, y, Math.min(h, w) * 0.34, tone, '6a');
    for (let j = 0; j < 94; j++) {
      c.globalAlpha = 0.85 * Math.sin((j * Math.PI) / 94) ** 3 * (0.85 + 0.15 * hash(12, j));
      c.fillStyle = gradient;
      c.fillRect(pad, h * (0.21 + (j / 94) * 0.3), span, (h * 0.3) / 94 + 1);
    }
    c.globalAlpha = 1;
    c.lineWidth = 1;
    for (let j = 0; j <= 24; j++) {
      const col = at(j / 24);
      c.fillStyle = j % 6 === 0 ? white : '#c2d4f888';
      c.fillRect(col, h * 0.46, 1, h * (j % 6 === 0 ? 0.055 : 0.028));
      if (j % 6 === 0 && (w >= 420 || j % 12 === 0))
        label(
          c,
          ['1 peV', '1 μeV', '1 eV', '1 MeV', '1 TeV'][j / 6],
          col,
          h * 0.58,
          fs,
          '#bfd6ec',
          j === 0 ? 'left' : j === 24 ? 'right' : 'center',
        );
    }
    c.strokeStyle = '#07172799';
    c.lineWidth = 4;
    c.beginPath();
    c.moveTo(x, h * 0.2);
    c.lineTo(x, h * 0.456);
    c.stroke();
    c.lineWidth = 2;
    c.strokeStyle = white;
    c.stroke();
    c.beginPath();
    c.arc(x, y, fs * 0.4, 0, tau);
    c.fillStyle = '#0d2333';
    c.fill();
    c.stroke();
    c.beginPath();
    c.arc(x, y, fs * 0.18, 0, tau);
    c.fillStyle = tone;
    c.fill();
    c.restore();
    for (const [title, amount, top] of [
      ['Frequency', frequency, 0.75],
      ['Wavelength', wavelength, 0.89],
    ]) {
      c.fillStyle = '#b4daf720';
      c.fillRect(pad, h * (top - 0.07), span, 1);
      label(c, title, pad, h * top, fs, '#b9d0e5');
      label(c, amount, w - pad, h * top, fs * 1.07, tone, 'right');
    }
  },
};
