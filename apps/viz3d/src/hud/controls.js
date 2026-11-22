/**
 * The interface around the 3D view: the navigation bar, the population matrix and presets, the
 * transport bar, the conditions, event and display controls, and the legend; buildUI wires them
 * and the sync functions bring them in line with the state.
 */
import { ROWS, PRESETS } from '../layers.js';
import { initTips, hideTip, fmt, esc } from '../ui.js';
import { bodyIcon } from '../icons.js';
import { bandIntensity } from '../helio.js';
import { RATES, RATE_TXT } from '../time.js';
import { hms } from '../format.js';
import * as SR from '../../../../model/index.js';

const GROUP_TIP = {
  Heliosphere:
    '<b>Heliosphere</b><br>Steady populations: solar wind, galactic and anomalous cosmic rays, and Jovian electrons, from the Sun to beyond Neptune.',
  'Solar event':
    '<b>Solar event</b><br>Present only during an event. Select a reference SEP event and a flare class, then <b>Start event</b>: photons, neutrons and protons propagate from the Sun at physical speeds.',
  Earth:
    "<b>Earth</b><br>Earth's magnetosphere: the AP8/AE8 radiation belts, albedo neutrons from cosmic rays hitting the atmosphere, and where the field lets cosmic rays in.",
};

/**
 * Install the controls on the app: publishes buildUI, syncNav, syncBar, syncUI, applyPreset, legend,
 * openGroup, and the setters a link uses (setConditions, setCtx, setEvent).
 */
