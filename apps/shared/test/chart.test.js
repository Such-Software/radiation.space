/**
 * The interactive component's pure rules (the DOM side is checked by eye and on devices): legend
 * toggle and isolate, and reference labels that never overlap on a short chart.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { legendClick } from '../chart/chart.js';
import { layout, drawBase } from '../chart/render.js';
import { G, refLines } from '../swpc-scales.js';
import { loadFixture, recordingContext } from './fixture.js';

const all = ['gcr', 'trapped', 'sep', 'total'];

test('a click toggles at once; a second click within 300 ms isolates', () => {
  let r = legendClick({ hidden: new Set(), all, id: 'gcr', last: null, now: 1000 });
  assert.deepEqual([...r.hidden], ['gcr'], 'the first click is never delayed');
  r = legendClick({ hidden: r.hidden, all, id: 'gcr', last: r.last, now: 1200 });
  assert.deepEqual([...r.hidden].sort(), ['sep', 'total', 'trapped'], 'only GCR shown');
  assert.equal(r.last, null);
});

test('isolating an isolated series shows all again', () => {
  const hidden = new Set(['trapped', 'sep', 'total']);
  let r = legendClick({ hidden, all, id: 'gcr', last: null, now: 0 });
  r = legendClick({ hidden: r.hidden, all, id: 'gcr', last: r.last, now: 250 });
  assert.equal(r.hidden.size, 0);
});

test('slow clicks, or clicks on different items, just toggle', () => {
  let r = legendClick({ hidden: new Set(), all, id: 'gcr', last: null, now: 0 });
  r = legendClick({ hidden: r.hidden, all, id: 'gcr', last: r.last, now: 301 });
  assert.equal(r.hidden.size, 0, 'shown again');
  r = legendClick({ hidden: r.hidden, all, id: 'gcr', last: null, now: 1000 });
  r = legendClick({ hidden: r.hidden, all, id: 'sep', last: r.last, now: 1100 });
  assert.deepEqual([...r.hidden].sort(), ['gcr', 'sep']);
});

test('reference labels stay inside the plot and never overlap', () => {
  const kp = loadFixture('kp-7d');
  const spec = {
    x: { type: 'time' },
    y: { type: 'linear', label: 'Kp', domain: [0, 9] },
    series: [{ id: 'kp', x: kp.t, y: kp.col.kp, mark: 'bars' }],
    refLines: refLines(G, 'kp'),
  };
  const ctx = recordingContext();
  const L = layout(ctx, spec, {}, { width: 360, height: 140 });
  ctx.calls.length = 0;
  drawBase(ctx, L, spec, {});
  const labels = [];
  let baseline = 'alphabetic';
  for (const c of ctx.calls) {
    if (c[0] === 'set' && c[1] === 'textBaseline') baseline = c[2];
    if (c[0] === 'fillText' && /^G\d$/.test(c[1])) {
      const top = baseline === 'top' ? c[3] : c[3] - 10;
      labels.push([c[1], top]);
    }
  }
  assert.ok(labels.length >= 3, labels.join(' '));
  for (const [, top] of labels) assert.ok(top >= L.plot.y - 0.5 && top + 10 <= L.plot.y + L.plot.h + 0.5);
  labels.sort((a, b) => a[1] - b[1]);
  for (let i = 1; i < labels.length; i++)
    assert.ok(labels[i][1] - labels[i - 1][1] >= 10, `${labels[i - 1][0]} and ${labels[i][0]} overlap`);
});
