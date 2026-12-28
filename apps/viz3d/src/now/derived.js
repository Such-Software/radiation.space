/**
 * The model's dose now, as the Now card and its Details read it: the server's derived product
 * (services/ingest/derive.mjs; docs/architecture/live-data.md, "Dose now"), never a number the
 * page computes for the card. Pure functions, no DOM.
 *
 * Two shapes arrive. The summary's compact entry is enough for the card's first paint:
 *
 *   summary.derived = { t, valid_until, rev,
 *     iss: [mGy_day, mSv_day, sep_uSv_h, sep_event_mSv, mSv_range], deep: [...],
 *     inputs: { phi: [value, src, month], kp: [value, src, t], sep: null | { since, ... }, solar },
 *     flags: [code, ...] }
 *
 * and latest/derived.json, fetched when Details opens, adds per input `value`, `measured` and a
 * `basis` string printed as it is, per place a label, a likely range and the storm part. Where only
 * the compact entry is at hand, the basis of each input is written here from its source code, in
 * the same words; where neither is valid the card says "Dose model unavailable" and Details lists
 * the inputs the page's own model uses, each marked assumed.
 */
import { kpText } from '../../../shared/kp.js';
import { MO } from './model.js';

/** The places on the card, in order, with their short names. */
export const PLACES = [
  { id: 'iss', name: 'ISS crew', inline: 'ISS crew', long: 'ISS crew, inside the station' },
  { id: 'deep', name: 'Deep space', inline: 'deep space', long: 'Deep space near Earth, behind 10 g/cm² Al' },
];

/** A dose with at most two significant digits: 0.61, 1.1, 12; "–" when missing. */
export function dose2(x) {
  if (x == null || !Number.isFinite(x)) return '–';
  if (x === 0) return '0';
  const a = Math.abs(x);
  if (a >= 10) return Math.round(x).toLocaleString('en-US');
  return String(Number(x.toPrecision(2)));
}

const utc = (iso) => (iso ? `${String(iso).slice(11, 16)} UTC` : '');
/** "2025-12" as "Dec 2025". */
const monthText = (ym) => {
  const m = /^(\d{4})-(\d{2})/.exec(ym || '');
  return m ? `${MO[+m[2] - 1]} ${m[1]}` : '';
};

/** Basis words for an input source code, when only the compact entry is at hand. */
const PHI_SRC = {
  monthly: (month) =>
    `newest published monthly value${month ? ` (${monthText(month)})` : ''}, Usoskin et al. (2017) series`,
  nowcast: () => 'neutron-monitor nowcast',
  default: () => 'assumed, explorer default',
};
const KP_SRC = {
  swpc_3h: 'SWPC preliminary Kp',
  swpc_1m_estimate: "SWPC's running estimate for the interval in progress",
  gfz_definitive: 'GFZ Potsdam definitive Kp',
  default: 'assumed, no recent measurement',
};

/** True while the document is present and inside its valid_until at `now`. */
export function isValid(doc, now) {
  return !!(doc && doc.valid_until && Date.parse(doc.valid_until) > now);
}

/** Kp the probe assumes without a measurement: the value it always used. */
export const KP_DEFAULT = 2;

/**
 * Kp for the probe's cutoffs (the Dose and spectra drawer), and so for the inputs Details lists
 * when there is no server dose: the server's (the Now card's dose input) while the clock is live
 * and the derived product is valid, else SWPC's newest 3-hour value while it is current, else the
 * default. Off live it is the one the server's dose used at the clock's time (`replay`, a compact
 * entry of its history, live/dosehistory.js), else the default.
 * { value, measured, basis }. Pure.
 */
