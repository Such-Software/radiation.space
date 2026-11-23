/**
 * The Now card's Details: NOAA's scales and forecast, the measured last 24 hours with charts,
 * what the model uses now (each input measured or assumed, with its basis) and the dose behind
 * the card's line, the Adjust inputs sliders, SWPC's messages and the sources.
 *
 * Details is the one part of the card that reads more than the summary: when it opens it fetches
 * latest/derived.json (the full dose product) and the protons, X-ray and Kp windows for its
 * charts, once per summary. The charts use the chart component, which the 3D scene provides when
 * it has loaded (RS_APP 'createChart'); until then their boxes wait empty.
 */
import { freshEntry, headline, utcTime, pfu, signed } from './model.js';
import { doseNow, dose2, inputRows, pageInputRows, rangeText } from './derived.js';
import { S, R, G, refLines, classLabels, gLevel } from '../../../shared/swpc-scales.js';
import { kpText } from '../../../shared/kp.js';
import { levelColor, COMPONENTS } from '../../../shared/palette.js';

const $ = (id) => document.getElementById(id);
const esc = (s) =>
  String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
const WHAT = { R: 'Radio blackout', S: 'Solar radiation storm', G: 'Geomagnetic storm' };
const WORDS = ['none', 'minor', 'moderate', 'strong', 'severe', 'extreme'];
const DAY_MS = 86400e3;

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

/** Columns of a feed document from t0 on: { x, cols: { [name]: number[] } }, NaN for null. */
function columns(doc, names, t0) {
  const x = [];
  const cols = Object.fromEntries(names.map((n) => [n, []]));
  if (!doc || !Array.isArray(doc.rows) || !Array.isArray(doc.fields)) return { x, cols };
  const at = names.map((n) => doc.fields.findIndex((f) => f.name === n) + 1);
  for (const r of doc.rows) {
    const t = Date.parse(r[0]);
    if (!(t >= t0)) continue;
    x.push(t);
    names.forEach((n, k) => {
      const v = at[k] > 0 ? r[at[k]] : null;
      cols[n].push(typeof v === 'number' && Number.isFinite(v) ? v : NaN);
    });
  }
  return { x, cols };
}

const finiteMax = (a) => a.reduce((m, v) => (Number.isFinite(v) && v > m ? v : m), -Infinity);
const finiteMin = (a) => a.reduce((m, v) => (Number.isFinite(v) && v > 0 && v < m ? v : m), Infinity);

