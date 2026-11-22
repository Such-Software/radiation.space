/**
 * How a mission is judged: shares of the career limit in words, wide bands, three stars and a
 * score for bragging.
 *
 * The career limit is NASA-STD-3001 Vol. 1 Rev. C, 4.8.2 [V1 4030]: effective dose below 600 mSv
 * [ref:nasa_std_3001]. The game's dose is dose equivalent at 5 g/cm² body depth, standing in for
 * effective dose (decision D16), and the model is good to a factor of 2 to 3, so a band is an
 * estimate, not a verdict.
 */
import { CAREER_MSV } from '../data.js';
import { setting } from '../settings.js';

/** Two significant figures, as every model number is shown. */
export function sig2(x) {
  if (!Number.isFinite(x) || x === 0) return 0;
  const p = Math.pow(10, Math.floor(Math.log10(Math.abs(x))) - 1);
  return Math.round(x / p) * p;
}
/** "290", "12", "0.8": two significant figures, no trailing noise. */
export function fmt2(x) {
  const v = sig2(x);
  if (v === 0) return '0';
  if (Math.abs(v) >= 100) return String(Math.round(v));
  if (Math.abs(v) >= 10) return String(Math.round(v));
  return String(Number(v.toPrecision(2)));
}

/** A share of the career limit in words. */
export function shareWords(mSv, limit = CAREER_MSV) {
  const f = mSv / limit;
  if (f < 0.25) return 'under a quarter of a career limit';
  if (f < 0.29) return 'about a quarter of a career limit';
  if (f < 0.4) return 'about a third of a career limit';
  if (f < 0.58) return 'about half a career limit';
  if (f < 0.71) return 'about two thirds of a career limit';
  if (f < 0.86) return 'about three quarters of a career limit';
  if (f < 1) return 'close to the career limit';
  return 'over the career limit';
}

export const BANDS = [
  { key: 'well', name: 'Well within', max: 1 / 3 },
  { key: 'within', name: 'Within', max: 2 / 3 },
  { key: 'near', name: 'Near the limit', max: 1 },
  { key: 'over', name: 'Over', max: Infinity },
];
/** The band of a crew dose. */
export const band = (mSv, limit = CAREER_MSV) => BANDS.find((b) => mSv / limit < b.max);

/**
 * The three stars.
 *  1. crew under the career limit;
 *  2. the shelter met NASA's guideline (Rev. C Table 4.8-4) at the peak of every full storm, or,
 *     with no full storm, could have met it with the panels carried;
 *  3. a clean aerocapture.
 * @returns {boolean[]}
 */
export function stars({ crewMSv, checks, canReach, cleanCapture }) {
  return [crewMSv < CAREER_MSV, checks.length ? checks.every((c) => c.ok) : !!canReach, !!cleanCapture];
}
export const starMask = (s) => s.reduce((m, on, i) => m | (on ? 1 << i : 0), 0);
export const starsFromMask = (m) => [0, 1, 2].map((i) => !!(m & (1 << i)));

/** The mission score (game): see the score setting for the formula. */
export function score({ crewMSv, wall, dv, science = 0, fuel = 0, starCount = 0 }) {
  const w = setting('score');
  const dose = Math.round(w.base * Math.max(0, 1 - crewMSv / CAREER_MSV));
  return Math.max(
    0,
    Math.round(
      dose - w.wall * wall - w.dv * Math.max(0, dv - w.dvFree) + science + w.fuel * fuel + w.star * starCount,
    ),
  );
}
