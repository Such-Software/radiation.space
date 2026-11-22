/**
 * The state store: identity kept, notifications by key, batched to a microtask.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/state/store.js';

const tick = () => new Promise((r) => queueMicrotask(r));

test('the store keeps the object it was given', () => {
  const st = { rate: 1, on: new Set() };
  const store = createStore(st);
  assert.equal(store.state, st);
  store.set({ rate: 60 });
  assert.equal(st.rate, 60);
});

test('changes are batched per microtask and delivered only to subscribers of a changed key', async () => {
  const store = createStore({ rate: 1, focus: 'earth', phi: 600 });
  const got = [];
  store.subscribe(['rate', 'focus'], (s, keys, meta) => got.push(['rf', [...keys].sort(), meta]));
  store.subscribe(['phi'], (s, keys) => got.push(['phi', [...keys]]));
  store.subscribe('*', (s, keys) => got.push(['all', [...keys].sort()]));
  store.set({ rate: 60 });
  store.set({ focus: 'sun' }, { source: 'user', nav: true });
  store.set({ rate: 60 }); // unchanged: no new key
  assert.equal(got.length, 0, 'nothing is delivered synchronously');
  await tick();
  assert.deepEqual(got, [
    ['rf', ['focus', 'rate'], { source: 'user', nav: true }],
    ['all', ['focus', 'rate']],
  ]);
  got.length = 0;
  await tick();
  assert.equal(got.length, 0, 'a batch is delivered once');
});

test('unchanged values, equal Sets and in-place mutations', async () => {
  const store = createStore({ on: new Set(['a|0']), focus: 'earth' });
  let n = 0,
    keys = null;
  store.subscribe('*', (s, k) => {
    n++;
    keys = [...k];
  });
  store.set({ focus: 'earth', on: new Set(['a|0']) });
  store.flush();
  assert.equal(n, 0);
  store.state.on.add('b|1');
  store.touch('on');
  store.flush();
  assert.equal(n, 1);
  assert.deepEqual(keys, ['on']);
  store.set({ on: new Set(['a|0']) });
  store.flush();
  assert.equal(n, 2);
});

test('the most navigational meta wins a batch; pseudo-keys can be touched', () => {
  const store = createStore({ ms: 0, rate: 1 });
  let meta = null,
    keys = null;
  store.subscribe(['timeJump'], (s, k, m) => {
    meta = m;
    keys = [...k].sort();
  });
  store.set({ rate: 60 }, { source: 'user' });
  store.set({ ms: 5 }, { source: 'replay', nav: true });
  store.touch('timeJump', { source: 'replay', nav: true });
  store.set({ rate: 300 }, { source: 'boot' });
  store.flush();
  assert.deepEqual(meta, { source: 'replay', nav: true });
  assert.deepEqual(keys, ['ms', 'rate', 'timeJump']);
});

test('unsubscribe stops delivery, also for a subscriber removed during a batch', () => {
  const store = createStore({ x: 0 });
  const seen = [];
  let offB = null;
  const offA = store.subscribe(['x'], () => {
    seen.push('a');
    offB();
  });
  offB = store.subscribe(['x'], () => seen.push('b'));
  store.set({ x: 1 });
  store.flush();
  assert.deepEqual(seen, ['a']);
  offA();
  store.set({ x: 2 });
  store.flush();
  assert.deepEqual(seen, ['a']);
});
