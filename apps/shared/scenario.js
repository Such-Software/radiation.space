/**
 * The scenario the 3D view's probe evaluates, from the conditions and a place: one builder for the
 * probe, the model engine's callers and, later, the live job (architecture 5.2), so a place gives
 * the same spectrum wherever it is computed.
 *
 * conditions: { phi, solar, kp, sep, event, ms }
 *   phi     modulation potential, MV
 *   solar   trapped-belt epoch, 'min' or 'max'
 *   kp      Kp for the cutoffs (the probe has used 2 until measured inputs arrive)
 *   sep     a measured SEP spectrum object (apps/shared/inputs scenarioInputs), used in 'rate'
 *           mode when no simulated event is on; null otherwise
 *   event   the simulated event, { on, key, flare, neutrons }: a reference event at its peak
 *           (its average when the event has no peak spectrum), its flare and its neutrons
 *   ms      the date, UTC ms
 * place: { kind: 'orbit', key } | { kind: 'point', entry } | { kind: 'ip', r_AU, hlon?, ground? }
 *   orbit   an orbit of data/orbit_data.json by key
 *   point   a near-Earth point as an orbit entry (apps/viz3d/src/orbits.js pointEntry); the
 *           orbit-average trapped correction does not apply to a single point
 *   ip      free space at r_AU from the Sun, at ecliptic longitude hlon when the place has one
 *
 *           ground 'moon' puts it on the lunar surface (model/src/moon.js)
 *
 * Pure. ORBITS is data/orbit_data.json, passed in so the engine never needs it.
 */
import { EVENTS } from '../../model/src/sep.js';

export function probeScenario({ phi, solar, kp = 2, sep = null, event = null, ms }, place, ORBITS) {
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
    trappedCorr: false,
    neutronModel: 'ogo6',
    jovian: true,
    dateMs: ms,
    EP: ORBITS.EP,
    EE: ORBITS.EE,
  };
  if (ev && !EVENTS[ev.key].peak) sc.sepMode = 'average';
  else if (!ev && sep && typeof sep === 'object') {
    sc.sep = sep;
    sc.sepMode = 'rate';
  }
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
    if (place.ground) sc.ground = place.ground;
  } else throw new Error(`probeScenario: unknown place ${place && place.kind}`);
  return sc;
}
