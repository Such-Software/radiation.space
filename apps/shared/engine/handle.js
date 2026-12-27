/**
 * The model engine's request handler: (op, args) -> result, the same in a Web Worker, on a page's
 * main thread and in Node. It carries the model and the Geant4 shielding table
 * (data/shield_data.json, 500 kB), which therefore leave the page bundles of the apps that use the
 * engine. Ops and result shapes: protocol.js.
 */
import * as SR from '../../../model/index.js';
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };
import MOON from '../../../data/moon_data.json' with { type: 'json' };
import { ENGINE_PROTOCOL, OPS, RESULTS } from './protocol.js';

/** Event components: in fluence mode their spectra are event totals, not rates. */
const EVENT_COMPS = ['sep', 'solar_n', 'moon_sep'];
/** The aluminum shells, with the response of lunar ground beside them. */
const TABLES = { ...SHIELD, moon: MOON };

/**
 * A handler with its own store of results. `revision` is reported by ping; `shieldTable` is for
 * tests.
 */
export function createHandler({ revision = 'dev', shieldTable = TABLES } = {}) {
  const kept = new Map();
  let next = 1;
  const keep = (raw) => {
    const rid = next++;
    kept.set(rid, raw);
    if (kept.size > RESULTS) kept.delete(kept.keys().next().value);
    return rid;
  };
  const get = (rid) => {
    const raw = kept.get(rid);
    if (!raw) throw new Error(`engine: result ${rid} is no longer kept`);
    kept.delete(rid);
    kept.set(rid, raw);
    return raw;
  };
  const shellOK = (t) => typeof t === 'number' && t > 0;

  /** The field at the scenario's place: free space or an orbit, or the ground of the Moon. */
  const onGround = (sc, res) =>
    sc.ground === 'moon' ? SR.moonSurface(res, shieldTable.moon) : res;
  const evaluate = (sc) => onGround(sc, SR.evaluate(sc));

  /** The event's fluence spectra at the probe's place: SEP and solar neutrons only. */
  function eventFluence(sc) {
    const f = SR.evaluate({ ...sc, sepMode: 'fluence' });
    const data = {};
    for (const sp in f.data)
      for (const c of EVENT_COMPS) if (f.data[sp][c]) (data[sp] = data[sp] || {})[c] = f.data[sp][c];
    // The ground answers the event alone, so the choice comes first. Return this very object: a dose
    // under soil looks up the field above the ground by it (model/src/moon.js skyOf).
    const res = onGround(sc, { E: f.E, data, flags: [], meta: f.meta });
    res.flags = [];
    return res;
  }

  const ops = {
    evaluate({ sc }) {
      const res = evaluate(sc);
      return { rid: keep(res), res };
    },
    probe({ sc, shield = 0, fluence = false, stripWall = null }) {
      const raw = evaluate(sc);
      const out = { rid: keep(raw), raw, res: raw, dose: null };
      if (fluence && sc.sep && typeof sc.sep === 'string') {
        out.evRaw = eventFluence(sc);
        out.evRid = keep(out.evRaw);
      }
      if (shellOK(shield)) {
        out.res = SR.shield(raw, shield, shieldTable);
        out.dose = SR.dose(out.res, shieldTable, EVENT_COMPS, false);
      }
      if (stripWall != null) out.strip = SR.orbitDose(raw, stripWall, shieldTable);
      return out;
    },
    doses({ rid, wall, evRid = null }) {
      const out = { rate: SR.computeDoses(get(rid), wall, shieldTable) };
      if (evRid != null) out.event = SR.computeDoses(get(evRid), wall, shieldTable);
      return out;
    },
    spectrum({ sc, shield = 0, eventComps = EVENT_COMPS, fluenceMode = false }) {
      const raw = evaluate(sc);
      const rid = keep(raw);
      if (!shellOK(shield)) return { rid, res: raw, dose: null };
      const res = SR.shield(raw, shield, shieldTable);
      return { rid, res, dose: SR.dose(res, shieldTable, eventComps, fluenceMode) };
    },
    ping() {
      return { protocol: ENGINE_PROTOCOL, revision };
    },
  };

  return function handle(op, args = {}) {
    const fn = OPS.includes(op) ? ops[op] : null;
    if (!fn) throw new Error(`engine: unknown op ${op}`);
    return fn(args || {});
  };
}
