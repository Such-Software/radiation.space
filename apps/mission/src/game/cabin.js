/**
 * The cruise interior: the commander, the crew, the water panels, the science tasks.
 *
 * The run (sim/run.js) owns the dose and the shelter's panel counts; this module moves people and
 * panels and reports who is in the shelter. Assist flies the commander: to the rack, then each
 * panel to the sector where it saves the most dose, then into the shelter; in cruise, to the
 * nearest task.
 */
import { setting } from '../settings.js';
import { bestPanels, sectorDepths, thinnest } from '../sim/dose.js';
import {
  RING,
  RACK,
  STATIONS,
  CREW_POSTS,
  SEATS,
  PERSON_R,
  body,
  move,
  seek,
  route,
  nextWaypoint,
  clearPath,
  inShelter,
  sectorAt,
  sectorAngle,
} from './ship.js';

/** Assist's mid-air push: an autopilot gets a firmer hand than the player's nudge. */
const ASSIST_NUDGE = 320;
const ease = (t) => (t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2);
const dist = (a, b) => Math.hypot(a.x - b.x, a.y - b.y);

/** A path's length and the point at a share of it. */
function along(path, f) {
  let L = 0;
  for (let i = 1; i < path.length; i++) L += dist(path[i - 1], path[i]);
  let want = f * L;
  for (let i = 1; i < path.length; i++) {
    const d = dist(path[i - 1], path[i]);
    if (want <= d || i === path.length - 1) {
      const t = d ? Math.min(1, want / d) : 1;
      return {
        x: path[i - 1].x + (path[i].x - path[i - 1].x) * t,
        y: path[i - 1].y + (path[i].y - path[i - 1].y) * t,
      };
    }
    want -= d;
  }
  return path[path.length - 1];
}

export class Cabin {
  /**
   * @param {object} plan
   * @param {object} run
   * @param {{seed?: number, from?: object}} [o] `from`: a snapshot() to go on from
   */
  constructor(plan, run, { seed = 1, from = null } = {}) {
    this.plan = plan;
    this.run = run;
    this.me = body(948, 280);
    this.carrying = false;
    this.crew = CREW_POSTS.map((p, i) => ({
      x: p.x,
      y: p.y,
      home: p,
      seat: SEATS[i],
      path: null,
      t: 0,
      dur: 1,
      where: 'hab',
      bob: i * 1.7,
    }));
    this.science = 0;
    this.tasksDone = 0;
    this.tasks = [];
    this.inside = 0; // seconds inside the shelter this beat
    this.fx = []; // effects for the renderer: {kind, x, y, t, ...}
    this.draw = seed >>> 0 || 1; // the state of the random stream
    this.rand = () => (this.draw = (Math.imul(this.draw, 1664525) + 1013904223) >>> 0) / 4294967296;
    this.storm = false;
    this.focusStorm = null;
    this.assistPath = null;
    if (from) return this.restore(from);
    this.spawnTask();
    this.spawnTask();
  }

  // ------------------------------------------------------------------ saving

  /**
   * What a flight saved between storms needs to go on exactly as it would have: the commander's
   * place and motion (they decide who takes which dose), the tasks and the random stream.
   */
  snapshot() {
    const { me, science, tasksDone, draw } = this;
    return { me, science, tasksDone, draw, tasks: this.tasks.map((t) => [t.station.id, t.progress]) };
  }
  restore(from) {
    for (const [k, v] of Object.entries(this.me)) {
      if (typeof from.me[k] !== typeof v || (typeof v === 'number' && !Number.isFinite(from.me[k])))
        throw new Error(`the saved commander has no ${k}`);
      this.me[k] = from.me[k];
    }
    for (const k of ['science', 'tasksDone', 'draw']) {
      if (!Number.isFinite(from[k])) throw new Error(`the saved cabin has no ${k}`);
      this[k] = from[k];
    }
    this.tasks = from.tasks.map(([id, progress]) => {
      const station = STATIONS.find((s) => s.id === id);
      if (!station || !Number.isFinite(progress)) throw new Error('the saved cabin has an unknown task');
      return { ...this.task(station), progress };
    });
  }

  // ------------------------------------------------------------------ tasks

  spawnTask() {
    const taken = new Set(this.tasks.map((t) => t.station.id));
    const free = STATIONS.filter((s) => !taken.has(s.id) && dist(s, this.me) > 160);
    if (!free.length) return;
    this.tasks.push(this.task(free[Math.floor(this.rand() * free.length)]));
  }
  task(station) {
    const cfg = setting('tasks');
    return { station, value: station.far ? cfg.far : cfg.near, progress: 0 };
  }

  // ------------------------------------------------------------------ storms

  /** A storm alert: the crew heads for the shelter, the rack unlocks. */
  alert(st) {
    if (!this.storm) {
      this.storm = true;
      this.inside = 0;
      this.crew.forEach((c, i) => this.sendCrew(c, c.seat, 1.3 + 0.35 * i));
    }
    if (!this.focusStorm || st.full) this.focusStorm = st;
  }

