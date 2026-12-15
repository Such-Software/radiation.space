import { solarSurface } from './radiation.js';
import { withBudget, describeBudget } from './energy.js';
// Schematic scenes. The dots in an electron cloud sample possible positions.
// No orbit, cross section or elapsed physical time is inferred from a frame.
const blue = '#89c9ff',
  mint = '#88f7d5',
  gold = '#ffd283',
  coral = '#ff9886',
  ivory = '#f6ebd1',
  tau = Math.PI * 2;

const electrons = ['DOE · Electrons', 'https://www.energy.gov/science/doe-explainselectrons'];
const helium = ['NIST · Helium', 'https://physics.nist.gov/PhysRefData/Handbook/Tables/heliumtable1.htm'];
const fields = [
  'NASA · Particle acceleration',
  'https://www.nasa.gov/solar-system/three-ways-to-travel-at-nearly-the-speed-of-light/',
];

export const matter = [
  {
    id: 'atom',
    title: 'Inside an atom',
    short: 'Atoms',
    body: 'An atom has a tiny nucleus surrounded by electrons. This is helium-4.',
    detail:
      'Protons carry positive charge. Electrons carry equal negative charge. Neutrons have no charge. Almost all the mass sits in the nucleus, enlarged here for clarity. The two blue spheres mark possible electron positions. The cloud shows the pattern across many measurements.',
    refs: [electrons, ['DOE · Nuclei', 'https://www.energy.gov/science/doe-explainsnuclei'], helium],
    variants: ['Atom', 'Nucleus', 'Cloud'],
    caption: [
      'Two electrons balance the charge of two protons.',
      'Helium-4 has two protons and two neutrons.',
      'Each dot marks one possible electron position.',
    ],
    before: (t, v) => v === 2 && t < 0.33 && 'Watch a pattern emerge from individual dots.',
    reading(t, v) {
      return v === 2 ? Math.ceil(t * grain.length) + ' example positions' : Math.round(t * 100) + '%';
    },
    draw: drawAtom,
  },
  {
    id: 'ion',
    title: 'What makes an ion?',
    short: 'Ions',
    body: 'An atom becomes a charged ion by gaining or losing electrons.',
    detail:
      'Count bound electrons and subtract that number from the proton count. That gives the charge in units of one proton’s charge. A bare helium-4 nucleus is also called an alpha particle. Each escaped electron still carries its negative charge.',
    refs: [electrons, ['EPA · Alpha particles', 'https://www.epa.gov/radiation/radiation-basics']],
    variants: ['Lose one', 'Lose both', 'Keep both'],
    caption: [
      'Two protons, one electron. Net charge +1.',
      'The bare helium nucleus has charge +2.',
      'With both electrons bound, helium is neutral.',
    ],
    draw: drawIon,
  },
  {
    id: 'ionization',
    title: 'Ionization by light',
    short: 'Ionization',
    body: 'Freeing helium’s first electron takes about 24.6 electronvolts (eV) of energy.',
    detail:
      'This is photoionization. We start with helium in its lowest energy state. When it absorbs a photon above the threshold, the departing electron takes almost all the extra energy as motion. Some photons pass through without interacting.',
    refs: [
      helium,
      electrons,
      [
        'LibreTexts · Photoelectrons',
        'https://chem.libretexts.org/Bookshelves/Physical_and_Theoretical_Chemistry_Textbook_Maps/Supplemental_Modules_%28Physical_and_Theoretical_Chemistry%29/Spectroscopy/Photoelectron_Spectroscopy/Photoelectron_Spectroscopy',
      ],
    ],
    variants: ['25 eV', '50 eV', '3 eV'],
    caption: [
      'The escaping electron carries about 0.4 eV.',
      'The faster electron carries about 25.4 eV.',
      'This photon cannot ionize helium.',
    ],
    before: (t, v) =>
      t < 0.44 && (v === 2 ? 'Can 3 eV free an electron?' : 'How much energy will the electron take?'),
    describe: (v) => describeBudget('ionization', v),
    draw: withBudget('ionization', drawIonization, 0.44),
  },
];

