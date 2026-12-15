import { sodium } from './sodium.js';
import { photonSources } from '../photon.js';
import { hydrogenEV, scattering, withBudget, describeBudget } from './energy.js';

const mint = '#88f7d5',
  gold = '#ffd283',
  blue = '#89c9ff',
  red = '#ff8273',
  violet = '#c7abff',
  white = '#e4f1ff',
  tau = 2 * Math.PI;
const clamp = (x) => Math.max(0, Math.min(x, 1));
const mix = (a, b, f) => a + (b - a) * f;
const between = ([x, y], [u, v], f) => [mix(x, u, f), mix(y, v, f)];

// The artwork has its own clock. Speed, particle radii and track lengths are illustrative.
function figure(paint) {
  return (c, width, height, t, v) => {
    const w = Math.min(width, height * 2.6),
      h = Math.min(height, width),
      s = h / 320,
      fs = Math.max(14, Math.min(24, h / 22));
    c.save();
    c.translate((width - w) / 2, (height - h) / 2);
    c.lineCap = c.lineJoin = 'round';
    c.textAlign = 'center';
    c.textBaseline = 'middle';
    c.font = '600 ' + fs + 'px "IBM Plex Sans", sans-serif';

    function label(text, x, y, color = white) {
      const edge = c.measureText(text).width / 2 + 8;
      x = Math.min(w - edge, Math.max(edge, x));
      c.strokeStyle = '#071425';
      c.lineWidth = fs * 0.28;
      c.strokeText(text, x, y);
      c.fillStyle = color;
      c.fillText(text, x, y);
    }
    function line(points, color, size = 1, fill = false) {
      c.beginPath();
      for (const [x, y] of points) c.lineTo(x, y);
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = Math.max(0.75, size * s);
      if (fill) c.fill();
      else c.stroke();
    }
    function disk([x, y], radius, color, ring = false) {
      c.beginPath();
      c.arc(x, y, radius, 0, tau);
      c.strokeStyle = c.fillStyle = color;
      c.lineWidth = Math.max(1, 1.4 * s);
      if (ring) c.stroke();
      else c.fill();
    }
    function glow([x, y], r, color, alpha = 1) {
      const g = c.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, color);
      g.addColorStop(0.35, color + '55');
      g.addColorStop(1, color + '00');
      c.save();
      c.globalAlpha *= alpha;
      c.globalCompositeOperation = 'lighter';
      disk([x, y], r, g);
      c.restore();
    }
    function sphere([x, y], r, color) {
      const g = c.createRadialGradient(x - r * 0.34, y - r * 0.41, 0, x, y, r);
      g.addColorStop(0, '#ffffff');
      g.addColorStop(0.24, color);
      g.addColorStop(0.72, color + '8c');
      g.addColorStop(0.94, color + '4a');
      g.addColorStop(1, color + 'de');
      disk([x, y], r, '#081328');
      disk([x, y], r, g);
    }
    function nucleus(p, r, count = 20) {
      glow(p, r * 2.5, gold, 0.4);
      for (let i = count - 1; i >= 0; i--) {
        const d = r * 0.8 * Math.sqrt(i / count);
        sphere(
          [p[0] + d * Math.cos(2.4 * i), p[1] + d * Math.sin(2.4 * i)],
          r * 0.255,
          i % 2 ? '#ff9886' : '#f6ebd1',
        );
      }
    }
    function ray(a, b, color) {
      line([a, b], color + '12', 14);
      line([a, b], color + '45', 5);
      line([a, b], color, 2.2);
    }
    function charge(p, color = blue) {
      glow(p, 31 * s, color, 0.72);
      disk(p, 9.5 * s, color);
      const [x, y] = p;
      line(
        [
          [x - 4.5 * s, y],
          [x + 4.5 * s, y],
        ],
        '#071425',
        2.4,
      );
      if (color === gold)
        line(
          [
            [x, y - 4.5 * s],
            [x, y + 4.5 * s],
          ],
          '#071425',
          2.4,
        );
    }
    // A straight ray with a short field oscillation at its leading edge.
    function photon(a, b, f, color = mint, cycles = 3) {
      const p = between(a, b, f);
      ray(a, p, color);
      if (f >= 1) return;
      const len = Math.min(92 * s, Math.hypot(p[0] - a[0], p[1] - a[1]));
      c.save();
      c.translate(...p);
      c.rotate(Math.atan2(b[1] - a[1], b[0] - a[0]));
      const pts = Array.from({ length: 81 }, (_, i) => {
        const u = i / 80;
        return [-len * u, len * 0.13 * Math.sin(Math.PI * u) * Math.sin(cycles * tau * u)];
      });
      line(pts, color + '55', 5);
      line(pts, color, 1.8);
      glow([0, 0], 28 * s, color);
      disk([0, 0], 3.5 * s, '#ffffff');
      c.restore();
    }
    paint({ c, w, h, s, label, line, disk, glow, sphere, nucleus, ray, charge, photon }, t, v);
    c.restore();
  };
}

