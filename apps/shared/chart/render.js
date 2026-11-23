// The renderer: layout, then the base layer (grid, axes, reference lines, series) and the overlay
// (band, crosshair, dots, zoom box) on any 2D context, a screen canvas, an offscreen canvas for an
// exported image, or a recording context in tests. No DOM, no events. Sizes are CSS pixels; the
// caller sets the device pixel ratio on the context's transform.
//
// A spec is what an app hands chart.update() (see index.js), with x.type and y.type filled in;
// `state` is the view: { hidden: Set, view: { x, y } | null, emphasize, highlight, hover, box }.

import { makeScale, padDomain, toUnit } from './scale.js';
import { ticksFor } from './ticks.js';
import { segments, decimate, nearestIndex, xExtent, yExtent, unitGroups, valid, floorOf } from './series.js';
import { valueAt } from './describe.js';

/** The chart tokens of site/styles/tokens.css, for contexts with no stylesheet (tests, workers). */
export const DEFAULT_THEME = {
  ink: '#f0efec',
  tick: '#b9b7b0',
  grid: '#2a2d34',
  cross: '#b9b7b0',
  band: 'rgba(79, 143, 224, 0.16)',
  bg: '#0e1015',
  acc: '#4f8fe0',
  font: "'IBM Plex Sans', system-ui, -apple-system, 'Segoe UI', sans-serif",
};

/** Dash patterns in multiples of the line width. */
export const DASHES = { solid: [], dash: [4, 2.5], dot: [1, 2], dashdot: [4, 2, 1, 2] };

/** setLineDash pattern for a dash name at a line width. */
export const dashFor = (name, width = 1) => (DASHES[name] ?? []).map((v) => v * Math.max(1, width));

const TICK_PX = 11;
const TITLE_PX = 12;
const NOTE_PX = 10;
const LINE_H = 14;

const visibleSeries = (spec, state) => (spec.series ?? []).filter((s) => !state?.hidden?.has(s.id));

/** Series in drawing order: as given, with the Total last (on top). */
const drawOrder = (list) => [
  ...list.filter((s) => s.role !== 'total'),
  ...list.filter((s) => s.role === 'total'),
];

function defaultDomain(type) {
  if (type === 'log') return [1, 10];
  if (type === 'time') {
    const now = Date.now();
    return [now - 86400e3, now];
  }
  return [0, 1];
}

/**
 * The axes as drawn: types, app labels and domains with zoom applied. x: the zoom, else the app's
 * domain, else the data. y: the zoom, else (zoomed in x only) the data in view, else the app's
 * domain, else the data, padded. A second unit group with a visible series gets its own scale, y2
 * (the right axis), resolved the same way from view.y2 and its group's domain; fitted on a log
 * axis, it is the left domain moved by whole decades when that holds the data, so one grid serves
 * both axes.
 */
export function resolveAxes(spec, state = {}) {
  const xType = spec.x?.type ?? 'linear';
  const yType = spec.y?.type ?? 'linear';
  const o = { xType, yType, floor: (s) => floorOf(spec, s), hidden: state.hidden };
  const vis = visibleSeries(spec, state);
  const all = spec.series ?? [];
  const g2 = unitGroups(spec).find((g) => !g.primary) ?? null;
  const in2 = (s) => !!g2 && (s.unit ?? null) === g2.key;
  const vis2 = vis.filter(in2);
  const xDom = state.view?.x ?? spec.x?.domain ?? xExtent(vis.length ? vis : all, o) ?? defaultDomain(xType);
  const pad = yType === 'log' ? 0.15 : 0.06;
  const extent = (list, range) => {
    const e = yExtent(list, { ...o, xRange: range });
    return e && yType === 'linear' && list.some((s) => s.mark === 'bars') ? [Math.min(0, e[0]), e[1]] : e;
  };
  const fit = (range) => {
    const e = extent(
      vis.filter((s) => !in2(s)),
      range,
    );
    return e && padDomain(yType, e, pad);
  };
  let yDom = state.view?.y ?? null;
  if (!yDom && state.view?.x) yDom = fit(state.view.x);
  if (!yDom) yDom = spec.y?.domain ?? fit(null) ?? defaultDomain(yType);
  const out = {
    x: { type: xType, label: spec.x?.label ?? null, domain: [...xDom] },
    y: { type: yType, label: spec.y?.label ?? null, domain: [...yDom] },
  };
  if (!vis2.length) return out;
  const fit2 = (range) => {
    const e = extent(vis2, range);
    if (!e) return null;
    if (yType === 'log') {
      const k = Math.ceil(Math.log10(e[1]) + pad - Math.log10(yDom[1]));
      if (yDom[0] * 10 ** k <= e[0]) return [yDom[0] * 10 ** k, yDom[1] * 10 ** k];
    }
    return padDomain(yType, e, pad);
  };
  let y2 = state.view?.y2 ?? null;
  if (!y2 && state.view?.x) y2 = fit2(state.view.x);
  if (!y2) y2 = g2.domain ?? fit2(null) ?? yDom;
  out.y2 = { type: yType, label: g2.label, key: g2.key, domain: [...y2] };
  return out;
}

