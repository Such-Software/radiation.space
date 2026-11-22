// NOAA Space Weather Scales: the one copy of the S, R and G thresholds and the X-ray flare class
// decades, for chart reference lines, level colors, the live strip and the ingest job's storm
// index [ref:swpc_scales]. Each scale is tied to the one channel it is defined on: S to the GOES
// >=10 MeV integral proton flux, R and the flare classes to the GOES 0.1 to 0.8 nm X-ray flux, G to
// the planetary K index. Applying a level to any other quantity is wrong, so a reference line
// carries the channel it belongs to.

const NAMES = ['Minor', 'Moderate', 'Strong', 'Severe', 'Extreme'];

const scale = (key, def, mins, extra = []) => ({
  ...def,
  levels: mins.map((min, i) => ({
    level: i + 1,
    name: key + (i + 1),
    label: NAMES[i],
    min,
    ...extra[i],
  })),
});

/**
 * Solar radiation storms: the >=10 MeV integral proton flux (5-minute average) at or above 10,
 * 10², 10³, 10⁴ and 10⁵ pfu, where 1 pfu is 1 particle cm⁻² s⁻¹ sr⁻¹ [ref:swpc_scales].
 */
export const S = scale(
  'S',
  {
    scale: 'S',
    title: 'Solar radiation storms',
    channel: 'ge10',
    quantity: 'GOES ≥10 MeV integral proton flux',
    unit: 'pfu',
    unitLong: 'cm⁻² s⁻¹ sr⁻¹',
  },
  [10, 1e2, 1e3, 1e4, 1e5],
);

/**
 * Radio blackouts: the peak 0.1 to 0.8 nm X-ray flux at or above M1, M5, X1, X10 and X20, that is
 * 1e-5, 5e-5, 1e-4, 1e-3 and 2e-3 W m⁻² [ref:swpc_scales].
 */
export const R = scale(
  'R',
  {
    scale: 'R',
    title: 'Radio blackouts',
    channel: 'long',
    quantity: 'GOES X-ray flux, 0.1 to 0.8 nm',
    unit: 'W m⁻²',
    unitLong: 'W m⁻²',
  },
  [1e-5, 5e-5, 1e-4, 1e-3, 2e-3],
  [{ flare: 'M1' }, { flare: 'M5' }, { flare: 'X1' }, { flare: 'X10' }, { flare: 'X20' }],
);

/**
 * Geomagnetic storms: Kp of 5, 6, 7, 8 and 9 [ref:swpc_scales]; the scale counts "Kp = 8, including
 * a 9-" as G4, so G5 starts at 9. Kp comes in thirds (4.67 is "5-"). These thresholds read the
 * table literally, so 5- is below G1; whether SWPC counts 5- as G1 is checked against its own
 * recorded G levels by the ingest job's storm index before any derived G is published.
 */
export const G = scale(
  'G',
  {
    scale: 'G',
    title: 'Geomagnetic storms',
    channel: 'kp',
    quantity: 'planetary K index',
    unit: '',
    unitLong: '',
  },
  [5, 6, 7, 8, 9],
);

/**
 * X-ray flare classes A, B, C, M and X: decades of the 0.1 to 0.8 nm flux from 1e-8 W m⁻²
 * [ref:swpc_scales]. The number after the letter is the flux in units of the class's floor.
 */
export const XRAY_CLASSES = {
  channel: 'long',
  unit: 'W m⁻²',
  classes: ['A', 'B', 'C', 'M', 'X'].map((letter, i) => ({ letter, min: 10 ** (i - 8) })),
};

export const SCALES = { S, R, G };

/** Level 0 (below level 1) to 5 of a value on a scale; 0 for a missing value. */
export function levelOf(scaleDef, value) {
  if (value == null || !Number.isFinite(value)) return 0;
  let n = 0;
  for (const l of scaleDef.levels) if (value >= l.min) n = l.level;
  return n;
}

export const sLevel = (pfu) => levelOf(S, pfu);
export const rLevel = (flux) => levelOf(R, flux);
export const gLevel = (kp) => levelOf(G, kp);

/**
 * Flare class of a 0.1 to 0.8 nm flux in W m⁻²: "B2.5", "M1.0", "X13.4". Below A1.0 it is still
 * written as A; null for a missing or non-positive flux.
 */
export function xrayClass(flux) {
  if (!(flux > 0)) return null;
  const letters = XRAY_CLASSES.classes.map((c) => c.letter);
  let k = Math.floor(Math.log10(flux)) + 8;
  k = Math.max(0, Math.min(4, k));
  const m = flux / 10 ** (k - 8);
  return letters[k] + (m >= 9.95 && k < 4 ? '9.9' : m.toFixed(1));
}

/**
 * Chart reference lines for a scale, tied to the chart series that carries its channel, so a line
 * hides with its series: refLines(S, 'ge10') is [{ y: 10, label: 'S1', series: 'ge10' }, ...].
 */
export function refLines(scaleDef, series, { from = 1 } = {}) {
  return scaleDef.levels
    .filter((l) => l.level >= from)
    .map((l) => ({ y: l.min, label: l.name, series, level: l.level }));
}

/**
 * Flare class labels for an X-ray chart's right edge, tied to its 0.1 to 0.8 nm series: drawn as
 * labels at each class floor, not as lines.
 */
export const classLabels = (series) =>
  XRAY_CLASSES.classes.map((c) => ({ y: c.min, label: c.letter, series, line: false }));