// Equal distance per loop. Four red, five green or six blue wavelengths fit the same span.
const colors = [red, '#77edaa', '#91acff'];
const wavelengths = [660, 528, 440];
const photonEnergy = ['1.88 eV', '2.35 eV', '2.82 eV'];
const wave = figure(({ c, w, h, s, label, line, glow }, t, v) => {
  const color = colors[v],
    span = 0.87 * w,
    wavelength = span / (4 + v),
    center = 0.46 * h;
  glow([0.5 * w, center], 0.45 * h, color, 0.15);
  const g = c.createLinearGradient(0, 0.23 * h, 0, 0.69 * h);
  g.addColorStop(0, color + '85');
  g.addColorStop(0.5, color + '03');
  g.addColorStop(1, color + '85');
  const points = [];
  for (let i = 0; i <= 360; i++) {
    const u = i / 360,
      x = w * 0.065 + u * span,
      y = center - 0.216 * h * Math.cos((u - t) * tau * (4 + v));
    points.push([x, y]);
    if (i % 4 === 0)
      line(
        [
          [x, center],
          [x, y],
        ],
        color + '55',
      );
  }
  line([[w * 0.065, center], ...points, [w * 0.935, center]], g, 1, true);
  line(points, color + '16', 13);
  line(points, color + '48', 6);
  line(points, color, 2.5);
  line(
    [
      [0.055 * w, center],
      [0.956 * w, center],
    ],
    white + '80',
  );
  line(
    [
      [0.956 * w - 9 * s, center - 5 * s],
      [0.956 * w, center],
      [0.956 * w - 9 * s, center + 5 * s],
    ],
    white,
  );
  const left = (w - wavelength) / 2,
    right = left + wavelength;
  line(
    [
      [left, 0.19 * h],
      [left, 0.15 * h],
      [right, 0.15 * h],
      [right, 0.19 * h],
    ],
    color,
    1.8,
  );
  label(wavelengths[v] + ' nm', 0.5 * w, 0.085 * h, color);

  // Linear wavelength scale from 700 nm (red) to 400 nm (violet).
  const strip = c.createLinearGradient(w * 0.1, 0, w * 0.9, 0);
  for (const [nm, tint] of [
    [700, '#ab3945'],
    [660, red],
    [600, '#ffad54'],
    [575, gold],
    [528, colors[1]],
    [490, '#3acfe3'],
    [440, colors[2]],
    [400, '#b37cf9'],
  ])
    strip.addColorStop((700 - nm) / 300, tint);
  const marker = w * (0.1 + (0.8 * (700 - wavelengths[v])) / 300);
  for (let i = 0; i <= 100; i++) {
    const x = w * (0.1 + 0.008 * i);
    line(
      [
        [x, h * 0.8],
        [x, h * (i % 5 ? 0.827 : 0.84)],
      ],
      strip,
      1.8,
    );
  }
  glow([marker, 0.82 * h], 0.09 * h, color, 0.8);
  line(
    [
      [marker, h * 0.76],
      [marker, h * 0.86],
    ],
    white,
    3.5,
  );
  label(photonEnergy[v], marker, 0.922 * h, color);
});