  /** All clear: panels back to the rack, the crew back to work. */
  clear() {
    this.storm = false;
    this.focusStorm = null;
    this.run.panels = this.run.panels.map(() => 0);
    this.run.rack = this.plan.panels;
    if (this.carrying) this.carrying = false;
    this.crew.forEach((c, i) => this.sendCrew(c, c.home, 1.6 + 0.3 * i));
    this.fx.push({
      kind: 'text',
      x: RACK.x + 40,
      y: RACK.y - 130,
      text: 'Panels back in the rack',
      t: 0,
      life: 2.4,
    });
  }

  sendCrew(c, to, dur) {
    // string-pull the route: from each point, on to the furthest waypoint in sight
    const way = route(c, to);
    const pts = [{ x: c.x, y: c.y }];
    let i = -1;
    while (i < way.length - 1) {
      const from = pts[pts.length - 1];
      let j = way.length - 1;
      while (j > i + 1 && !clearPath(from, way[j], 6)) j--;
      pts.push(way[j]);
      i = j;
    }
    c.path = pts;
    c.t = 0;
    c.dur = dur;
    c.where = 'hab';
  }

  /** Where each of the four is, for the run: you first. */
  locs() {
    return [inShelter(this.me) ? 'shelter' : 'hab', ...this.crew.map((c) => c.where)];
  }

  /** Free slots in sector k. */
  room(k) {
    return this.plan.shelter[k].cap - this.run.panels[k];
  }

  /** Drop the carried panel into sector k. */
  place(k) {
    if (!this.carrying || this.room(k) <= 0) return false;
    this.run.panels[k]++;
    this.carrying = false;
    const a = sectorAngle(k);
    this.fx.push({
      kind: 'place',
      k,
      x: RING.x + Math.cos(a) * RING.ri,
      y: RING.y + Math.sin(a) * RING.ri,
      t: 0,
      life: 0.7,
    });
    // the wall's new depth rises off it
    const d = sectorDepths(this.plan.wall, this.plan.shelter, this.run.panels)[k];
    this.fx.push({
      kind: 'text',
      x: RING.x + Math.cos(a) * (RING.ro + 58),
      y: RING.y + Math.sin(a) * (RING.ro + 58),
      text: `${d} g/cm²`,
      t: 0,
      life: 1.4,
    });
    return true;
  }

  /** Space: drop into the sector you are in, or the one nearest with room. */
  drop() {
    if (!this.carrying || !inShelter(this.me)) return false;
    const here = Math.max(0, sectorAt(this.me));
    if (this.room(here) > 0) return this.place(here);
    for (let d = 1; d <= 4; d++)
      for (const k of [(here + d) % 8, (here + 8 - d) % 8]) if (this.room(k) > 0) return this.place(k);
    return false;
  }

  // ------------------------------------------------------------------ assist

  /** Panels still wanted per sector for the storm in focus (Assist's plan). */
  wanted() {
    const want = bestPanels(this.focusStorm, this.plan.wall, this.plan.shelter, this.plan.panels);
    return want.map((n, k) => n - this.run.panels[k]);
  }

  /**
   * Ready to wait out the storm: inside the shelter, and either the rack is empty, or you have
   * stayed a few seconds, or Assist has placed every panel it wanted.
   */
  ready(assisting) {
    if (!this.storm || !inShelter(this.me) || this.carrying) return false;
    if (this.run.rack === 0 || this.inside >= setting('autoFastForward')) return true;
    return assisting && (!this.fetching() || this.wanted().every((x) => x <= 0));
  }

  /** The shelter's thinnest wall is still under NASA's guideline. */
  short() {
    return thinnest(sectorDepths(this.plan.wall, this.plan.shelter, this.run.panels)) < this.plan.guideline;
  }

  /**
   * Is a trip to the rack still on Assist's list? Only in a big storm. There Assist always brings
   * the shelter up to NASA's guideline, however high the flux; past that it fetches more only
   * while the flux is low, since late in a big storm a trip costs the commander more than the
   * panel saves the crew. A small storm is over before the panels would matter.
   */
  fetching() {
    if (!this.focusStorm?.full) return false;
    return this.short() || this.run.fluxNow() < setting('assist').stopPfu;
  }

