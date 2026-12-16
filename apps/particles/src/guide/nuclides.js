import library from '../../data/decays.json' with { type: 'json' };
import rows from '../../data/isotopes.json' with { type: 'json' };

export const elements = new Map();
export const isotopes = new Map();
const signs = { LT: '<', GT: '>', GE: '≥', AP: '≈' };

for (const [z, symbol, a, percent, value, op, unit, seconds, ...codes] of rows) {
  const id = symbol + '-' + a;
  const modes = codes.filter(Boolean);
  const stable = value === 'STABLE';
  const status = stable ? 'Stable' : Number(seconds) > 0 || modes.length ? 'Radioactive' : 'Unknown';
  // A resonance width is inversely proportional to lifetime. Reverse its limit.
  const width = unit.endsWith('eV');
  const bound = width ? ({ LT: '>', GT: '<', GE: '≤' }[op] ?? signs[op]) : signs[op];
  const time = width
    ? Number(seconds).toExponential(2) + ' s'
    : value + ' ' + ({ Y: 'yr', m: 'min', us: 'µs' }[unit] ?? unit);
  const life = stable ? '' : Number(seconds) > 0 ? (bound ?? '') + time : 'unknown';
  const row = { z, symbol, a, id, percent, modes, status, life };
  isotopes.set(id, row);
  if (!elements.has(z)) elements.set(z, { z, symbol, list: [], example: row });
  const element = elements.get(z);
  element.list.push(row);
  if (Number(percent) > Number(element.example.percent)) element.example = row;
}

// Use the requested demonstration isotope where no natural abundance is listed.
elements.get(98).example = isotopes.get('Cf-252');

export function transitions(row) {
  if (row.status !== 'Radioactive') return [];
  // LiveChart groups EC and beta plus. Offer illustrations without branching odds.
  const codes = new Set(row.modes.flatMap((code) => (code === 'EC+B+' ? ['B+', 'EC'] : [code])));
  const choices = [];
  for (const code of codes) {
    const mode = library.modes[code];
    if (!mode) continue;
    if (mode.products === 'variable') {
      choices.push({ mode });
      continue;
    }
    const daughter = elements.get(row.z + mode.dz)?.list.find((x) => x.a === row.a + mode.da);
    if (daughter) choices.push({ daughter, mode });
  }
  return choices;
}

function position(z) {
  if (z >= 57 && z <= 71) return [8, z - 54];
  if (z >= 89 && z <= 103) return [9, z - 86];
  const period = [0, 2, 10, 18, 36, 54, 86, 118].findIndex((end) => z <= end);
  const column = z - [0, 0, 2, 10, 18, 36, 54, 86][period];
  if (column <= 2 && z !== 2) return [period, column];
  return [period, column + [0, 16, 10, 10, 0, 0, -14, -14][period]];
}

// Accept either conventional ordering, including mass-first input such as 3-H.
export function lookup(query) {
  const key = query.toLowerCase().replace(/[\s-]/g, '');
  const parts = key.replace(/^(\d+)([a-z]+)$/, '$2$1').match(/^([a-z]+)(\d+)$/);
  const element = [...elements.values()].find(
    (x) => x.symbol.toLowerCase() === (parts?.[1] ?? key) || String(x.z) === key,
  );
  return parts ? element?.list.find((x) => x.a === Number(parts[2])) : element?.example;
}

const node = (tag, text = '', cls = '') => {
  const item = document.createElement(tag);
  item.className = cls;
  item.textContent = text;
  return item;
};
function tile(row, current, choose) {
  const button = node('button');
  button.setAttribute('aria-pressed', String(row === current));
  button.onclick = () => choose(row);
  return button;
}

function table(grid, current, choose) {
  grid.className = 'periodic';
  for (const { z, symbol, example } of elements.values()) {
    const button = tile(z === current.z ? current : example, current, choose);
    button.append(node('small', z), symbol);
    button.setAttribute('aria-label', symbol + ', atomic number ' + z);
    const [row, col] = position(z);
    button.style.setProperty('--row', row);
    button.style.setProperty('--col', col);
    button.dataset.block = row > 7 ? 'f' : z === 2 || col < 3 ? 's' : col < 13 ? 'd' : 'p';
    grid.append(button);
  }
}

