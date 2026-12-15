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
  readView,
  writeView,
} from './spectrum.js';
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
  const ion = (sp) => !['gamma', 'n', 'e-', 'e+', 'pi', 'mu'].includes(sp);
  const st = {
    where: 'orbit',
    otype: 'circ',
    alt: 400,
    inc: 51.6,
    r: 1,
    phi: 600,
    kp: 2,
    solar: 'min',
    sep: '',
    sepMode: 'peak',
    sepHours: 48,
    flare: '',
    geoWorst: false,
    stormer: false,
    acr: true,
    tcorr: false,
    nmodel: 'ogo6',
    tab: 'H',
    edges: {},
    jov: true,
    date: new Date().toISOString().slice(0, 10), // today, UTC
    sneut: '',
    shield: 0,
  };
  let res = null;
  const fmtAU = (r) => r.toFixed(r < 10 ? 2 : r < 100 ? 1 : 0) + ' AU';

  // The species tab and its hidden series come from the address (?sp=iron&hide=acr) and go back
  // to it. Hidden series are kept per species, so hiding GCR on Protons leaves Iron alone.
  const hiddenBy = new Map();
  {
    const v = readView(location.search);
    if (v.tab) st.tab = v.tab;
    if (v.hidden.size) hiddenBy.set(st.tab, v.hidden);
  }
  function syncAddress() {
    try {
      const s = writeView(location.search, { tab: st.tab, hidden: hiddenBy.get(st.tab) });
      if (s !== location.search)
        history.replaceState(history.state, '', location.pathname + s + location.hash);
    } catch {
      // the one-file copy on file:// may refuse; the page works the same without it
    }
  }

  // ---- populate controls
  ORBITS.alts.forEach((a) => $('alt').add(new Option(a.toLocaleString('en-US'), a)));
  ORBITS.incs.forEach((i) => $('inc').add(new Option(i + '°', i)));
  $('date').value = st.date;
  $('alt').value = 400;
  $('inc').value = 51.6;
  Object.entries(SR.EVENTS).forEach(([k, e]) => $('sep').add(new Option(e.label, k)));
  SHIELD_THICKNESSES.forEach((t) => $('shield').add(new Option(shellLabel(t), t)));
  TABS.forEach(([id, name]) => $('particle').add(new Option(name, id)));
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
      dateMs: Date.parse(st.date + 'T00:00:00Z') || Date.now(),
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
    $('orbit-ctrls').style.display = st.where === 'orbit' ? 'flex' : 'none';
    $('ip-ctrls').style.display = st.where === 'ip' ? 'flex' : 'none';
    $('circ-ctrls').style.display = st.otype === 'circ' ? 'flex' : 'none';

    $('geo-fs').style.display = st.where === 'orbit' ? 'flex' : 'none';
    $('trap-ctrls').style.display = st.where === 'orbit' ? 'flex' : 'none';
    $('sol-min').setAttribute('aria-pressed', st.solar === 'min');
    $('sol-max').setAttribute('aria-pressed', st.solar === 'max');
    $('phi-v').textContent = st.phi + ' MV';
    $('kp-v').textContent = st.kp;
    $('rau-v').textContent = fmtAU(st.r);
    $('sephr').disabled = st.sepMode !== 'average';
    // an event with no peak on record has no peak spectrum: the option says so and cannot be chosen
    const noPeak = !!st.sep && !SR.EVENTS[st.sep].peak;
    const peakOpt = $('sepmode').querySelector('option[value="peak"]');
    peakOpt.disabled = noPeak;
    peakOpt.textContent = noPeak ? 'Peak flux (none on record)' : 'Peak flux';
    $('sepmode-hint').hidden = !noPeak;
    $('sepmode-hint').textContent = noPeak
      ? `No peak flux is on record for ${SR.EVENTS[st.sep].label}: the event average or the fluence.`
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
    $('dose-label').textContent = dose ? 'and dose' : '';

    // meta line
    const o = orbitEntry();
    const loc =
      st.where === 'ip'
        ? 'Interplanetary, r = ' + fmtAU(st.r)
        : o.label +
          (st.where === 'orbit' ? ' · sunlit ' + Math.round((1 - o.eclipse) * 100) + '% of the time' : '');
    const iss = st.where === 'orbit' && st.otype === 'circ' && st.alt === 400 && st.inc === 51.6;
    const place =
      st.where === 'ip' ? fmtAU(st.r) + ' from the Sun' : iss ? 'ISS orbit · 400 km above Earth' : o.label;
    $('place').textContent =
      place +
      (st.shield ? ' · ' + shellLabel(st.shield) : '') +
      (st.sep || st.sneut || st.flare ? ' · Solar event' : '');
    $('meta').textContent =
      loc +
      ' · φ = ' +
      st.phi +
      ' MV' +
      (st.where === 'orbit' ? ' · Kp ' + st.kp + ' · AP8/AE8 ' + st.solar.toUpperCase() : '') +
      (st.sep
        ? ' · ' + SR.EVENTS[st.sep].label + ' (' + $('sepmode').selectedOptions[0].text.toLowerCase() + ')'
        : '') +
      (st.flare ? ' · ' + st.flare + ' flare' : '') +
      (st.sneut ? ' · solar neutrons ' + st.sneut : '') +
      (st.shield > 0 ? ' · inside ' + st.shield + ' g/cm² Al' : '') +
      ' · ' +
      (st.where === 'orbit' ? 'orbit-averaged ' : '') +
      'omnidirectional flux';

    // tiles: before the first result they hold their places, with the values still to come
    const unitF = 'cm⁻² s⁻¹';
    const TILES = [
      ['Protons > 10 MeV', 'H', 10, 1e5],
      ['Protons > 100 MeV', 'H', 100, 1e5],
      ['Electrons > 1 MeV', 'e-', 1, 1e5],
      ['He > 10 MeV/n', 'He', 10, 1e5],
      ['Fe > 10 MeV/n', 'Fe', 10, 1e5],
      ['Neutrons > 1 MeV', 'n', 1, 1e5],
      ['Photons 10 keV–10 MeV', 'gamma', 0.01, 10],
    ];
    if (!res) {
      $('values').innerHTML = TILES.map(
        ([k]) =>
          '<div class="tile pending"><div class="k">' +
          k +
          '</div><div class="v">…</div><div class="u">' +
          unitF +
          '</div></div>',
      ).join('');
      return;
    }
    const tiles = TILES.map(([k, sp, a, b]) => [k, integ(sp, a, b), unitF]);
    if (dose) {
      tiles.push([
        'Absorbed dose rate in water',
        dose.mGy_day,
        'mGy/day (' + fmt(dose.neutral_mGy_day) + ' from n, γ)',
      ]);
      tiles.push(['Dose equivalent rate', dose.mSv_day, 'mSv/day, ICRP 60 Q(L)']);
    }
    $('values').innerHTML = tiles
      .map(
        ([k, v, u]) =>
          '<div class="tile"><div class="k">' +
          k +
          '</div><div class="v">' +
          fmt(v) +
          '</div><div class="u">' +
          u +
          '</div></div>',
      )
      .join('');

    // flags
    const fl = res.flags.slice();
    if (resFluence)
      fl.push(
        'SEP / solar-neutron event shown as fluence (cm⁻² MeV⁻¹ and cm⁻² per bin). The flux and dose rates exclude this event.',
      );
    $('note-count').textContent = fl.length ? fl.length + (fl.length === 1 ? ' note' : ' notes') : '';
    $('flags').innerHTML = fl.map((f) => '<div class="flag">' + f + '</div>').join('');

    drawChart();
    drawBins();
    drawZ();
  }

  // ---- the chart (apps/shared/chart): series grouped by unit, the bin bands, the menu
  const stamp = (what) =>
    `radiation.space spectrum explorer v${VERSION} (${REVISION}), ${what} ${new Date().toISOString().slice(0, 16)}Z`;
  const chart = createChart($('chart'), {
    x: { type: 'log' },
    y: { type: 'log' },
    label: 'Differential spectrum',
    footer: `radiation.space · v${VERSION}`,
    menu: {
      png: true,
      // every component on the whole grid, also those under the chart's floor
      csv: () =>
        spectrumCSV(res, st.tab, {
          fluence: resFluence,
          header: [stamp('exported'), $('meta').textContent],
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
  // Keep the chart's keyboard-accessible sample table with the other numeric views.
  const samples = chart.el.querySelector('.rsc-table');
  if (samples) {
    samples.querySelector('summary').textContent = 'Values along each curve';
    $('tiles').after(samples);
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
    probe.parentElement.hidden = !lead;
    $('mix').replaceChildren();
    $('other-sources').replaceChildren();
    let reading = '';
    if (lead) {
      const unit = lead.unit === 'rate' ? 'flux' : 'event fluence';
      const energy = plain(Number(lead.x.toPrecision(3)));
      const value = energy + ' ' + energyUnit(chartTab);
      reading = percent(lead.share) + ' of shown ' + unit;
      probe.max = samplesInView.length - 1;
      probe.value = samplesInView.indexOf(lead.x);
      probe.disabled = samplesInView.length === 1;
      probe.setAttribute('aria-valuetext', value + ', ' + name + ', ' + reading);
      $('probe-value').textContent = value;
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

    // The model codes and the exact units stay in the bin tables and downloads.
    const names = {
      gcr: 'Galactic cosmic rays',
      trapped: 'Radiation belts',
      secondary: 'Atmospheric secondaries',
      sep: 'Solar energetic particles',
      albedo: 'Atmospheric albedo',
    };
    for (const line of spec.series) line.label = names[line.id] ?? line.label;
    spec.units.rate.label = spec.units.rate.label.replace('omni flux', 'Differential flux');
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
          : 'Moving from 10¹ to 10² on either axis multiplies the value by ten.';
    $('particle-note').textContent = [particles[sp], hint].filter(Boolean).join(' ');
    // a new species starts from its own hidden series and the app's view; a recompute keeps both
    if (sp !== chartTab) {
      chart.unpin();
      chartTab = sp;
      hoverX = null;
      probeX = null;
      chart.setHidden(hiddenBy.get(sp) ?? new Set());
      chart.setView(null);
    }
    const meta = $('meta').textContent;
    spec.bands.push({ id: 'probe', x0: 1, x1: 1 });
    plotted = spec;
    drawGuide();
    chart.update({
      ...spec,
      title: tabLabel(sp) + ', differential spectrum',
      caption: meta,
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
    $('bin-unit').textContent = binUnitNote(sp, comps, fluence);
    const cols = [...comps, 'total'];
    let h =
      '<thead><tr><th scope="col">Bin (' +
      energyUnit(sp) +
      ')</th>' +
      cols
        .map((c) => '<th scope="col" data-c="' + c + '">' + swatch(c) + binHeader(c, fluence) + '</th>')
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
    const half =
      '<th>Quiet (GCR, ACR, trapped)</th><th>' +
      binHeader('sep', resFluence) +
      '</th><th>' +
      binHeader('total', resFluence) +
      '</th>';
    let h =
      '<thead><tr><th>Element</th>' + half + '<th class="el">Element</th>' + half + '</tr></thead><tbody>';
    const cells = SR.EL.map((sp) => {
      const d = res.data[sp] || {};
      let q = 0;
      for (const c in d) if (c !== 'sep') q += integ(sp, thr, 1e5, c);
      return [sp, q, d.sep ? integ(sp, thr, 1e5, 'sep') : 0];
    });
    for (let i = 0; i < 14; i++) {
      h +=
        '<tr>' +
        [cells[i], cells[i + 14]]
          .map(
            ([sp, g, s]) =>
              '<td class="el">' +
              sp +
              '</td><td>' +
              fmt(g) +
              '</td><td class="' +
              (s ? '' : 'zero') +
              '">' +
              fmt(s) +
              '</td><td>' +
              fmt(g + (resFluence ? 0 : s)) +
              '</td>',
          )
          .join('') +
        '</tr>';
    }
    $('ztab').innerHTML = h + '</tbody>';
  }

  // ---- events
  const on = (id, ev, f) => $(id).addEventListener(ev, f);
  on('reg-orbit', 'click', () => {
    st.where = 'orbit';
    compute();
  });
  on('reg-ip', 'click', () => {
    st.where = 'ip';
    compute();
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
    compute();
  });
  on('alt', 'change', (e) => {
    st.alt = +e.target.value;
    compute();
  });
  on('inc', 'change', (e) => {
    st.inc = +e.target.value;
    compute();
  });
  on('rau', 'input', (e) => {
    st.r = Math.pow(10, +e.target.value);
    render_r();
  });
  let rTimer = null;
  function render_r() {
    $('rau-v').textContent = fmtAU(st.r);
    clearTimeout(rTimer);
    rTimer = setTimeout(compute, 60);
  }
  document.querySelectorAll('[data-r]').forEach(
    (b) =>
      (b.onclick = () => {
        st.r = +b.dataset.r;
        $('rau').value = Math.log10(st.r);
        compute();
      }),
  );
  let pTimer = null;
  on('phi', 'input', (e) => {
    st.phi = +e.target.value;
    $('phi-v').textContent = st.phi + ' MV';
    clearTimeout(pTimer);
    pTimer = setTimeout(compute, 60);
  });
  document.querySelectorAll('[data-phi]').forEach(
    (b) =>
      (b.onclick = () => {
        st.phi = +b.dataset.phi;
        $('phi').value = st.phi;
        compute();
      }),
  );
  on('sol-min', 'click', () => {
    st.solar = 'min';
    compute();
  });
  on('sol-max', 'click', () => {
    st.solar = 'max';
    compute();
  });
  on('kp', 'input', (e) => {
    st.kp = +e.target.value;
    compute();
  });
  on('stormer', 'change', (e) => {
    st.stormer = e.target.checked;
    compute();
  });
  on('geow', 'change', (e) => {
    st.geoWorst = e.target.checked;
    compute();
  });
  on('sep', 'change', (e) => {
    st.sep = e.target.value;
    if (st.sep && !SR.EVENTS[st.sep].peak && st.sepMode === 'peak') {
      st.sepMode = 'average';
      $('sepmode').value = 'average';
    }
    compute();
  });
  on('sepmode', 'change', (e) => {
    st.sepMode = e.target.value;
    compute();
  });
  on('sephr', 'change', (e) => {
    st.sepHours = Math.max(1, +e.target.value || 48);
    compute();
  });
  on('flare', 'change', (e) => {
    st.flare = e.target.value;
    compute();
  });
  on('sneut', 'change', (e) => {
    st.sneut = e.target.value;
    compute();
  });
  on('jov', 'change', (e) => {
    st.jov = e.target.checked;
    compute();
  });
  on('date', 'change', (e) => {
    st.date = e.target.value || new Date().toISOString().slice(0, 10);
    compute();
  });
  on('shield', 'change', (e) => {
    st.shield = +e.target.value;
    compute();
  });
  on('acr', 'change', (e) => {
    st.acr = e.target.checked;
    compute();
  });
  on('tcorr', 'change', (e) => {
    st.tcorr = e.target.checked;
    compute();
  });
  on('nmodel', 'change', (e) => {
    st.nmodel = e.target.value;
    compute();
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
    const csv = binsCSV(t, { fluence: resFluence, header: [stamp('exported'), $('meta').textContent] });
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
})();
