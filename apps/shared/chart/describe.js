// The chart's text alternative: a structural sentence written from the spec (what is plotted, on
// which axes, in which units, what is hidden) and a sampled data table. The app adds the content
// sentence (spec.summary) from numbers it already computes; nothing here reads the picture. Pure.

import { fmt, utc } from '../format.js';
import { unitGroups, lowerBound, valid, xExtent, floorOf } from './series.js';
import { plain } from './ticks.js';

const SCALE_WORD = { log: 'log scale', linear: 'linear scale', time: 'UTC' };

/** An axis end as text. */
function at(type, v) {
  if (type === 'time') return utc(v);
  return type === 'log' ? plain(Number(v.toPrecision(2))) : fmt(v);
}

const list = (items) =>
  items.length <= 2 ? items.join(' and ') : items.slice(0, -1).join(', ') + ' and ' + items.at(-1);

/**
 * The structural sentence. `axes` is { x: { type, label, domain }, y: { type, label, domain },
 * y2? } as drawn (zoom applied; y2 the right axis of a second unit group), `hidden` a Set of
 * hidden series ids.
 */
export function describe(spec, { axes, hidden = new Set() } = {}) {
  const parts = [];
  if (spec.title) parts.push(spec.title.replace(/\.$/, '') + '.');
  const groups = unitGroups(spec);
  const ax = (a, fallback) => {
    if (!a?.domain) return null;
    const name = a.label || fallback;
    return `${name} from ${at(a.type, a.domain[0])} to ${at(a.type, a.domain[1])}${a.type === 'time' ? '' : ', ' + SCALE_WORD[a.type]}`;
  };
  const yName = spec.y?.label || groups[0]?.label || 'value';
  const right = axes?.y2 ? ax(axes.y2, 'value') : null;
  const axesText = [
    ax(axes?.x, axes?.x?.type === 'time' ? 'Time' : 'x'),
    ax(axes?.y, yName),
    right && `on the right axis, ${right}`,
  ].filter(Boolean);
  if (axesText.length) parts.push(capital(axesText.join('; ')) + '.');
  const shown = (s) => !hidden.has(s.id);
  const anyData = (spec.series ?? []).some((s) => s.x?.length);
  if (!anyData) {
    if (spec.empty) parts.push(spec.empty.replace(/\.$/, '') + '.');
  } else {
    for (const g of groups) {
      const names = g.series.filter(shown).map((s) => s.label ?? s.id);
      if (!names.length) continue;
      const unit = g.label && (groups.length > 1 || !spec.y?.label) ? ` in ${g.label}` : '';
      parts.push(`${names.length === 1 ? 'Line' : 'Lines'}${unit}: ${list(names)}.`);
    }
    const off = (spec.series ?? []).filter((s) => hidden.has(s.id)).map((s) => s.label ?? s.id);
    if (off.length) parts.push(`Hidden: ${list(off)}.`);
    const refs = (spec.refLines ?? []).filter(
      (r) => r.line !== false && (!r.series || !hidden.has(r.series)) && r.label,
    );
    if (refs.length) parts.push(`Reference lines: ${list(refs.map((r) => `${r.label} at ${fmt(r.y)}`))}.`);
  }
  if (spec.summary) parts.push(spec.summary);
  return parts.join(' ');
}

const capital = (s) => s.charAt(0).toUpperCase() + s.slice(1);

/**
 * Value of series s at x: interpolated between its neighbors (log-log on log axes), or held from
 * the previous point for 'step' and 'bars' marks; null where the series has no value there.
 */
export function valueAt(s, xv, { xType = 'linear', yType = 'linear', floor = null, gapMs = null } = {}) {
  const { x, y } = s;
  const n = Math.min(x.length, y.length);
  const o = { xType, yType, floor };
  const i = lowerBound(x, xv);
  if (i < n && x[i] === xv) return valid(x[i], y[i], o) ? y[i] : null;
  if (i <= 0) return null;
  const a = i - 1;
  if (s.mark === 'step' || s.mark === 'bars') {
    // held until the next point (a Kp bar covers its interval), and to gapMs past the last one
    const reach = i < n ? x[i] : x[a] + (gapMs ?? 0);
    return xv < reach && valid(x[a], y[a], o) ? y[a] : null;
  }
  if (i >= n) return null;
  if (!valid(x[a], y[a], o) || !valid(x[i], y[i], o)) return null;
  if (gapMs != null && x[i] - x[a] > gapMs) return null;
  const tx = xType === 'log' ? Math.log10 : (q) => q;
  const f = (tx(xv) - tx(x[a])) / (tx(x[i]) - tx(x[a]));
  if (yType === 'log') return 10 ** (Math.log10(y[a]) + f * (Math.log10(y[i]) - Math.log10(y[a])));
  return y[a] + f * (y[i] - y[a]);
}

/** Sample positions for the data table: 1, 2 and 5 per decade, hourly on a time axis. */
export function samplePoints(type, [lo, hi]) {
  const out = [];
  if (type === 'log') {
    for (let k = Math.floor(Math.log10(lo)); k <= Math.ceil(Math.log10(hi)); k++)
      for (const m of [1, 2, 5]) {
        const v = Number((m * 10 ** k).toPrecision(6));
        if (v >= lo * (1 - 1e-9) && v <= hi * (1 + 1e-9)) out.push(v);
      }
  } else if (type === 'time') {
    const H = 3600e3;
    for (let t = Math.ceil(lo / H) * H; t <= hi; t += H) out.push(t);
  } else {
    const step = (hi - lo) / 20;
    for (let i = 0; i <= 20; i++) out.push(lo + i * step);
  }
  return out;
}

/**
 * The sampled data table: { head: [{ id, label, unit }], rows: [[xText, ...valueTexts]] }. Every
 * series is included (hidden ones too, the table is data, not the view), each with its unit.
 */
export function dataTable(spec, { xType = 'linear', yType = 'linear' } = {}) {
  const series = spec.series ?? [];
  const groups = unitGroups(spec);
  const unitOf = (s) => groups.find((g) => g.key === (s.unit ?? null))?.label ?? '';
  const head = [
    { id: 'x', label: spec.x?.label ?? (xType === 'time' ? 'Time (UTC)' : 'x'), unit: '' },
    ...series.map((s) => ({ id: s.id, label: s.label ?? s.id, unit: unitOf(s) })),
  ];
  const ext = xExtent(series, { xType, yType, floor: (s) => floorOf(spec, s) });
  if (!ext) return { head, rows: [] };
  const tol = xType === 'time' ? (spec.gapMs ?? 30 * 60e3) : null;
  const rows = samplePoints(xType, ext).map((xv) => [
    xType === 'time' ? utc(xv) : plain(xv),
    ...series.map((s) => fmt(valueAt(s, xv, { xType, yType, floor: floorOf(spec, s), gapMs: tol }) ?? NaN)),
  ]);
  return { head, rows };
}
