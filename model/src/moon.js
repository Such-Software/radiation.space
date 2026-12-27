/**
 * Radiation on and under the surface of the Moon: twin of spacerad.moon in the Python engine.
 *
 * The ground hides half of the sky and radiates back what cosmic rays knock out of it. The
 * responses come from Geant4 11.4.1 (QBBC) on flat ground of average Apollo 17 soil
 * [ref:geant4_2016] [ref:lunar_sourcebook_1991], packed in data/moon_data.json by
 * engine/scripts/build_moon_data.py. Checked against the dose the Chang'e 4 lander measured
 * [ref:zhang_2020_lnd]; see the validation results.
 *
 * Limits:
 *   - Only ions are transported into the ground. Electrons, sunlight, flare X-rays and solar neutrons
 *     are halved at the surface and dropped below it. Halving sunlight and the solar wind gives the
 *     mean over a lunar day.
 *   - Flat ground: no terrain, no lander, and no magnetotail.
 */
import { shield } from './shielding.js';

/** The fraction of the sky above flat ground. */
export const SKY = 0.5;

/**
 * Regolith over a shelter: { id, name, short, regolith }, with `regolith` the areal depth in g/cm².
 * Areal depth from the mass-depth curve of the Apollo cores [ref:lunar_sourcebook_1991]:
 * 1.92 z - 11.2 ln((z + 18) / 18), z in cm.
 */
export const regolithDepth = (cm) => 1.92 * cm - 11.2 * Math.log((cm + 18) / 18);
const shelter = (id, cm, text) => ({
  id,
  name: `${text} of lunar soil`,
  short: `${text} of soil`,
  regolith: Math.round(regolithDepth(cm)),
});
export const SHELTERS = Object.fromEntries(
  [
    ['soil50', 50, '0.5 m'],
    ['soil100', 100, '1 m'],
    ['soil200', 200, '2 m'],
  ].map(([id, cm, text]) => [id, shelter(id, cm, text)]),
);

/** Components of an event; their albedo is filed apart so that an event total can leave out the rest. */
const EVENT = ['sep'];
/** What the ground does not transport. */
const DROPPED = ['e-', 'e+', 'gamma', 'n'];
const freeOf = new WeakMap();
const ionsOf = new WeakMap();

function ions(free) {
  let r = ionsOf.get(free);
  if (r) return r;
  const data = {};
  for (const sp in free.data) {
    if (DROPPED.includes(sp)) continue;
    for (const c in free.data[sp]) if (c !== 'solar_wind') (data[sp] ||= {})[c] = free.data[sp][c];
  }
  ionsOf.set(free, (r = { E: free.E, data, flags: [], meta: free.meta }));
  return r;
}

/**
 * The field at the lunar surface: half of the free-space field, and the upward field of the ground
 * as component 'moon', or 'moon_sep' where a solar particle event drives it.
 * @param {object} free result of evaluate() for free space at the Moon
 * @param {{albedo: object}} table contents of data/moon_data.json
 */
export function moonSurface(free, table) {
  const data = {};
  for (const sp in free.data)
    for (const c in free.data[sp]) (data[sp] ||= {})[c] = free.data[sp][c].map((v) => v * SKY);
  const up = shield(ions(free), 0, table.albedo).data;
  for (const sp in up)
    for (const c in up[sp]) {
      const name = EVENT.includes(c) ? 'moon_sep' : 'moon';
      const to = ((data[sp] ||= {})[name] ||= new Float64Array(free.E.length));
      up[sp][c].forEach((v, i) => (to[i] += v));
    }
  const res = {
    E: free.E,
    data,
    flags: [
      'Lunar surface: half the sky, plus what cosmic rays knock out of the ground. The ground is flat Apollo 17 soil; sunlight is averaged over day and night.',
      ...free.flags,
    ],
    meta: { ...free.meta, ground: 'moon' },
  };
  freeOf.set(res, free);
  return res;
}

/** The ions of the free-space field a moonSurface() result was made from: what shines on the ground. */
export function skyOf(res) {
  const free = freeOf.get(res);
  if (!free) throw new Error('lunar soil only covers a shelter on the Moon: this place is not on it');
  return ions(free);
}
