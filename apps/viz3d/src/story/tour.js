/**
 * The guided tour (layers.js TOUR): each stop sets the populations, the display, the clock and the
 * camera and features its own population; and the welcome card that offers it.
 */
import { ROWS, TOUR, EVERYTHING } from '../layers.js';
import { remember, esc } from '../ui.js';
import { expose } from '../app.js';

/** Install the tour on the app: publishes tourStep, endTour, welcome, and the current stop (tour). */
export function installTour(app) {
  const { st, $ } = app;
  let tour = null;
  let userCtx = null; // the visitor's display switches, kept while the tour runs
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
    tour = { i };
    app.spotId = null;
    app.store.touch('tour');
    const s = TOUR[i];
    document.querySelectorAll('.pulse').forEach((e) => e.classList.remove('pulse'));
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
    if (s.highlight) {
      if (s.highlight === 'drawer') app.drawer.open('spectra');
      const el = $(s.highlight);
      if (el) app.flash(el);
    }
    // started from the welcome, whose short phone form hides the card's words
    app.card.classList.remove('welcome');
    app.card.innerHTML = `<button class="x" aria-label="Exit tour" data-tip="Exit the tour (Esc)">×</button>
    <div class="ct">${esc(s.title)}<span class="ck">${i + 1} / ${TOUR.length}</span></div><p>${s.text}</p>
    <div class="acts"><span class="dots">${TOUR.map((_, k) => `<i class="${k === i ? 'on' : ''}"></i>`).join('')}</span>
      ${i > 0 ? '<button class="btn sm" id="c-back">Back</button>' : ''}
      <button class="btn sm acc" id="c-next">${i === TOUR.length - 1 ? 'Start exploring' : 'Next →'}</button></div>`;
    app.card.classList.add('open');
    app.card.querySelector('.x').onclick = endTour;
    app.card.querySelector('#c-next').onclick = () => tourStep(i + 1);
    const bk = app.card.querySelector('#c-back');
    if (bk) bk.onclick = () => tourStep(i - 1);
    app.syncUI();
  }
  /**
   * Leave the tour, with the visitor's display switches back, unless `restore` is false: Back or
   * Forward to a view that names its own (boot.js applyShare sets them).
   */
  function endTour({ restore = true } = {}) {
    if (tour && restore && userCtx) app.setCtx(userCtx);
    userCtx = null;
    tour = null;
    app.store.touch('tour');
    app.emphasize(null);
    app.closeCard();
    remember.set('welcomed', '1');
    TOUR.forEach((_, k) => k);
    for (const r of ROWS) if (app.rowOn(r)) app.seen.add(r.id);
    remember.set('seen', JSON.stringify([...app.seen]));
    app.syncUI();
  }
  function welcome() {
    const s = TOUR[0];
    app.spotId = null;
    app.card.classList.add('welcome');
    app.card.innerHTML = `<button class="x" aria-label="Close">×</button><div class="ct">${esc(s.title)}</div><p>${s.text}</p>
    <div class="acts"><span class="dots"></span><button class="btn sm" id="c-own">Explore on my own</button><button class="btn sm acc" id="c-tour">Take the tour</button></div>`;
    app.card.classList.add('open');
    const own = () => {
      app.closeCard();
      remember.set('welcomed', '1');
      app.flash($('tb-layers'));
    };
    app.card.querySelector('.x').onclick = own;
    app.card.querySelector('#c-own').onclick = own;
    app.card.querySelector('#c-tour').onclick = () => {
      remember.set('welcomed', '1');
      tourStep(0);
    };
  }
  Object.assign(app, { tourStep, endTour, welcome });
  expose(app, { tour: () => tour });
}
