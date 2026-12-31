/**
 * The Now card's Details: NOAA's scales and forecast, the measured last 24 hours with charts,
 * what the model uses now (each input measured or assumed, with its basis) and the dose behind
 * the card's line, the Adjust inputs sliders, SWPC's messages and the sources.
 *
 * Off live, Details describes the clock's time instead (live-ux 7.6): the scales and messages as
 * they read then, the 24 hours up to it in the charts, and the dose the server computed for that
 * moment with its inputs (its history, live/dosehistory.js), else the inputs this page's model
 * uses.
 *
 * Details is the one part of the card that reads more than the summary: when it opens it fetches
 * latest/derived.json (the full dose product). Its five charts (chart.md T8) read their rows
 * through the series client and draw with the chart component; the 3D scene provides both when
 * it has loaded (RS_APP 'series' and 'createChart'), and until then their boxes wait empty.
 */
import { freshEntry, headline, utcTime, pfu, signed, whenText, archiveSources } from './model.js';
import {
  doseNow,
  dose2,
  inputRows,
  pageInputRows,
  rangeText,
  kpForProbe,
  flagWords,
  useFlagWords,
} from './derived.js';
import { S, R, G, refLines, classLabels, gLevel } from '../../../shared/swpc-scales.js';
import { kpText } from '../../../shared/kp.js';
import { levelColor, COMPONENTS } from '../../../shared/palette.js';
import { term } from '../../../shared/terms/term.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const WHAT = { R: 'Radio blackout', S: 'Solar radiation storm', G: 'Geomagnetic storm' };
const WORDS = ['none', 'minor', 'moderate', 'strong', 'severe', 'extreme'];
const DAY_MS = 86400e3;
const KP_MS = 3 * 3600e3;

/** A wiki link, on the hosted site only (the offline copy has no wiki beside it). */
function wiki(page, label, anchor = '') {
  const base = document.querySelector('meta[name="radiation-space-wiki"]')?.content;
  return base ? `<a class="wikilink" href="${base}${page}.html${anchor}">${label}</a>` : '';
}

/** "23 Nov" of "2026-11-23". */
const dayText = (ymd) => {
  const d = new Date(`${ymd}T00:00:00Z`);
  return Number.isFinite(d.getTime())
    ? d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' })
    : ymd;
};

/** A column of a series (apps/shared/series range()) by field name, as plain arrays. */
function col(ser, name) {
  const i = ser ? ser.fields.indexOf(name) : -1;
  return { x: ser ? Array.from(ser.t) : [], y: i < 0 ? [] : Array.from(ser.cols[i]) };
}

const finiteMax = (a) => a.reduce((m, v) => (Number.isFinite(v) && v > m ? v : m), -Infinity);
const finiteMin = (a) => a.reduce((m, v) => (Number.isFinite(v) && v > 0 && v < m ? v : m), Infinity);

/** The charts: feed, what to read, and how to draw it (chart.md T8). */
const CHARTS = ['protons', 'xrays', 'kp', 'wind', 'mag'];

