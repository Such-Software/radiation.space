// The engine client over fake workers: a MessageChannel pair stands in for the worker boundary,
// so results cross a structured clone as they do in a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createEngine } from '../engine/client.js';
import { ENGINE_PROTOCOL } from '../engine/protocol.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const quiet = { warn() {}, error() {} };

/**
 * A Worker whose engine side is `engine(port)`; the default answers like the real one: ready, then
 * { id, ok, result } with result = respond(op, args). Every instance is recorded in `made`.
 */
function fakeWorkers({
  ready = true,
  respond = (op, args) => ({ op, args }),
  delayMs = 5,
  revision = 'dev',
} = {}) {
  const made = [];
  class FakeWorker {
    constructor(url) {
      this.url = url;
      this.terminated = false;
      this.received = [];
      const { port1, port2 } = new MessageChannel();
      this.port = port1;
      this.inner = port2;
      port1.onmessage = (e) => !this.terminated && this.onmessage && this.onmessage(e);
      port2.onmessage = async (e) => {
        this.received.push(e.data);
        const { id, op, args } = e.data;
        await tick(delayMs);
        if (this.terminated) return;
        try {
          port2.postMessage({ id, ok: true, result: respond(op, args), ms: 1 });
        } catch (err) {
          port2.postMessage({ id, ok: false, error: err.message });
        }
      };
      if (ready)
        setTimeout(
          () => !this.terminated && port2.postMessage({ op: 'ready', protocol: ENGINE_PROTOCOL, revision }),
          1,
        );
      made.push(this);
    }
    postMessage(m) {
      this.port.postMessage(m);
    }
    fail() {
      this.onerror && this.onerror({ message: 'boom', preventDefault() {} });
    }
    terminate() {
      this.terminated = true;
      this.port.close();
      this.inner.close();
    }
  }
  return { Worker: FakeWorker, made, closeAll: () => made.forEach((w) => w.terminate()) };
}

const inlineHandle = (op, args) => ({ op, args, inline: true });

test('a hosted page runs the engine in a worker of the meta URL; results cross a structured clone', async () => {
  const f = fakeWorkers({ respond: (op, args) => ({ op, x: new Float64Array([args.v, 2]) }) });
  const engine = createEngine({ url: 'assets/engine-abc.js', Worker: f.Worker, log: quiet });
  await engine.ready;
  assert.equal(engine.mode, 'worker');
  assert.equal(f.made[0].url, 'assets/engine-abc.js');
  const r = await engine.call('evaluate', { v: 7 });
  assert.equal(r.op, 'evaluate');
  assert.ok(r.x instanceof Float64Array);
  assert.equal(r.x[0], 7);
  f.closeAll();
});

test('a one-file copy runs the engine text in a blob: worker', async () => {
  const f = fakeWorkers();
  const engine = createEngine({ url: null, text: 'self.onmessage = () => {}', Worker: f.Worker, log: quiet });
  await engine.ready;
  assert.equal(engine.mode, 'blob-worker');
  assert.match(f.made[0].url, /^blob:/);
  f.closeAll();
});

test('latest wins per channel: a newer call replaces the waiting one, which resolves to null', async () => {
  const f = fakeWorkers({ respond: (op, args) => args.v, delayMs: 20 });
  const engine = createEngine({ url: 'e.js', Worker: f.Worker, log: quiet });
  await engine.ready;
  const a = engine.call('spectrum', { v: 1 });
  const b = engine.call('spectrum', { v: 2 });
  const c = engine.call('spectrum', { v: 3 });
  const other = engine.call('probe', { v: 9 });
  assert.deepEqual(await Promise.all([a, b, c, other]), [1, null, 3, 9]);
  // Only the first and the last of the drag reached the engine.
  assert.deepEqual(
    f.made[0].received.filter((m) => m.op === 'spectrum').map((m) => m.args.v),
    [1, 3],
  );
  // No channel: every call goes.
  assert.deepEqual(
    await Promise.all([1, 2, 3].map((v) => engine.call('evaluate', { v }, { chan: null }))),
    [1, 2, 3],
  );
  f.closeAll();
});

