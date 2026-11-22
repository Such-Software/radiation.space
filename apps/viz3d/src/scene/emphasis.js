/**
 * Emphasis: a featured population swells and shimmers while the others dim, then everything eases
 * back. The tour, the population cards, the legend and the idle highlights use it; the easing runs
 * in the populations' frame step (scene/populations.js).
 */

/** Install emphasis on the app: publishes emphasize, reducedMotion and emph (the current emphasis). */
export function installEmphasis(app) {
  let emph = null; // { ids: Set of row ids, t0, until, dim }
  const reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;
  /** strength scales the featured glow (1 = the tour); dim is what the others keep. */
  function emphasize(ids, { ms = 0, dim = 0.14, strength = 1 } = {}) {
    const now = performance.now();
    emph =
      ids && ids.length
        ? { ids: new Set(ids), t0: now, until: ms ? now + ms : Infinity, dim, strength }
        : null;
  }
  Object.assign(app, { emphasize, reducedMotion });
  Object.defineProperty(app, 'emph', {
    get: () => emph,
    set: (v) => (emph = v),
    enumerable: true,
    configurable: true,
  });
  return { emphasize, reducedMotion };
}