export const plasma = [
  {
    id: 'plasma',
    title: 'What is plasma?',
    short: 'Plasma',
    body: 'Plasma contains ions and free electrons that act together through electromagnetic fields.',
    detail:
      'Start with hydrogen gas. Energetic collisions can separate electrons from protons. The mixture can still balance electrically overall. Apply an electric field and opposite charges accelerate in opposite directions, producing a current. The Sun and its solar wind are plasma.',
    refs: [['DOE · Plasma', 'https://www.energy.gov/science/doe-explainsplasma'], fields],
    variants: ['Plasma', 'Neutral gas', 'Current'],
    caption: [
      'Equal numbers of protons and free electrons balance overall.',
      'Each hydrogen atom holds one electron close.',
      'Electrons drift left. Positive ions drift right.',
    ],
    draw: drawPlasma,
  },
  {
    id: 'acceleration',
    title: 'How plasma radiates',
    short: 'Acceleration',
    body: 'Reconnecting magnetic fields heat plasma and accelerate particles. Fast electrons can emit X-rays.',
    detail:
      'During magnetic reconnection, electric fields transfer energy to charged particles. Jets of plasma stream away in opposite directions. A fast electron passing an ion can change direction and give up energy as an X-ray photon. This is called bremsstrahlung.',
    refs: [
      fields,
      [
        'NASA · Plasma jets',
        'https://www.nasa.gov/solar-system/studying-magnetic-space-explosions-with-nasa-missions/',
      ],
      ['NASA · X-ray emission', 'https://imagine.gsfc.nasa.gov/science/toolbox/xray_generation_el.html'],
    ],
    variants: ['Reconnect', 'Jets', 'X-rays'],
    caption: [
      'Opposing magnetic fields change how they connect.',
      'Some magnetic energy goes into these fast flows.',
      'A passing electron bends and emits a photon.',
    ],
    before: (t, v) =>
      !v && t < 0.45
        ? 'The fields point in opposite directions.'
        : v === 2 && t < 0.4 && 'A positive ion attracts the electron.',
    draw: drawAcceleration,
  },
  {
    id: 'sun',
    title: 'Solar eruptions',
    short: 'Solar storms',
    body: 'Eruptions can send light, plasma and fast particles toward Earth.',
    detail:
      'The cloud is a coronal mass ejection. Its shock can accelerate particles ahead of it. Flare light reaches Earth in about eight minutes. Some of the fastest particles arrive within half an hour. Their paths follow the interplanetary magnetic field.',
    refs: [
      ['NASA · Solar storms', 'https://science.nasa.gov/sun/solar-storms-and-flares/'],
      [
        'NASA · Shock waves',
        'https://science.nasa.gov/learn/heat/resource/tracking-high-energy-protons-from-coronal-mass-ejections/',
      ],
    ],
    variants: ['Flare', 'Shock wave', 'At Earth'],
    caption: [
      'A flare releases light, including X-rays.',
      'A shock ahead of escaping plasma accelerates protons.',
      'Flare light arrives before the energetic particles.',
    ],
    before: (t, v) => v === 2 && t < 1 / 3.2 && 'Which reaches Earth first?',
    draw: drawSun,
  },
];

const clamp = (u) => Math.max(0, Math.min(1, u));
const mix = (a, b, u) => a + (b - a) * u;

// Precompute the texture so scrubbing gives the same frame in either direction.
function samples() {
  let seed = 4741;
  const next = () => ((seed = (Math.imul(1664525, seed) + 1013904223) >>> 0) + 0.5) / 4294967296;
  return Array.from({ length: 1800 }, () => [next(), next(), next(), next()]);
}
const grain = samples();

function disc(c, x, y, r, paint) {
  c.beginPath();
  c.arc(x, y, r, 0, tau);
  c.fillStyle = paint;
  c.fill();
}

function glow(c, x, y, r, color) {
  const g = c.createRadialGradient(x, y, 0, x, y, r);
  g.addColorStop(0, color);
  g.addColorStop(1, color.slice(0, 7) + '00');
  disc(c, x, y, r, g);
}

function path(c, color, width, points) {
  c.beginPath();
  for (const [x, y] of points) c.lineTo(x, y);
  c.lineWidth = width;
  c.strokeStyle = color;
  c.stroke();
}

function beam(c, color, width, points) {
  path(c, color + '14', width * 7, points);
  path(c, color + '35', width * 3, points);
  path(c, color, width, points);
}

function photon(c, x, y, length, cycles, angle = 0) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  const points = Array.from({ length: 81 }, (_, i) => {
    const u = i / 80;
    return [length * (u - 1), length * 0.12 * Math.sin(tau * cycles * u) * Math.sin(Math.PI * u)];
  });
  beam(c, mint, Math.max(1.6, length * 0.02), points);
  glow(c, 0, 0, length * 0.18, mint);
  c.restore();
}