/** The y scale of a series: the right axis' for the second unit group, else the left. */
const syOf = (L, s) => (L.sy2 && (s.unit ?? null) === L.axesInfo.y2.key ? L.sy2 : L.sy);

const font = (theme, px, weight = 400) => `${weight} ${px}px ${theme.font}`;

/**
 * Layout for a chart of CSS size w x h: margins from the measured tick labels, the plot
 * rectangle, the scales and the ticks. `axes: false` gives a bare plot (a sparkline).
 */
export function layout(
  ctx,
  spec,
  state,
  { width, height, theme = DEFAULT_THEME, axes = true, pad = 2 } = {},
) {
  if (!axes) return bareLayout(spec, state, { width, height, pad });
  const ax = resolveAxes(spec, state);
  const groups = unitGroups(spec, state?.hidden);
  const second = ax.y2 ?? null;
  // the left title names the primary unit group unless the app gave one
  if (!ax.y.label) ax.y.label = unitGroups(spec)[0]?.label ?? null;
  ctx.font = font(theme, TICK_PX);
  const measure = (t) => ctx.measureText(t).width;
  const top = 10;
  const bottom = 6 + LINE_H + (ax.x.label ? 6 + TITLE_PX + 4 : 4);
  const plotH = Math.max(20, height - top - bottom);
  // y ticks first: their widest label sets the left (and right) margin
  const sy0 = makeScale(ax.y.type, ax.y.domain, [top + plotH, top]);
  const yt = ticksFor(sy0, { measure, orient: 'y', lineHeight: LINE_H });
  const yw = Math.max(0, ...yt.ticks.filter((t) => t.label).map((t) => measure(t.label)));
  const left = Math.ceil(yw + 8 + (ax.y.label ? TITLE_PX + 8 : 0) + 2);
  let right = 14;
  if (second) {
    const sy2 = makeScale(ax.y.type, second.domain, [top + plotH, top]);
    const yt2 = ticksFor(sy2, { measure, orient: 'y', lineHeight: LINE_H });
    const w2 = Math.max(0, ...yt2.ticks.filter((t) => t.label).map((t) => measure(t.label)));
    right = Math.ceil(w2 + 8 + (second.label ? TITLE_PX + 8 : 0) + 2);
  }
  const side = sideLabels(spec, state, sy0);
  if (side.length) {
    ctx.font = font(theme, NOTE_PX, 500);
    right = Math.max(right, Math.ceil(Math.max(...side.map((r) => measure(r.label))) + 12));
    ctx.font = font(theme, TICK_PX);
  }
  const plot = { x: left, y: top, w: Math.max(20, width - left - right), h: plotH };
  const sx = makeScale(ax.x.type, ax.x.domain, [plot.x, plot.x + plot.w]);
  const xt = ticksFor(sx, { measure, orient: 'x', lineHeight: LINE_H });
  // keep the last x label inside the canvas
  const last = xt.ticks.filter((t) => t.label).at(-1);
  if (!second && last) {
    const over = last.p + measure(last.label) / 2 - (width - 2);
    if (over > 0) {
      right += Math.ceil(over);
      plot.w = Math.max(20, width - left - right);
    }
  }
  return finish(ax, plot, { width, height, axes: true, groups, second, measure, side: side.length > 0 });
}

