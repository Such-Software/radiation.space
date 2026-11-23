/**
 * Solar modulation for a cruise: the monthly series for a past window, and "now" for Launch now.
 *
 * phi is the force-field modulation potential of Usoskin et al. [ref:usoskin_2017], monthly: their
 * Table 2 to 2016 and the Oulu updated series after (in data/mission.json). For Launch now
 * the newest published value wins: the live summary's dose input (summary.derived.inputs.phi,
 * [value, source, month], services/ingest/physics.mjs) when the server publishes one, else the last
 * month of the series in the table. It is held through the cruise (the future is unknown).
 */
import { phiAt, phiLatest } from '../data.js';

/**
 * phi now, with where it came from.
 * @param {?object} live the live summary (live/latest/summary.json), or null
 * @returns {{phi: number, month: string, src: string, ageMonths: number}}
 */
export function phiNow(live, nowMs = Date.now()) {
  const bundled = phiLatest();
  const f = live && live.derived && live.derived.inputs && live.derived.inputs.phi;
  let pick = { phi: bundled.phi, month: bundled.month, src: 'bundled' };
  if (Array.isArray(f) && Number.isFinite(f[0]) && f[0] > 100 && f[0] < 2000) {
    const m = typeof f[2] === 'string' ? f[2].slice(0, 7) : '';
    if (/^\d{4}-\d{2}$/.test(m) && m >= bundled.month)
      pick = { phi: Math.round(f[0]), month: m, src: 'live' };
  }
  const now = new Date(nowMs);
  const [y, mo] = pick.month.split('-').map(Number);
  const ageMonths = now.getUTCFullYear() * 12 + now.getUTCMonth() - (y * 12 + mo - 1);
  return { ...pick, ageMonths };
}

/** Words for where a window sits in the cycle, from its mean phi (higher phi, more active Sun). */
export function phaseWords(phi) {
  if (phi < 560) return 'near solar minimum';
  if (phi < 720) return 'between minimum and maximum';
  return 'near solar maximum';
}

export { phiAt };