export function kpForProbe({ live, summary, now, replay = null }) {
  const none = (why) => ({ value: KP_DEFAULT, measured: false, basis: `assumed, Kp ${KP_DEFAULT}: ${why}` });
  if (!live) {
    const k = replay && replay.inputs && replay.inputs.kp;
    if (k && Number.isFinite(k[0]) && k[1] !== 'default')
      return {
        value: k[0],
        measured: true,
        basis: `Kp ${kpText(k[0])}, ${KP_SRC[k[1]] || 'measured'}, as the card's dose for this time`,
      };
    return none(replay ? 'no measurement at this time' : 'the clock is not live');
  }
  const d = summary && summary.derived;
  const k = d && isValid(d, now) && d.inputs && d.inputs.kp;
  if (k && Number.isFinite(k[0]) && k[1] !== 'default')
    return { value: k[0], measured: true, basis: `Kp ${kpText(k[0])}, the value the Now card's dose uses` };
  const f = summary && summary.feeds && summary.feeds.kp;
  const current = f && f.newest && !(f.valid_until && now > Date.parse(f.valid_until));
  if (current && Number.isFinite(f.kp))
    return { value: f.kp, measured: true, basis: `Kp ${kpText(f.kp)}, SWPC 3-hour` };
  return none('no current measurement');
}

/**
 * φ for the Dose and spectra drawer: the one the visitor or the link set, else, while the clock is
 * live and the server's dose is valid, the server's (the Now card's dose input), so the drawer and
 * the card compute the same present; off live, the one of the server's dose for the clock's time
 * (`replay`); else the scene's own. `origin` is who set the scene's φ
 * (live/adjust.js). { value, basis, server }. Pure.
 */
export function phiForProbe({ live, summary, now, phi, origin, replay = null }) {
  if (origin === 'you' || origin === 'link')
    return { value: phi, basis: `set by ${origin === 'you' ? 'you' : 'the link'}`, server: false };
  const d = live ? summary && summary.derived : replay;
  const p = d && (!live || isValid(d, now)) && d.inputs && d.inputs.phi;
  if (p && Number.isFinite(p[0])) {
    const month = monthText(p[2]);
    return {
      value: Math.round(p[0]),
      basis: `${p[1] === 'monthly' ? 'published monthly value' : 'published'}${month ? `, ${month}` : ''}, as the Now card's dose${live ? '' : ' for this time'}`,
      server: true,
    };
  }
  return {
    value: phi,
    basis: live ? 'assumed, no current server value' : 'assumed, the clock is not live',
    server: false,
  };
}

/**
 * A place from the compact array [mGy_day, mSv_day, sep_uSv_h, sep_event_mSv, mSv_range]; an
 * entry written before the range was added has four.
 */
function fromCompact(a) {
  if (!Array.isArray(a)) return null;
  const [mGy, mSv, uSv, ev, r] = a;
  const okRange = Array.isArray(r) && r.length === 2 && r.every(Number.isFinite) && r[1] > 0;
  return {
    mGy_day: Number.isFinite(mGy) ? mGy : null,
    mSv_day: Number.isFinite(mSv) ? mSv : null,
    range: okRange ? { mSv: r } : null,
    sep: Number.isFinite(uSv) || Number.isFinite(ev) ? { uSv_h: uSv ?? null, event_mSv: ev ?? null } : null,
    flags: [],
  };
}

/** A place from the full document. */
function fromFull(p) {
  if (!p || typeof p !== 'object') return null;
  return {
    mGy_day: Number.isFinite(p.mGy_day) ? p.mGy_day : null,
    mSv_day: Number.isFinite(p.mSv_day) ? p.mSv_day : null,
    range: p.range || null,
    bias: p.bias || null,
    label: p.label || null,
    sep: p.sep || null,
    flags: Array.isArray(p.flags) ? p.flags : [],
  };
}

/** Text of a flag code, or null for a code this page has no words for (shown nowhere). */
export const flagWords = (code) => (FLAG_TEXT[code] ? FLAG_TEXT[code].text : null);
let FLAG_TEXT = {};
/**
 * Give this module the flags' words (apps/shared/inputs/flags.js). The 3D scene provides them
 * (RS_APP 'flags'), so the 3.7 kB of words stay out of the page's first script; until then a flag
 * has no words and Details lists none.
 */
export function useFlagWords(flags) {
  FLAG_TEXT = flags || {};
}

/**
 * The input rows of "What the model uses now", from the full document's inputs when present
 * (basis verbatim), else from the compact entry. Each row: { key, label, value, state, basis }
 * with state 'measured', 'assumed', 'published' or 'not modeled yet'.
 */