/** Layout with no axes: the plot fills the size less `pad` (a sparkline). */
export function bareLayout(spec, state, { width, height, pad = 2 }) {
  const ax = resolveAxes(spec, state);
  const plot = { x: pad, y: pad, w: Math.max(1, width - 2 * pad), h: Math.max(1, height - 2 * pad) };
  const sx = makeScale(ax.x.type, ax.x.domain, [plot.x, plot.x + plot.w]);
  const sy = makeScale(ax.y.type, ax.y.domain, [plot.y + plot.h, plot.y]);
  const sy2 = ax.y2 ? makeScale(ax.y.type, ax.y2.domain, [plot.y + plot.h, plot.y]) : null;
  return { width, height, axes: false, groups: null, second: null, axesInfo: ax, plot, sx, sy, sy2 };
}

function finish(ax, plot, extra) {
  const sx = makeScale(ax.x.type, ax.x.domain, [plot.x, plot.x + plot.w]);
  const sy = makeScale(ax.y.type, ax.y.domain, [plot.y + plot.h, plot.y]);
  const sy2 = ax.y2 ? makeScale(ax.y.type, ax.y2.domain, [plot.y + plot.h, plot.y]) : null;
  const L = { ...extra, axesInfo: ax, plot, sx, sy, sy2 };
  if (extra.axes) {
    const yTicks = (s) => ticksFor(s, { measure: extra.measure, orient: 'y', lineHeight: LINE_H });
    L.xt = ticksFor(sx, { measure: extra.measure, orient: 'x', lineHeight: LINE_H });
    L.yt = yTicks(sy);
    L.yt2 = sy2 ? yTicks(sy2) : null;
  }
  delete L.measure;
  return L;
}

/** True when any series has at least one drawable point. */
export function hasData(spec) {
  return (spec.series ?? []).some((s) => {
    const o = { xType: spec.x?.type, yType: spec.y?.type, floor: floorOf(spec, s) };
    const n = Math.min(s.x?.length ?? 0, s.y?.length ?? 0);
    for (let i = 0; i < n; i++) if (valid(s.x[i], s.y[i], o)) return true;
    return false;
  });
}

const clipPlot = (ctx, p) => {
  ctx.save();
  ctx.beginPath();
  ctx.rect(p.x, p.y, p.w, p.h);
  ctx.clip();
};

/** Pixel x of a data x. */
const px = (L, v) => L.sx.fwd(v);

