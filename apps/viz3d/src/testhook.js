/**
 * A state snapshot for visual and state regression tooling, offered without a query parameter.
 *
 * A harness that wants it defines `globalThis.__RS_HOOK__` before the page's script runs (for
 * example with Playwright's addInitScript); the page then calls it once with `{ snapshot }`. On a
 * real visit the global is never defined and nothing happens, so the hook changes no behavior and
 * the live default address can be captured as visitors see it.
 */

/**
 * Hand the harness a snapshot function, if one asked for it.
 * @param {object} st  the explorer state
 * @param {() => object} [extra]  values that live outside the state (tour stop, open card, flights)
 */
export function offerHook(st, extra = () => ({})) {
  const h = globalThis.__RS_HOOK__;
  if (typeof h === 'function') h({ snapshot: () => snapshot(st, extra()) });
}

/**
 * A JSON-safe copy of the state: Sets become sorted arrays, fractional numbers are rounded to
 * twelve significant digits so float noise does not register (integers, such as the clock's
 * epoch milliseconds, stay exact; non-finite numbers become strings), and functions and DOM nodes
 * are dropped.
 * `extra` is merged under the key `extra`.
 */
export function snapshot(st, extra) {
  const out = clean(st);
  if (extra !== undefined) out.extra = clean(extra);
  return out;
}

const isNode = (v) => typeof v.nodeType === 'number' && typeof v.nodeName === 'string';

function clean(v) {
  if (v === null || v === undefined) return v ?? null;
  if (typeof v === 'number')
    return Number.isInteger(v) ? v || 0 : Number.isFinite(v) ? +v.toPrecision(12) : String(v);
  if (typeof v === 'string' || typeof v === 'boolean') return v;
  if (typeof v !== 'object') return undefined; // functions, symbols, bigints
  if (isNode(v)) return undefined;
  if (v instanceof Set) return [...v].map(clean).sort(order);
  if (v instanceof Map) return clean(Object.fromEntries(v));
  if (Array.isArray(v)) return v.map((x) => clean(x) ?? null);
  const o = {};
  for (const k of Object.keys(v).sort()) {
    const c = clean(v[k]);
    if (c !== undefined) o[k] = c;
  }
  return o;
}

function order(a, b) {
  const x = JSON.stringify(a),
    y = JSON.stringify(b);
  return x < y ? -1 : x > y ? 1 : 0;
}