function label(c, w, h, text, x, y, color, target) {
  c.save();
  const size = Math.min(22, Math.max(14, Math.min(w / 34, h / 20)));
  c.font = '600 ' + size + 'px "IBM Plex Sans", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const edge = c.measureText(text).width / 2 + 10;
  x = Math.max(edge, Math.min(w - edge, x));
  y = Math.max(size, Math.min(h - size, y));
  if (target) {
    const elbow = [x, y + Math.sign(target[1] - y) * size * 1.25];
    path(c, color + 'a8', 1.2, [[x, y], elbow, target]);
    disc(c, ...target, 2.5, color);
  }
  c.lineJoin = 'round';
  c.lineWidth = 5;
  c.strokeStyle = '#06111f';
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
  c.restore();
}

function particle(c, x, y, r, color) {
  const g = c.createRadialGradient(x - 0.35 * r, y - 0.45 * r, 0, x, y, r);
  g.addColorStop(0, '#fffefa');
  g.addColorStop(0.38, color);
  g.addColorStop(0.9, color === blue ? '#2360a3' : color === coral ? '#ac372e' : '#827665');
  g.addColorStop(1, color);
  disc(c, x, y, r + 0.7, '#06111fa0');
  disc(c, x, y, r, g);
  if (color === ivory || r < 6) return;
  const d = r * 0.43;
  path(c, '#09172c', Math.max(1.6, r * 0.15), [
    [x - d, y],
    [x + d, y],
  ]);
  if (color === coral)
    path(c, '#09172c', Math.max(1.6, r * 0.15), [
      [x, y - d],
      [x, y + d],
    ]);
}

function nucleus(c, x, y, r) {
  glow(c, x, y, 1.8 * r, '#ff985944');
  particle(c, x - 0.45 * r, y - 0.36 * r, 0.53 * r, coral);
  particle(c, x + 0.43 * r, y - 0.42 * r, 0.53 * r, ivory);
  particle(c, x - 0.34 * r, y + 0.48 * r, 0.53 * r, ivory);
  particle(c, x + 0.5 * r, y + 0.39 * r, 0.53 * r, coral);
}

function cloud(c, x, y, r, t, count = 2, build = false) {
  if (!count) return;
  c.save();
  if (build) c.globalAlpha = t;
  glow(c, x, y, r, '#238af57a');
  glow(c, x, y, r * 0.6, '#98e2ff65');
  c.restore();
  const size = Math.max(0.6, r / 290);
  c.save();
  c.globalCompositeOperation = 'lighter';
  for (let i = 0; i < count * 900 * (build ? t : 1); i++) {
    const [a, b, z, phase] = grain[i];
    const d = r * Math.sqrt(a) * (0.36 + 0.64 * z);
    const angle = b * tau;
    const s = size * (0.65 + z * 1.2);
    c.globalAlpha = (1 - d / r) * (0.66 + 0.34 * Math.sin(tau * (t * 3 + phase)));
    disc(c, x + d * Math.cos(angle), y + d * Math.sin(angle), s, blue);
  }
  c.restore();
}

function boundElectron(c, x, y, r) {
  glow(c, x, y, r * 0.28, '#64ceffdf');
  particle(c, x, y, Math.max(7, r * 0.085), blue);
}

function drawAtom(c, w, h, t, v) {
  const x = w / 2,
    y = h / 2,
    r = Math.min(w * 0.41, h * 0.48);
  const n = r * [0.265, 0.37 + 0.29 * Math.sin((t * Math.PI) / 2), 0.115][v];
  if (v !== 1) cloud(c, x, y, r, t, 2, v === 2);
  else glow(c, x, y, r * (1.16 + 0.05 * Math.sin(tau * t)), '#5696e345');
  nucleus(c, x, y, n);
  if (v === 1) {
    label(c, w, h, '2 protons', w * 0.17, h * 0.12, coral, [x - 0.81 * n, y - 0.53 * n]);
    label(c, w, h, '2 neutrons', w * 0.83, h * 0.88, ivory, [x - 0.2 * n, y + 0.9 * n]);
  } else {
    if (!v) {
      boundElectron(c, x - 0.5 * r, y - 0.3 * r, r);
      boundElectron(c, x + 0.55 * r, y + 0.1 * r, r);
    }
    if (v === 2) label(c, w, h, Math.ceil(t * grain.length) + ' samples', w * 0.21, h * 0.88, blue);
    label(c, w, h, v ? 'Electron cloud' : '2 electrons', w * 0.19, h * 0.12, blue, [
      x - 0.55 * r,
      y - 0.38 * r,
    ]);
    label(c, w, h, 'Nucleus', w * 0.82, h * 0.88, gold, [x + 0.88 * n, y + 0.63 * n]);
  }
}