test('an engine error rejects that call only', async () => {
  const f = fakeWorkers({
    respond: (op, args) => {
      if (args.bad) throw new Error('engine: result 3 is no longer kept');
      return 'ok';
    },
  });
  const engine = createEngine({ url: 'e.js', Worker: f.Worker, log: quiet });
  await assert.rejects(engine.call('doses', { bad: true }), /no longer kept/);
  assert.equal(await engine.call('doses', {}), 'ok');
  assert.equal(engine.mode, 'worker');
  f.closeAll();
});

test('no ready in time: the worker is terminated before the page engine takes over', async () => {
  const f = fakeWorkers({ ready: false });
  const loads = [];
  const engine = createEngine({
    url: 'e.js',
    Worker: f.Worker,
    readyTimeoutMs: 30,
    log: quiet,
    loadInline: async (src) => (loads.push(src), { handle: inlineHandle }),
  });
  await engine.ready;
  assert.equal(engine.mode, 'inline');
  assert.equal(f.made[0].terminated, true);
  assert.deepEqual(loads, [{ url: 'e.js', text: null }]);
  assert.deepEqual(await engine.call('probe', { v: 1 }), { op: 'probe', args: { v: 1 }, inline: true });
  f.closeAll();
});

test('a worker that fails to load falls back at once; no Worker at all runs on the page', async () => {
  const f = fakeWorkers({ ready: false });
  const engine = createEngine({
    url: 'missing.js',
    Worker: f.Worker,
    readyTimeoutMs: 5000,
    log: quiet,
    loadInline: async () => ({ handle: inlineHandle }),
  });
  await tick(5);
  f.made[0].fail();
  await engine.ready;
  assert.equal(engine.mode, 'inline');
  assert.equal(f.made[0].terminated, true);

  const none = createEngine({
    url: 'e.js',
    Worker: null,
    log: quiet,
    loadInline: async () => ({ handle: inlineHandle }),
  });
  await none.ready;
  assert.equal(none.mode, 'inline');
  f.closeAll();
});

test('a worker that dies mid-call: terminated, and its calls in flight answered by the page engine', async () => {
  const f = fakeWorkers({ respond: () => 'from worker', delayMs: 200 });
  const engine = createEngine({
    url: 'e.js',
    Worker: f.Worker,
    log: quiet,
    loadInline: async () => ({ handle: () => 'from page' }),
  });
  await engine.ready;
  const inFlight = engine.call('probe', {});
  await tick(10);
  f.made[0].fail();
  assert.equal(await inFlight, 'from page');
  assert.equal(engine.mode, 'inline');
  assert.equal(f.made[0].terminated, true);
  assert.equal(await engine.call('probe', {}), 'from page');
  f.closeAll();
});

test('calls made while the page engine loads after a crash wait for it, none reject', async () => {
  const f = fakeWorkers({ respond: () => 'from worker', delayMs: 200 });
  let release;
  const loaded = new Promise((ok) => (release = ok));
  const engine = createEngine({
    url: 'e.js',
    Worker: f.Worker,
    log: quiet,
    loadInline: async () => (await loaded, { handle: () => 'from page' }),
  });
  await engine.ready;
  const before = engine.call('a', {}, { chan: null });
  f.made[0].fail();
  // the worker is gone and the page engine not there yet
  const during = engine.call('b', {}, { chan: null });
  await tick(10);
  assert.equal(engine.mode, 'falling');
  release();
  assert.deepEqual(await Promise.all([before, during]), ['from page', 'from page']);
  assert.equal(engine.mode, 'inline');
  f.closeAll();
});

test('nothing to run: every call rejects, nothing hangs', async () => {
  const engine = createEngine({
    url: null,
    text: null,
    Worker: null,
    log: quiet,
    loadInline: async () => {
      throw new Error('engine: nothing to run on the page');
    },
  });
  await engine.ready;
  assert.equal(engine.mode, 'failed');
  await assert.rejects(engine.call('ping'), /unavailable/);
});

test('in Node, a handler runs inline from the start, asynchronously', async () => {
  const engine = createEngine({ handle: inlineHandle, Worker: null });
  let sync = true;
  const p = engine.call('ping', {}).then((r) => (assert.equal(sync, false), r));
  sync = false;
  assert.equal((await p).inline, true);
  assert.equal(engine.mode, 'inline');
});
