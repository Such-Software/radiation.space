/**
 * The mission clock: a deterministic, DOM-free integration of the crew's dose along a Plan.
 *
 * The clock runs in true mission time; how fast it runs in play time is a game setting that
 * changes with what is happening (cruise, a storm's flare, its rise, its decay, fast-forward).
 * Each step the game says where each of the four crew is ('hab' or 'shelter') and how many panels
 * stand in each shelter sector; the run adds cosmic-ray dose at the current phi and distance, and
 * each active storm's dose in proportion to the share of its fluence that arrived in the step.
 *
 * step() returns the events that happened: flare, alert, onset, peak, clear (with a debrief),
 * ticker (a minor NOAA alert), tcm (the clock holds until resumed) and arrive.
 */
import { DAY_MS, HOUR_MS } from '../data.js';
import { setting } from '../settings.js';
import { depthsAt, gcrAt, stormAt, sectorDepths, thinnest } from './dose.js';
import { flux, receivedAt, sOf } from './storms.js';
import { phiOn, rOn } from './plan.js';

const PHASE = { pending: 0, flare: 1, rise: 2, decay: 3, clear: 4 };
export const CREW = ['You', 'Ana', 'Kofi', 'Mei'];

export class Run {
  /**
   * @param {object} plan from planMission
   * @param {{reduced?: boolean}} [opts] reduced motion: a slower storm clock
   */
  constructor(plan, { reduced = false } = {}) {
    this.plan = plan;
    this.reduced = reduced;
    this.t = plan.depMs;
    this.done = false;
    this.hold = false;
    this.persons = CREW.map((name) => ({ name, gcr: 0, storm: 0 }));
    this.panels = plan.shelter.map(() => 0);
    this.rack = plan.panels;
    this.storms = plan.storms.map((st) => ({ st, phase: PHASE.pending, start: st.flareMs ?? st.onsetMs }));
    this.alertIdx = 0;
    this.tcmIdx = 0;
    this.ff = null;
    this.episode = null;
    this.episodes = [];
    this.checks = []; // guideline check at each full storm's peak
    this.samples = [];
    this.lastSampleMs = -Infinity;
    this.sample(true);
  }

  get day() {
    return (this.t - this.plan.depMs) / DAY_MS;
  }
  get phi() {
    return phiOn(this.plan, this.t);
  }
  get r() {
    return Math.max(1, rOn(this.plan, this.t));
  }
  /** Nothing is under way: no storm, no course correction, no arrival. The flight can be saved here. */
  get resting() {
    return !this.done && !this.hold && !this.episode && !this.active().length;
  }

  /**
   * The run as plain data, to save. Only while resting: every storm is then pending or clear, and
   * the panels are in the rack, so neither needs more than a phase.
   */
  snapshot() {
    if (!this.resting) throw new Error('a run is saved only while nothing is under way');
    const { t, persons, alertIdx, tcmIdx, episodes, checks, samples, lastSampleMs } = this;
    const storms = this.storms.map((s) => s.phase);
    return { t, persons, storms, alertIdx, tcmIdx, episodes, checks, samples, lastSampleMs };
  }

  /** The run `snapshot()` saved, ready to go on. Throws when the snapshot does not fit the plan. */
  static restore(plan, snap, opts) {
    const run = new Run(plan, opts);
    const whole = (x, max) => Number.isInteger(x) && x >= 0 && x <= max;
    const fits =
      [plan.storms, plan.alerts, plan.tcms, plan.shelter].every(Array.isArray) &&
      ['depMs', 'arrMs', 'conicMs', 'days', 'wall', 'panels', 'guideline', 'dv', 'vinfArr'].every((k) =>
        Number.isFinite(plan[k]),
      ) &&
      snap.t >= plan.depMs &&
      snap.t < plan.arrMs &&
      Number.isFinite(snap.lastSampleMs) &&
      snap.persons.length === CREW.length &&
      snap.persons.every((p) => Number.isFinite(p.gcr) && Number.isFinite(p.storm)) &&
      snap.storms.length === run.storms.length &&
      snap.storms.every((p) => p === PHASE.pending || p === PHASE.clear) &&
      whole(snap.alertIdx, plan.alerts.length) &&
      whole(snap.tcmIdx, plan.tcms.length) &&
      [snap.episodes, snap.checks, snap.samples].every(Array.isArray) &&
      snap.samples.length > 0;
    if (!fits) throw new Error('the saved run does not fit its plan');
    run.t = snap.t;
    run.persons = snap.persons.map((p, i) => ({ name: CREW[i], gcr: p.gcr, storm: p.storm }));
    run.storms.forEach((s, i) => (s.phase = snap.storms[i]));
    run.alertIdx = snap.alertIdx;
    run.tcmIdx = snap.tcmIdx;
    run.episodes = snap.episodes.slice();
    run.checks = snap.checks.slice();
    run.samples = snap.samples.slice();
    run.lastSampleMs = snap.lastSampleMs;
    return run;
  }

