// The interactive chart: two stacked canvases (base and overlay) drawn by render.js, and HTML for
// everything people read or press: legend, readout, zoom buttons, menu, text alternative.
//
//   const chart = createChart(container, { x: { type: 'log' }, y: { type: 'log' }, label: '...' });
//   chart.update(spec);            // coalesced to one draw per animation frame
//
// Gestures. Fine pointer: hover reads values, drag a box to zoom (a nearly flat drag zooms x and
// fits y), double-click resets. Touch: the page keeps vertical scroll and pinch zoom
// (touch-action: pan-y pinch-zoom); a tap pins the readout, a horizontal drag scrubs it, and the
// pinned readout offers Zoom in, Zoom out and Reset buttons. Keyboard on the focused plot: arrows
// move the crosshair (Shift: a decade, an hour or a tenth of the span), Home and End, + and - zoom
// around it, 0 resets, Escape clears. Legend: a click toggles a series, a second click on the same
// item within 300 ms isolates it (and shows all again when it was isolated).

import { layout, drawBase, drawOverlay, hitTest, resolveAxes, dashFor, DEFAULT_THEME } from './render.js';
import { describe, dataTable } from './describe.js';
import { unitGroups, nearestIndex, valid, floorOf } from './series.js';
import { zoomDomain, scaleDomain, toUnit } from './scale.js';
import { toPNG, toCSV, exportName, unitInLabel } from './export.js';
import { plain } from './ticks.js';
import { saveBlob, saveText } from '../save.js';
import { fmt, utc, ymd } from '../format.js';

let uid = 0;
const DOUBLE_MS = 300;
const TAP_PX = 10;
const TAP_MS = 500;
const SCRUB_PX = 8;
const ANNOUNCE_MS = 400;

