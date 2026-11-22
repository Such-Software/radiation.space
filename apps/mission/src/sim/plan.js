/**
 * planMission(config) -> Plan: everything a cruise needs, decided before launch.
 *
 * Modes: 'n' Launch now (the Mars window open today, or the next one, with today's phi and drawn
 * storms), 'w' a cycle-23 window with its historical storms, 'd' Daily (window and transit chosen
 * by the date, historical storms). The Plan is plain data; the run and the screens read it.
 */
import {
  DAY_MS,
  LIMITS,
  futureWindows,
  launchSample,
  pastWindows,
  phiAt,
  windowById,
  TRANSITS,
  WALLS,
  gcrRate,
} from '../data.js';
import { setting } from '../settings.js';
import { phiNow, phaseWords } from './cycle.js';
import { drawnStorms, historicalStorms, rng, todaysStorm } from './storms.js';
import { shelterFor, panelsToReach, bestPanels, stormAt, sectorDepths } from './dose.js';
import { shipXYZ, rOf } from './ephem.js';

export const dayKey = (ms) => new Date(ms).toISOString().slice(0, 10).replace(/-/g, '');
export const fromDayKey = (k) => Date.UTC(+k.slice(0, 4), +k.slice(4, 6) - 1, +k.slice(6, 8));
const isoDay = (ms) => new Date(ms).toISOString().slice(0, 10);

/** The future window for Launch now: the one open on `todayMs`, else the next. */
export function windowNow(todayMs) {
  const fw = futureWindows();
  const day = Date.parse(isoDay(todayMs));
  return (
    fw.find((w) => day >= Date.parse(w.open) && day <= Date.parse(w.close)) ||
    fw.find((w) => Date.parse(w.open) > day) ||
    fw[fw.length - 1]
  );
}

/** Daily: the window and transit of the day, the same for everyone. */
export function dailyChoice(dayKeyStr) {
  const r = rng(`daily:${dayKeyStr}`);
  const ws = pastWindows();
  return { win: ws[Math.floor(r() * ws.length)].id, tr: TRANSITS[Math.floor(r() * 3)] };
}

/**
 * Times of the two trajectory-correction maneuvers: early in the cruise and a few weeks before
 * arrival, moved off any storm. Their sizes are seeded (game setting).
 */
export function tcmTimes(depMs, days, storms, seed) {
  const busy = (ms) =>
    storms.some((s) => ms >= (s.flareMs ?? s.onsetMs) - DAY_MS && ms <= s.clearMs + DAY_MS);
  let t1 = depMs + Math.max(8, Math.round(0.1 * days)) * DAY_MS;
  let t2 = depMs + (days - Math.max(16, Math.round(0.14 * days))) * DAY_MS;
  for (let k = 0; k < 60 && busy(t1); k++) t1 += 2 * DAY_MS;
  for (let k = 0; k < 60 && busy(t2); k++) t2 -= 2 * DAY_MS;
  if (t2 - t1 < 20 * DAY_MS) t2 = Math.min(depMs + (days - 4) * DAY_MS, t1 + 20 * DAY_MS);
  const r = rng(`tcm:${seed}`);
  const one = (n, ms) => ({
    n,
    ms,
    // where the burn must point (radians, from the ship's starting nose direction), how far off
    // the predicted arrival is, and which way the engine's thrust offset twists the ship
    turn: (r() < 0.5 ? -1 : 1) * (0.9 + r() * 1.5),
    miss: n === 1 ? 1 : 0.6,
    twist: r() < 0.5 ? -1 : 1,
    side: r() * 2 - 1,
  });
  return [one(1, t1), one(2, t2)];
}

/**
 * Build a Plan.
 * @param {object} c config: mode 'n'|'w'|'d', win (window id), tr ('eco'|'std'|'fast'), wall
 *   (g/cm²), seed (YYYYMMDD), now (ms), live (live summary or null)
 */
