/**
 * Live conditions in the 3D view: going live, leaving live, the magnetopause following the solar
 * wind measured at L1, and the space weather strip under the clock with its details panel. The
 * data come from this site's own /live/ directory (live.js).
 */
import { createLive, fresh, ago } from '../live.js';
import { esc, wikiLink } from '../ui.js';
import { fmtFlux, signed, hhmm } from '../format.js';
import { kpText } from '../../../shared/kp.js';

const SCALE_TXT = {
  R: ['none', 'minor', 'moderate', 'strong', 'severe', 'extreme'],
  S: ['none', 'minor', 'moderate', 'strong', 'severe', 'extreme'],
  G: ['none', 'minor', 'moderate', 'strong', 'severe', 'extreme'],
};
const SCALE_WHAT = {
  R: 'radio blackout (X-rays)',
  S: 'solar radiation storm (protons)',
  G: 'geomagnetic storm',
};

/** Install live conditions on the app: publishes goLive, setLive, liveConditions, renderWx. */
export function installLive(app) {
  const { st, $ } = app;
  const DP_DEFAULT = 2.0;
  const BZ_DEFAULT = 0.0;
  const live = createLive();
  function goLive() {
    st.ms = Date.now();
    st.playing = true;
    st.rate = 1;
    st.live = true;
    app.store.touch('live', { nav: true });
    app.buildOrbits();
    app.probe.dirty = true;
    app.syncBar();
    liveConditions();
    renderWx();
  }
  function setLive(on) {
    if (st.live === on) return;
    st.live = on;
    app.store.touch('live');
    liveConditions();
    renderWx();
  }
  /** Live, the magnetopause follows the solar wind measured at L1; otherwise the sliders rule. */
  function liveConditions() {
    if (st.userCond) return;
    const s = live.summary;
    const w = st.live && fresh(s, 'wind');
    const m = st.live && fresh(s, 'mag');
    const dp =
      w && w.pressure > 0 ? Math.min(20, Math.max(0.5, Math.round(w.pressure * 10) / 10)) : DP_DEFAULT;
    const bz = m && m.bz != null ? Math.min(10, Math.max(-20, Math.round(m.bz * 10) / 10)) : BZ_DEFAULT;
    if (dp === st.Dp && bz === st.Bz && !!w === !!$('dpv').dataset.live) return;
    st.Dp = dp;
    st.Bz = bz;
    $('dp').value = dp;
    $('bz').value = bz;
    $('dpv').textContent = dp.toFixed(1) + ' nPa' + (w ? ' · live' : '');
    $('bzv').textContent = (bz > 0 ? '+' : '') + bz.toFixed(1) + ' nT' + (m ? ' · live' : '');
    $('dpv').dataset.live = w ? '1' : '';
    app.earth._magnetopause(st.Dp, st.Bz);
  }
  /** The strip under the clock, and its details panel. Stale values are shown as such, never as now. */
  function renderWx() {
    const s = live.summary;
    $('wx').hidden = !s;
    if (!s) return;
    const now = Date.now();
    const f = (id) => fresh(s, id, now);
    const sc = f('scales');
    const lvl = (k) => (sc && sc[k] != null ? sc[k] : null);
    const scaleChip = (k) => {
      const v = lvl(k);
      return `<b class="sc l${v == null ? 'x' : Math.min(v, 3)}">${k}${v == null ? '?' : v}</b>`;
    };
    const xr = f('xrays');
    const pr = f('protons');
    const kp = f('kp');
    const wi = f('wind');
    const mg = f('mag');
    const al = s.feeds.alerts && s.feeds.alerts.recent ? s.feeds.alerts.recent : [];
    const item = (ok, html) => `<span class="${ok ? '' : 'stale'}">${html}</span>`;
    $('wx').innerHTML =
      `<span class="dot${st.live ? ' on' : ''}"></span><span class="wxl">${st.live ? 'Live' : 'Now'}</span>` +
      `<span>${scaleChip('R')}${scaleChip('S')}${scaleChip('G')}</span>` +
      item(xr, `X-ray <b>${xr ? xr.class : '–'}</b>`) +
      item(pr, `p ≥10 MeV <b>${pr ? fmtFlux(pr.ge10) : '–'}</b> pfu`) +
      item(kp, `Kp <b>${kp ? kpText(kp.kp) : '–'}</b>`) +
      item(wi, `<b>${wi ? Math.round(wi.speed) : '–'}</b> km/s`) +
      item(mg, `Bz <b>${mg ? signed(mg.bz) : '–'}</b> nT`) +
      (al.length ? `<span class="al">${al.length} alert${al.length > 1 ? 's' : ''}</span>` : '');
    $('wx').dataset.tip = st.live
      ? 'NOAA SWPC data, every 5 min. Click for details.'
      : 'NOAA SWPC data now; not applied, the clock is not live. Click for details.';
    const row = (k, v, t, ok = true) =>
      `<tr class="${ok ? '' : 'stale'}"><th>${k}</th><td>${v}</td><td class="t">${t}</td></tr>`;
    const stale = (id) => {
      const e = s.feeds[id];
      return e && e.newest ? `stale, ${ago(e.newest, now)}` : 'no data';
    };
    const scaleRows = ['R', 'S', 'G']
      .map((k) => {
        const v = lvl(k);
        return row(
          `${k} · ${SCALE_WHAT[k]}`,
          v == null ? '–' : `<b class="sc l${Math.min(v, 3)}">${k}${v}</b> ${SCALE_TXT[k][v] || ''}`,
          sc ? hhmm(sc.t) : stale('scales'),
          !!sc,
        );
      })
      .join('');
    const fc =
      sc && sc.forecast && sc.forecast.length
        ? `<p class="fc">NOAA forecast: ${sc.forecast
            .map((d) => `${d.date.slice(5)}: R1+ ${d.r_minor ?? '–'}%, S1+ ${d.s ?? '–'}%, G${d.g ?? '–'}`)
            .join(' · ')}</p>`
        : '';
    const lead = wi && wi.speed > 0 ? Math.round(1.5e6 / wi.speed / 60) : null;
    $('wxpop').innerHTML =
      `<div class="hd"><b>Space weather now</b>${
        st.live ? '<span class="lv">Live</span>' : '<button class="btn sm acc" id="wxlive">Go live</button>'
      }<button class="x" id="wxclose" aria-label="Close">×</button></div>` +
      `<table>${scaleRows}` +
      row(
        'Solar X-rays, 0.1–0.8 nm',
        xr ? `<b>${xr.class}</b>${xr.peak6h ? `, peak ${xr.peak6h.class} in 6 h` : ''}` : '–',
        xr ? hhmm(xr.t) : stale('xrays'),
        !!xr,
      ) +
      row(
        'Protons ≥10 / ≥100 MeV',
        pr ? `<b>${fmtFlux(pr.ge10)}</b> / ${fmtFlux(pr.ge100)} pfu` : '–',
        pr ? hhmm(pr.t) : stale('protons'),
        !!pr,
      ) +
      row(
        'Planetary Kp',
        kp ? `<b>${kpText(kp.kp)}</b>` : '–',
        kp
          ? kp.t.slice(11, 13) + '–' + String((+kp.t.slice(11, 13) + 3) % 24).padStart(2, '0') + ' UTC'
          : stale('kp'),
        !!kp,
      ) +
      row(
        'Solar wind at L1',
        wi
          ? `<b>${Math.round(wi.speed)}</b> km/s, ${wi.density.toFixed(1)} cm⁻³, ${wi.pressure.toFixed(1)} nPa`
          : '–',
        wi ? hhmm(wi.t) : stale('wind'),
        !!wi,
      ) +
      row(
        'Magnetic field at L1',
        mg ? `B ${mg.bt.toFixed(1)} nT, Bz <b>${signed(mg.bz)}</b> nT` : '–',
        mg ? hhmm(mg.t) : stale('mag'),
        !!mg,
      ) +
      `</table>${fc}` +
      (lead
        ? `<p class="nt">The solar wind measured at L1${wi.spacecraft ? ` (${esc(wi.spacecraft)})` : ''} reaches Earth in about ${lead} min.</p>`
        : '') +
      (al.length
        ? `<div class="als"><b>SWPC messages, last 48 h</b>${al
            .map(
              (a) =>
                `<div><span class="t">${a.t.slice(5, 16).replace('T', ' ')}</span> ${esc(a.headline || a.code || '')}</div>`,
            )
            .join('')}</div>`
        : '') +
      `<p class="src">Data: NOAA SWPC, fetched by this site every 5 min; updated ${hhmm(s.generated)}. pfu = protons cm⁻² s⁻¹ sr⁻¹. ${wikiLink('live-space-weather', 'How this works')}</p>`;
  }
  live.subscribe(() => {
    liveConditions();
    renderWx();
  });
  setInterval(() => {
    liveConditions();
    renderWx();
  }, 30e3);
  const api = { goLive, setLive, liveConditions, renderWx };
  Object.assign(app, api);
  return api;
}
