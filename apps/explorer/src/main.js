import * as SR from '../../../model/index.js';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import { createEngine } from '../../shared/engine/client.js';
import { SHIELD_THICKNESSES, shellLabel } from '../../shared/shield-grid.js';
import { createChart, exportName, dashFor, plain } from '../../shared/chart/index.js';
import { fmt } from '../../shared/format.js';
import { colorOf, dashOf } from '../../shared/palette.js';
import { saveText } from '../../shared/save.js';
import {
  EVENT_COMPS,
  TABS,
  tabLabel,
  energyUnit,
  integ as integrateOf,
  chartSpec,
  parseEdges,
  binTable,
  binHeader,
  binUnitNote,
  binsCSV,
  spectrumCSV,
} from './spectrum.js';
import { readView, writeView, modeFor, FLARES, HOURS_MAX } from './link.js';
import {
  EVENT_NAMES,
  MODE_NAMES,
  csvLine,
  distance,
  markTerms,
  placeLine,
  plainNote,
  scenarioLine,
} from './words.js';
import { initTerms } from '../../shared/terms/terms.js';
import { particles, sources, leadingSource, energySamples } from './guide.js';
import { summarize } from './summary.js';

/* global __VERSION__, __REVISION__ */
const VERSION = typeof __VERSION__ !== 'undefined' ? __VERSION__ : 'dev';
const REVISION = typeof __REVISION__ !== 'undefined' ? __REVISION__ : 'local';

