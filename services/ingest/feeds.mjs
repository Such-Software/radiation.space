/**
 * Live feeds: where each comes from and how its upstream shape becomes ours.
 *
 * Every feed normalizes to rows of [time, ...values], time as an ISO 8601 UTC string, values in
 * the units named in `fields` (null where upstream has no value). The client never sees an
 * upstream format, so a change upstream breaks one normalizer and its test, not the site.
 *
 * `windows` lists upstream files covering progressively longer spans, smallest first: a run
 * fetches the smallest one that covers the gap since the newest row already recorded, so a normal
 * five-minute run reads a 6-hour file and a run after an outage backfills what upstream still has.
 *
 * `staleMin` is how long after its newest row a feed still describes the present. Past it the
 * client shows the value as stale and the ingest job raises an operator alert.
 *
 * `cadence_s` is the spacing of a feed's rows as we record them (null for alerts, which are issued
 * when something happens); the archive index divides a day's rows by it for the day's coverage.
 * `rollup` marks the feeds whose numeric rows are also kept as hourly and daily rollups. Kp (eight
 * rows a day), the scales (288) and the alerts are small enough that their day files serve every
 * span and rate, so they have none (architecture 6.4).
 *
 * Sources: GOES protons, electrons, X-rays and Kp [ref:swpc_data]; solar wind at L1 [ref:swpc_rtsw];
 * the NOAA scales [ref:swpc_scales]; alerts, watches and warnings [ref:swpc_alerts].
 */

const SWPC = 'https://services.swpc.noaa.gov';

/** Upstream times come with and without a zone; all of them are UTC. */
export function isoUTC(s) {
  if (typeof s !== 'string' || !s) return null;
  let v = s.trim().replace(' ', 'T');
  if (!/[zZ]|[+-]\d\d:?\d\d$/.test(v)) v += 'Z';
  const ms = Date.parse(v);
  return Number.isFinite(ms) ? new Date(ms).toISOString().replace('.000Z', 'Z') : null;
}

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

/** Pivot SWPC's one-record-per-channel lists into one row per time. */
function pivot(list, channelOf, channels) {
  const byT = new Map();
  for (const r of list) {
    const t = isoUTC(r.time_tag);
    const i = channels.indexOf(channelOf(r));
    if (!t || i < 0) continue;
    if (!byT.has(t)) byT.set(t, new Array(channels.length).fill(null));
    byT.get(t)[i] = num(r.flux);
  }
  return [...byT].sort(([a], [b]) => (a < b ? -1 : 1)).map(([t, v]) => [t, ...v]);
}

const PROTON_CHANNELS = [
  '>=1 MeV',
  '>=5 MeV',
  '>=10 MeV',
  '>=30 MeV',
  '>=50 MeV',
  '>=60 MeV',
  '>=100 MeV',
  '>=500 MeV',
];
const XRAY_CHANNELS = ['0.1-0.8nm', '0.05-0.4nm'];
const PFU = 'cm-2 s-1 sr-1';
const DIFF = 'cm-2 s-1 sr-1 keV-1';

/**
 * The 13 SGPS differential proton channels SWPC publishes for the primary GOES-R satellite, with
 * the band each covers in keV as SWPC labels it (the same labels for GOES-18 and GOES-19, checked
 * 2026-11-22). A row stores the flux of each channel under its lowercase name; the bands are in the
 * feed's fields, so a reader integrating over energy never parses an upstream string.
 */
export const DPROTON_CHANNELS = [
  ['P1', 1020, 1860],
  ['P2A', 1900, 2300],
  ['P2B', 2310, 3340],
  ['P3', 3400, 6480],
  ['P4', 5840, 11000],
  ['P5', 11640, 23270],
  ['P6', 25900, 38100],
  ['P7', 40300, 73400],
  ['P8A', 83700, 98500],
  ['P8B', 99900, 118000],
  ['P8C', 115000, 143000],
  ['P9', 160000, 242000],
  ['P10', 276000, 404000],
];

/**
 * GOES fluxes arrive as 32-bit floats written out in full double precision (0.008484059944748878).
 * The shortest decimal that reads back as the same 32-bit float (0.00848406) loses nothing and
 * takes about 11 characters instead of 18, which matters for a feed of 13 channels every 5 minutes.
 * A value that is not a 32-bit float is kept as it is.
 */
export function f32(x) {
  const v = num(x);
  if (v === null || Math.fround(v) !== v) return v;
  for (let p = 1; p <= 9; p++) {
    const s = Number(v.toPrecision(p));
    if (Math.fround(s) === v) return s;
  }
  return v;
}

/**
 * Pivot SWPC's per-channel differential records into rows, checking each record's band against
 * DPROTON_CHANNELS: if SWPC relabels a band, the feed fails loudly (an operator alert) instead of
 * recording fluxes under the wrong energies.
 */
