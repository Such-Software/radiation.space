/**
 * The guided tour (layers.js TOUR): it starts with the present (the Now card, then the timeline),
 * and each later stop sets the populations, the display, the clock and the camera and features its
 * own population. The coach line (story/coach.js) offers it on a first visit; More and T start it.
 */
import { ROWS, TOUR, EVERYTHING } from '../layers.js';
import { remember, esc } from '../ui.js';
import { expose } from '../app.js';
import { PHONE } from '../now/media.js';
import { HOME_CAM } from '../state/schema.js';

/** How long after a stop opens its second highlight pulses (ms). */
const THEN_MS = 1800;

/** Install the tour on the app: publishes tourStep, endTour, and the current stop (tour). */
export function installTour(app) {
  const { st, $ } = app;
  let tour = null;
  let userCtx = null; // the visitor's display switches, kept while the tour runs
  let userShield = null; // and the wall of Dose and spectra
  let thenTimer = null;

  /** The first of a stop's highlights that is on screen (the toolbar's on a desktop, the tab bar's on a phone). */
  const shown = (ids) =>
    [ids]
      .flat()
      .map((id) => id && $(id))
      .find((el) => el && el.getClientRects().length);

  function tourStep(i) {
    if (i < 0) return;
    if (i >= TOUR.length) {
      endTour();
      return;
    }
    // A step that shows a part of the interface is skipped when that part is absent (no live data).
    const need = TOUR[i].requires && $(TOUR[i].requires);
    if (TOUR[i].requires && (!need || !need.getClientRects().length)) {
      tourStep(i + (tour && tour.i > i ? -1 : 1));
      return;
    }
    // A stop's display switches are the stop's, not the visitor's: they go back when the tour
    // ends, so they neither stay on nor reach the address bar and the links made after it.
    userCtx ??= [...st.ctx];
    userShield ??= app.probe.shield || 0;
    app.coach?.hide({ dismiss: true });
    remember.set('welcomed', '1');
    tour = { i };
    app.spotId = null;
    app.store.touch('tour');
    const s = TOUR[i];
    const phone = matchMedia(PHONE).matches;
    document.querySelectorAll('.pulse').forEach((e) => e.classList.remove('pulse'));
    clearTimeout(thenTimer);
    if (!s.keep) {
      // Every population stays as the backdrop; the step's own stand out.
      app.setLayers(app.mergeSpec(EVERYTHING, s.layers || {}));
      app.emphasize(Object.keys(s.layers || {}), { strength: 0.75 });
      if (s.ctx) app.setCtx(s.ctx);
      if (s.event) {
        // The stop's own event: chosen if another was, and started unless it is already running.
        const e = st.event;
        const same = e.key === s.event.key && e.flare === s.event.flare && e.west === s.event.west;
        if (!same) app.setEvent(s.event);
        if (!same || !e.on) app.startEvent();
      } else app.stopEvent();
      if (s.live) app.goLive();
      else if (s.rate) app.setRate(s.rate);
      app.probe.setShield(s.shield || 0);
      if (s.focus === 'earth') app.probe.setOrbit('c_400_51.6');
      app.flyTo(s.focus, { dist: s.dist, az: s.az, el: s.el });
      st.playing = true;
    }
    if (s.keep) app.emphasize(null);
    // The drawer a stop talks about opens beside the card on a desktop; a phone's card and sheets
    // take turns, so there its tab pulses instead.
    if (s.drawer && !phone) app.drawer.open(s.drawer);
    const first = shown(s.highlight);
    if (first) app.flash(first);
    if (s.then)
      thenTimer = setTimeout(() => {
        const el = tour && tour.i === i && shown(s.then);
        if (el) app.flash(el);
      }, THEN_MS);
    app.card.innerHTML = `<button class="x" aria-label="Exit tour" data-tip="Exit the tour (Esc)">×</button>
    <div class="ct">${esc(s.title)}<span class="ck">${i + 1} / ${TOUR.length}</span></div><p>${s.text}</p>
    <div class="acts"><span class="dots">${TOUR.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span>
      ${i > 0 ? '<button class="btn sm" id="c-back">Back</button>' : ''}
      <button class="btn sm acc" id="c-next">${i === TOUR.length - 1 ? 'Start exploring' : 'Next →'}</button></div>`;
    app.card.classList.add('open');
    app.card.querySelector('.x').onclick = () => endTour();
    app.card.querySelector('#c-next').onclick = () => tourStep(i + 1);
    const bk = app.card.querySelector('#c-back');
    if (bk) bk.onclick = () => tourStep(i - 1);
    app.syncUI();
  }
  /**
   * Leave the tour (Start exploring, the close button, Esc) for the present: live clock, no
   * simulated event, every population, the drawer closed, the visitor's display switches and wall
   * back, and the camera home at Earth. The stops run the clock fast and start the 2003 event, and
   * a tour must not leave the visitor in a modeled future storm. `restore` false skips all this:
   * Back or Forward to a view that names its own state (boot.js applyShare sets it).
   */
  function endTour({ restore = true } = {}) {
    if (tour && restore) {
      if (userCtx) app.setCtx(userCtx);
      app.stopEvent();
      app.setLayers(EVERYTHING);
      app.drawer.close();
      app.probe.setShield(userShield || 0);
      app.goLive();
      app.flyTo('earth', { ...HOME_CAM });
    }
    userCtx = null;
    userShield = null;
    clearTimeout(thenTimer);
    tour = null;
    app.store.touch('tour');
    app.emphasize(null);
    app.closeCard();
    remember.set('welcomed', '1');
    for (const r of ROWS) if (app.rowOn(r)) app.seen.add(r.id);
    remember.set('seen', JSON.stringify([...app.seen]));
    app.syncUI();
  }
  Object.assign(app, { tourStep, endTour });
  expose(app, { tour: () => tour, userCtx: () => userCtx });
}
