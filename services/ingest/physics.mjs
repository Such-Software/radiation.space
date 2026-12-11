/**
 * The dose-now physics that derive.mjs runs: which measured value becomes which model input, and
 * what dose each place gets for them. This module only assembles; every rule lives with its owner:
 *
 *   inputs     apps/shared/inputs/ (inputsAt: phi, Kp, the SEP fit, the belt epoch; conventions.js
 *              holds every choice, flags.js every flag's words)
 *   spectra    model/src/evaluate.js, the browser model, with a measured SEP spectrum in 'rate' mode
 *   dose       model/src/targets.js (orbitDose: absorbed dose at the wall, dose equivalent 5 g/cm²
 *              deeper), folded through data/shield_data.json
 *   ranges     data/models.json, entry dose_now: the factors around a model value that the
 *              comparisons with measurements support
 *
 * The places (live-model design 4.1):
 *
 *   iss    ISS crew, inside the station: 400 km circular orbit at 51.6°, the ISS_INTERIOR
 *          shielding distribution [ref:koontz_2005]
 *   deep   deep space near Earth, behind 10 g/cm² Al, at 1 AU
 *   geo    geostationary orbit, behind 10 g/cm² Al (published in derived.json only)
 *
 * Per place, the steady environment (everything but the solar particle event) in mGy/day and
 * mSv/day, and while an event is on, its present rate in µGy/h and µSv/h and the dose since the
 * event began. The rate is the dose of the measured spectrum at this moment; it is never scaled to
 * a day.
 *
 * `deep` is evaluated at 1 AU rather than at Earth's distance from the Sun on the day: the GOES
 * spectrum is the spectrum at Earth, and the model's radial scaling of SEP intensity
 * [ref:lario_2006] would otherwise rescale it by up to 5 % in January. The galactic cosmic rays
 * change by less than 0.1 % over that distance. Earth's heliocentric longitude still sets the
 * Jovian electron connection.
 */
import fs from 'node:fs';
import path from 'node:path';
import { inputsAt, scenarioInputs } from '../../apps/shared/inputs/inputs.js';
import { CONVENTIONS as C, RULES } from '../../apps/shared/inputs/conventions.js';
import { FLAGS } from '../../apps/shared/inputs/flags.js';
import { protonSeries, eventAt, pointTable } from '../../apps/shared/inputs/sepfit.js';
import { evaluate } from '../../model/src/evaluate.js';
import { orbitDose, HABITATS } from '../../model/src/targets.js';
import { ISS_INTERIOR } from '../../model/src/habitat.js';
import { helioLon } from '../../model/src/planets.js';

export const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '../..');
const MIN = 60e3,
  HOUR = 3600e3,
  DAY = 86400e3;

/**
 * Above this phi, in MV, evaluate() flags the anomalous cosmic rays as uncertain by a factor 3
 * (model/src/evaluate.js); dose now repeats the flag as a code. test/physics.test.js holds the two
 * to the same value.
 */
export const ACR_FLAG_PHI = 700;

/** The places, in display order. `card`: shown on the Now card; the others in Details only. */
export const PLACES = Object.freeze([
  {
    id: 'iss',
    label: 'ISS crew, inside the station',
    card: true,
    where: 'orbit',
    orbit: 'c_400_51.6',
    wall: ISS_INTERIOR.id,
    flags: ['trapped_static'],
    /**
     * Measured inside the Columbus module: absorbed dose 260 to 360 µGy/day in 2012 at 400 km (DOSIS,
     * 11 passive dosimeters) [ref:berger_2016], and dose equivalent up to 647 µSv/day at the end of
     * May 2016 (the DOSTEL telescopes) [ref:berger_2017]. Both where the dosimeters sit, at the wall;
     * engine/validation/VALIDATION_RESULTS.md compares them with this place's shielding distribution.
     */
    measured: {
      mGy_day: [0.26, 0.36],
      mSv_day: [0.647, 0.647],
      what: 'Measured inside the Columbus module, at the wall where the dosimeters sit: absorbed dose 0.26 to 0.36 mGy/day in 2012 (DOSIS, 11 passive dosimeters); dose equivalent up to 0.647 mSv/day at the end of May 2016 (DOSTEL)',
      refs: ['berger_2016', 'berger_2017'],
    },
  },
  {
    id: 'deep',
    label: 'Deep space near Earth, behind 10 g/cm² Al',
    card: true,
    where: 'ip',
    wall: 10,
    flags: [],
  },
  {
    id: 'geo',
    label: 'Geostationary orbit, behind 10 g/cm² Al',
    card: false,
    where: 'orbit',
    orbit: 'geo',
    wall: 10,
    flags: ['electrons_static'],
  },
]);