function drawIon(c, w, h, t, v) {
  const lost = [1, 2, 0][v],
    x = w * (lost ? 0.35 : 0.5),
    y = h / 2;
  const r = Math.min(w * 0.36, h * 0.42);
  cloud(c, x, y, lost ? r * 0.8 : r, t, 2 - lost);
  nucleus(c, x, y, r * (lost === 2 ? 0.44 : 0.32));
  if (lost < 2) boundElectron(c, x - r * 0.47, y - r * 0.25, r);
  if (!lost) boundElectron(c, x + r * 0.55, y + r * 0.1, r);
  for (let i = 0; i < lost; i++) {
    const dy = (lost === 2 ? i - 0.5 : 0) * h * 0.36;
    const a = x + r * 0.48,
      b = y + dy * 0.39;
    const end = mix(w * 0.66, w * 0.86, t),
      ey = y + dy * (0.6 + 0.4 * t);
    const trail = c.createLinearGradient(a, b, end, ey);
    trail.addColorStop(0, '#89c9ff00');
    trail.addColorStop(1, blue);
    path(c, trail, Math.max(2, r * 0.028), [
      [a, b],
      [end, ey],
    ]);
    glow(c, end, ey, r * 0.36, '#469dffb0');
    particle(c, end, ey, r * 0.105, blue);
  }
  label(c, w, h, ['He⁺   2 − 1 = +1', 'He²⁺   2 − 0 = +2', 'He   2 − 2 = 0'][v], x, h * 0.87, gold);
  label(
    c,
    w,
    h,
    ['1 free electron', '2 free electrons', '2 bound electrons'][v],
    lost ? w * 0.76 : x,
    h * 0.12,
    blue,
  );
}

function drawIonization(c, w, h, t, v) {
  const x = w * 0.5,
    y = h * 0.59,
    r = Math.min(w * 0.23, h * 0.35);
  const a = x - r * 0.14,
    b = y - r * 0.41,
    length = Math.min(r * 0.82, w * 0.17);
  const hit = v !== 2 && t >= 0.44;
  cloud(c, x, y, hit ? r * 0.78 : r, t, hit ? 1 : 2);
  nucleus(c, x, y, r * 0.29);
  boundElectron(c, x + r * 0.39, y + r * 0.29, r);
  if (v === 2) boundElectron(c, x - r * 0.5, y - r * 0.09, r);
  else if (!hit) boundElectron(c, a, b, r);
  path(c, hit ? mint : '#88f7d555', hit ? Math.max(1.7, r * 0.02) : 1, [
    [w * 0.05, b],
    [v === 2 ? w * 0.95 : a, b],
  ]);
  if (!hit) {
    const head = v === 2 ? mix(w * 0.22, w * 0.95, t) : mix(w * 0.22, a, t / 0.44);
    photon(c, head, b, length, [3, 6, 1][v]);
  } else {
    const u = clamp((t - 0.44) / (v ? 0.26 : 0.54));
    const end = mix(a, w * (v ? 0.9 : 0.8), u),
      ey = mix(b, h * (v ? 0.255 : 0.3), u);
    glow(
      c,
      a,
      b,
      r * 0.66,
      mint +
        Math.round(210 * (1 - u) ** 5)
          .toString(16)
          .padStart(2, '0'),
    );
    beam(c, blue, Math.max(1.7, r * 0.02), [
      [a, b],
      [end, ey],
    ]);
    particle(c, end, ey, Math.max(7, r * 0.087), blue);
    label(c, w, h, 'Electron', w * 0.82, h * 0.16, blue);
  }
  label(c, w, h, 'Photon', w * 0.17, h * 0.27, mint);
  label(c, w, h, hit ? 'Helium ion' : 'Helium atom', x, h * 0.9, gold);
}