function drawGrid(ctx, L, theme) {
  const { plot } = L;
  ctx.lineWidth = 1;
  ctx.setLineDash([]);
  for (const g of L.xt.grid) {
    if (g.p < plot.x - 0.5 || g.p > plot.x + plot.w + 0.5) continue;
    ctx.strokeStyle = theme.grid;
    ctx.globalAlpha = g.kind === 'major' ? 1 : 0.35;
    ctx.beginPath();
    ctx.moveTo(Math.round(g.p) + 0.5, plot.y);
    ctx.lineTo(Math.round(g.p) + 0.5, plot.y + plot.h);
    ctx.stroke();
  }
  for (const g of L.yt.grid) {
    if (g.p < plot.y - 0.5 || g.p > plot.y + plot.h + 0.5) continue;
    ctx.strokeStyle = theme.grid;
    ctx.globalAlpha = g.kind === 'major' ? 1 : 0.35;
    ctx.beginPath();
    ctx.moveTo(plot.x, Math.round(g.p) + 0.5);
    ctx.lineTo(plot.x + plot.w, Math.round(g.p) + 0.5);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
  // the two axes
  ctx.strokeStyle = theme.grid;
  ctx.beginPath();
  ctx.moveTo(plot.x + 0.5, plot.y);
  ctx.lineTo(plot.x + 0.5, plot.y + plot.h + 0.5);
  ctx.lineTo(plot.x + plot.w, plot.y + plot.h + 0.5);
  if (L.sy2) ctx.lineTo(plot.x + plot.w - 0.5, plot.y);
  ctx.stroke();
}

function drawAxisText(ctx, L, spec, state, theme) {
  const { plot, axesInfo: ax } = L;
  ctx.font = font(theme, TICK_PX);
  ctx.fillStyle = theme.tick;
  // x tick marks and labels
  ctx.strokeStyle = theme.grid;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  for (const t of L.xt.ticks) {
    if (t.p < plot.x - 0.5 || t.p > plot.x + plot.w + 0.5) continue;
    const len = t.kind === 'minor' ? 3 : 5;
    ctx.beginPath();
    ctx.moveTo(Math.round(t.p) + 0.5, plot.y + plot.h);
    ctx.lineTo(Math.round(t.p) + 0.5, plot.y + plot.h + len);
    ctx.stroke();
    if (t.label) ctx.fillText(t.label, t.p, plot.y + plot.h + 7);
  }
  // y labels, left and (with a second unit group) right
  ctx.textBaseline = 'middle';
  const inY = (t) => t.label && t.p >= plot.y - 0.5 && t.p <= plot.y + plot.h + 0.5;
  ctx.textAlign = 'right';
  for (const t of L.yt.ticks.filter(inY)) ctx.fillText(t.label, plot.x - 7, t.p);
  if (L.yt2) {
    // the right axis has its own scale: a short tick marks each label (off the grid when zoomed)
    ctx.textAlign = 'left';
    for (const t of L.yt2.ticks.filter(inY)) {
      const y = Math.round(t.p) + 0.5;
      ctx.beginPath();
      ctx.moveTo(plot.x + plot.w, y);
      ctx.lineTo(plot.x + plot.w + 4, y);
      ctx.stroke();
      ctx.fillText(t.label, plot.x + plot.w + 7, t.p);
    }
  } else if (L.side) {
    ctx.font = font(theme, NOTE_PX, 500);
    ctx.textAlign = 'left';
    for (const r of sideLabels(spec, state, L.sy)) {
      ctx.fillStyle = r.color ?? theme.tick;
      ctx.fillText(r.label, plot.x + plot.w + 6, L.sy.fwd(sideY(r, L.sy.type)));
    }
    ctx.font = font(theme, TICK_PX);
    ctx.fillStyle = theme.tick;
  }
  // axis titles
  ctx.font = font(theme, TITLE_PX);
  ctx.fillStyle = theme.tick;
  if (ax.x.label) {
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(ax.x.label, plot.x + plot.w / 2, L.height - 2);
  }
  ctx.textBaseline = 'top';
  ctx.textAlign = 'center';
  if (ax.y.label) {
    ctx.save();
    ctx.translate(2, plot.y + plot.h / 2);
    ctx.rotate(-Math.PI / 2);
    ctx.fillText(ax.y.label, 0, 0, plot.h);
    ctx.restore();
  }
  if (L.second?.label) {
    ctx.save();
    ctx.translate(L.width - 2, plot.y + plot.h / 2);
    ctx.rotate(Math.PI / 2);
    ctx.fillText(L.second.label, 0, 0, plot.h);
    ctx.restore();
  }
}

/** Points of one run in pixels, decimated when denser than 2 per pixel. */
function runPixels(L, s, i0, i1) {
  const n = i1 - i0 + 1;
  const xs = new Float64Array(n);
  const ys = new Float64Array(n);
  const sy = syOf(L, s);
  for (let k = 0; k < n; k++) {
    xs[k] = px(L, s.x[i0 + k]);
    ys[k] = sy.fwd(s.y[i0 + k]);
  }
  if (n > 2 * L.plot.w) {
    const d = decimate(xs, ys);
    return { xs: d.x, ys: d.y, n: d.n };
  }
  return { xs, ys, n };
}

function strokeRun(ctx, L, s, i0, i1, step) {
  const { xs, ys, n } = runPixels(L, s, i0, i1);
  ctx.beginPath();
  ctx.moveTo(xs[0], ys[0]);
  if (n === 1) ctx.lineTo(xs[0] + 0.01, ys[0]); // a lone point still shows (round cap)
  for (let k = 1; k < n; k++) {
    if (step) ctx.lineTo(xs[k], ys[k - 1]);
    ctx.lineTo(xs[k], ys[k]);
  }
  ctx.stroke();
}

/** The index range [a, b] of a series inside the x domain, one point of margin on each side. */
function visibleRange(L, s) {
  const [d0, d1] = [Math.min(...L.sx.domain), Math.max(...L.sx.domain)];
  const n = Math.min(s.x.length, s.y.length);
  let a = 0;
  let b = n - 1;
  // x is ascending: binary search the ends
  let lo = 0;
  let hi = n;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (s.x[m] < d0) lo = m + 1;
    else hi = m;
  }
  a = Math.max(0, lo - 1);
  lo = 0;
  hi = n;
  while (lo < hi) {
    const m = (lo + hi) >> 1;
    if (s.x[m] <= d1) lo = m + 1;
    else hi = m;
  }
  b = Math.min(n - 1, lo);
  return [a, b];
}

