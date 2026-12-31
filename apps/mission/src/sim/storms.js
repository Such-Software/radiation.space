/**
 * Storms on a cruise: which ones, when, and how their dose arrives over time.
 *
 * Historical cruises meet the Top 30 events of cycle 23 [ref:caltech_sampex_top30_sep] whose NOAA
 * onset falls in the cruise [ref:swpc_sep_list]; the generator lists them per window and transit.
 * Launch now draws storms from the same list (see {@link drawnStorms}).
 *
 * Each storm's >10 MeV profile is the generator's: a log-linear rise from 10 pfu at onset to the
 * peak at maximum, then an exponential decay to all clear at 10 pfu [ref:swpc_scales], with the
 * decay constant set so the profile integrates to the storm's fluence. The share of a storm's
 * dose received between two moments is the share of that integral, so most of the dose arrives
 * after the peak, as in the data.
 */
import { sLevel } from '../../../shared/swpc-scales.js';
import { DAY_MS, HOUR_MS, allStorms, alert, pastWindows, storm as stormById } from '../data.js';
import { setting } from '../settings.js';
import { term } from '../../../shared/terms/term.js';

// ------------------------------------------------------------------ seeded randomness

/** 32-bit FNV-1a hash of a string. */
export function hash(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}
/** mulberry32: a small, fast, deterministic generator in [0, 1). */
export function rng(seed) {
  let a = (typeof seed === 'string' ? hash(seed) : seed) >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ------------------------------------------------------------------ one storm

/** "S16 E08": latitude and central-meridian distance (east negative), as NOAA writes them. */
export function location(lat, lon) {
  if (lat == null && lon == null) return '';
  const p = (x) => String(Math.abs(Math.round(x))).padStart(2, '0');
  return `${lat == null ? '' : (lat < 0 ? 'S' : 'N') + p(lat)}${lon == null ? '' : (lon < 0 ? 'E' : 'W') + p(lon)}`;
}

/**
 * A storm as it plays on a cruise: absolute times (shifted by `shiftMs` for a drawn storm) and its
 * profile.
 */
export function instance(s, { shiftMs = 0, kind = 'historical' } = {}) {
  const onsetMs = Date.parse(s.onset) + shiftMs;
  const riseH = s.profile.rise_h;
  const tauH = s.profile.tau_h;
  const P = Math.max(10.5, s.peak_pfu);
  let flareMs = s.flare && !s.backside ? Date.parse(s.flare.max) + shiftMs : null;
  if (flareMs != null && !(flareMs < onsetMs)) flareMs = null; // no warning before the protons
  const visibleFlare = s.flare && !s.backside;
  return {
    id: s.id,
    kind,
    s: s.s,
    full: s.s >= 3,
    peak: s.peak_pfu,
    flareClass: visibleFlare ? s.flare.class : null,
    xClass: visibleFlare && /^X/.test(s.flare.class),
    where: location(s.lat, s.lon),
    lon: s.lon,
    backside: !!s.backside || !s.flare,
    library: s.spectrum.library || null,
    parent: s.spectrum.parent || null,
    flareMs,
    onsetMs,
    maxMs: onsetMs + riseH * HOUR_MS,
    clearMs: onsetMs + s.profile.clear_h * HOUR_MS,
    riseH,
    tauH,
    P,
    rp: s.rp,
    mSv: s.mSv,
    row: s,
  };
}

/** "S16E08" in words: "16° south, 8° east on the Sun". Either half may be missing. */
export function sunPlace(where) {
  const words = { N: 'north', S: 'south', E: 'east', W: 'west' };
  const parts = [...where.matchAll(/([NSEW])(\d+)/g)].map(([, d, n]) => `${Number(n)}° ${words[d]}`);
  return parts.length ? `${parts.join(', ')} on the Sun` : 'the Sun';
}

/**
 * The banner line for a storm alert that has no flare warning before it, or null when the flare
 * beat already announced it. A front-side flare whose listed maximum is not earlier than the
 * proton onset is still named: it was seen, it just gave no lead time.
 */
export function alertNote(st) {
  if (st.flareMs != null) return null;
  if (st.kind === 'today')
    return `<b>Today's storm.</b> ${term('noaa', 'NOAA')} reports protons now. You fly a cycle-23 storm of the same level.`;
  if (st.backside || !st.flareClass) return '<b>No flare seen from Earth’s side.</b> Protons rising.';
  return `<b>${term('xclass', st.flareClass)} flare</b> at ${sunPlace(st.where)}. Protons already rising.`;
}

/** >10 MeV intensity (pfu) `h` hours after onset. */
export function flux(st, h) {
  if (h <= 0) return 0;
  if (h <= st.riseH) return 10 * Math.pow(st.P / 10, h / st.riseH);
  const v = st.P * Math.exp(-(h - st.riseH) / st.tauH);
  return v >= 10 ? v : 0;
}

/** Share of the storm's fluence (and so of its dose) received by `h` hours after onset, 0 to 1. */
export function received(st, h) {
  if (h <= 0) return 0;
  const L = Math.log(st.P / 10);
  const rise = (st.riseH * (st.P - 10)) / L;
  const total = rise + st.tauH * (st.P - 10);
  if (h <= st.riseH) return (((10 * st.riseH) / L) * (Math.pow(st.P / 10, h / st.riseH) - 1)) / total;
  const s = Math.min(h - st.riseH, st.tauH * L);
  return Math.min(1, (rise + st.tauH * st.P * (1 - Math.exp(-s / st.tauH))) / total);
}
/** Share received at an absolute time. */
export const receivedAt = (st, ms) => received(st, (ms - st.onsetMs) / HOUR_MS);

/** NOAA S level of an intensity in pfu [ref:swpc_scales], from the site's one copy of the thresholds. */
export const sOf = sLevel;

// ------------------------------------------------------------------ storms of a cruise

/** The historical storms and minor alerts of a cycle-23 window's transit. */
export function historicalStorms(win, tr) {
  const storms = (win.storms?.[tr] || []).map((id) => instance(stormById(id)));
  const alerts = (win.alerts?.[tr] || []).map(alert).filter(Boolean);
  return { storms, alerts };
}

/**
 * The cycle-23 window whose mean monthly phi over its Economy cruise is nearest `phi`, and its
 * storm rate per day (decision D16: the simpler rule, no cycle-maximum source needed).
 */
export function analogWindow(phi) {
  let best = null;
  for (const w of pastWindows()) {
    const d = Math.abs(w.phi_mean.eco - phi);
    if (!best || d < best.d) best = { w, d };
  }
  const w = best.w;
  return { win: w, rate: w.storms.eco.length / w.transits.eco.days };
}

/** A Poisson draw with mean `mean`, from a uniform generator. */
function poisson(rand, mean) {
  const L = Math.exp(-mean);
  let k = 0,
    p = 1;
  do {
    k++;
    p *= rand();
  } while (p > L && k < 50);
  return k - 1;
}

/**
 * Storms for a future cruise, drawn by `seed` (the launch date) from the Top 30 at the analog
 * window's rate. Each keeps its own spectrum, peak and profile and is moved, whole, to a drawn day.
 * Everyone who launches on the same day meets the same storms.
 */
export function drawnStorms(seed, depMs, days, phi) {
  const { win, rate } = analogWindow(phi);
  const { maxStorms, minGapDays } = setting('launchNow');
  const rand = rng(`storms:${seed}`);
  const n = Math.min(maxStorms, poisson(rand, rate * days));
  const pool = allStorms().slice();
  const picked = [];
  for (let k = 0; k < n && pool.length; k++) picked.push(pool.splice(Math.floor(rand() * pool.length), 1)[0]);
  const daysUsed = [];
  const out = [];
  for (const s of picked) {
    let day = null;
    for (let tries = 0; tries < 40 && day == null; tries++) {
      const d = 6 + rand() * Math.max(1, days - 18);
      if (daysUsed.every((u) => Math.abs(u - d) >= minGapDays)) day = d;
    }
    if (day == null) continue;
    daysUsed.push(day);
    const onset = Date.parse(s.onset);
    out.push(instance(s, { shiftMs: depMs + day * DAY_MS - onset, kind: 'drawn' }));
  }
  out.sort((a, b) => a.onsetMs - b.onsetMs);
  return { storms: out, analog: win.id, rate };
}

/**
 * The storm that plays when NOAA reports S1 or more at launch: the Top 30 event of the same S
 * level (or the nearest level) whose peak is nearest today's >10 MeV flux, starting at launch.
 */
export function todaysStorm(S, ge10, depMs) {
  if (!(S >= 1)) return null;
  const all = allStorms();
  const level = all.some((s) => s.s === S)
    ? S
    : all.reduce((b, s) => (Math.abs(s.s - S) < Math.abs(b - S) ? s.s : b), 99);
  const target = Math.log10(Math.max(10, ge10 || 10 ** S));
  let best = null;
  for (const s of all.filter((x) => x.s === level)) {
    const d = Math.abs(Math.log10(s.peak_pfu) - target);
    if (!best || d < best.d) best = { s, d };
  }
  const s = best.s;
  const st = instance(s, { shiftMs: depMs + 2 * HOUR_MS - Date.parse(s.onset), kind: 'today' });
  st.flareMs = null;
  return st;
}