  /** Storms whose beat is on: from the flare (or the onset) to all clear. */
  active() {
    return this.storms.filter((s) => s.phase > PHASE.pending && s.phase < PHASE.clear);
  }
  depths(loc) {
    return depthsAt(loc, this.plan.wall, this.plan.shelter, this.panels);
  }
  /** Cosmic-ray dose rate in the habitat now, mSv/day. */
  rateNow(loc = 'hab') {
    return gcrAt(this.depths(loc), this.phi, this.r);
  }
  /** >10 MeV intensity now, pfu, the highest of the active storms. */
  fluxNow() {
    let f = 0;
    for (const s of this.active()) f = Math.max(f, flux(s.st, (this.t - s.st.onsetMs) / HOUR_MS));
    return f;
  }
  sNow() {
    return sOf(this.fluxNow());
  }

  /** Play-time speed, mission hours per second of play. */
  rate() {
    const cfg = setting('stormClock');
    const short = setting('shortStorm');
    const act = this.active();
    if (!act.length) return 24 / setting('playSecPerDay');
    if (this.ff) return this.ff.rate;
    let r = Infinity;
    for (const { st, phase } of act) {
      const s = st.full ? cfg : { ...cfg, ...short };
      let x;
      if (phase === PHASE.flare)
        x = Math.max(cfg.flareMinPerSec / 60, (st.onsetMs - st.flareMs) / HOUR_MS / s.flareMaxSec);
      else if (phase === PHASE.rise) x = Math.max(cfg.riseMinHPerSec, st.riseH / s.riseMaxSec);
      else x = (st.clearMs - st.maxMs) / HOUR_MS / cfg.decaySec;
      r = Math.min(r, x);
    }
    // A beat that has run long (overlapping storms, many trips to the rack) speeds up, so a
    // cruise is never held for minutes; the storm clock on screen still shows true storm time.
    const over = this.episode ? this.episode.play - cfg.longBeatSec : 0;
    if (over > 0) r *= 1 + over / cfg.longBeatRampSec;
    return this.reduced ? r / 1.5 : r;
  }

  /** Fast-forward the rest of the storm beat (in the shelter, ready). */
  fastForward() {
    const act = this.active();
    if (!act.length || this.ff) return false;
    const end = Math.max(...act.map((s) => s.st.clearMs));
    this.ff = { rate: Math.max(1, (end - this.t) / HOUR_MS / setting('stormClock').ffSec) };
    return true;
  }

  nextBoundary() {
    let b = this.plan.arrMs;
    const consider = (x) => {
      if (x != null && x > this.t && x < b) b = x;
    };
    for (const s of this.storms) {
      if (s.phase === PHASE.clear) continue;
      consider(s.start);
      consider(s.st.onsetMs);
      consider(s.st.maxMs);
      consider(s.st.clearMs);
    }
    if (this.alertIdx < this.plan.alerts.length) consider(this.plan.alerts[this.alertIdx].ms);
    if (this.tcmIdx < this.plan.tcms.length) consider(this.plan.tcms[this.tcmIdx].ms);
    return b;
  }

  /**
   * Advance by `dt` seconds of play.
   * @param {number} dt seconds
   * @param {{locs: string[], ff?: boolean}} ctx where each of the four crew is
   * @returns {object[]} events
   */
  step(dt, ctx) {
    if (this.done || this.hold) return [];
    const ev = [];
    if (ctx.ff && this.episode && !this.ff && this.fastForward()) ev.push({ type: 'ff' });
    const t0 = this.t;
    if (this.episode) this.episode.play += dt;
    let t1 = t0 + this.rate() * dt * HOUR_MS;
    const nb = this.nextBoundary();
    if (t1 > nb) t1 = nb;
    this.integrate(t0, t1, ctx.locs);
    this.t = t1;
    this.events(ev);
    this.sample(false);
    return ev;
  }

  integrate(t0, t1, locs) {
    const dDays = (t1 - t0) / DAY_MS;
    const phi = phiOn(this.plan, t0),
      r = Math.max(1, rOn(this.plan, t0));
    const cache = {};
    const live = this.storms.filter((s) => s.st.onsetMs < t1 && s.st.clearMs > t0);
    for (let i = 0; i < this.persons.length; i++) {
      const loc = locs[i] || 'hab';
      if (!cache[loc]) {
        const d = this.depths(loc);
        cache[loc] = {
          gcr: gcrAt(d, phi, r),
          storm: live.map((s) => stormAt(s.st, d) * (receivedAt(s.st, t1) - receivedAt(s.st, t0))),
        };
      }
      const c = cache[loc];
      this.persons[i].gcr += c.gcr * dDays;
      for (const x of c.storm) this.persons[i].storm += x;
    }
  }