/** One series: line, step or bars; faded after `fadeAfter`. */
export function drawSeries(ctx, L, spec, s, theme, { alpha = 1 } = {}) {
  const mark = s.mark ?? 'line';
  const o = { xType: L.sx.type, yType: L.sy.type, floor: floorOf(spec, s), gapMs: spec.gapMs ?? null };
  const [a, b] = visibleRange(L, s);
  if (b < a) return;
  const width = s.width ?? 2;
  if (mark === 'bars') {
    drawBars(ctx, L, spec, s, a, b, alpha);
    return;
  }
  ctx.lineWidth = width;
  ctx.lineJoin = 'round';
  ctx.lineCap = s.dash && s.dash !== 'solid' ? 'butt' : 'round';
  ctx.strokeStyle = s.color ?? theme.ink;
  ctx.setLineDash(dashFor(s.dash, width));
  const fade = s.fadeAfter ?? null;
  const runs = segments(s.x, s.y, { ...o, from: a, to: b });
  for (const [i0, i1] of runs) {
    if (fade == null || s.x[i1] <= fade) {
      ctx.globalAlpha = alpha;
      strokeRun(ctx, L, s, i0, i1, mark === 'step');
      continue;
    }
    // the part after fadeAfter (a forecast, the future of an orbit) is drawn faint
    let k = i0;
    while (k <= i1 && s.x[k] <= fade) k++;
    // k is the first point after fadeAfter; both parts share the point before it
    if (k - 1 > i0) {
      ctx.globalAlpha = alpha;
      strokeRun(ctx, L, s, i0, k - 1, mark === 'step');
    }
    ctx.globalAlpha = alpha * 0.35;
    strokeRun(ctx, L, s, Math.max(i0, k - 1), i1, mark === 'step');
  }
  ctx.globalAlpha = 1;
  ctx.setLineDash([]);
}

function drawBars(ctx, L, spec, s, a, b, alpha) {
  const o = { xType: L.sx.type, yType: L.sy.type, floor: floorOf(spec, s) };
  const sy = syOf(L, s);
  const base = sy.type === 'log' ? L.plot.y + L.plot.h : Math.min(L.plot.y + L.plot.h, sy.fwd(0));
  // a bar covers its interval: to the next point, or s.barWidth (in x units) for the last one
  const typical = s.barWidth ?? (b > a ? (s.x[b] - s.x[a]) / (b - a) : 1);
  for (let i = a; i <= b; i++) {
    if (!valid(s.x[i], s.y[i], o)) continue;
    const x0 = px(L, s.x[i]);
    const next = i + 1 < s.x.length ? Math.min(s.x[i + 1] - s.x[i], typical * 1.5) : typical;
    const x1 = px(L, s.x[i] + (s.barWidth ?? next));
    const w = Math.max(1, x1 - x0 - 2);
    const y = sy.fwd(s.y[i]);
    ctx.globalAlpha = s.fadeAfter != null && s.x[i] > s.fadeAfter ? alpha * 0.35 : alpha;
    ctx.fillStyle = s.colorFor ? s.colorFor(s.y[i]) : (s.color ?? DEFAULT_THEME.ink);
    // a zero is a 1 px stub on the baseline, so a quiet interval reads as data, not as missing
    const h = Math.abs(base - y);
    if (h < 1) ctx.fillRect(x0 + 1, base - 1, w, 1);
    else ctx.fillRect(x0 + 1, Math.min(y, base), w, h);
  }
  ctx.globalAlpha = 1;
}

