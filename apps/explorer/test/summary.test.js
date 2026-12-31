// The sentence the explorer adds to the chart's text alternative, on real model results. Its
// numbers are checked against the model's own total, so this test pins the wording and which
// numbers go in it, not the physics.
import test from 'node:test';
import assert from 'node:assert/strict';
import { summarize, thresholds } from '../src/summary.js';
import { fmt } from '../../shared/format.js';
import { issQuiet, issFluence, ip1AU, SR } from './scenarios.js';

const top = (res) => res.E[res.E.length - 1];
const above = (res, sp, e) => fmt(SR.integrate(res.E, SR.total(res, sp), e, top(res)));

test('ISS, quiet: integral flux of the total above 1, 10 and 100 MeV', () => {
  const res = issQuiet();
  const s = summarize(res, 'H', { ids: ['gcr', 'trapped', 'secondary', 'total'] });
  assert.equal(
    s,
    `Protons, total: ${above(res, 'H', 1)} per cm² per second above 1 MeV, ` +
      `${above(res, 'H', 10)} above 10 MeV, ${above(res, 'H', 100)} above 100 MeV.`,
  );
  // the 10 MeV figure is the page's "Protons above 10 MeV" row
  assert.match(s, /16\.3 above 10 MeV/);
});

test('ISS with the 2003 Oct 28 event as fluence: the event in its own unit, outside the total', () => {
  const res = issFluence();
  const s = summarize(res, 'H', { fluence: true, ids: ['sep', 'trapped', 'secondary', 'total'] });
  // the total is the rates only: the model's total less the SEP component
  const rates = SR.total(res, 'H').map((v, i) => v - res.data.H.sep[i]);
  const r10 = fmt(SR.integrate(res.E, rates, 10, top(res)));
  assert.match(s, new RegExp(`^Protons, total: .* ${r10.replace('.', '\\.')} above 10 MeV`));
  const sep10 = fmt(SR.integrate(res.E, res.data.H.sep, 10, top(res)));
  assert.ok(s.endsWith(` Solar storm, whole event, above 10 MeV: ${sep10} per cm², not in the total.`), s);
  assert.ok(!s.includes('peak'));

  // nuclei per nucleon; neutrons name their own event
  const fe = summarize(res, 'Fe', { fluence: true, ids: ['gcr', 'sep', 'total'] });
  assert.match(
    fe,
    /^Iron, total: .* above 1 MeV\/n, .* above 10 MeV\/n, .* above 100 MeV\/n\. Solar storm, whole event, above 10 MeV\/n: /,
  );
  const n = summarize(res, 'n', { fluence: true, ids: ['albedo', 'solar_n', 'total'] });
  assert.match(n, /Solar-flare neutrons, whole event, above 10 MeV: \S+ per cm², not in the total\.$/);
});

test('in rate mode an event is part of the total and gets no fluence sentence', () => {
  const res = issFluence();
  const s = summarize(res, 'H', { fluence: false, ids: ['sep', 'trapped', 'total'] });
  assert.ok(!/fluence|whole event/.test(s));
  assert.match(s, new RegExp(`${above(res, 'H', 10).replace('.', '\\.')} above 10 MeV`));
});

test('photons use keV thresholds; an empty chart says so', () => {
  const res = ip1AU();
  assert.deepEqual(thresholds('gamma'), [0.01, 0.1, 1]);
  const g = summarize(res, 'gamma', { ids: ['cxb', 'solar', 'total'] });
  assert.match(
    g,
    /^Photons, total: \S+ per cm² per second above 10 keV, \S+ above 100 keV, \S+ above 1 MeV\.$/,
  );
  assert.equal(summarize(res, 'pi', { ids: [] }), 'No pions at this location in this scenario.');
});
