/**
 * Checks of an imported storm against the numbers its curated entry quotes: each proton peak from
 * the SWPC event list against the largest >=10 MeV flux imported near it, and the Kp maximum
 * against the imported GFZ Kp. backfill.mjs prints them; the tests run them on fixtures.
 *
 * A proton peak passes when the imported maximum within a day of the listed time falls in the same
 * five minutes and within 10 % of the listed flux: the list rounds (40,000 pfu in October 1989,
 * where GOES-7 recorded 42,200 at the same five minutes). The Kp maximum must be equal, at the
 * same intervals.
 */
import { readDay } from '../store.mjs';
import { daysBetween } from './run.mjs';

const rowsOf = (out, feed, from, to) => daysBetween(from, to).flatMap((d) => readDay(out, feed, d));
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/** [{ what, expected, found, ok }] for one curated storm. */
export function verifyStorm(out, storm) {
  const checks = [];
  for (const p of storm.protons || []) {
    if (p.ref !== 'swpc_sep_list') continue;
    const t = Date.parse(p.t);
    const rows = rowsOf(out, 'protons', isoDay(t - 86400e3), isoDay(t + 86400e3)).filter(
      (r) => Math.abs(Date.parse(r[0]) - t) <= 86400e3 && typeof r[3] === 'number',
    );
    const best = rows.reduce((a, r) => (!a || r[3] > a[3] ? r : a), null);
    const ok =
      !!best && Math.abs(Date.parse(best[0]) - t) < 5 * 60e3 && Math.abs(best[3] / p.ge10_pfu - 1) <= 0.1;
    checks.push({
      what: `>=10 MeV peak near ${p.t}`,
      expected: `${p.ge10_pfu} pfu at ${p.t} (${p.as})`,
      found: best ? `${best[3]} pfu at ${best[0]}` : 'no rows',
      ok,
    });
  }
  if (storm.kp_max) {
    const rows = rowsOf(out, 'kp', storm.from, storm.to).filter((r) => typeof r[1] === 'number');
    const max = rows.reduce((a, r) => Math.max(a, r[1]), -1);
    const at = rows.filter((r) => r[1] === max).map((r) => r[0].replace(':00:00Z', ':00Z'));
    const want = storm.kp_max.t.map((x) => x.replace(':00:00Z', ':00Z'));
    checks.push({
      what: 'Kp maximum',
      expected: `${storm.kp_max.value} at ${want.join(', ')}`,
      found: rows.length ? `${max} at ${at.join(', ')}` : 'no rows',
      ok: max === storm.kp_max.value && JSON.stringify(at) === JSON.stringify(want),
    });
  }
  return checks;
}
