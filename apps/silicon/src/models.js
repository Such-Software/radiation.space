import { sweepSources, response } from '../../particles/src/sweep.js';
import { deposits } from './deposits.js';
import { attenuation, attenuationSources, energies } from '../../particles/src/attenuation.js';
import { signal, signalSources } from '../../particles/src/signal.js';
import { damage, damageSources } from '../../particles/src/damage.js';
import { power, powerSources } from '../../particles/src/power.js';
const thickness = ['Silicon thickness', 'µm', 300, 50, 1000, 10];
const pct = (x) => (x === 1 ? '≈100%' : x > 0.99995 ? '>99.995%' : Number((x * 100).toPrecision(4)) + '%');
export const num = (x) => Number(x.toPrecision(4)).toLocaleString('en-US', { maximumSignificantDigits: 4 });
function length(um) {
  const [scale, unit] =
    um < 0.001
      ? [1e6, 'pm']
      : um < 1
        ? [1e3, 'nm']
        : um < 1e3
          ? [1, 'µm']
          : um < 1e6
            ? [0.001, 'mm']
            : [1e-6, 'm'];
  return Number((um * scale).toPrecision(3)) + ' ' + unit;
}
export const modes = {
  deposits,
  sweep: {
    question: 'What crosses the wafer?',
    controls: { thicknessUm: thickness },
    calculate: (p) => response(p.t ?? 0, p.thicknessUm),
    readings: (r) => [
      ['Wavelength', length(1.239841984 / r.energyEv)],
      ['interaction' in r ? 'Mean free path' : 'Absorption length', length(1 / r.alphaPerUm)],
    ],
    note: 'Green shows transmission.',
    limits:
      'Bare silicon, normal incidence. After one absorption length, 37% of the internal beam remains. From 1 keV we count scattering too.',
    sources: sweepSources.map(([, url], i) => ({
      label: [
        'Franta optical data',
        'Henke 1993 scattering factors',
        'CXRO tables (archived)',
        'Internal reflections',
        'NIST attenuation',
        'Silicon density',
        'Attenuation law',
      ][i],
      url,
    })),
  },
  beam: {
    question: 'How many photons interact?',
    controls: { energyKeV: ['Photon energy', 'keV', 20, energies], thicknessUm: thickness },
    calculate: (p) => attenuation(p.energyKeV, p.thicknessUm),
    readings: (r) => [
      ['Interact', pct(r.interaction)],
      ['Pass unchanged', pct(r.transmission)],
    ],
    note: 'Scattered photons can escape.',
    limits:
      'Gold marks the first interaction, including elastic scattering. At 128 paths, rare outcomes can disappear from the drawing. Percentages follow exponential attenuation at normal incidence.',
    sources: attenuationSources,
  },
  pulse: {
    question: 'When does charge arrive?',
    controls: {
      depositKeV: ['Ionizing deposit', 'keV', 36, 1, 1000, 1],
      thicknessUm: thickness,
      depthPct: ['Depth from anode', '%', 50, 0, 100, 1],
    },
    calculate: (p) => signal(p.depositKeV, p.thicknessUm, p.depthPct / 100),
    readings: (r) => [
      ['Electron-hole pairs, average', num(r.pairs)],
      ['Final charge, femtocoulombs', num(r.chargeFc) + ' fC'],
    ],
    note: 'Moving charges induce a signal before collection.',
    limits:
      'We assume fully depleted silicon at 300 K and 1 kV/cm. Both carriers induce charge. Collection is complete. We omit diffusion, trapping and electronics.',
    sources: signalSources,
  },
  damage: {
    question: 'How many atoms get knocked loose?',
    controls: { energyEv: ['Damage energy', 'eV', 205, 0, 512.5, 0.25] },
    calculate: (p) => damage(p.energyEv),
    readings: (r) => [
      ['At selected energy', num(r.displacements)],
      ['Threshold', r.thresholdEv + ' eV'],
    ],
    note: 'Some displaced atoms return to their sites.',
    limits:
      'The NRT model uses recoil energy after electronic losses. Thresholds vary with direction. The estimate can be fractional and cannot predict surviving defects.',
    sources: damageSources,
  },
  power: {
    question: 'Where does the energy go?',
    controls: {
      activityMBq: ['Activity, million decays/second', 'MBq', 1, 1, 100, 1],
      meanKeV: ['Energy per decay', 'keV', 100, 10, 1000, 10],
      efficiencyPct: ['Net efficiency', '%', 5, 0, 100, 1],
    },
    calculate: (p) => power(p.activityMBq * 1e6, p.meanKeV, p.efficiencyPct),
    readings: (r) => [
      ['Particle power, nanowatts', num(r.radiantW * 1e9) + ' nW'],
      ['Electric power, nanowatts', num(r.electricW * 1e9) + ' nW'],
    ],
    note: 'Efficiency is assumed. Try doubling activity.',
    limits:
      'We multiply activity by mean energy per decay excluding neutrinos. Net efficiency includes escape and conversion losses. Activity stays constant. We do not predict lifetime.',
    sources: powerSources,
  },
};
export function inputs(mode, query) {
  const params = {};
  for (const [key, [, , initial, min, max, step]] of Object.entries(modes[mode].controls)) {
    const raw = query.get(key),
      n = Number(raw);
    params[key] =
      raw?.trim() &&
      Number.isFinite(n) &&
      (Array.isArray(min) ? min.includes(n) : n >= min && n <= max && Number.isInteger((n - min) / step))
        ? n
        : initial;
  }
  return params;
}
// Shuffle equal-probability intervals once so adjacent rows do not suggest correlated depths.
const quantiles = Array.from({ length: 128 }, (_, i) => (i + 0.5) / 128);
let seed = 143;
for (let i = 127; i > 0; i--) {
  seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
  const j = Math.floor((seed / 4294967296) * (i + 1));
  [quantiles[i], quantiles[j]] = [quantiles[j], quantiles[i]];
}
export function depths(meanFreePathUm) {
  return quantiles.map((q) => -meanFreePathUm * Math.log1p(-q));
}

// Conditional median of the first interaction in the finite layer. The deposit
// is a separate full-energy hypothesis, never an outcome of attenuation alone.
export function fullDeposit({ energyKeV, thicknessUm }) {
  const { meanFreePathUm, interaction } = attenuation(energyKeV, thicknessUm);
  const depthUm = -meanFreePathUm * Math.log1p(-interaction / 2);
  return { depositKeV: energyKeV, thicknessUm, depthPct: Math.round((100 * depthUm) / thicknessUm) };
}
