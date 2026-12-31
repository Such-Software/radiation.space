/**
 * What the Now card says, as pure functions of the live summary (services/ingest, summary.json v1)
 * and the clock: the measured headline and its NOAA scale chips, the five condition rows with
 * their sparklines, the age line, and the scale changes worth announcing. No DOM, so
 * apps/viz3d/test/now.test.js checks every rule on fixtures. The dose line is in derived.js.
 *
 * Honesty rules (docs/architecture/overview.md, "The Now card"): the headline is measured; a
 * value past its feed's valid_until is shown dimmed with its age, never as now; NOAA's own scale
 * levels rule, and a level is computed from the measured channel only when the scales feed is
 * stale.
 */
import { S, R, G, sLevel, rLevel, gLevel, xrayClass } from '../../../shared/swpc-scales.js';
import { kpText } from '../../../shared/kp.js';

/** Scales in headline order: the highest level wins, ties go S, then G, then R (a radiation site). */
export const ORDER = ['S', 'G', 'R'];
/** Chips in reading order, as NOAA prints them. */
export const CHIPS = ['R', 'S', 'G'];
const DEF = { S, R, G };
const WHAT = { S: 'solar radiation storm', G: 'geomagnetic storm', R: 'radio blackout' };
const LONG = {
  S: 'solar radiation storm',
  G: 'geomagnetic storm',
  R: 'radio blackout',
};
/** A scale as a row's label. */
export const SCALE_NAME = { R: 'Radio blackouts', S: 'Radiation storms', G: 'Geomagnetic storms' };

/** "None" for level 0, else the scale's word: Minor to Extreme. */
export const levelWord = (k, n) => (n > 0 ? DEF[k].levels[n - 1].label : 'None');

/** A feed's summary entry if it still describes the present at `now`, else null (live.js fresh()). */
export function freshEntry(summary, id, now) {
  const f = summary && summary.feeds && summary.feeds[id];
  if (!f || !f.newest) return null;
  if (f.valid_until && now > Date.parse(f.valid_until)) return null;
  return f;
}

/** A feed's entry whether fresh or not, with its staleness: { e, stale } or null when absent. */
function entry(summary, id, now) {
  const e = summary && summary.feeds && summary.feeds[id];
  if (!e || !e.newest) return null;
  return { e, stale: !!(e.valid_until && now > Date.parse(e.valid_until)) };
}

/** "3 min ago", "2 h ago", "3 days ago". */
export function ago(iso, now) {
  const m = Math.max(0, Math.round((now - Date.parse(iso)) / 60e3));
  if (m < 1) return 'just now';
  if (m < 90) return `${m} min ago`;
  const h = Math.round(m / 60);
  return h < 48 ? `${h} h ago` : `${Math.round(h / 24)} days ago`;
}

/** "18:26 UTC" of an ISO time. */
export const utcTime = (iso) => (iso ? `${iso.slice(11, 16)} UTC` : '–');

/** A flux in pfu with two significant figures, plain: 0.27, 14, 1,200. */
export function pfu(x) {
  if (x == null || !Number.isFinite(x)) return '–';
  if (x >= 100) return Math.round(x).toLocaleString('en-US');
  if (x >= 10) return x.toFixed(0);
  if (x >= 1) return x.toFixed(1);
  return x.toPrecision(2);
}

/** A signed reading with one decimal: "+0.2", "-3.4". */
export const signed = (x) => (x == null || !Number.isFinite(x) ? '–' : (x > 0 ? '+' : '') + x.toFixed(1));

/** The threshold that starts level n of a scale, as text: "10 pfu", "Kp 6-", "M5". */
function threshold(k, n) {
  const l = DEF[k].levels[n - 1];
  if (k === 'S') return `${l.min.toLocaleString('en-US')} pfu`;
  if (k === 'G') return `Kp ${l.kp}`;
  return l.flare;
}

/**
 * The NOAA scale levels now, from the scales feed while it is fresh, else computed from each
 * measured channel that is fresh, else unknown (null). { R, S, G, src: { R: 'noaa' | 'measured' | null } }
 */
