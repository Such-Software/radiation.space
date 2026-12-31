/**
 * Terms: every unit, symbol and abbreviation on screen can say what it means, where it stands.
 * Markup is `<span class="rs-term" data-term="pfu">pfu</span>` (term.js writes it); the sentences
 * are in glossary.json, which also makes the wiki's glossary page.
 *
 * One tip serves the page. It opens on hover, on keyboard focus and on tap or click; the last pins
 * it until a tap elsewhere, a scroll or Escape. A term inside a button, link, label or menu row is
 * not a control of its own: the control carries the sentence for screen readers and opens the tip
 * when focused, and a tap on the word itself opens the tip without pressing the control,
 * except in a strip of choices (.rs-seg), where it does both.
 */
import glossary from './glossary.json' with { type: 'json' };

export { term, termNode, mark } from './term.js';
export { glossary };

const CONTROL =
  'button, a[href], label, summary, [role="button"], [role="tab"], [role="menuitem"], [role="option"]';
const OPEN_MS = 150;
const CLOSE_MS = 100;
const SCROLL_PX = 24;

/** Where the tip goes: above the term, below when there is no room, inside the window. Pure. */
export function placeTip(term, tip, win, gap = 8) {
  const left = Math.max(
    gap,
    Math.min(term.left + term.width / 2 - tip.width / 2, win.width - tip.width - gap),
  );
  const above = term.top - tip.height - gap;
  const top = above >= gap ? above : Math.min(term.bottom + gap, win.height - tip.height - gap);
  return { left, top: Math.max(gap, top) };
}

/** Turn the terms under `root` into controls or, inside a control, describe that control. */
export function termsIn(root) {
  const nodes = root.matches?.('.rs-term') ? [root] : root.querySelectorAll?.('.rs-term') || [];
  for (const el of nodes) {
    const entry = glossary[el.dataset.term];
    if (!entry) continue;
    const host = el.parentElement?.closest(CONTROL);
    if (host) {
      el.removeAttribute('role');
      el.removeAttribute('tabindex');
      const say = [...host.querySelectorAll('.rs-term')]
        .map((t) => glossary[t.dataset.term])
        .filter((g, i, all) => g && all.indexOf(g) === i)
        .map((g) => `${g.name}: ${g.say}`)
        .join(' ');
      host.setAttribute('aria-description', say);
    } else if (!el.hasAttribute('tabindex')) {
      el.tabIndex = 0;
      el.setAttribute('role', 'button');
      el.setAttribute('aria-expanded', 'false');
    }
  }
}

