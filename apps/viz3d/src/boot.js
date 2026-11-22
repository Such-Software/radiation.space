/**
 * Boot: what the address asks for once the interface exists (a preset, a focus or camera, an
 * event, the clock, the tour or the welcome, open panels, a pin), or else the opening flight.
 * The actions come decoded from state/url.js.
 */
import { R_E_AU } from './astro.js';
import { ORBIT_DEFS } from './orbits.js';
import { ROWS } from './layers.js';
import { remember } from './ui.js';

/** Run the boot actions of the decoded address `link` (state/url.js decode). */
export function runBoot(app, link) {
  const { st, $ } = app;
  const { boot } = link;
  app.buildUI();
  const focus0 = st.focus; // the preset flies to its own focus; an address that names one wins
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
    !(st.focus === 'earth' || st.focus === 'sun' || app.bodies[st.focus] || app.isProbe(st.focus))
  )
    st.focus = 'earth';
  if (focusOrbit) app.follow(focusOrbit.key, { instant: true });
  else if (boot.focus || boot.dist || boot.az) {
    const d = boot.dist ? +boot.dist : undefined;
    app.flyTo(st.focus, {
      dist: d,
      az: boot.az ? +boot.az : app.isProbe(st.focus) ? undefined : 215,
      el: boot.el ? +boot.el : 22,
      instant: true,
    });
  } else if (!boot.preset) {
    if (st.scripted || app.reducedMotion)
      app.flyTo(st.focus, { dist: 30 * R_E_AU, az: 215, el: 22, instant: true });
    else app.startIntro(!remember.get('welcomed'));
  }
  if (boot.event) {
    st.event.key = boot.event;
    app.startEvent();
    if (boot.tau) st.event.t0 = st.ms - +boot.tau * 1000;
  }
  if (boot.flow) st.flow = +boot.flow;
  if (boot.rate) app.setRate(+boot.rate);
  if (boot.pause) {
    st.playing = false;
    app.syncBar();
  }
  if (st.scripted && !boot.hint) $('hint').classList.add('gone');
  else app.hintTimer = setTimeout(app.dismissHint, 14000);
  if (boot.tour) app.tourStep(+boot.tour);
  else if (boot.welcome || (!st.scripted && !remember.get('welcomed') && !app.intro)) app.welcome();
  if (boot.follow) app.follow(boot.follow, { instant: true });
  if (boot.group) boot.group.split(',').forEach((g) => app.openGroup(g));
  if (boot.dose)
    setTimeout(() => {
      app.closeCard();
      app.dose.open();
    }, 300);
  if (boot.pin)
    setTimeout(() => {
      const [x, y] = boot.pin.split(',').map(Number);
      app.dropPin(x, y);
    }, 400);
  if (boot.spot)
    app.spotlight(
      ROWS.find((r) => r.id === boot.spot),
      { auto: false },
    );
  if (boot.help) $('help').classList.add('open');
  if (boot.hover) {
    const [x, y] = boot.hover.split(',').map(Number);
    app.pointer = { x, y, still: 100 };
  }
}
