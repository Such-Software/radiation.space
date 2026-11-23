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
  // Beats close enough for their labels to run together share one: the first one's date, the
  // strongest S and how many storms they hold.
  ctx.fillStyle = C.warn;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'bottom';
  const text = (g) => {
    const dt = new Date(g.startMs);
    return `S${g.s} ${dt.getUTCDate()} ${MON[dt.getUTCMonth()]}${g.n > 1 ? `, ${g.n} storms` : ''}`;
  };
  const at = (x, w) => Math.min(r.x + r.w - w / 2, Math.max(r.x + w / 2, x));
  const groups = [];
  const beats = (res.episodes || [])
    .map((e) => ({ e, d: (e.startMs - plan.depMs) / DAY_MS }))
    .filter((b) => b.d >= 0 && b.d <= days)
    .sort((a, b) => a.d - b.d);
  const clash = (a, b) => at(b.x, b.w) - b.w / 2 < at(a.x, a.w) + a.w / 2 + 10;
  for (const { e, d } of beats) {
    const one = { x: X(d), startMs: e.startMs, s: e.maxS, n: e.storms?.length || 1 };
    groups.push({ ...one, w: ctx.measureText(text(one)).width });
    // a merged label is longer, so it may now reach the one before it too
    while (groups.length > 1 && clash(groups[groups.length - 2], groups[groups.length - 1])) {
      const b = groups.pop();
      const a = groups[groups.length - 1];
      a.s = Math.max(a.s, b.s);
      a.n += b.n;
      a.w = ctx.measureText(text(a)).width;
    }
  }
  for (const g of groups) ctx.fillText(text(g), at(g.x, g.w), r.y + 12);
}
