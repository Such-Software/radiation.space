/** Exponential decay with the same response at every refresh rate. */
export const damping = (dt, seconds) => 1 - Math.exp(-dt / seconds);
export const ease = (t) => t * t * t * (10 + t * (6 * t - 15));
export const logMix = (a, b, t) => a * (b / a) ** t;

/** Pull clear before translating between two close-ups millions of km apart. */
export function flightFrame(t, a, b, span) {
  const apex = Math.max(a, b, 1.6 * span);
  const rise = Math.log(apex / a),
    fall = Math.log(apex / b);
  const travel = rise + fall;
  const k = ease(t);
  if (span < Math.max(a, b) * 0.01 || travel < 0.01) return { k, move: k, distance: logMix(a, b, k) };
  const pivot = rise / travel;
  const move = ease(Math.max(0, Math.min(1, (t - pivot * 0.68) / 0.32)));
  const distance =
    t < pivot
      ? logMix(a, apex, ease(t / pivot))
      : pivot === 1
        ? b
        : logMix(apex, b, ease((t - pivot) / (1 - pivot)));
  return { k, move, distance };
}