/** Mount Details; `state` is the card's (summary, open, sheet, cond). */
export function mountDetails(rs, state) {
  let full = null;
  let loadedFor = null;
  let rowsFor = null;
  let ser = {};
  const fullSubs = new Set();
  const charts = {};
  // the flags' words come with the 3D scene (derived.js useFlagWords)
  rs.when('flags', (f) => {
    useFlagWords(f);
    if (state.open || state.sheet) render();
  });

  /** What Details describes: the present, or the clock's time off live. */
  function view() {
    const c = state.cond;
    if (c && c.mode !== 'live') return { s: c.summary, now: c.t, off: c.mode, c };
    return { s: state.summary, now: Date.now(), off: '', c: null };
  }

  /** Fetch the full dose product once per summary. */
  async function load() {
    const s = state.summary;
    const key = s ? s.generated : 'none';
    if (loadedFor === key) return;
    loadedFor = key;
    // the full dose product exists only where the summary names one
    const d = s && s.derived ? await rs.live.file('latest/derived.json') : null;
    full = d && d.v === 1 ? d : null;
    for (const fn of fullSubs) fn(full);
    render();
  }

  /** The charts' rows: the 24 hours up to t, read again when t moves ten minutes or the summary changes. */
  function loadRows(t) {
    const key = `${Math.floor(t / 600e3)}|${state.summary ? state.summary.generated : ''}`;
    if (rowsFor === key) return;
    rowsFor = key;
    rs.when('series', async (series) => {
      const got = await Promise.all(
        CHARTS.map((f) =>
          series.range(f, t - DAY_MS - (f === 'kp' ? KP_MS : 0), t, { maxPoints: 720 }).catch(() => null),
        ),
      );
      if (rowsFor !== key) return;
      // A feed that failed is read again on the next render, not after ten minutes.
      if (got.includes(null)) rowsFor = null;
      ser = Object.fromEntries(CHARTS.map((f, i) => [f, got[i]]));
      // Every feed failed: say so in each box rather than keep another time's charts.
      if (got.every((g) => g === null))
        for (const k of CHARTS) {
          charts[k]?.chart?.destroy?.();
          charts[k] = null;
          const slot = $(`nd-c-${k}`);
          if (slot) slot.innerHTML = '<p class="nd-none">Could not load the record.</p>';
        }
      drawCharts(t);
    });
  }

  function open() {
    render();
    load();
  }

  $('nd-choice').onchange = render;
  function render() {
    const { s, now, off, c } = view();
    $('nd-choice').hidden = !s;
    $('nd-meas-h').textContent = off ? `Measured, 24 h to ${whenText(now)}` : 'Measured, last 24 h';
    $('nd-model').textContent = off ? 'Model inputs and dose then' : 'Model inputs and dose';
    if (!s) {
      rs.emit('weather-field', null);
      if (off !== 'modeled') return;
      $('nd-scales').innerHTML = '';
      $('nd-forecast').innerHTML = '';
      $('nd-measured').innerHTML = `<p class="nd-none">No measurements for this time.</p>`;
      renderModel(null, now, null, off);
      $('nd-msgs').innerHTML = '<p class="nd-none">None recorded for this time</p>';
      return;
    }
    const hl = headline(s, now);
    renderScales(s, now, hl, off);
    renderMeasured(s, now, off, c);
    renderModel(s, now, hl, off);
    renderMessages(s, c);
    // A replay of an imported storm names the archives it came from; SWPC's own feeds only where
    // this site recorded them.
    const archives = off && c ? archiveSources(c.backfilled) : '';
    const own = off && c && Object.keys(c.backfilled || {}).length < 5;
    $('nd-src').innerHTML = off
      ? `Data: ${archives ? `${esc(archives)}, imported into this site's record${own ? '; NOAA SWPC, as this site recorded it, for the rest' : ''}` : 'NOAA SWPC, as this site recorded it (every 5 min)'}. ${wiki('live-space-weather', 'How this works ›')}`
      : `Data: NOAA SWPC, fetched by this site every 5 min; last update ${esc(utcTime(s.generated))}. ` +
        `${wiki('live-space-weather', 'How this works ›')}`;
  }

  function renderScales(s, now, hl, off) {
    const sc = s.feeds.scales;
    const fresh = freshEntry(s, 'scales', now);
    $('nd-scales').innerHTML = ['R', 'S', 'G']
      .map((k) => {
        const v = hl.levels[k];
        const src = hl.levels.src[k];
        const t = src === 'noaa' ? utcTime(sc.t) : src === 'measured' ? 'from measured' : 'no data';
        return (
          `<tr class="${v == null ? 'stale' : ''}"><th><b class="sc l${v == null ? 'x' : v}"${v > 0 ? ` style="--lv:${levelColor(v)}"` : ''}>${v == null ? '–' : term(`${k.toLowerCase()}scale`, k + v)}</b></th>` +
          `<td>${WHAT[k]}, ${v == null ? 'unknown' : WORDS[v] || ''}</td><td class="t">${esc(t)}</td></tr>`
        );
      })
      .join('');
    const fc = fresh && Array.isArray(sc.forecast) ? sc.forecast : [];
    $('nd-forecast').innerHTML = fc.length
      ? `<table class="nd-tab nd-fct"><caption>NOAA forecast${off ? ' issued then' : ''}, chance of</caption><tr><th></th><th>${term('rscale', 'R1')} to R2</th><th>R3 up</th><th>${term('sscale', 'S1')} up</th><th>${term('gscale', 'G')}</th></tr>` +
        fc
          .map(
            (d) =>
              `<tr><th>${esc(dayText(d.date))}</th><td>${d.r_minor ?? '–'}%</td><td>${d.r_major ?? '–'}%</td>` +
              `<td>${d.s ?? '–'}%</td><td>G${d.g ?? '–'}</td></tr>`,
          )
          .join('') +
        `</table>`
      : '';
  }

  function renderMeasured(s, now, off, c) {
    const p = freshEntry(s, 'protons', now);
    const x = freshEntry(s, 'xrays', now);
    const kp = freshEntry(s, 'kp', now);
    const w = freshEntry(s, 'wind', now);
    const m = freshEntry(s, 'mag', now);
    const late = (id) => {
      if (off) {
        const c = state.cond;
        const f = c.first[id];
        return c.reasons[id] === 'before_first' && f
          ? `not recorded before ${dayText(f)}`
          : 'no record at this time';
      }
      const e = s.feeds[id];
      return e && e.newest ? `late, last ${utcTime(e.newest)}` : 'no data';
    };
    const key = $('nd-choice').value;
    if (state.sheet || state.open) rs.emit('weather-field', { key, bz: m?.bz });
    const box = (k) => (k === key ? `<div class="nd-chart" id="nd-c-${k}"></div>` : '');
    const item = (label, ok, value, t, chart) =>
      !chart
        ? ''
        : `<div class="nd-m${ok ? '' : ' stale'}"><div class="nd-mh"><span>${label}</span><span class="t">${esc(t)}</span></div>` +
          `<div class="nd-mv">${value}</div>${chart}</div>`;
    const kpEnd = kp ? String((+kp.t.slice(11, 13) + 3) % 24).padStart(2, '0') : '';
    const html =
      item(
        `Protons above 10 / 100 ${term('mev', 'MeV')}`,
        !!p,
        p ? `<b>${pfu(p.ge10)}</b> / ${pfu(p.ge100)} ${term('pfu', 'pfu')}` : '–',
        p ? utcTime(p.t) : late('protons'),
        box('protons'),
      ) +
      item(
        `X-rays, wavelength 0.1–0.8 ${term('nm', 'nm')}`,
        !!x,
        x
          ? `<b>${esc(x.class)}</b>${x.peak6h ? `, 6 h peak ${esc(x.peak6h.class)} at ${esc(utcTime(x.peak6h.t))}` : ''}`
          : '–',
        x ? utcTime(x.t) : late('xrays'),
        box('xrays'),
      ) +
      item(
        term('kp', 'Kp'),
        !!kp,
        kp ? `<b>${kpText(kp.kp)}</b> for ${kp.t.slice(11, 13)} to ${kpEnd} UTC` : '–',
        kp ? `G${gLevel(kp.kp)}` : late('kp'),
        box('kp'),
      ) +
      item(
        `Solar wind at ${term('l1', 'L1')}`,
        !!w,
        w
          ? `<b>${Math.round(w.speed)}</b> km/s, ${Number.isFinite(w.density) ? w.density.toFixed(1) : '–'} per cm³, ${Number.isFinite(w.pressure) ? w.pressure.toFixed(2) : '–'} nPa`
          : '–',
        w ? utcTime(w.t) : late('wind'),
        box('wind'),
      ) +
      item(
        `Magnetic field at ${term('l1', 'L1')}`,
        !!m,
        m
          ? `B ${Number.isFinite(m.bt) ? m.bt.toFixed(1) : '–'} nT, ${term('bz', 'Bz')} <b>${signed(m.bz)}</b> ${term('nt', 'nT')}`
          : '–',
        m ? utcTime(m.t) : late('mag'),
        box('mag'),
      ) +
      (c && c.backfilled && (c.backfilled.wind || c.backfilled.mag)
        ? `<p class="nd-note">NASA OMNI: measured at L1 and already time-shifted to the bow-shock nose, so these values are the wind arriving at Earth.</p>`
        : `<p class="nd-note">Measured at L1, about 1.5 million km sunward. This wind reaches Earth some 40 to 80 min later.</p>`);
    const el = $('nd-measured');
    // keep the chart elements: only rebuild when the markup changes
    const keep = Object.fromEntries(
      CHARTS.map((k) => [k, charts[k] && charts[k].el.parentNode ? charts[k].el : null]),
    );
    el.innerHTML = html;
    if (!['wind', 'mag'].includes(key)) el.querySelector('.nd-note')?.remove();
    for (const [k, node] of Object.entries(keep)) {
      const slot = $(`nd-c-${k}`);
      if (node && slot) slot.replaceWith(node);
      else if (charts[k] && !slot) {
        charts[k].chart.destroy?.();
        delete charts[k];
      }
    }
    loadRows(now);
    drawCharts(now);
  }

  /** The five charts, once the chart component and their rows are here. */
  function drawCharts(t1) {
    const live = !view().off;
    const key = $('nd-choice').value;
    if (!ser[key]) {
      const slot = $('nd-c-' + key);
      if (slot && ser[key] === null) slot.innerHTML = '<p class="nd-none">Could not load the record.</p>';
      return;
    }
    rs.when('createChart', (createChart) => {
      const t0 = t1 - DAY_MS;
      const x = { type: 'time', domain: [t0, t1] };
      const make = (k, opts) => {
        if (k !== $('nd-choice').value) return null;
        if (charts[k] && charts[k].el.isConnected) return charts[k].chart;
        // a chart whose box was replaced: let go of it (its ResizeObserver) before a new one
        charts[k]?.chart?.destroy?.();
        const slot = $(`nd-c-${k}`);
        if (!slot) return null;
        slot.innerHTML = '';
        const chart = createChart(slot, { menu: false, zoom: false, height: 155, readout: 'auto', ...opts });
        charts[k] = { chart, el: slot };
        return chart;
      };
      const span = 'last 24 hours';
      if (ser.protons) {
        const a = col(ser.protons, 'ge10');
        const b = col(ser.protons, 'ge100');
        const hi = finiteMax(a.y);
        const lo = Math.min(finiteMin(b.y), finiteMin(a.y));
        make('protons', { legend: 'passive', label: `GOES integral proton flux, ${span}` })?.update({
          x,
          y: { type: 'log', label: 'pfu', domain: [Math.min(0.1, lo / 2), Math.max(100, hi * 3)] },
          series: [
            { id: 'ge10', label: '≥10 MeV', unit: 'pfu', ...a, color: COMPONENTS.sep.color, width: 1.6 },
            { id: 'ge100', label: '≥100 MeV', unit: 'pfu', ...b, color: '#ffc29e', width: 1.2, dash: 'dash' },
          ],
          refLines: refLines(S, 'ge10'),
          now: live ? t1 : null,
          gapMs: ser.protons.gapMs,
        });
      }
      if (ser.xrays) {
        const a = col(ser.xrays, 'long');
        const hi = finiteMax(a.y);
        const lo = finiteMin(a.y);
        make('xrays', { legend: 'none', label: `GOES X-ray flux, 0.1 to 0.8 nm, ${span}` })?.update({
          x,
          y: { type: 'log', label: 'W m⁻²', domain: [Math.min(1e-8, lo / 2), Math.max(1e-4, hi * 3)] },
          series: [
            {
              id: 'long',
              label: '0.1–0.8 nm',
              unit: 'W m⁻²',
              ...a,
              color: COMPONENTS.flare.color,
              width: 1.4,
            },
          ],
          refLines: [...refLines(R, 'long'), ...classLabels('long')],
          now: live ? t1 : null,
          gapMs: ser.xrays.gapMs,
        });
      }
      if (ser.kp) {
        const a = col(ser.kp, 'kp');
        make('kp', { legend: 'none', label: `Planetary K index, ${span}` })?.update({
          x,
          y: { type: 'linear', label: 'Kp', domain: [0, 9] },
          series: [
            {
              id: 'kp',
              label: 'Kp',
              ...a,
              mark: 'bars',
              barWidth: KP_MS,
              colorFor: (v) => levelColor(gLevel(v)),
            },
          ],
          refLines: refLines(G, 'kp'),
          now: live ? t1 : null,
        });
      }
      if (ser.wind) {
        const a = col(ser.wind, 'speed');
        const hi = finiteMax(a.y);
        const lo = finiteMin(a.y);
        make('wind', { legend: 'none', label: `Solar wind speed at L1, ${span}` })?.update({
          x,
          y: {
            type: 'linear',
            label: 'km/s',
            domain: [
              Math.min(250, Math.floor((lo - 30) / 50) * 50),
              Math.max(650, Math.ceil((hi + 30) / 50) * 50),
            ],
          },
          series: [
            {
              id: 'speed',
              label: 'Speed',
              unit: 'km/s',
              ...a,
              color: COMPONENTS.solar_wind.color,
              width: 1.4,
            },
          ],
          now: live ? t1 : null,
          gapMs: ser.wind.gapMs,
        });
      }
      if (ser.mag) {
        const a = col(ser.mag, 'bz_gsm');
        const lim = Math.max(
          10,
          Math.ceil(Math.max(...a.y.filter(Number.isFinite).map(Math.abs), 0) / 5) * 5,
        );
        make('mag', { legend: 'none', label: `Interplanetary field Bz at L1, ${span}` })?.update({
          x,
          y: { type: 'linear', label: 'Bz nT', domain: [-lim, lim] },
          series: [{ id: 'bz', label: 'Bz (GSM)', unit: 'nT', ...a, color: '#8fd0ff', width: 1.3 }],
          refLines: [{ y: 0, series: 'bz', label: '', color: '#4a4f5a' }],
          now: live ? t1 : null,
          gapMs: ser.mag.gapMs,
        });
      }
    });
  }

  function renderModel(s, now, hl, off) {
    const w = s && freshEntry(s, 'wind', now);
    const m = s && freshEntry(s, 'mag', now);
    const wind = { pressure: w ? w.pressure : null, bz: m ? m.bz : null, fresh: !!w };
    const sLevel = (hl && hl.levels.S) || 0;
    // live, the server's dose now; off live, the one it computed for the clock's time (its
    // history), else this page's own inputs are listed
    const c = state.cond;
    const replay = off && c && c.dose ? c.dose : null;
    const d = off
      ? replay
        ? doseNow({ summary: { derived: replay }, full: null, now, sLevel })
        : { ok: false }
      : doseNow({ summary: s, full, now, sLevel });
    const inputs = rs.last('inputs');
    const list = d.ok
      ? inputRows({
          full: d.source === 'full' ? full : null,
          compact: replay || s.derived,
          wind,
          sLevel,
        })
      : pageInputRows(inputs, wind, kpForProbe({ live: !off, summary: s, now }));
    // a basis that only repeats the state or the value is left out
    const basisOf = (r) => {
      const b = r.state === 'assumed' ? r.basis.replace(/^assumed, /, '') : r.basis;
      return b && b !== r.state && b !== r.value ? b : '';
    };
    $('nd-inputs').innerHTML = list
      .map(
        (r) =>
          `<li><span class="k">${esc(r.label)}</span>${r.value ? ` <span class="v">${esc(r.value)}</span>` : ''}` +
          ` <span class="st st-${esc(r.state.replace(/ /g, '-'))}">${esc(r.state)}</span>` +
          (basisOf(r) ? `<span class="b">${esc(basisOf(r))}</span>` : '') +
          `</li>`,
      )
      .join('');
    let html = '';
    if (d.ok) {
      html += d.places
        .map((p) => {
          const label = p.label || p.long;
          const range = rangeText(p);
          return (
            `<p><b>${esc(label)}</b>: ${dose2(p.mSv_day)} ${term('sv', 'mSv')}/day to the organs, 5 ${term('gcm2', 'g/cm²')} inside the body` +
            `${p.mGy_day != null ? `; ${dose2(p.mGy_day)} ${term('gy', 'mGy')}/day absorbed at the wall, where a dosimeter sits` : ''}${range ? `; ${esc(range)}` : ''}.` +
            // the storm's rate, with its wider range: no measurement checks it
            (p.sep && Number.isFinite(p.sep.uSv_h)
              ? ` Storm protons ${replay ? 'then' : 'now'} ${dose2(p.sep.uSv_h)} µSv/h${p.sep.range && p.sep.range.uSv_h ? `, likely ${dose2(p.sep.range.uSv_h[0])} to ${dose2(p.sep.range.uSv_h[1])}` : ''} (model, not checked against a measurement).`
              : '') +
            `</p>`
          );
        })
        .join('');
      html += `<p class="nd-acc">Model; the likely ranges come from its comparisons with dosimeters on the ISS (DOSIS, DOSTEL) and in cruise to Mars (MSL/RAD). ${replay ? `Computed by the server for ${esc(String(d.t).slice(0, 10))} ${esc(utcTime(d.t))}, from the record of that time.` : `Computed at ${esc(utcTime(d.t))}.`} ${wiki('dose', 'Method ›')}</p>`;
      const words = d.flags.map((f) => flagWords(f.code)).filter(Boolean);
      if (words.length)
        html += `<ul class="nd-flags">${words.map((w) => `<li>${esc(w)}</li>`).join('')}</ul>`;
    } else if (off) {
      html += `<p class="nd-acc">${off === 'recorded' && c && c.doseLoading ? 'Loading the dose the server computed for this time.' : 'The server has no dose for this time.'} The inputs above are the ones this page's model uses.</p>`;
    } else {
      html += `<p class="nd-acc">Dose model unavailable: the server's dose for this time has not arrived${d.reason === 'stale' ? ' or is out of date' : ''}. The inputs above are the ones this page's model uses.</p>`;
    }
    $('nd-dose').innerHTML = html;
  }

  function renderMessages(s, c) {
    const al = s.feeds.alerts && Array.isArray(s.feeds.alerts.recent) ? s.feeds.alerts.recent : [];
    $('nd-msgs').innerHTML = al.length
      ? `<ul>${al
          .map(
            (a) =>
              `<li><span class="t">${esc(String(a.t).slice(5, 16).replace('T', ' '))}</span> ${esc(a.headline || a.code || '')}</li>`,
          )
          .join('')}</ul>`
      : c && c.archival
        ? '<p class="nd-none">None in the imported record: SWPC\'s messages were not imported for this storm.</p>'
        : '<p class="nd-none">None</p>';
  }

  return {
    open,
    render,
    get full() {
      return full;
    },
    onFull(fn) {
      fullSubs.add(fn);
    },
  };
}
