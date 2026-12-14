import { reaction } from '../../collisions/src/reactions.js';
import { energy, degrees, number, runKey, beamName } from './particles.js';

const $ = (id) => document.getElementById(id);
const metrics = {
  multiplicity: ['All products', () => true],
  neutrons: ['Free neutrons', (p) => p.species === 'neutron'],
  protons: ['Free protons', (p) => p.species === 'proton'],
  fragments: ['Nuclei (A ≥ 2)', (p) => p.a >= 2],
  photons: ['Photons', (p) => p.species === 'gamma'],
};
const el = (tag, str) => {
  const item = document.createElement(tag);
  if (str !== undefined) item.textContent = str;
  return item;
};
function histogram(canvas, run, other, key, value) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w) return;
  const r = Math.min(devicePixelRatio, 2);
  canvas.width = w * r;
  canvas.height = h * r;
  const c = canvas.getContext('2d');
  c.scale(r, r);
  const a = run.summary[key],
    b = other.summary[key];
  const max = Math.max(a.max, b.max, 1);
  const peak = Math.max(...Object.values(a.histogram), ...Object.values(b.histogram));
  const step = (w - 36) / (max + 1);
  const x = (i) => 28 + (i + 0.5) * step;
  const base = h - 23;
  c.font = '13px "IBM Plex Sans",sans-serif';
  c.textAlign = 'right';
  for (const tick of [0, Math.round(peak / 2), peak]) {
    const y = base - (tick * (h - 45)) / peak;
    c.fillStyle = '#9cbbcc';
    c.fillText(tick, 22, y + 4);
    c.fillStyle = '#90bafa35';
    c.fillRect(26, y, w - 26, 1);
  }
  c.textAlign = 'center';
  for (let i = 0; i <= max; i++) {
    for (const [d, color, shift] of [
      [a, '#84f1ce', -0.45],
      [b, '#bc9afe', 0],
    ]) {
      const height = ((h - 45) * (d.histogram[i] || 0)) / peak;
      c.fillStyle = color;
      c.fillRect(x(i) + step * shift, base - height, 0.44 * step, height);
    }
    if (i % Math.max(1, Math.ceil(30 / step)) === 0) {
      c.fillStyle = '#becddd';
      c.fillText(i, x(i), h - 5);
    }
  }
  c.fillStyle = '#ffcf79';
  c.beginPath();
  c.moveTo(x(value), 17);
  c.lineTo(x(value) - 5, 7);
  c.lineTo(x(value) + 5, 7);
  c.fill();
}
function table(rows) {
  const t = el('table');
  for (const [i, row] of rows.entries()) {
    const tr = t.insertRow();
    for (const value of row) tr.append(el(i ? 'td' : 'th', value));
  }
  return t;
}
export function createReport(data, select, follow) {
  const modal = $('analysis'),
    body = $('report');
  let run,
    result,
    index,
    particle,
    key = 'multiplicity',
    page = 0,
    tab;
  const observer = new ResizeObserver((entries) => {
    if (tab === 'yields' && entries[0].target.isConnected) draw();
  });
  function draw() {
    const other = data.runs.find((r) => r.projectile === run.projectile && r !== run);
    histogram(body.querySelector('canvas'), run, other, key, result.products.filter(metrics[key][1]).length);
  }
  function show(which) {
    tab = which;
    observer.disconnect();
    $('reportTitle').textContent =
      which === 'read' ? 'Reading the display' : beamName(run) + ' + Al-27 / ' + (index + 1);
    for (const name of ['balance', 'yields', 'products'])
      $(name).setAttribute('aria-pressed', which === name);
    body.replaceChildren();
    if (which === 'particle') {
      const p = result.products[particle];
      const lab = reaction(run.events[index], 'lab').products[particle];
      const cm = reaction(run.events[index], 'cm').products[particle];
      const pair = (label, fn) => [label, fn(lab), fn(cm)];
      $('reportTitle').textContent = p.name + ' · #' + (particle + 1);
      const identity =
        p.a >= 2
          ? p.z +
            ' protons · ' +
            (p.a - p.z) +
            ' neutrons' +
            (p.name.endsWith('*') ? ' · excited nucleus' : '')
          : p.a === 1
            ? 'Free nucleon'
            : p.species === 'gamma'
              ? 'Electromagnetic radiation'
              : 'Meson';
      const nice = (n) => (n === 0 ? '0' : +n.toPrecision(5));
      body.append(
        el('strong', identity),
        el('p', 'Charge ' + p.z + 'e · Rest energy ' + nice(p.mass) + ' MeV'),
        table([
          ['Quantity', 'Lab', 'CM'],
          pair('K (MeV)', (q) => nice(q.kinetic)),
          pair('Speed (c)', (q) => nice(q.beta)),
          pair('Beam angle', (q) => (q.angle === null ? '—' : q.angle.toFixed(2) + '°')),
          ...['px', 'py', 'pz'].map((axis) => pair(axis, (q) => nice(q[axis]))),
        ]),
        el('small', 'K denotes kinetic energy. Momentum components in MeV/c. The beam defines +x.'),
      );
    }
    if (which === 'read') {
      body.append(
        el('p', 'Geant4 samples nuclear reactions. The approach is schematic. Ray length encodes speed.'),
        el('p', 'Select a ray. Compare it in Lab and center of momentum (CM).'),
        el('small', 'Geometry explores offsets separately.'),
        Object.assign(el('button', 'Follow neutron · event 1'), {
          onclick: () => {
            modal.close();
            follow();
          },
        }),
      );
    }
    if (which === 'yields') {
      const selector = el('select');
      selector.setAttribute('aria-label', 'Product count distribution');
      for (const [id, [name]] of Object.entries(metrics)) selector.add(new Option(name, id));
      selector.value = key;
      selector.onchange = () => {
        key = selector.value;
        show(tab);
        body.querySelector('select').focus();
      };
      const other = data.runs.find((r) => r.projectile === run.projectile && r !== run);
      const count = result.products.filter(metrics[key][1]).length;
      const chart = el('canvas');
      chart.setAttribute('aria-label', 'Histogram of event frequency by product count for both energies');
      const legend = el('p');
      for (const [r, color] of [
        [run, '#84f1ce'],
        [other, '#bc9afe'],
      ]) {
        const s = el('span', '■ ' + r.gevPerN + ' GeV/n   ');
        s.style.color = color;
        legend.append(s);
      }
      body.append(
        selector,
        el('p', 'Counts in ' + run.reactions + ' reactions. Height counts events.'),
        legend,
        chart,
        el(
          'strong',
          '▼ This event · ' +
            count +
            '   (' +
            (run.summary[key].histogram[count] || 0) +
            ' of ' +
            run.reactions +
            ' match)',
        ),
        table([
          ['GeV/n', 'Mean', 'Min', 'Max'],
          ...[run, other].map((r) => [
            r.gevPerN,
            r.summary[key].mean.toFixed(2),
            r.summary[key].min,
            r.summary[key].max,
          ]),
        ]),
      );
      observer.observe(chart);
    }
    if (which === 'balance') {
      const { incoming: a, outgoing: b, deposit: d, residual: z } = result.audit;
      const f = (x) => (Math.abs(x) < 1e-7 ? '<10⁻⁷' : number(x));
      body.append(
        el('p', 'Balance · ' + result.frame.toUpperCase()),
        table([
          ['Quantity', 'In', 'Out', 'Residual'],
          ['Charge (e)', a.z, b.z, z.z],
          ['Baryons', a.a, b.a, z.a],
          ['E (MeV)', a.energy.toFixed(2), b.energy.toFixed(2), f(z.energy)],
          ...['px', 'py', 'pz'].map((k) => [k, a[k].toFixed(2), b[k].toFixed(2), f(z[k])]),
        ]),
        el(
          'small',
          'E includes rest energy. Momentum in MeV/c. Deposit (' + number(d.energy) + ' MeV) subtracted.',
        ),
      );
    }
    if (which === 'products') {
      const n = 4,
        last = Math.ceil(result.products.length / n);
      page = Math.min(page, last - 1);
      const items = el('div');
      items.className = 'products';
      for (const p of result.products.slice(n * page, n * page + n)) {
        const row = el('button');
        row.className = 'product';
        row.style.setProperty('--swatch', p.color);
        row.append(
          el('span', p.index + 1 + ' ' + p.name),
          el('span', energy(p.kinetic)),
          el('span', degrees(p)),
        );
        row.onclick = () => {
          modal.close();
          select(p.index);
        };
        items.append(row);
      }
      const pager = el('div');
      pager.className = 'ePager';
      for (const [sign, name] of [
        [-1, '‹'],
        [1, '›'],
      ]) {
        const arrow = el('button', name);
        arrow.setAttribute('aria-label', sign === 1 ? 'Next products' : 'Previous products');
        arrow.onclick = () => {
          page = (page + last + sign) % last;
          show(tab);
        };
        pager.append(arrow);
        if (sign === -1) pager.append(el('span', page + 1 + '/' + last));
      }
      body.append(el('small', result.frame.toUpperCase() + ' · kinetic energy · beam angle'), items, pager);
    }
    modal.scrollTop = 0;
  }
  for (const id of ['yields', 'balance', 'products']) $(id).onclick = () => show(id);
  $('export').onclick = () => {
    const e = run.events[index];
    const payload = {
      schema: data.schema,
      provenance: data.provenance,
      run: runKey(run),
      seed: run.seed,
      ordinal: index + 1,
      event: e,
    };
    const link = el('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
    link.download = runKey(run) + '-event-' + (index + 1) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };
  return (r, i, state, view, selected) => {
    particle = selected;
    run = r;
    index = i;
    result = state;
    page = 0;
    modal.showModal();
    show(view);
  };
}
