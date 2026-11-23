/**
 * The model engine as the 3D view's probe and dose panel call it (architecture 5): call(op, args)
 * returns a Promise of the result, latest wins per channel, and results the dose panel reuses are
 * named by `rid`. The ops and their results are protocol 1 of apps/shared/engine (probe, doses).
 *
 * This is the in-page stand-in: it runs the model on the main thread, one task later, behind the
 * same interface. When the shared engine client (apps/shared/engine/client.js, a Web Worker with
 * its fallbacks) is on the branch this builds from, createPageEngine is replaced by createEngine
 * and nothing else here changes. probeScenario is the shared one's signature
 * (apps/shared/scenario.js), so the scenario a place gives is the same wherever it is computed.
 */
import * as SR from '../../../model/index.js';
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };

/** Event components: in fluence mode their spectra are event totals, not rates. */
const EVENT_COMPS = ['sep', 'solar_n'];
/** Raw results kept for `rid` reuse. */
const RESULTS = 8;

/**
 * The scenario the probe evaluates, from the conditions and a place (architecture 5.2).
 * conditions: { phi, solar, kp, event, ms }; event { on, key, flare, neutrons } is a simulated
 * reference event at its peak (its average when the event has no peak spectrum).
 * place: { kind: 'orbit', key } | { kind: 'point', entry } | { kind: 'ip', r_AU, hlon? }.
 * ORBITS is data/orbit_data.json, passed in so the engine never needs it. Pure.
 */
export function probeScenario({ phi, solar, kp = 2, event = null, ms }, place, ORBITS) {
  const ev = event && event.on && event.key ? event : null;
  const sc = {
    phi,
    kp,
    solar,
    sep: ev ? ev.key : null,
    sepMode: 'peak',
    sepHours: 48,
    flare: ev ? ev.flare || null : null,
    solarNeutrons: ev && ev.neutrons ? '2003oct28' : null,
    openL5: true,
    acr: true,
    trappedCorr: true,
    neutronModel: 'ogo6',
    jovian: true,
    dateMs: ms,
    EP: ORBITS.EP,
    EE: ORBITS.EE,
  };
  if (ev && !SR.EVENTS[ev.key].peak) sc.sepMode = 'average';
  if (place.kind === 'orbit') {
    sc.where = 'orbit';
    sc.orbit = ORBITS.orbits.find((o) => o.key === place.key);
    if (!sc.orbit) throw new Error(`probeScenario: no orbit ${place.key}`);
  } else if (place.kind === 'point') {
    sc.where = 'orbit';
    sc.orbit = place.entry;
    sc.trappedCorr = false;
  } else if (place.kind === 'ip') {
    sc.where = 'ip';
    sc.r_AU = place.r_AU;
    if (place.hlon != null) sc.hlon = place.hlon;
  } else throw new Error(`probeScenario: unknown place ${place && place.kind}`);
  return sc;
}

/** The request handler of protocol 1's probe and doses ops, with its own kept results. */
export function createHandler({ shieldTable = SHIELD } = {}) {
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
    return raw;
  };
  /** The event's fluence spectra at the probe's place: SEP and solar neutrons only. */
  function eventFluence(sc) {
    const f = SR.evaluate({ ...sc, sepMode: 'fluence' });
    const data = {};
    for (const sp in f.data)
      for (const c of EVENT_COMPS) if (f.data[sp][c]) (data[sp] = data[sp] || {})[c] = f.data[sp][c];
    return { E: f.E, data, flags: [], meta: f.meta };
  }
  const ops = {
    probe({ sc, shield = 0, fluence = false, stripWall = null }) {
      const raw = SR.evaluate(sc);
      const out = { rid: keep(raw), raw, res: raw, dose: null };
      if (fluence && sc.sep && typeof sc.sep === 'string') {
        out.evRaw = eventFluence(sc);
        out.evRid = keep(out.evRaw);
      }
      if (shield > 0) {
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
  };
  return (op, args = {}) => {
    if (!Object.hasOwn(ops, op)) throw new Error(`engine: unknown op ${op}`);
    return ops[op](args);
  };
}

/**
 * The engine on this page: { mode, ready, call(op, args, { chan }) }. A call runs one task
 * later. Latest wins per channel (default: the op): while a call is waiting on its channel, a
 * newer one replaces it and the replaced call resolves to null, which callers ignore.
 */
export function createPageEngine({ handle = createHandler(), defer = (f) => setTimeout(f, 0) } = {}) {
  const waiting = new Map();
  function call(op, args, { chan = op } = {}) {
    return new Promise((resolve, reject) => {
      if (chan != null && waiting.has(chan)) waiting.get(chan).resolve(null);
      const job = { resolve, reject };
      if (chan != null) waiting.set(chan, job);
      defer(() => {
        if (chan != null) {
          if (waiting.get(chan) !== job) return;
          waiting.delete(chan);
        }
        try {
          resolve(handle(op, args));
        } catch (e) {
          reject(e);
        }
      });
    });
  }
  return { mode: 'inline', ready: Promise.resolve(), call };
}
