/**
 * The device tier (live-ux 4.2, docs/architecture/mobile.md): a touch device with four cores or
 * fewer, or 4 GB of memory or less, draws half the tracers and starts without the glow. It is a
 * boot decision, not a setting (the Display switch still turns the glow on), and the state hook
 * reports it so visual checks can pin it.
 */

/** Tracer count factor per tier. */
export const TRACER_SCALE = Object.freeze({ full: 1, low: 0.5 });

/**
 * 'low' or 'full', from the pointer and what the browser says of the hardware. Pure.
 * @param {{ coarse: boolean, cores?: number, memoryGB?: number }} d  cores and memory as
 *   navigator.hardwareConcurrency and navigator.deviceMemory give them (absent when unknown)
 */
export function tierOf({ coarse, cores, memoryGB }) {
  const weak = (Number.isFinite(cores) && cores <= 4) || (Number.isFinite(memoryGB) && memoryGB <= 4);
  return coarse && weak ? 'low' : 'full';
}

/** This device's tier. */
export function deviceTier(win = globalThis) {
  const nav = win.navigator || {};
  return tierOf({
    coarse: !!win.matchMedia?.('(pointer: coarse)').matches,
    cores: nav.hardwareConcurrency,
    memoryGB: nav.deviceMemory,
  });
}