function arrow(c, x, y, angle, size, color) {
  c.save();
  c.translate(x, y);
  c.rotate(angle);
  c.beginPath();
  c.moveTo(size, 0);
  c.lineTo(-size, size * 0.68);
  c.lineTo(-size * 0.58, 0);
  c.lineTo(-size, -size * 0.68);
  c.fillStyle = color;
  c.fill();
  c.restore();
}

function drawPlasma(c, w, h, t, v) {
  const r = Math.min(w / 29, h / 22);
  const gas = v === 1,
    current = v === 2;
  if (current) {
    path(c, mint, 1.5, [
      [w * 0.32, h * 0.19],
      [w * 0.68, h * 0.19],
    ]);
    arrow(c, w * 0.68, h * 0.19, 0, r * 0.6, mint);
  }
  // Keep the number of protons and electrons constant in all three views.
  for (let i = 0; i < 8; i++) {
    const [a, b, d] = grain[i];
    const column = 0.17 + (i % 4) * 0.22;
    const row = i < 4 ? 0.35 : 0.68;
    const x = w * column + r * 0.7 * Math.cos((t + a) * tau);
    const y = h * row + r * Math.cos((t + b) * tau);
    if (gas) {
      glow(c, x, y, r * 3.1, '#4dacf5cc');
      for (let j = 0; j < 96; j++) {
        const [angle, value] = grain[j + i * 96];
        disc(
          c,
          x + Math.cos(angle * tau) * r * 2.6 * value,
          y + Math.sin(angle * tau) * r * 2.6 * value,
          r * 0.075,
          '#9be1ff95',
        );
      }
      particle(c, x, y, r * 0.8, coral);
      particle(c, x + r * 1.53 * Math.cos(a * tau), y + r * 1.53 * Math.sin(a * tau), r * 0.63, blue);
      continue;
    }
    for (const sign of [1, -1]) {
      const color = sign > 0 ? coral : blue;
      const size = r * (sign > 0 ? 0.95 : 0.77);
      const drift = (t * t - 0.5) * (sign > 0 ? 0.08 : -0.14);
      const px = current ? w * (column + drift) : x + sign * r * (0.7 + d) * Math.sin((d + t * 1.4) * tau);
      const py = current ? h * (row + sign * 0.078) : y + sign * r * (1.35 + 0.36 * Math.cos(tau * (a + t)));
      if (current) {
        const head = px + sign * r * 2.1;
        path(c, color, 1.5, [
          [px, py],
          [head, py],
        ]);
        arrow(c, head, py, sign > 0 ? 0 : Math.PI, r * 0.45, color);
      }
      glow(c, px, py, size * 3, color + '66');
      particle(c, px, py, size, color);
    }
  }
  label(
    c,
    w,
    h,
    ['Free electrons', 'Hydrogen atoms', 'Electric field'][v],
    w / 2,
    h * 0.1,
    [blue, ivory, mint][v],
  );
  if (!gas)
    label(c, w, h, current ? 'Current flows right →' : 'Protons', w / 2, h * 0.91, current ? mint : coral);
}

// Two branches of a hyperbola show the field before and after it reconnects.
// Magnetic field arrows and particle trails have separate directions.
function drawAcceleration(c, w, h, t, v) {
  if (v === 2) return drawXray(c, w, h, t);
  const x = w / 2,
    y = h / 2,
    s = Math.min(w / 320, h / 255);
  const phase = v ? 1 : (t - 0.45) * 2;
  for (const sign of [-1, 1]) {
    for (let j = 0; j < 8; j++) {
      const field = 0.12 * phase - j * 0.055;
      const color = field < 0 ? (sign === 1 ? blue : mint) : gold;
      const points = [];
      for (let i = -50; i <= 50; i++) {
        const u = i / 50;
        const z = sign * Math.sqrt(u * u + Math.abs(field));
        if (field < 0) points.push([x + w * 0.44 * u, y + h * 0.3 * z]);
        else points.push([x + w * 0.44 * z, y + h * 0.3 * u]);
      }
      path(c, color + (v ? '09' : '17'), 5.5 * s, points);
      path(c, color + (v ? '44' : j % 2 ? '85' : 'c0'), Math.max(1, s * 1.25), points);
      if (j === 0 || j === 4) {
        const k = field < 0 ? 50 - 20 * sign : 50;
        const [a, b] = points[k],
          [p, q] = points[k - sign];
        arrow(c, a, b, Math.atan2(q - b, p - a), s * 6, color);
      }
    }
    if (!v) continue;
    for (let j = 0; j < 120; j++) {
      const [a, b, d] = grain[j + (sign > 0 ? 120 : 0)];
      const u = (a + t * 1.7) % 1;
      const px = x + sign * w * 0.43 * u;
      const py = y + h * (b - 0.5) * (0.04 + 0.29 * u);
      const color = d < 0.5 ? blue : coral;
      path(c, color + '88', s * 1.5, [
        [mix(x, px, 0.81), mix(y, py, 0.81)],
        [px, py],
      ]);
      if (j % 7 === 0) glow(c, px, py, s * 13, color + 'a0');
      disc(c, px, py, s * 1.9, color);
    }
  }
  glow(c, x, y, h * (0.13 + 0.14 * Math.exp(-Math.abs(phase) * 9)), '#a9efffaf');
  glow(c, x, y, h * 0.048, ivory);
  label(c, w, h, 'Magnetic field', x, h * 0.1, mint);
  label(c, w, h, v ? 'Plasma jets' : phase > 0 ? 'Reconnected field' : 'Opposing fields', x, h * 0.9, gold);
}

