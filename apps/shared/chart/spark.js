// The sparkline entry: draw a small chart with no axes, no DOM and no events, for the live Now
// card's first script. It imports only the renderer's drawing path (no ticks, no component), so
// it stays a few kB. The caller owns the canvas and its size:
//
//   const L = drawSpark(canvas.getContext('2d'), {
//     width: 120, height: 32, dpr: 2,
//     x: { type: 'time', domain: [t0, t1] }, y: { type: 'log', domain: [0.1, 1e4] },
//     series: [{ id: 'ge10', x: t, y: flux, color, width: 1.5 }],
//     refLines: refLines(S, 'ge10'), now: Date.now(), gapMs: 15 * 60e3,
//   });
//   const hit = sparkHit(L, spec, offsetX);   // nearest point under a pointer, or null
//
// Reference lines and the now line are drawn without labels; the card names the threshold in text.

import { bareLayout, drawPlot, hitTest, DEFAULT_THEME } from './render.js';

/**
 * Draw `spec` on `ctx` at CSS size width x height and device pixel ratio dpr (capped at 2). The
 * canvas backing store should already be width*dpr x height*dpr. Returns the layout for sparkHit.
 */
export function drawSpark(ctx, spec) {
  const { width, height, pad = 2, theme = DEFAULT_THEME, hidden = null } = spec;
  const dpr = Math.min(spec.dpr ?? 1, 2);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  const state = { hidden: hidden ?? new Set() };
  const L = bareLayout(spec, state, { width, height, pad });
  ctx.clearRect(0, 0, width, height);
  drawPlot(ctx, L, spec, state, theme);
  return L;
}

/** The point under CSS pixel x on a sparkline drawn by drawSpark, or null. */
export const sparkHit = (L, spec, x) => hitTest(L, spec, { hidden: spec.hidden ?? new Set() }, x);
