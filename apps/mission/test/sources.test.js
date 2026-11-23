/**
 * The honesty contract, enforced: every show() call names its source, every citation is in the
 * catalog, every game setting is in settings.js, and every block of data/mission.json the game
 * reads carries a source.
 */
import './data-load.js';
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { SETTINGS } from '../src/settings.js';
import { REFS, srcNote } from '../src/show.js';

const HERE = path.dirname(fileURLToPath(import.meta.url));
const SRC = path.join(HERE, '../src');
const ROOT = path.join(HERE, '../../..');
const refs = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/references.json'), 'utf8'));
const data = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/mission.json'), 'utf8'));

function files(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? files(p) : p.endsWith('.js') ? [p] : [];
  });
}

/** The arguments of each show( call, as raw text, with balanced brackets. */
function showCalls(text) {
  const out = [];
  const re = /\bshow\(/g;
  let m;
  while ((m = re.exec(text))) {
    if (/function\s+$/.test(text.slice(Math.max(0, m.index - 9), m.index))) continue;
    let depth = 1,
      i = m.index + 5,
      quote = null;
    for (; i < text.length && depth; i++) {
      const c = text[i];
      if (quote) {
        if (c === '\\') i++;
        else if (c === quote) quote = null;
      } else if (c === "'" || c === '"' || c === '`') quote = c;
      else if ('([{'.includes(c)) depth++;
      else if (')]}'.includes(c)) depth--;
    }
    out.push(text.slice(m.index + 5, i - 1));
  }
  return out;
}

const validSrc = (src) => {
  if (src === 'model' || src === 'trajectory') return true;
  const r = /^\[ref:([a-z0-9_]+)\]$/.exec(src);
  if (r) return r[1] in refs;
  const s = /^setting:([A-Za-z0-9_]+)$/.exec(src);
  // the game's settings, or the generator's (data/mission.json settings)
  return !!(s && (s[1] in SETTINGS || s[1] in data.settings));
};

test('every show() call names a known source as a literal', () => {
  let n = 0;
  for (const f of files(SRC)) {
    const rel = path.relative(SRC, f);
    if (rel === 'show.js') continue;
    for (const args of showCalls(fs.readFileSync(f, 'utf8'))) {
      n++;
      const lits = [
        ...args.matchAll(/'((?:model|trajectory|\[ref:[a-z0-9_]+\]|setting:[A-Za-z0-9_]+))'/g),
      ].map((x) => x[1]);
      assert.equal(lits.length, 1, `${rel}: show(${args.slice(0, 80)}) needs exactly one literal source`);
      assert.ok(validSrc(lits[0]), `${rel}: unknown source ${lits[0]}`);
    }
  }
  assert.ok(n > 30, `found ${n} show() calls`);
});

test('the labels the game shows for its citations are catalog entries', () => {
  for (const id of Object.keys(REFS)) assert.ok(id in refs, `${id} is not in data/references.json`);
  assert.throws(() => srcNote('setting:nope'));
  assert.match(srcNote('[ref:nasa_std_3001]'), /NASA-STD-3001/);
});

test('every game setting has a label, what is shown, and a reason', () => {
  for (const [k, s] of Object.entries(SETTINGS)) {
    assert.ok(s.label && s.shown && s.reason, k);
    assert.ok(s.value !== undefined, k);
  }
});

test('data/mission.json: each block the game reads carries a valid source', () => {
  for (const block of ['gcr', 'depths']) assert.ok(validSrc(data[block].src), block);
  for (const r of data.phi.src) assert.ok(validSrc(r.src), `phi ${r.from}`);
  for (const [k, v] of Object.entries(data.storms_src)) assert.ok(validSrc(v), `storms_src.${k}`);
  for (const k of ['dates', 'vinf', 'dv']) assert.ok(validSrc(data.windows_src[k]), `windows_src.${k}`);
  for (const v of Object.values(data.msl.src)) assert.ok(validSrc(v), 'msl');
  assert.ok(validSrc(data.limits.src), 'limits');
  for (const a of data.alerts) assert.ok(validSrc(a.src), `alert ${a.onset}`);
  for (const s of data.storms) for (const v of Object.values(s.src)) assert.ok(validSrc(v), `storm ${s.id}`);
});
