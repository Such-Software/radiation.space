/**
 * Solar modulation for a cruise: the monthly series for a past window, and "now" for Launch now.
 *
 * phi is the force-field modulation potential of Usoskin et al. [ref:usoskin_2017], monthly: their
 * Table 2 to 2016 and the Oulu updated series after (bundled in data/mission.json). For Launch now
 * the newest value wins: a `phi` entry in the live summary when the server publishes one, else the
 * last month of the bundled series. It is held through the cruise (the future is unknown).
 */
import { phiAt, phiLatest } from '../data.js';

/**
 * phi now, with where it came from.
 * @param {?object} live the live summary (live/latest/summary.json), or null
 * @returns {{phi: number, month: string, src: string, ageMonths: number}}
 */
export function phiNow(live, nowMs = Date.now()) {
  const bundled = phiLatest();
  const f = live && live.feeds && live.feeds.phi;
  const monthOf = (s) => (typeof s === 'string' ? s.slice(0, 7) : '');
  let pick = { phi: bundled.phi, month: bundled.month, src: 'bundled' };
  if (f && Number.isFinite(f.phi) && f.phi > 100 && f.phi < 2000) {
    const m = monthOf(f.month || f.t || f.newest);
    if (m && m >= bundled.month) pick = { phi: Math.round(f.phi), month: m, src: 'live' };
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