const vibration = figure(({ w, h, s, label, line, sphere, glow, photon }, t, v) => {
  const f = clamp((t - 0.27) / 0.73),
    x = w * 0.5,
    y = h * 0.51,
    d = Math.min(0.265 * w, 0.41 * h),
    r = d * 0.29;
  // Both oxygens move together, opposite the lighter carbon. Fix the center of mass.
  const cycles = v ? 5.5 : 1.56;
  const offset = d * (v ? 0.081 : 0.13) * Math.sin(f * tau * cycles),
    dx = v ? offset : 0,
    dy = v ? 0 : offset;
  const carbon = [x - (dx * 8) / 3, y - (dy * 8) / 3];
  // The dashed outline remains at equilibrium to make the two
  // displacement patterns distinguishable even in a still frame.
  for (const side of [-1, 0, 1]) {
    for (let i = 0; i < 24; i += 2) {
      const arc = Array.from({ length: 5 }, (_, j) => {
        const a = (tau * (i + j / 4)) / 24;
        const radius = r * (side ? 1 : 0.91);
        return [x + side * d + radius * Math.cos(a), y + radius * Math.sin(a)];
      });
      line(arc, white + '90', 1.5);
    }
  }
  if (!f) photon([0.08 * w, 0.1 * h], [x, y], 0.22 + (0.78 * t) / 0.27, gold, v ? 4 : 2);
  glow([x, y], d * 1.3, gold, f ? 0.26 + 0.65 * Math.exp(-f * 15) : 0.08);
  for (const side of [-1, 1]) {
    const oxygen = [x + side * d + dx, y + dy];
    for (const sign of [-1, 1]) {
      const bond = [oxygen, carbon].map(([a, b]) => [a, b + sign * r * 0.21]);
      line(bond, '#7898b7', 5);
      line(bond, white, 1.5);
    }
    glow(oxygen, 1.7 * r, red, 0.42);
    sphere(oxygen, r, red);
    label('O', ...oxygen);
  }
  sphere(carbon, r * 0.91, blue);
  label('C', ...carbon);
  label(v ? '4.26 µm' : '15 µm', x, 0.1 * h, gold);
  // A trace of one bond length or the bending displacement, paused at the playhead.
  const trace = Array.from({ length: 151 }, (_, i) => [
    w * (0.15 + (0.7 * i) / 150),
    h * (0.88 - 0.044 * Math.sin((tau * cycles * i) / 150)),
  ]);
  line(trace, gold + '48', 1.6);
  const step = Math.floor(150 * f);
  line(trace.slice(0, step + 1), gold, 2.4);
  glow(trace[step], s * 12, gold);
});

// Hydrogen levels relative to the ground state. Heights are energies, never orbital radii.
const levels = figure(({ c, w, h, label, line, glow, charge, photon }, t, v) => {
  const energy = hydrogenEV[v],
    y = (e) => h * (0.84 - 0.043 * e),
    x = 0.475 * w,
    f = clamp((t - 0.38) / 0.52),
    start = [x, y(0)];
  const sky = c.createLinearGradient(0, 0, 0, y(13.6));
  sky.addColorStop(0, mint + '00');
  sky.addColorStop(1, mint + '32');
  line(
    [
      [0.08 * w, 0],
      [0.92 * w, 0],
      [0.92 * w, y(13.6)],
      [0.08 * w, y(13.6)],
    ],
    sky,
    1,
    true,
  );
  for (const [e, text, color] of [
    [13.6, 'Free', mint],
    [10.2, 'Excited', blue],
    [0, 'Ground', white],
  ]) {
    line(
      [
        [0.08 * w, y(e)],
        [0.92 * w, y(e)],
      ],
      color + '80',
      1.5,
    );
    label(text, 0.8 * w, y(e) - 0.056 * h, color);
  }
  label('13.6 eV', 0.2 * w, y(13.6) - 0.056 * h, mint);
  const end = v === 2 ? [0.92 * w, y(0)] : start;
  photon([0.08 * w, y(0)], end, 0.12 + 0.88 * clamp(t / (v === 2 ? 0.82 : 0.38)), violet);
  label(energy + ' eV', 0.2 * w, y(0) - 0.105 * h, violet);
  if (v === 2 || !f) return charge(start);
  // The arrow records a jump between states. Do not draw a bound electron in between.
  const top = y(energy),
    yArrow = mix(y(0), top, clamp(4 * f));
  glow(start, 0.25 * h, violet, Math.exp(-16 * f));
  line([start, [x, yArrow]], blue, 3);
  line(
    [
      [x - 0.023 * h, yArrow + 0.024 * h],
      [x, yArrow],
      [x + 0.023 * h, yArrow + 0.024 * h],
    ],
    blue,
    2.5,
  );
  if (f >= 0.25) {
    const p = [x + (v ? 0.165 * w * (f - 0.25) : 0), top];
    if (v) line([[x, top], p], blue, 1.5);
    charge(p);
  }
});

