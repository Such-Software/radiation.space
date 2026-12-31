import { atomDuration, atomStage } from './timeline.js';
import { solarSurface, earthDisk, lightSeconds } from './radiation.js';
import { hcEVnm, hEV } from './photon-field.js';
import { highlightReadout, leader, pointTo, packetLabel, say } from './readout.js';
import { energyBudget, electronPc, heliumBinding, heliumTransfer } from './energy.js';
import { bead, matterWave, photonPacket, particleColors } from '../material.js';
import { drawAtom, drawIon, ionCharge, ionEquation, ionReading, cloudCount, heliumTarget } from './helium.js';
// Schematic scenes. No orbit, cross section or elapsed physical time is inferred from a frame.
const blue = '#89c9ff',
  mint = '#88f7d5',
  gold = '#ffd283',
  coral = '#ff9886',
  ivory = '#f6ebd1',
  tau = Math.PI * 2;

const electrons = ['DOE · Electrons', 'https://www.energy.gov/science/doe-explainselectrons'];
const helium = ['NIST · Helium', 'https://physics.nist.gov/PhysRefData/Handbook/Tables/heliumtable1_a.htm'];
const fields = [
  'NASA · Particle acceleration',
  'https://www.nasa.gov/solar-system/three-ways-to-travel-at-nearly-the-speed-of-light/',
];

export const matter = [
  {
    id: 'atom',
    title: 'Inside an atom',
    short: 'Atoms',
    body: 'Electrons surround a dense nucleus.',
    detail:
      'Protons carry positive charge. Electrons carry equal negative charge. Neutrons have no charge. Almost all the mass sits in the nucleus, enlarged here for clarity. The blue pair represents two electrons sharing the 1s orbital. The cloud approximates the pattern across many measurements using a spherical 1s orbital.',
    refs: [
      electrons,
      ['DOE · Nuclei', 'https://www.energy.gov/science/doe-explainsnuclei'],
      helium,
      [
        'UC Berkeley · Helium ground state',
        'https://bohr.physics.berkeley.edu/classes/221/notes/helium.pdf#page=23',
      ],
    ],
    variants: ['Shells', 'Nucleus', 'Cloud'],
    caption: [
      'Two electrons share the 1s orbital.',
      'Attraction draws nucleons together. Repulsion limits crowding.',
      'The cloud maps electron probability.',
    ],
    duration: atomDuration,
    before: (t, v) => v === 2 && t < 1 && atomStage(t).caption,
    reading(t, v) {
      return v === 2 ? cloudCount(t) + ' example positions' : Math.round(t * 100) + '%';
    },
    draw: drawAtom,
  },
  {
    id: 'ion',
    title: 'Helium ions',
    short: 'Ions',
    body: 'Removing electrons leaves a charged ion.',
    duration: 21000,
    detail:
      'Ionization removes electrons. As an alpha particle slows in matter, it can pick up electrons from its surroundings. Here each captured electron releases energy as a photon (γ).',
    refs: [
      electrons,
      helium,
      ['Princeton · 1s symmetry', 'https://bernevig.lab.princeton.edu/teaching/phy505-week07.pdf#page=61'],
      ['Georgia Tech · Electric dipole', 'https://physicsbook.gatech.edu/Electric_Dipole'],
      ['NOAA · Extreme UV', 'https://www.swpc.noaa.gov/phenomena/solar-euv-irradiance'],
      ['EPA · Alpha particles', 'https://www.epa.gov/radiation/radiation-basics'],
      [
        'NASA · Radiative recombination',
        'https://heasarc.gsfc.nasa.gov/docs/xrayschool-2007/smith_emissionI.pdf#page=23',
      ],
    ],
    variants: ['Lose one electron', 'Lose both', 'Recombine'],
    caption: [
      'One electron remains. Helium now carries charge +e.',
      'The bare helium nucleus is an alpha particle.',
      'Two electrons restore neutral helium.',
    ],
    before(t, v) {
      const charge = ionCharge(t, v);
      if (v === 2) {
        if (charge === 2) return 'Field lines bend toward the incoming electron.';
        if (charge === 1)
          return t < 0.5
            ? 'One electron screens half the nuclear charge.'
            : 'He⁺ attracts a second electron.';
        return t < 0.76 && 'Capture releases another extreme UV photon.';
      }
      if (charge === 0) return 'A photon with sufficient energy ejects an electron.';
      if (v === 0) {
        if (t < 0.56) return 'He⁺ and e⁻ form a temporary dipole.';
        return t < 0.76 && 'As the electron escapes, field lines straighten.';
      }
      if (charge === 1)
        return t < 0.5
          ? 'The ion recoils as the electron leaves.'
          : 'The last electron is more tightly bound.';
      return t < 0.76 && 'He²⁺ has twice the distant field of He⁺.';
    },
    reading(t, v) {
      return (
        ['Neutral helium', 'Helium charge +1', 'Helium charge +2'][ionCharge(t, v)] +
        '. ' +
        ionEquation(t, v).join(' ') +
        '. ' +
        ionReading(t, v)
      );
    },
    draw: drawIon,
  },
  {
    id: 'ionization',
    title: 'The ionization threshold',
    short: 'Threshold',
    body: 'Above the threshold a photon ionizes. The surplus becomes electron motion.',
    duration: 14500,
    detail: [
      'Planck’s constant h ≈ 4.136 × 10⁻¹⁵ eV·s. Divide light speed c by wavelength λ to get frequency ν in vacuum.',
      'Ground-state helium needs 24.59 eV. Recoil takes a tiny share. Electron wavelength is h/p for momentum p. Wave scales differ.',
    ],
    refs: [
      helium,
      electrons,
      ['NIST · Planck constant', 'https://physics.nist.gov/cuu/pdf/all.pdf#page=1'],
      ['NIST · de Broglie relation', 'https://physics.nist.gov/cuu/pdf/JPCRDMTN2008.pdf#page=50'],
      [
        'LibreTexts · Photoelectrons',
        'https://chem.libretexts.org/Bookshelves/Physical_and_Theoretical_Chemistry_Textbook_Maps/Supplemental_Modules_%28Physical_and_Theoretical_Chemistry%29/Spectroscopy/Photoelectron_Spectroscopy/Photoelectron_Spectroscopy',
      ],
    ],
    variants: ['25 eV', '50 eV', '3 eV'],
    caption: [
      'The electron gains 0.4 eV of kinetic energy.',
      'The faster electron has a shorter wavelength.',
      'The photon passes. Helium stays neutral.',
    ],
    before(t, v) {
      if (t < thresholdHit)
        return [
          'Can 25 eV free an electron?',
          'Doubling photon energy halves the wavelength.',
          'Can this longer wave free an electron?',
        ][v];
      return t < 0.7 && (v === 2 ? '3 eV falls below the threshold.' : 'Freeing the electron takes 24.6 eV.');
    },
    describe: (v) => thresholdReading(1, v),
    reading: thresholdReading,
    draw: drawIonization,
  },
];

