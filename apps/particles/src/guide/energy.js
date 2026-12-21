// These are conditional outcomes, never interaction probabilities.
// The summary bars round atomic energies to tenths of an eV.
import { compton, pair, photoelectric, electronRestKeV } from '../photon.js';
import { hcEVnm } from './photon-field.js';
const heliumEV = [25, 50, 3];
// NIST He I and He II ground states. Only round when labeling the picture.
export const heliumBinding = Object.freeze([24.587387, 54.41776]);
export const electronPc = (kineticEV) => Math.sqrt(kineticEV * (kineticEV + 2000 * electronRestKeV));
export const electronWavelengthNm = (kineticEV) => hcEVnm / electronPc(kineticEV);

// One example in the initial target's rest frame. Incoming light travels
// along +x. For capture both free-particle directions reverse. Momenta
// here are in eV/c. The helium recoil is nonrelativistic, M ≈ 4 u.
export function heliumTransfer(stage, photon, angle, capture = false) {
  const binding = heliumBinding[stage];
  if (!(photon > binding)) return null;
  const initial = photon;
  let kinetic = initial - binding;
  let px, py, recoil;
  for (let i = 0; i < 4; i++) {
    const p = electronPc(kinetic);
    px = photon - p * Math.cos(angle);
    py = -p * Math.sin(angle);
    recoil = (px * px + py * py) / (2 * 4 * 931494103.72);
    if (capture) photon = initial - recoil;
    else {
      kinetic = initial - binding - recoil;
      if (kinetic <= 0) return null;
    }
  }
  return {
    binding,
    photon,
    kinetic,
    recoil,
    px,
    py,
    photonNm: hcEVnm / photon,
    electronNm: electronWavelengthNm(kinetic),
  };
}
export const hydrogenEV = [10.2, 15, 4];
const photonKeV = 2000;
export const scattering = compton(photonKeV, 42);
const ejection = photoelectric(photonKeV);
const conversion = pair(photonKeV);

export function energyBudget(id, v) {
  if (id === 'interactions') {
    const portions = [
      [
        ['Vacancy', ejection.bindingKeV],
        ['Electron', ejection.electronKeV],
      ],
      [
        ['Photon', scattering.photonKeV],
        ['Electron', scattering.electronKeV],
      ],
      [
        ['Rest energy', conversion.restKeV],
        ['Kinetic energy', conversion.kineticKeV],
      ],
    ][v];
    return { unit: 'keV', incoming: photonKeV, portions };
  }
  if (id !== 'ionization' && id !== 'ultraviolet') throw new RangeError('No energy budget for ' + id);
  const helium = id === 'ionization';
  const incoming = (helium ? heliumEV : hydrogenEV)[v];
  const threshold = helium ? Number(heliumBinding[0].toFixed(1)) : 13.6;
  const portions =
    v === 2
      ? [['Photon passes', incoming]]
      : incoming < threshold
        ? [['Excitation', incoming]]
        : [
            ['Ionization', threshold],
            ['Electron', incoming - threshold],
          ];
  return { unit: 'eV', incoming, portions };
}

const tones = {
  Photon: '#88f7d5',
  Electron: '#89c9ff',
  'Rest energy': '#c4abff',
  'Kinetic energy': '#88f7d5',
};
function amount(value, unit) {
  const decimals = unit === 'eV' ? 1 : 2;
  return Number(value.toFixed(decimals)) + ' ' + unit;
}
export function describeBudget(id, v) {
  const { incoming, unit, portions } = energyBudget(id, v);
  return (
    amount(incoming, unit) +
    ' in. ' +
    portions.map(([name, value]) => name + ' ' + amount(value, unit)).join(', ') +
    '.'
  );
}

// Keep the same ruler across the collision. The incoming photon occupies
// the full span before the energy is partitioned. Never widen a small share.
export function withBudget(id, draw, hit) {
  return (c, w, h, t, v) => {
    const size = Math.max(16, Math.min(23, w / 29, h / 18));
    const strip = Math.max(size * 3.5, h * 0.16);
    draw(c, w, h - strip, t, v);
    const { unit, incoming, portions } = energyBudget(id, v);
    const parts = t < hit ? [['Photon', incoming]] : portions;
    const start = 0.065 * w,
      span = 0.87 * w,
      y = h - strip * 0.85;
    c.save();
    c.font = '600 ' + size + 'px "IBM Plex Sans", sans-serif';
    c.textBaseline = 'middle';
    const twoLines =
      parts.length === 2 &&
      parts.some(([name, value]) => c.measureText(name + ' ' + amount(value, unit)).width > span / 2 - 4);
    const barHeight = size * 0.44;
    c.save();
    c.beginPath();
    c.roundRect(start, y, span, barHeight, barHeight / 2);
    c.clip();
    let x = start;
    for (const [name, value] of parts) {
      const width = (span * value) / incoming;
      c.fillStyle = tones[name] ?? (name === 'Photon passes' ? '#88f7d5' : '#ffd283');
      c.fillRect(x, y, width, barHeight);
      if (name === 'Rest energy') {
        // Electron and positron have equal mass. Mark their equal shares.
        c.fillStyle = '#0e1928';
        c.fillRect(x + width / 2 - 1, y, 2, barHeight);
      }
      x += width;
    }
    c.restore();
    for (const [i, [name, value]] of parts.entries()) {
      c.fillStyle = tones[name] ?? (name === 'Photon passes' ? '#88f7d5' : '#ffd283');
      c.textAlign = parts.length === 1 ? 'center' : i ? 'right' : 'left';
      const labelX = parts.length === 1 ? w / 2 : i ? w - start : start;
      const text = name + ' ' + amount(value, unit);
      if (twoLines) {
        c.fillText(name, labelX, y + size * 1.15);
        c.fillText(amount(value, unit), labelX, y + size * 2.3);
      } else c.fillText(text, labelX, y + size * 1.55);
    }
    c.restore();
  };
}