/** Mount Details; `state` is the card's (summary, open, sheet). */
export function mountDetails(rs, state) {
  let full = null;
  let docs = {};
  let loadedFor = null;
  const fullSubs = new Set();
  const charts = {};

  /** Fetch the full dose product and the chart windows once per summary. */
  async function load() {
    const s = state.summary;
    const key = s ? s.generated : 'none';
    if (loadedFor === key) return;
    loadedFor = key;
    // the full dose product exists only where the summary names one
    const [d, protons, xrays, kp] = await Promise.all([
      s && s.derived ? rs.live.file('latest/derived.json') : null,
      rs.live.file('latest/protons.json'),
      rs.live.file('latest/xrays.json'),
      rs.live.file('latest/kp.json'),
    ]);
    full = d && d.v === 1 ? d : null;
    docs = { protons, xrays, kp };
    for (const fn of fullSubs) fn(full);
    render();
  }

  function open() {
    render();
    load();
  }

  function render() {
    const s = state.summary;
    if (!s) return;
    const now = Date.now();
    const hl = headline(s, now);
    renderScales(s, now, hl);
    renderMeasured(s, now);
    renderModel(s, now, hl);
    renderMessages(s, now);
    $('nd-src').innerHTML =
      `Data: NOAA SWPC, fetched by this site every 5 min; last update ${esc(utcTime(s.generated))}. ` +
      `pfu: protons cm⁻² s⁻¹ sr⁻¹. ${wiki('live-space-weather', 'How this works ›')}`;
  }

  function renderScales(s, now, hl) {
    const sc = s.feeds.scales;
    const fresh = freshEntry(s, 'scales', now);
    $('nd-scales').innerHTML = ['R', 'S', 'G']
      .map((k) => {
        const v = hl.levels[k];
        const src = hl.levels.src[k];
        const t = src === 'noaa' ? utcTime(sc.t) : src === 'measured' ? 'from measured' : 'no data';
        return (
          `<tr class="${v == null ? 'stale' : ''}"><th><b class="sc l${v == null ? 'x' : v}"${v > 0 ? ` style="--lv:${levelColor(v)}"` : ''}>${k}${v == null ? '?' : v}</b></th>` +
          `<td>${WHAT[k]}, ${v == null ? 'unknown' : WORDS[v] || ''}</td><td class="t">${esc(t)}</td></tr>`
        );
      })
      .join('');
    const fc = fresh && Array.isArray(sc.forecast) ? sc.forecast : [];
    $('nd-forecast').innerHTML = fc.length
      ? `<table class="nd-tab nd-fct"><caption>NOAA forecast, chance of</caption><tr><th></th><th>R1 to R2</th><th>R3+</th><th>S1+</th><th>G</th></tr>` +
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

  function renderMeasured(s, now) {
    const p = freshEntry(s, 'protons', now);
    const x = freshEntry(s, 'xrays', now);
    const kp = freshEntry(s, 'kp', now);
    const w = freshEntry(s, 'wind', now);
    const m = freshEntry(s, 'mag', now);
    const late = (id) => {
      const e = s.feeds[id];
      return e && e.newest ? `late, last ${utcTime(e.newest)}` : 'no data';
    };
    const item = (label, ok, value, t, chart = '') =>
      `<div class="nd-m${ok ? '' : ' stale'}"><div class="nd-mh"><span>${label}</span><span class="t">${esc(t)}</span></div>` +
      `<div class="nd-mv">${value}</div>${chart}</div>`;
    const kpEnd = kp ? String((+kp.t.slice(11, 13) + 3) % 24).padStart(2, '0') : '';
    const html =
      item(
        'Protons ≥10 / ≥100 MeV',
        !!p,
        p ? `<b>${pfu(p.ge10)}</b> / ${pfu(p.ge100)} pfu` : '–',
        p ? utcTime(p.t) : late('protons'),
        '<div class="nd-chart" id="nd-c-protons"></div>',
      ) +
      item(
        'X-rays 0.1–0.8 nm',
        !!x,
        x
          ? `<b>${esc(x.class)}</b>${x.peak6h ? `, 6 h peak ${esc(x.peak6h.class)} at ${esc(utcTime(x.peak6h.t))}` : ''}`
          : '–',
        x ? utcTime(x.t) : late('xrays'),
        '<div class="nd-chart" id="nd-c-xrays"></div>',
      ) +
      item(
        'Kp',
        !!kp,
        kp ? `<b>${kpText(kp.kp)}</b> for ${kp.t.slice(11, 13)} to ${kpEnd} UTC` : '–',
        kp ? `G${gLevel(kp.kp)}` : late('kp'),
        '<div class="nd-chart" id="nd-c-kp"></div>',
      ) +
      item(
        'Solar wind at L1',
        !!w,
        w
          ? `<b>${Math.round(w.speed)}</b> km/s, ${Number.isFinite(w.density) ? w.density.toFixed(1) : '–'} cm⁻³, ${Number.isFinite(w.pressure) ? w.pressure.toFixed(2) : '–'} nPa`
          : '–',
        w ? utcTime(w.t) : late('wind'),
      ) +
      item(
        'Field at L1',
        !!m,
        m ? `B ${Number.isFinite(m.bt) ? m.bt.toFixed(1) : '–'} nT, Bz <b>${signed(m.bz)}</b> nT` : '–',
        m ? utcTime(m.t) : late('mag'),
      ) +
      `<p class="nd-note">Measured at L1, about 1.5 million km sunward. This wind reaches Earth some 40 to 80 min later.</p>`;
    const box = $('nd-measured');
    // keep the chart elements: only rebuild when the markup changes
    const keep = Object.fromEntries(
      ['protons', 'xrays', 'kp'].map((k) => [k, charts[k] && charts[k].el.parentNode ? charts[k].el : null]),
    );
    box.innerHTML = html;
    for (const [k, el] of Object.entries(keep)) {
      const slot = $(`nd-c-${k}`);
      if (el && slot) slot.replaceWith(el);
    }
    drawCharts(now);
  }

  /** The three charts, once the chart component and their data are here. */
  function drawCharts(now) {
    if (!docs.protons && !docs.xrays && !docs.kp) return;
    rs.when('createChart', (createChart) => {
      const t0 = now - DAY_MS;
      const make = (k, opts) => {
        if (charts[k] && charts[k].el.isConnected) return charts[k].chart;
        const slot = $(`nd-c-${k}`);
        if (!slot) return null;
        slot.innerHTML = '';
        const chart = createChart(slot, { menu: false, zoom: false, height: 112, readout: 'auto', ...opts });
        charts[k] = { chart, el: slot };
        return chart;
      };
      if (docs.protons) {
        const { x, cols } = columns(docs.protons, ['ge10', 'ge100'], t0);
        const hi = finiteMax(cols.ge10);
        const lo = Math.min(finiteMin(cols.ge100), finiteMin(cols.ge10));
        make('protons', { legend: 'passive', label: 'GOES integral proton flux, last 24 hours' })?.update({
          x: { type: 'time', domain: [t0, now] },
          y: { type: 'log', label: 'pfu', domain: [Math.min(0.1, lo / 2), Math.max(100, hi * 3)] },
          series: [
            {
              id: 'ge10',
              label: '≥10 MeV',
              unit: 'pfu',
              x,
              y: cols.ge10,
              color: COMPONENTS.sep.color,
              width: 1.6,
            },
            {
              id: 'ge100',
              label: '≥100 MeV',
              unit: 'pfu',
              x,
              y: cols.ge100,
              color: '#ffc29e',
              width: 1.2,
              dash: 'dash',
            },
          ],
          refLines: refLines(S, 'ge10'),
          now,
          gapMs: 15 * 60e3,
        });
      }
      if (docs.xrays) {
        const { x, cols } = columns(docs.xrays, ['long'], t0);
        const hi = finiteMax(cols.long);
        const lo = finiteMin(cols.long);
        make('xrays', { legend: 'none', label: 'GOES X-ray flux, 0.1 to 0.8 nm, last 24 hours' })?.update({
          x: { type: 'time', domain: [t0, now] },
          y: { type: 'log', label: 'W m⁻²', domain: [Math.min(1e-8, lo / 2), Math.max(1e-4, hi * 3)] },
          series: [
            {
              id: 'long',
              label: '0.1–0.8 nm',
              unit: 'W m⁻²',
              x,
              y: cols.long,
              color: COMPONENTS.flare.color,
              width: 1.4,
            },
          ],
          refLines: [...refLines(R, 'long'), ...classLabels('long')],
          now,
          gapMs: 5 * 60e3,
        });
      }
      if (docs.kp) {
        const { x, cols } = columns(docs.kp, ['kp'], t0 - 3 * 3600e3);
        make('kp', { legend: 'none', label: 'Planetary K index, last 24 hours' })?.update({
          x: { type: 'time', domain: [t0, now] },
          y: { type: 'linear', label: 'Kp', domain: [0, 9] },
          series: [
            {
              id: 'kp',
              label: 'Kp',
              x,
              y: cols.kp,
              mark: 'bars',
              barWidth: 3 * 3600e3,
              colorFor: (v) => levelColor(gLevel(v)),
            },
          ],
          refLines: refLines(G, 'kp'),
          now,
        });
      }
    });
  }

  function renderModel(s, now, hl) {
    const w = freshEntry(s, 'wind', now);
    const m = freshEntry(s, 'mag', now);
    const wind = { pressure: w ? w.pressure : null, bz: m ? m.bz : null, fresh: !!w };
    const d = doseNow({ summary: s, full, now, sLevel: hl.levels.S || 0 });
    const inputs = rs.last('inputs');
    const list = d.ok
      ? inputRows({
          full: d.source === 'full' ? full : null,
          compact: s.derived,
          wind,
          sLevel: hl.levels.S || 0,
        })
      : pageInputRows(inputs, wind);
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
            `<p><b>${esc(label)}</b>: ${dose2(p.mSv_day)} mSv/day to the organs` +
            `${p.mGy_day != null ? `, ${dose2(p.mGy_day)} mGy/day absorbed` : ''}${range ? `; ${esc(range)}` : ''}.</p>`
          );
        })
        .join('');
      html += `<p class="nd-acc">Model, accurate to a factor of 2 to 3; computed at ${esc(utcTime(d.t))}. ${wiki('dose', 'Method ›')}</p>`;
      if (d.flags.length)
        html += `<ul class="nd-flags">${d.flags.map((f) => `<li>${esc(f.text)}</li>`).join('')}</ul>`;
    } else {
      html += `<p class="nd-acc">Dose model unavailable: the server's dose for this time has not arrived${d.reason === 'stale' ? ' or is out of date' : ''}. The inputs above are the ones this page's model uses.</p>`;
    }
    $('nd-dose').innerHTML = html;
  }

  function renderMessages(s) {
    const al = s.feeds.alerts && Array.isArray(s.feeds.alerts.recent) ? s.feeds.alerts.recent : [];
    $('nd-msgs').innerHTML = al.length
      ? `<ul>${al
          .map(
            (a) =>
              `<li><span class="t">${esc(String(a.t).slice(5, 16).replace('T', ' '))}</span> ${esc(a.headline || a.code || '')}</li>`,
          )
          .join('')}</ul>`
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
