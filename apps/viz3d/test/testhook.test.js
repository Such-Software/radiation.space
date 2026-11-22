/**
 * The parameter-free state hook used by visual and state regression tooling.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { offerHook, snapshot } from '../src/testhook.js';

test('a snapshot is JSON-safe: Sets sorted, numbers rounded, functions and DOM nodes dropped', () => {
  const st = {
    ms: 1795372800123,
    t: 1795372800123.4567,
    phi: 600,
    flow: 1 / 3,
    on: new Set(['tp|1', 'gcr_p|0', 'sw|0']),
    ctx: new Set(['stars', 'labels']),
    event: { key: 'sep2003_oct28', on: false, lonSrc: NaN },
    free: [0, 0.1 + 0.2, -0],
    pin: null,
    follow: undefined,
    fn: () => 1,
    el: { nodeType: 1, nodeName: 'DIV' },
  };
  const s = snapshot(st, { tour: 2, card: null });
  assert.deepEqual(s.on, ['gcr_p|0', 'sw|0', 'tp|1']);
  assert.deepEqual(s.ctx, ['labels', 'stars']);
  assert.equal(s.ms, 1795372800123);
  assert.equal(s.t, 1795372800120);
  assert.equal(s.flow, 0.333333333333);
  assert.deepEqual(s.free, [0, 0.3, 0]);
  assert.equal(s.event.lonSrc, 'NaN');
  assert.equal(s.pin, null);
  assert.equal(s.follow, null);
  assert.ok(!('fn' in s) && !('el' in s));
  assert.deepEqual(s.extra, { card: null, tour: 2 });
  assert.deepEqual(JSON.parse(JSON.stringify(s)), s);
  // Key order is fixed, so two snapshots of equal states serialize identically.
  assert.equal(JSON.stringify(snapshot({ b: 1, a: 2 })), JSON.stringify(snapshot({ a: 2, b: 1 })));
});

test('the hook is offered only when a harness defined it, and reads the state when asked', () => {
  const st = { on: new Set(['a|0']) };
  delete globalThis.__RS_HOOK__;
  offerHook(st, () => ({}));
  let got = null;
  globalThis.__RS_HOOK__ = (h) => {
    got = h;
  };
  try {
    offerHook(st, () => ({ intro: true }));
    st.on.add('b|1');
    assert.deepEqual(got.snapshot(), { on: ['a|0', 'b|1'], extra: { intro: true } });
  } finally {
    delete globalThis.__RS_HOOK__;
  }
});