export const plasma = [
  {
    id: 'plasma',
    title: 'What is plasma?',
    short: 'Plasma',
    body: 'Plasma is gas whose atoms have split into free electrons and ions.',
    detail:
      'Ionizing hydrogen releases electrons. A plasma can be nearly neutral on large scales. In an electric field, negative charges accelerate against the field and positive charges along it. Both contribute to conventional current. The motion is exaggerated.',
    refs: [['DOE · Plasma', 'https://www.energy.gov/science/doe-explainsplasma'], fields],
    variants: ['Plasma', 'Neutral gas', 'Apply field'],
    caption: [
      'Free charges can still balance overall.',
      'Each hydrogen atom holds one electron close.',
      'Opposite drifts add to the same current.',
    ],
    before: (t, v) =>
      t < 0.38 &&
      [
        'Watch the blue electrons move independently.',
        'Watch each electron stay with its proton.',
        'Which charges move with the electric field?',
      ][v],
    draw: drawPlasma,
  },
  {
    id: 'acceleration',
    title: 'Energy in plasma',
    short: 'Acceleration',
    body: 'Reconnection transfers magnetic energy to plasma.',
    detail:
      'Magnetic reconnection heats plasma and launches jets. A passing electron can also radiate an X-ray as an ion deflects it. This is bremsstrahlung. The ion takes up momentum. Its recoil is enlarged and the energies are rounded.',
    refs: [
      fields,
      ['NASA · Magnetic reconnection', 'https://science.nasa.gov/learn/heat/big-ideas/big-idea-3-1/'],
      [
        'NASA · Plasma jets',
        'https://www.nasa.gov/solar-system/studying-magnetic-space-explosions-with-nasa-missions/',
      ],
      ['NASA · X-ray emission', 'https://imagine.gsfc.nasa.gov/science/toolbox/xray_generation_el.html'],
    ],
    variants: ['Reconnect', 'Jets', 'X-rays'],
    caption: [
      'Opposing magnetic fields change how they connect.',
      'Two jets carry energy away from the center.',
      'The electron loses 6 keV to the X-ray.',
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
    body: 'Light arrives in minutes, fast protons next and the plasma cloud days later.',
    duration: 10400,
    detail:
      'A flare releases light. A coronal mass ejection (CME) expels magnetized plasma. Its shock can accelerate protons that follow magnetic field lines. Arrival times vary. Here the clock speeds up after each arrival.',
    refs: [
      ['NASA · Energetic particles', 'https://sdo.gsfc.nasa.gov/mission/spaceweather/radiation.php'],
      ['NOAA · Solar ejecta', 'https://www.swpc.noaa.gov/phenomena/coronal-mass-ejections'],
      ['NASA · Solar storms', 'https://science.nasa.gov/sun/solar-storms-and-flares/'],
      [
        'NASA · Shock waves',
        'https://science.nasa.gov/learn/heat/resource/tracking-high-energy-protons-from-coronal-mass-ejections/',
      ],
    ],
    variants: ['Flare', 'Shock wave', 'At Earth'],
    caption: [
      'Light travels outward from a solar flare.',
      'The moving shock speeds up protons.',
      'Flare light arrives first. Plasma can take days.',
    ],
    before: (t, v) =>
      v === 2
        ? t < 0.26
          ? 'Which reaches Earth first?'
          : t < 0.54
            ? 'Flare light arrives in about eight minutes.'
            : t < 0.74 && 'Fast protons can arrive within tens of minutes.'
        : t < 0.34 && ['Watch the bright spot on the Sun.', 'Find the arc ahead of the plasma.'][v],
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

function photon(c, x, y, length, cycles, angle, phase) {
  photonPacket(c, x, y, angle, length, particleColors.gamma, cycles, phase);
}

function label(c, w, h, text, x, y, color) {
  c.save();
  const size = Math.min(24, Math.max(15, Math.min(w / 30, h / 16)));
  c.font = '600 ' + size + 'px "IBM Plex Sans", sans-serif';
  c.textAlign = 'center';
  c.textBaseline = 'middle';
  const edge = c.measureText(text).width / 2 + 10;
  x = Math.max(edge, Math.min(w - edge, x));
  y = Math.max(size, Math.min(h - size, y));
  c.lineJoin = 'round';
  c.lineWidth = 5;
  c.strokeStyle = '#06111f';
  c.strokeText(text, x, y);
  c.fillStyle = color;
  c.fillText(text, x, y);
  c.restore();
}

function particle(c, x, y, r, color) {
  const proton = color === coral;
  bead(c, x, y, r, proton ? particleColors.proton : particleColors.electron, proton ? 1 : -1);
}

function boundElectron(c, x, y, r) {
  glow(c, x, y, r * 0.28, '#64ceffdf');
  particle(c, x, y, Math.max(7, r * 0.085), blue);
}

const thresholdAngle = -0.19;
const thresholdHit = 0.44;
const threshold = heliumBinding[0];
const thresholdLabel = threshold.toFixed(1) + ' eV';
const electronNmLabel = (nm) => nm.toPrecision(3) + ' nm';

function thresholdScene(t, v) {
  const { incoming } = energyBudget('ionization', v);
  const nm = hcEVnm / incoming;
  const hz = incoming / hEV;
  const frequency = hz < 1e15 ? (hz / 1e12).toFixed(0) + ' THz' : (hz / 1e15).toFixed(2) + ' PHz';
  // A selected event, not a probability of absorption.
  const event = t >= thresholdHit ? heliumTransfer(0, incoming, thresholdAngle) : null;
  return { incoming, frequency, nm, event };
}

function thresholdReading(t, v) {
  const { incoming, frequency, nm, event } = thresholdScene(t, v);
  const photon =
    'Photon energy ' +
    incoming +
    ' eV, frequency ' +
    frequency +
    ', wavelength ' +
    nm.toFixed(1) +
    ' nm. Helium threshold ' +
    thresholdLabel;
  if (!event) return photon + (t >= thresholdHit ? '. Photon passes unchanged' : '');
  return (
    photon +
    '. Electron kinetic energy ' +
    event.kinetic.toFixed(1) +
    ' eV, wavelength ' +
    electronNmLabel(event.electronNm)
  );
}

function drawIonization(c, w, height, t, v) {
  const { incoming, frequency, nm, event } = thresholdScene(t, v);
  const h = Math.min(height, w * 1.04);
  const fs = Math.max(15, Math.min(24, w / 24, h / 17));
  const small = Math.max(14, fs * 0.82);
  const dim = '#b0c9de';
  const white = '#ebf6ff';
  c.save();
  c.translate(0, (height - h) / 2);
  c.textBaseline = 'middle';
  c.lineCap = c.lineJoin = 'round';
  function text(value, x, y, tone, size = fs, align = 'center') {
    c.font = '600 ' + size + 'px "IBM Plex Sans",sans-serif';
    c.textAlign = align;
    c.fillStyle = tone;
    c.fillText(value, x, y);
  }

  // Keep the photon values visible even after absorption. Wavelength
  // and frequency refer to the incoming light in vacuum.
  const header = Math.max(fs * 4.78, h * 0.18);
  const bottom = h - Math.max(fs * 4.05, h * 0.168);
  const tint = v === 2 ? '#c6adff' : mint;
  const panelBottom = header * 0.99;
  text('E = hν = hc/λ', w / 2, header * 0.195, white, fs * 1.22);
  if (!event) highlightReadout(c, w / 2, header * 0.69, w - 4, header * 0.6, tint);
  const values = [
    ['Photon energy', say('', 'E  ') + incoming + ' eV'],
    ['Frequency', say('', 'ν  ') + frequency],
    ['Wavelength', say('', 'λ  ') + nm.toFixed(1) + ' nm'],
  ];
  for (const [index, [name, value]] of values.entries()) {
    const x = (w * (index + 0.5)) / 3;
    text(name, x, header * 0.565, dim, small);
    text(value, x, header * 0.815, event ? dim : tint);
  }
  const room = bottom - header;
  const r = Math.min(w * 0.24, room * 0.455);
  const x = w * 0.45,
    y = header + room * 0.53;
  const a = x - r * 0.21,
    b = y - r * 0.45;
  const packet = Math.min(w * 0.31, room * 0.56);
  // Keep the same travel and wave scales for both photoelectrons. Freeze
  // each packet as it reaches the end of the comparison window.
  const extent = Math.min(
    (w * 0.83 - a) / Math.cos(thresholdAngle),
    (b - header - packet * 0.17) / -Math.sin(thresholdAngle),
  );
  const d = event ? Math.min(extent, (extent * 3.75 * (t - thresholdHit)) / event.electronNm) : 0;
  const drift = event ? (d * 0.085) / Math.hypot(event.px, event.py) : 0;
  const cx = x + (event ? event.px * drift : 0);
  const cy = y + (event ? event.py * drift : 0);
  heliumTarget(c, cx, cy, r, !!event);
  boundElectron(c, cx + r * 0.39, cy + r * 0.37, r);
  text(event ? 'He⁺' : 'He', cx, cy + r * 0.78, gold);
  if (!event) {
    boundElectron(c, a, b, r);
    // Grow the incoming wave within the frame, preserving crest spacing.
    const head =
      t <= thresholdHit
        ? mix(0.21 * w, a, t / thresholdHit)
        : mix(a, 0.95 * w, clamp((t - thresholdHit) / 0.46));
    const length = Math.min(packet, head - w * 0.035);
    const wavelength = (packet * nm) / 195;
    const cycles = length / wavelength;
    const color = v === 2 ? '#bf9bff' : particleColors.gamma;
    photonPacket(c, head, b, 0, length, color, cycles, t * tau * (200 / nm));
    if (v === 2 && t > 0.66) {
      c.save();
      c.globalAlpha = clamp((t - 0.66) / 0.12);
      text('Violet light', w * 0.805, y + fs, color, small);
      c.restore();
    }
    const linkX = head - length / 2;
    if (cycles > 1.8 && wavelength > 10 && room > 9.5 * fs) {
      const left = head - (length + wavelength) / 2;
      const right = left + wavelength;
      const top = b - length * 0.105 - small * 0.64;
      path(c, mint + 'b8', 1.4, [
        [left, top + small * 0.35],
        [left, top],
        [right, top],
        [right, top + small * 0.35],
      ]);
      text('λ', (left + right) / 2, top - small * 0.65, mint, small);
      leader(c, w / 6, panelBottom, left, top, tint, fs);
    } else {
      leader(c, v === 2 ? linkX : w / 6, panelBottom, linkX, b - length * 0.09 - fs * 0.38, tint, fs);
    }
  } else {
    const end = a + d * Math.cos(thresholdAngle),
      ey = b + d * Math.sin(thresholdAngle);
    c.save();
    c.globalAlpha = clamp(1 - (t - thresholdHit) / 0.115);
    glow(c, a, b, r, mint + 'd0');
    c.restore();
    const length = Math.min(d * 1.9, packet);
    path(c, '#67bfff6b', Math.max(1.25, fs * 0.072), [
      [a, b],
      [end, ey],
    ]);
    matterWave(
      c,
      end,
      ey,
      thresholdAngle,
      length,
      particleColors.electron,
      ((d * event.electronNm) / extent) * tau * 5,
      ((length / packet) * 2.24) / event.electronNm,
    );
    particle(c, end, ey, Math.max(7, r * 0.09), blue);
    const ex = w * 0.805;
    c.save();
    c.globalAlpha = clamp((t - thresholdHit) / 0.08);
    const box = 3.72 * fs;
    const mid = y + fs * 1.18;
    highlightReadout(c, ex, mid, Math.min(0.37 * w, 8.7 * fs), box, blue);
    pointTo(c, ex, mid - box / 2, [end, ey, Math.max(7, r * 0.09)], blue, fs);
    text('Electron', ex, y, dim, small);
    text(say('', 'λ = ') + electronNmLabel(event.electronNm) + say(' wave', ''), ex, y + fs * 1.18, blue);
    text(say('Energy ', 'KE = ') + event.kinetic.toFixed(1) + ' eV', ex, y + fs * 2.36, blue);
    c.restore();
  }

  // One calibrated energy axis for all three examples. Never widen the
  // small 25 eV excess. The subtraction below resolves that sliver.
  const pad = w * 0.05;
  const at = (e) => pad + ((w - 2 * pad) * e) / 50;
  const strip = h - bottom;
  const base = bottom + strip * 0.48;
  const bar = fs * 0.53;
  const scale = bottom + strip * 0.14;
  text('0', pad, scale, dim, small, 'left');
  text('Threshold  ' + thresholdLabel, at(threshold), scale, gold, small);
  text('50 eV', w - pad, scale, dim, small, 'right');
  c.save();
  c.beginPath();
  c.roundRect(pad, base - bar / 2, w - 2 * pad, bar, bar / 2);
  c.clip();
  c.fillStyle = '#25364b';
  c.fillRect(pad, base - bar / 2, w - 2 * pad, bar);
  c.fillStyle = event ? blue : mint;
  c.fillRect(pad, base - bar / 2, at(incoming) - pad, bar);
  if (event) {
    c.fillStyle = gold;
    c.fillRect(pad, base - bar / 2, at(threshold) - pad, bar);
  }
  c.restore();
  path(c, gold, 1.5, [
    [at(threshold), base - bar],
    [at(threshold), base + bar],
  ]);
  const y0 = bottom + strip * 0.83;
  if (event) {
    const gap = Math.min(w * 0.32, fs * 8.5);
    text(incoming + ' eV', w / 2 - gap, y0, mint);
    text('−', w / 2 - gap / 2, y0, dim);
    text(thresholdLabel, w / 2, y0, gold);
    text('≈', w / 2 + gap / 2, y0, dim);
    text(event.kinetic.toFixed(1) + ' eV', w / 2 + gap, y0, blue);
  } else {
    const difference = Math.abs(incoming - threshold).toFixed(1);
    text(difference + ' eV ' + (incoming > threshold ? 'above' : 'below') + ' threshold', w / 2, y0, mint);
  }
  c.restore();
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

// A finite patch of hydrogen. The drifting case isolates the field response
// from random motion. Displacements are enlarged for the slow protons.
function drawPlasma(c, w, h, t, v) {
  const r = Math.min(w / 29, h / 22);
  const gas = v === 1,
    current = v === 2;
  if (current) {
    const y = h * 0.185;
    beam(c, mint, 1.5, [
      [w * 0.18, y],
      [w * 0.82, y],
    ]);
    arrow(c, w * 0.82, y, 0, r * 0.58, mint);
    c.save();
    c.globalAlpha = 0.17;
    for (let i = 0; i < 5; i++) {
      const height = h * (0.245 + i * 0.135);
      path(c, mint, 1, [
        [w * 0.07, height],
        [w * 0.93, height],
      ]);
      arrow(c, w * 0.93, height, 0, r * 0.38, mint);
    }
    c.restore();
  }
  if (!gas && !current) {
    glow(c, w * 0.45, h * 0.54, Math.min(w, h) * 0.55, '#2f60b535');
    // Split the otherwise regular array into two independent populations.
    // Elliptical displacements are schematic thermal motions.
    for (let i = 0; i < 16; i++) {
      const [a, b, d] = grain[53 + i];
      const positive = (i + Math.floor(i / 4)) % 2 === 1;
      const col = i % 4;
      const row = Math.floor(i / 4);
      const x = w * (0.16 + col * 0.227 + (a - 0.5) * 0.058);
      const y = h * (0.24 + row * 0.174 + (b - 0.5) * 0.036);
      const color = positive ? coral : blue;
      const size = r * (positive ? 0.97 : 0.8);
      const at = (u) => [
        x + w * (positive ? 0.025 : 0.068) * Math.sin(tau * (u * (positive ? 0.7 : 1.6) + d)),
        y + h * (positive ? 0.018 : 0.034) * Math.sin(tau * (u * (positive ? 1.1 : 2.4) + b)),
      ];
      const position = at(t);
      for (let j = 0; j < 12; j++) {
        c.save();
        c.globalAlpha = (1 - j / 12) * 0.57;
        path(c, color, size * 0.4, [at(t - j / 140), at(t - (j + 1) / 140)]);
        c.restore();
      }
      glow(c, ...position, size * 3.6, color + '79');
      particle(c, ...position, size, color);
    }
    label(c, w, h, '8 free electrons', w / 2, h * 0.09, blue);
    label(c, w, h, '8 protons', w / 2, h * 0.92, coral);
    return;
  }
  for (let i = 0; i < 8; i++) {
    const [a, b] = grain[i];
    const column = 0.17 + (i % 4) * 0.22,
      row = i < 4 ? 0.37 : 0.685;
    if (gas) {
      const x = w * column + r * 0.7 * Math.cos((t + a) * tau);
      const y = h * row + r * Math.cos((t + b) * tau);
      glow(c, x, y, r * 3.2, '#4dacf5cc');
      for (let j = 0; j < 154; j++) {
        const [angle, value] = grain[j + i * 154];
        disc(
          c,
          x + Math.cos(angle * tau) * r * 2.6 * value,
          y + Math.sin(angle * tau) * r * 2.6 * value,
          r * 0.068,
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
      const shift = (t * t - 0.5) * (sign > 0 ? 0.07 : -0.125);
      const px = w * (column + shift),
        py = h * (row + sign * 0.073);
      const head = px + sign * r * (1.45 + t * (sign > 0 ? 0.62 : 1.08));
      c.save();
      c.globalAlpha = clamp(t * 7);
      beam(c, color, 1.35, [
        [px, py],
        [head, py],
      ]);
      arrow(c, head, py, sign > 0 ? 0 : Math.PI, r * 0.41, color);
      c.restore();
      glow(c, px, py, size * 3, color + '66');
      particle(c, px, py, size, color);
    }
  }
  label(c, w, h, current ? 'Electric field' : 'Hydrogen atoms', w / 2, h * 0.09, current ? mint : ivory);
  label(
    c,
    w,
    h,
    current ? 'Conventional current →' : '8 bound electrons',
    w / 2,
    h * 0.91,
    current ? mint : blue,
  );
}

// Two branches of a hyperbola show the field before and after it reconnects.
// Magnetic field arrows and particle trails have separate directions.
function drawAcceleration(c, w, h, t, v) {
  if (v === 2) return drawXray(c, w, h, t);
  const x = w / 2,
    y = h / 2,
    s = Math.min(w / 320, h / 255);
  const phase = v ? 1 : (t - 0.45) * 2;
  const burst = Math.exp(-Math.abs(phase) * 9);
  glow(c, x, y, 0.44 * Math.min(w, h), v ? '#9959e52e' : '#1185e234');
  if (v)
    for (const sign of [-1, 1]) {
      c.save();
      c.translate(x, y);
      c.scale(1, (h * 0.32) / w);
      glow(c, sign * w * 0.2, 0, w * 0.28, '#8d78ff63');
      c.restore();
    }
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
      if (!v) {
        const p = (100 * (sign === 1 ? 1 - t : t) + j * 18) % 100;
        const [a, b] = points[Math.floor(p)];
        glow(c, a, b, 6 * s, color + 'c8');
        disc(c, a, b, 1.48 * s, color);
      }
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
  glow(c, x, y, h * (0.13 + 0.14 * burst), '#a9efffaf');
  glow(c, x, y, h * 0.048, ivory);
  if (v)
    for (const sign of [-1, 1]) {
      const y0 = y - h * 0.175;
      beam(c, mint, 1.7 * s, [
        [x + sign * w * 0.2, y0],
        [x + sign * w * 0.35, y0],
      ]);
      arrow(c, x + sign * w * 0.35, y0, sign > 0 ? 0 : Math.PI, s * 5, mint);
    }
  label(c, w, h, v ? 'Outflow' : 'Magnetic field', x, h * 0.1, mint);
  label(c, w, h, v ? 'Plasma jets' : phase > 0 ? 'Reconnected field' : 'Opposing fields', x, h * 0.9, gold);
}

function drawXray(c, w, h, t) {
  const fs = Math.min(24, Math.max(15, Math.min(w / 30, h / 16)));
  const x = w * 0.5,
    y = h * 0.45,
    s = Math.min(w / 320, h / 255);
  // A positive ion attracts the passing electron, bending its path down.
  const electron = (u) => [x + w * 0.4 * u, y + h * 0.16 * (u + Math.hypot(u, 0.1) - 0.1)];
  const points = Array.from({ length: 81 }, (_, i) => electron(i / 40 - 1));
  const u = t < 0.4 ? t / 0.4 - 1 : (t - 0.4) / 0.6;
  const end = electron(u);
  path(c, '#89c9ff55', 1.4, points);
  beam(c, blue, 1.9 * s, [...points.slice(0, Math.ceil(40 * (1 + u))), end]);
  // One example, with the ion taking the residual momentum. The directions
  // must follow the drawn tangents even when the viewport changes shape.
  const slope = (0.16 * h) / (0.4 * w);
  const direction = (a) => Math.atan(slope * (1 + a / Math.hypot(a, 0.1)));
  const lightAngle = Math.atan(-1.5 * slope);
  const kick = (component) =>
    electronPc(20000) * component(direction(-1)) -
    electronPc(14000) * component(direction(1)) -
    6000 * component(lightAngle);
  const angle = Math.atan2(kick(Math.sin), kick(Math.cos));
  const recoil = Math.max(0, u) * s * 10;
  const ix = x + recoil * Math.cos(angle),
    iy = y + h * 0.16 + recoil * Math.sin(angle);
  glow(c, ix, iy, 62 * s, '#ffd28373');
  particle(c, ix, iy, 17 * s, coral);
  if (u >= 0) {
    const f = u,
      a = x + w * 0.4 * f,
      b = y - h * 0.24 * f;
    const length = Math.min(68 * s, Math.hypot(a - x, b - y));
    path(c, mint + '90', s * 1.4, [
      [x, y],
      [a, b],
    ]);
    if (length > 0) photon(c, a, b, length, (5 * length) / (s * 68), Math.atan2(b - y, a - x), f * tau * 4);
    packetLabel(c, w, w * 0.81, h * 0.1, ['6 keV X-ray'], mint, fs, [
      a - length * 0.36,
      b + length * 0.14,
      length * 0.08,
    ]);
  }
  glow(c, ...end, 35 * s, blue);
  particle(c, ...end, 10 * s, blue);
  label(c, w, h, 'Bremsstrahlung', w * 0.31, h * 0.1, ivory);
  packetLabel(
    c,
    w,
    u < 0 ? w * 0.2 : w * 0.81,
    u < 0 ? h * 0.29 : h * 0.9,
    [(u < 0 ? '20 keV ' : '≈14 keV ') + say('electron', 'e⁻')],
    blue,
    fs,
    [...end, 10 * s],
  );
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
      photon(c, ...head, s * 56, 4, Math.atan2(dy, dx), t * tau * 6);
    }
    label(c, w, h, 'Flare', x, h * 0.105, gold);
    label(c, w, h, 'Photons', w * 0.8, h * 0.88, mint);
  } else if (v === 1) {
    const front = mix(w * 0.58, w * 0.8, t);
    const edge = (u) => front - 0.12 * w * u * u;
    const height = h * 0.32;
    c.save();
    c.translate(front, y);
    c.scale(1, height / (w * 0.31));
    glow(c, -w * 0.135, 0, w * 0.24, '#4859cd5d');
    c.restore();
    for (let i = 0; i < 6; i++) {
      const line = Array.from({ length: 62 }, (_, j) => {
        const a = (j / 61 - 0.5) * 2.3;
        const d = 0.12 + 0.018 * i;
        return [front - w * 0.23 + w * d * Math.cos(a), y + height * (0.6 + i * 0.07) * Math.sin(a)];
      });
      path(c, blue + '45', s * 1.5, line);
    }
    for (let i = 0; i < 880; i++) {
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
    label(c, w, h, 'CME plasma', w * 0.36, h * 0.1, ivory);
    label(c, w, h, 'Shock', w * 0.78, h * 0.1, gold);
    label(c, w, h, 'Protons', w * 0.81, h * 0.89, coral);
  } else {
    const earth = w * 0.88,
      radius = Math.min(w * 0.062, h * 0.1);
    const { light, proton, plasma } = arrival(t);
    const dest = earth - radius;
    const p = (u) => [mix(start, dest, u), y + h * 0.215 * Math.sin(Math.PI * u)];
    const arc = Array.from({ length: 81 }, (_, i) => p(i / 80));
    path(c, coral + '55', s * 1.6, arc);
    beam(c, coral, 1.45 * s, [...arc.slice(0, Math.ceil(80 * proton)), p(proton)]);
    const end = mix(start, dest, light);
    path(c, mint, 1.4 * s, [
      [start, y],
      [end, y],
    ]);
    if (light < 1 && light > 0)
      photon(
        c,
        end,
        y,
        Math.min(end - start, s * 43),
        3 * Math.min(1, (end - start) / (43 * s)),
        0,
        light * tau * 3,
      );
    const front = mix(start, dest, plasma);
    c.save();
    c.globalAlpha = clamp(plasma * 14);
    const edge = (u) => front - (front - start) * 0.19 * u * u;
    for (let i = 0; i < 430; i++) {
      const [a, b, d] = grain[i];
      const u = 2 * a - 1;
      const px = mix(start, edge(u), 0.93 - 0.44 * b * b);
      disc(c, px, y + h * 0.094 * u, s * (0.45 + d), i % 2 ? '#ffa978ce' : '#89c9ffa8');
    }
    beam(
      c,
      gold,
      s * 1.4,
      Array.from({ length: 41 }, (_, i) => [edge(i / 20 - 1), y + h * 0.117 * (i / 20 - 1)]),
    );
    c.restore();
    earthDisk(c, earth, y, radius);
    particle(c, ...p(proton), 6.7 * s, coral);
    const pulse = arrivalTimes.map((time) => Math.max(0, 1 - Math.abs(t - time) / 0.08));
    for (const [i, amount] of pulse.entries())
      if (amount > 0) {
        c.save();
        c.globalAlpha = amount;
        glow(c, dest, y, radius * 2.1, [mint, coral, gold][i]);
        c.restore();
      }
    label(c, w, h, 'Earth', earth, h * 0.34, ivory);
    label(c, w, h, 'Light · 8 min 19 s', w * 0.51, h * 0.1, light === 1 ? mint : ivory);
    label(c, w, h, 'Proton · 25 min', w * 0.6, h * 0.87, proton === 1 ? coral : ivory);
    label(c, w, h, 'CME · 2 days', w * 0.56, h * 0.32, plasma === 1 ? gold : ivory);
  }
}

// One Earth-directed event. Piecewise interpolation keeps each arrival
// readable. Travel times are illustrative and this clock is shared by
// every trajectory. Later intervals are deliberately compressed.
const arrivalTimes = [0.26, 0.54, 0.86];
const protonTime = 25 * 60;
const cmeTime = 2 * 24 * 3600;
export function arrival(t) {
  const [l, p, c] = arrivalTimes;
  const seconds =
    t < l
      ? (lightSeconds * t) / l
      : t < p
        ? mix(lightSeconds, protonTime, (t - l) / (p - l))
        : mix(protonTime, cmeTime, (t - p) / (c - p));
  return {
    light: clamp(seconds / lightSeconds),
    proton: clamp(seconds / protonTime),
    plasma: clamp(seconds / cmeTime),
  };
}
