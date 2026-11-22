/**
 * NOAA space weather scales: the one copy of the S, R and G thresholds and of the GOES X-ray class
 * decades, for charts (reference lines, Kp bar colors) and for the ingest job (storm episodes over
 * backfilled ranges, where no SWPC scales record exists). Source: NOAA Space Weather Scales
 * [ref:swpc_scales].
 *
 * Each scale is tied to the one measured channel it applies to, in that channel's units:
 *
 *   S  the GOES >=10 MeV integral proton flux, in pfu (protons cm-2 s-1 sr-1)
 *   R  the GOES 0.1 to 0.8 nm X-ray flux, in W m-2 (the long channel, as on the GOES-R scale)
 *   G  the planetary K index, Kp
 *
 * A level's `min` is the lowest value at that level; a value below the first level is level 0.
 * No dependencies and no DOM, so the explorers and services/ingest import the same file.
 */

/**
 * Solar radiation storms, from the >=10 MeV integral proton flux [ref:swpc_scales]:
 * S1 10 pfu, S2 100, S3 1e3, S4 1e4, S5 1e5.
 */
export const S_SCALE = Object.freeze({
  scale: 'S',
  name: 'Solar radiation storm',
  channel: 'ge10',
  quantity: '>=10 MeV integral proton flux',
  unit: 'pfu',
  units: 'cm-2 s-1 sr-1',
  levels: Object.freeze([
    Object.freeze({ level: 1, word: 'minor', min: 10 }),
    Object.freeze({ level: 2, word: 'moderate', min: 1e2 }),
    Object.freeze({ level: 3, word: 'strong', min: 1e3 }),
    Object.freeze({ level: 4, word: 'severe', min: 1e4 }),
    Object.freeze({ level: 5, word: 'extreme', min: 1e5 }),
  ]),
});

/**
 * Radio blackouts, from the peak 0.1 to 0.8 nm X-ray flux [ref:swpc_scales]:
 * R1 M1 (1e-5 W m-2), R2 M5, R3 X1, R4 X10, R5 X20.
 */
export const R_SCALE = Object.freeze({
  scale: 'R',
  name: 'Radio blackout',
  channel: 'long',
  quantity: '0.1 to 0.8 nm X-ray flux',
  unit: 'W m-2',
  units: 'W m-2',
  levels: Object.freeze([
    Object.freeze({ level: 1, word: 'minor', min: 1e-5, class: 'M1' }),
    Object.freeze({ level: 2, word: 'moderate', min: 5e-5, class: 'M5' }),
    Object.freeze({ level: 3, word: 'strong', min: 1e-4, class: 'X1' }),
    Object.freeze({ level: 4, word: 'severe', min: 1e-3, class: 'X10' }),
    Object.freeze({ level: 5, word: 'extreme', min: 2e-3, class: 'X20' }),
  ]),
});

/**
 * Geomagnetic storms, from Kp [ref:swpc_scales]: G1 to G5 at Kp 5, 6, 7, 8 and 9, with G4
 * "including a 9-". Kp is reported in thirds; each level is read as spanning its integer from minus
 * to plus (5- is 4.67), except that 9- stays in G4 as the scale says. So G1 from 4.67, G2 from
 * 5.67, G3 from 6.67, G4 from 7.67 and G5 from 9.00. `kp` is the integer the NOAA table names.
 * Whether SWPC itself counts 5- as G1 is checked against our recorded SWPC levels
 * (services/ingest/test/storms.test.js) before any G is derived from Kp for publication.
 */
const THIRD = 1 / 3;
export const G_SCALE = Object.freeze({
  scale: 'G',
  name: 'Geomagnetic storm',
  channel: 'kp',
  quantity: 'planetary K index',
  unit: 'Kp',
  units: '1',
  // Kp arrives rounded to two decimals (4.67 for 5-); compare with a margin below each third.
  tolerance: 0.005,
  levels: Object.freeze([
    Object.freeze({ level: 1, word: 'minor', min: 5 - THIRD, kp: 5 }),
    Object.freeze({ level: 2, word: 'moderate', min: 6 - THIRD, kp: 6 }),
    Object.freeze({ level: 3, word: 'strong', min: 7 - THIRD, kp: 7 }),
    Object.freeze({ level: 4, word: 'severe', min: 8 - THIRD, kp: 8 }),
    Object.freeze({ level: 5, word: 'extreme', min: 9, kp: 9 }),
  ]),
});

export const SCALES = Object.freeze({ S: S_SCALE, R: R_SCALE, G: G_SCALE });

/**
 * GOES X-ray flare classes: decades of the 0.1 to 0.8 nm flux from A at 1e-8 W m-2 to X at 1e-4
 * [ref:swpc_scales].
 */
export const XRAY_CLASSES = Object.freeze([
  Object.freeze({ letter: 'A', min: 1e-8 }),
  Object.freeze({ letter: 'B', min: 1e-7 }),
  Object.freeze({ letter: 'C', min: 1e-6 }),
  Object.freeze({ letter: 'M', min: 1e-5 }),
  Object.freeze({ letter: 'X', min: 1e-4 }),
]);

/**
 * The level (0 to 5) of a measured value on a scale ('S', 'R', 'G' or a scale object); null when
 * the value is missing or not a finite number.
 */
export function levelOf(scale, value) {
  const s = typeof scale === 'string' ? SCALES[scale] : scale;
  if (!s) throw new Error(`unknown scale ${scale}`);
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const tol = s.tolerance || 0;
  let level = 0;
  for (const l of s.levels) if (value >= l.min - tol) level = l.level;
  return level;
}

/** The level entry of a scale ({ level, word, min, ... }), or null for level 0. */
export function levelInfo(scale, level) {
  const s = typeof scale === 'string' ? SCALES[scale] : scale;
  return (s && s.levels.find((l) => l.level === level)) || null;
}
