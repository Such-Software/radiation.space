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
function histogram(canvas, run, other, key, value, cursor) {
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
  const base = h - 43;
  c.font = '13px "IBM Plex Sans",sans-serif';
  c.textAlign = 'right';
  for (const tick of [0, Math.round(peak / 2), peak]) {
    const y = base - (tick * (h - 65)) / peak;
    c.fillStyle = '#9cbbcc';
    c.fillText(tick, 22, y + 4);
    c.fillStyle = '#90bafa35';
    c.fillRect(26, y, w - 26, 1);
  }
  c.fillStyle = '#84f1ce47';
  c.fillRect(x(cursor) - step / 2, 20, step, base - 20);
  c.textAlign = 'center';
  for (let i = 0; i <= max; i++) {
    for (const [d, color, shift] of [
      [a, '#84f1ce', -0.45],
      [b, '#bc9afe', 0],
    ]) {
      const height = ((h - 65) * (d.histogram[i] || 0)) / peak;
      c.fillStyle = color;
      c.fillRect(x(i) + step * shift, base - height, 0.44 * step, height);
    }
    if (i % Math.max(1, Math.ceil(30 / step)) === 0) {
      c.fillStyle = '#becddd';
      c.fillText(i, x(i), h - 25);
    }
  }
  c.fillStyle = '#c5d8e9';
  c.fillText(metrics[key][0] + ' per reaction', w / 2, h - 4);
  c.fillStyle = '#ffcf79';
  c.beginPath();
  c.moveTo(x(value), 17);
  c.lineTo(x(value) - 5, 7);
  c.lineTo(x(value) + 5, 7);
  c.fill();
  return { max, step };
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
  let cursor, bins;
  function draw() {
    const other = data.runs.find((r) => r.projectile === run.projectile && r !== run);
    bins = histogram(
      body.querySelector('canvas'),
      run,
      other,
      key,
      result.products.filter(metrics[key][1]).length,
      cursor,
    );
  }
  function show(which) {
    tab = which;
    observer.disconnect();
    $('reportTitle').textContent =
      which === 'read'
        ? 'Reading the display'
        : which === 'yields'
          ? beamName(run) + ' + Al-27'
          : beamName(run) + ' · Event ' + (index + 1);
    for (const name of ['balance', 'yields', 'products'])
      $(name).setAttribute('aria-pressed', which === name);
    body.replaceChildren();
    const help = (label, paragraphs) => {
      const button = el('button', label);
      button.id = 'explainReport';
      button.onclick = () => {
        observer.disconnect();
        const back = el('button', 'Back to ' + $(which).textContent);
        back.id = 'backReport';
        back.onclick = () => {
          show(which);
          $('explainReport').focus();
        };
        body.replaceChildren(...paragraphs.map((p) => el('p', p)), back);
        modal.scrollTop = 0;
        back.focus({ preventScroll: true });
      };
      return button;
    };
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
        el('small', 'Use the menu for grazing or head-on geometry. Each replay shows one saved reaction.'),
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
      chart.tabIndex = 0;
      chart.setAttribute('role', 'slider');
      chart.setAttribute('aria-label', 'Products per reaction. Use arrow keys to inspect counts.');
      chart.setAttribute('aria-valuemin', '0');
      chart.setAttribute('aria-valuemax', Math.max(run.summary[key].max, other.summary[key].max));

      const rows = [run, other];
      const stats = table([
        ['GeV/n', 'Mean', 'Range', 'Matches'],
        ...rows.map((r) => [
          r.gevPerN,
          r.summary[key].mean.toFixed(2),
          r.summary[key].min + '–' + r.summary[key].max,
          '',
        ]),
      ]);
      stats.className = 'yieldStats';
      const inspect = (n) => {
        cursor = n;
        const matches = rows.map((r) => r.summary[key].histogram[n] || 0);
        const label = 'Count ' + n;
        stats.rows[0].cells[3].textContent = 'Exactly ' + n;
        rows.forEach((r, i) => {
          stats.rows[i + 1].cells[3].textContent = matches[i] + '/' + r.reactions;
        });
        chart.setAttribute('aria-valuenow', n);
        chart.setAttribute(
          'aria-valuetext',
          label +
            '. ' +
            rows
              .map(
                (r, i) =>
                  matches[i] + ' of ' + r.reactions + ' reactions at ' + r.gevPerN + ' GeV per nucleon',
              )
              .join('. '),
        );
        draw();
      };
      const point = (e) => {
        if (!bins) return;
        const x = e.clientX - chart.getBoundingClientRect().left;
        inspect(Math.max(0, Math.min(bins.max, Math.floor((x - 28) / bins.step))));
      };
      chart.onpointerdown = point;
      chart.onpointermove = (e) => {
        if (e.pointerType === 'mouse' || e.buttons) point(e);
      };
      chart.onpointerleave = (e) => {
        if (e.pointerType === 'mouse') inspect(count);
      };
      chart.onkeydown = (e) => {
        if (!bins) return;
        const keys = {
          ArrowLeft: cursor - 1,
          ArrowRight: cursor + 1,
          ArrowDown: cursor - 1,
          ArrowUp: cursor + 1,
          Home: 0,
          End: bins.max,
        };
        if (Object.hasOwn(keys, e.key)) {
          e.preventDefault();
          inspect(Math.max(0, Math.min(bins.max, keys[e.key])));
        }
      };
      const selected = el(
        'strong',
        '▼ Event ' + (index + 1) + ' · ' + count + ' at ' + run.gevPerN + ' GeV/n',
      );
      selected.className = 'yieldEvent';
      body.append(
        selector,
        selected,
        el('small', 'Height counts reactions (128 per energy). Tap a bar.'),
        chart,

        stats,
        help('How to read yields', [
          'Each color shows a beam energy per nucleon. Taller bars mean more reactions produced that count.',
          'Read across for the count per reaction. The mean includes zeros. Each fragment counts once, regardless of size.',
          'Gold marks your event.',
        ]),
      );
      inspect(count);
      observer.observe(chart);
    }
    if (which === 'balance') {
      const { incoming: a, outgoing: b, deposit: d, residual: z } = result.audit;
      const f = (x) => (Math.abs(x) < 1e-7 ? '<10⁻⁷' : number(x));
      const rounded = (x) => (Math.abs(x) < 0.005 ? '0.00' : x.toFixed(2));
      body.append(
        el('strong', 'Conservation · ' + result.frame.toUpperCase()),
        table([
          ['Quantity', 'In', 'Out', 'Residual'],
          ['Charge (e)', a.z, b.z, z.z],
          ['Baryons', a.a, b.a, z.a],
          ['E (MeV)', a.energy.toFixed(2), b.energy.toFixed(2), f(z.energy)],
          ...['px', 'py', 'pz'].map((k) => [k, rounded(a[k]), rounded(b[k]), f(z[k])]),
        ]),
        el('small', 'Residual = In − Out − deposit (' + number(d.energy) + ' MeV). Zero means agreement.'),
        help('Explain balance', [
          'Charge uses proton units. Baryons count free and bound protons and neutrons.',
          'E includes rest energy. Momentum (MeV/c) runs along the beam (x) and across it (y, z).',
          'A negative residual means the outgoing total is higher. We subtract before rounding.',
        ]),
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
