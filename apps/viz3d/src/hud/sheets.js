/**
 * The side panels and the probe menu. On a desktop the left column holds the Now card and, when
 * open, the Layers drawer under the card's one-line pill; the right side holds the Dose and
 * spectra drawer (hud/panels.js). At most one drawer per side (live-ux 12.1). On a phone each is
 * a bottom sheet, one at a time, the Now sheet included, opened from the tab bar (Layers, Dose,
 * More) and the Now header. The open panels are on the body (data-left, data-right), where the
 * history and the styles read them, and on RS_APP ('panels'), where the toolbar reads them.
 *
 * The probe menu lists the deep-space probes under the navigation bar.
 */
import { helio } from '../astro.js';
import { PROBES, AU_PER_LIGHT_DAY } from '../spacecraft.js';
import { esc } from '../ui.js';
import { probePos } from '../scene/probes3d.js';
import { rsApp } from '../now/rsapp.js';
import { closePop } from '../now/pop.js';

/** Install the panels and the probe menu on the app: publishes setLeft, setSheet, panelOpened, probeMenu. */
export function installSheets(app) {
  const { st, $ } = app;
  const phone = window.matchMedia('(max-width: 760px)');
  const rs = rsApp();
  const body = document.body;

  const announce = () =>
    rs.emit('panels', { left: body.dataset.left || '', right: body.dataset.right || '' });

  /** Open or close the Layers drawer. */
  function setLeft(on) {
    if (!!body.dataset.left === !!on) return;
    if (on) {
      body.dataset.left = 'layers';
      $('left').hidden = false;
      panelOpened('left');
    } else {
      delete body.dataset.left;
      $('left').hidden = true;
    }
    announce();
  }
  /**
   * A panel opened on `side` ('left', 'right'): on a desktop the Now card's Details give the left
   * column back to Layers; on a phone every other sheet closes.
   */
  function panelOpened(side) {
    closePop();
    if (side === 'left') rs.actions.closeNow?.({ focus: false });
    if (!phone.matches) return;
    if (side === 'left') app.drawer.close();
    if (side === 'right') setLeft(false);
    rs.actions.closeNow?.({ focus: false });
    app.closeCard?.();
  }
  /** The older name: a phone sheet by name ('left', 'probe', 'dose' or '' for none). */
  function setSheet(name) {
    if (name === 'left') setLeft(true);
    else if (name === 'probe' || name === 'dose') app.drawer.open(name === 'probe' ? 'spectra' : 'dose');
    else {
      setLeft(false);
      if (phone.matches) app.drawer.close();
    }
  }
  rs.actions.layers = (on) => setLeft(on === undefined ? !body.dataset.left : on);
  // the Now card opened its Details (desktop) or its sheet (phone)
  rs.on('sheet', (name) => {
    if (name !== 'now') return;
    if (phone.matches) {
      setLeft(false);
      app.drawer.close();
    }
  });
  rs.on('now-open', () => setLeft(false));
  $('left-x').onclick = () => setLeft(false);

  // ------------------------------------------------------------ the phone's tab bar
  const tabs = $('tabbar');
  tabs.onclick = (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    const t = b.dataset.tab;
    if (t === 'layers') setLeft(!body.dataset.left);
    else if (t === 'dose') app.drawer.toggle();
    else if (t === 'more') rs.actions.more?.(b);
  };
  rs.on('panels', ({ left, right }) => {
    tabs.querySelector('[data-tab="layers"]').setAttribute('aria-pressed', String(!!left));
    tabs.querySelector('[data-tab="dose"]').setAttribute('aria-pressed', String(!!right));
  });
  rs.on('more', (open) =>
    tabs.querySelector('[data-tab="more"]').setAttribute('aria-pressed', String(!!open)),
  );
  // A card over the view and a phone sheet do not share the screen.
  new MutationObserver(() => {
    const open = $('card').classList.contains('open');
    body.classList.toggle('card-open', open);
    if (open && phone.matches) {
      setLeft(false);
      app.drawer.close();
    }
  }).observe($('card'), { attributes: true, attributeFilter: ['class'] });
  phone.addEventListener('change', () => {
    // one sheet at most when the window narrows
    if (phone.matches && body.dataset.left && body.dataset.right) app.drawer.close();
  });
  $('left').hidden = true;

  // ------------------------------------------------------------ the probe menu
  function probeMenu(open) {
    const m = $('probemenu');
    m.classList.toggle('open', open);
    document.querySelector('#nav .probes')?.setAttribute('aria-expanded', open);
    if (!open) return;
    const e = helio('earth', st.ms);
    m.innerHTML = PROBES.map((p) => {
      const q = probePos(p.key, st.ms);
      const d = q ? Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) : null;
      return `<button data-k="${p.key}"${q ? '' : ' disabled'} aria-current="${st.focus === p.key}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}<span class="m">${q ? `${Math.hypot(...q).toFixed(1)} AU · ${((d / AU_PER_LIGHT_DAY) * 24).toFixed(1)} light-h` : 'not launched'}</span></button>`;
    }).join('');
  }
  $('probemenu').onclick = (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    probeMenu(false);
    app.flyTo(b.dataset.k);
  };
  Object.assign(app, { setLeft, setSheet, panelOpened, probeMenu });
  return { setLeft, setSheet, panelOpened, probeMenu };
}