const origin = figure(({ w, h, s, label, line, disk, nucleus, glow, charge, photon, ray }, t, v) => {
  const x = 0.335 * w,
    y = 0.515 * h,
    r = Math.min(0.254 * w, 0.33 * h),
    center = [x, y],
    inner = [x + r * 0.32, y - r * 0.24],
    outer = [x + r * 0.8, y - r * 0.6],
    source = [inner, [x, y - r * 0.52], center][v],
    after = clamp((t - 0.32) / 0.68);
  if (v !== 1) {
    for (const radius of [r, r * 0.7, r * 0.4]) {
      disk(center, radius, blue + '0d');
      disk(center, radius, blue + '55', true);
    }
    for (const [i, a] of [
      [1, 2.25],
      [1, 3.85],
      [0.7, 1.1],
      [0.7, 2.86],
      [0.4, 1.8],
    ]) {
      const point = [x + i * r * Math.cos(a), y + i * r * Math.sin(a)];
      glow(point, 15 * s, blue);
      disk(point, 3.5 * s, blue);
    }
  }
  if (v === 0) {
    // State markers, no circular electron motion.
    line([outer, inner], blue + 'bb', 2);
    disk(after ? outer : inner, 10 * s, blue + 'a0', true);
    charge(after ? inner : outer);
  } else if (v === 1) {
    const a = [0.054 * w, source[1]],
      end = [0.66 * w, 0.68 * h];
    const p = after ? between(source, end, after) : between(a, source, 0.13 + (0.87 * t) / 0.32);
    ray(a, after ? source : p, blue);
    if (after) ray(source, p, blue);
    charge(p);
  } else {
    glow(center, r * 1.3, gold, after ? 0.15 : 0.74 + 0.2 * Math.cos(2 * t * tau));
  }
  nucleus(center, r * (v === 2 ? 0.29 : 0.19));
  if (after) {
    glow(source, 0.29 * h, mint, 0.85 * Math.exp(-7 * after));
    photon(source, [0.906 * w, 0.234 * h], after);
  }
  label(['Shell change', 'Deflection', 'Nucleus'][v], x, 0.916 * h, v === 2 ? gold : blue);
  label(v === 2 ? 'Gamma ray' : 'X-ray', 0.826 * w, 0.13 * h, mint);
});

const interactions = figure(({ w, h, s, label, line, disk, nucleus, glow, charge, photon, ray }, t, v) => {
  const p = [0.422 * w, 0.49 * h],
    center = [p[0], p[1] + 0.14 * h],
    f = clamp((t - 0.37) / 0.63);
  if (v === 1) {
    // The dashed line is the original direction of travel.
    for (let i = 0; i < 18; i++)
      line(
        [
          [p[0] + i * w * 0.027, p[1]],
          [p[0] + (i + 0.4) * w * 0.027, p[1]],
        ],
        white + '55',
      );
  } else {
    for (const radius of [0.14, 0.21, 0.28]) disk(center, h * radius, blue + '45', true);
    nucleus(center, 0.078 * h, 28);
  }
  if (v !== 2 && !f) charge(p);
  photon([0.064 * w, p[1]], p, 0.14 + 0.86 * clamp(t / 0.37));
  label('2 MeV', 0.176 * w, 0.38 * h, mint);
  label(v === 1 ? 'Free electron' : 'Silicon-28', 0.225 * w, 0.88 * h, white);
  if (!f) return;
  glow(p, 0.25 * h, mint, 0.22 + 0.78 * Math.exp(-9 * f));
  const length = Math.min(0.43 * h, 0.44 * w);
  function out(angle, color, name) {
    const a = (tau * angle) / 360;
    const target = [p[0] + Math.cos(a) * length, p[1] - Math.sin(a) * length];
    if (color === mint) photon(p, target, f);
    else {
      const b = between(p, target, f);
      ray(p, b, color);
      charge(b, color);
    }
    label(name, target[0], target[1] - (angle > 0 ? 1 : -1) * 0.09 * h, color);
  }
  if (v === 0) {
    disk(p, 10 * s, gold, true);
    out(34, blue, 'Electron');
  } else if (v === 1) {
    const arc = Array.from({ length: 21 }, (_, i) => {
      const a = (tau * scattering.angleDeg * i) / 7200;
      return [p[0] + length * 0.43 * Math.cos(a), p[1] - length * 0.43 * Math.sin(a)];
    });
    line(arc, mint, 1.6);
    label(scattering.angleDeg + '°', p[0] + length * 0.7, p[1] - 0.105 * h, mint);
    out(scattering.angleDeg, mint, 'Photon');
    out(-scattering.electronAngleDeg, blue, 'Electron');
  } else {
    out(30, blue, 'Electron');
    out(-30, gold, 'Positron');
  }
});

