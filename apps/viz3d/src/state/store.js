/**
 * The explorer's state store: one plain object, change notification by key, batched to a
 * microtask. No framework.
 *
 * The store keeps the object it is given (store.state === state), so code that reads or writes
 * `st.x` directly keeps working while the modules move to set() and subscribe(). Hot fields that
 * change every frame (the clock's `ms` while it runs, the tracer clock `flow`) are written
 * directly and never notified; a deliberate change goes through set().
 *
 * `meta` describes a change: { source: 'user' | 'history' | 'boot' | 'tour' | 'replay', nav }.
 * When several changes in one batch carry different metas, the batch gets the first navigational
 * one (nav: true wins), else the first.
 */

/** @param {object} state  initial state; kept, not copied */
export function createStore(state) {
  const subs = new Set();
  let changed = new Set();
  let meta = null;
  let queued = false;

  function mark(key, m) {
    changed.add(key);
    if (!meta || (m.nav && !meta.nav)) meta = m;
    if (!queued) {
      queued = true;
      queueMicrotask(flush);
    }
  }

  function flush() {
    queued = false;
    if (!changed.size) return;
    const keys = changed,
      m = meta;
    changed = new Set();
    meta = null;
    for (const s of [...subs]) {
      if (!subs.has(s)) continue;
      if (s.keys === '*' || s.keys.some((k) => keys.has(k))) s.fn(state, keys, m);
    }
  }

  return {
    state,
    /** Shallow-merge `patch`; notifies the keys whose value changed (Object.is, or equal members for Sets). */
    set(patch, m = {}) {
      for (const [k, v] of Object.entries(patch)) {
        const same = Object.is(state[k], v) || (v instanceof Set && sameSet(state[k], v));
        state[k] = v;
        if (!same) mark(k, m);
      }
    },
    /** Mark `key` changed after an in-place mutation (st.on.add(...)); also for pseudo-keys such as 'timeJump'. */
    touch(key, m = {}) {
      mark(key, m);
    },
    /**
     * fn(state, changed: Set<string>, meta) once per batch in which any of `keys` changed.
     * keys: an array of top-level keys, or '*'. Returns an unsubscribe function.
     */
    subscribe(keys, fn) {
      const s = { keys: keys === '*' ? '*' : [...keys], fn };
      subs.add(s);
      return () => subs.delete(s);
    },
    /** Deliver pending notifications now (boot, tests). */
    flush,
  };
}

function sameSet(a, b) {
  if (!(a instanceof Set) || a.size !== b.size) return false;
  for (const x of a) if (!b.has(x)) return false;
  return true;
}
