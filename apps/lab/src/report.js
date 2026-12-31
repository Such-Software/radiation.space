import { eventOffset } from './impact-data.js';
import { reaction } from '../../collisions/src/reactions.js';
import { energy, degrees, number, runKey, beamName } from './particles.js';
import { say } from '../../collisions/src/units.js';
import { termNode } from '../../shared/terms/term.js';

const $ = (id) => document.getElementById(id);
const metrics = {
  multiplicity: ['All products', () => true],
  neutrons: ['Free neutrons', (p) => p.species === 'neutron'],
  protons: ['Free protons', (p) => p.species === 'proton'],
  fragments: ['Nuclei (2 or more nucleons)', (p) => p.a >= 2],
  photons: ['Photons', (p) => p.species === 'gamma'],
};
function noun(key, n) {
  const root = {
    multiplicity: 'product',
    fragments: 'fragment',
    neutrons: 'free neutron',
    protons: 'free proton',
    photons: 'photon',
  }[key];
  return root + (n === 1 ? '' : 's');
}
const el = (tag, str) => {
  const item = document.createElement(tag);
  if (str !== undefined) say(item, str);
  return item;
};
const button = (str, role = '') => {
  const item = el('button');
  item.className = 'rs-btn ' + role;
  if (str !== undefined) item.append(el('span', str));
  return item;
};
const frameName = { lab: 'lab frame', cm: 'center of momentum' };
// One plot per energy so even the widest distributions have a full bar per
// integer count on a phone. Both use the same count and frequency scales.
function histogram(canvas, rows, key, value, cursor) {
  const { width: w, height: h } = canvas.getBoundingClientRect();
  if (!w || !h) return;
  const ratio = Math.min(devicePixelRatio, 2);
  if (canvas.width !== Math.round(w * ratio)) canvas.width = Math.round(w * ratio);
  if (canvas.height !== Math.round(h * ratio)) canvas.height = Math.round(h * ratio);
  const c = canvas.getContext('2d');
  c.setTransform(ratio, 0, 0, ratio, 0, 0);
  c.clearRect(0, 0, w, h);
  const max = Math.max(value, ...rows.map((r) => r.summary[key].max), 1);
  const peak = Math.max(...rows.flatMap((r) => Object.values(r.summary[key].histogram)));
  const left = 30;
  const step = (w - left - 10) / (max + 1);
  const x = (i) => left + (i + 0.5) * step;
  const panel = (h - 42) / 2;
  const height = panel - 33;
  const colors = ['#84f1ce', '#c6aaff'];
  for (const [i, r] of rows.entries()) {
    const frequencies = r.summary[key].histogram;
    const base = (i + 1) * panel - 4;
    const top = base - height;
    c.fillStyle = colors[i];
    c.font = '600 14px "IBM Plex Sans",sans-serif';
    c.textAlign = 'left';
    c.fillText(r.gevPerN + ' GeV/n', left, top - 10);
    c.textAlign = 'right';
    c.fillText((frequencies[cursor] || 0) + ' of ' + r.reactions + ' reactions', w - 6, top - 10);
    c.font = '14px "IBM Plex Sans",sans-serif';
    for (const tick of [0, peak]) {
      const y = base - (tick / peak) * height;
      c.fillStyle = '#b6cbe0';
      c.fillText(tick, left - 7, y + 4);
      c.fillStyle = '#90bafa3d';
      c.fillRect(left, y, step * (max + 1), 1);
    }
    const bar = Math.max(1, Math.min(28, step * 0.79));
    for (let n = 0; n <= max; n++) {
      c.fillStyle = colors[i];
      c.fillRect(x(n) - bar / 2, base, bar, (-height * (frequencies[n] || 0)) / peak);
    }
    // Mark the replay count even when the event falls outside the comparison sample.
    if (!i) {
      c.fillStyle = '#ffcf79';
      c.beginPath();
      c.moveTo(x(value), top + 7);
      c.lineTo(x(value) - 6, top - 2);
      c.lineTo(x(value) + 6, top - 2);
      c.fill();
    }
    c.fillStyle = '#fff2';
    const width = Math.max(6, bar + 4);
    c.fillRect(x(cursor) - width / 2, top, width, height);
    c.fillStyle = '#fff';
    c.fillRect(x(cursor) - 0.75, top, 1.5, height);
  }
  c.textAlign = 'center';
  const stride = [1, 2, 5, 10, 20, 50, 100].find((n) => step * n >= 30) || max;
  const y = h - 25;
  for (let n = 0; n <= max; n += stride) {
    if (Math.abs(x(n) - x(cursor)) < 28) continue;
    c.fillStyle = '#b6cbe0';
    c.fillText(n, x(n), y);
  }
  const pin = Math.min(w - 15, x(cursor));
  c.fillStyle = '#e3edf8';
  c.beginPath();
  c.roundRect(pin - 14, y - 15, 28, 20, 5);
  c.fill();
  c.fillStyle = '#08111c';
  c.fillText(cursor, pin, y);
  c.fillStyle = '#e3edf8';
  c.fillText(metrics[key][0] + ' per reaction', w / 2, h - 3);
  return { left, max, step };
}
function table(rows) {
  const t = el('table');
  for (const [i, row] of rows.entries()) {
    const tr = t.insertRow();
    for (const value of row) {
      const cell = el(i ? 'td' : 'th', value.nodeType ? '' : value);
      if (value.nodeType) cell.append(value);
      tr.append(cell);
    }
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
    if (tab === 'yields' && entries[0].target.isConnected) redraw();
  });
  let cursor, redraw;
  function offsetButton() {
    const offset = eventOffset(runKey(run), run.events[index].id);
    const open = button('Yields for off-center hits · ' + offset.toFixed(2) + ' fm');
    open.classList.add('reportOffset');
    open.setAttribute(
      'aria-label',
      'Yields for off-center hits like event ' +
        (run.events[index].id + 1) +
        ', ' +
        offset.toFixed(2) +
        ' femtometers',
    );
    open.onclick = () => {
      const link = $('impactLink');
      if (tab === 'yields') link.dataset.metric = key;
      modal.close();
      link.click();
      delete link.dataset.metric;
    };
    return open;
  }
  function show(which) {
    tab = which;
    observer.disconnect();
    $('reportTitle').textContent =
      which === 'read'
        ? 'How to read this view'
        : which === 'yields'
          ? beamName(run) + ' on Al-27'
          : beamName(run) + ' · Event ' + (run.events[index].id + 1);
    for (const name of ['balance', 'yields', 'products'])
      $(name).setAttribute('aria-pressed', which === name);
    body.replaceChildren();
    const help = (label, content) => {
      const explain = button(label, 'rs-btn--quiet');
      explain.id = 'explainReport';
      explain.onclick = () => {
        observer.disconnect();
        const back = button('Back to ' + $(which).textContent.toLowerCase());
        back.id = 'backReport';
        back.onclick = () => {
          show(which);
          $('explainReport').focus();
        };
        const notes = el('div');
        notes.className = 'reportNotes';
        notes.setAttribute('aria-live', 'polite');
        const write = (paragraphs) => notes.replaceChildren(...paragraphs.map((p) => el('p', p)));
        body.replaceChildren();
        if (typeof content === 'function') write(content());
        else {
          const topics = el('div');
          topics.className = 'rs-seg reportTopics';
          for (const [name, paragraphs] of Object.entries(content)) {
            const topic = el('button', name);
            topic.onclick = () => {
              for (const t of topics.children) t.setAttribute('aria-pressed', t === topic);
              write(paragraphs);
            };
            topics.append(topic);
          }
          body.append(topics);
          topics.firstChild.click();
        }
        body.append(notes, back);
        modal.scrollTop = 0;
        back.focus({ preventScroll: true });
      };
      return explain;
    };
    if (which === 'particle') {
      const p = result.products[particle];
      const lab = reaction(run.events[index], 'lab').products[particle];
      const cm = reaction(run.events[index], 'cm').products[particle];
      const pair = (label, fn) => [label, fn(lab), fn(cm)];
      $('reportTitle').textContent = p.name + ', product ' + (particle + 1);
      const identity =
        p.a >= 2
          ? p.z +
            (p.z === 1 ? ' proton, ' : ' protons, ') +
            (p.a - p.z) +
            (p.a - p.z === 1 ? ' neutron' : ' neutrons') +
            (p.name.endsWith('*') ? ' (excited)' : '')
          : p.a === 1
            ? 'Free nucleon'
            : p.species === 'gamma'
              ? 'Electromagnetic radiation'
              : 'Meson';
      const nice = (n) => (n === 0 ? '0' : +n.toPrecision(5));
      body.append(
        el('strong', identity),
        el('p', 'Charge ' + (p.z > 0 ? '+' : '') + p.z + ', rest energy ' + nice(p.mass) + ' MeV'),
        table([
          ['Quantity', 'Lab', termNode('cm', 'Center')],
          pair('Energy (MeV)', (q) => nice(q.kinetic)),
          pair('Speed (% of light)', (q) => nice(100 * q.beta)),
          pair('Beam angle', (q) => (q.angle === null ? '—' : q.angle.toFixed(2) + '°')),
          ...['px', 'py', 'pz'].map((axis) => pair('Momentum ' + axis[1], (q) => nice(q[axis]))),
        ]),
        el('small', 'Momentum in MeV/c, beam along +x.'),
        offsetButton(),
      );
    }
    if (which === 'read') {
      body.append(
        el('p', 'Geant4 simulates one inelastic reaction. The approach is schematic.'),
        el(
          'p',
          'Ray length shows speed. Color identifies particle families. Larger dots mark fragments. Glow is decorative.',
        ),
        el('small', 'Select a ray to compare the lab frame with the center of momentum.'),
        Object.assign(button('Follow neutron 1'), {
          onclick: () => {
            modal.close();
            follow();
          },
        }),
      );
    }
    if (which === 'yields') {
      const selector = el('select');
      selector.className = 'rs-select';
      selector.setAttribute('aria-label', 'Product count distribution');
      for (const [id, [name]] of Object.entries(metrics)) selector.add(new Option(name, id));
      selector.value = key;
      selector.onchange = () => {
        key = selector.value;
        cursor = null;
        show(tab);
        body.querySelector('select').focus();
      };
      const other = data.runs.find((r) => r.projectile === run.projectile && r.gevPerN !== run.gevPerN);
      const count = result.products.filter(metrics[key][1]).length;
      const rows = [run, other];
      const max = Math.max(count, ...rows.map((r) => r.summary[key].max), 1);
      const chart = el('canvas');
      chart.tabIndex = 0;
      chart.setAttribute('role', 'slider');
      chart.setAttribute('aria-label', metrics[key][0] + ' per reaction. Use arrow keys to inspect counts.');
      chart.setAttribute('aria-valuemin', '0');
      chart.setAttribute('aria-valuemax', max);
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
      stats.setAttribute('aria-label', 'Yield per reaction at each beam energy');
      const stepper = el('div');
      stepper.className = 'yieldStep';
      const previous = button('−', 'rs-btn--icon');
      const next = button('+', 'rs-btn--icon');
      previous.setAttribute('aria-label', 'Decrease inspected count');
      next.setAttribute('aria-label', 'Increase inspected count');
      const home = button(
        'Event ' +
          (run.events[index].id + 1) +
          ' · ' +
          count +
          ' ' +
          noun(key, count) +
          ' · ' +
          run.gevPerN +
          ' GeV/n',
      );
      home.classList.add('yieldEvent');
      home.setAttribute('aria-label', 'Return to event ' + (run.events[index].id + 1) + ' at count ' + count);
      stepper.append(previous, home, next);
      let bins;
      redraw = () => {
        bins = histogram(chart, rows, key, count, cursor);
      };
      const inspect = (n) => {
        cursor = Math.max(0, Math.min(max, n));
        previous.disabled = cursor === 0;
        next.disabled = cursor === max;
        const matches = rows.map((r) => r.summary[key].histogram[cursor] || 0);
        stats.rows[0].cells[3].textContent = 'With ' + cursor + ' ' + noun(key, cursor);
        rows.forEach((r, i) => {
          stats.rows[i + 1].cells[3].textContent = matches[i] + '/' + r.reactions;
        });
        chart.setAttribute('aria-valuenow', cursor);
        chart.setAttribute(
          'aria-valuetext',
          'Count ' +
            cursor +
            '. ' +
            rows
              .map(
                (r, i) =>
                  matches[i] + ' of ' + r.reactions + ' reactions at ' + r.gevPerN + ' GeV per nucleon',
              )
              .join('. '),
        );
        redraw();
      };
      previous.onclick = () => inspect(cursor - 1);
      next.onclick = () => inspect(cursor + 1);
      home.onclick = () => inspect(count);
      const point = (e) => {
        if (!bins) return;
        const x = e.clientX - chart.getBoundingClientRect().left;
        const n = Math.floor((x - bins.left) / bins.step);
        if (n !== cursor) inspect(n);
      };
      chart.onpointerdown = (e) => {
        if (!e.isPrimary || e.button !== 0) return;
        chart.setPointerCapture(e.pointerId);
        point(e);
      };
      chart.onpointermove = (e) => {
        if (chart.hasPointerCapture(e.pointerId)) point(e);
      };
      chart.onkeydown = (e) => {
        const keys = {
          ArrowLeft: cursor - 1,
          ArrowRight: cursor + 1,
          ArrowDown: cursor - 1,
          ArrowUp: cursor + 1,
          Home: 0,
          End: max,
        };
        if (Object.hasOwn(keys, e.key)) {
          e.preventDefault();
          inspect(keys[e.key]);
        }
      };
      const controls = el('div');
      controls.className = 'reportControls';
      controls.append(
        selector,
        help('How to read yields', () => [
          'Bars count inelastic reactions on aluminum-27. Gold marks the replay count.',
          'At ' +
            run.gevPerN +
            ' GeV/n, ' +
            (run.summary[key].histogram[cursor] || 0) +
            ' of ' +
            run.reactions +
            ' reactions produced exactly ' +
            cursor +
            ' ' +
            noun(key, cursor) +
            '.',
          'The mean includes zeros. Each fragment counts once.',
        ]),
      );
      body.append(
        controls,
        stepper,
        el(
          'small',
          'First ' +
            run.reactions +
            ' inelastic reactions per energy. ' +
            (run.events[index].id >= run.reactions ? 'Replay excluded.' : 'Drag to compare.'),
        ),
        chart,
        stats,
        offsetButton(),
      );
      inspect(cursor ?? count);
      observer.observe(chart);
    }
    if (which === 'balance') {
      const { incoming: a, outgoing: b, deposit: d, residual: z } = result.audit;
      const { projectile, target } = result;
      const f = (x) => {
        if (x === 0) return '0';
        if (Math.abs(x) < 1e-7) return '≈0';
        return number(x).length > 8 ? x.toExponential(2) : number(x);
      };
      const rounded = (x) => (Math.abs(x) < 0.005 ? '0.00' : x.toFixed(2));
      const controls = el('div');
      controls.className = 'reportControls';
      controls.append(
        el('strong', 'Conservation, ' + frameName[result.frame]),
        help('Explain balance', {
          Counts: [
            'Incoming charge in proton units is ' + projectile.z + ' + ' + target.z + ' = ' + a.z + '.',
            'Baryons count free and bound protons and neutrons. ' +
              projectile.a +
              ' + ' +
              target.a +
              ' = ' +
              a.a +
              ' across ' +
              result.products.length +
              ' products.',
            'A negative residual means the outgoing total is higher.',
          ],
          Energy: [
            'Total energy includes rest energy. The local deposit is ' + number(d.energy) + ' MeV.',
            'We subtract before rounding. ' +
              (z.energy === 0
                ? 'Energy balances exactly.'
                : 'The accounted energy is ' +
                  number(Math.abs(z.energy)) +
                  ' MeV ' +
                  (z.energy < 0 ? 'above' : 'below') +
                  ' the incoming energy.'),
            'Small discrepancies remain in the simulation.',
          ],
          Momentum: [
            'We split momentum into components along the beam (x) and across it (y and z). Opposite directions cancel.',
            'We compare each component in MeV/c. The incoming momenta cancel in the center of momentum frame.',
          ],
        }),
      );
      const ledger = table([
        ['Quantity', 'In', 'Out', 'Residual'],
        ['Charge', a.z, b.z, z.z],
        ['Baryons', a.a, b.a, z.a],
        ['Energy (MeV)', a.energy.toFixed(2), b.energy.toFixed(2), f(z.energy)],
        ...['px', 'py', 'pz'].map((k) => ['Momentum ' + k[1], rounded(a[k]), rounded(b[k]), f(z[k])]),
      ]);
      ledger.className = 'balanceLedger';
      ledger.setAttribute('aria-label', 'Conservation at this event. Momentum components in MeV per c.');
      body.append(controls, ledger, el('small', 'Residual = In − Out − deposit. Zero means agreement.'));
    }
    if (which === 'products') {
      const n = 4,
        last = Math.ceil(result.products.length / n);
      page = Math.min(page, last - 1);
      const items = el('div');
      items.className = 'products';
      for (const p of result.products.slice(n * page, n * page + n)) {
        const row = button(undefined, 'rs-btn--quiet product');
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
        [-1, 'm14 6-6 6 6 6'],
        [1, 'm10 6 6 6-6 6'],
      ]) {
        const arrow = button(undefined, 'rs-btn--icon');
        arrow.innerHTML = `<svg viewBox="0 0 24 24"><path d="${name}" /></svg>`;
        arrow.setAttribute('aria-label', sign === 1 ? 'Next products' : 'Previous products');
        arrow.onclick = () => {
          page = (page + last + sign) % last;
          show(tab);
        };
        pager.append(arrow);
        if (sign === -1) pager.append(el('span', page + 1 + ' of ' + last));
      }
      body.append(el('small', 'Kinetic energy and angle from the beam, ' + frameName[result.frame]), items);
      if (last > 1) body.append(pager);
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
      ordinal: e.id + 1,
      offsetFm: eventOffset(runKey(run), run.events[index].id),
      event: e,
    };
    const link = el('a');
    link.href = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' }),
    );
    link.download = runKey(run) + '-event-' + (run.events[index].id + 1) + '.json';
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 5000);
  };
  return (r, i, state, view, selected) => {
    cursor = null;
    particle = selected;
    run = r;
    index = i;
    result = state;
    page = 0;
    modal.showModal();
    show(view);
  };
}
