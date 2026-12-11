/**
 * A request that cannot hang. A fetch has no timeout of its own: a connection that opens and then
 * goes quiet (a captive portal, a train tunnel) leaves its promise pending for good, and whatever
 * waits on it (the next poll, a queue slot, a "loading" label) waits with it.
 *
 * timed(ms, work) runs work(signal) and rejects with a TimeoutError after ms, aborting the signal
 * so the browser drops the connection. The rejection does not depend on the work honoring the
 * signal, so the caller always gets an answer.
 */

/** How long a request for a file of the live directory may take, in milliseconds. */
export const REQUEST_TIMEOUT_MS = 15e3;

/**
 * @template T
 * @param {number} ms
 * @param {(signal: AbortSignal) => Promise<T>} work
 * @returns {Promise<T>}
 */
export function timed(ms, work) {
  const ctl = new AbortController();
  let timer;
  const late = new Promise((_, reject) => {
    timer = setTimeout(() => {
      const e = new Error(`no answer in ${ms} ms`);
      e.name = 'TimeoutError';
      reject(e);
      ctl.abort(e);
    }, ms);
  });
  return Promise.race([work(ctl.signal), late]).finally(() => clearTimeout(timer));
}
