/**
 * The time panel, opened from the timeline's date (live-ux 7.3): jump to any date, and the
 * simulated storms, each the model's version of a reference solar particle event released by its
 * recorded flare. Starting one sets the clock to the flare and keeps the camera where it is; the
 * event's chip offers "Watch from the Sun". The tracks of the measured record and the storms
 * recorded by this site join it when the series client lands (live-ux T13).
 */
import * as SR from '../../../../model/index.js';
import { eventFlare, drawnFlare } from '../flares.js';
import { esc } from '../ui.js';
import { openPop, closePop } from './pop.js';

/** The Any date range, as the date control always took it. */
export const DATE_MIN = Date.UTC(1800, 0, 1);
export const DATE_MAX = Date.UTC(2050, 11, 31, 23, 59);

/** A datetime-local value (UTC, minutes) as ms, or null outside the range. Pure. */
export function parseDate(v) {
  const t = Date.parse(String(v || '') + 'Z');
  return Number.isFinite(t) && t >= DATE_MIN && t <= DATE_MAX ? t : null;
}

/** Install the time panel on the app: publishes openTimePanel and simulateStorm. */
export function installTimePanel(app) {
  const { st, $ } = app;
  const el = $('timepanel');
  const keys = Object.keys(SR.EVENTS);
  el.innerHTML =
    `<div class="tp-h"><h2 id="tp-title">Time</h2><button type="button" class="x" id="tp-x" aria-label="Close">×</button></div>` +
    `<section class="tp-sec"><h3>Simulated storms</h3>` +
    `<ul class="tp-storms">${keys
      .map((k) => {
        const f = eventFlare(k);
        const E = SR.EVENTS[k];
        return `<li><button type="button" data-k="${k}"><span class="tp-name">${esc(E.label)}</span><span class="tp-sub">${
          f
            ? f.class
              ? `${esc(f.class)} flare at ${esc(f.site)}`
              : `flare at ${esc(f.site)}, before GOES`
            : ''
        }</span></button></li>`;
      })
      .join('')}</ul>` +
    `<p class="tp-note">The model's version of each event: its measured proton spectrum, released by its recorded flare at the flare's date. The camera stays where it is.</p></section>` +
    `<section class="tp-sec"><h3>Any date</h3><form class="tp-date" id="tp-date"><input type="datetime-local" id="tp-when" min="1800-01-01T00:00" max="2050-12-31T23:59" aria-label="Date and time, UTC" /><span class="tp-utc">UTC</span><button type="submit" class="btn sm">Go</button></form>` +
    `<p class="tp-note">1800 to 2050. Before our record and in the future: modeled only.</p></section>`;
  el.setAttribute('aria-labelledby', 'tp-title');

  function openTimePanel(anchor) {
    $('tp-when').value = new Date(st.ms).toISOString().slice(0, 16);
    for (const b of el.querySelectorAll('[data-k]'))
      b.setAttribute('aria-current', String(st.event.on && b.dataset.k === st.event.key));
    openPop(el, anchor || $('tl-date'), { side: 'top', align: 'center' });
  }

  /** Start reference event `key` at its flare's time, its own flare drawn, the camera kept. */
  function simulateStorm(key) {
    const f = eventFlare(key);
    const own = drawnFlare(key, st.event.flare) || { flare: st.event.flare, west: st.event.west };
    app.setEvent({ key, ...own });
    if (f) app.setTime(f.ms);
    app.simulateEvent({ rate: 600 });
  }

  el.addEventListener('click', (e) => {
    if (e.target.closest('#tp-x')) closePop();
    const b = e.target.closest('button[data-k]');
    if (!b) return;
    closePop();
    simulateStorm(b.dataset.k);
  });
  $('tp-date').addEventListener('submit', (e) => {
    e.preventDefault();
    const t = parseDate($('tp-when').value);
    if (t == null) {
      $('tp-when').setCustomValidity('A date from 1800 to 2050');
      $('tp-when').reportValidity();
      return;
    }
    closePop();
    app.setTime(t);
  });
  $('tp-when').addEventListener('input', () => $('tp-when').setCustomValidity(''));

  Object.assign(app, { openTimePanel, simulateStorm });
  return { openTimePanel, simulateStorm };
}