/**
 * Repository files whose content decides the numbers: their hash is the model revision `rev`.
 * The model, the input policy, this assembly and the tables they read.
 */
export function physicsFiles(root = ROOT) {
  const js = (dir) =>
    fs
      .readdirSync(path.join(root, dir))
      .filter((f) => f.endsWith('.js') || f.endsWith('.mjs'))
      .map((f) => `${dir}/${f}`);
  return [
    ...js('model/src'),
    'model/index.js',
    ...js('apps/shared/inputs'),
    'services/ingest/physics.mjs',
    'data/orbit_data.json',
    'data/shield_data.json',
    'data/phi_monthly.json',
    'data/models.json',
  ];
}

/** The model registry's dose_now entry: its text, references and the ranges it carries. */
export function doseNowEntry(models) {
  const m = models.models.find((x) => x.id === 'dose_now');
  if (!m || !m.range || !Array.isArray(m.range.mSv) || !Array.isArray(m.range.mGy))
    throw new Error('data/models.json has no dose_now entry with range.mSv and range.mGy');
  return m;
}

/** Round to `d` significant digits; `dir` -1 rounds down, +1 up, 0 to nearest. */
export function sig(x, d = 3, dir = 0) {
  if (!(x !== 0 && Number.isFinite(x))) return x === 0 ? 0 : x;
  const e = Math.floor(Math.log10(Math.abs(x))) - d + 1,
    f = Math.pow(10, -e),
    v = x * f,
    r = dir < 0 ? Math.floor(v + 1e-9) : dir > 0 ? Math.ceil(v - 1e-9) : Math.round(v);
  return e < 0 ? r / f : r * Math.pow(10, e);
}

/** A range [lo, hi] around values, rounded outward to two significant digits. */
const rangeOf = (lo, hi) => [sig(lo, C.doseRangeDigits, -1), sig(hi, C.doseRangeDigits, 1)];

/**
 * Proton rows for the SEP input at t: the feed's window and the archive, reaching back far enough
 * that an event in progress has its start and the sepBackgroundHours before it, up to
 * sepLookbackDays. Rows are [ms, ...values].
 */
export function protonRows(snapshot, ctx, t) {
  const feed = snapshot.feeds.protons;
  if (!feed) return null;
  const merged = new Map();
  for (const r of feed.rows) merged.set(Date.parse(r[0]), r);
  const fields = feed.fields;
  const take = (from) => {
    if (ctx && ctx.archive)
      for (const r of ctx.archive.rows('protons', from, t)) merged.set(Date.parse(r[0]), r);
    return [...merged.entries()].filter(([ms]) => ms <= t).sort((a, b) => a[0] - b[0]);
  };
  const limit = t - C.sepLookbackDays * DAY;
  let from = t - C.sepBackgroundHours * HOUR - DAY,
    rows = take(from);
  for (;;) {
    const ev = eventAt(
      protonSeries(
        fields,
        rows.map(([, r]) => r),
      ),
      t,
    );
    const need = ev ? ev.start - C.sepBackgroundHours * HOUR : from;
    if (need >= from || from <= limit) break;
    const n = rows.length;
    from = Math.max(limit, need - DAY);
    rows = take(from);
    // Nothing older recorded: the event's start is as far back as the record goes.
    if (rows.length === n) break;
  }
  return { fields, rows: rows.map(([, r]) => r) };
}

/** The newest L1 solar-wind speed in the snapshot as { t, speed } (km/s), or null. */
const windOf = (snapshot) => {
  const f = snapshot.feeds.wind;
  const i = f ? f.fields.indexOf('speed') + 1 : 0;
  const r = i > 0 ? f.rows.findLast((x) => typeof x[i] === 'number') : null;
  return r ? { t: r[0], speed: r[i] } : null;
};

/**
 * Spectra the measurement allows besides the one in use, for the SEP part of a range (live-model
 * design 4.3): the measured points joined without a fit, and, when protons above 500 MeV are an
 * upper limit, the points with that limit as if it were measured. Each is the evaluate() object.
 */