function dprotonRows(list) {
  const want = new Map(DPROTON_CHANNELS.map(([c, lo, hi]) => [c, `${lo}-${hi} keV`]));
  for (const r of list) {
    const band = want.get(r && r.channel);
    if (band && String(r.energy).trim() !== band)
      throw new Error(`differential channel ${r.channel} is now ${r.energy}, recorded as ${band}`);
  }
  const rows = pivot(
    list,
    (r) => r.channel,
    DPROTON_CHANNELS.map(([c]) => c),
  );
  return rows.map(([t, ...v]) => [t, ...v.map(f32)]);
}

/** The satellite of the newest record of an SWPC GOES list, e.g. 18. */
function satelliteOf(list) {
  let best = null;
  for (const r of list || []) if (r && r.time_tag && (!best || r.time_tag > best.time_tag)) best = r;
  return best && Number.isFinite(+best.satellite) ? +best.satellite : null;
}

/** "1M" -> 0.67, "0P" -> 0.33, "5Z" -> 5: SWPC's Kp label in thirds. */
export function kpLabel(s) {
  const m = /^([0-9])([MZP])$/.exec(String(s || '').trim());
  if (!m) return null;
  const v = +m[1] + { M: -1 / 3, Z: 0, P: 1 / 3 }[m[2]];
  return v < 0 || v > 9 ? null : Math.round(v * 100) / 100;
}

/** GOES X-ray class of a 0.1-0.8 nm flux in W/m2, e.g. 2.3e-6 -> "C2.3". */
export function xrayClass(flux) {
  if (!(flux > 0)) return null;
  const letters = ['A', 'B', 'C', 'M', 'X'];
  let k = Math.floor(Math.log10(flux)) + 8;
  k = Math.max(0, Math.min(4, k));
  const m = flux / 10 ** (k - 8);
  return letters[k] + (m >= 9.95 && k < 4 ? '9.9' : m.toFixed(1));
}

function latestWith(rows, i) {
  for (let k = rows.length - 1; k >= 0; k--) if (rows[k][i] != null) return rows[k];
  return null;
}

function peakSince(rows, i, sinceMs) {
  let best = null;
  for (const r of rows)
    if (Date.parse(r[0]) >= sinceMs && r[i] != null && (!best || r[i] > best[i])) best = r;
  return best;
}

