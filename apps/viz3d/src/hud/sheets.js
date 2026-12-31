/**
 * The side panels and the probe menu. On a desktop the left column holds the Now card and, when
 * open, the Layers drawer under the card's one-line pill; the right side holds the Dose and
 * spectra drawer (hud/panels.js). At most one drawer per side (live-ux 12.1).
 *
 * On a phone (now/media.js) each panel is a sheet, one at a time, the Now sheet included, opened
 * from the tab bar (Layers, Places, Dose, More) and the Now header (live-ux 6.2). A sheet opens at
 * half height above the timeline, so the view and the clock stay in sight; its head is a handle:
 * drag it up for the full height, down for half or to close, or tap it to switch. On a phone on
 * its side the sheets are a panel on the right (live-ux 6.3), always full height. Back closes the
 * sheet on a touch screen (state/history.js pushes an entry for it).
 *
 * The open panels are on the body (data-left: layers or places; data-right: dose or spectra),
 * where the history and the styles read them, and on RS_APP ('panels'), where the toolbar and the
 * tab bar read them.
 *
 * The probe menu lists the deep-space probes under the desktop's navigation bar.
 */
import { helio } from '../astro.js';
import { PROBES, AU_PER_LIGHT_DAY } from '../spacecraft.js';
import { esc } from '../ui.js';
import { probePos } from '../scene/probes3d.js';
import { rsApp } from '../now/rsapp.js';
import { closePop } from '../now/pop.js';
import { PHONE, LANDSCAPE } from '../now/media.js';

/** The left side's panels, by the name on body[data-left]. */
const LEFT = { layers: 'left', places: 'places' };

/**
 * What a drag of `dy` px on a sheet's handle does, from detent `at` ('half' or 'full'): 'full',
 * 'half', 'close', or null (too short to count). A tap (|dy| < 6) switches the detent. Pure.
 */
export function detentAfter(at, dy) {
  if (Math.abs(dy) < 6) return at === 'full' ? 'half' : 'full';
  if (dy <= -40) return 'full';
  if (dy >= 60) return at === 'full' && dy < 220 ? 'half' : 'close';
  return null;
}