export function levels(summary, now) {
  const sc = freshEntry(summary, 'scales', now);
  const out = { src: {} };
  for (const k of CHIPS) {
    if (sc && Number.isFinite(sc[k])) {
      out[k] = sc[k];
      out.src[k] = 'noaa';
      continue;
    }
    let v = null;
    if (k === 'S') {
      const p = freshEntry(summary, 'protons', now);
      v = p && Number.isFinite(p.ge10) ? sLevel(p.ge10) : null;
    } else if (k === 'R') {
      const x = freshEntry(summary, 'xrays', now);
      v = x && Number.isFinite(x.long) ? rLevel(x.long) : null;
    } else {
      const kp = freshEntry(summary, 'kp', now);
      v = kp && Number.isFinite(kp.kp) ? gLevel(kp.kp) : null;
    }
    out[k] = v;
    out.src[k] = v == null ? null : 'measured';
  }
  return out;
}

/** Peak X-ray class in the last six hours, from the summary, as { class, t } or null. */
const peak6h = (x) => (x && x.peak6h && x.peak6h.class ? x.peak6h : null);

/**
 * The headline: the highest active scale as a sentence with the measured quantity that sets it,
 * or "Quiet". { scale, level, title, line, known } where known is false when no scale level is
 * known at all (no fresh scales feed and no fresh channel).
 */
export function headline(summary, now) {
  const lv = levels(summary, now);
  let top = null;
  for (const k of ORDER) if (lv[k] > 0 && (!top || lv[k] > lv[top])) top = k;
  const known = CHIPS.some((k) => lv[k] != null);
  if (!top)
    return {
      scale: null,
      level: 0,
      title: known ? 'Quiet' : 'No current measurements',
      line: known ? 'No storm in progress.' : 'The live feeds are late; values below show their age.',
      known,
      levels: lv,
    };
  const n = lv[top];
  const title = `${top}${n} ${levelWord(top, n).toLowerCase()} ${WHAT[top]}`;
  let measured = '';
  if (top === 'S') {
    const p = freshEntry(summary, 'protons', now);
    if (p && Number.isFinite(p.ge10)) measured = `≥10 MeV protons ${pfu(p.ge10)} pfu`;
  } else if (top === 'G') {
    const kp = freshEntry(summary, 'kp', now);
    if (kp && Number.isFinite(kp.kp)) measured = `Kp ${kpText(kp.kp)}`;
  } else {
    const x = freshEntry(summary, 'xrays', now);
    if (x) {
      const cur = Number.isFinite(x.long) ? rLevel(x.long) : 0;
      const pk = peak6h(x);
      // NOAA's R level holds after a flare's peak; the peak is what set it, so say so
      if (cur >= n || !pk) measured = `X-rays ${x.class || xrayClass(x.long) || '–'}`;
      else measured = `X-ray peak ${pk.class} at ${utcTime(pk.t)}`;
    }
  }
  const from = `${top}${n} from ${threshold(top, n)}`;
  return {
    scale: top,
    level: n,
    title,
    line: measured ? `${measured} · ${from}` : from,
    known,
    levels: lv,
  };
}

/**
 * The phone header's one line: during a storm the headline, short, with the quantity that sets it
 * ("G2 geomagnetic storm · Kp 6"); otherwise null, and the header shows the chips and Kp.
 */
export function barLine(summary, now) {
  const hl = headline(summary, now);
  if (!hl.scale) return null;
  const what = { S: 'radiation storm', G: 'geomagnetic storm', R: 'radio blackout' }[hl.scale];
  let v = '';
  if (hl.scale === 'S') {
    const p = freshEntry(summary, 'protons', now);
    if (p && Number.isFinite(p.ge10)) v = `${pfu(p.ge10)} pfu`;
  } else if (hl.scale === 'G') {
    const kp = freshEntry(summary, 'kp', now);
    if (kp && Number.isFinite(kp.kp)) v = `Kp ${kpText(kp.kp)}`;
  } else {
    const x = freshEntry(summary, 'xrays', now);
    if (x) v = x.class || xrayClass(x.long) || '';
  }
  return { scale: hl.scale, level: hl.level, text: `${hl.scale}${hl.level} ${what}${v ? ` · ${v}` : ''}` };
}

/** The three chips: { k, level (null when unknown), word, long }. */
export function chips(lv) {
  return CHIPS.map((k) => ({
    k,
    level: lv[k],
    word: lv[k] == null ? 'Unknown' : levelWord(k, lv[k]),
    long: LONG[k],
  }));
}

/**
 * The five condition rows, protons first. Each: { id, label, pre, value, unit, terms, t, stale, age },
 * where pre and unit are the words before and after the value and terms names their glossary entries,
 * and value is display text ('–' when the feed is absent).
 */