/** Start the page's terms. Safe to call more than once; only the first call does anything. */
export function initTerms(doc = document) {
  const html = doc.documentElement;
  if (html.dataset.rsTerms) return;
  html.dataset.rsTerms = 'on';
  const win = doc.defaultView;
  const script = doc.querySelector('script[data-site-root]');
  const root = script && new URL(script.dataset.siteRoot, win.location.href);

  const tip = doc.createElement('div');
  tip.id = 'rs-tip';
  tip.setAttribute('role', 'tooltip');
  tip.hidden = true;
  // The top layer keeps the tip above panels and out of their clipping, where it is supported.
  const layered = typeof tip.showPopover === 'function';
  if (layered) tip.setAttribute('popover', 'manual');

  let shown = null, // the term the tip is about
    pinned = false,
    timer = 0,
    scrolled = 0;

  function fill(entry, id) {
    const name = doc.createElement('b');
    name.textContent = entry.name;
    tip.replaceChildren(name, ` ${entry.say} `);
    if (!root) return;
    const more = doc.createElement('a');
    more.href = new URL(`wiki/glossary.html#${id}`, root).href;
    more.textContent = 'More';
    more.setAttribute('aria-label', `More about ${entry.name}`);
    tip.append(more);
  }
  function show(el, pin = false) {
    clearTimeout(timer);
    const entry = glossary[el.dataset.term];
    if (!entry) return;
    if (shown && shown !== el) hide();
    // An open modal dialog makes everything outside it inert, so the tip lives inside it. Pinned,
    // it follows the term in the document, so Tab goes from the term to the link.
    const host = el.parentElement.closest(CONTROL);
    const place = (host || el).closest('dialog[open]') || doc.body;
    if (pin && !host) el.after(tip);
    else if (tip.parentNode !== place) place.append(tip);
    fill(entry, el.dataset.term);
    shown = el;
    pinned = pin;
    scrolled = 0;
    tip.hidden = false;
    if (layered && !tip.matches(':popover-open')) tip.showPopover();
    if (el.getAttribute('role') === 'button') {
      el.setAttribute('aria-expanded', 'true');
      el.setAttribute('aria-describedby', 'rs-tip');
    }
    const at = placeTip(el.getBoundingClientRect(), tip.getBoundingClientRect(), {
      width: html.clientWidth,
      height: win.innerHeight,
    });
    tip.style.left = `${at.left}px`;
    tip.style.top = `${at.top}px`;
  }
  function hide() {
    clearTimeout(timer);
    if (!shown) return;
    if (shown.getAttribute('role') === 'button') shown.setAttribute('aria-expanded', 'false');
    shown.removeAttribute('aria-describedby');
    shown = null;
    pinned = false;
    if (layered && tip.isConnected && tip.matches(':popover-open')) tip.hidePopover();
    tip.hidden = true;
  }
  const later = (f, ms) => {
    clearTimeout(timer);
    timer = setTimeout(f, ms);
  };
  const termAt = (e) => e.target.closest?.('.rs-term');
  const inTip = (node) => node && tip.contains(node);

  doc.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    if (inTip(e.target)) return clearTimeout(timer);
    const el = termAt(e);
    if (el && el === shown) clearTimeout(timer);
    else if (el && !pinned) later(() => el.isConnected && show(el), OPEN_MS);
    else if (!el && !pinned) later(hide, CLOSE_MS);
  });
  // Capture, so a tap on a term inside a control explains the term and does not press the control.
  doc.addEventListener(
    'click',
    (e) => {
      if (inTip(e.target)) return;
      const el = termAt(e);
      if (!el || !glossary[el.dataset.term]) return void (shown && hide());
      // In a strip of choices the tap also makes the choice: "25 eV" is the step, not a side note.
      if (el.closest('.rs-seg > button')) return void show(el, true);
      e.preventDefault();
      e.stopPropagation();
      if (shown === el && pinned) hide();
      else show(el, true);
    },
    true,
  );
  doc.addEventListener('focusin', (e) => {
    if (inTip(e.target)) return;
    const el = e.target.matches('.rs-term') ? e.target : e.target.querySelector?.('.rs-term');
    const own = el && (el === e.target || e.target.matches(CONTROL));
    if (own && e.target.matches(':focus-visible')) show(el);
    else if (shown && shown !== el) hide();
  });
  doc.addEventListener(
    'keydown',
    (e) => {
      if (!shown) return;
      if (e.key === 'Escape') {
        const back = inTip(doc.activeElement) ? shown : null;
        hide();
        back?.focus();
        e.preventDefault();
        e.stopPropagation();
      } else if ((e.key === 'Enter' || e.key === ' ') && e.target === shown) {
        e.preventDefault();
        e.stopPropagation();
        if (pinned) hide();
        else show(shown, true);
      }
    },
    true,
  );
  doc.addEventListener(
    'wheel',
    (e) => {
      scrolled += Math.abs(e.deltaY);
      if (shown && scrolled > SCROLL_PX) hide();
    },
    { capture: true, passive: true },
  );
  let top = null;
  doc.addEventListener(
    'scroll',
    () => {
      if (!shown) return;
      const y = shown.getBoundingClientRect().top;
      if (shown !== top?.el) top = { el: shown, y };
      if (Math.abs(y - top.y) > SCROLL_PX) hide();
    },
    { capture: true, passive: true },
  );
  win.addEventListener('resize', hide);

  termsIn(doc.body);
  // Pages write their readouts as they go; new terms are taken up as they arrive.
  new win.MutationObserver((list) => {
    for (const m of list) for (const n of m.addedNodes) if (n.nodeType === 1 && n !== tip) termsIn(n);
    if (shown && !shown.isConnected) hide();
  }).observe(doc.body, { childList: true, subtree: true });
}