export function sepEnvelope(sep) {
  if (!sep || !sep.spectrum) return [];
  const chans = C.sepFitChannels
    .filter(([n]) => sep.channels[n])
    .map(([n, E]) => ({ name: n, E, J: sep.channels[n].J, point: sep.channels[n].point }));
  const out = [];
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const add = (table) => {
    if (!table) return;
    const s = { kind: 'table', table, tail: null };
    if (!same(s, sep.spectrum) && !out.some((x) => same(x, s))) out.push(s);
  };
  add(pointTable(chans));
  if (sep.tail === 'limit')
    add(pointTable(chans.map((c) => (c.name === 'ge500' ? { ...c, point: true } : c))));
  return out;
}

/** A result of evaluate() keeping only the components `keep` says yes to. */
function splitResult(raw, keep) {
  const data = {};
  for (const [sp, comps] of Object.entries(raw.data))
    for (const [c, a] of Object.entries(comps)) if (keep(c)) (data[sp] ||= {})[c] = a;
  return { ...raw, data };
}

/**
 * The dose-now physics for derive.mjs, bound to the repository's tables.
 * @param {{root?: string, tables?: {orbits, shield, phi, models}}} [opts]
 */
export function createPhysics({ root = ROOT, tables } = {}) {
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  const T = tables || {
    orbits: read('data/orbit_data.json'),
    shield: read('data/shield_data.json'),
    phi: read('data/phi_monthly.json'),
    models: read('data/models.json'),
  };
  const entry = doseNowEntry(T.models);
  const R = entry.range;

  /** The scenario of a place for a set of inputs, on a given day. */
  function scenario(place, inputs, dayMs, sep) {
    const sc = {
      ...scenarioInputs(inputs),
      flare: null,
      solarNeutrons: null,
      openL5: true,
      acr: true,
      trappedCorr: false,
      neutronModel: 'ogo6',
      jovian: true,
      dateMs: dayMs,
    };
    if (sep !== undefined) {
      sc.sep = sep;
      if (sep) sc.sepMode = 'rate';
      else delete sc.sepMode;
    }
    if (place.where === 'orbit') {
      sc.where = 'orbit';
      sc.orbit = T.orbits.orbits.find((o) => o.key === place.orbit);
      if (!sc.orbit) throw new Error(`no orbit ${place.orbit} in data/orbit_data.json`);
      sc.EP = T.orbits.EP;
      sc.EE = T.orbits.EE;
      sc.geoWorst = false;
    } else {
      sc.where = 'ip';
      sc.r_AU = 1;
      sc.hlon = helioLon('earth', dayMs);
    }
    return sc;
  }

  /**
   * Dose of a result per day: in all, and without the SEP. The SEP part is their difference, so
   * the steady part plus the SEP part is exactly the dose of the whole result, the number the 3D
   * view's dose panel computes for the same scenario. (Folding the parts on their own would not
   * add up: doses are interpolated in log thickness between the shells.)
   */
  function doses(raw, wall) {
    const all = orbitDose(raw, wall, T.shield);
    if (!Object.values(raw.data).some((c) => c.sep)) return { steady: all, sep: null };
    const steady = orbitDose(
      splitResult(raw, (c) => c !== 'sep'),
      wall,
      T.shield,
    );
    return {
      steady,
      sep: { mGy: Math.max(0, all.mGy - steady.mGy), mSv: Math.max(0, all.mSv - steady.mSv) },
    };
  }

  /**
   * One place for a set of inputs. envelope: false leaves out the other spectra the measurement
   * allows, which only widen the SEP range (the history rows carry no range).
   */
  function placeDose(place, inputs, dayMs, envelope = true) {
    const main = doses(evaluate(scenario(place, inputs, dayMs)), place.wall);
    const flags = [...place.flags];
    const out = {
      label: place.label,
      wall: HABITATS[place.wall] ? HABITATS[place.wall].name : `${place.wall} g/cm² Al`,
      mGy_day: sig(main.steady.mGy),
      mSv_day: sig(main.steady.mSv),
      range: {
        mGy: rangeOf(main.steady.mGy * R.mGy[0], main.steady.mGy * R.mGy[1]),
        mSv: rangeOf(main.steady.mSv * R.mSv[0], main.steady.mSv * R.mSv[1]),
      },
      bias: entry.bias || null,
      ...(place.measured ? { measured: place.measured } : {}),
      sep: null,
      flags,
    };
    if (main.sep) {
      // µ per hour from m per day: x 1000 / 24.
      const perH = (d) => (d * 1000) / 24;
      const rates = [main.sep];
      for (const s of envelope ? sepEnvelope(inputs.sep) : []) {
        const d = doses(evaluate(scenario(place, inputs, dayMs, s)), place.wall).sep;
        if (d) rates.push(d);
      }
      const lo = (k) => Math.min(...rates.map((d) => d[k])),
        hi = (k) => Math.max(...rates.map((d) => d[k]));
      out.sep = {
        uGy_h: sig(perH(main.sep.mGy)),
        uSv_h: sig(perH(main.sep.mSv)),
        range: {
          uGy_h: rangeOf(perH(lo('mGy')) * R.mGy[0], perH(hi('mGy')) * R.mGy[1]),
          uSv_h: rangeOf(perH(lo('mSv')) * R.mSv[0], perH(hi('mSv')) * R.mSv[1]),
        },
        spectra: rates.length,
      };
      flags.push('sep_unvalidated');
    }
    return out;
  }

  const day = (t) => Math.floor(Date.parse(t) / DAY) * DAY + DAY / 2;

  return {
    files: physicsFiles(root),
    fields: [
      'phi',
      'phi_src',
      'kp',
      'kp_src',
      'sep_on',
      'J0',
      'g1',
      'g2',
      'R0',
      'tail',
      ...PLACES.flatMap((p) => [`${p.id}_mGy`, `${p.id}_mSv`, `${p.id}_sep_uSv_h`, `${p.id}_event_mSv`]),
      'flags',
      // Appended after the flags, so the columns before them keep their places.
      'sep_since',
      'sep_table',
    ],
    meta: {
      expect: { dose_now: entry.expect },
      refs: entry.refs,
    },

    /**
     * The inputs at the snapshot's time. A feed of the snapshot may say which archive its rows were
     * imported from (`imported`, history.mjs, from provenance.json): Kp of an imported day is GFZ
     * Potsdam's definitive value, not SWPC's, and says so.
     */
    inputsAt(snapshot, ctx) {
      const t = Date.parse(snapshot.t);
      const feed = (id) => (snapshot.feeds[id] ? snapshot.feeds[id].rows : []);
      const res = inputsAt({
        t,
        phiTable: T.phi,
        protons: protonRows(snapshot, ctx, t),
        kp: feed('kp'),
        kp1m: feed('kp1m'),
        wind: windOf(snapshot),
      });
      const kp = snapshot.feeds.kp;
      if (kp && kp.imported && kp.imported.source === 'gfz_kp' && res.kp.src === 'swpc_3h')
        res.kp = { ...res.kp, src: 'gfz_definitive', basis: 'GFZ Potsdam definitive Kp', license: 'cite' };
      return res;
    },

    /** What decides the numbers: not the run's time, the wind, or ages and times shown beside them. */
    keyOf(inputs) {
      const s = inputs.sep;
      return {
        day: inputs.t.slice(0, 10),
        phi: inputs.phi.value,
        kp: inputs.kp.value,
        solar: inputs.solar.value,
        sep: s ? { spectrum: s.spectrum, tail: s.tail, channels: s.channels } : null,
        flags: inputs.flags,
      };
    },

    /** ctx.history (history.mjs): a row of the history, whose columns need no range. */
    doseNow(inputs, ctx) {
      const dayMs = day(inputs.t);
      const places = {};
      for (const p of PLACES) places[p.id] = placeDose(p, inputs, dayMs, !(ctx && ctx.history));
      const flags = [...inputs.flags];
      if (inputs.phi.value > ACR_FLAG_PHI) flags.push('acr_uncertain');
      for (const p of Object.values(places)) for (const f of p.flags) if (!flags.includes(f)) flags.push(f);
      return { places, flags };
    },

    /**
     * The dose since the event began, carried from run to run: the rate integrated over the runs
     * (trapezoids), skipping stretches longer than eventGapMaxMin without a modeled rate. Runs every
     * run, memo hit or not. Returns the places and flags with the event terms, and what to carry to
     * the next run.
     *
     * A run with the event on but its spectrum not modeled (sep_not_modeled) has no rate to add:
     * it carries the count over unchanged, and the next modeled run integrates from the last
     * modeled one (a stretch longer than eventGapMaxMin is a gap). The record starts at the first
     * run that saw the event, modeled or not, so a late spectrum does not read as a late record.
     */
    carry(doc, prev, now) {
      const s = doc.inputs.sep;
      const places = structuredClone(doc.places);
      const flags = doc.flags.filter((f) => f !== 'sep_event_partial' && f !== 'sep_event_gap');
      if (!s) return { places, flags, carry: null };
      const stamp = new Date(now).toISOString().replace('.000Z', 'Z');
      const same = prev && prev.since === s.since;
      const c = same
        ? structuredClone(prev)
        : { since: s.since, from: stamp, last: null, gaps: 0, rate: {}, dose: {} };
      const onPlaces = Object.entries(places).filter(([, p]) => p.sep);
      if (!onPlaces.length) return { places, flags, carry: c };
      // From the last modeled run, or from the first run that saw the event if none was modeled.
      const dtH = (now - Date.parse(c.last ?? c.from)) / HOUR;
      const gap = dtH * 60 > C.eventGapMaxMin;
      if (gap) c.gaps++;
      for (const [id, p] of onPlaces) {
        const r0 = c.rate[id],
          d = (c.dose[id] ||= { mSv: 0, mGy: 0 });
        if (r0 && !gap && dtH > 0) {
          // µ per hour times hours, in milli.
          d.mSv += (((r0.uSv_h + p.sep.uSv_h) / 2) * dtH) / 1000;
          d.mGy += (((r0.uGy_h + p.sep.uGy_h) / 2) * dtH) / 1000;
        }
        c.rate[id] = { uSv_h: p.sep.uSv_h, uGy_h: p.sep.uGy_h };
        p.sep.event_mSv = sig(d.mSv);
        p.sep.event_mGy = sig(d.mGy);
        p.sep.since = s.since;
        p.sep.counted_from = c.from;
      }
      c.last = stamp;
      // The trigger needs `points` five-minute points, then a run may be up to eventGapMaxMin
      // late: later than that, the record began after the event did.
      const lateMs = (RULES.sepEvent.points - 1) * 5 * MIN + C.eventGapMaxMin * MIN;
      if (Date.parse(c.from) - Date.parse(s.since) > lateMs) flags.push('sep_event_partial');
      if (c.gaps) flags.push('sep_event_gap');
      return { places, flags, carry: c };
    },

    compact(doc) {
      const per = (p) =>
        p
          ? [
              p.mGy_day,
              p.mSv_day,
              p.sep ? p.sep.uSv_h : null,
              p.sep ? (p.sep.event_mSv ?? null) : null,
              // The likely range of the steady dose equivalent, so the card can print it.
              p.range ? p.range.mSv : null,
            ]
          : null;
      const i = doc.inputs,
        s = i.sep;
      const out = {};
      for (const p of PLACES) if (p.card) out[p.id] = per(doc.places[p.id]);
      // Where the event dose was counted from (the first run that saw it), for the card's words.
      const counted = Object.values(doc.places).find((p) => p && p.sep && p.sep.counted_from);
      out.inputs = {
        phi: [i.phi.value, i.phi.src, i.phi.month],
        kp: [i.kp.value, i.kp.src, i.kp.t],
        sep:
          s && s.spectrum
            ? {
                since: s.since,
                ...(counted ? { counted_from: counted.sep.counted_from } : {}),
                ...(s.band ? { band: s.band } : { table: s.table }),
                tail: s.tail,
              }
            : null,
        solar: i.solar.value,
      };
      return out;
    },

    row(doc) {
      const i = doc.inputs,
        s = i.sep,
        b = s && s.band ? s.band : [null, null, null, null];
      const place = (id) => {
        const p = doc.places[id];
        return [
          p.mGy_day,
          p.mSv_day,
          p.sep ? p.sep.uSv_h : null,
          p.sep && p.sep.event_mSv != null ? p.sep.event_mSv : null,
        ];
      };
      return [
        i.phi.value,
        i.phi.src,
        i.kp.value,
        i.kp.src,
        s ? 1 : 0,
        ...b,
        s ? s.tail : null,
        ...PLACES.flatMap((p) => place(p.id)),
        doc.flags.join(' '),
        s ? s.since : null,
        // The joined points when the fit was not accepted, so a replay of the row has the spectrum.
        s && s.table ? s.table : null,
      ];
    },
  };
}

/** Every flag code dose now can raise has its words in apps/shared/inputs/flags.js. */
export const DOSE_FLAGS = Object.freeze(
  [
    ...new Set([
      ...PLACES.flatMap((p) => p.flags),
      'sep_unvalidated',
      'acr_uncertain',
      'sep_event_partial',
      'sep_event_gap',
    ]),
  ].filter((f) => {
    if (!FLAGS[f]) throw new Error(`dose-now flag ${f} has no text in apps/shared/inputs/flags.js`);
    return true;
  }),
);
