/**
 * The frame loop (architecture 3.3). Each frame builds a frame context F ({ now, dt, tick }, then
 * what each step computes: positions, the camera, magnification, picking targets) and runs the
 * modules' steps in a fixed order. The order is load-bearing: labels placed earlier win their spot,
 * Earth's screen position exists before the rings are occluded, and the pin is placed before hover.
 * test/loop.test.js holds it, so a change to it is a visible, reviewed change.
 */

/** The frame steps, in order: `<part>.<function>`, each called with F. */
export const FRAME_STEPS = Object.freeze([
  'labels.beginFrame', // 1. a new frame's label rectangles
  'time.update', // 1. the clock
  'world.rebuildOrbits', // 2. planet orbits every 30 simulated days
  'renderer.resize', // 3.
  'flight.pan', // 4. the free view's pan
  'world.positions', // 5. F.pos
  'flight.track', // 6. the focus, the follow offset, the flight (F.tgt, F.satOff)
  'flight.chase', // 7. the chase camera
  'world.place', // 8. placement and magnification (F.camDist, F.dist, F.sE, F.eP, ...)
  'world.earthStep', // 9. Earth's system
  'world.context', // 10. context visibility, fades, the Moon
  'world.probes', // 11. probe tracks and craft
  'world.sky', // 12. stars (F.holeR)
  'populations.update', // 13. idle highlight, uniforms, emphasis (F.earthFade, F.tau, F.lonSrc, F.pixK)
  'labels.update', // 14. labels and picking targets (F.pickables)
  'earthsats.update', // 15. rings, ring labels, ISS model, marker (F.earthScr, F.orbOn)
  'pointer.pin', // 16. the pin's marker
  'pointer.hover', // 17. hover picking and tips
  'scale.update', // 18. clock and scale line, event T+
  'hud.update', // 19. legend
  'loop.debugRings', // 20. ring projections for tooling, with ?debug
  'panels.update', // 21. the probe
  'renderer.render', // 22. controls and draw
]);

/** Consecutive failed frames after which the page says so (about half a second). */
export const FRAME_ERROR_LIMIT = 30;

/**
 * The loop, created where the frame clock starts and started at boot.
 *
 * A step that throws ends its frame, not the loop: the next frame is always requested, the error
 * is logged once per step, and after FRAME_ERROR_LIMIT failed frames in a row `onStuck` is called
 * once so the page can say the view is frozen instead of standing still without a word.
 * @param {object} app  the app context (link, ringProj)
 * @param {{ onStuck?: (step: string, error: unknown) => void }} [opts]
 */
export function createLoop(app, { onStuck } = {}) {
  let last = performance.now(),
    tick = 0,
    failed = 0;
  const logged = new Set();
  /** Frame step 20: ring projections in the page's dataset, for scripted checks (?debug). */
  function debugRings({ tick }) {
    if (app.link.dev.debug && tick % 30 === 0)
      document.body.dataset.rings = JSON.stringify(
        Object.fromEntries(
          Object.entries(app.ringProj).map(([k, v]) => [
            k,
            v.filter((q, i) => i % 15 === 0 && q.ok).map((q) => [Math.round(q.x), Math.round(q.y)]),
          ]),
        ),
      );
  }
  return {
    /** Start drawing: parts maps each `<part>` of FRAME_STEPS to the module that owns its functions. */
    start(parts) {
      const all = { ...parts, loop: { debugRings } };
      const steps = FRAME_STEPS.map((name) => {
        const [part, fn] = name.split('.');
        if (typeof all[part]?.[fn] !== 'function') throw new Error(`loop: no frame step ${name}`);
        return [name, all[part][fn]];
      });
      function frame(now) {
        const dt = Math.max(0, Math.min((now - last) / 1000, 0.1));
        last = now;
        tick++;
        const F = { now, dt, tick };
        let at = '';
        try {
          for (const [name, step] of steps) {
            at = name;
            step(F);
          }
          failed = 0;
        } catch (e) {
          if (!logged.has(at)) {
            logged.add(at);
            console.error(`frame step ${at} failed`, e);
          }
          if (++failed === FRAME_ERROR_LIMIT && onStuck) onStuck(at, e);
        }
        requestAnimationFrame(frame);
      }
      requestAnimationFrame(frame);
    },
  };
}
