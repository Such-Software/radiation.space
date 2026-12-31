/**
 * The Now card: the measured space weather, the model's dose line and, one click away, Details.
 * On a desktop it is the top of the left column; Details expands it in place. On a phone it is a
 * two-row header (the site's name with Learn and Play, then the weather in one line), and the card with its Details opens as one scrolling sheet under it.
 *
 * Its words and rules are pure functions in model.js (conditions) and derived.js (dose); this file
 * puts them on the page: the static skeleton in index.html is filled from the live summary, the
 * sparklines are drawn by apps/shared/chart/spark.js, and Details charts use the chart component
 * the 3D scene provides once it has loaded (RS_APP 'createChart'), so this first script stays
 * small. Details (details.js) comes with the scene's script too. docs/architecture/overview.md, "The Now card", has the honesty rules.
 */
import {
  headline,
  chips,
  rows,
  ageLine,
  changes,
  sparkSeries,
  sparkAxis,
  utcTime,
  barLine,
  whenText,
  offRows,
  REPLAY_NOTE,
  archiveSources,
  SCALE_NAME,
} from './model.js';
import { term } from '../../../shared/terms/term.js';
import { doseNow, dose2, doseLine, stormText } from './derived.js';
import { gLevel } from '../../../shared/swpc-scales.js';
import { drawSpark } from '../../../shared/chart/spark.js';
import { levelColor, COMPONENTS } from '../../../shared/palette.js';
import { PHONE } from './media.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

/** Sparkline colors: each quantity in the color of the population it belongs to in the 3D view. */
const SPARK_COLOR = {
  protons: COMPONENTS.sep.color,
  xrays: COMPONENTS.flare.color,
  speed: COMPONENTS.solar_wind.color,
  bz: '#8fd0ff',
};
const TERM = { R: 'rscale', S: 'sscale', G: 'gscale' };
/** A scale level's text and mark: a dot, then "R0 none" with the scale explained on tap. */
const level = (c, word = true) =>
  `<span class="sc l${c.level == null ? 'x' : c.level}"${c.level > 0 ? ` style="--lv:${levelColor(c.level)}"` : ''}>` +
  `${c.level == null ? (word ? 'unknown' : '') : term(TERM[c.k], c.k + c.level) + (word ? ` ${esc(c.word.toLowerCase())}` : '')}</span>`;
const SPARK_W = 84;
const SPARK_H = 22;
/** A wider gap than two buckets is drawn as a gap. */
const GAP_MS = 2 * 1800e3 + 1;

const phoneQuery = matchMedia(PHONE);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)');