export function planMission(c) {
  const now = c.now ?? Date.now();
  const tr = TRANSITS.includes(c.tr) ? c.tr : 'eco';
  const wall = WALLS.includes(+c.wall) ? +c.wall : 10;
  let mode = ['n', 'w', 'd'].includes(c.mode) ? c.mode : 'n';
  let win,
    transit,
    seed = c.seed,
    phiFixed = null,
    phiInfo = null,
    storms = [],
    alerts = [],
    analog = null,
    today = null,
    conicMs = null;

  if (mode === 'd') {
    seed = seed && /^\d{8}$/.test(seed) ? seed : dayKey(now);
    const d = dailyChoice(seed);
    win = windowById(d.win);
    transit = win.transits[d.tr];
    c = { ...c, tr: d.tr };
  } else if (mode === 'w') {
    win = windowById(c.win);
    if (!win || win.era !== 'cycle23') win = pastWindows().find((w) => w.id === 2003);
    transit = win.transits[tr];
  } else {
    let launchDay = seed && /^\d{8}$/.test(seed) ? fromDayKey(seed) : Date.parse(isoDay(now));
    win = windowNow(launchDay);
    const inWin = launchDay >= Date.parse(win.open) && launchDay <= Date.parse(win.close);
    if (!inWin) launchDay = Date.parse(win.open);
    const sample = launchSample(win, launchDay);
    transit = sample ? sample[tr] : win.transits[tr];
    // Launch on the day itself; the transfer is the window's sample nearest it (samples are three
    // days apart, so the burn and the flight time are those of a launch at most a day or two away).
    conicMs = Date.parse(transit.dep);
    transit = { ...transit, dep: isoDay(launchDay) };
    seed = dayKey(launchDay);
    phiInfo = phiNow(c.live || null, now);
    phiFixed = phiInfo.phi;
  }
  const trKey = mode === 'd' ? c.tr : tr;
  const depMs = Date.parse(transit.dep);
  const days = transit.days;
  const arrMs = depMs + days * DAY_MS;
  if (mode !== 'n') seed = mode === 'd' ? seed : dayKey(depMs);

  if (win.era === 'cycle23') {
    const h = historicalStorms(win, trKey);
    storms = h.storms;
    alerts = h.alerts.map((a) => ({ ...a, ms: Date.parse(a.onset) }));
  } else {
    const d = drawnStorms(seed, depMs, days, phiFixed);
    storms = d.storms;
    analog = d.analog;
    const S = c.live?.feeds?.scales?.S;
    const ge10 = c.live?.feeds?.protons?.ge10;
    if (c.liveFresh && S >= 1) {
      today = todaysStorm(S, ge10, depMs);
      if (today) storms = [today, ...storms.filter((s) => s.onsetMs - depMs > 14 * DAY_MS)];
    }
  }
  storms.sort((a, b) => a.onsetMs - b.onsetMs);

  const shelter = shelterFor(wall);
  const panels = setting('panels')[trKey];
  const guideline = days < 183 ? LIMITS.shelter_gcm2.under_6_months : LIMITS.shelter_gcm2.over_6_months;
  const phiMean = phiFixed ?? win.phi_mean?.[trKey] ?? phiAt(depMs);

  return {
    mode,
    winId: win.id,
    era: win.era,
    tr: trKey,
    wall,
    seed,
    depMs,
    arrMs,
    days,
    conic: transit.conic,
    conicMs: conicMs ?? depMs, // epoch of the conic's mean anomaly
    dv: transit.dv,
    vinfDep: transit.vinf_dep,
    vinfArr: transit.vinf_arr,
    phiFixed,
    phiInfo,
    phiMean,
    phase: phaseWords(phiMean),
    storms,
    alerts,
    analog,
    today,
    shelter,
    panels,
    guideline,
    canReach: panelsToReach(wall, shelter, guideline) <= panels,
    tcms: tcmTimes(depMs, days, storms, seed),
    open: win.open,
    close: win.close,
  };
}

/** phi (MV) on a cruise at `ms`. */
export const phiOn = (plan, ms) => plan.phiFixed ?? phiAt(ms);
/** Heliocentric distance of the ship at `ms`, AU. */
export const rOn = (plan, ms) => rOf(shipAt(plan, ms));
/** The ship's heliocentric position at `ms` (the conic is propagated from its own epoch). */
export const shipAt = (plan, ms) => shipXYZ(plan.conic, plan.conicMs, ms - plan.depMs + plan.conicMs);

/**
 * The crew's dose for a plan without playing it, mSv: cosmic rays behind the hull every day, and
 * each storm either behind the hull (`shelter: false`) or in a shelter with the panels placed by
 * {@link bestPanels} (`shelter: true`). Used by the Plan summary and the result's what-ifs.
 */
export function estimate(plan, { wall = plan.wall, shelter = true, stormsToo = true } = {}) {
  let gcr = 0;
  const step = 2;
  for (let d = 0; d < plan.days; d += step) {
    const ms = plan.depMs + (d + step / 2) * DAY_MS;
    gcr += gcrRate(phiOn(plan, ms), Math.max(1, rOn(plan, ms)), wall) * Math.min(step, plan.days - d);
  }
  let storm = 0;
  if (stormsToo) {
    const sh = shelterFor(wall);
    for (const st of plan.storms) {
      if (!shelter) storm += stormAt(st, [wall]);
      else storm += stormAt(st, sectorDepths(wall, sh, bestPanels(st, wall, sh, plan.panels)));
    }
  }
  return { gcr, storm, total: gcr + storm };
}

/** Wall mass, tonnes, for the habitat area (game setting). */
export const wallMassT = (wall) => (wall * 10 * setting('habitatArea')) / 1000;