export function inputRows({ full, compact, wind, sLevel = 0 }) {
  const fi = full && full.inputs;
  const ci = compact && compact.inputs;
  const flags = [...((full && full.flags) || []), ...((compact && compact.flags) || [])];
  const rows = [];
  const state = (inp, basis) =>
    inp && inp.measured ? 'measured' : /^assumed/.test(basis || '') ? 'assumed' : 'published';

  // Kp
  if (fi && fi.kp) {
    rows.push({
      key: 'kp',
      label: 'Kp',
      value: kpText(fi.kp.value),
      state: state(fi.kp, fi.kp.basis),
      basis: fi.kp.basis || '',
    });
  } else if (ci && Array.isArray(ci.kp)) {
    const [v, src, t] = ci.kp;
    const measured = src && src !== 'default';
    rows.push({
      key: 'kp',
      label: 'Kp',
      value: kpText(v),
      state: measured ? 'measured' : 'assumed',
      // The time of a 3-hour value is its interval's start; of the running estimate, its newest minute.
      basis:
        (KP_SRC[src] || src || '') +
        (measured && t
          ? src === 'swpc_1m_estimate'
            ? `, as of ${utc(t)}`
            : `, interval from ${utc(t)}`
          : ''),
    });
  }
  // phi
  if (fi && fi.phi) {
    rows.push({
      key: 'phi',
      label: 'φ',
      value: `${Math.round(fi.phi.value)} MV`,
      state: state(fi.phi, fi.phi.basis),
      basis: fi.phi.basis || '',
    });
  } else if (ci && Array.isArray(ci.phi)) {
    const [v, src, month] = ci.phi;
    const basis = (PHI_SRC[src] || (() => src || ''))(month);
    rows.push({
      key: 'phi',
      label: 'φ',
      value: `${Math.round(v)} MV`,
      state: src === 'nowcast' ? 'measured' : /^assumed/.test(basis) ? 'assumed' : 'published',
      basis,
    });
  }
  // trapped belts
  const solar = fi && fi.solar ? fi.solar.value : ci ? ci.solar : null;
  if (solar) {
    const basis = (fi && fi.solar && fi.solar.basis) || `assumed, AP8/AE8 ${String(solar).toUpperCase()}`;
    rows.push({
      key: 'solar',
      label: 'Belts',
      value: `AP8/AE8 ${String(solar).toUpperCase()}`,
      state: fi && fi.solar && fi.solar.measured ? 'measured' : 'assumed',
      basis,
    });
  }
  // solar protons
  const sep = fi ? fi.sep : ci ? ci.sep : undefined;
  if (sep !== undefined) {
    if (sep) {
      rows.push({
        key: 'sep',
        label: 'Solar protons',
        value: '',
        state: 'measured',
        basis:
          sep.basis ||
          `fitted to the GOES proton channels${sep.since ? `, event since ${utc(sep.since)}` : ''}`,
      });
    } else if (flags.includes('sep_not_modeled') || sLevel > 0) {
      rows.push({
        key: 'sep',
        label: 'Solar protons',
        value: '',
        state: 'not modeled yet',
        basis: "this storm's protons are not in the dose",
      });
    } else {
      rows.push({
        key: 'sep',
        label: 'Solar protons',
        value: 'none',
        state: 'measured',
        basis: 'no solar particle event in progress',
      });
    }
  }
  // the solar wind: measured, and it moves only the magnetopause
  if (wind) rows.push(windRow(wind, fi && fi.wind));
  return rows;
}

/** The wind row: what L1 measures, and that it shapes the magnetopause only. */
function windRow(wind, fw) {
  const parts = [];
  if (Number.isFinite(wind.pressure)) parts.push(`${wind.pressure.toFixed(2)} nPa`);
  if (Number.isFinite(wind.bz)) parts.push(`Bz ${(wind.bz > 0 ? '+' : '') + wind.bz.toFixed(1)} nT`);
  return {
    key: 'wind',
    label: 'Wind',
    value: parts.join(', ') || '–',
    state: wind.fresh ? 'measured' : 'assumed',
    basis: wind.fresh
      ? (fw && fw.basis) || 'shapes the magnetopause; does not change this dose'
      : 'no recent measurement; defaults shape the magnetopause',
  };
}