  /** Assist's push vector. */
  assist() {
    this.assisting = true;
    let goal;
    if (this.storm) {
      const need = this.wanted();
      // under the guideline, the thinnest sector with room; then the thinnest that still wants a
      // panel; when carrying and nothing is wanted, any with room
      const depth = sectorDepths(this.plan.wall, this.plan.shelter, this.run.panels);
      const order = need.map((_, i) => i).sort((a, b) => depth[a] - depth[b]);
      let k = this.short()
        ? order.find((i) => this.room(i) > 0 && depth[i] < this.plan.guideline)
        : order.find((i) => need[i] > 0);
      if (k == null) k = -1;
      if (this.carrying) {
        const kk = k >= 0 ? k : (order.find((i) => this.room(i) > 0) ?? 0);
        this.target = kk;
        const a = sectorAngle(kk);
        goal = {
          x: RING.x + Math.cos(a) * (RING.ri - PERSON_R),
          y: RING.y + Math.sin(a) * (RING.ri - PERSON_R),
        };
      } else if (k >= 0 && this.run.rack > 0 && this.fetching())
        goal = { x: RACK.x + RACK.w / 2 + PERSON_R + 4, y: RACK.y };
      else goal = { x: RING.x + 8, y: RING.y - 6 };
    } else {
      const t = this.tasks.slice().sort((a, b) => dist(a.station, this.me) - dist(b.station, this.me))[0];
      goal = t ? t.station : { x: 860, y: 280 };
    }
    const wp = nextWaypoint(this.me, route(this.me, goal));
    const accel = ASSIST_NUDGE / (this.carrying ? setting('motion').carryMass : 1);
    return seek(this.me, wp.x, wp.y, { accel, maxV: 400 });
  }

  // ------------------------------------------------------------------ update

  /**
   * Advance by dt seconds with push vector u (world space).
   * @returns {object} what happened: pushed, bumped, grabbed, placed, task
   */
  update(dt, u, { assisting = false } = {}) {
    this.assisting = assisting;
    const out = {};
    const r = move(this.me, u, dt, {
      carrying: this.carrying,
      auto: this.assisting,
      nudge: this.assisting ? ASSIST_NUDGE : undefined,
    });
    out.pushed = r.pushed;
    out.bumped = r.bumped;
    // a puff where a hand or a foot left the rail, a ring where you hit one
    const me = this.me;
    if (r.pushed)
      this.fx.push({
        kind: 'push',
        x: me.x - me.nx * PERSON_R,
        y: me.y - me.ny * PERSON_R,
        nx: me.nx,
        ny: me.ny,
        t: 0,
        life: 0.5,
      });
    else if (r.bumped > 220)
      this.fx.push({
        kind: 'bump',
        x: me.x - me.nx * PERSON_R,
        y: me.y - me.ny * PERSON_R,
        t: 0,
        life: 0.35,
        a: Math.min(1, r.bumped / 500),
      });
    // rack
    const nearRack =
      Math.abs(this.me.x - RACK.x) < RACK.w / 2 + PERSON_R + 8 &&
      Math.abs(this.me.y - RACK.y) < RACK.h / 2 + 6;
    if (nearRack && this.storm && !this.carrying && this.run.rack > 0) {
      this.run.rack--;
      this.carrying = true;
      out.grabbed = true;
      this.fx.push({ kind: 'grab', x: RACK.x, y: RACK.y, t: 0, life: 0.5 });
    }
    // drop against the shelter's inner wall (touching it, not passing through the hatch)
    const dc = Math.hypot(this.me.x - RING.x, this.me.y - RING.y);
    const k = sectorAt(this.me);
    if (this.carrying && this.me.touching && k >= 0 && dc < RING.ri && dc > RING.ri - PERSON_R - 8) {
      const mine = !this.assisting || this.target == null || this.target === k;
      if (mine && this.room(k) > 0) out.placed = this.place(k) ? k : undefined;
    }
    // inside time, for fast-forward
    this.inside = this.storm && inShelter(this.me) ? this.inside + dt : 0;
    // tasks
    const cfg = setting('tasks');
    for (const t of this.tasks) {
      const on = dist(t.station, this.me) < 46;
      // a station has handholds: floating up to it, you catch it
      if (on && !this.storm) {
        const k = Math.exp(-5 * dt);
        this.me.vx *= k;
        this.me.vy *= k;
      }
      t.progress = on ? t.progress + dt / cfg.holdSec : Math.max(0, t.progress - dt / cfg.holdSec / 2);
      if (t.progress >= 1) {
        t.done = true;
        this.science += t.value;
        this.tasksDone++;
        out.task = t;
        this.fx.push({ kind: 'done', x: t.station.x, y: t.station.y, t: 0, life: 0.8 });
        this.fx.push({
          kind: 'text',
          x: t.station.x,
          y: t.station.y - 34,
          text: `+${t.value} science`,
          t: 0,
          life: 1.6,
        });
      }
    }
    if (this.tasks.some((t) => t.done)) {
      this.tasks = this.tasks.filter((t) => !t.done);
      this.spawnTask();
    }
    // crew
    for (const c of this.crew) {
      c.bob += dt;
      if (!c.path) continue;
      c.t += dt / c.dur;
      const p = along(c.path, ease(Math.min(1, c.t)));
      c.x = p.x;
      c.y = p.y;
      if (c.t >= 1) {
        c.path = null;
        c.where = inShelter(c) ? 'shelter' : 'hab';
      }
    }
    // effects
    for (const f of this.fx) f.t += dt;
    this.fx = this.fx.filter((f) => f.t < f.life);
    return out;
  }
}
