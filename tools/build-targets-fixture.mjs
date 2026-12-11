#!/usr/bin/env node
/**
 * Regression fixture for the dose path: what the dose panel and the dose strip compute, at many
 * depths, for four environments.
 *
 * Writes model/test/fixtures/targets_reference.json, which model/test/targets.test.js holds the
 * code to. The fixture was first written before the dose physics moved out of the 3D explorer
 * (apps/viz3d/src/dose.js) into model/src/targets.js, so the move could be shown to change no
 * number. It is a record of what the code computed, not a reference from the Python engine (that
 * is the parity fixture). Regenerate it only for an intended change to the dose path or its
 * tables, and say in the commit which numbers moved and why.
 *
 *   node tools/build-targets-fixture.mjs           write the fixture
 *   node tools/build-targets-fixture.mjs --print   print it instead
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from './lib/files.mjs';
import * as SR from '../model/index.js';

const ROOT = repoRoot(import.meta.url);
const OUT = path.join(ROOT, 'model/test/fixtures/targets_reference.json');
const read = (rel) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const ORBITS = read('data/orbit_data.json');
const SHIELD = read('data/shield_data.json');

/** Walls in g/cm² Al: below, between, on and above the simulated shells, and the ISS interior. */
export const WALLS = [0.3, 1, 2, 3, 5, 10, 20, 30, 45, 60, 80, 100, 120, SR.ISS_INTERIOR.id];

/** The 3D probe's scenario for a quiet day (apps/viz3d/src/probe.js), at a fixed date. */
const base = {
  phi: 600,
  kp: 2,
  solar: 'min',
  sep: null,
  sepMode: 'peak',
  sepHours: 48,
  openL5: true,
  acr: true,
  trappedCorr: false,
  neutronModel: 'ogo6',
  jovian: true,
  dateMs: Date.UTC(2026, 10, 14),
  EP: ORBITS.EP,
  EE: ORBITS.EE,
};
const ip = { ...base, where: 'ip', r_AU: 1, hlon: 0 };
const iss = { ...base, where: 'orbit', orbit: ORBITS.orbits.find((o) => o.key === 'c_400_51.6') };

/** The whole-event spectra the probe builds for the dose panel: SEP and solar neutrons only. */
function eventOnly(sc) {
  const f = SR.evaluate({ ...sc, sepMode: 'fluence' }),
    data = {};
  for (const sp in f.data)
    for (const c of ['sep', 'solar_n']) if (f.data[sp][c]) (data[sp] ||= {})[c] = f.data[sp][c];
  return { E: f.E, data, flags: [], meta: f.meta };
}

export const SCENARIOS = {
  ip_quiet: {
    description: 'Free space at 1 AU, phi 600 MV, quiet Sun: the 3D probe on a quiet day',
    raw: () => SR.evaluate(ip),
  },
  iss_quiet: {
    description: 'ISS orbit (400 km, 51.6 deg), phi 600 MV, Kp 2, AP8/AE8 MIN, quiet Sun',
    raw: () => SR.evaluate(iss),
  },
  ip_sep_peak: {
    description: 'Free space at 1 AU, phi 600 MV, at the peak of the October 2003 event',
    raw: () => SR.evaluate({ ...ip, sep: 'sep2003_oct28' }),
  },
  ip_sep_fluence: {
    description: 'Free space at 1 AU: the whole October 2003 event, SEP and solar neutrons only (fluence)',
    raw: () => eventOnly({ ...ip, sep: 'sep2003_oct28' }),
  },
};

export function build() {
  const scenarios = {};
  for (const [key, s] of Object.entries(SCENARIOS)) {
    const raw = s.raw(),
      walls = [];
    for (const wall of WALLS) {
      const strip = SR.orbitDose(raw, wall, SHIELD);
      walls.push({
        wall,
        strip: { mGy: strip.mGy, mSv: strip.mSv },
        targets: SR.computeDoses(raw, wall, SHIELD).map((x) => ({
          id: x.id,
          kind: x.kind,
          name: x.name,
          sub: x.sub,
          perDay: x.perDay,
          capped: x.capped,
          cats: x.cats,
        })),
      });
    }
    scenarios[key] = { description: s.description, walls };
  }
  return {
    meta: {
      generator: 'tools/build-targets-fixture.mjs',
      note: 'Dose panel rows (computeDoses) and dose strip (orbitDose) at each wall. perDay and cats: Sv/day for people, rad(Si)/day for chips; strip: mGy/day in water at the wall, mSv/day at 5 g/cm2 further in.',
      walls: WALLS,
    },
    scenarios,
  };
}

/** Readable and diffable: one line per wall. */
function format(f) {
  const lines = ['{', `  "meta": ${JSON.stringify(f.meta)},`, '  "scenarios": {'];
  const keys = Object.keys(f.scenarios);
  keys.forEach((k, i) => {
    const s = f.scenarios[k];
    lines.push(`    ${JSON.stringify(k)}: {`, `      "description": ${JSON.stringify(s.description)},`);
    lines.push('      "walls": [');
    s.walls.forEach((w, j) => lines.push(`        ${JSON.stringify(w)}${j < s.walls.length - 1 ? ',' : ''}`));
    lines.push('      ]', `    }${i < keys.length - 1 ? ',' : ''}`);
  });
  lines.push('  }', '}');
  return lines.join('\n') + '\n';
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const text = format(build());
  if (process.argv.includes('--print')) process.stdout.write(text);
  else {
    fs.writeFileSync(OUT, text);
    console.log(`wrote ${path.relative(ROOT, OUT)} (${text.length} bytes)`);
  }
}
