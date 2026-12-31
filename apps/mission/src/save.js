/**
 * A flight kept across a reload: one JSON text in localStorage (`mission.run`, app.js), written at
 * checkpoints (game/game.js), when nothing is under way.
 *
 *   v        SAVE_VERSION; raise it when the plan, the run or the cabin changes shape or rules
 *   data     which dose table the flight was flown with (dataId): another table, other doses
 *   savedAt  ms
 *   sum      hash of the body, so a damaged save is dropped
 *   body     plan (planMission's, as it is), run (Run.snapshot), cabin (Cabin.snapshot) and game
 *            (course corrections, fuel, entry error, which hints were shown)
 *
 * readSave() answers null for anything it cannot fly on from. It rebuilds the flight and steps it
 * once to be sure, so the title offers only a flight that will open.
 */
import { DATA_ELEMENT, DAY_MS } from './data.js';
import { hash } from './sim/storms.js';
import { Run, CREW } from './sim/run.js';
import { Cabin } from './game/cabin.js';
import { setting } from './settings.js';

export const SAVE_VERSION = 1;
export const SAVE_DAYS = 30;

/** Names the page's dose table: the hash in its file name, or one of the inline copy's text. */
export function dataId(doc = document) {
  const el = doc.getElementById(DATA_ELEMENT);
  if (el.tagName === 'SCRIPT') return `inline-${hash(el.textContent).toString(16)}`;
  return el.href
    .split('/')
    .pop()
    .replace(/\.json.*$/, '');
}

/** The save's text. `run` must be resting. */
export function writeSave({ data, now, plan, run, cabin, game }) {
  const body = JSON.stringify({ plan, run: run.snapshot(), cabin: cabin.snapshot(), game });
  const head = JSON.stringify({ v: SAVE_VERSION, data, savedAt: now, sum: hash(body) });
  return `${head.slice(0, -1)},"body":${body}}`;
}

/** Rebuild the run and the cabin a save describes. Throws when they do not fit together. */
export function restoreFlight({ plan, run: snap, cabin: from }, { reduced = false } = {}) {
  if (!from) throw new Error('the save has no cabin');
  const run = Run.restore(plan, snap, { reduced });
  return { run, cabin: new Cabin(plan, run, { from }) };
}

const finite = (...xs) => xs.every(Number.isFinite);

/** A save's body when it can be flown on with table `data`, with its day and crew dose; else null. */
export function readSave(text, { data, now }) {
  try {
    const save = JSON.parse(text);
    if (save.v !== SAVE_VERSION || save.data !== data) return null;
    if (!(now - save.savedAt < SAVE_DAYS * DAY_MS)) return null;
    if (hash(JSON.stringify(save.body)) !== save.sum) return null;
    const { plan, game } = save.body;
    const { run, cabin } = restoreFlight(save.body);
    const day = Math.floor(run.day);
    const crew = run.crewDose().mSv;
    if (!finite(day, crew, plan.days, game.fuel, game.entryErr, game.debrief)) return null;
    if (!(game.fuel >= 0 && game.fuel <= setting('tcm').fuelStart)) return null;
    if (game.tcms.length !== run.tcmIdx || !game.tcms.every((t) => finite(t.miss, t.x, t.y))) return null;
    // one step of the flight, on a copy that is thrown away
    cabin.update(1 / 120, cabin.assist(), { assisting: true });
    run.step(1 / 120, { locs: CREW.map(() => 'hab') });
    if (!finite(run.t, run.crewDose().mSv, run.rateNow(), cabin.me.x, cabin.me.y)) return null;
    return { ...save.body, day, days: plan.days, crew };
  } catch {
    return null;
  }
}