export function installControls(app) {
  const { st, $ } = app;
  function bandTip(row, b) {
    const bd = row.bands[b];
    let q = '';
    if (row.kind === 'iso')
      q = fmt(4 * Math.PI * bandIntensity(row.Z, bd.lo, bd.hi, st.phi, 1.0, row.src)) + ' cm⁻² s⁻¹ at 1 AU';
    if (row.kind === 'jov')
      q = fmt(4 * Math.PI * bandIntensity(0, bd.lo, bd.hi, st.phi, 1.0, 'jov')) + ' cm⁻² s⁻¹ at 1 AU';
    return (
      `<b>${esc(row.short || row.name)} · ${esc(bd.label)}</b>${bd.tip ? '<br>' + bd.tip : ''}${q ? '<br><span class="k">' + q + '</span>' : ''}` +
      `<br><span class="m">${app.seen.has(row.id) ? 'Click to toggle' : 'Click to show, with a short tour of this population'}</span>`
    );
  }
  function openGroup(sect, open = true) {
    const g = document.querySelector(`#matrix .grp[data-sect="${sect}"]`);
    if (!g) return;
    g.classList.toggle('open', open);
    g.querySelector('.gh').setAttribute('aria-expanded', open);
  }
  function buildUI() {
    initTips();
    // navigation bar
    $('nav').innerHTML =
      `<button data-k="free" class="free" aria-label="Free view" data-tip="<b>Free view</b><br><span class='m'>Let go of the body; right-drag or Shift-drag moves · Esc</span>">${bodyIcon('free')}</button>` +
      app.NAV.map(
        (n, i) =>
          `<button data-k="${n.key}" aria-label="${n.name}" data-tip="<b>${n.name}</b><br><span class='m'>Fly here · key ${i}</span>">${bodyIcon(n.key)}</button>`,
      ).join('') +
      `<span class="sep"></span><button data-k="probes" class="probes" aria-label="Deep-space probes" aria-haspopup="true" aria-expanded="false" data-tip="<b>Deep-space probes</b><br><span class='m'>Voyager 1 and 2, New Horizons, Pioneer 10 and 11</span>">${bodyIcon('probes')}</button>`;
    $('nav').onclick = (e) => {
      const b = e.target.closest('button');
      if (!b) return;
      if (b.dataset.k === 'probes') {
        app.probeMenu(!$('probemenu').classList.contains('open'));
        return;
      }
      app.probeMenu(false);
      if (b.dataset.k === 'free' || (b.dataset.k === st.focus && !st.follow)) app.freeView();
      else app.flyTo(b.dataset.k);
    };
    // matrix: one collapsible group per section (collapsed by default), each with its own explanation
    let h = '',
      sect = '';
    for (const row of ROWS) {
      if (row.section !== sect) {
        if (sect) h += '</div></div>';
        sect = row.section;
        h += `<div class="grp" data-sect="${sect}"><button class="gh" aria-expanded="false" data-tip="${esc(GROUP_TIP[sect])}"><span class="car">▸</span>${sect}<span class="gdots"></span>${sect === 'Solar event' ? '<span class="run" id="evsum" hidden>running</span>' : ''}<span class="gn"></span></button><div class="gb">`;
      }
      h += `<div class="mrow" data-row="${row.id}" style="--rc:${row.color}"><div class="nm"><span class="sw" style="background:${row.color}"></span>
      <span class="name" data-tip="<b>${esc(row.name)}</b><br>${esc(row.info.split('. ')[0])}.<br><span class='m'>Click to toggle the whole row</span>">${row.name}</span>
      <button class="info" data-id="${row.id}" aria-label="About ${esc(row.name)}" data-tip="What am I looking at?">i</button></div><div class="bands">`;
      row.bands.forEach((bd, b) => {
        h += `<button class="chip" data-row="${row.id}" data-b="${b}" aria-pressed="false">${bd.label}</button>`;
      });
      h += '</div></div>';
    }
    h += '</div></div>';
    $('matrix').innerHTML = h;
    $('matrix').querySelector('.grp[data-sect="Solar event"] .gb').prepend($('evctl'));
    $('evctl').insertAdjacentHTML(
      'afterbegin',
      '<div class="eh">These populations only exist during a flare. Pick a measured event and a flare, then press Start.</div>',
    );
    $('matrix').onclick = (e) => {
      const gh = e.target.closest('.gh');
      if (gh) {
        openGroup(gh.parentElement.dataset.sect, gh.getAttribute('aria-expanded') !== 'true');
        return;
      }
      const chip = e.target.closest('.chip'),
        info = e.target.closest('.info'),
        name = e.target.closest('.name');
      if (info) {
        app.spotlight(ROWS.find((r) => r.id === info.dataset.id));
        return;
      }
      let row,
        turnedOn = false;
      if (chip) {
        row = ROWS.find((r) => r.id === chip.dataset.row);
        const b = +chip.dataset.b;
        turnedOn = !st.on.has(app.bandKey(row, b));
        app.setLayer(row, b, turnedOn);
      } else if (name) {
        row = ROWS.find((r) => r.id === name.closest('.mrow').dataset.row);
        if (app.rowOn(row)) row.bands.forEach((_, b) => app.setLayer(row, b, false));
        else {
          app.setLayer(row, Math.min(1, row.bands.length - 1), true);
          turnedOn = true;
        }
      } else return;
      if (turnedOn && row.event && !st.event.on) app.startEvent();
      if (turnedOn && !app.seen.has(row.id) && !app.tour && (!st.scripted || app.link.boot.spot))
        app.spotlight(row, { auto: true });
      syncUI();
    };
    $('matrix').onpointerover = (e) => {
      const c = e.target.closest('.chip');
      if (c)
        c.dataset.tip = bandTip(
          ROWS.find((r) => r.id === c.dataset.row),
          +c.dataset.b,
        );
    };
    $('presets').innerHTML = Object.entries(PRESETS)
      .map(([k, p]) => `<button class="btn sm" data-p="${k}" data-tip="${esc(p.tip || '')}">${k}</button>`)
      .join('');
    $('presets').onclick = (e) => {
      const b = e.target.closest('button');
      if (b) applyPreset(b.dataset.p);
    };
    $('alloff').onclick = () => {
      app.clearLayers();
      syncUI();
    };
    // transport bar
    $('play').onclick = () => {
      st.playing = !st.playing;
      app.store.touch('playing');
      if (!st.playing) app.setLive(false);
      syncBar();
    };
    $('slower').onclick = () => app.stepRate(-1);
    $('faster').onclick = () => app.stepRate(1);
    $('rate').oninput = (e) => app.setRate(RATES[+e.target.value]);
    $('now').onclick = app.goLive;
    $('wx').onclick = () => {
      const open = !$('wxpop').classList.contains('open');
      $('wxpop').classList.toggle('open', open);
      $('wx').setAttribute('aria-expanded', open);
    };
    $('wxpop').onclick = (e) => {
      if (e.target.closest('#wxlive')) app.goLive();
      if (e.target.closest('#wxclose')) {
        $('wxpop').classList.remove('open');
        $('wx').setAttribute('aria-expanded', false);
      }
    };
    $('clock').onclick = () => {
      $('date').value = new Date(st.ms).toISOString().slice(0, 16);
      $('datepop').classList.toggle('open');
    };
    $('dateok').onclick = () => {
      const t = Date.parse($('date').value + 'Z');
      if (isFinite(t)) app.setTime(t);
      $('datepop').classList.remove('open');
    };
    $('evx').onclick = app.stopEvent;
    // conditions
    $('phi').value = st.phi;
    $('phi').oninput = (e) => {
      st.phi = +e.target.value;
      $('phiv').textContent = st.phi + ' MV';
    };
    $('phi').onchange = () => {
      app.store.touch('phi');
      app.rebuild((r) => ['iso', 'jov', 'albedo'].includes(r.kind));
      app.probe.dirty = true;
      legend();
    };
    $('solar').onchange = (e) => {
      st.solar = e.target.value;
      app.store.touch('solar');
      app.rebuild((r) => r.kind === 'trapped');
      app.probe.dirty = true;
      legend();
    };
    $('dp').oninput = (e) => {
      st.userCond = true;
      st.Dp = +e.target.value;
      app.store.touch('Dp');
      $('dpv').textContent = st.Dp.toFixed(1) + ' nPa';
      app.earth._magnetopause(st.Dp, st.Bz);
    };
    $('bz').oninput = (e) => {
      st.userCond = true;
      st.Bz = +e.target.value;
      app.store.touch('Bz');
      $('bzv').textContent = st.Bz.toFixed(0) + ' nT';
      app.earth._magnetopause(st.Dp, st.Bz);
    };
    $('magnify').onchange = (e) => {
      st.magnify = e.target.checked;
    };
    $('anim').onchange = (e) => {
      st.animate = e.target.checked;
    };
    $('glow').onchange = (e) => {
      st.glow = e.target.checked;
    };
    $('highlights').onchange = (e) => {
      st.highlights = e.target.checked;
      if (!st.highlights) app.endHighlight();
    };
    // event
    const ev = $('event');
    ev.innerHTML = Object.entries(SR.EVENTS)
      .map(([k, e]) => `<option value="${k}">${e.label}</option>`)
      .join('');
    ev.value = st.event.key;
    ev.onchange = (e) => {
      st.event.key = e.target.value;
      app.store.touch('event');
      app.probe.dirty = true;
      syncUI();
    };
    $('flare').value = st.event.flare;
    $('flare').onchange = (e) => {
      st.event.flare = e.target.value;
      app.store.touch('event');
      app.probe.dirty = true;
      syncUI();
    };
    $('west').oninput = (e) => {
      st.event.west = +e.target.value;
      app.store.touch('event');
      $('westv').textContent = (st.event.west >= 0 ? 'W' : 'E') + Math.abs(st.event.west);
    };
    $('go').onclick = () => {
      if (!ROWS.some((r) => r.event && app.rowOn(r))) {
        app.setLayer(
          ROWS.find((r) => r.id === 'sep'),
          0,
          true,
        );
        app.setLayer(
          ROWS.find((r) => r.id === 'sep'),
          1,
          true,
        );
        app.setLayer(
          ROWS.find((r) => r.id === 'flare'),
          0,
          true,
        );
        app.setLayer(
          ROWS.find((r) => r.id === 'sn'),
          0,
          true,
        );
      }
      if (st.rate > 3600) app.setRate(600);
      app.startEvent();
      if (!app.seen.has('sep'))
        app.spotlight(
          ROWS.find((r) => r.id === 'sep'),
          { auto: true },
        );
      else if (st.focus !== 'sun') app.flyTo('sun', { dist: 2.4, az: 285, el: 55 });
    };
    $('stop').onclick = app.stopEvent;
    // display
    document.querySelectorAll('[data-ctx]').forEach((cb) => {
      cb.checked = st.ctx.has(cb.dataset.ctx);
      cb.onchange = () => {
        cb.checked ? st.ctx.add(cb.dataset.ctx) : st.ctx.delete(cb.dataset.ctx);
        app.store.touch('ctx');
      };
    });
    $('shot').onclick = () => {
      app.draw();
      const a = document.createElement('a');
      a.download = 'spacerad3d.png';
      a.href = app.canvas.toDataURL('image/png');
      a.click();
    };
    // header
    $('tourbtn').onclick = () => app.tourStep(0);
    $('helpbtn').onclick = () => $('help').classList.add('open');
    $('helpx').onclick = () => $('help').classList.remove('open');
    $('help').onclick = (e) => {
      if (e.target === $('help')) $('help').classList.remove('open');
    };
    syncUI();
  }
  function syncNav() {
    document
      .querySelectorAll('#nav button')
      .forEach((b) =>
        b.setAttribute(
          'aria-current',
          b.dataset.k === st.focus || (b.dataset.k === 'probes' && app.isProbe(st.focus)),
        ),
      );
  }
  function syncBar() {
    $('now').setAttribute('aria-pressed', st.live);
    $('now').dataset.tip = st.live
      ? 'Live: now, in real time. Space weather from NOAA SWPC, every 5 min.'
      : 'Go live: now, in real time, with NOAA space weather';
    $('play').textContent = st.playing ? '❚❚' : '▶';
    $('play').dataset.tip = (st.playing ? 'Pause' : 'Play') + ' the clock <kbd>Space</kbd>';
    const i = RATES.indexOf(st.rate);
    $('speed').textContent = i >= 0 ? RATE_TXT[i] : st.rate + ' s/s';
    $('rate').value = i >= 0 ? i : RATES.findIndex((r) => r >= st.rate);
  }
  function syncUI() {
    document
      .querySelectorAll('#matrix .chip')
      .forEach((b) => b.setAttribute('aria-pressed', st.on.has(b.dataset.row + '|' + b.dataset.b)));
    document
      .querySelectorAll('#matrix .mrow')
      .forEach((r) => r.classList.toggle('on', app.rowOn(ROWS.find((x) => x.id === r.dataset.row))));
    $('popcount').textContent = st.on.size ? st.on.size + ' on' : '';
    $('phiv').textContent = st.phi + ' MV';
    $('evsum').hidden = !st.event.on;
    document.querySelectorAll('#matrix .grp').forEach((g) => {
      const rows = ROWS.filter((r) => r.section === g.dataset.sect && app.rowOn(r));
      g.querySelector('.gdots').innerHTML = rows.map((r) => `<i style="background:${r.color}"></i>`).join('');
      g.querySelector('.gn').textContent = rows.length ? rows.length + ' on' : 'off';
    });
    $('stop').disabled = !st.event.on;
    $('evbadge').classList.toggle('on', st.event.on);
    syncBar();
    syncNav();
    legend();
  }
  function applyPreset(name, fly = true) {
    const p = PRESETS[name];
    app.setLayers(p.layers);
    // A preset's slow clock would only end live; a fast one is the point of the preset.
    if (p.rate && !(st.live && p.rate <= 60)) app.setRate(p.rate);
    if (p.event) app.startEvent();
    else app.stopEvent();
    if (p.focus)
      app.flyTo(p.focus, {
        dist: p.dist,
        az: p.dist ? (p.focus === 'earth' ? 205 : 255) : undefined,
        el: p.el,
        instant: !fly,
      });
    app.probe.dirty = true;
    syncUI();
  }
  /**
   * Set the conditions a link or a history entry names, as the controls would: phi and the belt
   * model rebuild what depends on them; Dp and Bz set by hand hold the magnetopause, otherwise it
   * follows the measured solar wind again.
   */
  function setConditions({ phi, solar, Dp, Bz, userCond }) {
    const newPhi = phi !== st.phi,
      newSolar = solar !== st.solar;
    st.phi = phi;
    st.solar = solar;
    $('phi').value = phi;
    $('phiv').textContent = phi + ' MV';
    $('solar').value = solar;
    if (newPhi) app.rebuild((r) => ['iso', 'jov', 'albedo'].includes(r.kind));
    if (newSolar) app.rebuild((r) => r.kind === 'trapped');
    if (userCond) {
      Object.assign(st, { userCond: true, Dp, Bz });
      $('dp').value = Dp;
      $('bz').value = Bz;
      $('dpv').textContent = Dp.toFixed(1) + ' nPa';
      $('bzv').textContent = Bz.toFixed(0) + ' nT';
      $('dpv').dataset.live = '';
      app.earth._magnetopause(Dp, Bz);
    } else if (st.userCond) {
      st.userCond = false;
      app.liveConditions();
    }
    if (newPhi || newSolar) {
      app.probe.dirty = true;
      legend();
    }
  }
  /** Show exactly these display flags. */
  function setCtx(flags) {
    st.ctx = new Set(flags);
    document.querySelectorAll('[data-ctx]').forEach((cb) => {
      cb.checked = st.ctx.has(cb.dataset.ctx);
    });
    app.store.touch('ctx');
  }
  /** Choose the simulated event's reference event, flare class and site (it does not start it). */
  function setEvent({ key, flare, west }) {
    Object.assign(st.event, { key, flare, west });
    $('event').value = key;
    $('flare').value = flare;
    $('west').value = west;
    $('westv').textContent = (west >= 0 ? 'W' : 'E') + Math.abs(west);
    app.probe.dirty = true;
  }
  function legend() {
    const groups = new Map();
    for (const key of st.on) {
      const L = app.layers[key];
      if (!L) continue;
      const { row, b, info } = L;
      if (!groups.has(row.id)) groups.set(row.id, { row, items: [] });
      groups.get(row.id).items.push({ b, info });
    }
    const out = [];
    for (const { row, items } of groups.values()) {
      items.sort((p, q) => p.b - q.b);
      let q = '';
      if (items[0].info.flux1AU !== undefined)
        q = items.map((i) => fmt(i.info.flux1AU)).join(' · ') + ' cm⁻² s⁻¹ @1 AU';
      else if (items[0].info.jmax !== undefined)
        q = 'peak ' + items.map((i) => fmt(i.info.jmax)).join(' · ') + ' cm⁻² s⁻¹';
      else if (items[0].info.note) q = items[0].info.note;
      else if (row.event) q = st.event.on ? 'T+' + hms((st.ms - st.event.t0) / 1000) : 'start an event';
      out.push(
        `<div class="li" data-row="${row.id}" data-tip="<b>${esc(row.name)}</b><br>${esc(row.info.split('. ')[0])}.<br><span class='m'>Click to hide</span>"><span class="sw" style="background:${row.color}"></span><b>${row.short || row.name}</b><span class="bd">${items.map((i) => row.bands[i.b].label).join(', ')}</span><span class="q">${q}</span></div>`,
      );
    }
    // Past four populations the legend folds to one line of names, so it does not cover the view.
    const compact = out.length > 4 && !legendOpen;
    $('legend').classList.toggle('compact', compact);
    $('legend').innerHTML = !out.length
      ? ''
      : compact
        ? out.join('') +
          `<button class="more" data-tip="Show each population's band and flux">Fluxes ▾</button>`
        : out.join('') +
          `<div class="note">Density ∝ log intensity. Numbers are omnidirectional band fluxes.${out.length > 4 ? ' <button class="more">Fold ▴</button>' : ''}</div>`;
  }
  let legendOpen = false,
    hoverEmph = false;
  // Hovering a legend entry makes its population step forward in the view.
  $('legend').addEventListener('pointerover', (e) => {
    const li = e.target.closest('.li');
    if (!li || app.tour) return;
    app.emphasize([li.dataset.row], { dim: 0.25, strength: 0.6 });
    hoverEmph = true;
  });
  $('legend').addEventListener('pointerleave', () => {
    if (hoverEmph) app.emphasize(null);
    hoverEmph = false;
  });
  $('legend').onclick = (e) => {
    if (e.target.closest('.more')) {
      legendOpen = !legendOpen;
      legend();
      return;
    }
    const li = e.target.closest('.li');
    if (!li) return;
    const row = ROWS.find((r) => r.id === li.dataset.row);
    row.bands.forEach((_, b) => app.setLayer(row, b, false));
    hideTip();
    syncUI();
  };
  const api = {
    buildUI,
    syncNav,
    syncBar,
    syncUI,
    applyPreset,
    legend,
    openGroup,
    setConditions,
    setCtx,
    setEvent,
  };
  Object.assign(app, api);
  /** Frame step 19: the legend's fluxes and event clock, every 30th frame. */
  function update({ tick }) {
    if (tick % 30 === 0) legend();
  }
  return { ...api, update };
}
