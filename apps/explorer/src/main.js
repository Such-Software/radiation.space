import Plotly from 'plotly.js-dist-min';
import * as SR from '../../../model/index.js';
import ORBITS from '../../../data/orbit_data.json' with { type: 'json' };
import SHIELD from '../../../data/shield_data.json' with { type: 'json' };

(function () {
  const $ = (id) => document.getElementById(id);
  const COMP = {
    gcr: ['GCR', '--s-gcr'],
    acr: ['Anomalous cosmic rays', '--s-gcr'],
    sep: ['SEP', '--s-sep'],
    trapped: ['Trapped (AP8/AE8)', '--s-trapped'],
    albedo: ['Atmospheric albedo', '--s-albedo'],
    secondary: ['Secondary (splash/re-entrant)', '--s-secondary'],
    cxb: ['Cosmic X/γ background', '--s-cxb'],
    solar: ['Sun, quiet continuum', '--s-solar'],
    flare: ['Sun, flare', '--s-solar'],
    solar_wind: ['Solar wind', '--s-plasma'],
    geo_plasma: ['GEO hot plasma (worst case)', '--s-plasma'],
    jovian: ['Jovian electrons', '--s-albedo'],
    solar_n: ['Solar-flare neutrons', '--s-sep'],
    trapped_acr: ['Trapped ACR', '--s-trapped'],
    flare_hxr: ['Flare hard X-rays', '--s-solar'],
    flare_lines: ['Flare γ lines', '--s-solar'],
  };
  const DASH = {
    flare: 'dash',
    geo_plasma: 'dash',
    acr: 'dash',
    jovian: 'dash',
    solar_n: 'dot',
    trapped_acr: 'dash',
    flare_hxr: 'dashdot',
    flare_lines: 'dot',
  };
  const EVENT_COMPS = ['sep', 'solar_n'];
  const TABS = [
    ['gamma', 'Photons'],
    ['n', 'Neutrons'],
    ['e-', 'Electrons'],
    ['e+', 'Positrons'],
    ['H', 'Protons'],
    ['He', 'Helium'],
    ['C', 'Carbon'],
    ['O', 'Oxygen'],
    ['Si', 'Silicon'],
    ['Fe', 'Iron'],
    ['pi', 'Pions'],
  ];
  const DEF_EDGES = {
    gamma: '0.001, 0.01, 0.1, 1, 10, 100, 1000',
    n: '0.01, 0.1, 1, 10, 100, 1000',
    'e-': '1e-5, 0.001, 0.04, 0.1, 0.5, 1, 2, 7, 100, 10000',
    'e+': '1, 10, 100, 1000, 10000',
    H: '1e-5, 0.1, 1, 10, 30, 100, 400, 1000, 10000, 100000',
  };
  const ion = (sp) => !['gamma', 'n', 'e-', 'e+', 'pi', 'mu'].includes(sp);
  const css = (v) => getComputedStyle(document.documentElement).getPropertyValue(v).trim();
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
    tcorr: true,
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

  // ---- populate controls
  ORBITS.alts.forEach((a) => $('alt').add(new Option(a.toLocaleString('en-US'), a)));
  ORBITS.incs.forEach((i) => $('inc').add(new Option(i + '°', i)));
  $('date').value = st.date;
  $('alt').value = 400;
  $('inc').value = 51.6;
  Object.entries(SR.EVENTS).forEach(([k, e]) => $('sep').add(new Option(e.label, k)));
  if (typeof SHIELD !== 'undefined')
    SHIELD.thicknesses.forEach((t) =>
      $('shield').add(new Option(t + ' g/cm² Al (' + ((t / 2.699) * 10).toPrecision(2) + ' mm)', t)),
    );
  else {
    $('shield').disabled = true;
    $('shield-hint').textContent = 'Shielding data not loaded.';
  }
  TABS.forEach(([k, l]) => {
    const b = document.createElement('button');
    b.textContent = l;
    b.setAttribute('role', 'tab');
    b.dataset.k = k;
    b.onclick = () => {
      st.tab = k;
      render();
    };
    $('tabs').appendChild(b);
  });

  const fmt = (v) => {
    if (!isFinite(v) || v === 0) return '0';
    const a = Math.abs(v);
    if (a >= 1e4 || a < 1e-2) return v.toExponential(2).replace('e+', 'e');
    return v.toPrecision(3);
  };
  const orbitEntry = () => {
    const key = st.otype === 'circ' ? 'c_' + st.alt + '_' + st.inc : st.otype;
    return ORBITS.orbits.find((o) => o.key === key);
  };
  const parseEdges = (s) =>
    s
      .split(/[,\s]+/)
      .map(Number)
      .filter((x) => isFinite(x) && x > 0)
      .sort((a, b) => a - b);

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
  const fluenceMode = () => (st.sep || st.sneut) && st.sepMode === 'fluence';
  function totalOf(sp) {
    const t = new Float64Array(res.E.length),
      d = res.data[sp] || {};
    for (const c in d) {
      if (EVENT_COMPS.includes(c) && fluenceMode()) continue;
      for (let i = 0; i < t.length; i++) t[i] += d[c][i];
    }
    return t;
  }
  const integ = (sp, a, b, comp) =>
    SR.integrate(
      res.E,
      comp ? (res.data[sp] || {})[comp] || new Float64Array(res.E.length) : totalOf(sp),
      a,
      b,
    );

  let dose = null;
  function compute() {
    const r0 = SR.evaluate(scenario());
    if (st.shield > 0 && typeof SHIELD !== 'undefined') {
      // event components in fluence mode are folded too (fold is linear); totals still exclude them
      res = SR.shield(r0, st.shield, SHIELD);
      dose = SR.dose(res, SHIELD, EVENT_COMPS, fluenceMode());
    } else {
      res = r0;
      dose = null;
    }
    render();
  }

  function render() {
    // controls state
    $('reg-orbit').setAttribute('aria-pressed', st.where === 'orbit');
    $('reg-ip').setAttribute('aria-pressed', st.where === 'ip');
    $('orbit-ctrls').style.display = st.where === 'orbit' ? 'flex' : 'none';
    $('ip-ctrls').style.display = st.where === 'ip' ? 'flex' : 'none';
    $('circ-ctrls').style.display = st.otype === 'circ' ? 'flex' : 'none';
    $('orbit-chips').style.display = st.otype === 'circ' ? 'flex' : 'none';
    $('geo-fs').style.display = st.where === 'orbit' ? 'flex' : 'none';
    $('trap-ctrls').style.display = st.where === 'orbit' ? 'flex' : 'none';
    $('sol-min').setAttribute('aria-pressed', st.solar === 'min');
    $('sol-max').setAttribute('aria-pressed', st.solar === 'max');
    $('phi-v').textContent = st.phi + ' MV';
    $('kp-v').textContent = st.kp;
    $('rau-v').textContent = fmtAU(st.r);
    $('sephr').disabled = st.sepMode !== 'average';
    [...$('tabs').children].forEach((b) => b.setAttribute('aria-selected', b.dataset.k === st.tab));

    // meta line
    const o = orbitEntry();
    const loc =
      st.where === 'ip'
        ? 'Interplanetary, r = ' + fmtAU(st.r)
        : o.label +
          (st.where === 'orbit' ? ' · sunlit ' + Math.round((1 - o.eclipse) * 100) + '% of the time' : '');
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

    // tiles
    const unitF = 'cm⁻² s⁻¹';
    const tiles = [
      ['Protons > 10 MeV', integ('H', 10, 1e5)],
      ['Protons > 100 MeV', integ('H', 100, 1e5)],
      ['Electrons > 1 MeV', integ('e-', 1, 1e5)],
      ['He > 10 MeV/n', integ('He', 10, 1e5)],
      ['Fe > 10 MeV/n', integ('Fe', 10, 1e5)],
      ['Neutrons > 1 MeV', integ('n', 1, 1e5)],
      ['Photons 10 keV–10 MeV', integ('gamma', 0.01, 10)],
    ].map((t) => [...t, unitF]);
    if (dose) {
      tiles.push([
        'Dose rate (water)',
        dose.mGy_day,
        'mGy/day (' + fmt(dose.neutral_mGy_day) + ' from n, γ)',
      ]);
      tiles.push(['Dose equivalent', dose.mSv_day, 'mSv/day, ICRP 60 Q(L)']);
    }
    $('tiles').innerHTML = tiles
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
    if (fluenceMode())
      fl.push(
        'SEP / solar-neutron event shown as fluence (cm⁻² MeV⁻¹ and cm⁻² per bin). Excluded from totals, tiles and dose, which stay in rate units.',
      );
    $('flags').innerHTML = fl.map((f) => '<div class="flag">' + f + '</div>').join('');

    drawChart();
    drawBins();
    drawZ();
  }

  function drawChart() {
    const sp = st.tab,
      E = res.E,
      d = res.data[sp] || {},
      traces = [];
    const lo = sp === 'gamma' ? 1e-3 : 0;
    const tot = totalOf(sp);
    let ymax = 0;
    for (let i = 0; i < E.length; i++) if (E[i] >= lo) ymax = Math.max(ymax, tot[i]);
    for (const c in d) {
      if (EVENT_COMPS.includes(c) && fluenceMode()) ymax = Math.max(ymax, ...d[c]);
    }
    const floor = ymax * 1e-12;
    const xs = [],
      keep = (i) => E[i] >= lo;
    for (const c of Object.keys(COMP)) {
      if (!d[c]) continue;
      const y = [],
        x = [];
      let mx = 0;
      for (let i = 0; i < E.length; i++)
        if (keep(i)) {
          x.push(E[i]);
          y.push(d[c][i] > floor ? d[c][i] : null);
          mx = Math.max(mx, d[c][i]);
        }
      if (mx <= floor) continue;
      traces.push({
        x,
        y,
        name: COMP[c][0] + (EVENT_COMPS.includes(c) && fluenceMode() ? ' (fluence, cm⁻² MeV⁻¹)' : ''),
        mode: 'lines',
        line: { color: css(COMP[c][1]), width: 2, dash: DASH[c] || 'solid' },
        hovertemplate: '%{y:.3~e}<extra>' + COMP[c][0] + '</extra>',
      });
    }
    if (traces.length > 1) {
      const x = [],
        y = [];
      for (let i = 0; i < E.length; i++)
        if (keep(i)) {
          x.push(E[i]);
          y.push(tot[i] > floor ? tot[i] : null);
        }
      traces.push({
        x,
        y,
        name: 'Total',
        mode: 'lines',
        line: { color: css('--s-total'), width: 1 },
        hovertemplate: '%{y:.3~e}<extra>Total</extra>',
      });
    }
    let xmin = Infinity,
      xmax = 0;
    traces.forEach((t) =>
      t.x.forEach((v, i) => {
        if (t.y[i] != null) {
          xmin = Math.min(xmin, v);
          xmax = Math.max(xmax, v);
        }
      }),
    );
    const unit = ion(sp) && sp !== 'H' ? 'MeV/n' : 'MeV';
    $('chart-title').textContent =
      TABS.find((t) => t[0] === sp)[1] + (sp === 'gamma' ? ' (X/γ, ≥ 1 keV; sunlight is in the table)' : '');
    const ink2 = css('--ink-2'),
      line = css('--line'),
      muted = css('--muted');
    const ax = (title, range) => ({
      type: 'log',
      title: { text: title, font: { size: 12, color: ink2 } },
      gridcolor: line,
      zeroline: false,
      linecolor: line,
      tickfont: { color: muted, size: 11 },
      exponentformat: 'power',
      range,
    });
    const layout = {
      paper_bgcolor: 'rgba(0,0,0,0)',
      plot_bgcolor: 'rgba(0,0,0,0)',
      margin: { l: 70, r: 16, t: 10, b: 52 },
      font: { family: css('--font-body'), color: ink2 },
      hovermode: 'x unified',
      hoverlabel: { bgcolor: css('--panel'), bordercolor: line, font: { color: css('--ink') } },
      xaxis: ax(
        'kinetic energy (' + unit + ')',
        traces.length ? [Math.log10(xmin) - 0.2, Math.log10(xmax) + 0.2] : undefined,
      ),
      yaxis: ax(
        'omni flux (cm⁻² s⁻¹ ' + unit + '⁻¹)',
        ymax > 0 ? [Math.log10(floor), Math.log10(ymax) + 0.5] : undefined,
      ),
      legend: { orientation: 'h', y: -0.2, font: { size: 12, color: ink2 } },
      showlegend: true,
    };
    if (!traces.length)
      layout.annotations = [
        {
          text: 'None at this location',
          showarrow: false,
          xref: 'paper',
          yref: 'paper',
          x: 0.5,
          y: 0.5,
          font: { color: muted, size: 14 },
        },
      ];
    Plotly.react('chart', traces, layout, {
      displaylogo: false,
      responsive: true,
      modeBarButtonsToRemove: ['lasso2d', 'select2d'],
    });
  }

  function edgesFor(sp) {
    return (
      st.edges[sp] ||
      DEF_EDGES[sp] ||
      (ion(sp) ? '1, 10, 30, 100, 300, 1000, 3000, 10000, 100000' : DEF_EDGES.H)
    );
  }
  function binRows() {
    const sp = st.tab,
      ed = parseEdges(edgesFor(sp)),
      d = res.data[sp] || {},
      comps = Object.keys(COMP).filter((c) => d[c]);
    const rows = [];
    for (let k = 0; k < ed.length - 1; k++) {
      const r = { lo: ed[k], hi: ed[k + 1] };
      comps.forEach((c) => (r[c] = integ(sp, ed[k], ed[k + 1], c)));
      r.total = integ(sp, ed[k], ed[k + 1]);
      rows.push(r);
    }
    return { sp, comps, rows };
  }
  function drawBins() {
    $('edges').value = edgesFor(st.tab);
    const { sp, comps, rows } = binRows(),
      unit = ion(sp) && sp !== 'H' ? 'MeV/n' : 'MeV';
    $('bin-unit').textContent = '· ' + TABS.find((t) => t[0] === sp)[1].toLowerCase() + ', cm⁻² s⁻¹ per bin';
    let h =
      '<thead><tr><th>Bin (' +
      unit +
      ')</th>' +
      comps
        .map(
          (c) =>
            '<th><span class="swatch" style="background:' +
            css(COMP[c][1]) +
            '"></span>' +
            COMP[c][0] +
            '</th>',
        )
        .join('') +
      '<th>Total</th></tr></thead><tbody>';
    rows.forEach((r) => {
      h +=
        '<tr><td>' +
        fmt(r.lo) +
        ' – ' +
        fmt(r.hi) +
        '</td>' +
        comps.map((c) => '<td class="' + (r[c] ? '' : 'zero') + '">' + fmt(r[c]) + '</td>').join('') +
        '<td class="' +
        (r.total ? '' : 'zero') +
        '">' +
        fmt(r.total) +
        '</td></tr>';
    });
    $('bins').innerHTML = h + '</tbody>';
  }
  function drawZ() {
    const thr = Math.max(parseFloat($('zthr').value) || 10, 1e-3);
    let h =
      '<thead><tr><th>Element</th><th>Quiet (GCR, ACR, trapped)</th><th>SEP</th><th>Total</th><th class="el">Element</th><th>Quiet (GCR, ACR, trapped)</th><th>SEP</th><th>Total</th></tr></thead><tbody>';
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
              fmt(g + (fluenceMode() ? 0 : s)) +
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
  document.querySelectorAll('#orbit-chips .chip').forEach(
    (b) =>
      (b.onclick = () => {
        st.otype = 'circ';
        $('otype').value = 'circ';
        st.alt = +b.dataset.a;
        st.inc = +b.dataset.i;
        $('alt').value = st.alt;
        $('inc').value = st.inc;
        compute();
      }),
  );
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
    drawBins();
  });
  on('zthr', 'change', drawZ);
  on('copy', 'click', async () => {
    const { sp, comps, rows } = binRows();
    const head =
      '# ' +
      $('meta').textContent +
      '\n# species ' +
      sp +
      ', omni flux per bin (cm^-2 s^-1); nuclei bins in MeV/n\nE_lo,E_hi,' +
      comps.join(',') +
      ',total\n';
    const csv =
      head +
      rows
        .map((r) =>
          [r.lo, r.hi, ...comps.map((c) => r[c]), r.total]
            .map((v) => (typeof v === 'number' ? v.toExponential(4) : v))
            .join(','),
        )
        .join('\n');
    try {
      await navigator.clipboard.writeText(csv);
      $('copy').textContent = 'Copied';
    } catch (e) {
      $('copy').textContent = 'Copy blocked';
    }
    setTimeout(() => ($('copy').textContent = 'Copy CSV'), 1500);
  });
  window.matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => render());
  new MutationObserver(() => render()).observe(document.documentElement, {
    attributes: true,
    attributeFilter: ['data-theme'],
  });
  compute();
})();
