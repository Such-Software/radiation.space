/**
 * The card over the 3D view: a population's card (spotlight) with its numbers, its wiki page and
 * the view that shows it best, and the flash that points at a part of the interface. The tour and
 * the welcome use the same card (story/tour.js).
 */
import { bandIntensity } from '../helio.js';
import { remember, fmt, esc, wikiLink } from '../ui.js';
import { expose } from '../app.js';
import * as SR from '../../../../model/index.js';

/**
 * Install the cards on the app: publishes card, seen, closeCard, flash, spotlight, and the open
 * population card (spotId).
 */
export function installCards(app) {
  const { st, $ } = app;
  const card = $('card');
  let spotId = null; // the population whose card is open
  const seen = new Set(JSON.parse(remember.get('seen') || '[]'));
  function closeCard() {
    if (spotId) app.store.touch('spot');
    spotId = null;
    card.classList.remove('welcome');
    card.classList.remove('open');
    card.innerHTML = '';
  }
  const cardObserver = new MutationObserver(() => {
    $('hint').style.visibility = card.classList.contains('open') ? 'hidden' : 'visible';
  });
  cardObserver.observe(card, { attributes: true, attributeFilter: ['class'] });
  function flash(el) {
    el.classList.remove('pulse');
    void el.offsetWidth;
    el.classList.add('pulse');
  }
  function rowNumbers(row) {
    const band = (b) => row.bands[b];
    switch (row.kind) {
      case 'iso':
        return (
          row.bands
            .map(
              (bd, b) =>
                `${bd.label}: ${fmt(4 * Math.PI * bandIntensity(row.Z, bd.lo, bd.hi, st.phi, 1.0, row.src))}`,
            )
            .join(' · ') +
          ' cm⁻² s⁻¹ at 1 AU (φ = ' +
          st.phi +
          ' MV)'
        );
      case 'jov':
        return (
          row.bands
            .map(
              (bd) => `${bd.label}: ${fmt(4 * Math.PI * bandIntensity(0, bd.lo, bd.hi, st.phi, 1.0, 'jov'))}`,
            )
            .join(' · ') + ' cm⁻² s⁻¹ at 1 AU (13-month average)'
        );
      case 'sw':
        return '~5 protons cm⁻³ and 2×10⁸ cm⁻² s⁻¹ at 1 AU, 400 km/s; density ∝ r⁻²';
      case 'trapped':
        return (
          'Peak equatorial flux (AP8/AE8 ' +
          st.solar.toUpperCase() +
          '): ' +
          row.bands
            .map((bd, b) => {
              const L = app.layers[app.bandKey(row, b)];
              return bd.label + (L ? ': ' + fmt(L.info.jmax) : '');
            })
            .join(' · ') +
          ' cm⁻² s⁻¹'
        );
      case 'sep':
      case 'flare':
      case 'sn':
        return `Event: ${SR.EVENTS[st.event.key].label}; flare ${st.event.flare} at ${st.event.west >= 0 ? 'W' : 'E'}${Math.abs(st.event.west)}`;
      case 'albedo':
        return 'Yield from the OGO-6-anchored albedo model, scaled with the local cutoff and φ';
      case 'cutoff':
        return 'Vertical Störmer cutoff R_c = 14.5 cos⁴λ / r² GV (dipole)';
    }
    return band(0) ? '' : '';
  }
  function applyView(v) {
    if (!v) return;
    if (v.rate) app.setRate(v.rate);
    if (v.event && !st.event.on) app.startEvent();
    app.flyTo(v.focus, { dist: v.dist, az: v.az, el: v.el });
  }
  function spotlight(row, { auto = false } = {}) {
    if (app.tour) return;
    app.openGroup(row.section);
    card.innerHTML = `<button class="x" aria-label="Close">×</button>
    <div class="ct"><span class="sw" style="background:${row.color}"></span>${esc(row.name)}<span class="ck">${row.section}</span></div>
    <p>${row.info}</p><div class="num">${rowNumbers(row)}</div>
    ${wikiLink(row.wiki, 'Model, assumptions and sources')}
    <div class="acts"><span class="dots"></span>${auto ? '' : '<button class="btn sm" id="c-go">Take me there</button>'}
      <button class="btn sm acc" id="c-ok">${auto ? 'Got it' : 'Close'}</button></div>`;
    card.classList.add('open');
    spotId = row.id;
    app.store.touch('spot');
    card.querySelector('.x').onclick = closeCard;
    card.querySelector('#c-ok').onclick = closeCard;
    const go = card.querySelector('#c-go');
    if (go)
      go.onclick = () => {
        if (!app.rowOn(row)) {
          app.setLayer(row, Math.min(1, row.bands.length - 1), true);
          app.syncUI();
        }
        applyView(row.view);
      };
    if (auto) applyView(row.view);
    if (app.rowOn(row)) app.emphasize([row.id], { ms: 7000, strength: 0.6 });
    seen.add(row.id);
    remember.set('seen', JSON.stringify([...seen]));
  }
  Object.assign(app, { card, seen, closeCard, flash, spotlight });
  expose(app, { spotId: { get: () => spotId, set: (v) => (spotId = v) } });
}