/**
 * The inputs the page's own model uses when there is no derived product: the explorer's
 * defaults or the values set on the page, each marked for what it is. `page` is the scene's
 * conditions ({ phi, solar, origin: { phi, solar } }) or null before the scene has loaded; `kp`
 * is what the probe uses (kpForProbe), so a measured Kp is listed as measured.
 */
export function pageInputRows(page, wind, kp = null) {
  const phi = page ? page.phi : 600;
  const solar = page ? page.solar : 'min';
  const o = (page && page.origin) || {};
  const by = (k, dflt) => (o[k] === 'you' ? 'set by you' : o[k] === 'link' ? 'set by the link' : dflt);
  const rows = [
    kp && kp.measured
      ? {
          key: 'kp',
          label: 'Kp',
          value: kpText(kp.value),
          state: 'measured',
          basis: kp.basis.replace(/^Kp [^,]*, /, ''),
        }
      : {
          key: 'kp',
          label: 'Kp',
          value: String(KP_DEFAULT),
          state: 'assumed',
          basis: `assumed, the probe's default${kp ? kp.basis.replace(/^assumed, Kp [\d.]+/, '') : ''}`,
        },
    {
      key: 'phi',
      label: 'φ',
      value: `${Math.round(phi)} MV`,
      state: o.phi === 'you' || o.phi === 'link' ? by('phi') : 'assumed',
      basis: o.phi === 'you' || o.phi === 'link' ? by('phi') : 'assumed, explorer default',
    },
    {
      key: 'solar',
      label: 'Belts',
      value: `AP8/AE8 ${String(solar).toUpperCase()}`,
      state: o.solar === 'you' || o.solar === 'link' ? by('solar') : 'assumed',
      basis:
        o.solar === 'you' || o.solar === 'link'
          ? by('solar')
          : `assumed, AP8/AE8 ${String(solar).toUpperCase()}`,
    },
    { key: 'sep', label: 'Solar protons', value: '', state: 'not modeled yet', basis: 'not modeled yet' },
  ];
  if (wind) rows.push(windRow(wind, null));
  return rows;
}

/**
 * The dose now, for the card and Details: { ok, reason, t, valid_until, places, flags, storm }.
 * `summary` is the live summary, `full` latest/derived.json or null, `sLevel` the measured S level
 * now (0 when quiet or unknown). ok is false with reason 'absent' (no product) or 'stale' (past
 * its valid_until), and then the card prints "Dose model unavailable".
 */
export function doseNow({ summary, full, now, sLevel = 0 }) {
  const compact = summary && summary.derived;
  const fullOk = isValid(full, now);
  const compactOk = isValid(compact, now);
  if (!fullOk && !compactOk)
    return { ok: false, reason: compact || full ? 'stale' : 'absent', places: [], flags: [], storm: null };
  // The full document is used only when it is the same run as the summary entry (or newer).
  const useFull = fullOk && (!compactOk || Date.parse(full.t) >= Date.parse(compact.t));
  const src = useFull ? full : compact;
  // The compact entry keeps the event's times once, under inputs.sep; the full one per place.
  const cs = !useFull && compact.inputs && compact.inputs.sep;
  const places = PLACES.map((p) => {
    const v = useFull ? fromFull(full.places && full.places[p.id]) : fromCompact(compact[p.id]);
    if (v && v.sep && cs)
      Object.assign(v.sep, { since: cs.since || null, counted_from: cs.counted_from || null });
    return v && v.mSv_day != null ? { ...p, ...v } : null;
  }).filter(Boolean);
  if (!places.length) return { ok: false, reason: 'absent', places: [], flags: [], storm: null };
  const codes = [...new Set([...(src.flags || []), ...places.flatMap((p) => p.flags || [])])];
  const flags = codes.map((code) => ({ code, text: flagWords(code) }));
  // The storm part: rates now where the model has the event, else the line that it does not.
  const withSep = places.filter(
    (p) => p.sep && (Number.isFinite(p.sep.uSv_h) || Number.isFinite(p.sep.event_mSv)),
  );
  let storm = null;
  if (withSep.length) storm = { kind: 'rates', places: withSep };
  else if (sLevel > 0 || codes.includes('sep_not_modeled')) storm = { kind: 'missing' };
  return {
    ok: true,
    reason: null,
    source: useFull ? 'full' : 'summary',
    t: src.t,
    valid_until: src.valid_until,
    rev: useFull ? full.model && full.model.rev : compact.rev,
    places,
    flags,
    storm,
  };
}