/** Install the panels and the probe menu on the app: publishes setLeft, setSheet, panelOpened, probeMenu. */
export function installSheets(app) {
  const { st, $ } = app;
  const phone = matchMedia(PHONE);
  const landscape = matchMedia(LANDSCAPE);
  const singleDrawer = matchMedia('(width < 1100px), (max-height: 500px)');
  const rs = rsApp();
  const body = document.body;

  const announce = () =>
    rs.emit('panels', { left: body.dataset.left || '', right: body.dataset.right || '' });

  /** Open a left-side panel by name ('layers', 'places'; true is Layers), or close it (false). */
  function setLeft(on) {
    const name = on === true ? 'layers' : on && LEFT[on] ? on : '';
    if ((body.dataset.left || '') === name) return;
    for (const [n, id] of Object.entries(LEFT)) $(id).hidden = n !== name;
    if (name) {
      body.dataset.left = name;
      const el = $(LEFT[name]);
      setDetent(el, 'half');
      if (name === 'places') app.places?.render();
      panelOpened('left');
    } else delete body.dataset.left;
    announce();
  }
  /**
   * A panel opened on `side` ('left', 'right'): on a desktop the Now card's Details give the left
   * column back to Layers; on a phone every other sheet closes.
   */
  function panelOpened(side) {
    closePop();
    if (side === 'left') rs.actions.closeNow?.({ focus: false });
    if (side === 'right') setDetent($('drawer'), 'half');
    // A tablet has room for only one drawer and the clock beside it.
    if (!singleDrawer.matches) return;
    if (side === 'left') app.drawer.close();
    if (side === 'right') setLeft(false);
    if (phone.matches) {
      rs.actions.closeNow?.({ focus: false });
      app.closeCard?.();
    }
  }
  /** The older name: a phone sheet by name ('left', 'places', 'probe', 'dose' or '' for none). */
  function setSheet(name) {
    if (name === 'left') setLeft('layers');
    else if (name === 'places') setLeft('places');
    else if (name === 'probe' || name === 'dose') app.drawer.open(name === 'probe' ? 'spectra' : 'dose');
    else {
      setLeft(false);
      if (phone.matches) app.drawer.close();
    }
  }
  rs.actions.layers = (on) => setLeft(on === undefined ? body.dataset.left !== 'layers' : on);
  rs.actions.places = (on) => setLeft((on === undefined ? body.dataset.left !== 'places' : on) && 'places');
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
  $('tb-places').onclick = () => rs.actions.places();
  $('places-x').onclick = () => setLeft(false);

  // ------------------------------------------------------------ detents: half and full
  function setDetent(el, d) {
    el.dataset.detent = d;
    el.style.transform = '';
  }
  /** The sheet's head is its handle (phones in portrait; on its side a panel is always full). */
  function handle(el) {
    const head = el.querySelector('.dr-top');
    if (!head) return;
    let y0 = null,
      moved = 0;
    head.addEventListener('pointerdown', (e) => {
      if (!phone.matches || landscape.matches || e.button > 0) return;
      if (e.target.closest('button, a, select, input')) return;
      y0 = e.clientY;
      moved = 0;
      head.setPointerCapture?.(e.pointerId);
      el.classList.add('dragging');
    });
    head.addEventListener('pointermove', (e) => {
      if (y0 === null) return;
      moved = e.clientY - y0;
      // the sheet follows a finger dragging it down; up, it gives a little
      el.style.transform = `translateY(${moved > 0 ? moved : Math.max(moved / 4, -16)}px)`;
    });
    const end = (e) => {
      if (y0 === null) return;
      const dy = e.type === 'pointercancel' ? 0 : e.clientY - y0;
      y0 = null;
      el.classList.remove('dragging');
      const next = e.type === 'pointercancel' ? null : detentAfter(el.dataset.detent || 'half', dy);
      if (next === 'close') {
        if (el.id === 'drawer') app.drawer.close();
        else setLeft(false);
        el.style.transform = '';
      } else setDetent(el, next || el.dataset.detent || 'half');
    };
    head.addEventListener('pointerup', end);
    head.addEventListener('pointercancel', end);
  }
  for (const id of ['left', 'places', 'drawer']) handle($(id));

  // ------------------------------------------------------------ the phone's tab bar
  const tabs = $('tabbar');
  tabs.onclick = (e) => {
    const b = e.target.closest('button[data-tab]');
    if (!b) return;
    const t = b.dataset.tab;
    if (t === 'layers' || t === 'places') setLeft(body.dataset.left === t ? false : t);
    else if (t === 'dose') app.drawer.toggle();
    else if (t === 'more') {
      // one sheet at a time: More closes the others
      setLeft(false);
      app.drawer.close();
      rs.actions.more?.(b);
    }
  };
  const press = (t, on) => tabs.querySelector(`[data-tab="${t}"]`).setAttribute('aria-pressed', String(!!on));
  rs.on('panels', ({ left, right }) => {
    press('layers', left === 'layers');
    press('places', left === 'places');
    $('tb-places').setAttribute('aria-pressed', String(left === 'places'));
    press('dose', right);
  });
  rs.on('more', (open) => press('more', open));
  // A card over the view and a phone sheet do not share the screen.
  new MutationObserver(() => {
    const open = $('card').classList.contains('open');
    body.classList.toggle('card-open', open);
    if (open && phone.matches) {
      setLeft(false);
      app.drawer.close();
    }
  }).observe($('card'), { attributes: true, attributeFilter: ['class'] });
  singleDrawer.addEventListener('change', () => {
    if (singleDrawer.matches && body.dataset.left && body.dataset.right) app.drawer.close();
  });
  window.addEventListener('resize', () => {
    if ($('probemenu').classList.contains('open') && !$('nav').offsetWidth) probeMenu(false);
  });
  $('left').hidden = true;
  $('places').hidden = true;

  // ------------------------------------------------------------ the probe menu
  function probeMenu(open) {
    const m = $('probemenu');
    m.classList.toggle('open', open);
    document.querySelector('#nav .probes')?.setAttribute('aria-expanded', open);
    if (!open) return;
    closePop();
    const e = helio('earth', st.ms);
    m.innerHTML = PROBES.map((p) => {
      const q = probePos(p.key, st.ms);
      const d = q ? Math.hypot(q[0] - e[0], q[1] - e[1], q[2] - e[2]) : null;
      return `<button data-k="${p.key}"${q ? '' : ' disabled'} aria-current="${st.focus === p.key}"><span class="dot" style="background:${p.color}"></span>${esc(p.name)}<span class="m">${q ? `${Math.hypot(...q).toFixed(1)} AU · ${((d / AU_PER_LIGHT_DAY) * 24).toFixed(1)} light-hours` : 'not launched'}</span></button>`;
    }).join('');
  }
  document.addEventListener('pointerdown', (e) => {
    if ($('probemenu').classList.contains('open') && !e.target.closest('#probemenu, #nav .probes'))
      probeMenu(false);
  });
  $('probemenu').onclick = (e) => {
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    probeMenu(false);
    app.flyTo(b.dataset.k);
  };
  /** A tap on a body in the view: on a phone, Places makes way for the flight. */
  const bodyTapped = () => {
    if (body.dataset.left === 'places') setLeft(false);
  };
  Object.assign(app, { setLeft, setSheet, panelOpened, probeMenu, bodyTapped });
  return { setLeft, setSheet, panelOpened, probeMenu };
}
