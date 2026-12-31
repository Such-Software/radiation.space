/**
 * Boot: what the address asks for once the interface exists (a view, the tour, open panels, a
 * pin), or else the opening: a first visit's flight in from the Sun, a return visit's short dolly
 * at Earth, then the coach line until it is dismissed (story/intro.js, story/coach.js). The
 * actions come decoded from state/url.js.
 *
 * A legacy link runs the old boot (any parameter makes a scripted view: no opening and no coach
 * line). A v2 link opens its view with applyShare(), the same function Back and Forward use; the
 * opening is skipped when the link names a view, the coach line behaves as on the bare address,
 * and shot=1 turns both off (architecture 4.6). `welcome=1` and `hint=1` (developer) show the
 * coach line whatever the rest says.
 */
import { legacyTourStop } from './state/legacy.js';
import { EVENT_SLUGS } from './state/registry.js';
import { ORBIT_DEFS } from './orbits.js';
import { ROWS, PRESETS } from './layers.js';
import { remember } from './ui.js';
import { HOME_CAM, sameCam, sameLayers, layersOf } from './state/schema.js';
import { rsApp } from './now/rsapp.js';

/** Legacy boot actions that act after a delay (the dose panel at 300 ms, the pin at 400 ms) are done by then. */
export const LEGACY_SETTLE_MS = 450;

/**
 * Run the boot actions of the decoded address `link` (state/url.js decode).
 * @returns {Promise<void>} resolves when the boot's actions have settled
 */
export function runBoot(app, link) {
  return link.version === 2 ? bootV2(app, link) : bootLegacy(app, link);
}

function bootLegacy(app, link) {
  const { st, $ } = app;
  const { boot } = link;
  app.buildUI();
  const focus0 = st.focus; // the preset flies to its own focus; an address that names one wins
  // a name no preset has (a mistyped link) opens the usual view, not an empty one
  if (!Object.hasOwn(PRESETS, boot.preset || '')) boot.preset = null;
  app.applyPreset(boot.preset || 'Everything', false);
  st.focus = focus0;
  // ?focus= names a body, a probe, or an orbit (by key or name: iss, geo, molniya); anything else is Earth.
  const focusOrbit = (() => {
    const q = (boot.focus || '').toLowerCase().replace(/[\s_-]/g, '');
    return ORBIT_DEFS.find(
      (o) => o.key.toLowerCase() === q || o.name.toLowerCase().replace(/[\s_-]/g, '') === q,
    );
  })();
  if (
    focusOrbit ||
    !(
      st.focus === 'earth' ||
      st.focus === 'sun' ||
      Object.hasOwn(app.bodies, st.focus) ||
      app.isProbe(st.focus)
    )
  )
    st.focus = 'earth';
  if (focusOrbit) app.follow(focusOrbit.key, { instant: true });
  else if (boot.focus || boot.dist || boot.az) {
    const d = boot.dist ? +boot.dist : undefined;
    app.flyTo(st.focus, {
      dist: d,
      az: boot.az ? +boot.az : app.isProbe(st.focus) || app.bodies[st.focus] ? undefined : 215,
      el: boot.el ? +boot.el : 22,
      instant: true,
    });
  } else if (!boot.preset) {
    if (st.scripted || app.reducedMotion) app.flyTo(st.focus, { ...HOME_CAM, instant: true });
    else app.opening({ coach: !remember.get('welcomed') });
  }
  if (boot.event && EVENT_SLUGS[boot.event]) {
    st.event.key = boot.event;
    app.startEvent();
    if (boot.tau && Number.isFinite(+boot.tau)) st.event.t0 = st.ms - +boot.tau * 1000;
  }
  if (boot.flow) st.flow = +boot.flow;
  if (boot.rate && +boot.rate > 0) app.setRate(+boot.rate);
  if (boot.pause) {
    st.playing = false;
    app.syncBar();
  }
  if (boot.tour) app.tourStep(legacyTourStop(boot.tour));
  else if (boot.welcome || boot.hint || (!st.scripted && !remember.get('welcomed') && !app.intro))
    app.coach.show();
  if (boot.follow) app.follow(boot.follow, { instant: true });
  if (boot.group) boot.group.split(',').forEach((g) => app.openGroup(g));
  if (boot.dose)
    setTimeout(() => {
      app.closeCard();
      app.drawer.open('dose');
    }, 300);
  if (boot.pin)
    setTimeout(() => {
      const [x, y] = boot.pin.split(',').map(Number);
      app.dropPin(x, y);
    }, 400);
  const spotRow = boot.spot && ROWS.find((r) => r.id === boot.spot);
  if (spotRow) app.spotlight(spotRow, { auto: false });
  if (boot.help) $('help').classList.add('open');
  if (boot.hover) {
    const [x, y] = boot.hover.split(',').map(Number);
    app.pointer = { x, y, still: 100 };
  }
  return new Promise((resolve) => setTimeout(resolve, LEGACY_SETTLE_MS));
}

