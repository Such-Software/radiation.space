// Export: the chart's data as CSV (every series, the full range, units per column) and its figure
// as a PNG (title, caption, the plot by the same renderer, the legend grouped by unit, a footer,
// on the chart background). Pure except toPNG, which needs a canvas.

import { asciiUnits, ymd } from '../format.js';
import { unitGroups } from './series.js';
import { layout, drawBase, dashFor, DEFAULT_THEME } from './render.js';

/** "kinetic energy (MeV)" -> "MeV": the text in the last parentheses of a label, else null. */
export const unitInLabel = (label) => {
  const m = /\(([^()]*(?:\([^()]*\)[^()]*)*)\)\s*$/.exec(label ?? '');
  return m ? m[1] : null;
};

/** File name for an export: radiation-space-<slug>-<yyyy-mm-dd>.<ext>, the date in UTC. */
export const exportName = (slug, ext, ms = Date.now()) =>
  `radiation-space-${String(slug)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')}-${ymd(ms)}.${ext}`;

/** The CSV unit of a unit group: its csv text, else the unit in its label, in ASCII. */
function csvUnit(g) {
  if (g.csv) return g.csv;
  if (!g.label) return '';
  return asciiUnits(unitInLabel(g.label) ?? g.label);
}

/** Add "not in total" inside a trailing parenthesis, or as one. */
const notInTotal = (u) =>
  /\)$/.test(u) ? u.replace(/\)$/, ', not in total)') : `${u} (not in total)`.trim();

/**
 * The `# units:` line: the x column, then each unit group's columns and unit. A group other than
 * the Total's, when there is a Total, is marked "not in total".
 */
export function unitsLine(spec, { xName, xUnit }) {
  const groups = unitGroups(spec);
  const hasTotal = (spec.series ?? []).some((s) => s.role === 'total');
  const parts = [`${xName} ${xUnit}`.trim()];
  for (const g of groups) {
    if (!g.series.length) continue;
    let u = csvUnit(g);
    if (hasTotal && !g.primary) u = notInTotal(u);
    parts.push(`${g.series.map((s) => s.id).join(', ')} ${u}`.trim());
  }
  return `# units: ${parts.join('; ')}`;
}

const sameArray = (a, b) => {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
};

/**
 * CSV of every series (hidden ones too: hiding is a view choice) over its whole range (zoom is a
 * view, not data). Columns are the series ids, values toExponential(4), empty where missing. When
 * series have different x, rows are the union of their x. `header` lines come first, each as a
 * "# " comment. On a time axis the x column is the ISO 8601 UTC time.
 */
export function toCSV(spec, { header = [] } = {}) {
  const type = spec.x?.type ?? 'linear';
  const series = spec.series ?? [];
  const xName = spec.x?.csvName ?? (type === 'time' ? 'time' : 'x');
  const xUnit = spec.x?.unit ?? (type === 'time' ? 'UTC' : asciiUnits(unitInLabel(spec.x?.label) ?? ''));
  const lines = header.map((h) => (h.startsWith('#') ? h : `# ${h}`));
  lines.push(unitsLine(spec, { xName, xUnit }));
  lines.push([xName, ...series.map((s) => s.id)].join(','));
  const fmtX =
    type === 'time'
      ? (v) => new Date(v).toISOString().replace('.000Z', 'Z')
      : (v) => String(Number(v.toPrecision(6)));
  const fmtY = (v) => (v == null || !Number.isFinite(v) ? '' : v.toExponential(4));
  const first = series[0]?.x ?? [];
  if (series.every((s) => sameArray(s.x, first))) {
    for (let i = 0; i < first.length; i++)
      lines.push([fmtX(first[i]), ...series.map((s) => fmtY(s.y[i]))].join(','));
  } else {
    const xs = [...new Set(series.flatMap((s) => Array.from(s.x)))].sort((a, b) => a - b);
    const maps = series.map((s) => {
      const m = new Map();
      for (let i = 0; i < s.x.length; i++) m.set(s.x[i], s.y[i]);
      return m;
    });
    for (const x of xs) lines.push([fmtX(x), ...maps.map((m) => fmtY(m.get(x)))].join(','));
  }
  return lines.join('\n') + '\n';
}

// ---- the figure

const PAD = 24;
const font = (theme, px, weight = 400) => `${weight} ${px}px ${theme.font}`;

/** Words of `text` wrapped to `width` px. */
function wrap(ctx, text, width) {
  const out = [];
  let line = '';
  for (const w of String(text).split(/\s+/)) {
    const next = line ? `${line} ${w}` : w;
    if (line && ctx.measureText(next).width > width) {
      out.push(line);
      line = w;
    } else line = next;
  }
  if (line) out.push(line);
  return out;
}

/** Legend rows: per unit group (heading for all but the primary), swatches flowed into rows. */
function legendRows(ctx, spec, state, width, theme) {
  const groups = unitGroups(spec, state.hidden);
  const rows = [];
  ctx.font = font(theme, 12);
  for (const g of groups) {
    if (!g.primary && g.label)
      rows.push({ heading: g.label[0].toUpperCase() + g.label.slice(1) + ', right axis' });
    const items = [
      ...g.series.filter((s) => s.role !== 'total'),
      ...g.series.filter((s) => s.role === 'total'),
    ];
    let row = [];
    let x = 0;
    for (const s of items) {
      const w = 28 + ctx.measureText(s.label ?? s.id).width + 18;
      if (row.length && x + w > width) {
        rows.push({ items: row });
        row = [];
        x = 0;
      }
      row.push({ s, x, w });
      x += w;
    }
    if (row.length) rows.push({ items: row });
  }
  return rows;
}

