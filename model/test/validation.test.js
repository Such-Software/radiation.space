/**
 * A scenario the model cannot evaluate is refused by name. Before this a NaN distance came out as
 * a plausible dose, and a mistyped option was taken for its default.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import * as SR from '../index.js';

const load = (name) => JSON.parse(fs.readFileSync(new URL(`../../data/${name}`, import.meta.url), 'utf8'));
const SHIELD = load('shield_data.json');
const ip = (over) => ({ where: 'ip', r_AU: 1, phi: 450, ...over });

test('evaluate refuses numbers that are not numbers, and names the field', () => {
  assert.throws(() => SR.evaluate(ip({ r_AU: NaN })), /r_AU must be a number/);
  assert.throws(() => SR.evaluate(ip({ r_AU: 'abc' })), /r_AU must be a number/);
  assert.throws(() => SR.evaluate(ip({ phi: NaN })), /phi must be a number/);
  assert.throws(() => SR.evaluate(ip({ phi: undefined })), /phi must be a number/);
  assert.throws(() => SR.evaluate(ip({ kp: 12 })), /kp must be a number/);
  assert.throws(() => SR.evaluate(ip({ where: 'moon' })), /where must be/);
  assert.throws(() => SR.evaluate(ip({ sep: 'nosuch' })), /unknown SEP reference event nosuch/);
  assert.throws(() => SR.evaluate(ip({ sep: 'constructor' })), /unknown SEP reference event/);
  assert.throws(() => SR.evaluate({ where: 'orbit', phi: 600, solar: 'min' }), /needs sc\.orbit/);
  assert.ok(SR.evaluate(ip({})).E.length > 0, 'a sound scenario still evaluates');
});

test('shield refuses a thickness that has no matrices instead of returning an empty inside', () => {
  const res = SR.evaluate(ip({}));
  assert.throws(() => SR.shield(res, 5, SHIELD), /no matrices for 5 g\/cm2/);
  for (const t of SHIELD.thicknesses)
    assert.ok(Object.keys(SR.shield(res, t, SHIELD).data).length > 0, `${t}`);
});

test('the command line refuses a value it cannot read and an option it does not know', () => {
  const cli = fileURLToPath(new URL('../cli.js', import.meta.url));
  const run = (...args) => {
    try {
      execFileSync(process.execPath, [cli, ...args], { stdio: 'pipe' });
      return null;
    } catch (e) {
      return String(e.stderr);
    }
  };
  assert.match(run('--ip', 'abc', '--dose'), /--ip takes a number/);
  assert.match(run('--phi', 'abc'), /--phi takes a number/);
  assert.match(run('--shild', '10'), /Unknown option --shild/);
  assert.match(run('--solar', 'mid'), /--solar takes min \| max/);
  assert.match(run('--sep', 'nosuch'), /Unknown SEP reference event/);
  assert.match(run('--date', 'someday'), /--date takes YYYY-MM-DD/);
  assert.match(run('--shield', '5'), /--shield must be one of/);
  assert.equal(run('--ip', '1', '--phi', '450', '--shield', '100', '--dose'), null);
});