/** RTSW lists hold every spacecraft; keep the one SWPC marks active at each minute. */
function activeRows(list, fields) {
  const out = new Map();
  for (const r of list) {
    if (r.active !== true) continue;
    const t = isoUTC(r.time_tag);
    if (t) out.set(t, [t, ...fields.map((f) => num(r[f]))]);
  }
  return [...out.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
}

function activeSource(list) {
  let best = null;
  for (const r of list) if (r.active === true && (!best || r.time_tag > best.time_tag)) best = r;
  return best ? String(best.source || '') : null;
}

/** The first line of an SWPC message after its header: "ALERT: ...", "WARNING: ...". */
export function alertHeadline(message) {
  const lines = String(message || '')
    .replace(/\r/g, '')
    .split('\n')
    .map((l) => l.trim());
  const body = lines.findIndex((l) => /^Issue Time:/i.test(l));
  for (let i = body + 1; i < lines.length; i++) if (lines[i]) return lines[i].slice(0, 200);
  return null;
}

export const FEEDS = [
  {
    id: 'protons',
    cadence_s: 300,
    rollup: true,
    title: 'GOES integral proton flux',
    source: 'swpc_data',
    staleMin: 30,
    keepHours: 24,
    windows: [
      [6, `${SWPC}/json/goes/primary/integral-protons-6-hour.json`],
      [24, `${SWPC}/json/goes/primary/integral-protons-1-day.json`],
      [72, `${SWPC}/json/goes/primary/integral-protons-3-day.json`],
      [168, `${SWPC}/json/goes/primary/integral-protons-7-day.json`],
    ],
    fields: PROTON_CHANNELS.map((c) => ({ name: 'ge' + c.match(/\d+/)[0], unit: PFU })),
    normalize: (raw) => pivot(raw, (r) => r.energy, PROTON_CHANNELS),
    summary(rows) {
      const r = latestWith(rows, 3);
      return r && { t: r[0], ge10: r[3], ge100: r[7], unit: PFU };
    },
  },
  {
    id: 'dprotons',
    cadence_s: 300,
    rollup: true,
    title: 'GOES differential proton flux',
    source: 'swpc_data',
    staleMin: 30,
    keepHours: 24,
    windows: [
      [6, `${SWPC}/json/goes/primary/differential-protons-6-hour.json`],
      [24, `${SWPC}/json/goes/primary/differential-protons-1-day.json`],
      [72, `${SWPC}/json/goes/primary/differential-protons-3-day.json`],
      [168, `${SWPC}/json/goes/primary/differential-protons-7-day.json`],
    ],
    fields: DPROTON_CHANNELS.map(([c, lo, hi]) => ({
      name: c.toLowerCase(),
      unit: DIFF,
      band_keV: [lo, hi],
    })),
    normalize: dprotonRows,
    summary(rows, raw) {
      const r = rows[rows.length - 1];
      return r && { t: r[0], satellite: satelliteOf(raw) };
    },
  },
  {
    id: 'electrons',
    cadence_s: 300,
    rollup: true,
    title: 'GOES integral electron flux',
    source: 'swpc_data',
    staleMin: 30,
    keepHours: 24,
    windows: [
      [6, `${SWPC}/json/goes/primary/integral-electrons-6-hour.json`],
      [24, `${SWPC}/json/goes/primary/integral-electrons-1-day.json`],
      [72, `${SWPC}/json/goes/primary/integral-electrons-3-day.json`],
      [168, `${SWPC}/json/goes/primary/integral-electrons-7-day.json`],
    ],
    fields: [{ name: 'ge2', unit: PFU }],
    normalize: (raw) => pivot(raw, (r) => r.energy, ['>=2 MeV']).map(([t, v]) => [t, f32(v)]),
    summary(rows, raw) {
      const r = latestWith(rows, 1);
      return r && { t: r[0], ge2: r[1], unit: PFU, satellite: satelliteOf(raw) };
    },
  },
  {
    id: 'xrays',
    cadence_s: 60,
    rollup: true,
    title: 'GOES solar X-ray flux',
    source: 'swpc_data',
    staleMin: 30,
    keepHours: 24,
    windows: [
      [6, `${SWPC}/json/goes/primary/xrays-6-hour.json`],
      [24, `${SWPC}/json/goes/primary/xrays-1-day.json`],
      [72, `${SWPC}/json/goes/primary/xrays-3-day.json`],
      [168, `${SWPC}/json/goes/primary/xrays-7-day.json`],
    ],
    fields: [
      { name: 'long', unit: 'W m-2' },
      { name: 'short', unit: 'W m-2' },
    ],
    normalize: (raw) => pivot(raw, (r) => r.energy, XRAY_CHANNELS),
    summary(rows) {
      const r = latestWith(rows, 1);
      if (!r) return null;
      const p = peakSince(rows, 1, Date.parse(r[0]) - 6 * 3600e3);
      return {
        t: r[0],
        long: r[1],
        class: xrayClass(r[1]),
        peak6h: p && { t: p[0], class: xrayClass(p[1]) },
      };
    },
  },
  {
    id: 'kp',
    cadence_s: 3 * 3600,
    rollup: false,
    title: 'Planetary K index',
    source: 'swpc_data',
    // Three-hour intervals, labeled by their start and published after their end.
    staleMin: 7 * 60,
    keepHours: 7 * 24,
    windows: [[168, `${SWPC}/products/noaa-planetary-k-index.json`]],
    fields: [{ name: 'kp', unit: '1' }],
    normalize: (raw) =>
      raw
        .map((r) => [isoUTC(r.time_tag), num(r.Kp)])
        .filter((r) => r[0])
        .sort((a, b) => (a[0] < b[0] ? -1 : 1)),
    summary(rows) {
      const r = latestWith(rows, 1);
      return r && { t: r[0], kp: r[1] };
    },
  },
  {
    id: 'kp1m',
    cadence_s: 60,
    rollup: true,
    title: 'Estimated planetary K index, 1-minute',
    source: 'swpc_data',
    // SWPC's running estimate of the open 3-hour interval; noisy by design (live-data.md).
    staleMin: 30,
    keepHours: 24,
    windows: [[6, `${SWPC}/json/planetary_k_index_1m.json`]],
    fields: [{ name: 'kp', unit: '1' }],
    normalize: (raw) => {
      const out = new Map();
      for (const r of raw) {
        const t = isoUTC(r.time_tag);
        if (t) out.set(t, [t, num(r.estimated_kp) ?? kpLabel(r.kp)]);
      }
      return [...out.values()].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    },
    summary(rows) {
      const r = latestWith(rows, 1);
      return r && { t: r[0], kp: r[1] };
    },
  },
  {
    id: 'wind',
    cadence_s: 60,
    rollup: true,
    title: 'Solar wind plasma at L1',
    source: 'swpc_rtsw',
    staleMin: 30,
    keepHours: 24,
    windows: [[24, `${SWPC}/json/rtsw/rtsw_wind_1m.json`]],
    fields: [
      { name: 'speed', unit: 'km s-1' },
      { name: 'density', unit: 'cm-3' },
      { name: 'temperature', unit: 'K' },
    ],
    normalize: (raw) => activeRows(raw, ['proton_speed', 'proton_density', 'proton_temperature']),
    summary(rows, raw) {
      const r = latestWith(rows, 1);
      if (!r) return null;
      // Dynamic pressure m_p n v^2, in nPa for n in cm-3 and v in km/s.
      const dp = r[2] != null ? 1.6726e-6 * r[2] * r[1] * r[1] : null;
      return { t: r[0], speed: r[1], density: r[2], pressure: dp, spacecraft: activeSource(raw) };
    },
  },
  {
    id: 'mag',
    cadence_s: 60,
    rollup: true,
    title: 'Interplanetary magnetic field at L1',
    source: 'swpc_rtsw',
    staleMin: 30,
    keepHours: 24,
    windows: [[24, `${SWPC}/json/rtsw/rtsw_mag_1m.json`]],
    fields: [
      { name: 'bt', unit: 'nT' },
      { name: 'bz_gsm', unit: 'nT' },
    ],
    normalize: (raw) => activeRows(raw, ['bt', 'bz_gsm']),
    summary(rows, raw) {
      const r = latestWith(rows, 2);
      return r && { t: r[0], bt: r[1], bz: r[2], spacecraft: activeSource(raw) };
    },
  },
  {
    id: 'scales',
    // Each run records SWPC's current levels once, so our rows are five minutes apart.
    cadence_s: 300,
    rollup: false,
    title: 'NOAA space weather scales',
    source: 'swpc_scales',
    staleMin: 3 * 60,
    keepHours: 7 * 24,
    windows: [[24, `${SWPC}/products/noaa-scales.json`]],
    fields: [
      { name: 'R', unit: '1' },
      { name: 'S', unit: '1' },
      { name: 'G', unit: '1' },
    ],
    // Key "0" is the current state; "-1" the previous day's maximum, "1".."3" the forecast.
    normalize(raw) {
      const now = raw && raw['0'];
      if (!now) return [];
      const t = isoUTC(`${now.DateStamp}T${now.TimeStamp}`);
      const lvl = (x) => (x && x.Scale != null && x.Scale !== '' ? Number(x.Scale) : null);
      return t ? [[t, lvl(now.R), lvl(now.S), lvl(now.G)]] : [];
    },
    summary(rows, raw) {
      const r = rows[rows.length - 1];
      if (!r) return null;
      const day = (k) => raw && raw[k];
      const forecast = ['1', '2', '3']
        .map(day)
        .filter(Boolean)
        .map((d) => ({
          date: d.DateStamp,
          r_minor: d.R && d.R.MinorProb != null ? +d.R.MinorProb : null,
          r_major: d.R && d.R.MajorProb != null ? +d.R.MajorProb : null,
          s: d.S && d.S.Prob != null ? +d.S.Prob : null,
          g: d.G && d.G.Scale != null && d.G.Scale !== '' ? +d.G.Scale : null,
        }));
      return { t: r[0], R: r[1], S: r[2], G: r[3], forecast };
    },
  },
  {
    id: 'alerts',
    cadence_s: null,
    rollup: false,
    title: 'SWPC alerts, watches and warnings',
    source: 'swpc_alerts',
    // Issued when something happens, so absence is not staleness.
    staleMin: 0,
    keepHours: 7 * 24,
    rowKey: (r) => `${r[0]}|${r[1]}`,
    windows: [[24 * 30, `${SWPC}/products/alerts.json`]],
    fields: [
      { name: 'code', unit: null },
      { name: 'headline', unit: null },
      { name: 'message', unit: null },
    ],
    normalize(raw) {
      const out = new Map();
      for (const a of raw) {
        const t = isoUTC(a.issue_datetime);
        if (!t) continue;
        const code =
          (String(a.message || '').match(/Message Code:\s*(\S+)/) || [])[1] || a.product_id || null;
        out.set(`${t}|${code}`, [
          t,
          code,
          alertHeadline(a.message),
          String(a.message || '').replace(/\r/g, ''),
        ]);
      }
      return [...out.values()].sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : a[1] < b[1] ? -1 : 1));
    },
    summary(rows, _raw, now) {
      const since = now - 48 * 3600e3;
      const recent = rows.filter((r) => Date.parse(r[0]) >= since);
      return {
        t: rows.length ? rows[rows.length - 1][0] : null,
        recent: recent
          .slice(-8)
          .reverse()
          .map((r) => ({ t: r[0], code: r[1], headline: r[2] })),
      };
    },
  },
];

/** The smallest window that covers the gap since `newestMs` (null: no history, take the largest). */
export function pickWindow(feed, newestMs, nowMs) {
  const ws = feed.windows;
  if (newestMs == null) return ws[ws.length - 1][1];
  const gapH = (nowMs - newestMs) / 3600e3 + 0.5;
  return (ws.find(([h]) => h >= gapH) || ws[ws.length - 1])[1];
}
