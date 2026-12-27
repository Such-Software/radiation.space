/**
 * The coach line (live-ux 12.5): one line above the timeline on a first visit, after the opening
 * flight, that says how to move around and offers the tour. It goes after 12 seconds or at the
 * first input; × or the tour dismisses it for good (the `welcomed` flag), and so does a third
 * showing. It replaces the old hint line and welcome card; `?welcome=1` (developer) shows it.
 */
import { remember } from '../ui.js';
import { PHONE } from '../now/media.js';

/** Seconds the coach line stays without input. */
export const COACH_S = 12;
/** Visits that show it before it stops coming back on its own. */
export const COACH_VISITS = 3;

/**
 * The coach line's words for a touch screen or a mouse, and its buttons'. On a phone the card
 * that says what the site is stays folded, so the first showing says it here and offers the
 * primer (`learn`); later showings give the gestures. Pure.
 */
export function coachText({ touch, phone, first = false }) {
  const intro = phone && first;
  return {
    line: intro
      ? 'The radiation around Earth, measured now.'
      : touch
        ? 'Drag to look around, pinch to zoom, tap a planet.'
        : 'Drag to look around, scroll to zoom, click a planet to fly there.',
    tour: phone ? 'Tour' : 'Take the tour',
    learn: intro ? 'Basics' : null,
  };
}

/** Install the coach line on the app: publishes coach ({ show, hide, open }). */
export function installCoach(app) {
  const { $ } = app;
  const el = $('coach');
  let timer = null;
  let open = false;

  function show() {
    if (open || !el) return;
    open = true;
    const shown = +(remember.get('coached') || 0) + 1;
    remember.set('coached', String(shown));
    if (shown >= COACH_VISITS) remember.set('welcomed', '1');
    const t = coachText({
      touch: matchMedia('(pointer: coarse)').matches,
      phone: matchMedia(PHONE).matches,
      first: shown === 1,
    });
    // the one-file copy has no primer beside it
    const learn =
      t.learn && location.protocol !== 'file:'
        ? `<a class="co-tour co-learn" id="co-learn" href="particles/">${t.learn}</a>`
        : '';
    el.innerHTML =
      `<span class="co-t">${t.line}</span>` +
      learn +
      `<button type="button" class="co-tour" id="co-tour">${t.tour}</button>` +
      `<button type="button" class="co-x" id="co-x" aria-label="Dismiss">×</button>`;
    el.hidden = false;
    el.setAttribute('role', 'note');
    requestAnimationFrame(() => el.classList.add('on'));
    timer = setTimeout(() => hide(), COACH_S * 1000);
    // the first input anywhere but the line itself sends it away (it stays for a later visit)
    addEventListener('pointerdown', input, true);
    addEventListener('keydown', input, true);
    addEventListener('wheel', input, { capture: true, passive: true });
  }
  function input(e) {
    if (e.target && el.contains(e.target)) return;
    hide();
  }
  /** Hide the line; `dismiss` keeps it from coming back. */
  function hide({ dismiss = false } = {}) {
    if (dismiss) remember.set('welcomed', '1');
    if (!open) return;
    open = false;
    clearTimeout(timer);
    removeEventListener('pointerdown', input, true);
    removeEventListener('keydown', input, true);
    removeEventListener('wheel', input, { capture: true });
    el.classList.remove('on');
    setTimeout(() => {
      if (!open) el.hidden = true;
    }, 400);
  }
  el?.addEventListener('click', (e) => {
    const b = e.target.closest('button, a');
    if (!b) return;
    hide({ dismiss: true });
    if (b.id === 'co-tour') app.tourStep(0);
  });
  app.coach = {
    show,
    hide,
    get open() {
      return open;
    },
  };
  return app.coach;
}