  events(ev) {
    const t = this.t;
    for (const s of this.storms) {
      const st = s.st;
      if (s.phase === PHASE.pending && s.start <= t) {
        if (st.flareMs != null) {
          s.phase = PHASE.flare;
          ev.push({ type: 'flare', st }, { type: 'alert', st });
        } else {
          s.phase = PHASE.rise;
          ev.push({ type: 'alert', st }, { type: 'onset', st });
        }
        this.ff = null;
        if (!this.episode) this.openEpisode();
        this.episode.storms.push(st);
      }
      if (s.phase === PHASE.flare && st.onsetMs <= t) {
        s.phase = PHASE.rise;
        ev.push({ type: 'onset', st });
      }
      if (s.phase === PHASE.rise && st.maxMs <= t) {
        s.phase = PHASE.decay;
        if (st.full) {
          const d = sectorDepths(this.plan.wall, this.plan.shelter, this.panels);
          this.checks.push({ id: st.id, thinnest: thinnest(d), ok: thinnest(d) >= this.plan.guideline });
        }
        ev.push({ type: 'peak', st });
      }
      if (s.phase === PHASE.decay && st.clearMs <= t) s.phase = PHASE.clear;
    }
    if (this.episode && !this.active().length) ev.push({ type: 'clear', debrief: this.closeEpisode() });
    while (this.alertIdx < this.plan.alerts.length && this.plan.alerts[this.alertIdx].ms <= t)
      ev.push({ type: 'ticker', alert: this.plan.alerts[this.alertIdx++] });
    if (this.tcmIdx < this.plan.tcms.length && this.plan.tcms[this.tcmIdx].ms <= t) {
      ev.push({ type: 'tcm', tcm: this.plan.tcms[this.tcmIdx++] });
      this.hold = true;
    }
    if (t >= this.plan.arrMs) {
      this.done = true;
      ev.push({ type: 'arrive' });
    }
  }

  openEpisode() {
    this.episode = {
      startMs: this.t,
      play: 0, // seconds of play the beat has taken
      storms: [],
      start: this.persons.map((p) => p.storm),
    };
  }

  /** Close a storm beat: what it cost each person, and what it would have cost with no shelter. */
  closeEpisode() {
    const e = this.episode;
    this.episode = null;
    this.ff = null;
    const got = this.persons.map((p, i) => p.storm - e.start[i]);
    const hull = e.storms.reduce((a, st) => a + stormAt(st, [this.plan.wall]), 0);
    const out = {
      storms: e.storms.map((s) => s.id),
      startMs: e.startMs,
      endMs: this.t,
      you: got[0],
      crew: Math.max(...got.slice(1)),
      noShelter: hull,
      maxS: Math.max(...e.storms.map((s) => s.s)),
    };
    this.episodes.push(out);
    return out;
  }

  sample(force) {
    const inStorm = !!this.episode;
    const gap = inStorm ? 2 * HOUR_MS : DAY_MS;
    if (!force && this.t - this.lastSampleMs < gap && !this.done) return;
    this.lastSampleMs = this.t;
    this.samples.push({
      d: (this.t - this.plan.depMs) / DAY_MS,
      p: this.persons.map((p) => [p.gcr, p.storm]),
    });
  }

  /** Release the clock after a course correction. */
  resume() {
    this.hold = false;
  }

  /** Crew dose: the highest total of the four, mSv, with who it is. */
  crewDose() {
    let best = 0,
      who = 0;
    this.persons.forEach((p, i) => {
      const x = p.gcr + p.storm;
      if (x > best) ((best = x), (who = i));
    });
    return { mSv: best, who, gcr: this.persons[who].gcr, storm: this.persons[who].storm };
  }
}

/**
 * Play a plan with no one at the controls: everyone shelters at each alert, panels go where
 * {@link import('./dose.js').bestPanels} puts them, TCMs are skipped. For tests and the Assist
 * baseline. `run` goes on from a run already under way; `each` is called after every step.
 */
export function autoplay(plan, { dt = 1 / 30, placePanels, run = new Run(plan), each } = {}) {
  let sheltered = false;
  const events = [];
  for (let k = 0; k < 200000 && !run.done; k++) {
    const ev = run.step(dt, { locs: CREW.map(() => (sheltered ? 'shelter' : 'hab')), ff: sheltered });
    for (const e of ev) {
      events.push(e);
      if (e.type === 'alert') {
        sheltered = true;
        if (placePanels) run.panels = placePanels(e.st, run);
      }
      if (e.type === 'clear') {
        sheltered = false;
        run.panels = run.panels.map(() => 0);
      }
      if (e.type === 'tcm') run.resume();
    }
    each?.(run, ev);
  }
  return { run, events };
}
