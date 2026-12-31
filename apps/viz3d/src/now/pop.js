/**
 * Popovers: one small panel at a time, anchored to the control that opened it (the speed menu,
 * the simulated event's chip, the time panel, More, the legend). A click outside, Escape or
 * opening another closes it. Both of the page's scripts open popovers, so which one is open is
 * kept on RS_APP, not in this module: each script has its own copy of this file.
 *
 * openPop(el, anchor, { side, align, sheet, near, onClose }) shows `el` (position: fixed) above or
 * below `anchor` (or the element `near` names), aligned to its start, center or end and kept
 * inside the window (and left of the open drawer `beside` names), or, with `sheet`, where its styles put it (a phone's sheet); the anchor gets
 * aria-expanded. The panels in `yield` step out of sight until it closes. closePop() closes the open one and says whether there was one. The body's
 * data-pop names the open one, which the history (state/history.js) observes: on a touch screen
 * a popover is a Back step.
 */
import { rsApp } from './rsapp.js';

const MARGIN = 8;
const GAP = 8;

/** Where a popover of size w x h goes beside rect r in a W x H window. Pure. */
export function placePop(r, { w, h }, { W, H }, { side = 'top', align = 'center', beside = null } = {}) {
  let x = align === 'start' ? r.left : align === 'end' ? r.right - w : r.left + r.width / 2 - w / 2;
  // clear of an open drawer on the right, when the window has room to its left
  if (beside && beside.left - GAP - w >= MARGIN) x = Math.min(x, beside.left - GAP - w);
  x = Math.max(MARGIN, Math.min(x, W - w - MARGIN));
  const above = r.top - GAP - h;
  const below = r.bottom + GAP;
  let y = side === 'top' ? above : below;
  if (side === 'top' && y < MARGIN && below + h <= H - MARGIN) y = below;
  if (side === 'bottom' && y + h > H - MARGIN && above >= MARGIN) y = above;
  y = Math.max(MARGIN, Math.min(y, H - h - MARGIN));
  return { x: Math.round(x), y: Math.round(y) };
}

function place(el, anchor, opts) {
  el.style.left = '0px';
  el.style.top = '0px';
  const r = (opts.near || anchor).getBoundingClientRect();
  // A zoomed popover (css/zoom.css, large screens): its left and top are in its own zoomed pixels.
  const b = el.getBoundingClientRect();
  const z = el.offsetWidth ? b.width / el.offsetWidth : 1;
  const beside = opts.beside?.offsetWidth ? opts.beside.getBoundingClientRect() : null;
  const { x, y } = placePop(
    r,
    { w: b.width, h: b.height },
    { W: innerWidth, H: innerHeight },
    { ...opts, beside },
  );
  el.style.left = x / z + 'px';
  el.style.top = y / z + 'px';
}

/** Open `el` beside `anchor`; a popover that is already open there closes instead (a toggle). */
export function openPop(el, anchor, opts = {}) {
  const rs = rsApp();
  const cur = rs.pop;
  if (cur && cur.el === el) {
    closePop();
    return false;
  }
  closePop();
  el.hidden = false;
  el.classList.add('open');
  // the body names the open popover, so the history can give it a Back step on a touch screen
  document.body.dataset.pop = el.id || 'pop';
  anchor?.setAttribute('aria-expanded', 'true');
  if (anchor && !opts.sheet) place(el, anchor, opts);
  else {
    el.style.left = '';
    el.style.top = '';
  }
  const yielded = (opts.yield || []).filter((s) => s?.offsetWidth);
  for (const s of yielded) s.classList.add('yielded');
  const outside = (e) => {
    if (el.contains(e.target) || anchor?.contains(e.target)) return;
    closePop();
  };
  const reflow = () => anchor && !opts.sheet && place(el, anchor, opts);
  document.addEventListener('pointerdown', outside, true);
  addEventListener('resize', reflow);
  rs.pop = {
    el,
    reflow,
    close() {
      document.removeEventListener('pointerdown', outside, true);
      removeEventListener('resize', reflow);
      el.classList.remove('open');
      el.hidden = true;
      for (const s of yielded) s.classList.remove('yielded');
      delete document.body.dataset.pop;
      anchor?.setAttribute('aria-expanded', 'false');
      opts.onClose?.();
    },
  };
  return true;
}

/** Close the open popover; true when one was open. */
export function closePop() {
  const rs = rsApp();
  const cur = rs.pop;
  if (!cur) return false;
  rs.pop = null;
  cur.close();
  return true;
}

/** Place the open popover again (its content changed size). */
export const reflowPop = () => rsApp().pop?.reflow();

/** Whether `el` is the open popover. */
export const isPopOpen = (el) => rsApp().pop?.el === el;