function drawXray(c, w, h, t) {
  const x = w * 0.5,
    y = h * 0.45,
    s = Math.min(w / 320, h / 255);
  // A positive ion attracts the passing electron, bending its path down.
  const electron = (u) => [x + w * 0.4 * u, y + h * 0.32 * Math.max(0, u) ** 1.2];
  const points = Array.from({ length: 81 }, (_, i) => electron(i / 40 - 1));
  const u = t < 0.4 ? t / 0.4 - 1 : (t - 0.4) / 0.6;
  const end = electron(u);
  path(c, '#89c9ff55', 1.4, points);
  beam(c, blue, 1.9 * s, [...points.slice(0, Math.ceil(40 * (1 + u))), end]);
  glow(c, x, y + h * 0.16, 62 * s, '#ffd28373');
  particle(c, x, y + h * 0.16, 17 * s, coral);
  if (u >= 0) {
    const f = clamp(u * 1.65),
      a = x + w * 0.4 * f,
      b = y - h * 0.24 * f;
    const length = Math.min(68 * s, Math.hypot(a - x, b - y));
    path(c, mint + '90', s * 1.4, [
      [x, y],
      [a, b],
    ]);
    if (length > 0) photon(c, a, b, length, 5, Math.atan2(b - y, a - x));
    label(c, w, h, 'X-ray', w * 0.85, h * 0.1, mint);
  }
  glow(c, ...end, 35 * s, blue);
  particle(c, ...end, 10 * s, blue);
  label(c, w, h, 'Electron', w * 0.2, h * 0.32, blue);
  label(c, w, h, 'Ion', x, h * 0.8, coral);
}

function solarDisk(c, x, y, r, t) {
  glow(c, x, y, r * 1.58, '#ff7a1db0');
  for (let i = 0; i < 220; i++) {
    const [a, b, d] = grain[i];
    const ca = Math.cos(a * tau),
      sa = Math.sin(a * tau);
    const u = 1.05 + b * b * 0.19;
    c.beginPath();
    c.moveTo(x + r * ca, y + r * sa);
    c.quadraticCurveTo(
      x + r * (ca * u - d * 0.1),
      y + r * (sa * u + d * 0.1),
      x + r * ca * u,
      y + r * sa * u,
    );
    c.strokeStyle = '#ffc16043';
    c.lineWidth = r * 0.009;
    c.stroke();
  }
  c.drawImage(solarSurface(), x - r, y - r, 2 * r, 2 * r);
  for (const [a, b, d, p] of grain) {
    const angle = tau * a + 0.03 * Math.sin(tau * (t + p));
    const depth = Math.sqrt(b) * r;
    const px = x + depth * Math.cos(angle),
      py = y + depth * Math.sin(angle);
    const size = r * 0.024 * d;
    disc(c, px, py, size, p < 0.46 ? '#feef9480' : '#a42a1245');
  }
  // Arches over a small active region on the limb.
  for (let i = 0; i < 13; i++) {
    const d = 0.15 + i * 0.019,
      z = x + r * (1.26 + d + 0.04 * Math.cos(t * tau));
    c.beginPath();
    c.moveTo(x + r * 0.89, y - r * d);
    c.bezierCurveTo(z, y - r * d * 1.85, z, y + r * d * 1.85, x + r * 0.89, y + r * d);
    c.lineWidth = Math.max(0.9, r * 0.013);
    c.strokeStyle = i % 3 ? '#ff904575' : '#ffde87da';
    c.stroke();
  }
}

