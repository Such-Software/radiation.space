/**
 * The engine script, bundled once by tools/build-site.mjs as assets/engine-<hash>.js and used
 * three ways (client.js chooses):
 *
 * - as a Web Worker from that file (the hosted site, the native shell);
 * - as a Web Worker from a blob: URL of the same text, which a one-file offline copy carries in an
 *   inert <script type="text/plain" id="rs-engine">;
 * - as a plain script on the page when workers are unavailable: it then sets globalThis.RSEngine,
 *   and the client calls its handle() on the main thread.
 */
import { createHandler } from './handle.js';
import { ENGINE_PROTOCOL } from './protocol.js';

/* global __REVISION__, WorkerGlobalScope */
const revision = typeof __REVISION__ === 'string' ? __REVISION__ : 'dev';
const handle = createHandler({ revision });

if (typeof WorkerGlobalScope !== 'undefined' && self instanceof WorkerGlobalScope) {
  self.onmessage = (e) => {
    const { id, op, args } = e.data || {};
    const t0 = performance.now();
    try {
      const result = handle(op, args);
      self.postMessage({ id, ok: true, result, ms: performance.now() - t0 });
    } catch (err) {
      self.postMessage({ id, ok: false, error: String((err && err.message) || err) });
    }
  };
  self.postMessage({ op: 'ready', protocol: ENGINE_PROTOCOL, revision });
} else {
  globalThis.RSEngine = { protocol: ENGINE_PROTOCOL, revision, handle };
}
