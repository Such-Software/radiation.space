/**
 * Dose to targets: a person and a silicon chip, bare or behind a wall, at any depth.
 *
 * The one home of the dose physics the site publishes. The 3D explorer's dose panel and dose
 * strip (apps/viz3d/src/dose.js re-exports this module), the live job's derived doses and the
 * Mars game's tables all compute here, so a number on one surface is the number on the others.
 *
 * Method. A result of evaluate() is folded through the Geant4 spherical aluminum shells of
 * data/shield_data.json (shield()) at the simulated thicknesses only, and converted to dose by
 * species (dose()) [ref:geant4_2016] [ref:icrp_60]. Between two shells the dose of each species
 * is interpolated log-log in thickness; below the thinnest shell and above the thickest the
 * nearest shell is used, and the row says so (`capped`). A habitat (model/src/habitat.js) is a
 * distribution of depths over directions, folded sector by sector [ref:koontz_2005].
 *
 * This interpolates doses, where the Python engine (spacerad.shielding.fold) interpolates the
 * folded spectra; the two agree at the simulated shells, which the parity fixture holds. The
 * targets themselves (suit, body depth, silicon factors) are conventions of the site, stated
 * below with their basis. model/test/targets.test.js holds this module to a record of its
 * outputs at 14 walls and four environments.
 *
 * Like the rest of the model, it does no I/O: the caller passes the shielding table.
 */
import { shield } from './shielding.js';
import { dose } from './dose.js';
import { ISS_INTERIOR, sectors } from './habitat.js';
import { SHELTERS, skyOf } from './moon.js';

/** g/cm²: an EVA suit (the thinnest simulated shell). */
export const SUIT = 0.3;
/** g/cm²: depth of the blood-forming organs, the depth at which dose equivalent to a person is given. */
export const BODY = 5;

/** Habitats a wall can name instead of a thickness, by id. A lunar shelter needs a place on the Moon. */
export const HABITATS = { [ISS_INTERIOR.id]: ISS_INTERIOR, ...SHELTERS };

/** Particle categories of the dose split, in display order. */
export const CATEGORIES = ['p', 'he', 'hz', 'e', 'n', 'g', 'pm'];
/** Category of a species key of a result. */
export const categoryOf = (sp) =>
  sp === 'H'
    ? 'p'
    : sp === 'He'
      ? 'he'
      : sp === 'e-' || sp === 'e+'
        ? 'e'
        : sp === 'n'
          ? 'n'
          : sp === 'gamma'
            ? 'g'
            : sp === 'pi' || sp === 'mu'
              ? 'pm'
              : 'hz';

/**
 * Dose in silicon relative to water, by category. Charged particles: ratio of mass collision
 * stopping powers (Bethe: 0.77 at 10 MeV to 0.83 at 1 GeV for protons; about 0.84 for MeV
 * electrons). Photons: ratio of mass energy-absorption coefficients near 1 MeV (about 0.90).
 * Neutrons: silicon has no hydrogen, so its kerma is a few per cent of tissue kerma below about
 * 20 MeV; 0.05 is an order-of-magnitude factor.
 */
export const SI_PER_WATER = { p: 0.8, he: 0.8, hz: 0.8, pm: 0.8, e: 0.84, g: 0.9, n: 0.05 };

/** Aluminum thickness in mm for an areal thickness in g/cm² (density 2.699 g/cm³), two digits. */
export const mmAl = (t) => ((t / 2.699) * 10).toPrecision(2);

/** Wall label: "10 g/cm² Al", or the habitat's name. */
export const wallText = (wall) => (HABITATS[wall] ? HABITATS[wall].name : `${wall} g/cm² Al`);

/** The thickest simulated shell, g/cm²: depths beyond it are computed at it. */
export const maxShell = (SH) => SH.thicknesses[SH.thicknesses.length - 1];

// Dose behind each simulated shell, per result and per table: folding is the expensive step.
const shellCache = new WeakMap();
function doseAtShell(raw, t, SH, table) {
  let bySH = shellCache.get(table);
  if (!bySH) shellCache.set(table, (bySH = new WeakMap()));
  let c = bySH.get(raw);
  if (!c) bySH.set(raw, (c = {}));
  if (!c[t]) c[t] = dose(shield(raw, t, table), SH, [], false);
  return c[t];
}

/**
 * Per-species dose behind `t` g/cm² Al, log-interpolated in thickness between the simulated
 * shells, and held at the nearest shell outside them.
 * @param {object} raw result of evaluate() (free-space spectra)
 * @param {number} t areal thickness, g/cm²
 * @param {object} SH contents of data/shield_data.json
 * @param {object} [table] the matrices to fold through, when not the aluminum shells of SH
 * @returns {Object<string, {mGy_day: number, mSv_day: number}>} absorbed dose in water and dose
 *   equivalent, per species key
 */
