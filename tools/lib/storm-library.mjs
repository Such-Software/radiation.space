/**
 * The wiki's {{storm-library}} block: one entry per curated storm of the historical library, from
 * its single owner, services/ingest/library/storms.json (what happened, with sources) and
 * requests.json (which archive fills which feed). Nothing here restates a number.
 */
import fs from 'node:fs';
import path from 'node:path';
import { escapeHtml } from './refs.mjs';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

const parts = (t) => {
  const d = new Date(Date.parse(t.length === 10 ? `${t}T00:00:00Z` : t));
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), hm: t.slice(11, 16) };
};
/** '2003-10-19', '2003-11-08' -> '19 October to 8 November 2003'. */
export function windowText(from, to) {
  const a = parts(from);
  const b = parts(to);
  if (a.y !== b.y) return `${a.d} ${LONG[a.m]} ${a.y} to ${b.d} ${LONG[b.m]} ${b.y}`;
  if (a.m !== b.m) return `${a.d} ${LONG[a.m]} to ${b.d} ${LONG[b.m]} ${b.y}`;
  return `${a.d} to ${b.d} ${LONG[b.m]} ${b.y}`;
}
/** '2003-10-29T06:15:00Z' -> '29 Oct 06:15'. */
const short = (t) => {
  const p = parts(t);
  return `${p.d} ${MONTHS[p.m]}${p.hm ? ` ${p.hm}` : ''}`;
};
/** '2003-10-29T06:15:00Z' -> '29 October 2003'. */
export const dayText = (t) => {
  const p = parts(t);
  return `${p.d} ${LONG[p.m]} ${p.y}`;
};
/** Kp in thirds as written: 8.333 -> '8+', 8.667 -> '9-', 9 -> '9'. */
export function kpText(v) {
  const n = Math.round(v * 3);
  const base = Math.round(n / 3);
  const r = n - base * 3;
  return `${base}${r === 1 ? '+' : r === -1 ? '-' : ''}`;
}
/** ['a', 'b', 'c'] -> 'a, b and c'. */
const listText = (xs) =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}`;
const pfu = (v) => `${v.toLocaleString('en-US')} pfu`;
/** '2003-10-29T06:15:00Z' -> the 3D explorer's link time, '20031029T0615Z'. */
export const linkTime = (t) => t.slice(0, 16).replace(/[-:]/g, '') + 'Z';

/** Group entries by (as, ref) so a source is cited once per group. */
function grouped(list, fmt, cite) {
  const groups = [];
  for (const x of list) {
    const key = `${x.as}|${x.ref}`;
    let g = groups.find((y) => y.key === key);
    if (!g) groups.push((g = { key, as: x.as, ref: x.ref, items: [] }));
    g.items.push(fmt(x));
  }
  return groups.map(
    (g) => `${g.items.join(', ')} <span class="own">(${escapeHtml(g.as)})</span> ${cite(g.ref)}`,
  );
}

/** The data row: which instrument fills which feed, from requests.json. */
function dataText(req, cite) {
  if (!req) return 'Not requested yet';
  const out = [];
  for (const s of req.sources) {
    if (s.importer === 'ncei_eps')
      out.push(
        `Protons: GOES-${s.satellite} EPS${!s.hepad ? '' : s.hepad === s.satellite ? ' and HEPAD' : `, HEPAD on GOES-${s.hepad}`} ${cite('ncei_goes_sem')}`,
      );
    else if (s.importer === 'ncei_epead')
      out.push(`Protons: GOES-${s.satellite} EPEAD and HEPAD ${cite('ncei_goes_sem')}`);
    else if (s.importer === 'ncei_xrs')
      out.push(
        `X-rays: GOES-${s.satellite} XRS${s.satellite >= 8 ? ', SWPC scaling removed' : ''} ${cite('ncei_goes_sem')}`,
      );
    else if (s.importer === 'seed')
      out.push(`Protons, 13-channel spectrum and X-rays: GOES-16 SGPS and XRS ${cite('ncei_goesr_l2')}`);
    else if (s.importer === 'gfz_kp') out.push(`Kp: GFZ, definitive ${cite('gfz_kp')}`);
    else if (s.importer === 'omni_1min')
      out.push(`Solar wind and field: OMNI 1-minute, at the bow shock ${cite('omni_hro')}`);
  }
  return out.join('<br>');
}

export function stormLibrary(root, { cite, inline }) {
  const dir = path.join(root, 'services/ingest/library');
  const { storms } = JSON.parse(fs.readFileSync(path.join(dir, 'storms.json'), 'utf8'));
  const { requests } = JSON.parse(fs.readFileSync(path.join(dir, 'requests.json'), 'utf8'));
  return storms
    .map((s) => {
      const rows = [];
      if (s.flares.length)
        rows.push(['Flares', grouped(s.flares, (f) => `${f.class} on ${short(f.t)}`, cite).join('<br>')]);
      if (s.protons.length)
        rows.push([
          'Protons ≥10 MeV',
          grouped(s.protons, (p) => `${pfu(p.ge10_pfu)} at ${short(p.t)}`, cite).join('<br>'),
        ]);
      if (s.kp_max)
        rows.push([
          'Kp maximum',
          `${kpText(s.kp_max.value)}, in the 3-hour interval${s.kp_max.t.length > 1 ? 's' : ''} from ${listText(s.kp_max.t.map(short))} ${cite(s.kp_max.ref)}`,
        ]);
      if (s.gle && s.gle.length)
        rows.push([
          'Ground level enhancements',
          `${s.gle.map((g) => `GLE ${g.n} on ${short(g.day)}`).join(', ')} ${cite('oulu_gle_db')}`,
        ]);
      rows.push([
        'Data',
        dataText(
          requests.find((r) => r.storm === s.id),
          cite,
        ),
      ]);
      return (
        `<h3 id="storm-${escapeHtml(s.id)}">${escapeHtml(s.title)}</h3>` +
        `<p><b>${escapeHtml(windowText(s.from, s.to))}</b> · times in UTC · library id <code>${escapeHtml(s.id)}</code></p>` +
        `<p>${inline(s.summary)}</p>` +
        '<dl class="model">' +
        rows.map(([k, v]) => `<dt>${escapeHtml(k)}</dt><dd>${v}</dd>`).join('') +
        '</dl>' +
        `<p><a href="../?v=2&amp;t=${linkTime(s.share_t)}">Open the 3D explorer at ${dayText(s.share_t)}, ${s.share_t.slice(11, 16)} UTC</a></p>`
      );
    })
    .join('');
}
