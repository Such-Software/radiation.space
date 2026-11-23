// Small UI helpers: one floating tooltip for every [data-tip] element and for 3D hover readouts,
// plus a remembered-flag helper (localStorage can be unavailable; failures are ignored).
const tip = () => document.getElementById('tip');
let hoverEl = null,
  timer = null;

export function initTips() {
  // Hover tips are for pointers that can hover. On touch a tip would open on tap and stay stuck.
  if (!window.matchMedia('(hover: hover)').matches) return;
  document.addEventListener('pointerover', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el || el === hoverEl) return;
    hoverEl = el;
    clearTimeout(timer);
    timer = setTimeout(() => {
      if (hoverEl === el) placeAt(el.dataset.tip, el.getBoundingClientRect());
    }, 280);
  });
  document.addEventListener('pointerout', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (el && el === hoverEl && !el.contains(e.relatedTarget)) {
      hoverEl = null;
      clearTimeout(timer);
      hideTip();
    }
  });
  document.addEventListener(
    'pointerdown',
    () => {
      hoverEl = null;
      clearTimeout(timer);
      hideTip();
    },
    true,
  );
}

function placeAt(html, r) {
  const t = tip();
  t.innerHTML = html;
  t.style.display = 'block';
  const w = t.offsetWidth,
    h = t.offsetHeight,
    W = window.innerWidth,
    H = window.innerHeight;
  let x = r.right + 10,
    y = r.top + r.height / 2 - h / 2;
  if (x + w > W - 8) x = r.left - w - 10; // flip to the left side
  if (x < 8) {
    x = Math.min(Math.max(8, r.left + r.width / 2 - w / 2), W - w - 8);
    y = r.bottom + 8;
    if (y + h > H - 8) y = r.top - h - 8;
  }
  t.style.left = Math.round(x) + 'px';
  t.style.top = Math.round(Math.max(8, Math.min(y, H - h - 8))) + 'px';
}

export function showTipAt(html, x, y) {
  const t = tip();
  t.innerHTML = html;
  t.style.display = 'block';
  const w = t.offsetWidth,
    h = t.offsetHeight,
    W = window.innerWidth,
    H = window.innerHeight;
  // Prefer the right of the cursor; flip left if that would run off-screen or over a side panel.
  const blocked = (x0) =>
    x0 + w > W - 8 ||
    ['probe', 'left'].some((id) => {
      const el = document.getElementById(id);
      if (!el || !el.offsetWidth) return false;
      const r = el.getBoundingClientRect();
      return (
        x0 < r.right &&
        x0 + w > r.left &&
        y + 14 < r.bottom &&
        y + 14 + h > r.top &&
        !(x >= r.left && x <= r.right)
      );
    });
  let left = x + 16;
  if (blocked(left)) left = x - w - 16;
  t.style.left = Math.round(Math.max(8, Math.min(left, W - w - 8))) + 'px';
  t.style.top = Math.round(Math.min(y + 14, H - h - 8)) + 'px';
}
export function hideTip() {
  const t = tip();
  if (t) t.style.display = 'none';
}

/**
 * Tips on tap, for a screen that cannot hover (live-ux 12.8): in `container`, a tap on a part with
 * a tip that is not a control of its own (a ladder's reference, a bar segment, a marker) shows the
 * tip beside it; the next tap anywhere closes it.
 */
export function tapTips(container) {
  if (!container || window.matchMedia('(hover: hover)').matches) return;
  let open = null;
  document.addEventListener(
    'pointerdown',
    (e) => {
      if (open && !open.contains(e.target)) {
        open = null;
        hideTip();
      }
    },
    true,
  );
  container.addEventListener('click', (e) => {
    const el = e.target.closest && e.target.closest('[data-tip]');
    if (!el || !container.contains(el) || el.closest('button, a, input, select, label')) return;
    open = el;
    placeAt(el.dataset.tip, el.getBoundingClientRect());
  });
}

/**
 * A link to a wiki page, as HTML. The hosted page names the wiki's address in a meta element; the
 * one-file offline copy has no wiki beside it, so there the link is omitted.
 */
export function wikiLink(page, label) {
  const base = document.querySelector('meta[name="radiation-space-wiki"]')?.content;
  return base ? `<a class="wikilink" href="${base}${page}.html">${label}</a>` : '';
}

export const remember = {
  get(k) {
    try {
      return localStorage.getItem('spacerad3d.' + k);
    } catch (e) {
      return null;
    }
  },
  set(k, v) {
    try {
      localStorage.setItem('spacerad3d.' + k, v);
    } catch (e) {
      /* storage unavailable */
    }
  },
};

export const fmt = (v) =>
  !isFinite(v) || v === 0
    ? '0'
    : Math.abs(v) >= 1e4 || Math.abs(v) < 1e-2
      ? v.toExponential(2).replace('e+', 'e')
      : v.toPrecision(3);
export const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