const lightAndMatter = [
  'NASA Webb · Light and matter',
  'https://science.nasa.gov/mission/webb/science-overview/science-explainers/spectroscopy-101-light-and-matter/',
];
const photoelectric = [
  'OpenStax · Photoelectric effect and sodium',
  'https://openstax.org/books/university-physics-volume-3/pages/6-2-photoelectric-effect',
];

export const light = [
  {
    id: 'photon',
    title: 'What is a photon?',
    short: 'Photons',
    body: 'A photon is one packet of light. A shorter wavelength means more energy per photon.',
    detail:
      'From radio waves to gamma rays, light carries electromagnetic energy. The curve shows its electric field. Every color travels straight ahead at the same speed in a vacuum. We measure wavelength, the distance between peaks, in nanometers (nm) and photon energy in electron volts (eV).',
    refs: [lightAndMatter, photoelectric],
    variants: ['Red', 'Green', 'Blue'],
    caption: [
      'Four red waves fit across this distance.',
      'Five green waves fit across the same distance.',
      'Six blue waves fit across the same distance.',
    ],
    describe: (v) => wavelengths[v] + ' nm, ' + photonEnergy[v],
    before: (t, v) => t < 0.25 && 'Count the waves over the same distance.',
    draw: wave,
  },
  {
    id: 'infrared',
    title: 'Infrared vibrations',
    short: 'Infrared',
    body: 'A carbon dioxide molecule can absorb an infrared photon when its energy matches a vibration.',
    detail:
      'Dashed circles show resting positions. At wavelengths near 15 micrometers (µm), the molecule can bend. Near 4.26 µm, one bond stretches while the other shortens. Both motions shift the distribution of electric charge, which lets the light drive the vibration. We exaggerate the motion.',
    refs: [
      [
        'University of Michigan · Infrared absorption by CO₂',
        'https://socr.umich.edu/BPAD1/BPAD1_notes/BPAD1_Chap02_OpticalThermalMethods.html',
      ],
      [
        'University of Utah · Molecular vibrations',
        'https://www.chemistry.utah.edu/wp-content/uploads/2025/09/Spectroscopy-MDM-2019-04-13.pdf#page=23',
      ],
    ],
    variants: ['Bend', 'Stretch'],
    caption: ['The two bonds change angle.', 'One bond lengthens as the other shortens.'],
    describe: (v) => (v ? '4.26 μm' : '15 μm'),
    before: (t) => t < 0.27 && 'The photon approaches a straight molecule.',
    draw: vibration,
  },
  {
    id: 'visible',
    title: 'The photoelectric effect',
    short: 'Visible light',
    body: 'Can light free an electron from sodium? Drag to rotate.',
    detail:
      'The work function is the minimum energy an electron needs to escape. We use 2.46 eV for sodium. Actual surfaces vary. We show possible outcomes of single photons. The spheres mark sites in a room-temperature crystal. Their sizes and the waves are illustrative.',
    refs: [
      photoelectric,
      ['Sodium crystal spacing', 'https://www.nda.ac.jp/cc/mse/laboratories/Abe/abe_p004.html'],
      [
        'Sodium coordination',
        'https://www.winter.group.shef.ac.uk/webelements/sodium/crystal_structure.html',
      ],
    ],
    variants: ['Red', 'More red', 'Blue', 'Unit cell'],
    caption: [
      'Red photons lack enough energy.',
      'More photons, same energy per photon.',
      'Blue light can eject an electron.',
      'Eight corners surround one central atom.',
    ],
    describe: (v) =>
      v === 3
        ? 'A body-centered cubic cell with 428.8 picometer edges'
        : photonEnergy[v === 2 ? 2 : 0] +
          ' per photon, sodium threshold 2.46 eV. ' +
          (v === 2 ? 'Maximum electron kinetic energy 0.36 eV.' : 'No electron escapes.'),
    draw: sodium,
  },
  {
    id: 'ultraviolet',
    title: 'Ultraviolet light',
    short: 'Ultraviolet',
    body: 'Ultraviolet light can excite an electron in hydrogen or free it.',
    detail:
      'Height represents energy. Starting at the lowest level, hydrogen can absorb 10.2 eV to reach its first excited state. Ionization takes about 13.6 eV. A 4 eV photon cannot do either here. Other targets differ. In DNA, ultraviolet excitation can link neighboring bases without first removing an electron.',
    refs: [
      [
        'University of Nebraska · Hydrogen transitions',
        'https://astro.unl.edu/naap/hydrogen/transitions.html',
      ],
      ['Schreier et al. · UV excitation in DNA', 'https://pubmed.ncbi.nlm.nih.gov/17272716/'],
    ],
    variants: ['10.2 eV', '15 eV', '4 eV'],
    caption: [
      'The excited electron stays bound.',
      'The electron escapes, leaving a positive ion.',
      'This photon passes through.',
    ],
    before: (t, v) => t < 0.38 && 'Can the photon reach the free level?',
    describe: (v) => describeBudget('ultraviolet', v),
    draw: withBudget('ultraviolet', levels, 0.38),
  },
  {
    id: 'xray-gamma',
    title: 'X-rays and gamma rays',
    short: 'X-rays',
    body: 'Both are photons. Their names often tell us where they came from.',
    detail:
      'An electron filling an inner vacancy can emit a characteristic X-ray. A fast electron deflected near a nucleus can emit an X-ray too. A nucleus can emit a gamma ray. At equal energy, both photons have the same chances of interacting in a given material. Only selected electrons appear here.',
    refs: [
      [
        'US Department of Energy · X-ray production',
        'https://www.energy.gov/sites/prod/files/2013/07/f2/DOE-HDBK-1130-2008_AppC.pdf#page=111',
      ],
      ['EPA · Radiation basics', 'https://www.epa.gov/radiation/radiation-basics'],
    ],
    variants: ['Shell', 'Braking', 'Nucleus'],
    caption: [
      'An electron fills a vacancy, emitting an X-ray.',
      'A deflected electron emits an X-ray as it slows.',
      'An excited nucleus releases energy as a gamma ray.',
    ],
    before: (t, v) =>
      t < 0.32 &&
      [
        'The inner shell has a vacancy.',
        'An electron approaches a nucleus.',
        'The nucleus holds extra energy.',
      ][v],
    draw: origin,
  },
  {
    id: 'interactions',
    title: 'Photon interactions',
    short: 'Interactions',
    body: 'An energetic photon can eject an electron, scatter or create two particles.',
    detail:
      'One photon carries 2,000 keV. Absorption leaves a silicon inner vacancy. We neglect recoil here. Compton scattering shares energy with a free electron initially at rest. Pair production requires just over 1,022 keV. Motion includes silicon recoil. Only the Compton angles are calculated.',
    refs: [0, 1, 2, 3, 4, 5, 6].map((i) => [photonSources[i].title, photonSources[i].url]),
    variants: ['Absorption', 'Compton', 'Pair'],
    caption: [
      'Photoelectric absorption ejects a bound electron.',
      'Compton scattering leaves the photon with less energy.',
      'Pair production creates an electron and its antiparticle, a positron.',
    ],
    before: (t) => t < 0.37 && 'Follow the same incoming energy.',
    describe: (v) => describeBudget('interactions', v),
    draw: withBudget('interactions', interactions, 0.37),
  },
];
