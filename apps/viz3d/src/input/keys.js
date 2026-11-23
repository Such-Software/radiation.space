/**
 * The keyboard: Esc closes or steps back (help, the Now card's Details, tour, card, pin, dose,
 * follow, then the free view), the arrows walk the tour, Space plays and pauses, and single keys
 * for the panels, the tour, following, the clock's speed and the places (0 to 9). Shortcuts are
 * listed in the help.
 *
 * L, N and S call named actions on RS_APP (now/rsapp.js): goLive, now (the Now card's Details) and
 * share. Each part registers its action there; a key whose action has not landed does nothing.
 */
import { rsApp } from '../now/rsapp.js';

/** The key of each RS_APP action. */
export const ACTION_KEYS = Object.freeze({ l: 'goLive', n: 'now', s: 'share' });

/** Install the keyboard shortcuts. */
export function installKeys(app) {
  const { st, $ } = app;
  const rs = rsApp();
  window.addEventListener('keydown', (e) => {
    if (e.target.tagName === 'INPUT' || e.target.tagName === 'SELECT') return;
    if (e.key === 'Escape') {
      if ($('help').classList.contains('open')) $('help').classList.remove('open');
      else if (rs.actions.closeNow && rs.actions.closeNow()) {
        // the Now card's Details closed
      } else if (app.tour) app.endTour();
      else if (app.card.classList.contains('open')) app.closeCard();
      else if (st.pin) app.clearPin();
      else if (app.dose.isOpen) app.dose.close();
      else if (st.follow) app.stopFollow();
      else if (st.focus !== 'free') app.freeView();
      $('datepop').classList.remove('open');
      return;
    }
    if (app.tour && e.key === 'ArrowRight') {
      app.tourStep(app.tour.i + 1);
      return;
    }
    if (app.tour && e.key === 'ArrowLeft') {
      app.tourStep(app.tour.i - 1);
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    const action = ACTION_KEYS[e.key.toLowerCase()];
    if (action) {
      if (rs.actions[action]) {
        rs.actions[action]();
        e.preventDefault();
      }
      return;
    }
    if (e.code === 'Space') {
      st.playing = !st.playing;
      app.store.touch('playing');
      if (!st.playing) app.setLive(false);
      app.syncBar();
      e.preventDefault();
    } else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('hide-panels');
    else if (e.key === 't' || e.key === 'T') app.tourStep(0);
    else if (e.key === 'd' || e.key === 'D') {
      app.closeCard();
      app.dose.toggle();
    } else if (e.key === 'f' || e.key === 'F') {
      if (st.follow) app.stopFollow();
      else app.follow(st.orbit);
    } else if (e.key === '?') $('help').classList.toggle('open');
    else if (e.key === ',') app.stepRate(-1);
    else if (e.key === '.') app.stepRate(1);
    else if (/^[0-9]$/.test(e.key)) app.flyTo(app.NAV[+e.key].key);
  });
}
