import { positronThreshold } from './decay-energy.js';
import library from '../../data/decays.json' with { type: 'json' };
import rows from '../../data/isotopes.json' with { type: 'json' };

export const elements = new Map();
export const isotopes = new Map();
const signs = { LT: '<', GT: '>', GE: '≥', AP: '≈' };

for (const [z, symbol, a, percent, value, op, unit, seconds, mass, ...codes] of rows) {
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
  const row = { z, symbol, a, id, percent, modes, status, life, mass };
  isotopes.set(id, row);
  if (!elements.has(z)) elements.set(z, { z, symbol, list: [], example: row });
  const element = elements.get(z);
  element.list.push(row);
  if (Number(percent) > Number(element.example.percent)) element.example = row;
}

// The combined EC+B+ entry can include capture-only parents. Resolve
// that ambiguity when measured atomic masses rule out positron emission.
for (const row of isotopes.values()) {
  const index = row.modes.indexOf('EC+B+');
  if (index < 0 || !row.mass) continue;
  const daughter = elements.get(row.z - 1)?.list.find((d) => d.a === row.a);
  if (daughter?.mass && row.mass[0] - daughter.mass[0] < positronThreshold) row.modes[index] = 'EC';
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

export function position(z) {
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

// Use group membership for the outer columns, including the superheavy elements.
export const families = {
  'Alkali metal': '#ff9c94',
  'Alkaline earth': '#ffc586',
  'Transition metal': '#ffe78d',
  'Post-transition': '#98d2ff',
  Metalloid: '#5ce5eb',
  'Other nonmetal': '#9af8af',
  Halogen: '#c2aaff',
  'Noble gas': '#ffa6e0',
  Lanthanide: '#bfcaff',
  Actinide: '#92f0d5',
};

export function family(z, row, col) {
  if (row === 8) return 'Lanthanide';
  if (row === 9) return 'Actinide';
  if (z === 1) return 'Other nonmetal';
  if (col === 1) return 'Alkali metal';
  if (col === 2) return 'Alkaline earth';
  if (col < 13) return 'Transition metal';
  if (col === 18) return 'Noble gas';
  if (col === 17) return 'Halogen';
  if ([5, 14, 32, 33, 51, 52].includes(z)) return 'Metalloid';
  if ([6, 7, 8, 15, 16, 34].includes(z)) return 'Other nonmetal';
  return 'Post-transition';
}

function tint(item, name) {
  item.dataset.family = name;
  item.style.setProperty('--tile', families[name]);
}

function table(grid, current, choose) {
  grid.className = 'periodic';
  const key = node('div', '', 'familyKey');
  for (const name of Object.keys(families)) {
    const label = node('span', name);
    tint(label, name);
    key.append(label);
  }
  grid.append(key);
  for (const { z, symbol, example } of elements.values()) {
    const button = tile(z === current.z ? current : example, current, choose);
    button.append(node('small', z), symbol);
    const [row, col] = position(z);
    button.style.setProperty('--row', row);
    button.style.setProperty('--col', col);
    const name = family(z, row, col);
    tint(button, name);
    button.title = symbol + ', atomic number ' + z + ', ' + name;
    button.setAttribute('aria-label', button.title);
    grid.append(button);
  }
}

// Color by the first listed decay family. The source gives no branch
// probabilities, so secondary modes get equal-sized dots, never pie slices.
const chartModes = {
  Stable: ['●', 'Stable', '#83f2ba'],
  'B-': ['β⁻', 'Beta minus', '#83d2ff'],
  'B+': ['β⁺', 'Beta plus', '#ff98ac'],
  EC: ['EC', 'Electron capture', '#ffb7e8'],
  'EC+B+': ['β⁺/EC', 'Positron/capture', '#ffae86'],
  A: ['α', 'Alpha', '#ffe277'],
  SF: ['SF', 'Fission', '#c4a7ff'],
  N: ['n', 'Neutron', '#79f0ef'],
  P: ['p', 'Proton', '#f4bd8a'],
  Other: ['◇', 'Other', '#d2e4f7'],
  Radioactive: ['☢', 'Mode unknown', '#f0d5c3'],
  Unknown: ['?', 'Unknown', '#bdc5d6'],
};

export function chartBranches(row) {
  const codes = row.status === 'Radioactive' && row.modes.length ? row.modes : [row.status];
  return codes.map((code) => {
    const family = code.replace(/^2(?=B|EC|N$|P$)/, '');
    const mode = chartModes[family] ? family : (/^(B[-+]|EC)/.exec(family)?.[0] ?? 'Other');
    const [mark, name, color] = chartModes[mode];
    const label = code === mode ? name : code.replace(/^\{\+(\d+)\}/, '$1');
    return { mode, mark, label, color };
  });
}

function setMode(node, branch) {
  node.dataset.mode = branch.mode;
  node.style.setProperty('--tile', branch.color);
}

function chart(grid, current, choose) {
  grid.className = 'chart';
  const legend = node('div', '', 'chartKey');
  const stage = node('div', '', 'nuclides');
  const nav = node('div', '', 'chartNav');
  const axes = node('div', '', 'chartAxes');
  axes.append(node('span', 'Protons ↑'), node('span', 'Neutrons →'));
  grid.append(legend, axes, stage, nav);
  let center = current;
  const arrows = [];
  function render() {
    const cols = Math.max(3, Math.min(15, Math.floor((stage.clientWidth - 28) / 58)));
    const rows = Math.min(9, Math.max(3, Math.floor((innerHeight * 0.9 - 358) / 60)));
    const top = Math.max(rows, Math.min(elements.size, center.z + Math.floor(rows / 2)));
    const left = Math.max(0, center.a - center.z - Math.floor((cols - 1) / 2));
    const visible = new Set();
    let multiple = false;
    stage.replaceChildren(node('small', 'Z'));
    stage.style.gridTemplateColumns = '28px repeat(' + cols + ',minmax(0,1fr))';
    for (let i = 0; i < cols; i++) stage.append(node('small', left + i));
    for (let z = top; z > top - rows; z--) {
      const highlight = z === current.z ? 'isotopeRow' : '';
      if (highlight) {
        const band = node('div', '', 'rowBand');
        band.style.gridRow = top - z + 2 + ' / span 1';
        band.setAttribute('aria-hidden', 'true');
        stage.append(band);
      }
      stage.append(node('small', z, highlight));
      for (let n = left; n < left + cols; n++) {
        const row = elements.get(z).list.find((x) => x.a === z + n);
        if (!row) {
          stage.append(node('div', '', 'void ' + highlight));
          continue;
        }
        const b = tile(row, current, choose);
        b.className = highlight;
        b.dataset.id = row.id;
        b.dataset.state = row.status;
        const branches = chartBranches(row);
        const [first, ...others] = branches;
        setMode(b, first);
        const description = branches.map((branch) => branch.label).join(', ');
        b.title = row.id + ' · ' + description + (row.life ? ' · ' + row.life : '');
        b.setAttribute('aria-label', b.title + ', Z ' + z + ', N ' + n);
        b.append(node('small', first.mark), node('span', row.id));
        for (const branch of branches) visible.add(branch.mode);
        if (others.length) {
          multiple = true;
          const dots = node('div', '', 'branchDots');
          for (const branch of others) {
            const dot = node('i', '', 'branchDot');
            setMode(dot, branch);
            dots.append(dot);
          }
          b.append(dots);
        }
        stage.append(b);
      }
    }
    legend.replaceChildren();
    for (const [mode, [mark, name, color]] of Object.entries(chartModes)) {
      if (!visible.has(mode)) continue;
      const label = node('span', mark + ' ' + name);
      setMode(label, { mode, color });
      legend.append(label);
    }
    if (multiple) legend.append(node('span', '• Additional modes'));
    // Pan through occupied rows, keeping a real nucleus in view at the edges.
    for (const [button, dz, dn] of arrows) {
      const z = Math.min(elements.size, Math.max(1, center.z + dz * Math.floor(rows / 2)));
      const target = center.a - center.z + dn * Math.ceil(cols / 2);
      const list = elements.get(z).list;
      const candidates = dn ? list.filter((row) => (row.a - center.a) * dn > 0) : list;
      const next = candidates.length
        ? candidates.reduce((a, b) => (Math.abs(b.a - z - target) < Math.abs(a.a - z - target) ? b : a))
        : center;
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
    const button = node('button', text, 'rs-btn');
    button.setAttribute('aria-label', label);
    nav.append(button);
    arrows.push([button, dz, dn]);
  }
  const reset = node('button', current.id, 'rs-btn recenter');
  reset.setAttribute('aria-label', 'Center on ' + current.id);
  reset.onclick = () => {
    center = current;
    render();
  };
  nav.insertBefore(reset, arrows[2][0]);
  render();
  const observer = new ResizeObserver(render);
  window.addEventListener('resize', render);
  observer.observe(stage);
  return () => {
    observer.disconnect();
    window.removeEventListener('resize', render);
  };
}

export function openPicker(host, current, choose, startChart = false) {
  const tabs = node('div', '', 'pickerTabs rs-seg');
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
  show(startChart ? chart : table);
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
