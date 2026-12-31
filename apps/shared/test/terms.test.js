import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { glossary, placeTip, term } from '../terms/terms.js';
import { fullscreenKind } from '../fullscreen.js';

test('every glossary entry has a label, a name, a wiki page and a short sentence', () => {
  assert.ok(Object.keys(glossary).length >= 68);
  for (const [id, g] of Object.entries(glossary)) {
    assert.match(id, /^[a-z][a-z0-9]*$/);
    for (const key of ['label', 'name', 'say', 'page']) assert.ok(g[key], `${id} ${key}`);
    assert.ok(g.say.split(/\s+/).length <= 15, `${id}: ${g.say}`);
    assert.match(g.say, /[.]$/, id);
    assert.ok(fs.existsSync(new URL(`../../../site/wiki/${g.page}.md`, import.meta.url)), g.page);
  }
});

test('a term is written as markup, with its text escaped', () => {
  assert.equal(term('pfu', 'pfu'), '<span class="rs-term" data-term="pfu">pfu</span>');
  assert.equal(term('heavy', 'Z<3'), '<span class="rs-term" data-term="heavy">Z&lt;3</span>');
});

test('the tip stays inside the window, above its term or below it', () => {
  const win = { width: 390, height: 844 };
  const tip = { width: 280, height: 90 };
  const at = (left, top) => placeTip({ left, top, width: 30, height: 20, bottom: top + 20 }, tip, win);
  assert.deepEqual(at(180, 400), { left: 55, top: 302 });
  assert.deepEqual(at(0, 20), { left: 8, top: 48 });
  assert.deepEqual(at(370, 800), { left: 102, top: 702 });
});

test('full screen is offered where the browser has it, and installing on an iPhone', () => {
  const win = (coarse, enabled, ua, standalone = false) => ({
    matchMedia: (q) => ({ matches: q.includes('coarse') ? coarse : standalone }),
    document: { fullscreenEnabled: enabled },
    navigator: { userAgent: ua },
  });
  assert.equal(fullscreenKind(win(true, true, 'Android')), 'button');
  assert.equal(fullscreenKind(win(false, true, 'Mac')), null);
  assert.equal(fullscreenKind(win(true, false, 'iPhone')), 'install');
  assert.equal(fullscreenKind(win(true, false, 'iPhone', true)), null);
});

test('a term without its text is refused rather than printed as undefined', () => {
  assert.throws(() => term('mev'), /needs the text/);
});
