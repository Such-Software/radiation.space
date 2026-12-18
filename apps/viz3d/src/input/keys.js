/**
 * The keyboard: Esc closes or steps back (a popover, help, a drawer, the Now card's Details,
 * tour, card, pin, follow, then the free view), the arrows walk the tour, Space plays and pauses, and single keys
 * for the panels, the tour, following, the clock's speed and the places (0 to 9). Shortcuts are
 * listed in the help.
 *
 * L, N and S call named actions on RS_APP (now/rsapp.js): goLive, now (the Now card's Details) and
 * share. Each part registers its action there; a key whose action has not landed does nothing.
 */
import { rsApp } from '../now/rsapp.js';
import { closePop } from '../now/pop.js';

/** The key of each RS_APP action. */
export const ACTION_KEYS = Object.freeze({ l: 'goLive', n: 'now', s: 'share' });

/** A field the visitor types into: every key is the field's, except Escape. */
export function typing(el) {
  const tag = el?.tagName;
  return tag === 'INPUT' || tag === 'SELECT' || tag === 'TEXTAREA' || !!el?.isContentEditable;
}

const PRESSABLE_ROLES = new Set([
  'button',
  'link',
  'menuitem',
  'menuitemradio',
  'menuitemcheckbox',
  'tab',
  'switch',
  'option',
  'slider',
]);
/** A control that Space or Enter activates. */
export function pressable(el) {
  const tag = el?.tagName;
  if (tag === 'BUTTON' || tag === 'A' || tag === 'SUMMARY') return true;
  return PRESSABLE_ROLES.has(el?.getAttribute?.('role'));
}

/** Install the keyboard shortcuts. */
export function installKeys(app) {
  const { st, $ } = app;
  const rs = rsApp();
  window.addEventListener('keydown', (e) => {
    if (typing(e.target)) {
      if (e.key === 'Escape') closePop();
      return;
    }
    // A browser or system shortcut (Cmd+D, Ctrl+L, Alt+arrow) is not ours.
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    // Space and Enter belong to the control that has the focus: without this, Space on a focused
    // button pressed the button and toggled the clock as well.
    if ((e.code === 'Space' || e.key === 'Enter') && pressable(e.target)) return;
    if (e.key.toLowerCase() === 'p' && !e.repeat) return rs.actions.probe();
    if (e.key === 'Escape' && app.sampling.enabled()) return app.cancelProbe();
    if (app.storm?.active && e.code !== 'Space' && e.key !== 'Tab' && e.key !== 'Shift') {
      if (e.key === 'Escape') return app.storm.skip();
      if (e.key.length === 1) app.interruptFlight();
    }
    if (e.key === 'Escape') {
      // the topmost first: a popover, the help, a drawer or sheet, the Now card's Details, then
      // the tour, the card, the pin, following and the focus (live-ux 12.1)
      if (closePop()) return;
      if ($('probemenu').classList.contains('open')) {
        app.probeMenu(false);
        return document.querySelector('#nav .probes').focus();
      }
      if (!$('probe-mode').hidden) return app.cancelProbe();
      if ($('help').classList.contains('open')) $('help').classList.remove('open');
      else if (app.drawer.isOpen()) app.drawer.close();
      else if (document.body.dataset.left) app.setLeft(false);
      else if (rs.actions.closeNow && rs.actions.closeNow()) {
        // the Now card's Details closed
      } else if (app.tour) app.endTour();
      else if (app.card.classList.contains('open')) app.closeCard();
      else if (st.pin) app.clearPin();
      else if (st.follow) app.stopFollow();
      else if (st.focus !== 'free') app.freeView();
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
      // a pause keeps a live view live for a while (time.js)
      app.togglePlay();
      e.preventDefault();
    } else if (e.key === 'h' || e.key === 'H') document.body.classList.toggle('hide-panels');
    else if (e.key === 't' || e.key === 'T') app.tourStep(0);
    else if (e.key === 'd' || e.key === 'D') app.drawer.toggle();
    else if (e.key === 'f' || e.key === 'F') {
      if (st.follow) app.stopFollow();
      else app.follow(st.orbit);
    } else if (e.key === '?') $('help').classList.toggle('open');
    else if (e.key === ',') app.stepRate(-1);
    else if (e.key === '.') app.stepRate(1);
    else if (/^[0-9]$/.test(e.key)) app.flyTo(app.NAV[+e.key].key);
  });
}