export function rows(summary, now) {
  const at = (id) => entry(summary, id, now);
  const p = at('protons');
  const x = at('xrays');
  const kp = at('kp');
  const w = at('wind');
  const m = at('mag');
  const row = (id, label, ent, value, unit, extra = {}) => ({
    id,
    label,
    value: ent ? value(ent.e) : '–',
    unit: ent ? unit : '',
    t: ent ? ent.e.newest : null,
    stale: ent ? ent.stale : true,
    missing: !ent,
    age: ent && ent.stale ? ago(ent.e.newest, now) : null,
    ...extra,
  });
  return [
    row('protons', 'Solar protons', p, (e) => pfu(e.ge10), 'pfu', {
      level: p && !p.stale ? sLevel(p.e.ge10) : 0,
      terms: { unit: 'pfu' },
    }),
    row('xrays', 'Solar X-rays', x, (e) => e.class || xrayClass(e.long) || '–', '', {
      level: x && !x.stale ? rLevel(x.e.long) : 0,
      pre: 'class',
      terms: { pre: 'xclass' },
    }),
    row('kp', 'Geomagnetic activity', kp, (e) => kpText(e.kp), '', {
      level: kp && !kp.stale ? gLevel(kp.e.kp) : 0,
      pre: 'Kp',
      terms: { pre: 'kp' },
    }),
    row(
      'speed',
      'Solar wind speed',
      w,
      (e) => (Number.isFinite(e.speed) ? String(Math.round(e.speed)) : '–'),
      'km/s',
    ),
    row('bz', 'Solar wind field', m, (e) => signed(e.bz), 'nT', {
      pre: 'Bz',
      terms: { pre: 'bz', unit: 'nt' },
    }),
  ];
}

/**
 * The age line under the title: how old the summary is, or that the page is offline, or that some
 * shown feeds are late. { text, tone: 'ok' | 'late' | 'offline' }.
 */
export function ageLine(summary, now, { offline = false } = {}) {
  if (!summary) return { text: offline ? 'Offline' : '–', tone: offline ? 'offline' : 'ok' };
  if (offline) return { text: `Offline · last update ${utcTime(summary.generated)}`, tone: 'offline' };
  const late = rows(summary, now).some((r) => r.stale);
  const age = ago(summary.generated, now);
  return late ? { text: `${age} · some feeds are late`, tone: 'late' } : { text: age, tone: 'ok' };
}

/**
 * Scale changes between two summaries worth one polite announcement: [{ k, from, to, text }].
 * Unknown levels (a stale feed) are not changes.
 */
export function changes(prevLv, nextLv) {
  if (!prevLv) return [];
  const out = [];
  for (const k of ORDER) {
    const a = prevLv[k];
    const b = nextLv[k];
    if (a == null || b == null || a === b) continue;
    const name = (n) => `${k}${n} ${levelWord(k, n).toLowerCase()} ${WHAT[k]}`;
    const text =
      a === 0
        ? `${name(b)} began`
        : b === 0
          ? `${k}${a} ${WHAT[k]} ended`
          : b > a
            ? `${name(b)}, up from ${k}${a}`
            : `${name(b)}, down from ${k}${a}`;
    out.push({ k, from: a, to: b, text });
  }
  return out;
}

/**
 * The sparkline data of one row from summary.spark (C1b): bucket centers in ms and values, null
 * for an empty bucket. Kp's repeated 3-hour values become one bar per interval. Returns null when
 * the summary has no sparklines.
 */
export function sparkSeries(spark, id) {
  if (!spark || !Array.isArray(spark[id])) return null;
  const t0 = Date.parse(spark.t0);
  const step = (spark.step_s || 1800) * 1e3;
  const ys = spark[id];
  if (id === 'kp') {
    const span = 3 * 3600e3;
    const x = [];
    const y = [];
    for (let k = 0; k < ys.length; k++) {
      const v = ys[k];
      if (v == null) continue;
      const s = Math.floor((t0 + k * step) / span) * span;
      if (x.length && x[x.length - 1] === s) continue;
      x.push(s);
      y.push(v);
    }
    return { x, y, t0, t1: t0 + ys.length * step, step: span };
  }
  return {
    x: ys.map((_, k) => t0 + (k + 0.5) * step),
    y: ys.map((v) => (v == null ? NaN : v)),
    t0,
    t1: t0 + ys.length * step,
    step,
  };
}

/** Finite values of a series. */
const finite = (ys) => ys.filter((v) => Number.isFinite(v));