const esc = (s) =>
  String(s ?? '').replace(
    /[&<>"']/g,
    (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c],
  );

/** Minimum zoom span in scale units: a fiftieth of a decade, two minutes, or 1e-6 of the span. */
const minSpan = (type, dom) =>
  type === 'log' ? 0.02 : type === 'time' ? 120e3 : Math.abs(dom[1] - dom[0]) * 1e-6 || 1e-9;

/** A swatch: a short line in the series color and dash, as SVG (identity never rests on color). */
const swatchHTML = (s) => {
  const w = Math.max(1.5, s.width ?? 2);
  const d = dashFor(s.dash, w);
  return s.mark === 'bars'
    ? `<svg class="rsc-sw" viewBox="0 0 24 10" width="24" height="10" aria-hidden="true"><rect x="6" y="1" width="12" height="8" rx="1" fill="${esc(s.color)}"/></svg>`
    : `<svg class="rsc-sw" viewBox="0 0 24 10" width="24" height="10" aria-hidden="true"><line x1="1" y1="5" x2="23" y2="5" stroke="${esc(s.color)}" stroke-width="${w}"${d.length ? ` stroke-dasharray="${d.join(' ')}"` : ' stroke-linecap="round"'}/></svg>`;
};

/** Read the chart tokens from the stylesheet, falling back to the defaults. */
function readTheme(el) {
  const cs = el.ownerDocument.defaultView?.getComputedStyle?.(el);
  const v = (name, d) => cs?.getPropertyValue(name)?.trim() || d;
  return {
    ink: v('--chart-ink', DEFAULT_THEME.ink),
    tick: v('--chart-tick', DEFAULT_THEME.tick),
    grid: v('--chart-grid', DEFAULT_THEME.grid),
    cross: v('--chart-cross', DEFAULT_THEME.cross),
    band: v('--chart-band', DEFAULT_THEME.band),
    bg: v('--chart-bg', DEFAULT_THEME.bg),
    acc: v('--acc', DEFAULT_THEME.acc),
    font: v('--chart-font', DEFAULT_THEME.font),
  };
}

const MENU_ICON =
  '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M10 3v9m0 0-3.5-3.5M10 12l3.5-3.5M4 14.5V16h12v-1.5" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * A click on a legend item: toggles the series; a second click on the same item within 300 ms
 * isolates it, judged from the state before the first click (so the first click is never
 * delayed), and shows all again when it was already isolated. Pure: returns the new hidden set
 * and the click to remember.
 */
export function legendClick({ hidden, all, id, last, now }) {
  if (last && last.id === id && now - last.t < DOUBLE_MS) {
    const before = last.before;
    const isolated = !before.has(id) && all.every((x) => x === id || before.has(x));
    return { hidden: isolated ? new Set() : new Set(all.filter((x) => x !== id)), last: null };
  }
  const next = new Set(hidden);
  if (next.has(id)) next.delete(id);
  else next.add(id);
  return { hidden: next, last: { id, t: now, before: new Set(hidden) } };
}

/**
 * Create a chart in `container`. Options:
 *   x, y        { type: 'log' | 'linear' | 'time' } (time in UTC ms)
 *   legend      'toggle' | 'passive' | 'none' | an element to render a toggle legend into
 *   readout     'auto' | 'hover' (fine pointers only) | 'none' | fn(hit) -> HTML
 *   menu        { png, csv, csvLabel, mount } or false; csv may be a function returning the CSV text
 *   zoom        true | false
 *   label       accessible name of the figure
 *   height      CSS height of the plot box (default from chart.css)
 *   footer      PNG footer before the date (default 'radiation.space')
 *   format      value formatter (default fmt)
 *   onHover(hit | null), onToggle(hidden Set), onZoom(view | null)
 */
export function createChart(container, options = {}) {
  const opts = {
    legend: 'toggle',
    readout: 'auto',
    menu: { png: true, csv: true },
    zoom: true,
    label: 'Chart',
    format: fmt,
    footer: 'radiation.space',
    ...options,
  };
  const doc = container.ownerDocument;
  const win = doc.defaultView;
  const id = `rsc${++uid}`;
  const format = opts.format;
  const fnReadout = typeof opts.readout === 'function' ? opts.readout : null;
  const touchReadout = opts.readout === 'auto';
  const interactive = opts.zoom || opts.readout !== 'none';
  const legendEl = opts.legend instanceof (win?.Element ?? Object) ? opts.legend : null;
  const legendMode = legendEl ? 'toggle' : opts.legend;

  // ---- DOM
  const fig = doc.createElement('figure');
  fig.className = 'rsc';
  fig.setAttribute('aria-label', opts.label);
  const box = doc.createElement('div');
  box.className = 'rsc-box';
  if (opts.height != null)
    box.style.height = typeof opts.height === 'number' ? `${opts.height}px` : opts.height;
  if (touchReadout) box.classList.add('rsc-touch');
  if (interactive) {
    box.tabIndex = 0;
    box.setAttribute('role', 'group');
    box.setAttribute(
      'aria-label',
      `${opts.label}: use the arrow keys to read values${opts.zoom ? ', + and - to zoom, 0 to reset' : ''}`,
    );
  }
  const base = doc.createElement('canvas');
  base.className = 'rsc-base';
  base.setAttribute('role', 'img');
  base.setAttribute('aria-label', opts.label);
  base.setAttribute('aria-describedby', `${id}-sum`);
  const over = doc.createElement('canvas');
  over.className = 'rsc-over';
  over.setAttribute('aria-hidden', 'true');
  const tip = doc.createElement('div');
  tip.className = 'rsc-tip';
  tip.hidden = true;
  tip.setAttribute('aria-hidden', 'true');
  const reset = doc.createElement('button');
  reset.type = 'button';
  reset.className = 'rsc-reset';
  reset.textContent = 'Reset zoom';
  reset.hidden = true;
  box.append(base, over, tip, reset);

  const legend = legendEl ?? doc.createElement('div');
  legend.classList.add('rsc-legend');
  if (legendMode === 'none') legend.hidden = true;
  legend.setAttribute('role', 'group');
  legend.setAttribute('aria-label', 'Series');
  const head = doc.createElement('div');
  head.className = 'rsc-lhead';
  head.hidden = true;

  const sum = doc.createElement('p');
  sum.className = 'rsc-vh';
  sum.id = `${id}-sum`;
  const live = doc.createElement('div');
  live.className = 'rsc-vh';
  live.setAttribute('aria-live', 'polite');
  const table = doc.createElement('details');
  table.className = 'rsc-table';
  table.innerHTML = '<summary>Data table</summary><div class="rsc-table-body"></div>';

  // menu
  let menuBtn = null;
  let menuEl = null;
  const menuOn = opts.menu && (opts.menu.png || opts.menu.csv);
  let bar = null;
  if (menuOn) {
    menuBtn = doc.createElement('button');
    menuBtn.type = 'button';
    menuBtn.className = 'rsc-menu-btn';
    menuBtn.setAttribute('aria-haspopup', 'menu');
    menuBtn.setAttribute('aria-expanded', 'false');
    menuBtn.setAttribute('aria-controls', `${id}-menu`);
    menuBtn.setAttribute('aria-label', 'Save the chart');
    menuBtn.title = 'Save the chart';
    menuBtn.innerHTML = MENU_ICON;
    menuEl = doc.createElement('div');
    menuEl.className = 'rsc-menu';
    menuEl.id = `${id}-menu`;
    menuEl.setAttribute('role', 'menu');
    menuEl.hidden = true;
    if (opts.menu.png)
      menuEl.insertAdjacentHTML(
        'beforeend',
        '<button type="button" role="menuitem" data-act="png">Save image (PNG)</button>',
      );
    if (opts.menu.csv)
      menuEl.insertAdjacentHTML(
        'beforeend',
        `<button type="button" role="menuitem" data-act="csv">${esc(opts.menu.csvLabel ?? 'Download data (CSV)')}</button>`,
      );
    const wrap = doc.createElement('div');
    wrap.className = 'rsc-menu-wrap';
    wrap.append(menuBtn, menuEl);
    if (opts.menu.mount) opts.menu.mount.append(wrap);
    else {
      bar = doc.createElement('div');
      bar.className = 'rsc-bar';
      bar.append(wrap);
    }
  }
  if (bar) fig.append(bar);
  fig.append(box, head);
  if (!legendEl) fig.append(legend);
  fig.append(sum, live, table);
  container.append(fig);

  // ---- state
  const state = {
    hidden: new Set(),
    view: null,
    emphasize: null,
    highlight: null,
    hover: null,
    box: null,
  };
  let spec = { series: [] };
  let L = null;
  let theme = null;
  let size = { w: 0, h: 0, dpr: 1 };
  let raf = 0;
  const need = { base: false, over: false };
  let pinned = false;
  let fontsReady = false;
  let resolveReady;
  const ready = new Promise((r) => (resolveReady = r));
  let readyDone = false;
  let legendKey = '';
  let lastClick = null;
  let pngCache = null;
  let destroyed = false;

  const raq = win?.requestAnimationFrame?.bind(win) ?? ((f) => setTimeout(f, 16));
  const caf = win?.cancelAnimationFrame?.bind(win) ?? clearTimeout;
  const schedule = (what) => {
    need[what] = true;
    if (!raf && !destroyed) raf = raq(frame);
  };

  const fonts = doc.fonts?.ready ?? Promise.resolve();
  fonts.then(
    () => {
      fontsReady = true;
      schedule('base');
    },
    () => {
      fontsReady = true;
      schedule('base');
    },
  );

  function sizeCanvas(c) {
    const W = Math.round(size.w * size.dpr);
    const H = Math.round(size.h * size.dpr);
    if (c.width !== W) c.width = W;
    if (c.height !== H) c.height = H;
  }

  function frame() {
    raf = 0;
    if (destroyed || !fontsReady || !size.w || !size.h) return;
    if (!theme) theme = readTheme(fig);
    if (need.base) {
      sizeCanvas(base);
      sizeCanvas(over);
      const ctx = base.getContext('2d');
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      L = layout(ctx, spec, state, { width: size.w, height: size.h, theme });
      drawBase(ctx, L, spec, state, theme);
      // values under a pinned or hovered x change when the data does (a slider moved)
      if (state.hover) {
        state.hover = hitAt(state.hover.x);
        if (!state.hover) pinned = false;
      }
      need.over = true;
      // the chip (shown by showReadout) sits in the plot's top-right corner, clear of the axis labels
      reset.style.top = `${L.plot.y + 6}px`;
      reset.style.right = `${size.w - (L.plot.x + L.plot.w) + 6}px`;
      updateSummary();
      if (table.open) buildTable();
    }
    if (need.over && L) {
      const ctx = over.getContext('2d');
      ctx.setTransform(size.dpr, 0, 0, size.dpr, 0, 0);
      drawOverlay(ctx, L, spec, state, theme);
      showReadout();
    }
    need.base = need.over = false;
    if (!readyDone) {
      readyDone = true;
      resolveReady();
    }
  }

  // ---- size
  const ro =
    typeof win?.ResizeObserver === 'function'
      ? new win.ResizeObserver((entries) => {
          const r = entries[entries.length - 1].contentRect;
          const w = Math.round(r.width);
          const h = Math.round(r.height);
          const dpr = Math.min(win.devicePixelRatio || 1, 2);
          if (w === size.w && h === size.h && dpr === size.dpr) return;
          size = { w, h, dpr };
          schedule('base');
        })
      : null;
  ro?.observe(box);

  // ---- readout
  const xType = () => spec.x?.type ?? 'linear';
  const xUnit = () => spec.x?.unit ?? unitInLabel(spec.x?.label) ?? '';
  const xText = (x) => (xType() === 'time' ? utc(x) : `${plain(Number(x.toPrecision(3)))} ${xUnit()}`.trim());

  /** The hit at data x, values of every visible series. */
  function hitAt(x) {
    if (!L) return null;
    return hitTest(L, spec, state, L.sx.fwd(x));
  }

  function groupsOf(hit) {
    const groups = unitGroups(spec, state.hidden);
    return groups.map((g) => {
      const vals = g.series.map((s) => hit.values.find((v) => v.id === s.id)).filter(Boolean);
      // Total first in the readout (bold), as the legend shows it last
      vals.sort((a, b) => (b.role === 'total') - (a.role === 'total'));
      return { ...g, vals };
    });
  }

  function readoutHTML(hit) {
    if (fnReadout) return fnReadout(hit);
    const groups = groupsOf(hit);
    const many = groups.length > 1;
    let h = `<div class="rsc-tx">${esc(xText(hit.x))}</div>`;
    for (const g of groups) {
      if (many && g.label) h += `<div class="rsc-tg">${esc(g.label)}</div>`;
      for (const v of g.vals)
        h += `<div class="rsc-tr${v.role === 'total' ? ' rsc-total' : ''}">${swatchHTML(v)}<span class="rsc-tl">${esc(v.label)}</span><span class="rsc-tv">${esc(format(v.y))}</span></div>`;
    }
    return h;
  }

  /** Legend-as-readout: on touch with a visible legend, the pinned values go into the legend. */
  const legendReadout = () =>
    pinned && touchReadout && legendMode !== 'none' && !fnReadout && lastPointer === 'touch';
  let lastPointer = 'mouse';
  let tipAt = null; // { x, y } px in the box for a hover tip

  function showReadout() {
    const hit = state.hover;
    // legend value cells
    const inLegend = !!hit && legendReadout();
    for (const cell of legend.querySelectorAll('.rsc-lv')) {
      const v = inLegend ? hit.values.find((x) => x.id === cell.dataset.id) : null;
      cell.textContent = inLegend ? (v ? format(v.y) : '') : '';
    }
    head.hidden = !(hit && pinned && (inLegend || lastPointer !== 'mouse'));
    // one Reset at a time: the pinned readout's header has its own
    reset.hidden = !state.view || !head.hidden;
    if (!head.hidden && hit) {
      head.querySelector('.rsc-lx').textContent = xText(hit.x);
      head.querySelector('[data-z="out"]').hidden = !state.view;
      head.querySelector('[data-z="reset"]').hidden = !state.view;
      head.querySelector('[data-z="in"]').hidden = !opts.zoom;
    }
    if (
      !hit ||
      inLegend ||
      opts.readout === 'none' ||
      (opts.readout === 'hover' && lastPointer !== 'mouse')
    ) {
      tip.hidden = true;
      return;
    }
    const html = readoutHTML(hit);
    if (!html) {
      // a readout function that shows its own tooltip returns nothing
      tip.hidden = true;
      return;
    }
    tip.innerHTML = html;
    tip.hidden = false;
    const bw = size.w;
    const tw = tip.offsetWidth;
    const th = tip.offsetHeight;
    let x;
    let y;
    if (tipAt && lastPointer === 'mouse') {
      x = tipAt.x + 16;
      if (x + tw > bw - 4) x = tipAt.x - 16 - tw;
      y = Math.min(Math.max(4, tipAt.y + 16), size.h - th - 4);
    } else {
      // keyboard or a pinned touch readout without a legend: beside the crosshair, at the top
      const cx = L.sx.fwd(hit.x);
      x = cx + 12;
      if (x + tw > bw - 4) x = cx - 12 - tw;
      y = L.plot.y + 4;
    }
    tip.style.transform = `translate(${Math.round(Math.max(4, x))}px, ${Math.round(Math.max(4, y))}px)`;
  }

  function setHover(hit, { announce = false } = {}) {
    const prev = state.hover;
    state.hover = hit;
    schedule('over');
    if (prev?.x !== hit?.x) opts.onHover?.(hit);
    if (announce && hit) say(hit);
  }

  let sayTimer = 0;
  let sayLast = 0;
  function say(hit) {
    if (doc.activeElement !== box) return;
    const text = () =>
      `${xText(hit.x)}: ` +
      hit.values
        .filter((v) => !state.hidden.has(v.id))
        .map((v) => `${v.label} ${format(v.y)}`)
        .join(', ');
    const now = Date.now();
    clearTimeout(sayTimer);
    const wait = Math.max(0, ANNOUNCE_MS - (now - sayLast));
    sayTimer = setTimeout(() => {
      sayLast = Date.now();
      live.textContent = text();
    }, wait);
  }

  // ---- zoom
  const fullX = () => resolveAxes(spec, { hidden: state.hidden, view: null }).x.domain;

  function setView(view) {
    state.view = view;
    opts.onZoom?.(view);
    schedule('base');
  }

  function zoomBy(factor, at) {
    if (!L || !opts.zoom) return;
    const cur = L.axesInfo.x.domain;
    const t = xType();
    let next = scaleDomain(t, cur, factor, at, fullX());
    if (next && factor < 1) {
      const span = toUnit(t, next[1]) - toUnit(t, next[0]);
      if (span < minSpan(t, cur)) return;
    }
    setView(next ? { x: next } : null);
  }

  // ---- pointer
  let drag = null; // mouse box zoom
  let touch = null; // touch tap or scrub
  const local = (e) => {
    const r = box.getBoundingClientRect();
    return { x: e.clientX - r.left, y: e.clientY - r.top };
  };
  const inPlot = (p) =>
    L && p.x >= L.plot.x && p.x <= L.plot.x + L.plot.w && p.y >= L.plot.y && p.y <= L.plot.y + L.plot.h;
  const clampX = (x) => Math.min(Math.max(x, L.plot.x), L.plot.x + L.plot.w);
  const clampY = (y) => Math.min(Math.max(y, L.plot.y), L.plot.y + L.plot.h);

  function onDown(e) {
    if (!L) return;
    lastPointer = e.pointerType === 'mouse' ? 'mouse' : 'touch';
    const p = local(e);
    if (e.pointerType === 'mouse') {
      if (e.button !== 0 || !opts.zoom || !inPlot(p)) return;
      drag = { x0: p.x, y0: p.y, x1: p.x, y1: p.y, id: e.pointerId, moved: false };
      box.setPointerCapture?.(e.pointerId);
      return;
    }
    if (!touchReadout) return;
    touch = { x0: p.x, y0: p.y, t0: performance.now(), scrub: false, id: e.pointerId };
  }

  function onMove(e) {
    if (!L) return;
    const p = local(e);
    if (e.pointerType === 'mouse') {
      lastPointer = 'mouse';
      if (drag && e.pointerId === drag.id) {
        drag.x1 = clampX(p.x);
        drag.y1 = clampY(p.y);
        if (Math.abs(drag.x1 - drag.x0) > 4 || Math.abs(drag.y1 - drag.y0) > 4) drag.moved = true;
        state.box = drag.moved ? { x0: drag.x0, y0: drag.y0, x1: drag.x1, y1: drag.y1 } : null;
      }
      if (opts.readout === 'none' && !opts.onHover) return schedule('over');
      if (pinned) return schedule('over');
      tipAt = p;
      setHover(inPlot(p) ? hitTest(L, spec, state, p.x) : null);
      return;
    }
    if (!touch || e.pointerId !== touch.id) return;
    if (!touch.scrub && Math.abs(p.x - touch.x0) > SCRUB_PX) touch.scrub = true;
    if (touch.scrub) {
      pinned = true;
      setHover(hitTest(L, spec, state, clampX(p.x)));
    }
  }

  function onUp(e) {
    const p = local(e);
    if (drag && e.pointerId === drag.id) {
      const d = drag;
      drag = null;
      state.box = null;
      box.releasePointerCapture?.(e.pointerId);
      if (d.moved && Math.abs(d.x1 - d.x0) >= 5) {
        const t = xType();
        const x = zoomDomain(L.sx, d.x0, d.x1, minSpan(t, L.axesInfo.x.domain));
        const flat = Math.abs(d.y1 - d.y0) < 12;
        const zy = (s) => zoomDomain(s, d.y0, d.y1, minSpan(s.type, s.domain));
        // a box over both axes zooms each by the same pixels
        setView(flat ? { x } : L.sy2 ? { x, y: zy(L.sy), y2: zy(L.sy2) } : { x, y: zy(L.sy) });
      } else schedule('over');
      return;
    }
    if (!touch || e.pointerId !== touch.id) return;
    const t = touch;
    touch = null;
    if (t.scrub) return;
    const dt = performance.now() - t.t0;
    if (Math.hypot(p.x - t.x0, p.y - t.y0) > TAP_PX || dt > TAP_MS || !L) return;
    if (pinned && state.hover && Math.abs(L.sx.fwd(state.hover.x) - p.x) < 16) unpin();
    else {
      pinned = true;
      setHover(hitTest(L, spec, state, clampX(p.x)));
    }
  }

  function onCancel(e) {
    // the browser took the gesture (a vertical scroll): stop, leave the readout where it is
    if (touch && e.pointerId === touch.id) touch = null;
    if (drag && e.pointerId === drag.id) {
      drag = null;
      state.box = null;
      schedule('over');
    }
  }

  function onLeave(e) {
    if (e.pointerType !== 'mouse' || pinned || drag) return;
    tipAt = null;
    setHover(null);
  }

  function unpin() {
    pinned = false;
    setHover(null);
  }

  if (interactive) {
    box.addEventListener('pointerdown', onDown);
    box.addEventListener('pointermove', onMove);
    box.addEventListener('pointerup', onUp);
    box.addEventListener('pointercancel', onCancel);
    box.addEventListener('pointerleave', onLeave);
    if (opts.zoom)
      box.addEventListener('dblclick', (e) => {
        if (e.target === reset) return;
        api.resetZoom();
      });
    box.addEventListener('keydown', onKey);
    box.addEventListener('blur', () => {
      if (!pinned && lastPointer === 'key') setHover(null);
    });
  }
  reset.addEventListener('click', (e) => {
    e.stopPropagation();
    api.resetZoom();
  });
  reset.addEventListener('pointerdown', (e) => e.stopPropagation());

  // pinned-readout header: x value and the touch zoom buttons
  head.innerHTML =
    '<span class="rsc-lx"></span><span class="rsc-lbtns">' +
    '<button type="button" data-z="in">Zoom in</button><button type="button" data-z="out">Zoom out</button>' +
    '<button type="button" data-z="reset">Reset</button>' +
    '<button type="button" data-z="close" aria-label="Close the readout">×</button></span>';
  head.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b) return;
    const z = b.dataset.z;
    if (z === 'close') return unpin();
    if (z === 'reset') return api.resetZoom();
    zoomBy(z === 'in' ? 0.5 : 2, state.hover?.x);
  });

  // ---- keyboard
  function refSeries() {
    const vis = (spec.series ?? []).filter((s) => !state.hidden.has(s.id) && s.x?.length);
    return vis.find((s) => s.id === state.hover?.id) ?? vis.find((s) => s.role !== 'total') ?? vis[0];
  }

  function onKey(e) {
    if (!L) return;
    const s = refSeries();
    const k = e.key;
    const t = xType();
    const o = { xType: t, yType: L.sy.type, floor: s ? floorOf(spec, s) : null };
    const dom = L.axesInfo.x.domain;
    const inView = (i) =>
      s.x[i] >= Math.min(...dom) && s.x[i] <= Math.max(...dom) && valid(s.x[i], s.y[i], o);
    const go = (i) => {
      lastPointer = 'key';
      setHover(hitAt(s.x[i]), { announce: true });
    };
    if (['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(k) && s) {
      e.preventDefault();
      const n = s.x.length;
      const cur = state.hover ? nearestIndex(s.x, state.hover.x, t) : -1;
      const dir = k === 'ArrowRight' || k === 'Home' ? 1 : -1;
      let i;
      if (k === 'Home') i = 0;
      else if (k === 'End') i = n - 1;
      else if (cur < 0) i = dir > 0 ? 0 : n - 1;
      else if (e.shiftKey) {
        const x = s.x[cur];
        const target =
          t === 'log' ? x * 10 ** dir : t === 'time' ? x + dir * 3600e3 : x + (dir * (dom[1] - dom[0])) / 10;
        i = nearestIndex(s.x, target, t);
        if (i === cur) i = cur + dir;
      } else i = cur + dir;
      while (i >= 0 && i < n && !inView(i)) i += dir;
      if (i >= 0 && i < n) go(i);
      return;
    }
    if ((k === '+' || k === '=') && opts.zoom) {
      e.preventDefault();
      zoomBy(0.5, state.hover?.x);
    } else if ((k === '-' || k === '_') && opts.zoom) {
      e.preventDefault();
      zoomBy(2, state.hover?.x);
    } else if (k === '0' && opts.zoom) {
      e.preventDefault();
      api.resetZoom();
    } else if (k === 'Escape') {
      pinned = false;
      setHover(null);
    }
  }

  // ---- legend
  function legendSignature() {
    return (
      JSON.stringify(
        (spec.series ?? []).map((s) => [s.id, s.label, s.color, s.dash, s.width, s.unit, s.role, s.mark]),
      ) + JSON.stringify(spec.units ?? {})
    );
  }

  function buildLegend() {
    legend.replaceChildren();
    const groups = unitGroups(spec);
    const many = groups.length > 1;
    for (const g of groups) {
      const wrap = doc.createElement('div');
      wrap.className = 'rsc-lgroup';
      if (!g.primary && g.label && many) {
        const h = doc.createElement('div');
        h.className = 'rsc-lgh';
        h.textContent = g.label.charAt(0).toUpperCase() + g.label.slice(1) + ', right axis';
        wrap.append(h);
      }
      const items = doc.createElement('div');
      items.className = 'rsc-litems';
      const order = [
        ...g.series.filter((s) => s.role !== 'total'),
        ...g.series.filter((s) => s.role === 'total'),
      ];
      for (const s of order) {
        const el = doc.createElement(legendMode === 'toggle' ? 'button' : 'span');
        el.className = 'rsc-li';
        el.dataset.id = s.id;
        if (legendMode === 'toggle') {
          el.type = 'button';
          el.setAttribute('aria-pressed', String(!state.hidden.has(s.id)));
          el.title = 'Show or hide; press twice quickly to show only this one';
        }
        const lab = doc.createElement('span');
        lab.className = 'rsc-ll';
        lab.textContent = s.label ?? s.id;
        const val = doc.createElement('span');
        val.className = 'rsc-lv';
        val.dataset.id = s.id;
        el.append(lab, val);
        el.insertAdjacentHTML('afterbegin', swatchHTML(s));
        if (s.role === 'total') el.classList.add('rsc-total');
        items.append(el);
      }
      wrap.append(items);
      legend.append(wrap);
    }
  }

  function syncLegend() {
    for (const el of legend.querySelectorAll('.rsc-li')) {
      const off = state.hidden.has(el.dataset.id);
      if (legendMode === 'toggle') el.setAttribute('aria-pressed', String(!off));
      el.classList.toggle('rsc-off', off);
    }
  }

  legend.addEventListener('click', (e) => {
    if (legendMode !== 'toggle') return;
    const el = e.target.closest('.rsc-li');
    if (!el) return;
    const r = legendClick({
      hidden: state.hidden,
      all: (spec.series ?? []).map((s) => s.id),
      id: el.dataset.id,
      last: lastClick,
      now: performance.now(),
    });
    state.hidden = r.hidden;
    lastClick = r.last;
    syncLegend();
    opts.onToggle?.(new Set(state.hidden));
    schedule('base');
  });
  const emph = (e) => {
    const el = e.target.closest?.('.rsc-li');
    api.emphasize(el && !state.hidden.has(el.dataset.id) ? el.dataset.id : null);
  };
  legend.addEventListener('pointerover', (e) => e.pointerType === 'mouse' && emph(e));
  legend.addEventListener('pointerout', (e) => {
    if (e.pointerType === 'mouse' && !legend.contains(e.relatedTarget)) api.emphasize(null);
  });
  legend.addEventListener('focusin', emph);
  legend.addEventListener('focusout', (e) => {
    if (!legend.contains(e.relatedTarget)) api.emphasize(null);
  });

  // ---- text alternative
  function updateSummary() {
    if (!L) return;
    sum.textContent = describe(spec, { axes: L.axesInfo, hidden: state.hidden });
  }

  function buildTable() {
    const t = dataTable(spec, { xType: xType(), yType: spec.y?.type ?? 'linear' });
    const body = table.querySelector('.rsc-table-body');
    if (!t.rows.length) {
      body.textContent = spec.empty ?? 'No data.';
      return;
    }
    const th = t.head
      .map(
        (h) =>
          `<th scope="col">${esc(h.label)}${h.unit ? `<span class="rsc-tu">${esc(h.unit)}</span>` : ''}</th>`,
      )
      .join('');
    const rows = t.rows
      .map(
        (r) =>
          `<tr><th scope="row">${esc(r[0])}</th>${r
            .slice(1)
            .map((v) => `<td>${esc(v)}</td>`)
            .join('')}</tr>`,
      )
      .join('');
    body.innerHTML = `<table><caption class="rsc-vh">${esc(spec.title ?? opts.label)}: sampled values</caption><thead><tr>${th}</tr></thead><tbody>${rows}</tbody></table>`;
  }
  table.addEventListener('toggle', () => {
    if (table.open) buildTable();
  });

  // ---- menu
  const slug = () => spec.file ?? spec.title ?? opts.label;
  const footer = () => `${opts.footer} · ${ymd(Date.now())} UTC`;
  function openMenu() {
    menuEl.hidden = false;
    menuBtn.setAttribute('aria-expanded', 'true');
    // render the PNG now, so the tap that saves can hand over a finished file (Web Share needs
    // a recent tap, and awaiting toBlob after it can lose that)
    pngCache = null;
    if (opts.menu.png)
      api.toPNG().then(
        (b) => (pngCache = b),
        () => (pngCache = null),
      );
    menuEl.querySelector('[role=menuitem]')?.focus();
    doc.addEventListener('pointerdown', outside, true);
  }
  function closeMenu(focusBtn) {
    if (!menuEl || menuEl.hidden) return;
    menuEl.hidden = true;
    menuBtn.setAttribute('aria-expanded', 'false');
    doc.removeEventListener('pointerdown', outside, true);
    if (focusBtn) menuBtn.focus();
  }
  const outside = (e) => {
    if (!menuEl.parentNode.contains(e.target)) closeMenu(false);
  };
  if (menuOn) {
    menuBtn.addEventListener('click', () => (menuEl.hidden ? openMenu() : closeMenu(true)));
    menuEl.addEventListener('keydown', (e) => {
      const items = [...menuEl.querySelectorAll('[role=menuitem]')];
      const i = items.indexOf(doc.activeElement);
      if (e.key === 'Escape') {
        e.preventDefault();
        closeMenu(true);
      } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        items[(i + (e.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length]?.focus();
      } else if (e.key === 'Tab') closeMenu(false);
    });
    menuEl.addEventListener('click', async (e) => {
      const b = e.target.closest('[role=menuitem]');
      if (!b) return;
      closeMenu(true);
      if (b.dataset.act === 'csv') {
        // an app may write the file itself (more columns than it draws, a header stamped now)
        const text =
          typeof opts.menu.csv === 'function' ? opts.menu.csv() : api.toCSV({ header: spec.csvHeader ?? [] });
        await saveText(text, exportName(slug(), 'csv'));
      } else {
        const blob = pngCache ?? (await api.toPNG());
        await saveBlob(blob, exportName(slug(), 'png'));
      }
    });
  }

  // ---- API
  const api = {
    ready,
    /** The figure element. */
    el: fig,
    update(next) {
      spec = {
        ...next,
        x: { ...opts.x, ...next.x },
        y: { ...opts.y, ...next.y },
        series: next.series ?? [],
      };
      const ids = new Set();
      for (const s of spec.series) {
        if (ids.has(s.id)) throw new Error(`chart: duplicate series id "${s.id}"`);
        ids.add(s.id);
      }
      const key = legendSignature();
      if (key !== legendKey) {
        legendKey = key;
        if (legendMode !== 'none') buildLegend();
        syncLegend();
      }
      pngCache = null;
      schedule('base');
      return api;
    },
    setHidden(set) {
      state.hidden = new Set(set);
      syncLegend();
      schedule('base');
      return api;
    },
    get hidden() {
      return new Set(state.hidden);
    },
    get view() {
      return state.view;
    },
    /** Zoom to a view { x, y? } (data units), or null for the app's view. */
    setView(view) {
      state.view = view;
      schedule('base');
      return api;
    },
    unpin,
    highlight(bandId) {
      if (state.highlight === bandId) return api;
      state.highlight = bandId ?? null;
      schedule('over');
      return api;
    },
    emphasize(sid) {
      if (state.emphasize === (sid ?? null)) return api;
      state.emphasize = sid ?? null;
      schedule('base');
      return api;
    },
    resetZoom() {
      if (state.view) setView(null);
      return api;
    },
    redraw() {
      theme = null;
      schedule('base');
      return api;
    },
    toPNG({ scale = 2, footer: f = footer(), width = 960, plotHeight = 440 } = {}) {
      return toPNG(
        spec,
        { hidden: state.hidden, view: state.view },
        { scale, footer: f, width, plotHeight, theme: theme ?? readTheme(fig) },
      );
    },
    toCSV({ header = spec.csvHeader ?? [] } = {}) {
      return toCSV(spec, { header });
    },
    destroy() {
      destroyed = true;
      if (raf) caf(raf);
      ro?.disconnect();
      clearTimeout(sayTimer);
      doc.removeEventListener('pointerdown', outside, true);
      fig.remove();
      if (legendEl) legendEl.replaceChildren();
      menuEl?.parentNode?.remove();
    },
  };
  return api;
}