/** Horizontal reference lines (scale thresholds), each hidden with the series it belongs to. */
export function drawRefLines(ctx, L, spec, state, theme, { labels = true } = {}) {
  const { plot } = L;
  ctx.font = font(theme, NOTE_PX, 500);
  ctx.textAlign = 'right';
  const taken = [];
  for (const r of spec.refLines ?? []) {
    if (r.series && state?.hidden?.has(r.series)) continue;
    const owner = r.series ? (spec.series ?? []).find((s) => s.id === r.series) : null;
    if (r.series && !owner) continue;
    const sy = owner ? syOf(L, owner) : L.sy;
    if (!(r.y >= Math.min(...sy.domain) && r.y <= Math.max(...sy.domain))) continue;
    const y = Math.round(sy.fwd(r.y)) + 0.5;
    if (r.line !== false) {
      ctx.strokeStyle = r.color ?? theme.tick;
      ctx.globalAlpha = L.axes ? 0.55 : 0.35;
      ctx.lineWidth = 1;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      ctx.moveTo(plot.x, y);
      ctx.lineTo(plot.x + plot.w, y);
      ctx.stroke();
      ctx.setLineDash([]);
    }
    if (labels && r.label) {
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = r.color ?? theme.tick;
      if (r.line !== false) {
        // above its line, or below it when that would leave the plot; skipped when it would
        // overlap a label already drawn (close thresholds on a short chart)
        const below = y - 2 - NOTE_PX < plot.y;
        const top = below ? y + 2 : y - 2 - NOTE_PX;
        if (!taken.some(([a, b]) => top < b && top + NOTE_PX > a)) {
          taken.push([top, top + NOTE_PX]);
          ctx.textBaseline = below ? 'top' : 'bottom';
          ctx.fillText(r.label, plot.x + plot.w - 4, below ? y + 2 : y - 2);
        }
      }
    }
    ctx.globalAlpha = 1;
  }
}

/** Side labels: reference entries with line: false, shown with their series, in the domain. */
function sideLabels(spec, state, sy) {
  const [lo, hi] = [Math.min(...sy.domain), Math.max(...sy.domain)];
  return (spec.refLines ?? []).filter(
    (r) =>
      r.line === false &&
      r.label &&
      (!r.series || (!state?.hidden?.has(r.series) && (spec.series ?? []).some((s) => s.id === r.series))) &&
      sideY(r, sy.type) >= lo &&
      sideY(r, sy.type) <= hi,
  );
}

/** A side label sits in the middle of its band: half a decade up on a log axis (a flare class). */
const sideY = (r, type) => (type === 'log' ? r.y * Math.sqrt(10) : r.y);

/** Vertical markers ({ x, label }) and the "now" line. */
export function drawMarks(ctx, L, spec, theme) {
  const { plot } = L;
  const [lo, hi] = [Math.min(...L.sx.domain), Math.max(...L.sx.domain)];
  const lines = [...(spec.marks ?? [])];
  if (spec.now != null) lines.push({ x: spec.now, label: 'now', now: true });
  ctx.font = font(theme, NOTE_PX, 500);
  ctx.textBaseline = 'top';
  for (const m of lines) {
    if (!(m.x >= lo && m.x <= hi)) continue;
    const x = Math.round(px(L, m.x)) + 0.5;
    ctx.strokeStyle = m.color ?? theme.cross;
    ctx.globalAlpha = m.now ? 0.7 : 0.55;
    ctx.lineWidth = 1;
    ctx.setLineDash(m.now ? [2, 3] : [4, 4]);
    ctx.beginPath();
    ctx.moveTo(x, plot.y);
    ctx.lineTo(x, plot.y + plot.h);
    ctx.stroke();
    ctx.setLineDash([]);
    if (m.label && L.axes) {
      // marks are labeled at the top; "now" at the bottom, clear of reference line labels
      ctx.globalAlpha = 0.9;
      ctx.fillStyle = m.color ?? theme.tick;
      const right = x + 4 + ctx.measureText(m.label).width > plot.x + plot.w;
      ctx.textAlign = right ? 'right' : 'left';
      ctx.textBaseline = m.now ? 'bottom' : 'top';
      ctx.fillText(m.label, right ? x - 4 : x + 4, m.now ? plot.y + plot.h - 2 : plot.y + 2);
    }
    ctx.globalAlpha = 1;
  }
}

