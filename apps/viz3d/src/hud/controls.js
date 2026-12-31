/**
 * The interface around the 3D view: the navigation bar, the Layers drawer (Views, the population
 * matrix, Display) and the legend, a row of names with the full legend one click away (the clock
 * is now/timeline.js, the model inputs are in the Now card's Details, live/adjust.js); buildUI
 * wires them and the sync functions bring them in line with the state.
 */
import { ROWS, PRESETS, VIEWS } from '../layers.js';
import { layersOf, sameLayers } from '../state/schema.js';
import { openPop, isPopOpen } from '../now/pop.js';
import { rsApp } from '../now/rsapp.js';
import { initTips, hideTip, fmt, esc } from '../ui.js';
import { bodyIcon } from '../icons.js';
import { bandIntensity } from '../helio.js';
import { hms } from '../format.js';
import { rateLabel } from '../time.js';
import { say } from '../words.js';
import { term } from '../../../shared/terms/term.js';

const GROUP_TIP = {
  Heliosphere:
    '<b>Heliosphere</b><br>Steady populations: solar wind, galactic and anomalous cosmic rays, and Jovian electrons, from the Sun to beyond Neptune.',
  'Solar event':
    '<b>Solar event</b><br>Present only during a simulated event: start one from the time panel (the date on the timeline) or from Dose and spectra. Photons, neutrons and protons propagate from the Sun at physical speeds.',
  Earth:
    "<b>Earth</b><br>Earth's magnetosphere: the AP8/AE8 radiation belts, albedo neutrons from cosmic rays hitting the atmosphere, and where the field lets cosmic rays in.",
};

/** Populations the legend names as one family, and their names within it (HTML). */
const FAMILY = {
  gcr_p: ['Cosmic rays', 'protons'],
  gcr_he: ['Cosmic rays', 'helium'],
  gcr_hz: ['Cosmic rays', term('heavy', 'heavy ions')],
  tp: ['Radiation belts', 'protons'],
  te: ['Radiation belts', 'electrons'],
};
/**
 * Install the controls on the app: publishes buildUI, syncNav, syncUI, applyPreset, legend,
 * openGroup, simulateEvent, and the setters a link uses (setCtx, setEvent).
 */
