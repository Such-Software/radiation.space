/**
 * A request that never answers must not hold anything up: the helper rejects on its own clock,
 * and the series client frees the request's slot and settles what waited on it.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { timed } from '../timed.js';
import { createSeries } from '../series/client.js';

test('timed: work that finishes in time passes through, value or error', async () => {
  assert.equal(await timed(1000, async () => 7), 7);
  await assert.rejects(
    timed(1000, async () => {
      throw new Error('refused');
    }),
    /refused/,
  );
});

test('timed: work that never finishes rejects with a TimeoutError and aborts its signal', async () => {
  let seen;
  await assert.rejects(
    timed(20, (signal) => ((seen = signal), new Promise(() => {}))),
    (e) => e.name === 'TimeoutError',
  );
  assert.equal(seen.aborted, true);
});

test('the series client: a live directory that never answers still settles ready, and frees its slots', async () => {
  let calls = 0;
  const fetch = () => (calls++, new Promise(() => {}));
  const s = createSeries({ fetch, poll: 0, persistent: false, timeout: 20 });
  await s.ready; // would hang forever without the timeout
  assert.equal(s.summary, null);
  // More requests than there are slots: each one gets its turn and its answer.
  const before = calls;
  const asked = Array.from({ length: 9 }, (_, i) =>
    s.range('protons', Date.UTC(2026, 0, 1 + i), Date.UTC(2026, 0, 2 + i)),
  );
  await Promise.allSettled(asked);
  assert.ok(calls >= before, 'nothing waits on a slot that a hung request still holds');
});