function bootV2(app, link) {
  const { st } = app;
  const { boot, share, named, shot } = link;
  app.buildUI();
  // The share state, with the camera placed at once. A link that names no view (a bare v=2) opens
  // as the bare address does: the opening flight, unless shot=1 or reduced motion.
  applyShare(app, share, { instant: true, place: named });
  // The coach line waits while the link shows a card, the tour or a panel of its own.
  const busy = share.tour !== null || share.spot || share.panel;
  const coach = !shot && !busy && !remember.get('welcomed');
  if (!named) {
    if (shot || app.reducedMotion) app.flyTo('earth', { ...HOME_CAM, instant: true });
    else app.opening({ coach });
  }
  if (boot.flow) st.flow = +boot.flow;
  if (boot.welcome || boot.hint || (coach && !app.intro)) app.coach.show();
  if (boot.group) boot.group.split(',').forEach((g) => app.openGroup(g));
  if (boot.hover) {
    const [x, y] = boot.hover.split(',').map(Number);
    app.pointer = { x, y, still: 100 };
  }
  return Promise.resolve();
}

/**
 * Bring the explorer to a share state (schema.js) the way a visitor's clicks would: the clock,
 * the conditions, the layers and display flags, the simulated event, the place and camera, the
 * probe's orbit or pin, the open panel, and the tour stop or population card. At boot the camera
 * is placed at once; on Back and Forward it flies.
 * @param {object} app
 * @param {object} share
 * @param {{ instant?: boolean, place?: boolean }} [opts]  place: false leaves the camera alone
 *   (the opening flight will place it)
 */
export function applyShare(app, share, { instant = false, place = true } = {}) {
  const { st, $ } = app;
  app.storm?.stop();
  // Clock. Live is the present with measured conditions; otherwise the moment, rate and play state.
  if (share.live) {
    if (!st.live) app.goLive();
  } else {
    if (st.live || Math.abs(st.ms - share.ms) >= 1000) app.setTime(share.ms);
    app.setLive(false);
    st.playing = share.playing;
    app.setRate(share.rate);
  }
  app.setConditions(share);
  if (instant || !sameLayers(layersOf(st.on), share.layers)) app.setLayers(share.layers);
  if (instant || [...st.ctx].sort().join() !== share.ctx.join()) app.setCtx(share.ctx);
  // The simulated event: its reference event, flare and site, started that long ago.
  if (share.event) {
    app.setEvent(share.event);
    app.startEvent(st.ms - share.event.tau * 1000);
  } else if (st.event.on) app.stopEvent();
  // Place and camera. A flight clears the pin, so the pin comes after.
  if (place) {
    if (share.follow) {
      // follow() places the probe only when it moves the focus to Earth. A link's state already
      // has the focus at Earth, so place it here, or the probe panel's orbit section (the
      // chips, the tracker and its Follow button) is never drawn.
      if (instant || app.probe.loc !== 'earth') app.probe.setLocation('earth');
      if (st.follow !== share.follow) app.follow(share.follow, { instant });
    } else {
      const cam = share.cam || (share.focus === 'earth' ? HOME_CAM : null);
      const moved =
        instant ||
        st.follow ||
        st.focus !== share.focus ||
        (share.focus === 'free' && share.free.some((x, i) => x !== st.free[i])) ||
        (cam && !sameCam(app.camView(), cam));
      if (share.focus === 'free') st.free = [...share.free];
      if (moved)
        app.flyTo(
          share.focus,
          cam
            ? { dist: cam.dist, az: cam.az, el: cam.el, instant }
            : {
                az: app.isProbe(share.focus) || app.bodies?.[share.focus] ? undefined : 215,
                el: 22,
                instant,
              },
        );
      if (st.orbit !== share.orbit) {
        st.orbit = share.orbit;
        app.probe.setOrbit(share.orbit);
      }
    }
  }
  if (share.pin) {
    st.pin = share.pin;
    app.probe.setPin(share.pin);
  } else if (st.pin) app.clearPin();
  // The dose panel's wall and duration, before the place's result asks for its defaults.
  app.dose.choose(share);
  // Panels: the Dose and spectra drawer on its tab, Layers or Places, the Now card's
  // Details, the help, the time panel.
  if (share.panel === 'dose' || share.panel === 'spectra') {
    app.closeCard();
    app.drawer.open(share.panel);
  } else app.drawer.close();
  app.setLeft(share.panel === 'layers' ? 'layers' : share.panel === 'places' ? 'places' : false);
  rsApp().actions.setNow?.(share.panel === 'now');
  $('help').classList.toggle('open', share.panel === 'help');
  // the time panel, a popover (the full-height sheet on a phone)
  if (share.panel === 'time') app.timePanelOpen?.() || app.openTimePanel?.();
  else app.closeTimePanel?.();
  // The tour stop, or a population card.
  if (share.tour !== null) app.tourStep(share.tour);
  else {
    if (app.tour) app.endTour({ restore: false });
    if (share.spot && app.spotId !== share.spot)
      app.spotlight(
        ROWS.find((r) => r.id === share.spot),
        { auto: false },
      );
    else if (!share.spot && app.spotId) app.closeCard();
  }
  app.probe.dirty = true;
  app.syncUI();
}