const marks = { Stable: '●', Radioactive: '☢', Unknown: '?' };
function chart(grid, current, choose) {
  grid.className = 'chart';
  const legend = node('div', '', 'chartKey');
  for (const [state, mark] of Object.entries(marks)) {
    const label = node('span', mark + ' ' + state);
    label.dataset.state = state;
    legend.append(label);
  }
  const stage = node('div', '', 'nuclides');
  const nav = node('div', '', 'chartNav');
  grid.append(legend, stage, nav);
  let center = current;
  const arrows = [];
  function render() {
    const cols = Math.max(3, Math.min(15, Math.floor((stage.clientWidth - 30) / 65)));
    const rows = Math.min(8, Math.max(3, Math.floor((innerHeight * 0.9 - 325) / 56)));
    const top = Math.max(rows, Math.min(elements.size, center.z + Math.floor(rows / 2)));
    const left = Math.max(0, center.a - center.z - Math.floor(cols / 2));
    stage.replaceChildren(node('small', 'Z↑'));
    stage.style.gridTemplateColumns = '28px repeat(' + cols + ',minmax(0,1fr))';
    for (let i = 0; i < cols; i++) stage.append(node('small', left + i));
    for (let z = top; z > top - rows; z--) {
      stage.append(node('small', z));
      for (let n = left; n < left + cols; n++) {
        const row = elements.get(z).list.find((x) => x.a === z + n);
        if (!row) {
          stage.append(node('div', '', 'void'));
          continue;
        }
        const b = tile(row, current, choose);
        b.dataset.id = row.id;
        b.dataset.state = row.status;
        b.setAttribute('aria-label', row.id + ', ' + row.status + ', Z ' + z + ', N ' + n);
        b.append(node('small', marks[row.status]), row.id);
        b.title = row.id + ' · ' + row.status + (row.life ? ' · ' + row.life : '');
        stage.append(b);
      }
    }
    // Pan through occupied rows, keeping a real nucleus in view at the edges.
    for (const [button, dz, dn] of arrows) {
      const z = Math.min(elements.size, Math.max(1, center.z + dz * Math.floor(rows / 2)));
      const target = center.a - center.z + dn * Math.ceil(cols / 2);
      const list = elements.get(z).list;
      const next = list.reduce((a, b) => (Math.abs(b.a - z - target) < Math.abs(a.a - z - target) ? b : a));
      button.disabled = next === center;
      button.onclick = () => {
        center = next;
        render();
      };
    }
  }
  for (const [text, label, dz, dn] of [
    ['←', 'Fewer neutrons', 0, -1],
    ['→', 'More neutrons', 0, 1],
    ['↓', 'Fewer protons', -1, 0],
    ['↑', 'More protons', 1, 0],
  ]) {
    const button = node('button', text);
    button.setAttribute('aria-label', label);
    nav.append(button);
    arrows.push([button, dz, dn]);
  }
  nav.prepend(node('span', 'Neutrons →'));
  render();
  const observer = new ResizeObserver(render);
  window.addEventListener('resize', render);
  observer.observe(stage);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', render);
  };
}

export function openPicker(host, current, choose) {
  const tabs = node('div', '', 'pickerTabs');
  const input = node('input');
  input.type = 'search';
  input.placeholder = 'Symbol, Z or isotope';
  input.setAttribute('aria-label', input.placeholder);
  const grid = node('div');
  host.append(tabs, input, grid);
  let cleanup, active;
  const dialog = host.closest('dialog');
  dialog.addEventListener('close', () => cleanup?.(), { once: true });
  const show = (fn) => {
    active = fn;
    cleanup?.();
    grid.replaceChildren();
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.view === fn));
    cleanup = fn(grid, current, choose);
  };
  for (const [text, fn] of [
    ['Periodic table', table],
    ['Nuclide chart', chart],
  ]) {
    const b = node('button', text);
    b.view = fn;
    b.onclick = () => {
      input.value = '';
      show(fn);
    };
    tabs.append(b);
  }
  show(table);
  input.oninput = () => {
    const search = input.value.trim().toLowerCase();
    if (!search) return show(active);
    cleanup?.();
    grid.replaceChildren();
    grid.className = 'isotopeList';
    const exact = lookup(search);
    const results =
      exact && /\d/.test(search)
        ? [exact]
        : [...elements.values()]
            .filter((x) => x.symbol.toLowerCase().startsWith(search))
            .map((x) => x.example);
    for (const row of results) {
      const button = tile(row, current, choose);
      button.dataset.state = row.status;
      button.append(row.id, node('span', row.status));
      grid.append(button);
    }
    if (!results.length) grid.append(node('p', 'No matching atom.'));
  };
  input.onkeydown = (e) => {
    if (e.key === 'Enter' && input.value.trim()) {
      e.preventDefault();
      const match = lookup(input.value);
      if (match) choose(match);
      else grid.querySelector('button')?.click();
    }
  };
}
