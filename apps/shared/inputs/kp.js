/**
 * Kp for the geomagnetic cutoff, from SWPC's measurements.
 *
 * The model shifts every cutoff by 0.75 degrees of invariant latitude per Kp step, the upper
 * bound "as much as approximately three quarters of a degree" of [ref:shea_smart_2015] taken as
 * the shift, so Kp is a live input for any Earth orbit. Sources, in order of use at a
 * time t:
 *
 *   1. the 3-hour planetary Kp of the interval holding t, when the data have it (only after the
 *      interval closed: replays and rebuilt history) [ref:swpc_data];
 *   2. for the open interval, SWPC's 1-minute estimate: the median of the last
 *      kpEstimateMedianMin minutes, rounded to thirds, flagged as estimated. It is noisy by
 *      design, and the median keeps one-minute jumps from moving the cutoff;
 *   3. the newest closed interval, while no older than kpMaxAgeMin;
 *   4. otherwise kpDefault, flagged.
 *
 * Rows are the feeds' rows: `kp` [interval start, Kp], `kp1m` [time, estimated Kp].
 */
import { CONVENTIONS as C } from './conventions.js';

const H3 = 3 * 3600e3,
  MIN = 60e3;
const ms = (t) => (typeof t === 'number' ? t : Date.parse(t));
const iso = (t) => new Date(t).toISOString().replace('.000Z', 'Z');
/** Kp to the nearest third, as SWPC writes it (1.67, 2.33). */
export const thirds = (x) => Math.round(Math.round(x * 3) * (100 / 3)) / 100;

const median = (a) => {
  const s = a.slice().sort((x, y) => x - y),
    n = s.length;
  return n % 2 ? s[(n - 1) / 2] : 0.5 * (s[n / 2 - 1] + s[n / 2]);
};

/**
 * Kp in use at t.
 * @param {number} t ms
 * @param {Array} [kp3h] rows [interval start, Kp]
 * @param {Array} [kp1m] rows [time, estimated Kp]
 * @returns {{value: number, measured: boolean, src: 'swpc_3h'|'swpc_1m_estimate'|'default',
 *   t: string|null, basis: string, flags: string[]}}
 */
export function kpAt(t, kp3h = [], kp1m = []) {
  const rows = kp3h
    .map((r) => [ms(r[0]), r[1]])
    .filter((r) => typeof r[1] === 'number' && r[0] <= t)
    .sort((a, b) => a[0] - b[0]);
  const last = rows[rows.length - 1];
  if (last && t < last[0] + H3)
    return {
      value: last[1],
      measured: true,
      src: 'swpc_3h',
      t: iso(last[0]),
      basis: 'SWPC planetary Kp',
      flags: [],
    };
  const recent = kp1m
    .map((r) => [ms(r[0]), r[1]])
    .filter((r) => typeof r[1] === 'number' && r[0] <= t && r[0] > t - C.kpEstimateMedianMin * MIN);
  if (recent.length)
    return {
      value: thirds(median(recent.map((r) => r[1]))),
      measured: true,
      src: 'swpc_1m_estimate',
      t: iso(Math.max(...recent.map((r) => r[0]))),
      basis: `SWPC estimated Kp, median of the last ${C.kpEstimateMedianMin} minutes`,
      flags: ['kp_estimated'],
    };
  if (last && t - last[0] <= C.kpMaxAgeMin * MIN)
    return {
      value: last[1],
      measured: true,
      src: 'swpc_3h',
      t: iso(last[0]),
      basis: 'SWPC planetary Kp',
      flags: [],
    };
  return {
    value: C.kpDefault,
    measured: false,
    src: 'default',
    t: null,
    basis: `no recent measurement; Kp ${C.kpDefault} assumed`,
    flags: ['kp_default'],
  };
}