/** Short ticks at every band edge, on the x axis (spec.edgeTicks). */
function drawEdgeTicks(ctx, L, spec, theme) {
  const { plot } = L;
  ctx.strokeStyle = theme.tick;
  ctx.globalAlpha = 0.6;
  ctx.lineWidth = 1;
  const edges = new Set();
  for (const b of spec.bands ?? []) edges.add(b.x0).add(b.x1);
  for (const e of edges) {
    const x = Math.round(px(L, e)) + 0.5;
    if (!(x >= plot.x && x <= plot.x + plot.w)) continue;
    ctx.beginPath();
    ctx.moveTo(x, plot.y + plot.h - 6);
    ctx.lineTo(x, plot.y + plot.h);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;
}

/**
 * The base layer: grid, axes, reference lines, marks and series. Transparent background unless
 * `background` is given. The empty text is drawn when no series has data.
 */
export function drawBase(ctx, L, spec, state = {}, theme = DEFAULT_THEME, { background = null } = {}) {
  ctx.save();
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, L.width, L.height);
  } else ctx.clearRect(0, 0, L.width, L.height);
  const empty = !hasData(spec);
  // with no data, ticks only on an axis whose domain the app set (a default domain means nothing)
  const none = { ticks: [], grid: [] };
  const LA =
    empty && L.axes ? { ...L, xt: spec.x?.domain ? L.xt : none, yt: spec.y?.domain ? L.yt : none } : L;
  if (L.axes) drawGrid(ctx, LA, theme);
  if (empty) {
    if (L.axes) drawAxisText(ctx, LA, spec, state, theme);
    if (spec.empty) {
      ctx.font = font(theme, 13);
      ctx.fillStyle = theme.tick;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spec.empty, L.plot.x + L.plot.w / 2, L.plot.y + L.plot.h / 2);
    }
    ctx.restore();
    return;
  }
  drawPlot(ctx, L, spec, state, theme);
  if (L.axes) drawAxisText(ctx, L, spec, state, theme);
  ctx.restore();
}

/** Inside the plot rectangle, clipped: reference lines, marks, edge ticks and the series. */
export function drawPlot(ctx, L, spec, state = {}, theme = DEFAULT_THEME) {
  clipPlot(ctx, L.plot);
  drawRefLines(ctx, L, spec, state, theme, { labels: L.axes });
  drawMarks(ctx, L, spec, theme);
  if (spec.edgeTicks) drawEdgeTicks(ctx, L, spec, theme);
  const vis = drawOrder(visibleSeries(spec, state));
  const em = state.emphasize;
  for (const s of vis) drawSeries(ctx, L, spec, s, theme, { alpha: em && em !== s.id ? 0.22 : 1 });
  ctx.restore();
}

/**
 * The overlay: the highlighted band, the zoom box, the crosshair and one dot per series at the
 * hovered point. `state.hover` is a hit from hitTest; `state.box` is { x0, y0, x1, y1 } in px.
 */
