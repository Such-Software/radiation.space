/**
 * The page's side of the model engine: createEngine() starts the engine and returns call(op,
 * args), a Promise of the result. Where the engine runs, best first:
 *
 *   'worker'       a Web Worker of the hosted engine script, named by
 *                  <meta name="radiation-space-engine" content="assets/engine-<hash>.js">
 *   'blob-worker'  a Web Worker of the engine text a one-file offline copy carries in
 *                  <script type="text/plain" id="rs-engine">, through a blob: URL
 *   'inline'       the same script run on the page, its handle() called on the main thread, each
 *                  call deferred a task so the API stays asynchronous
 *   'failed'       no engine: every call rejects
 *
 * A worker that reports an error, or is not ready within readyTimeoutMs, is terminated before the
 * client falls back to inline, so two engines never answer; calls in flight then are sent again.
 *
 * Latest wins per channel: while a call on a channel is in flight, a newer call replaces the one
 * waiting behind it, and the replaced call resolves to null (callers ignore null). A slider drag
 * therefore keeps at most two evaluations outstanding and always ends on its last value. The
 * channel defaults to the op; { chan: null } opts out.
 */
import { ENGINE_INLINE_ID, ENGINE_META, ENGINE_PROTOCOL } from './protocol.js';

/* global __REVISION__ */
const REVISION = typeof __REVISION__ === 'string' ? __REVISION__ : 'dev';

const doc = () => globalThis.document;
const metaContent = (name) => doc()?.querySelector(`meta[name="${name}"]`)?.getAttribute('content') || null;
const inlineText = (id) => doc()?.getElementById(id)?.textContent || null;

/**
 * Run the engine script on the page: from its text (a one-file copy) or its URL (same origin, which
 * the hosted pages' policy allows). Resolves to globalThis.RSEngine.
 */
function loadOnPage({ url, text }) {
  if (globalThis.RSEngine) return Promise.resolve(globalThis.RSEngine);
  const d = doc();
  if (!d || (!url && !text)) return Promise.reject(new Error('engine: nothing to run on the page'));
  return new Promise((resolve, reject) => {
    const s = d.createElement('script');
    const done = () =>
      globalThis.RSEngine ? resolve(globalThis.RSEngine) : reject(new Error('engine: script did not load'));
    if (text) {
      s.textContent = text;
      d.head.appendChild(s);
      done();
    } else {
      s.src = url;
      s.onload = done;
      s.onerror = () => reject(new Error(`engine: ${url} did not load`));
      d.head.appendChild(s);
    }
  });
}

/**
 * @param {object} [o]
 * @param {string|null} [o.url] the engine script (default: the page's engine meta)
 * @param {string|null} [o.text] the engine script's text (default: a one-file copy's inline block)
 * @param {Function} [o.Worker] Worker constructor (tests pass a fake; null: no workers)
 * @param {number} [o.readyTimeoutMs]
 * @param {Function} [o.loadInline] ({ url, text }) -> Promise<{ handle }>, the on-page fallback
 * @param {Function} [o.handle] run this handler inline from the start (Node, tests)
 * @param {object} [o.log] console-like, for the build mismatch and fallback notes
 */
