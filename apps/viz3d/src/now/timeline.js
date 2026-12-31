/**
 * The timeline: the one place time lives (live-ux 7). One row at the bottom of the view: the mode
 * (Live, or Go live and Recorded or Modeled), the date and time (it opens the time panel), play
 * and pause, and the speed with its menu. Above it, while a simulated event runs, its chip: the
 * event and its T+ clock, a popover with the event's flare and the controls to draw another, and
 * Stop.
 *
 * The mode is derived, never stored: Live while the clock is the present, or paused inside the
 * live window (time.js); Recorded where at the clock's time one feed has a sample within its
 * staleMin (live/conditions.js, from the series client); Modeled anywhere else, before the record,
 * in a gap of every feed and in the future. While the series is still loading the files for that
 * time, modeOf judges from each feed's first and last day in the archive index.
 */
import { say } from '../words.js';
import { term } from '../../../shared/terms/term.js';
import * as SR from '../../../../model/index.js';
import { RATES, rateLabel } from '../time.js';
import { FLARES } from '../state/registry.js';
import { hms } from '../format.js';
import { esc } from '../ui.js';
import { eventFlare, drawnFlare, flareStatus, siteText, eventDate, eventName } from '../flares.js';
import { openPop, closePop, isPopOpen, reflowPop } from './pop.js';
import { rsApp } from './rsapp.js';

/** The feeds whose record makes a time Recorded (live-ux 7.1). */
export const RECORD_FEEDS = Object.freeze(['protons', 'xrays', 'kp', 'wind', 'mag']);
const DAY = 86400e3;

/**
 * The clock's mode: 'live', 'recorded' or 'modeled'. `index` is the archive index
 * (live/archive/index.json) or null; a time is recorded when one of RECORD_FEEDS covers its day
 * and it is not in the future. Pure.
 */
export function modeOf({ live, ms }, index, now) {
  if (live) return 'live';
  if (!index || !index.feeds || ms > now) return 'modeled';
  for (const id of RECORD_FEEDS) {
    const f = index.feeds[id];
    if (!f || !f.first || !f.last) continue;
    if (ms >= Date.parse(f.first + 'T00:00:00Z') && ms < Date.parse(f.last + 'T00:00:00Z') + DAY)
      return 'recorded';
  }
  return 'modeled';
}

/** The words of each mode. */
export const MODE_TEXT = Object.freeze({ live: 'Live', recorded: 'Recorded', modeled: 'Modeled' });
/** The Live chip while the present is not current: a headline feed past its valid_until. */
export const LATE_TEXT = 'Live · data late';
/** The chip in the one-file offline copy, which has no live data at all. */
export const OFFLINE_TEXT = 'Present';

const WD = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MO = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n) => String(n).padStart(2, '0');
/**
 * The timeline's date: "Sun 22 Nov 2026 · 18:31:05 UTC", seconds only at real time and 10×
 * (faster they are a blur), the weekday only where there is room (`short` drops it and the year).
 */
export function clockText(ms, { seconds = true, short = false, timeOnly = false } = {}) {
  const d = new Date(ms);
  const day = `${d.getUTCDate()} ${MO[d.getUTCMonth()]}${short ? '' : ' ' + d.getUTCFullYear()}`;
  const time = `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}${seconds ? ':' + p2(d.getUTCSeconds()) : ''}`;
  if (timeOnly) return `${time} UTC`;
  return short ? `${day} ${time} UTC` : `${WD[d.getUTCDay()]} ${day} · ${time} UTC`;
}

const ICON = {
  pause:
    '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><rect x="3.5" y="3" width="3" height="10" rx="1"/><rect x="9.5" y="3" width="3" height="10" rx="1"/></svg>',
  play: '<svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true"><path d="M5 3.2v9.6a.6.6 0 0 0 .9.5l7.6-4.8a.6.6 0 0 0 0-1L5.9 2.7a.6.6 0 0 0-.9.5z"/></svg>',
};