function drawSun(c, w, h, t, v) {
  const x = w * 0.235,
    y = h * 0.5,
    r = Math.min(w * 0.181, h * 0.31) * (v === 2 ? 0.74 : 1);
  const start = x + r * 1.07,
    s = Math.min(w / 320, h / 255);
  solarDisk(c, x, y, r, t);
  glow(c, start, y, r * (0.45 + 0.27 * Math.sin(Math.PI * t)), '#fff8be');
  if (!v) {
    for (const sign of [-1, 0, 1]) {
      const dx = w * 0.91 - start,
        dy = sign * h * 0.24;
      const f = 0.36 + t * 0.64,
        head = [start + dx * f, y + dy * f];
      path(c, '#88f7d54f', 1.3 * s, [[start, y], head]);
      photon(c, ...head, s * 56, 4, Math.atan2(dy, dx));
    }
    label(c, w, h, 'Flare', x, h * 0.105, gold);
    label(c, w, h, 'Photons', w * 0.8, h * 0.88, mint);
  } else if (v === 1) {
    const front = mix(w * 0.58, w * 0.8, t);
    const edge = (u) => front - 0.12 * w * u * u;
    for (let i = 0; i < 460; i++) {
      const [a, b, d] = grain[i];
      const u = (a - 0.5) * 1.75;
      const px = mix(start, edge(u) - w * 0.04, 1 - b * b * 0.81);
      disc(c, px, y + u * h * 0.28, s * (0.5 + d), i % 2 ? '#ff98869e' : '#89c9ffc0');
    }
    const arc = Array.from({ length: 61 }, (_, i) => {
      const u = i / 30 - 1;
      return [edge(u), y + h * 0.32 * u];
    });
    beam(c, gold, 2 * s, arc);
    for (let i = -2; i <= 2; i++) {
      const u = i * 0.33,
        f = (t * 2 + (i + 2) * 0.19) % 1;
      const a = edge(u),
        b = y + h * 0.32 * u;
      const px = a + w * 0.14 * f,
        py = b + h * 0.087 * u * f;
      path(c, coral + 'aa', s * 1.5, [
        [a, b],
        [px, py],
      ]);
      particle(c, px, py, Math.max(6.5, 6.5 * s), coral);
    }
    label(c, w, h, 'Plasma cloud', w * 0.4, h * 0.1, ivory);
    label(c, w, h, 'Shock', w * 0.78, h * 0.1, gold, [edge(-0.84), y - h * 0.269]);
    label(c, w, h, 'Protons', w * 0.81, h * 0.89, coral);
  } else {
    const earth = w * 0.86,
      radius = Math.min(w * 0.059, h * 0.1);
    const point = (u) => [mix(start, earth - radius, u), y + h * 0.22 * Math.sin(Math.PI * u)];
    const arc = Array.from({ length: 81 }, (_, i) => point(i / 80));
    path(c, '#ff988667', s * 1.7, arc);
    beam(c, coral, 1.7 * s, [...arc.slice(0, Math.ceil(80 * t)), point(t)]);
    const end = mix(start, earth - radius, clamp(t * 3.2));
    path(c, mint, 1.5 * s, [
      [start, y],
      [end, y],
    ]);
    if (t < 1 / 3.2 && t > 0) photon(c, end, y, Math.min(end - start, 52 * s), 3);
    glow(c, earth, y, radius * 1.8, blue);
    const g = c.createRadialGradient(earth - radius * 0.87, y, 0, earth, y, radius);
    g.addColorStop(0, '#dcfff8');
    g.addColorStop(0.39, '#439ce4');
    g.addColorStop(0.9, '#112940');
    g.addColorStop(1, '#5ab4ff');
    disc(c, earth, y, radius, g);
    particle(c, ...point(t), 7.5 * s, coral);
    label(c, w, h, 'Earth', earth, h * 0.28, ivory);
    label(c, w, h, t >= 1 / 3.2 ? 'Light · ~8 min' : 'Light', w * 0.57, h * 0.41, mint);
    label(c, w, h, t >= 1 ? 'Proton arrives later' : 'Proton', w * 0.61, h * 0.84, coral);
  }
}