/** "14:05 UTC 22 Nov": a time with its day, since an event can run for days. */
const utcDay = (iso) => {
  const d = new Date(iso);
  return Number.isFinite(d.getTime()) ? `${utc(iso)} ${d.getUTCDate()} ${MO[d.getUTCMonth()]}` : '';
};
/**
 * From when an event dose is counted: the first run that saw the event (counted_from), which is
 * where the sum starts; the event's start too when counting began more than 25 minutes after it
 * (the sep_event_partial rule of services/ingest/physics.mjs). The same words in either path.
 */
export function countedText(s) {
  const from = s.counted_from || s.since;
  if (!from) return ' so far';
  const late = s.since && s.counted_from && Date.parse(s.counted_from) - Date.parse(s.since) > 25 * 60e3;
  return late ? ` since ${utcDay(from)} (the event began ${utcDay(s.since)})` : ` since ${utcDay(from)}`;
}

/** A storm leads a place's dose line once it raises the rate this many times above the quiet one. */
export const STORM_LEADS = 1.5;

/**
 * What the dose line prints for a place, in mSv/day. Quiet: the likely range. In a storm that
 * raises the rate (STORM_LEADS): the storm's rate and the quiet one together, which add up
 * (live-data.md, "Dose now"), and how many times the quiet rate that is; the quiet range beside a
 * storm's name would read as the storm's dose. Pure.
 * { kind: 'storm', total, times } or { kind: 'quiet' }.
 */
export function doseLine(p) {
  const perDay = p.sep && Number.isFinite(p.sep.uSv_h) ? (p.sep.uSv_h * 24) / 1000 : 0;
  const total = p.mSv_day + perDay;
  if (p.mSv_day > 0 && total >= STORM_LEADS * p.mSv_day)
    return { kind: 'storm', total, times: timesText(total / p.mSv_day) };
  return { kind: 'quiet' };
}
/** "about 4×", "about 100×": one significant digit, since each rate is good to a factor of a few. */
const timesText = (x) => `about ${x < 2 ? x.toFixed(1) : +x.toPrecision(1)}×`;

/**
 * The storm sentence of the dose line (µSv/h is allowed here only, D6), or null. `lead` names the
 * moment: now, or then in a replay. Where the rows already lead with the storm (`leads`), the
 * sentence says what they add up and gives only the dose since the event began.
 */
export function stormText(storm, lead = 'Storm protons now', leads = false) {
  if (!storm) return null;
  if (storm.kind === 'missing') return "Does not include this storm's protons yet.";
  if (leads) {
    const sums = storm.places.filter((p) => Number.isFinite(p.sep.event_mSv));
    const since = sums.length ? countedText(sums[0].sep) : '';
    const list = sums.map((p) => `${p.inline} ${dose2(p.sep.event_mSv)} mSv`).join(', ');
    return `Storm and background at this hour's rate.${list ? ` From the storm${since}: ${list}.` : ''}`;
  }
  const parts = storm.places
    .slice()
    .sort((a, b) => (a.id === 'deep' ? -1 : b.id === 'deep' ? 1 : 0))
    .map((p) => {
      const s = p.sep;
      const rate = Number.isFinite(s.uSv_h) ? `${dose2(s.uSv_h)} µSv/h` : '';
      const ev = Number.isFinite(s.event_mSv) ? `${dose2(s.event_mSv)} mSv${countedText(s)}` : '';
      return `${p.inline} ${[rate, ev].filter(Boolean).join(', ')}`;
    });
  return `${lead}: ${parts.join('; ')}.`;
}

/** "likely 0.37 to 1.1 mSv/day" for a place with a range (", the model likely low" with a bias), else ''. */
export function rangeText(p) {
  const r = p.range && p.range.mSv;
  if (!Array.isArray(r) || !(r[1] > 0)) return '';
  return `likely ${dose2(r[0])} to ${dose2(r[1])} mSv/day${p.bias === 'low' ? ', the model likely low' : ''}`;
}
