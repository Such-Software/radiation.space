import { siliconOptics, opticalRange, opticalSources } from './optics.js';
import { attenuationSources } from './attenuation.js';
// NIST SRD 126, Table 3, silicon. Energies in eV and total mass attenuation
// coefficients in cm²/g. The duplicate energy gives the limits at the K edge.
const points = [
  [1000, 1570],
  [1500, 535.5],
  [1838.9, 309.2],
  [1838.9, 3192],
  [2000, 2777],
  [3000, 978.4],
  [4000, 452.9],
  [5000, 245],
  [6000, 147],
  [8000, 64.68],
  [10000, 33.89],
  [15000, 10.34],
  [20000, 4.464],
  [30000, 1.436],
  [40000, 0.7012],
  [50000, 0.4385],
  [60000, 0.3207],
  [80000, 0.2228],
  [100000, 0.1835],
  [150000, 0.1448],
  [200000, 0.1275],
  [300000, 0.1082],
  [400000, 0.09614],
  [500000, 0.08748],
  [600000, 0.08077],
  [800000, 0.07082],
  [1e6, 0.06361],
  [1.25e6, 0.05688],
  [1.5e6, 0.05183],
  [2e6, 0.0448],
  [3e6, 0.03678],
  [4e6, 0.0324],
  [5e6, 0.02967],
  [6e6, 0.02788],
  [8e6, 0.02574],
  [1e7, 0.02462],
];
export const sweepSources = [...opticalSources, ...attenuationSources.map(({ label, url }) => [label, url])];
export function xrayResponse(energyEv, thicknessUm) {
  if (!(energyEv >= 1000 && energyEv <= 1e7 && thicknessUm > 0 && Number.isFinite(thicknessUm)))
    throw new RangeError('Expected 1 keV to 10 MeV and a positive thickness.');
  const i = points.findLastIndex(([e]) => energyEv >= e);
  const [a, m] = points[i];
  const [b, n] = points[i + 1] ?? points[i];
  const muMass = energyEv === a ? m : m * (n / m) ** (Math.log(energyEv / a) / Math.log(b / a));
  const alphaPerUm = (muMass * 2.33) / 10000,
    depth = alphaPerUm * thicknessUm;
  return {
    energyEv,
    thicknessUm,
    muMass,
    alphaPerUm,
    interaction: -Math.expm1(-depth),
    transmitted: Math.exp(-depth),
  };
}

// Give the optical bands room, otherwise the entire visible spectrum
// occupies less than 4% of the slider. No interpolation between models.
const knots = [
  [0, 0.1],
  [0.2, 1],
  [0.36, 3.1],
  [0.44, 6],
  [0.56, opticalRange[1]],
  [0.68, 10000],
  [0.84, 1e5],
  [1, 1e7],
];
export function energyAt(t) {
  const i = knots.findLastIndex(([u]) => t >= u);
  const [a, e] = knots[i],
    [b, f] = knots[i + 1] ?? knots[i];
  return t === a ? e : Math.min(f, e * (f / e) ** ((t - a) / (b - a)));
}
export function response(t, thicknessUm = 300) {
  const energyEv = energyAt(t);
  return t < 0.56 ? siliconOptics(energyEv, thicknessUm) : xrayResponse(energyEv, thicknessUm);
}
export const fmtEnergy = (e) =>
  e >= 1e6
    ? Number((e / 1e6).toPrecision(3)) + ' MeV'
    : e >= 1000
      ? Number((e / 1000).toPrecision(3)) + ' keV'
      : Number(e.toPrecision(3)) + ' eV';
export const percent = (f) =>
  f < 0.0001 ? '<0.01%' : f > 0.9999 ? '>99.99%' : Number((100 * f).toFixed(2)) + '%';
export function shares(r) {
  return 'interaction' in r
    ? [
        ['Interact', r.interaction, '#ffd079'],
        ['Unchanged', r.transmitted, '#73f6d2'],
      ]
    : [
        ['Reflect', r.reflected, '#a6bbff'],
        ['Absorb', r.absorbed, '#ffd079'],
        ['Transmit', r.transmitted, '#73f6d2'],
      ];
}
export function spoken(r) {
  return [fmtEnergy(r.energyEv), ...shares(r).map(([k, v]) => k + ' ' + percent(v))].join(', ');
}