/**
 * Measure the figure for a spec at `width` CSS px: { width, height, title, caption, plot, legend,
 * footer }, all positions in CSS px. Draw it with drawFigure on a context of that size.
 */
export function figureLayout(
  ctx,
  spec,
  state = {},
  { width = 960, plotHeight = 440, footer = '', theme = DEFAULT_THEME } = {},
) {
  const inner = width - 2 * PAD;
  let y = PAD;
  ctx.font = font(theme, 18, 600);
  const title = spec.title ? wrap(ctx, spec.title, inner).map((t) => ({ t, y: (y += 24) - 24 })) : [];
  if (title.length) y += 2;
  ctx.font = font(theme, 13);
  const caption = spec.caption ? wrap(ctx, spec.caption, inner).map((t) => ({ t, y: (y += 18) - 18 })) : [];
  y += 12;
  const plot = { x: PAD - 6, y, w: inner + 12, h: plotHeight };
  y += plotHeight + 14;
  const legend = legendRows(ctx, spec, state, inner, theme).map((r) => {
    const out = { ...r, y };
    y += r.heading ? 20 : 22;
    return out;
  });
  y += 10;
  const foot = footer ? { t: footer, y } : null;
  if (foot) y += 16;
  return { width, height: Math.ceil(y + PAD - 8), title, caption, plot, legend, footer: foot };
}

/** Draw a figure measured by figureLayout. The context is in CSS px (scale already applied). */
export function drawFigure(ctx, fig, spec, state = {}, theme = DEFAULT_THEME) {
  ctx.fillStyle = theme.bg;
  ctx.fillRect(0, 0, fig.width, fig.height);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'top';
  ctx.fillStyle = theme.ink;
  ctx.font = font(theme, 18, 600);
  for (const l of fig.title) ctx.fillText(l.t, PAD, l.y);
  ctx.fillStyle = theme.tick;
  ctx.font = font(theme, 13);
  for (const l of fig.caption) ctx.fillText(l.t, PAD, l.y);
  // the plot, by the same renderer as on screen, with hidden series and zoom kept
  const view = { hidden: state.hidden, view: state.view };
  ctx.save();
  ctx.translate(fig.plot.x, fig.plot.y);
  const L = layout(ctx, spec, view, { width: fig.plot.w, height: fig.plot.h, theme });
  drawBase(ctx, L, spec, view, theme, { background: theme.bg });
  ctx.restore();
  // legend
  for (const r of fig.legend) {
    if (r.heading) {
      ctx.fillStyle = theme.tick;
      ctx.font = font(theme, 12, 500);
      ctx.textBaseline = 'top';
      ctx.fillText(r.heading, PAD, r.y + 3);
      continue;
    }
    for (const it of r.items) {
      const x = PAD + it.x;
      const yMid = r.y + 9;
      const w = it.s.width ?? 2;
      ctx.strokeStyle = it.s.color ?? theme.ink;
      ctx.lineWidth = Math.max(1.5, w);
      ctx.setLineDash(dashFor(it.s.dash, Math.max(1.5, w)));
      ctx.beginPath();
      ctx.moveTo(x, yMid);
      ctx.lineTo(x + 22, yMid);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = theme.ink;
      ctx.font = font(theme, 12, it.s.role === 'total' ? 600 : 400);
      ctx.textBaseline = 'middle';
      ctx.fillText(it.s.label ?? it.s.id, x + 28, yMid);
    }
  }
  if (fig.footer) {
    ctx.fillStyle = theme.tick;
    ctx.font = font(theme, 11);
    ctx.textBaseline = 'top';
    ctx.fillText(fig.footer.t, PAD, fig.footer.y);
  }
}

/** A canvas of a pixel size: OffscreenCanvas where there is one, else a DOM canvas. */
function makeCanvas(w, h) {
  if (typeof OffscreenCanvas === 'function') return new OffscreenCanvas(w, h);
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

const toBlob = (c) =>
  typeof c.convertToBlob === 'function'
    ? c.convertToBlob({ type: 'image/png' })
    : new Promise((res, rej) => c.toBlob((b) => (b ? res(b) : rej(new Error('toBlob failed'))), 'image/png'));

/**
 * The figure as a PNG Blob at `scale` times CSS size (2 by default): composed on an offscreen
 * canvas with the chart background, never transparent.
 */
export async function toPNG(
  spec,
  state = {},
  { scale = 2, width = 960, plotHeight = 440, footer = '', theme = DEFAULT_THEME, canvas = makeCanvas } = {},
) {
  const probe = canvas(1, 1).getContext('2d');
  const fig = figureLayout(probe, spec, state, { width, plotHeight, footer, theme });
  const c = canvas(Math.round(fig.width * scale), Math.round(fig.height * scale));
  const ctx = c.getContext('2d');
  ctx.setTransform(scale, 0, 0, scale, 0, 0);
  drawFigure(ctx, fig, spec, state, theme);
  return toBlob(c);
}