export function installControls(app) {
  const { st, $ } = app;
  function bandTip(row, b) {
    const bd = row.bands[b];
    let q = '';
    if (row.kind === 'iso')
      q =
        fmt(4 * Math.PI * bandIntensity(row.Z, bd.lo, bd.hi, st.phi, 1.0, row.src)) +
        ' per cm² per second at 1 AU';
    if (row.kind === 'jov')
      q =
        fmt(4 * Math.PI * bandIntensity(0, bd.lo, bd.hi, st.phi, 1.0, 'jov')) + ' per cm² per second at 1 AU';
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
    // Views: the presets a visitor picks from, each with the colors of the populations it shows
    $('presets').innerHTML = VIEWS.map(({ preset, label }) => {
      const p = PRESETS[preset];
      const dots = Object.keys(p.layers)
        .map((id) => ROWS.find((r) => r.id === id))
        .filter(Boolean)
        .map((r) => `<i style="background:${r.color}"></i>`)
        .join('');
      return `<button type="button" class="view" data-p="${esc(preset)}" aria-pressed="false" data-tip="${esc(p.tip || '')}"><span class="vn">${esc(label)}</span><span class="vd" aria-hidden="true">${dots}</span></button>`;
    }).join('');
    $('presets').onclick = (e) => {
      const b = e.target.closest('button[data-p]');
      if (b) applyPreset(b.dataset.p);
    };
    $('alloff').onclick = () => {
      app.clearLayers();
      syncUI();
    };
    $('allbands').onclick = () => applyPreset('All bands');
    $('magnify').onchange = (e) => {
      st.magnify = e.target.checked;
    };
    $('anim').onchange = (e) => {
      st.animate = e.target.checked;
    };
    $('glow').checked = st.glow;
    $('glow').onchange = (e) => {
      st.glow = e.target.checked;
    };
    $('highlights').onchange = (e) => {
      st.highlights = e.target.checked;
      if (!st.highlights) app.endHighlight();
    };
    // display
    document.querySelectorAll('[data-ctx]').forEach((cb) => {
      cb.checked = st.ctx.has(cb.dataset.ctx);
      cb.onchange = () => {
        cb.checked ? st.ctx.add(cb.dataset.ctx) : st.ctx.delete(cb.dataset.ctx);
        app.store.touch('ctx');
      };
    });
    // the shortcuts (opened from More and with ?) and the tour, for the first script's More menu
    Object.assign(rsApp().actions, {
      help: () => $('help').classList.add('open'),
      tour: () => app.tourStep(0),
    });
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
  function syncUI() {
    document
      .querySelectorAll('#matrix .chip')
      .forEach((b) => b.setAttribute('aria-pressed', st.on.has(b.dataset.row + '|' + b.dataset.b)));
    document
      .querySelectorAll('#matrix .mrow')
      .forEach((r) => r.classList.toggle('on', app.rowOn(ROWS.find((x) => x.id === r.dataset.row))));
    $('popcount').textContent = st.on.size ? st.on.size + ' on' : 'none';
    const now = layersOf(st.on);
    document
      .querySelectorAll('#presets .view')
      .forEach((b) => b.setAttribute('aria-pressed', String(sameLayers(now, PRESETS[b.dataset.p].layers))));
    $('evsum').hidden = !st.event.on;
    if (!st.live && $('viewplay')) $('viewplay').hidden = true;
    document.querySelectorAll('#matrix .grp').forEach((g) => {
      const rows = ROWS.filter((r) => r.section === g.dataset.sect && app.rowOn(r));
      g.querySelector('.gdots').innerHTML = rows.map((r) => `<i style="background:${r.color}"></i>`).join('');
      g.querySelector('.gn').textContent = rows.length ? rows.length + ' on' : 'off';
    });
    app.syncBar();
    syncNav();
    legend();
  }
  /**
   * Offer a view's clock rate as one button instead of taking it: a live visitor stays live until
   * they choose time to move. rate null hides the offer.
   */
  function offerRate(rate) {
    const box = $('viewplay');
    if (!box) return;
    box.hidden = !rate;
    if (!rate) return;
    const go = $('vp-go');
    go.textContent = `Play at ${rateLabel(rate)}`;
    go.onclick = () => {
      box.hidden = true;
      app.setRate(rate);
    };
  }
  function applyPreset(name, fly = true) {
    const p = PRESETS[name];
    app.setLayers(p.layers);
    offerRate(null);
    if (p.event) {
      // The simulated storm is its own clock: it runs at the view's rate, live or not.
      if (p.rate) app.setRate(p.rate);
      app.startEvent();
    } else {
      app.stopEvent();
      // Live, a view sets its populations and camera only: a fast clock would quietly leave the
      // present for a modeled future. A view that moves with time offers its rate instead.
      if (!st.live) {
        if (p.rate) app.setRate(p.rate);
      } else if (p.rate > 60) offerRate(p.rate);
    }
    if (fly && name === 'Solar storm') app.storm.start();
    else if (p.focus)
      app.flyTo(p.focus, {
        dist: p.dist,
        az: p.dist ? (p.focus === 'earth' ? 205 : 255) : undefined,
        el: p.el,
        instant: !fly,
      });
    app.probe.dirty = true;
    syncUI();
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
    app.store.touch('event');
    app.probe.dirty = true;
  }
  /**
   * Simulate the chosen event from the clock's time, as the time panel and the dose panel do: its
   * populations come on if none is, the clock runs at `rate` (by default a clock faster than an
   * hour per second slows to 10 min/s, a slower one is left alone), and the camera stays where it
   * is (live-ux 12.11).
   */
  function simulateEvent({ rate = null } = {}) {
    if (!ROWS.some((r) => r.event && app.rowOn(r))) {
      const on = (id, b) =>
        app.setLayer(
          ROWS.find((r) => r.id === id),
          b,
          true,
        );
      on('sep', 0);
      on('sep', 1);
      on('flare', 0);
      on('sn', 0);
    }
    if (rate) app.setRate(rate);
    else if (st.rate > 3600) app.setRate(600);
    app.setPlaying(true);
    app.startEvent();
    syncUI();
  }
  /** The populations shown: one entry per row, its bands and the number to print beside it. */
  function legendGroups() {
    const groups = new Map();
    for (const key of st.on) {
      const L = app.layers[key];
      if (!L) continue;
      const { row, b, info } = L;
      if (!groups.has(row.id)) groups.set(row.id, { row, items: [] });
      groups.get(row.id).items.push({ b, info });
    }
    return [...groups.values()];
  }
  // Keep buttons mounted across live flux updates so hover and focus stay put.
  const legendBox = $('legend');
  let preview = null;
  function clearPreview() {
    if (preview && app.emph === preview) app.emphasize(null);
    preview = null;
    $('leg-preview').hidden = true;
    $('leg-preview').removeAttribute('style');
  }
  const brief = {
    sw: 'A stream of charged particles flowing outward from the Sun.',
    gcr_p: 'Fast hydrogen nuclei arriving from across the galaxy.',
    gcr_he: 'Helium nuclei crossing the solar system from all directions.',
    gcr_hz: 'Heavy cosmic rays, from carbon to nickel, leave dense trails of ionization.',
    acr: 'Interstellar atoms become charged and accelerate in the outer heliosphere.',
    jov: 'Electrons escaping Jupiter follow the solar magnetic field.',
    sep: 'Solar storms accelerate protons along the spiral magnetic field.',
    flare: 'Light from a solar flare reaches Earth in about eight minutes.',
    sn: 'Neutrons fly straight from the Sun. Many decay before reaching Earth.',
    tp: 'Protons bounce along magnetic field lines in the inner radiation belt.',
    te: 'Earth’s magnetic field traps electrons in two radiation belts.',
    alb: 'Cosmic rays hitting the atmosphere send neutrons back into space.',
    gcre: 'Earth’s field deflects more incoming cosmic rays near the equator.',
  };
  function previewRow(e) {
    const button = e.target.closest('.ln');
    if (!button || app.tour || app.storm?.active || e.pointerType === 'touch') return;
    const id = button.dataset.row;
    if (preview && app.emph === preview && preview.ids.has(id)) return;
    app.endHighlight?.();
    app.emphasize([id], { dim: 0.12, strength: 1 });
    preview = app.emph;
    const tip = $('leg-preview');
    tip.textContent = brief[id];
    tip.style.borderColor = button.style.getPropertyValue('--dot');
    tip.hidden = false;
  }
  // The weather feeds measure solar particles. Never substitute the galactic layer.
  const weather = $('now-rows');
  const feeds = {
    speed: ['sw', brief.sw],
    protons: ['sep', 'GOES measures energetic protons near Earth. The solar event layer shows a simulation.'],
    xrays: ['flare', 'X-rays brighten during solar flares. Open the chart to see recent peaks.'],
    kp: [null, 'Kp measures global magnetic disturbance on a scale from 0 to 9.'],
    bz: [null, 'Bz is the north-south magnetic field. Negative values point south.'],
  };
  function weatherPreview(e) {
    const row = e.target.closest('.nc-row');
    const feed = feeds[row?.dataset.id];
    if (!feed || app.tour || app.storm?.active || e.pointerType === 'touch') return;
    const [id, description] = feed;
    const layer = ROWS.find((r) => r.id === id);
    if (layer && app.rowOn(layer) && (!layer.event || st.event.on)) {
      app.endHighlight?.();
      app.emphasize([id], { dim: 0.12, strength: 1 });
      preview = app.emph;
    }
    const tip = $('leg-preview');
    const rect = row.getBoundingClientRect();
    const dock = $('legrow').getBoundingClientRect();
    const scale = dock.width / $('legrow').offsetWidth;
    if (scale) {
      tip.style.left = (rect.right + 28 - dock.left) / scale + 'px';
      tip.style.bottom = (dock.bottom - rect.bottom) / scale + 'px';
    }
    tip.textContent = description;
    tip.style.borderColor = layer?.color || 'var(--mint)';
    tip.hidden = false;
  }
  for (const type of ['pointerover', 'focusin']) weather.addEventListener(type, weatherPreview);
  for (const type of ['pointerout', 'focusout', 'click']) weather.addEventListener(type, clearPreview, true);
  legendBox.addEventListener('pointerover', previewRow);
  legendBox.addEventListener('focusin', previewRow);
  for (const type of ['pointerout', 'focusout'])
    legendBox.addEventListener(type, (e) => {
      const button = e.target.closest('.ln');
      if (button && !button.contains(e.relatedTarget)) clearPreview();
    });
  legendBox.onclick = (e) => {
    const button = e.target.closest('.ln');
    if (!button) return;
    clearPreview();
    app.spotlight(ROWS.find((r) => r.id === button.dataset.row));
  };
  // One Tab stop: the arrow keys go from population to population, Enter opens its card.
  legendBox.addEventListener('keydown', (e) => {
    const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    const from = e.target.closest('.ln');
    if (!step || !from) return;
    const all = [...legendBox.querySelectorAll('.ln')];
    const to = all[(all.indexOf(from) + step + all.length) % all.length];
    from.tabIndex = -1;
    to.tabIndex = 0;
    to.focus();
    e.preventDefault();
    e.stopPropagation();
  });
  window.addEventListener('blur', clearPreview);
  window.addEventListener('resize', clearPreview);
  $('now-sheet').addEventListener('scroll', clearPreview);
  function legend() {
    const groups = legendGroups();
    const ids = groups.map(({ row }) => row.id).join(' ');
    if (legendBox.dataset.ids !== ids) {
      clearPreview();
      legendBox.dataset.ids = ids;
      // cosmic rays and the belts are named once, then their members
      const parts = [];
      for (const { row } of groups) {
        const [family, name] = FAMILY[row.id] || [null, esc(row.short || row.name)];
        const chip = `<button type="button" class="ln" tabindex="-1" data-row="${row.id}" style="--dot:${row.color}" aria-label="${esc(row.name)}. ${esc(brief[row.id])}"><i></i>${name}</button>`;
        const last = parts.at(-1);
        if (family && last?.family === family) last.html += chip;
        else parts.push({ family, html: family ? `<span>${family}:</span>${chip}` : chip });
      }
      legendBox.innerHTML = parts
        .map((p) => (p.family ? `<span class="lg">${p.html}</span>` : p.html))
        .join('');
      const first = legendBox.querySelector('.ln');
      if (first) first.tabIndex = 0;
    }
    $('legrow').classList.toggle('empty', !groups.length);
    if (isPopOpen($('legpop'))) fullLegend(groups);
  }
  function fullLegend(groups = legendGroups()) {
    const out = [];
    for (const { row, items } of groups) {
      items.sort((p, q) => p.b - q.b);
      let q = '';
      if (items[0].info.flux1AU !== undefined) q = items.map((i) => fmt(i.info.flux1AU)).join(' · ');
      else if (items[0].info.jmax !== undefined) q = 'peak ' + items.map((i) => fmt(i.info.jmax)).join(' · ');
      else if (items[0].info.note) q = items[0].info.note;
      else if (row.event) q = st.event.on ? 'T+' + hms((st.ms - st.event.t0) / 1000) : 'start an event';
      out.push(
        `<div class="li" data-row="${row.id}" data-tip="<b>${esc(row.name)}</b><br>${esc(row.info.split('. ')[0])}.<br><span class='m'>Click to hide</span>"><span class="sw" style="background:${row.color}"></span><b>${esc(row.short || row.name)}</b><span class="bd">${say(items.map((i) => row.bands[i.b].label).join(', '))}</span><span class="q">${say(q)}</span></div>`,
      );
    }
    const html =
      `<div class="pm-h">Legend</div>` +
      (out.length ? out.join('') : '<p class="lg-none">No population is shown. Pick one in Layers.</p>') +
      `<p class="pm-note">More dots mean more particles, on a log scale. Numbers are particles ${term('flux', 'per cm² per second')} from all directions, near Earth or at the belts' peak. Point at a population to bring it forward; click to hide it.</p>`;
    if ($('legpop').innerHTML !== html) $('legpop').innerHTML = html;
  }
  $('legbtn').onclick = () => {
    fullLegend();
    openPop($('legpop'), $('legbtn'), {
      side: 'top',
      align: 'start',
      onClose: () => hoverEmph && app.emphasize(null),
    });
  };
  let hoverEmph = false;
  // Hovering a legend entry makes its population step forward in the view.
  $('legpop').addEventListener('pointerover', (e) => {
    const li = e.target.closest('.li');
    if (!li || app.tour) return;
    app.emphasize([li.dataset.row], { dim: 0.25, strength: 0.6 });
    hoverEmph = true;
  });
  $('legpop').addEventListener('pointerleave', () => {
    if (hoverEmph) app.emphasize(null);
    hoverEmph = false;
  });
  $('legpop').onclick = (e) => {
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
    syncUI,
    applyPreset,
    legend,
    openGroup,
    setCtx,
    setEvent,
    simulateEvent,
  };
  Object.assign(app, api);
  /** Frame step 19: the legend's fluxes and event clock, every 30th frame. */
  function update({ tick }) {
    if (tick % 30 === 0) legend();
  }
  return { ...api, update };
}