/** Mount the card on the page and keep it current. */
export function mountNow(rs) {
  const card = $('nowcard');
  if (!card) return null;
  // The one-file offline copy has no wiki link in its head and no live directory beside it.
  const offlineCopy = !document.querySelector('meta[name="radiation-space-wiki"]');
  const state = { summary: null, status: 'pending', open: false, sheet: false, prevLv: null, values: {} };
  // Details is not part of the first paint: it comes with the scene's script (main.js), and until
  // then an opened card waits for it.
  let details = { open() {}, render() {}, full: null };
  rs.when('mountDetails', (mount) => {
    details = mount(rs, state);
    details.onFull(() => render());
    if (state.open || state.sheet) details.open();
  });

  // ---------------------------------------------------------------- rendering
  function render() {
    const c = state.cond;
    const off = c && c.mode !== 'live' ? c.mode : '';
    if (card.dataset.mode !== (off || 'live')) {
      card.dataset.mode = off || 'live';
      $('now-off').hidden = off !== 'modeled';
      if (!off) {
        $('now-title').textContent = 'Space weather now';
        $('now-bar-title').textContent = 'Space weather:';
        $('now-src').innerHTML = `Last 24 hours · ${term('noaa', 'NOAA')}`;
        $('now-replay').hidden = true;
      }
    }
    if (off) return renderOff(c);
    const now = Date.now();
    const s = state.summary;
    if (offlineCopy && !s) {
      card.dataset.state = 'offline-copy';
      $('now-head').textContent = 'Offline copy';
      $('now-line').textContent = 'Live data are not part of this offline copy.';
      rs.emit('late', 'offline copy');
      $('now-bar-head').textContent = 'offline copy';
      $('now-age').textContent = '';
      return;
    }
    if (!s) {
      const failed = state.status === 'offline' || state.status === 'absent';
      card.dataset.state = failed ? 'unavailable' : 'loading';
      if (failed) {
        rs.emit('late', 'the live feed did not answer');
        $('now-head').textContent = 'No live data';
        $('now-line').textContent = 'The live feed did not answer. Trying again every minute.';
        $('now-bar-head').textContent = 'no live data';
      }
      return;
    }
    card.dataset.state = 'live';
    const list = rows(s, now);
    // The timeline's Live chip says when the present is not current (now/timeline.js).
    const late = list.filter((r) => r.stale);
    rs.emit(
      'late',
      late.length ? late.map((r) => `${r.label} ${r.missing ? 'no data' : r.age}`).join(', ') : '',
    );
    const hl = paint(s, now, list, s.spark, ageLine(s, now, { offline: state.status === 'offline' }));
    renderDose(hl);
    announce(hl.levels);
    if (state.open || state.sheet) details.render();
  }

  /**
   * Off live (live-ux 7.6): recorded, the card shows each feed as this site recorded it at the
   * clock's time, with the reason a feed has no value; modeled, it collapses to one line and Go live.
   */
  function renderOff(c) {
    card.dataset.state = c.mode;
    const when = whenText(c.t);
    if (c.mode === 'modeled') {
      card.dataset.level = '0';
      $('now-title').textContent = 'No measurements for this time';
      $('now-age').textContent = '○ Modeled';
      $('now-age').dataset.tone = 'modeled';
      // why: before every feed's record (each starts on its own day, so no date is named here;
      // the time panel shows them), in the future, or a gap
      const first = Object.values(c.first || {})
        .filter(Boolean)
        .sort()[0];
      const why =
        c.t > Date.now()
          ? 'is in the future'
          : first && c.t < Date.parse(`${first}T00:00:00Z`)
            ? 'is before this site recorded any feed'
            : first
              ? 'falls in a gap of every feed this site records'
              : 'has no record on this site';
      $('now-off-text').textContent = `${when} ${why}. The 3D view shows the model alone.`;
      $('now-bar-title').textContent = '○ Modeled:';
      $('now-bar-head').textContent = 'no measurements';
      $('now-bar-chips').innerHTML = '';
      card.classList.remove('storm');
      if (state.open || state.sheet) details.render();
      return;
    }
    $('now-title').textContent = `Space weather at ${when}`;
    $('now-bar-title').textContent = '◐ Recorded:';
    const hl = paint(c.summary, c.t, offRows(c), c.spark, { text: '◐ Recorded', tone: 'recorded' });
    $('now-src').textContent = c.archival
      ? `Archival · ${archiveSources(c.backfilled)}`
      : 'Recorded by this site · NOAA SWPC';
    renderDose(hl, c);
    const note = hl.levels.S > 0;
    $('now-replay').hidden = !note;
    if (note) $('now-replay').textContent = REPLAY_NOTE;
    if (state.open || state.sheet) details.render();
  }

  /** The headline, chips, phone header and rows of a summary at time t; returns the headline. */
  function paint(s, now, list, spark, age) {
    const hl = headline(s, now);
    card.dataset.level = String(hl.level);
    card.dataset.scale = hl.scale || '';

    // title line and headline
    $('now-age').textContent = age.text;
    $('now-age').dataset.tone = age.tone;
    $('now-head').textContent = hl.title;
    $('now-line').textContent = hl.line;
    const cs = chips(hl.levels);
    $('now-chips').innerHTML = cs
      .map((c) => `<li data-k="${c.k}">${SCALE_NAME[c.k]} ${level(c)}</li>`)
      .join('');

    // the phone's and tablet's bar: the levels when quiet, the short headline in a storm
    const bar = barLine(s, now);
    $('now-bar-head').textContent = bar ? bar.text : hl.known ? hl.title : 'data late';
    card.classList.toggle('storm', !!bar);
    card.classList.toggle('late', !hl.known);
    $('now-bar-chips').innerHTML =
      bar || !hl.known
        ? ''
        : cs
            .filter((c) => c.level != null)
            .map((c) => level(c, false))
            .join('');

    renderRows(list, spark);
    return hl;
  }

  function renderRows(list, spark) {
    const dl = $('now-rows');
    const units = list.map((r) => r.unit).join();
    if (dl.children.length !== list.length || !dl.querySelector('canvas') || dl.dataset.units !== units) {
      dl.dataset.units = units;
      dl.innerHTML = list
        .map(
          (r) =>
            `<div class="nc-row" data-id="${r.id}"><dt><button type="button" aria-label="Plot ${esc(r.label)}">${esc(r.label)}<span class="nc-late"></span></button></dt>` +
            `<dd>${r.pre ? `<span class="u">${term(r.terms.pre, r.pre)}</span> ` : ''}<span class="v"></span>` +
            `${r.unit ? ` <span class="u">${r.terms?.unit ? term(r.terms.unit, r.unit) : esc(r.unit)}</span>` : ''}</dd>` +
            `<canvas width="${SPARK_W}" height="${SPARK_H}" aria-hidden="true"></canvas></div>`,
        )
        .join('');
    }
    for (const r of list) {
      const row = dl.querySelector(`[data-id="${r.id}"]`);
      row.classList.toggle('stale', r.stale);
      row.classList.toggle('norec', !!r.note);
      row.querySelector('.nc-late').textContent = r.stale && !r.note ? (r.missing ? 'no data' : r.age) : '';
      const v = row.querySelector('.v');
      if (r.note) {
        v.textContent = r.note;
        row.title = '';
        drawRowSpark(row.querySelector('canvas'), r, null);
        continue;
      }
      if (v.textContent !== r.value) {
        if (state.values[r.id] != null && !reduceMotion.matches) {
          v.classList.remove('chg');
          void v.offsetWidth;
          v.classList.add('chg');
        }
        v.textContent = r.value;
        state.values[r.id] = r.value;
      }
      row.title = r.t
        ? `${r.label}: ${[r.pre, r.value, r.unit].filter(Boolean).join(' ')}, ${utcTime(r.t)}`
        : '';
      drawRowSpark(row.querySelector('canvas'), r, spark);
    }
  }

  function drawRowSpark(canvas, r, spark) {
    const ser = sparkSeries(spark, r.id);
    const ctx = canvas.getContext && canvas.getContext('2d');
    if (!ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== SPARK_W * dpr) {
      canvas.width = SPARK_W * dpr;
      canvas.height = SPARK_H * dpr;
    }
    if (!ser || !ser.y.some((v) => Number.isFinite(v))) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      return;
    }
    const ax = sparkAxis(r.id, ser.y);
    const color = r.id === 'kp' ? null : r.level > 0 ? levelColor(r.level) : SPARK_COLOR[r.id];
    drawSpark(ctx, {
      width: SPARK_W,
      height: SPARK_H,
      dpr,
      pad: 2,
      x: { type: 'time', domain: [ser.t0, ser.t1] },
      y: { type: ax.type, domain: ax.domain },
      series: [
        r.id === 'kp'
          ? {
              id: 'kp',
              x: ser.x,
              y: ser.y,
              mark: 'bars',
              barWidth: ser.step,
              colorFor: (v) => levelColor(gLevel(v)),
            }
          : { id: r.id, x: ser.x, y: ser.y, color, width: 1.4 },
      ],
      refLines: ax.ref != null ? [{ y: ax.ref, series: r.id, color: '#7d7b75' }] : [],
      gapMs: r.id === 'kp' ? null : GAP_MS,
    });
  }

  /**
   * The dose line: live, the server's dose now; off live (`c`, the conditions at the clock's
   * time), the dose the server computed for that moment (its history, live/dosehistory.js).
   */
  function renderDose(hl, c = null) {
    const sLevel = hl.levels.S || 0;
    const d = !c
      ? doseNow({ summary: state.summary, full: details.full, now: Date.now(), sLevel })
      : c.dose
        ? doseNow({ summary: { derived: c.dose }, full: null, now: c.t, sLevel })
        : { ok: false, reason: c.doseLoading ? 'loading' : 'absent' };
    state.dose = d;
    const body = $('now-dose-body');
    $('now-dose').classList.toggle('off', !d.ok);
    if (!d.ok) {
      body.innerHTML = `<p class="nc-na">${
        !c
          ? 'Dose model unavailable'
          : c.doseLoading
            ? 'Loading the dose for this time'
            : 'No dose computed for this time'
      }</p>`;
      return;
    }
    const lines = d.places.map((p) => ({ p, line: doseLine(p) }));
    const leads = lines.some(({ line }) => line.kind === 'storm');
    const storm = stormText(d.storm, c ? 'Storm protons then' : undefined, leads);
    // The likely range, not the model's single value, which Details keeps: one number from a model
    // good to these factors would read as a measurement.
    body.innerHTML =
      lines
        .map(({ p, line }) => {
          const r = p.range && p.range.mSv;
          const lead = line.kind === 'storm';
          const v = lead
            ? `<b>${dose2(line.total)}</b>`
            : r
              ? `<span class="nc-dl">likely</span> <b>${dose2(r[0])}–${dose2(r[1])}</b>`
              : `<b>${dose2(p.mSv_day)}</b>`;
          const tip = `${lead ? 'Quiet model' : 'Model'} ${dose2(p.mSv_day)} mSv/day${r ? `, likely ${dose2(r[0])} to ${dose2(r[1])}` : ''}`;
          return `<div class="nc-drow${lead ? ' storm' : ''}" title="${esc(tip)}"><span>${esc(p.name)}</span><span class="nc-dv">${v} ${term('sv', 'mSv')}/day${lead ? `<span class="nc-times">${line.times} quiet</span>` : ''}</span></div>`;
        })
        .join('') + (storm ? `<p class="nc-storm">${esc(storm)}</p>` : '');
  }

  /** One polite announcement per scale change, and its chip glows for two seconds. */
  function announce(lv) {
    const list = changes(state.prevLv, lv);
    state.prevLv = { S: lv.S, G: lv.G, R: lv.R };
    if (!list.length) return;
    $('now-announce').textContent = list.map((c) => c.text).join('. ') + '.';
    for (const c of list) {
      const el = $('now-chips').querySelector(`[data-k="${c.k}"] .sc`);
      if (!el) continue;
      el.classList.add('glow');
      setTimeout(() => el.classList.remove('glow'), 2000);
    }
  }

  // ---------------------------------------------------------------- opening and closing
  function setOpen(open, { focus = false, at = null } = {}) {
    if (phoneQuery.matches) return setSheet(open, { at });
    if (!open) rs.emit('weather-field', null);
    state.open = open;
    card.classList.toggle('open', open);
    document.body.classList.toggle('now-open', open);
    $('now-details').hidden = !open;
    $('now-open').setAttribute('aria-expanded', String(open));
    if (open) {
      rs.emit('now-open', true);
      details.open();
      if (at) requestAnimationFrame(() => scrollToSection(at));
      else $('now-sheet').scrollTop = 0;
      if (focus) $('now-close').focus({ preventScroll: true });
    } else if (focus) $('now-open').focus({ preventScroll: true });
  }

  function setSheet(open, { at = null } = {}) {
    if (state.sheet === open) {
      if (open && at) scrollToSection(at);
      return;
    }
    if (!open) rs.emit('weather-field', null);
    state.sheet = open;
    card.classList.toggle('sheet', open);
    document.body.classList.toggle('now-sheet', open);
    $('now-bar').setAttribute('aria-expanded', String(open));
    $('now-details').hidden = !open;
    if (open) {
      rs.emit('sheet', 'now');
      details.open();
      $('now-sheet').scrollTop = 0;
      if (at) requestAnimationFrame(() => scrollToSection(at));
    }
  }

  function scrollToSection(id) {
    const el = $(id);
    const box = $('now-sheet');
    if (!el || !box) return;
    const top = el.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    const sticky = phoneQuery.matches ? 0 : $('now-details').offsetTop - 8;
    box.scrollTo({ top: Math.max(0, top - Math.min(sticky, 120) - 8), behavior: 'auto' });
  }

  const isOpen = () => (phoneQuery.matches ? state.sheet : state.open);
  /** Close what is open; true when something was. Focus goes back to Details unless told not to. */
  function close({ focus = true } = {}) {
    if (!isOpen()) return false;
    setOpen(false, { focus: focus && !phoneQuery.matches });
    return true;
  }

  $('now-open').addEventListener('click', (e) => {
    e.stopPropagation();
    setOpen(!isOpen());
  });
  $('now-rows').addEventListener('click', (e) => {
    const row = e.target.closest('.nc-row[data-id]');
    if (!row) return;
    e.stopPropagation();
    const key = row.dataset.id;
    const picker = $('nd-choice');
    picker.value = { speed: 'wind', bz: 'mag' }[key] || key;
    if (!picker.value) picker.value = 'protons';
    if (!isOpen()) setOpen(true);
    else details.render();
    picker.focus({ preventScroll: true });
    scrollToSection('nd-meas-h');
  });
  $('now-why').addEventListener('click', (e) => {
    e.stopPropagation();
    $('nd-model-sec').open = true;
    setOpen(true, { at: 'nd-model' });
  });
  $('now-close').addEventListener('click', () => setOpen(false, { focus: true }));
  // the phone's header, and the pill a desktop shows in place of the card while Layers is open
  // (it gives the column back to the card) or in a short window
  $('now-bar').addEventListener('click', () => {
    if (phoneQuery.matches) setSheet(!state.sheet);
    else if (document.body.dataset.left) rs.actions.layers?.(false);
    else setOpen(!state.open, { focus: true });
  });
  $('nd-adjust-btn').addEventListener('click', () => {
    const open = $('nd-adjust').hidden;
    $('nd-adjust').hidden = !open;
    $('nd-adjust-btn').setAttribute('aria-expanded', String(open));
  });
  // The card body is one target: a click anywhere on it, outside its own controls, opens Details.
  card.querySelector('.nc-main').addEventListener('click', (e) => {
    if (phoneQuery.matches || state.open) return;
    if (e.target.closest('button, a, input, select')) return;
    setOpen(true);
  });
  // A phone sheet closes with a swipe down on its handle or its top, or when another sheet opens.
  swipeToClose($('now-grab'), () => setSheet(false));
  rs.on('sheet', (name) => {
    if (name !== 'now' && state.sheet) setSheet(false);
  });
  phoneQuery.addEventListener('change', () => {
    if (state.sheet) setSheet(false);
    if (state.open) setOpen(false);
  });

  Object.assign(rs.actions, {
    now: () => setOpen(!isOpen(), { focus: true }),
    closeNow: close,
    /** Open or close Details (a phone's Now sheet), as a link asks (u=now). */
    setNow: (on) => {
      if (!!on !== isOpen()) setOpen(!!on);
    },
  });

  // ---------------------------------------------------------------- data
  rs.live.subscribe((s) => {
    state.summary = s;
    render();
  });
  rs.live.onStatus((st) => {
    state.status = st;
    render();
  });
  // the conditions at the clock's time, from the scene (live/conditions.js): off live the card
  // shows what was recorded then
  rs.on('conditions', (c) => {
    state.cond = c;
    render();
  });
  $('now-golive').addEventListener('click', (e) => {
    e.stopPropagation();
    rs.actions.goLive?.();
  });
  rs.on('inputs', () => {
    if (state.open || state.sheet) details.render();
  });
  setInterval(render, 30e3);
  render();
  return { render, setOpen, close, state };
}

/** Swipe down on `el` (a sheet's handle) calls done(). */
function swipeToClose(el, done) {
  if (!el) return;
  let y0 = null;
  el.addEventListener('pointerdown', (e) => {
    y0 = e.clientY;
    el.setPointerCapture?.(e.pointerId);
  });
  el.addEventListener('pointerup', (e) => {
    if (y0 == null) return;
    const dy = e.clientY - y0;
    y0 = null;
    if (dy > 40 || Math.abs(dy) < 6) done();
  });
  el.addEventListener('pointercancel', () => (y0 = null));
}