/**
 * The y axis of a row's sparkline: fixed spans that keep the first storm level in view, widened
 * to fit the data, so a quiet day reads as quiet rather than as noise blown up to full height.
 */
export function sparkAxis(id, ys) {
  const v = finite(ys);
  const lo = v.length ? Math.min(...v) : null;
  const hi = v.length ? Math.max(...v) : null;
  switch (id) {
    case 'protons':
      return {
        type: 'log',
        domain: [Math.min(0.1, lo > 0 ? lo / 1.5 : 0.1), Math.max(100, hi ? hi * 2 : 100)],
        ref: S.levels[0].min,
      };
    case 'xrays':
      return {
        type: 'log',
        domain: [Math.min(1e-8, lo > 0 ? lo / 1.5 : 1e-8), Math.max(1e-4, hi ? hi * 2 : 1e-4)],
        ref: R.levels[0].min,
      };
    case 'kp':
      return { type: 'linear', domain: [0, 9], ref: G.levels[0].min };
    case 'speed':
      return {
        type: 'linear',
        domain: [Math.min(250, lo != null ? lo - 20 : 250), Math.max(650, hi != null ? hi + 20 : 650)],
        ref: null,
      };
    case 'bz': {
      const a = Math.max(10, ...v.map((x) => Math.abs(x) * 1.1));
      return { type: 'linear', domain: [-a, a], ref: 0 };
    }
    default:
      return { type: 'linear', domain: [lo ?? 0, hi ?? 1], ref: null };
  }
}

// ---------------------------------------------------------------- off live (live-ux 7.6)

export const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "20 Nov 2026, 03:10 UTC" of ms; `year: false` drops the year. */
export function whenText(ms, { year = true } = {}) {
  const d = new Date(ms);
  const hm = d.toISOString().slice(11, 16);
  return `${d.getUTCDate()} ${MO[d.getUTCMonth()]}${year ? ' ' + d.getUTCFullYear() : ''}, ${hm} UTC`;
}
/** "17 Nov" of "2026-11-17"; the year too when it is not `thisYear`. */
export function dayText(ymd, thisYear) {
  const d = new Date(`${ymd}T00:00:00Z`);
  if (!Number.isFinite(d.getTime())) return ymd;
  const y = d.getUTCFullYear();
  return `${d.getUTCDate()} ${MO[d.getUTCMonth()]}${y !== thisYear ? ' ' + y : ''}`;
}

/** The feed behind each condition row. */
export const ROW_FEED = Object.freeze({
  protons: 'protons',
  xrays: 'xrays',
  kp: 'kp',
  speed: 'wind',
  bz: 'mag',
});

/**
 * The five condition rows at a recorded time: rows() of the summary as it read then, each with the
 * reason it has no value ({ note }): "No record at this time" in a gap, "Not recorded before 17 Nov"
 * before the feed's first day. A value never stands in for one missing at the clock's time.
 * `cond` is live/conditions.js conditionsAt(). Pure.
 */
export function offRows(cond) {
  const year = new Date(cond.t).getUTCFullYear();
  return rows(cond.summary, cond.t).map((r) => {
    const why = cond.reasons[ROW_FEED[r.id]];
    if (!why) return { ...r, stale: false, age: null };
    const first = cond.first[ROW_FEED[r.id]];
    const note =
      why === 'before_first' && first
        ? `Not recorded before ${dayText(first, year)}`
        : why === 'loading'
          ? 'Loading'
          : 'No record at this time';
    return { ...r, value: '–', unit: '', stale: true, missing: true, age: null, note };
  });
}

/** The replay note (live-ux 7.4 rule 3): while S >= 1 at a recorded time. */
export const REPLAY_NOTE = 'Measured values. The 3D view does not draw measured solar protons.';

/** Who published each feed the historical library imports (services/ingest/library/). */
const ARCHIVE_OF = {
  protons: 'NOAA NCEI',
  xrays: 'NOAA NCEI',
  kp: 'GFZ Potsdam',
  wind: 'NASA OMNI',
  mag: 'NASA OMNI',
};
/**
 * The archives the feeds at a recorded time came from, for a source line: "NOAA NCEI, GFZ
 * Potsdam", or '' when none was imported. `backfilled` is conditionsAt's. Pure.
 */
export function archiveSources(backfilled) {
  return [
    ...new Set(
      Object.keys(backfilled || {})
        .map((id) => ARCHIVE_OF[id])
        .filter(Boolean),
    ),
  ].join(', ');
}