(function () {
  const $ = (id) => document.getElementById(id);
  const DEF_EDGES = {
    gamma: '0.001, 0.01, 0.1, 1, 10, 100, 1000',
    n: '0.01, 0.1, 1, 10, 100, 1000',
    'e-': '1e-5, 0.001, 0.04, 0.1, 0.5, 1, 2, 7, 100, 10000',
    'e+': '1, 10, 100, 1000, 10000',
    H: '1e-5, 0.1, 1, 10, 30, 100, 400, 1000, 10000, 100000',
  };
  const NUCLEI =
    'Hydrogen Helium Lithium Beryllium Boron Carbon Nitrogen Oxygen Fluorine Neon Sodium Magnesium Aluminum Silicon Phosphorus Sulfur Chlorine Argon Potassium Calcium Scandium Titanium Vanadium Chromium Manganese Iron Cobalt Nickel'.split(
      ' ',
    );
  const ion = (sp) => !['gamma', 'n', 'e-', 'e+', 'pi', 'mu'].includes(sp);
  // The address holds the species, its hidden curves and the scenario (link.js), and follows them.
  const opened = readView(location.search);
  const today = () => new Date().toISOString().slice(0, 10); // UTC
  const st = { ...opened.scenario, tab: opened.tab ?? 'H', edges: {} };
  let res = null;

  // Hidden curves are kept per species, so hiding one on Protons leaves Iron alone.
  const hiddenBy = new Map();
  if (opened.hidden.size) hiddenBy.set(st.tab, opened.hidden);
  let addressTimer = null;
  function syncAddress() {
    clearTimeout(addressTimer);
    try {
      const s = writeView(location.search, { tab: st.tab, hidden: hiddenBy.get(st.tab), scenario: st });
      if (s !== location.search)
        history.replaceState(history.state, '', location.pathname + s + location.hash);
    } catch {
      // the one-file copy on file:// may refuse; the page works the same without it
    }
  }

  /** Put text on the page with its units as terms, only when it changed, so an open tip stays. */
  const written = new WeakMap();
  function write(el, text) {
    if (written.get(el) === text) return;
    written.set(el, text);
    el.innerHTML = markTerms(text);
  }

  // ---- populate controls
  ORBITS.alts.forEach((a) => $('alt').add(new Option(a.toLocaleString('en-US'), a)));
  ORBITS.incs.forEach((i) => $('inc').add(new Option(i + '°', i)));
  Object.keys(SR.EVENTS).forEach((k) => $('sep').add(new Option(EVENT_NAMES[k][0], k)));
  Object.entries(MODE_NAMES).forEach(([k, name]) => $('sepmode').add(new Option(name, k)));
  FLARES.forEach((c) => $('flare').add(new Option(c, c)));
  SHIELD_THICKNESSES.forEach((t) => $('shield').add(new Option(shellLabel(t), t)));
  TABS.forEach(([id, name]) => $('particle').add(new Option(name, id)));
  {
    const values = {
      otype: st.otype,
      alt: st.alt,
      inc: st.inc,
      rau: Math.log10(st.r),
      shield: st.shield,
      sep: st.sep,
      sepmode: st.sepMode,
      sephr: st.sepHours,
      flare: st.flare,
      sneut: st.sneut,
      phi: st.phi,
      kp: st.kp,
      nmodel: st.nmodel,
      date: st.date ?? today(),
    };
    for (const [id, v] of Object.entries(values)) $(id).value = v;
    const checks = { acr: st.acr, jov: st.jov, tcorr: st.tcorr, stormer: st.stormer, geow: st.geoWorst };
    for (const [id, on] of Object.entries(checks)) $(id).checked = on;
  }
  $('particle').onchange = (event) => {
    st.tab = event.target.value;
    syncAddress();
    render();
  };

  const orbitEntry = () => {
    const key = st.otype === 'circ' ? 'c_' + st.alt + '_' + st.inc : st.otype;
    return ORBITS.orbits.find((o) => o.key === key);
  };
  function scenario() {
    return {
      where: st.where,
      orbit: st.where === 'orbit' ? orbitEntry() : null,
      EP: ORBITS.EP,
      EE: ORBITS.EE,
      r_AU: st.r,
      phi: st.phi,
      kp: st.kp,
      solar: st.solar,
      sep: st.sep || null,
      sepMode: st.sepMode,
      sepHours: st.sepHours,
      flare: st.flare || null,
      geoWorst: st.geoWorst,
      openL5: !st.stormer,
      acr: st.acr,
      trappedCorr: st.tcorr,
      neutronModel: st.nmodel,
      jovian: st.jov,
      dateMs: Date.parse((st.date ?? today()) + 'T00:00:00Z') || Date.now(),
      solarNeutrons: st.sneut || null,
    };
  }
  const fluenceMode = () => !!(st.sep || st.sneut) && st.sepMode === 'fluence';
  // integral of one component, or of the Total (event components left out in fluence mode)
  const integ = (sp, a, b, comp) => integrateOf(res, sp, a, b, { comp, fluence: resFluence });

  // The model runs in the engine (apps/shared/engine), a Web Worker where the browser allows one, so
  // a slider drag never stalls the page. All computes share one channel: while a result is on its
  // way, only the newest scenario waits behind it. Each result is drawn as it lands, with the
  // fluence mode it was computed in, so a drag shows its progress and units always match.
  const engine = createEngine();
  let dose = null;
  let resFluence = false;
  let failed = null;
  let asked = 0;
  let busyTimer = null;
  function busy(on) {
    clearTimeout(busyTimer);
    // Only a compute that takes a while dims the results; a quick one never flickers.
    if (on) busyTimer = setTimeout(() => $('results').setAttribute('aria-busy', 'true'), 180);
    else $('results').removeAttribute('aria-busy');
  }
  function compute() {
    const n = ++asked;
    const fluence = fluenceMode();
    busy(true);
    const shield = st.shield;
    engine
      .call('spectrum', { sc: scenario(), shield: st.shield, eventComps: EVENT_COMPS, fluenceMode: fluence })
      .then(
        (r) => {
          if (!r) return; // replaced by a newer scenario before it ran
          resultShield = shield;
          res = r.res;
          dose = r.dose;
          resFluence = fluence;
          failed = null;
          render();
        },
        (e) => {
          failed = e.message;
          render();
        },
      )
      .finally(() => n === asked && busy(false));
  }

  function render() {
    // controls state
    $('reg-orbit').setAttribute('aria-pressed', st.where === 'orbit');
    $('reg-ip').setAttribute('aria-pressed', st.where === 'ip');
    const inOrbit = st.where === 'orbit';
    $('orbit-ctrls').hidden = !inOrbit;
    $('ip-ctrls').hidden = inOrbit;
    $('circ-ctrls').hidden = st.otype !== 'circ';
    $('geo-fs').hidden = !inOrbit;
    $('trap-ctrls').hidden = !inOrbit;
    for (const b of document.querySelectorAll('[data-r]'))
      b.setAttribute('aria-pressed', +b.dataset.r === st.r);
    for (const b of document.querySelectorAll('[data-phi]'))
      b.setAttribute('aria-pressed', +b.dataset.phi === st.phi);
    $('sol-min').setAttribute('aria-pressed', st.solar === 'min');
    $('sol-max').setAttribute('aria-pressed', st.solar === 'max');
    $('phi-v').textContent = st.phi;
    $('kp-v').textContent = st.kp;
    $('rau-v').textContent = distance(st.r);
    $('sephr-field').hidden = st.sepMode !== 'average';
    // an event with no peak on record has no peak spectrum: the option says so and cannot be chosen
    const noPeak = !!st.sep && !SR.EVENTS[st.sep].peak;
    const peakOpt = $('sepmode').querySelector('option[value="peak"]');
    peakOpt.disabled = noPeak;
    peakOpt.textContent = MODE_NAMES.peak + (noPeak ? ' (none on record)' : '');
    $('sepmode-hint').hidden = !noPeak;
    $('sepmode-hint').textContent = noPeak
      ? 'No peak is on record for this storm, so its average is shown.'
      : '';
    $('particle').value = st.tab;
    $('shield-hint').hidden = st.shield === 0;
    $('event-status').textContent = st.sep || st.sneut || st.flare ? 'Active' : '';
    $('event-note').hidden = !(resFluence && (st.sep || st.sneut));
    $('failure').hidden = !failed;
    $('failure').textContent = failed
      ? 'The model could not calculate this scenario. ' +
        failed +
        (res ? ' Showing the previous results.' : '')
      : '';
    $('dose-label').textContent = dose ? ' and dose' : '';
    write($('place'), placeLine(st));
    write($('meta'), scenarioLine(st, orbitEntry()));

    // tiles: before the first result they hold their places, with the values still to come
    const TILES = [
      ['Protons above 10 MeV', 'H', 10, 1e5],
      ['Protons above 100 MeV', 'H', 100, 1e5],
      ['Electrons above 1 MeV', 'e-', 1, 1e5],
      ['Helium above 10 MeV/n', 'He', 10, 1e5],
      ['Iron above 10 MeV/n', 'Fe', 10, 1e5],
      ['Neutrons above 1 MeV', 'n', 1, 1e5],
      ['Photons, 10 keV to 10 MeV', 'gamma', 0.01, 10],
    ];
    const unitF = 'per cm² per second';
    const tile = (name, value, unit) =>
      `<div><dt>${markTerms(name)}</dt><dd><b>${value}</b> ${markTerms(unit)}</dd></div>`;
    if (!res) {
      $('values').innerHTML = TILES.map(([k]) => tile(k, '…', unitF)).join('');
      return;
    }
    const tiles = TILES.map(([k, sp, a, b]) => tile(k, fmt(integ(sp, a, b)), unitF));
    if (dose) {
      tiles.push(
        tile('Absorbed dose in water', fmt(dose.mGy_day), 'mGy/day'),
        tile('Dose from neutrons and photons', fmt(dose.neutral_mGy_day), 'mGy/day'),
        tile('Dose equivalent', fmt(dose.mSv_day), 'mSv/day'),
      );
    }
    $('values').innerHTML = tiles.join('');

    // flags
    const notes = res.flags.map(plainNote);
    if (dose) notes.push('Dose equivalent uses the ICRP 60 quality factors, Q(L).');
    if (resFluence)
      notes.push(
        'The solar storm and its neutrons are totals over the whole event. The flux and dose figures leave them out.',
      );
    $('note-count').textContent = notes.length + (notes.length === 1 ? ' note' : ' notes');
    $('flags').innerHTML = notes.map((f) => '<li>' + markTerms(f) + '</li>').join('');

    drawChart();
    drawBins();
    drawZ();
  }

  // ---- the chart (apps/shared/chart): series grouped by unit, the bin bands, the menu
  const stamp = (what) =>
    `radiation.space spectrum explorer v${VERSION} (${REVISION}), ${what} ${new Date().toISOString().slice(0, 16)}Z`;
  const csvMeta = () => csvLine(st, orbitEntry(), SR.EVENTS[st.sep]?.label);
  const chart = createChart($('chart'), {
    x: { type: 'log' },
    y: { type: 'log' },
    label: 'Energy spectrum',
    footer: `radiation.space · v${VERSION}`,
    menu: {
      png: true,
      // every component on the whole grid, also those under the chart's floor
      csv: () =>
        spectrumCSV(res, st.tab, {
          fluence: resFluence,
          header: [stamp('exported'), csvMeta()],
        }),
      csvLabel: 'Download spectrum (CSV)',
      mount: $('chart-menu'),
    },
    onHover: (hit) => {
      hoverX = hit?.x ?? null;
      drawGuide();
    },
    onZoom: () => drawGuide(),
    onToggle: (hidden) => {
      hiddenBy.set(st.tab, hidden);
      drawGuide();
      syncAddress();
      dimColumns();
    },
  });
  // The chart writes its own table and legend; their units become terms as it does.
  function termsAsWritten(root, sel) {
    new MutationObserver(() => {
      for (const el of root.querySelectorAll(sel))
        for (const node of [...el.childNodes].flatMap((n) =>
          n.matches?.('.rs-term') ? [] : n.nodeType === 1 ? [...n.childNodes] : [n],
        )) {
          const html = node.nodeType === 3 ? markTerms(node.data) : '';
          if (!html.includes('rs-term')) continue;
          const t = document.createElement('template');
          t.innerHTML = html;
          node.replaceWith(t.content);
        }
    }).observe(root, { childList: true, subtree: true });
  }
  termsAsWritten(chart.el.querySelector('.rsc-legend'), '.rsc-lgh');
  // Keep the chart's keyboard-accessible sample table with the other numeric views.
  const samples = chart.el.querySelector('.rsc-table');
  if (samples) {
    samples.querySelector('summary').textContent = 'Values along each curve';
    $('tiles').after(samples);
    termsAsWritten(samples.querySelector('.rsc-table-body'), 'th');
  }
  let chartTab = null;
  let hoverX = null;

  let resultShield = 0;
  let plotted = null;
  let probeX = null,
    resolvedX = null;
  let samplesInView = [];
  const probe = $('probe');
  probe.oninput = () => {
    probeX = samplesInView[+probe.value];
    chart.unpin();
    hoverX = null;
    drawGuide();
  };
  const percent = (part) =>
    part < 0.01 ? '<1%' : part > 0.99 && part < 1 ? '>99%' : Math.round(100 * part) + '%';
  function drawGuide() {
    if (!plotted) return;
    const guide = $('guide');
    guide.hidden = !plotted.series.length || Boolean(failed);
    if (guide.hidden) {
      resolvedX = null;
      markRow(null);
      chart.highlight(null);
      return;
    }
    const x = hoverX ?? probeX ?? (chartTab === 'gamma' ? 0.1 : 10);
    const lead = leadingSource(plotted, chart.hidden, x, chart.view?.x);
    resolvedX = lead?.x ?? null;
    markRow(resolvedX);
    const [name, note] = lead
      ? sources[lead.id]
      : ['No source in view', 'Show a source in the legend or reset the zoom.'];
    $('source-name').textContent = name;
    $('source-note').textContent = note;
    guide.style.setProperty('--source', lead ? colorOf(lead.id) : 'transparent');
    samplesInView = energySamples(plotted, chart.hidden, chart.view?.x);
    guide.querySelector('.probe').hidden = !lead;
    $('mix').replaceChildren();
    $('other-sources').replaceChildren();
    let reading = '';
    if (lead) {
      const energy = plain(Number(lead.x.toPrecision(3)));
      const value = energy + ' ' + energyUnit(chartTab);
      reading =
        percent(lead.share) + ' of the ' + (lead.unit === 'rate' ? 'sources shown' : 'storm sources shown');
      probe.max = samplesInView.length - 1;
      probe.value = samplesInView.indexOf(lead.x);
      probe.disabled = samplesInView.length === 1;
      probe.setAttribute('aria-valuetext', value + ', ' + name + ', ' + reading);
      $('probe-value').textContent = energy;
      write($('probe-unit'), energyUnit(chartTab));
      for (const part of lead.parts) {
        const bar = document.createElement('span');
        bar.style.background = colorOf(part.id);
        bar.style.width = part.share * 100 + '%';
        $('mix').append(bar);
        if (part.id !== lead.id) {
          const caption = document.createElement('span');
          caption.style.setProperty('--dot', colorOf(part.id));
          caption.textContent = part.label + ' ' + percent(part.share);
          $('other-sources').append(caption);
        }
      }
      // Shade the selected sample on the same logarithmic axis as the curves.
      const band = plotted.bands.at(-1);
      const [lo, hi] = chart.view?.x ?? plotted.x.domain;
      const factor = (hi / lo) ** 0.005;
      band.x0 = lead.x / factor;
      band.x1 = lead.x * factor;
      chart.highlight(null);
      if (hoverX == null) chart.highlight('probe');
    } else {
      chart.highlight(null);
    }
    $('source-share').textContent = reading;
  }

  function drawChart() {
    const sp = st.tab;
    const fluence = resFluence;
    const spec = chartSpec(res, sp, { fluence, edges: parseEdges(edgesFor(sp)) });

    const compare =
      sp === 'H' && spec.series.some((s) => s.id === 'trapped') && spec.series.some((s) => s.id === 'gcr');
    const hint = !spec.series.length
      ? sp === 'pi' && !resultShield
        ? 'Try adding aluminum to see collisions make pions.'
        : ''
      : resultShield
        ? 'Colors trace each source outside the wall, even for particles born inside it.'
        : compare
          ? 'Slide from 10 to 1,000 MeV. Which source takes over?'
          : '';
    write($('particle-note'), [particles[sp], hint].filter(Boolean).join(' '));
    // a new species starts from its own hidden series and the app's view; a recompute keeps both
    if (sp !== chartTab) {
      chart.unpin();
      chartTab = sp;
      hoverX = null;
      probeX = null;
      chart.setHidden(hiddenBy.get(sp) ?? new Set());
      chart.setView(null);
    }
    spec.bands.push({ id: 'probe', x0: 1, x1: 1 });
    plotted = spec;
    drawGuide();
    chart.update({
      ...spec,
      title: tabLabel(sp) + ', energy spectrum',
      caption: scenarioLine(st, orbitEntry()),
      summary: summarize(res, sp, { fluence, ids: spec.series.map((s) => s.id) }),
      file: tabLabel(sp).toLowerCase(),
    });
  }

  function edgesFor(sp) {
    return (
      st.edges[sp] ||
      DEF_EDGES[sp] ||
      (ion(sp) ? '1, 10, 30, 100, 300, 1000, 3000, 10000, 100000' : DEF_EDGES.H)
    );
  }
  const binRows = () => binTable(res, st.tab, parseEdges(edgesFor(st.tab)), { fluence: resFluence });

  // a swatch drawn with the series' dash, as in the chart's legend
  const swatch = (c) => {
    const d = dashFor(dashOf(c), 2);
    return (
      '<svg class="swatch" viewBox="0 0 16 6" width="16" height="6" aria-hidden="true">' +
      '<line x1="1" y1="3" x2="15" y2="3" stroke="' +
      colorOf(c) +
      '" stroke-width="2"' +
      (d.length ? ' stroke-dasharray="' + d.join(' ') + '"' : ' stroke-linecap="round"') +
      '/></svg>'
    );
  };

  function drawBins() {
    $('edges').value = edgesFor(st.tab);
    const fluence = resFluence;
    const { sp, comps, rows } = binRows();
    $('bin-unit').textContent = binUnitNote(sp, comps, fluence) + '.';
    write($('edges-unit'), energyUnit(sp));
    const cols = [...comps, 'total'];
    let h =
      '<thead><tr><th scope="col">' +
      markTerms('Energy (' + energyUnit(sp) + ')') +
      '</th>' +
      cols
        .map(
          (c) =>
            '<th scope="col" data-c="' + c + '">' + swatch(c) + markTerms(binHeader(c, fluence)) + '</th>',
        )
        .join('') +
      '</tr></thead><tbody>';
    rows.forEach((r, k) => {
      h +=
        '<tr tabindex="0" data-band="b' +
        k +
        '" data-lo="' +
        r.lo +
        '" data-hi="' +
        r.hi +
        '"><td>' +
        fmt(r.lo) +
        ' – ' +
        fmt(r.hi) +
        '</td>' +
        cols
          .map((c) => '<td data-c="' + c + '" class="' + (r[c] ? '' : 'zero') + '">' + fmt(r[c]) + '</td>')
          .join('') +
        '</tr>';
    });
    $('bins').innerHTML = h + '</tbody>';
    dimColumns();
    markRow(resolvedX);
  }

  // a series hidden in the chart dims its column; the table still shows every number
  function dimColumns() {
    const hidden = chart.hidden;
    for (const el of $('bins').querySelectorAll('[data-c]'))
      el.classList.toggle('dim', hidden.has(el.dataset.c));
  }

  // the chart's readout marks the bin it is in
  function markRow(x) {
    const rows = [...$('bins').querySelectorAll('tbody tr')];
    rows.forEach((tr, k) => {
      const lo = +tr.dataset.lo;
      const hi = +tr.dataset.hi;
      const on = x != null && x >= lo && (x < hi || (k === rows.length - 1 && x <= hi));
      if (on) tr.setAttribute('aria-current', 'true');
      else tr.removeAttribute('aria-current');
    });
  }

  // a bin row under the pointer or the keyboard focus shades its band in the chart
  {
    const bins = $('bins');
    const bandOf = (el) => el?.closest?.('tbody tr')?.dataset.band ?? null;
    bins.addEventListener('pointerover', (e) => chart.highlight(bandOf(e.target) ?? 'probe'));
    bins.addEventListener('pointerleave', () =>
      chart.highlight(bins.contains(document.activeElement) ? bandOf(document.activeElement) : 'probe'),
    );
    bins.addEventListener('focusin', (e) => chart.highlight(bandOf(e.target)));
    bins.addEventListener('focusout', (e) => {
      if (!bins.contains(e.relatedTarget)) chart.highlight('probe');
    });
  }
  function drawZ() {
    const thr = Math.max(parseFloat($('zthr').value) || 10, 1e-3);
    // in fluence mode the SEP column is an event fluence, outside the Total, as in the bin table
    const head =
      '<table><thead><tr><th scope="col">Nucleus</th><th scope="col">Without storm</th><th scope="col">' +
      markTerms(binHeader('sep', resFluence)) +
      '</th><th scope="col">' +
      binHeader('total', resFluence) +
      '</th></tr></thead><tbody>';
    const cells = SR.EL.map((sp) => {
      const d = res.data[sp] || {};
      let q = 0;
      for (const c in d) if (c !== 'sep') q += integ(sp, thr, 1e5, c);
      return [sp, q, d.sep ? integ(sp, thr, 1e5, 'sep') : 0];
    });
    const row = ([sp, g, s]) =>
      '<tr><th scope="row">' +
      NUCLEI[SR.EL.indexOf(sp)] +
      ' <small>' +
      sp +
      '</small></th><td>' +
      fmt(g) +
      '</td><td class="' +
      (s ? '' : 'zero') +
      '">' +
      fmt(s) +
      '</td><td>' +
      fmt(g + (resFluence ? 0 : s)) +
      '</td></tr>';
    $('ztab').innerHTML = [cells.slice(0, 14), cells.slice(14)]
      .map((half) => '<div class="tablewrap">' + head + half.map(row).join('') + '</tbody></table></div>')
      .join('');
  }

  // ---- events
  // Every choice recomputes and goes to the address; a slider writes it once it rests.
  function changed() {
    compute();
    syncAddress();
  }
  let slideTimer = null;
  function sliding() {
    clearTimeout(slideTimer);
    slideTimer = setTimeout(compute, 60);
    clearTimeout(addressTimer);
    addressTimer = setTimeout(syncAddress, 300);
  }
  const on = (id, ev, f) => $(id).addEventListener(ev, f);
  on('reg-orbit', 'click', () => {
    st.where = 'orbit';
    changed();
  });
  on('reg-ip', 'click', () => {
    st.where = 'ip';
    changed();
  });
  on('otype', 'change', (e) => {
    const preset = e.target.selectedOptions[0].dataset;
    if (preset.a) {
      st.alt = +preset.a;
      st.inc = +preset.i;
      $('alt').value = st.alt;
      $('inc').value = st.inc;
      e.target.value = 'circ';
    }
    st.otype = e.target.value;
    changed();
  });
  on('alt', 'change', (e) => {
    st.alt = +e.target.value;
    changed();
  });
  on('inc', 'change', (e) => {
    st.inc = +e.target.value;
    changed();
  });
  on('rau', 'input', (e) => {
    st.r = Math.pow(10, +e.target.value);
    $('rau-v').textContent = distance(st.r);
    sliding();
  });
  document.querySelectorAll('[data-r]').forEach(
    (b) =>
      (b.onclick = () => {
        st.r = +b.dataset.r;
        $('rau').value = Math.log10(st.r);
        changed();
      }),
  );
  on('phi', 'input', (e) => {
    st.phi = +e.target.value;
    $('phi-v').textContent = st.phi;
    sliding();
  });
  document.querySelectorAll('[data-phi]').forEach(
    (b) =>
      (b.onclick = () => {
        st.phi = +b.dataset.phi;
        $('phi').value = st.phi;
        changed();
      }),
  );
  on('sol-min', 'click', () => {
    st.solar = 'min';
    changed();
  });
  on('sol-max', 'click', () => {
    st.solar = 'max';
    changed();
  });
  on('kp', 'input', (e) => {
    st.kp = +e.target.value;
    $('kp-v').textContent = st.kp;
    sliding();
  });
  on('stormer', 'change', (e) => {
    st.stormer = e.target.checked;
    changed();
  });
  on('geow', 'change', (e) => {
    st.geoWorst = e.target.checked;
    changed();
  });
  on('sep', 'change', (e) => {
    st.sep = e.target.value;
    st.sepMode = $('sepmode').value = modeFor(st.sep, st.sepMode);
    changed();
  });
  on('sepmode', 'change', (e) => {
    st.sepMode = e.target.value;
    changed();
  });
  on('sephr', 'change', (e) => {
    st.sepHours = Math.min(HOURS_MAX, Math.max(1, Math.round(+e.target.value) || 48));
    e.target.value = st.sepHours;
    changed();
  });
  on('flare', 'change', (e) => {
    st.flare = e.target.value;
    changed();
  });
  on('sneut', 'change', (e) => {
    st.sneut = e.target.value;
    changed();
  });
  on('jov', 'change', (e) => {
    st.jov = e.target.checked;
    changed();
  });
  on('date', 'change', (e) => {
    st.date = /^[1-9]\d{3}-/.test(e.target.value) ? e.target.value : null;
    if (!st.date) e.target.value = today();
    changed();
  });
  on('shield', 'change', (e) => {
    st.shield = +e.target.value;
    changed();
  });
  on('acr', 'change', (e) => {
    st.acr = e.target.checked;
    changed();
  });
  on('tcorr', 'change', (e) => {
    st.tcorr = e.target.checked;
    changed();
  });
  on('nmodel', 'change', (e) => {
    st.nmodel = e.target.value;
    changed();
  });
  on('edges', 'change', (e) => {
    st.edges[st.tab] = e.target.value;
    if (!res) return;
    drawBins();
    drawChart(); // the bands the table rows highlight
  });
  on('zthr', 'change', () => res && drawZ());
  on('copy', 'click', async () => {
    if (!res) return;
    const t = binRows();
    const csv = binsCSV(t, { fluence: resFluence, header: [stamp('exported'), csvMeta()] });
    let said = 'Copied';
    try {
      await navigator.clipboard.writeText(csv);
    } catch {
      // no clipboard (an embedded web view, a file:// copy, a refused permission): save a file
      try {
        await saveText(csv, exportName(tabLabel(t.sp).toLowerCase() + '-bins', 'csv'));
        said = 'Saved as a file';
      } catch {
        said = 'Copy blocked';
      }
    }
    $('copy').textContent = said;
    setTimeout(() => ($('copy').textContent = 'Copy CSV'), 1500);
  });
  syncAddress();
  render();
  compute();
  initTerms();
})();
