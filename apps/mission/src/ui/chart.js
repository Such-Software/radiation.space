/**
 * The dose-over-time chart of the result screen and the card: cumulative crew dose, cosmic rays
 * in the secondary ink and storms in amber (not the explorer's species colors), the career limit
 * as a dashed line, storms marked and labeled.
 */
import { CAREER_MSV, DAY_MS } from '../data.js';
import { rgba } from '../game/view.js';

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

/**
 * @param {CanvasRenderingContext2D} ctx already scaled to CSS pixels
 * @param {{x: number, y: number, w: number, h: number}} r the plot box
 * @param {object} res the result: samples, who, plan, episodes
 * @param {object} C palette
 * Leaves the context's state as it found it.
 */
export function drawDoseChart(ctx, r, res, C, { font = 12 } = {}) {
  ctx.save();
  try {
    plot(ctx, r, res, C, font);
  } finally {
    // the caller's alignment, baseline, font and dash come back as they were
    ctx.restore();
  }
}

function plot(ctx, r, res, C, font) {
  const { samples, who, plan } = res;
  const days = plan.days;
  const top = Math.max(CAREER_MSV * 1.2, res.crew * 1.15);
  const X = (d) => r.x + (d / days) * r.w;
  const Y = (v) => r.y + r.h - (v / top) * r.h;
  // grid
  ctx.strokeStyle = rgba(C.ink2, 0.12);
  ctx.lineWidth = 1;
  ctx.font = `${font}px ${C.mono}`;
  ctx.fillStyle = C.muted;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  const step = top > 900 ? 300 : 200;
  for (let v = 0; v <= top; v += step) {
    ctx.beginPath();
    ctx.moveTo(r.x, Y(v));
    ctx.lineTo(r.x + r.w, Y(v));
    ctx.stroke();
    ctx.fillText(String(v), r.x - 6, Y(v));
  }
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (let m = 0; m < 14; m++) {
    const d0 = new Date(plan.depMs);
    const ms = Date.UTC(d0.getUTCFullYear(), d0.getUTCMonth() + m, 1);
    const d = (ms - plan.depMs) / DAY_MS;
    if (d < 0 || d > days) continue;
    if (m % 2) continue;
    ctx.fillText(MON[new Date(ms).getUTCMonth()], X(d), r.y + r.h + 6);
  }
  // areas: cosmic rays, then storms on top
  const pts = samples.map((s) => ({ d: s.d, g: s.p[who][0], s: s.p[who][1] }));
  ctx.fillStyle = rgba(C.ink2, 0.22);
  ctx.beginPath();
  ctx.moveTo(X(0), Y(0));
  for (const p of pts) ctx.lineTo(X(p.d), Y(p.g));
  ctx.lineTo(X(pts[pts.length - 1].d), Y(0));
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = rgba(C.warn, 0.55);
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(X(p.d), Y(p.g + p.s)) : ctx.moveTo(X(p.d), Y(p.g + p.s))));
  for (let i = pts.length - 1; i >= 0; i--) ctx.lineTo(X(pts[i].d), Y(pts[i].g));
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = C.ink;
  ctx.lineWidth = 1.6;
  ctx.beginPath();
  pts.forEach((p, i) => (i ? ctx.lineTo(X(p.d), Y(p.g + p.s)) : ctx.moveTo(X(p.d), Y(p.g + p.s))));
  ctx.stroke();
  // the limit
  ctx.strokeStyle = C.muted;
  ctx.setLineDash([6, 5]);
  ctx.beginPath();
  ctx.moveTo(r.x, Y(CAREER_MSV));
  ctx.lineTo(r.x + r.w, Y(CAREER_MSV));
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.fillStyle = C.ink2;
  ctx.textAlign = 'right';
  ctx.textBaseline = 'top';
  ctx.font = `${font}px ${C.sans}`;
  ctx.fillText('Career limit, 600 mSv', r.x + r.w - 4, Y(CAREER_MSV) + 4);
  // storms: a tick at each storm's onset, a label for each storm beat (storms that overlap in
  // time play as one beat, and the label says how many it holds)
  ctx.strokeStyle = rgba(C.warn, 0.7);
  for (const st of plan.storms || []) {
    const d = (st.onsetMs - plan.depMs) / DAY_MS;
    if (d < 0 || d > days) continue;
    const x = X(d);
    ctx.beginPath();
    ctx.moveTo(x, r.y + 14);
    ctx.lineTo(x, r.y + r.h);
    ctx.stroke();
  }
  const seen = new Set();
  for (const e of res.episodes || []) {
    const d = (e.startMs - plan.depMs) / DAY_MS;
    if (d < 0 || d > days) continue;
    const x = X(d);
    const dt = new Date(e.startMs);
    const n = e.storms?.length || 1;
    const label = `S${e.maxS} ${dt.getUTCDate()} ${MON[dt.getUTCMonth()]}${n > 1 ? `, ${n} storms` : ''}`;
    const key = Math.round(x / 40);
    if (seen.has(key)) continue;
    seen.add(key);
    ctx.fillStyle = C.warn;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, Math.min(r.x + r.w - 20, Math.max(r.x + 20, x)), r.y + 12);
  }
}
