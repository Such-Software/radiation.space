/**
 * globalThis.RS_APP: the handoff between the page's two scripts. The first script (`now`, under
 * 20 kB gzip) creates it with the one live poll and the Now card; the 3D scene, loaded after it,
 * attaches to it instead of making a second poll. IIFE bundles cannot share modules, so whatever
 * both need is passed here, never imported twice.
 *
 *   live              the live poll (live.js createLive)
 *   actions           named actions the keyboard and later panels call: goLive (L), now (N),
 *                     share (S), closeNow (Esc); a missing action is a no-op
 *   on(event, fn)     listen; returns an unsubscribe. emit(event, data) tells every listener.
 *                     Events: 'sheet' (a phone sheet opened: its name, '' when none), 'inputs'
 *                     (the scene's model inputs and who set them)
 *   provide(name, v)  publish a value another script waits for (the scene provides 'createChart')
 *   when(name, fn)    fn(value) once it is provided, at once if it already is
 *   last(event)       the last data emitted for an event, or undefined
 */
export function createRsApp() {
  const listeners = new Map();
  const provided = new Map();
  const waiting = new Map();
  const lastOf = new Map();
  return {
    live: null,
    actions: {},
    on(event, fn) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event).add(fn);
      return () => listeners.get(event).delete(fn);
    },
    emit(event, data) {
      lastOf.set(event, data);
      for (const fn of [...(listeners.get(event) || [])]) fn(data);
    },
    last: (event) => lastOf.get(event),
    provide(name, value) {
      provided.set(name, value);
      for (const fn of waiting.get(name) || []) fn(value);
      waiting.delete(name);
    },
    when(name, fn) {
      if (provided.has(name)) fn(provided.get(name));
      else {
        if (!waiting.has(name)) waiting.set(name, []);
        waiting.get(name).push(fn);
      }
    },
  };
}

/** The page's RS_APP, created on first use. */
export function rsApp() {
  globalThis.RS_APP ||= createRsApp();
  return globalThis.RS_APP;
}