export function drawOverlay(ctx, L, spec, state = {}, theme = DEFAULT_THEME) {
  const { plot } = L;
  ctx.save();
  ctx.clearRect(0, 0, L.width, L.height);
  clipPlot(ctx, plot);
  const band = state.highlight != null ? (spec.bands ?? []).find((b) => b.id === state.highlight) : null;
  if (band) {
    const a = px(L, band.x0);
    const b = px(L, band.x1);
    ctx.fillStyle = theme.band;
    ctx.fillRect(Math.min(a, b), plot.y, Math.abs(b - a), plot.h);
  }
  if (state.box) {
    const { x0, y0, x1, y1 } = state.box;
    const flat = Math.abs(y1 - y0) < 12;
    const r = flat
      ? { x: Math.min(x0, x1), y: plot.y, w: Math.abs(x1 - x0), h: plot.h }
      : { x: Math.min(x0, x1), y: Math.min(y0, y1), w: Math.abs(x1 - x0), h: Math.abs(y1 - y0) };
    ctx.fillStyle = theme.band;
    ctx.fillRect(r.x, r.y, r.w, r.h);
    ctx.strokeStyle = theme.acc;
    ctx.lineWidth = 1;
    ctx.strokeRect(r.x + 0.5, r.y + 0.5, Math.max(0, r.w - 1), Math.max(0, r.h - 1));
  }
  const h = state.hover;
  if (h) {
    const x = Math.round(px(L, h.x)) + 0.5;
    ctx.strokeStyle = theme.cross;
    ctx.globalAlpha = 0.8;
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.moveTo(x, plot.y);
    ctx.lineTo(x, plot.y + plot.h);
    ctx.stroke();
    ctx.globalAlpha = 1;
    for (const v of h.values) {
      if (v.y == null || !v.at) continue;
      const vx = px(L, v.at);
      const vy = syOf(L, v).fwd(v.y);
      if (!Number.isFinite(vy)) continue;
      ctx.beginPath();
      ctx.arc(vx, vy, 3.5, 0, 2 * Math.PI);
      ctx.fillStyle = v.color ?? theme.ink;
      ctx.lineWidth = 2;
      ctx.strokeStyle = theme.bg;
      ctx.stroke();
      ctx.fill();
    }
  }
  ctx.restore();
  ctx.restore();
}

/**
 * What is under pixel x (`px` in CSS px): the nearest data point of any visible series (in pixels,
 * so the crosshair snaps to a real point), and every visible series' value there. Null outside the
 * plot or with no data. { x, i, id, values: [{ id, label, y, at, unit, color, dash, role }] }.
 */
export function hitTest(L, spec, state, pxX) {
  const { plot } = L;
  if (pxX < plot.x - 1 || pxX > plot.x + plot.w + 1) return null;
  const vis = visibleSeries(spec, state);
  const o = (s) => ({
    xType: L.sx.type,
    yType: L.sy.type,
    floor: floorOf(spec, s),
    gapMs: spec.gapMs ?? null,
  });
  const xv = L.sx.inv(pxX);
  let best = null;
  for (const s of vis) {
    if (!s.x?.length) continue;
    const i = nearestIndex(s.x, xv, L.sx.type);
    if (!valid(s.x[i], s.y[i], o(s))) continue;
    const d = Math.abs(px(L, s.x[i]) - pxX);
    if (!best || d < best.d) best = { d, s, i };
  }
  if (!best) return snapAny(L, spec, vis, xv, o);
  const X = best.s.x[best.i];
  return { x: X, i: best.i, id: best.s.id, values: valuesAt(L, spec, vis, X, o) };
}

/** No series has a drawable point at the snapped index: snap to the nearest drawable one. */
function snapAny(L, spec, vis, xv, o) {
  let best = null;
  for (const s of vis) {
    const n = Math.min(s.x?.length ?? 0, s.y?.length ?? 0);
    for (let i = 0; i < n; i++) {
      if (!valid(s.x[i], s.y[i], o(s))) continue;
      const d = Math.abs(toUnit(L.sx.type, s.x[i]) - toUnit(L.sx.type, xv));
      if (!best || d < best.d) best = { d, s, i };
    }
  }
  if (!best) return null;
  const X = best.s.x[best.i];
  return { x: X, i: best.i, id: best.s.id, values: valuesAt(L, spec, vis, X, o) };
}

/**
 * Every visible series' value at x: its own point when it has one there, else interpolated. `o(s)`
 * gives a series' validity options (its floor).
 */
export function valuesAt(L, spec, vis, X, o) {
  return vis.map((s) => {
    let y = null;
    let at = null;
    if (s.x?.length) {
      const j = nearestIndex(s.x, X, L.sx.type);
      if (Math.abs(px(L, s.x[j]) - px(L, X)) < 0.5) {
        if (valid(s.x[j], s.y[j], o(s))) [y, at] = [s.y[j], s.x[j]];
      } else {
        y = valueAt(s, X, o(s));
        at = y == null ? null : X;
      }
    }
    return {
      id: s.id,
      label: s.label ?? s.id,
      y,
      at,
      unit: s.unit ?? null,
      color: s.color,
      dash: s.dash ?? 'solid',
      role: s.role ?? null,
      width: s.width ?? 2,
    };
  });
}
