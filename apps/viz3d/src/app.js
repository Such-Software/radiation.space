/**
 * The app context, transitional (architecture task T19 replaces it with ESM imports between the
 * modules).
 *
 * main.js is being split into modules a block at a time, and each move must be a move, not a
 * rewrite. A moved block calls functions that still live in main.js or in another module (flyTo,
 * syncUI, setRate, ...), so each module is a factory, `installX(app)`, that reads what it needs
 * from this context at call time and publishes its own entry points on it. A call resolves when
 * it is made, whatever the order the modules were installed in.
 *
 * Values that another module owns and may reassign (a `let` such as the running camera flight)
 * are published as getters with expose(), so there is one owner and every reader sees its current
 * value.
 */

/** @param {{ store: ReturnType<import('./state/store.js').createStore> }} deps */
export function createApp({ store }) {
  return {
    store,
    /** The state object itself (store.state), as the moved code reads and writes it. */
    st: store.state,
    $: (id) => document.getElementById(id),
  };
}

/**
 * Publish live views on the app: `{ name: () => value }` for read-only views, or
 * `{ name: { get, set } }` where another module may assign the value.
 */
export function expose(app, views) {
  for (const [name, v] of Object.entries(views))
    Object.defineProperty(app, name, {
      ...(typeof v === 'function' ? { get: v } : v),
      enumerable: true,
      configurable: true,
    });
  return app;
}