export function createEngine({
  url = metaContent(ENGINE_META),
  text = url ? null : inlineText(ENGINE_INLINE_ID),
  Worker = globalThis.Worker,
  readyTimeoutMs = 4000,
  loadInline = loadOnPage,
  handle = null,
  log = console,
} = {}) {
  let mode = 'starting';
  let worker = null;
  let inline = handle;
  let nextId = 1;
  const pending = new Map(); // id -> { op, args, resolve, reject }
  const channels = new Map(); // chan -> { busy, queued }
  const stats = { calls: 0, ms: {} };

  function settle(id, msg) {
    const p = pending.get(id);
    if (!p) return;
    pending.delete(id);
    if (msg.ok) {
      if (typeof msg.ms === 'number') stats.ms[p.op] = msg.ms;
      p.resolve(msg.result);
    } else p.reject(new Error(msg.error || 'engine error'));
  }

  function runInline(p) {
    setTimeout(() => {
      const t0 = globalThis.performance?.now?.() ?? Date.now();
      try {
        const result = inline(p.op, p.args);
        stats.ms[p.op] = (globalThis.performance?.now?.() ?? Date.now()) - t0;
        p.resolve(result);
      } catch (e) {
        p.reject(e instanceof Error ? e : new Error(String(e)));
      }
    }, 0);
  }

  /**
   * Stop the worker for good; calls it had not answered go to the inline engine. While the inline
   * engine loads, the mode is 'falling' and new calls wait in `pending` with the others.
   */
  async function fallBack(reason) {
    const starting = mode === 'starting';
    if (!starting) mode = 'falling';
    if (worker) {
      try {
        worker.terminate();
      } catch {
        // already gone
      }
      worker = null;
    }
    if (!starting) log?.warn?.(`radiation.space engine: ${reason}; running on the page`);
    try {
      if (!inline) inline = (await loadInline({ url, text })).handle;
      if (mode === 'failed') return; // closed while the page engine loaded
      mode = 'inline';
    } catch (e) {
      mode = 'failed';
      log?.error?.(`radiation.space engine: ${e.message}`);
    }
    const waiting = [...pending.values()];
    pending.clear();
    for (const p of waiting) {
      if (mode === 'inline') runInline(p);
      else p.reject(new Error('engine unavailable'));
    }
  }

  function startWorker() {
    if (!Worker || (!url && !text)) return Promise.resolve(false);
    return new Promise((resolve) => {
      let src = url;
      let blob = null;
      let timer = null;
      const finish = (ok) => {
        clearTimeout(timer);
        if (blob) URL.revokeObjectURL(blob);
        blob = null;
        resolve(ok);
      };
      try {
        if (!src) src = blob = URL.createObjectURL(new Blob([text], { type: 'text/javascript' }));
        worker = new Worker(src);
      } catch {
        worker = null;
        finish(false);
        return;
      }
      const w = worker;
      w.onmessage = (e) => {
        const msg = e.data || {};
        if (msg.op === 'ready') {
          if (mode !== 'starting' || w !== worker) return;
          if (msg.protocol !== ENGINE_PROTOCOL)
            log?.warn?.(`radiation.space engine: protocol ${msg.protocol}, the page speaks ${ENGINE_PROTOCOL}`);
          if (msg.revision !== REVISION)
            log?.warn?.(`radiation.space engine: build ${msg.revision}, page ${REVISION}`);
          mode = url ? 'worker' : 'blob-worker';
          finish(true);
        } else if (w === worker) settle(msg.id, msg);
      };
      w.onerror = (e) => {
        if (w !== worker) return;
        e?.preventDefault?.();
        if (mode === 'starting') {
          try {
            w.terminate();
          } catch {
            // already gone
          }
          worker = null;
          finish(false);
        } else fallBack('the worker stopped');
      };
      timer = setTimeout(() => {
        if (mode !== 'starting') return;
        try {
          w.terminate();
        } catch {
          // already gone
        }
        worker = null;
        finish(false);
      }, readyTimeoutMs);
    });
  }

  const ready = (async () => {
    if (inline) {
      mode = 'inline';
      return;
    }
    if (await startWorker()) return;
    await fallBack('no worker');
  })();

  function send(op, args) {
    return ready.then(
      () =>
        new Promise((resolve, reject) => {
          stats.calls++;
          const p = { op, args, resolve, reject };
          if (mode === 'worker' || mode === 'blob-worker') {
            const id = nextId++;
            pending.set(id, p);
            try {
              worker.postMessage({ id, op, args });
            } catch (e) {
              pending.delete(id);
              reject(e);
            }
          } else if (mode === 'falling') pending.set(nextId++, p);
          else if (mode === 'inline') runInline(p);
          else reject(new Error('engine unavailable'));
        }),
    );
  }

  function call(op, args = {}, { chan = op } = {}) {
    if (chan == null) return send(op, args);
    let ch = channels.get(chan);
    if (!ch) channels.set(chan, (ch = { busy: false, queued: null }));
    return new Promise((resolve, reject) => {
      if (!ch.busy) run(ch, { op, args, resolve, reject });
      else {
        if (ch.queued) ch.queued.resolve(null);
        ch.queued = { op, args, resolve, reject };
      }
    });
  }
  function run(ch, job) {
    ch.busy = true;
    send(job.op, job.args)
      .then(job.resolve, job.reject)
      .finally(() => {
        ch.busy = false;
        const q = ch.queued;
        ch.queued = null;
        if (q) run(ch, q);
      });
  }

  return {
    get mode() {
      return mode;
    },
    ready,
    call,
    /** Calls sent and the engine time of the last call of each op, ms. */
    stats: () => ({ calls: stats.calls, ms: { ...stats.ms }, pending: pending.size }),
    /** Stop the engine; calls after this reject. */
    close() {
      if (worker) worker.terminate();
      worker = null;
      mode = 'failed';
      for (const p of pending.values()) p.reject(new Error('engine closed'));
      pending.clear();
    },
  };
}
