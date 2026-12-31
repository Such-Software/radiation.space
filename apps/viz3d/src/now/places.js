/**
 * Places (live-ux 6.2): named destinations on smaller screens. A sheet from the tab bar with
 * the bodies as a grid of named buttons, the deep-space probes with their distance in light
 * hours, the reference spacecraft orbits (a tap puts the probe on one; Follow rides along), and
 * the Mars game ("Play the trip", mars-game 14.7). No dose numbers here: the dose lives in Dose.
 *
 * A tap on a body, a probe or an orbit closes the sheet so the flight is in view; so does a tap on
 * a body in the 3D view (input/pointer.js). The sheet is the left side's, like Layers
 * (body[data-left="places"], hud/sheets.js), so the two never show together.
 */
import { helio } from '../astro.js';
import { PROBES, AU_PER_LIGHT_DAY } from '../spacecraft.js';
import { ORBIT_DEFS, ORBIT_CLASSES } from '../orbits.js';
import { bodyIcon } from '../icons.js';
import { probePos } from '../scene/probes3d.js';
import { esc } from '../ui.js';
import { say } from '../words.js';

/** The part of an orbit's label after its name: '400 km, 51.6°'. */
export const orbitDetail = (o) => (o.label.includes(' · ') ? o.label.split(' · ').pop() : o.label);

/** Light hours from Earth to a point `q` (AU), or null. Pure. */
export function lightHours(q, earth) {
  if (!q || !earth) return null;
  const d = Math.hypot(q[0] - earth[0], q[1] - earth[1], q[2] - earth[2]);
  return (d / AU_PER_LIGHT_DAY) * 24;
}

/** Install Places on the app: publishes places ({ render }), filled when the sheet opens. */
export function installPlaces(app) {
  const { st, $ } = app;
  const root = $('places');
  if (!root) return null;
  const list = $('pl-body');
  // The navigation bar draws the same icons; the sheet's get their own gradient ids, or a hidden
  // bar's definitions would leave them unpainted.
  const icon = (k) => bodyIcon(k).replaceAll('bi-', 'pl-');
  const mars = root.querySelector('.pl-mars-i');
  if (mars) mars.innerHTML = icon('mars').replaceAll('pl-', 'plm-');

  function render() {
    const e = helio('earth', st.ms);
    const bodies = [...app.NAV, { key: 'free', name: 'Free view' }];
    const grid = bodies
      .map(
        (n) =>
          `<button type="button" class="pl-b" data-k="${n.key}" aria-current="${n.key === st.focus && !st.follow}"><span class="pl-i">${icon(n.key)}</span><span class="pl-n">${esc(n.name)}</span></button>`,
      )
      .join('');
    const probes = PROBES.map((p) => {
      const q = probePos(p.key, st.ms);
      const lh = lightHours(q, e);
      return `<button type="button" class="pl-row" data-k="${p.key}"${q ? '' : ' disabled'} aria-current="${st.focus === p.key}"><span class="dot" style="background:${p.color}"></span><span class="pl-rn">${esc(p.name)}</span><span class="pl-rm">${q ? say(`${Math.hypot(...q).toFixed(1)} AU · ${lh.toFixed(1)} light-hours`) : 'not launched'}</span></button>`;
    }).join('');
    const orbits = ORBIT_DEFS.map((o, i) => {
      const cls = ORBIT_CLASSES[o.cls];
      const head =
        ORBIT_DEFS[i - 1]?.cls === o.cls
          ? ''
          : `<h4 class="pl-cls"><i style="background:${cls.css}"></i>${esc(cls.name)}</h4>`;
      const on = st.orbit === o.key;
      const following = st.follow === o.key;
      return `${head}<div class="pl-orbit${on ? ' on' : ''}"><button type="button" class="pl-row" data-o="${o.key}" aria-current="${on}"><span class="pl-rn">${say(o.name)}</span><span class="pl-rm">${esc(orbitDetail(o))}</span></button><button type="button" class="rs-btn pl-follow" data-f="${o.key}" aria-pressed="${following}">${following ? 'Following' : 'Follow'}</button></div>`;
    }).join('');
    list.innerHTML =
      `<div class="pl-grid" role="group" aria-label="Fly to">${grid}</div>` +
      `<section class="pl-sec"><h3>Deep-space probes</h3><div class="pl-list">${probes}</div></section>` +
      `<section class="pl-sec"><h3>Spacecraft orbits</h3><p class="pl-note">Select an orbit to see its dose. Choose Follow to ride along.</p><div class="pl-list">${orbits}</div></section>`;
  }

  root.addEventListener('click', (e) => {
    const b = e.target.closest('button');
    if (!b || !root.contains(b)) return;
    const close = () => app.setLeft(false);
    if (b.dataset.k) {
      close();
      if (b.dataset.k === 'free') app.freeView();
      else app.flyTo(b.dataset.k);
    } else if (b.dataset.o) {
      close();
      if (st.follow && st.follow !== b.dataset.o) app.stopFollow();
      app.selectOrbit(b.dataset.o, { quiet: true });
    } else if (b.dataset.f) {
      close();
      if (st.follow === b.dataset.f) app.stopFollow();
      else app.follow(b.dataset.f);
    }
  });
  app.places = { render };
  return app.places;
}