export function doseAt(raw, t, SH, table = SH) {
  const g = table.thicknesses;
  if (t <= g[0]) return doseAtShell(raw, g[0], SH, table).by;
  if (t >= g[g.length - 1]) return doseAtShell(raw, g[g.length - 1], SH, table).by;
  let i = 0;
  while (g[i + 1] < t) i++;
  const a = doseAtShell(raw, g[i], SH, table).by,
    b = doseAtShell(raw, g[i + 1], SH, table).by,
    f = Math.log(t / g[i]) / Math.log(g[i + 1] / g[i]),
    out = {};
  const lerp = (x, y) =>
    x > 0 && y > 0 ? Math.exp(Math.log(x) + f * (Math.log(y) - Math.log(x))) : x + f * (y - x);
  for (const sp of new Set([...Object.keys(a), ...Object.keys(b)])) {
    const x = a[sp] || { mGy_day: 0, mSv_day: 0 },
      y = b[sp] || { mGy_day: 0, mSv_day: 0 };
    out[sp] = { mGy_day: lerp(x.mGy_day, y.mGy_day), mSv_day: lerp(x.mSv_day, y.mSv_day) };
  }
  return out;
}

const habitatSectors = {};
/**
 * Per-species dose behind a wall plus `extra` g/cm²: a single shell thickness, or a habitat's
 * shielding distribution folded sector by sector (model/src/habitat.js), with `extra` added to
 * the depth of every sector.
 * @param {object} raw result of evaluate()
 * @param {number|string} wall g/cm² Al, or a key of HABITATS
 * @param {object} SH contents of data/shield_data.json; for a lunar shelter with data/moon_data.json
 *   as its `moon`
 * @param {number} [extra] further depth, g/cm² (the body in front of an organ)
 */
export function doseBehind(raw, wall, SH, extra = 0) {
  const h = HABITATS[wall];
  if (!h) return doseAt(raw, wall + extra, SH);
  if (h.regolith) return doseAt(skyOf(raw), h.regolith + extra, SH, SH.moon.under);
  const S = (habitatSectors[wall] ||= sectors(h)),
    out = {};
  for (const { t, w } of S)
    for (const [sp, d] of Object.entries(doseAt(raw, t + extra, SH))) {
      const o = (out[sp] ||= { mGy_day: 0, mSv_day: 0 });
      o.mGy_day += w * d.mGy_day;
      o.mSv_day += w * d.mSv_day;
    }
  return out;
}

const sumBy = (by, k) => Object.values(by).reduce((a, d) => a + d[k], 0);

/**
 * The dose strip's summary behind a wall: absorbed dose in water at the wall (what a dosimeter
 * mounted in the module reads), and dose equivalent to organs a further BODY g/cm² deep.
 * @returns {{mGy: number, mSv: number}} per day
 */
export function orbitDose(raw, wall, SH) {
  return {
    mGy: sumBy(doseBehind(raw, wall, SH), 'mGy_day'),
    mSv: sumBy(doseBehind(raw, wall, SH, BODY), 'mSv_day'),
  };
}

/**
 * The dose panel's four targets behind a wall: a person on a spacewalk and inside, a chip exposed
 * and inside.
 * @param {object} raw result of evaluate(); for an event total, the fluence spectra
 * @param {number|string} wall g/cm² Al, or a key of HABITATS
 * @param {object} SH contents of data/shield_data.json
 * @returns {Array<{id: string, kind: 'human'|'chip', name: string, sub: string, t: number|string,
 *   extra?: number, cats: Object<string, number>, perDay: number, capped: boolean}>} per day:
 *   Sv for people (dose equivalent at BODY depth), rad(Si) for chips (1 rad = 10 mGy). For
 *   fluence spectra, "per day" is the event total times 86400. `capped`: the depth lies beyond
 *   the thickest shell, which was used instead.
 */
export function computeDoses(raw, wall, SH) {
  const T = [
    {
      id: 'eva',
      kind: 'human',
      name: 'Astronaut on a spacewalk',
      sub: `suit ${SUIT} g/cm², organs ${BODY} g/cm² deep`,
      t: SUIT + BODY,
    },
    {
      id: 'crew',
      kind: 'human',
      name: 'Astronaut inside',
      sub: `${wallText(wall)} + ${BODY} g/cm² body`,
      t: wall,
      extra: BODY,
    },
    {
      id: 'chip',
      kind: 'chip',
      name: 'Silicon chip, exposed',
      sub: `${SUIT} g/cm² lid (${mmAl(SUIT)} mm Al)`,
      t: SUIT,
    },
    {
      id: 'chipin',
      kind: 'chip',
      name: 'Silicon chip inside',
      sub: HABITATS[wall] ? wallText(wall) : `${wall} g/cm² Al (${mmAl(wall)} mm)`,
      t: wall,
    },
  ];
  for (const x of T) {
    const by = doseBehind(raw, x.t, SH, x.extra || 0),
      cats = Object.fromEntries(CATEGORIES.map((k) => [k, 0]));
    for (const [sp, d] of Object.entries(by)) {
      const k = categoryOf(sp);
      cats[k] += x.kind === 'human' ? d.mSv_day * 1e-3 : (d.mGy_day * SI_PER_WATER[k]) / 10; // Sv/day, or rad(Si)/day
    }
    x.cats = cats;
    x.perDay = Object.values(cats).reduce((s, v) => s + v, 0);
    x.capped = !HABITATS[x.t] && x.t + (x.extra || 0) > maxShell(SH);
  }
  return T;
}