/** Install the timeline on the app: publishes syncBar; its update(F) runs with the scale line. */
export function installTimeline(app) {
  const { st, $ } = app;
  const rs = rsApp();
  let dockWidth = 0;
  let index = null;
  let indexAsked = false;
  let mode = 'live';

  // ------------------------------------------------------------ the row
  $('tl-go').onclick = () => app.goLive();
  $('tl-play').onclick = () => app.togglePlay();
  $('tl-date').onclick = () => app.openTimePanel?.($('tl-date'));
  $('tl-up').onclick = () => app.openTimePanel?.($('tl-up'));

  // ------------------------------------------------------------ the speed menu
  const speed = $('speedmenu');
  speed.innerHTML =
    `<div class="pm-h">Clock speed</div>` +
    RATES.map(
      (r) =>
        `<button type="button" role="menuitemradio" aria-checked="false" data-r="${r}">${rateLabel(r)}${r === 1 ? '<span class="pm-sub">real time</span>' : ''}</button>`,
    ).join('') +
    `<p class="pm-note">The planets, the spacecraft and solar-event particles move with the clock; steady populations always move at display speed. <kbd>,</kbd> <kbd>.</kbd> step it.</p>`;
  $('tl-speed').onclick = () => {
    syncSpeed();
    if (openPop(speed, $('tl-speed'), { side: 'top', align: 'center' }))
      speed.querySelector('[aria-checked="true"]')?.focus();
  };
  speed.onclick = (e) => {
    const b = e.target.closest('button[data-r]');
    if (!b) return;
    app.setRate(+b.dataset.r);
    if (!st.playing) app.setPlaying(true);
    closePop();
    $('tl-speed').focus();
  };
  speed.onkeydown = (e) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const items = [...speed.querySelectorAll('button')];
    const i = items.indexOf(document.activeElement);
    items[(i + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length].focus();
    e.preventDefault();
  };
  function syncSpeed() {
    speed
      .querySelectorAll('button[data-r]')
      .forEach((b) => b.setAttribute('aria-checked', String(+b.dataset.r === st.rate)));
  }

  // ------------------------------------------------------------ the simulated event's chip
  const chip = $('evchip');
  const pop = $('evpop');
  $('ev-open').onclick = () => {
    renderEvent();
    openPop(pop, $('ev-open'), { side: 'top', align: 'center' });
  };
  $('ev-x').onclick = () => {
    app.stopEvent();
    closePop();
  };
  pop.addEventListener('click', (e) => {
    const b = e.target.closest('button[data-act]');
    if (!b) return;
    if (b.dataset.act === 'sun') {
      closePop();
      app.flyTo('sun', { dist: 2.4, az: 285, el: 55 });
    } else if (b.dataset.act === 'stop') {
      closePop();
      app.stopEvent();
    } else if (b.dataset.act === 'own') {
      const own = drawnFlare(st.event.key);
      if (own) {
        app.setEvent({ key: st.event.key, ...own });
        app.startEvent(st.event.t0);
        renderEvent();
      }
    }
  });
  pop.addEventListener('change', (e) => {
    if (e.target.id === 'ev-flare') {
      app.setEvent({ ...st.event, flare: e.target.value });
      app.startEvent(st.event.t0);
      renderEvent();
    }
  });
  pop.addEventListener('input', (e) => {
    if (e.target.id !== 'ev-west') return;
    const west = +e.target.value;
    app.setEvent({ ...st.event, west });
    // the site is fixed when the event starts: start it again where it was
    app.startEvent(st.event.t0);
    pop.querySelector('#ev-westv').textContent = siteText(west);
    renderFlareNote();
  });
  function renderEvent() {
    const ev = st.event;
    const E = SR.EVENTS[ev.key];
    const own = eventFlare(ev.key);
    pop.innerHTML =
      `<div class="pm-h">Simulated solar event</div>` +
      `<p class="ev-name">${say(eventName(E.label))}</p>` +
      `<p class="ev-what">Protons with this event's measured spectrum at its ${E.peak ? 'peak' : 'average'}, released by a flare on the simulation clock. A model of the event, not a recording of it.</p>` +
      `<div class="ev-flare"><div class="ev-own">${
        own
          ? `Its flare, as NOAA recorded it: <b>${own.class ? esc(own.class) : 'no GOES class'}</b> at <b>${esc(own.site)}</b>, ${esc(clockText(own.ms, { seconds: false }).replace(/^\w+ /, ''))}`
          : 'No recorded flare for this event.'
      }</div>` +
      `<div class="ev-ctl"><label>Flare drawn<select id="ev-flare">${FLARES.map((f) => `<option${f === ev.flare ? ' selected' : ''}>${f}</option>`).join('')}</select></label>` +
      `<label class="ev-site"><span>Site <span class="val" id="ev-westv">${siteText(ev.west)}</span></span><input type="range" id="ev-west" min="-90" max="90" step="1" value="${ev.west}" aria-label="Flare longitude, east (negative) or west of the central meridian"></label></div>` +
      `<p class="ev-note" id="ev-note"></p></div>` +
      `<div class="pm-acts"><button type="button" class="btn sm" data-act="sun">Watch from the Sun</button><button type="button" class="btn sm" data-act="stop">Stop</button></div>`;
    renderFlareNote();
    reflowPop();
  }
  function renderFlareNote() {
    const note = pop.querySelector('#ev-note');
    if (!note) return;
    const s = flareStatus(st.event);
    note.innerHTML = s.recorded
      ? `<span class="tag ok">as recorded</span> The flare is drawn as this event's own (nearest class the model has).`
      : `<span class="tag">illustrative</span> Illustrative flare: ${esc(s.text)}.${
          s.own && s.own.class
            ? ` <button type="button" class="lnk" data-act="own">Draw its own</button>`
            : s.own
              ? ' There is no GOES class for this event.'
              : ''
        }`;
  }
  function syncChip() {
    const on = st.event.on;
    if (chip.hidden === on) chip.hidden = !on;
    document.body.classList.toggle('ev-on', on);
    if (!on && isPopOpen(pop)) closePop();
  }

  // ------------------------------------------------------------ syncing
  function syncBar() {
    $('tl-play').innerHTML = st.playing ? ICON.pause : ICON.play;
    $('tl-play').setAttribute('aria-label', st.playing ? 'Pause' : 'Play');
    $('tl-play').dataset.tip = `${st.playing ? 'Pause' : 'Play'} the clock <kbd>Space</kbd>`;
    $('tl-speed').textContent = rateLabel(st.rate);
    syncSpeed();
    syncMode();
    syncChip();
    drawClock(true);
  }
  function syncMode() {
    if (!st.live && !indexAsked) {
      indexAsked = true;
      rs.live?.file?.('archive/index.json').then((doc) => {
        index = doc;
        syncMode();
      });
    }
    // the conditions at the clock's time say it per feed; the index's days stand in while they load
    const c = !st.live && app.conditions?.();
    const m = c && !c.loading ? c.mode : modeOf(st, index, Date.now());
    const paused = st.live && !st.playing;
    // The present without current data (rs 'late', from the Now card): which feeds and how old.
    const late = m === 'live' ? rs.last('late') || '' : '';
    const tl = $('timeline');
    if (
      m !== mode ||
      tl.dataset.mode !== m ||
      tl.dataset.paused !== String(paused) ||
      (tl.dataset.late || '') !== late
    ) {
      mode = m;
      tl.dataset.mode = m;
      tl.dataset.paused = String(paused);
      if (late) tl.dataset.late = late;
      else delete tl.dataset.late;
      const offline = late === 'offline copy';
      $('tl-mode').innerHTML =
        `<i aria-hidden="true"></i>${late ? (offline ? OFFLINE_TEXT : LATE_TEXT) : MODE_TEXT[m]}`;
      $('tl-go').hidden = m === 'live';
      $('tl-mode').dataset.tip =
        m === 'live'
          ? offline
            ? 'The present: this offline copy has no live data, so the 3D view shows the model alone'
            : late
              ? `Live, but the data are late: ${late}. The 3D view shows the present; the Now card says what is current.`
              : paused
                ? 'Live, paused. The view stays live for 10 minutes; play returns to the present.'
                : 'Live: the present, in real time, with NOAA space weather every 5 minutes'
          : m === 'recorded'
            ? 'Recorded: this site has measurements for this time'
            : 'Modeled: no measurements for this time, before our record or in the future';
      document.body.dataset.mode = m;
      rs.emit('mode', m);
    }
  }
  let lastClock = '';
  function drawClock(force) {
    const full = clockText(st.ms, { seconds: st.rate <= 10 });
    if (force || full !== lastClock) {
      lastClock = full;
      // Keep the full timestamp accessible even when the clock sits beside the landscape tabs.
      const shown =
        dockWidth >= 700
          ? full
          : clockText(st.ms, {
              seconds: dockWidth >= 420 && st.rate <= 10,
              short: true,
              timeOnly: dockWidth < 420,
            });
      // only the digits change, so the term beside them stays put
      if (!$('tl-clock'))
        $('tl-date').innerHTML = `<span><span id="tl-clock"></span> ${term('utc', 'UTC')}</span>`;
      $('tl-clock').textContent = shown.replace(/ UTC$/, '');
      $('tl-date').setAttribute('aria-label', `${full}. Open the time panel`);
    }
    if (st.event.on) {
      const tau = (st.ms - st.event.t0) / 1000;
      const t = `Simulated · ${eventDate(SR.EVENTS[st.event.key].label)} protons · T${tau < 0 ? '−' : '+'}${hms(Math.abs(tau))}`;
      const el = $('ev-txt');
      if (el.textContent !== t) el.textContent = t;
    }
  }
  /** Every sixth frame: the clock text and the event's T+; the mode about once a second. */
  function update({ tick }) {
    if (tick % 6 === 0) drawClock(false);
    if (tick % 60 === 0) syncMode();
  }
  // What sits above the dock (cards, captions, phone sheets) reads its top edge from --dock-top. The
  // scale line hangs above the dock's own box, so it counts too where it shows.
  const dockTop = () => {
    dockWidth = $('dock').clientWidth;
    drawClock(true);
    const tops = [$('dock'), $('scale')]
      .filter((el) => el && el.getClientRects().length)
      .map((el) => el.getBoundingClientRect().top);
    if (tops.length)
      document.body.style.setProperty('--dock-top', `${Math.round(innerHeight - Math.min(...tops))}px`);
  };
  if (typeof ResizeObserver === 'function') {
    const seen = new ResizeObserver(dockTop);
    for (const el of [$('dock'), $('scale')]) if (el) seen.observe(el);
  }
  addEventListener('resize', dockTop);
  dockTop();

  // The conditions at the clock's time (live/conditions.js) carry the mode per feed.
  rs.on('conditions', () => syncMode());
  rs.on('late', () => syncMode());
  // A new summary or a fresh index can change what the clock time has on record.
  rs.live?.subscribe?.(() => {
    if (!st.live && indexAsked)
      rs.live.file('archive/index.json').then((doc) => {
        if (doc) index = doc;
        syncMode();
      });
  });

  Object.assign(app, { syncBar });
  return { syncBar, update };
}
