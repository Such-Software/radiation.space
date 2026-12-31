import { rich } from './words.js';

// Optional lesson companion. The primer owns navigation and guided playback.
// The activity owns its controls and data. Only one clock can run at a time.
export function activitySession(create, host) {
  const { canvas, guide, restore, reduce, draw, save } = host;
  const modes = document.getElementById('activityModes');
  const controls = document.getElementById('workbench');
  const actions = document.getElementById('benchActions');
  const message = document.getElementById('benchMessage');
  const lifetime = new AbortController();
  let mode,
    frame = 0,
    previous;
  const active = () => mode === 'explore' || mode === 'challenge';
  const activity = create({
    canvas,
    controls,
    actions,
    restore,
    reduce,
    signal: lifetime.signal,
    changed,
    complete: host.complete,
    details: host.details,
    announce(text) {
      message.textContent = text;
    },
  });
  function cancel() {
    cancelAnimationFrame(frame);
    frame = 0;
    previous = undefined;
  }
  function tick(now) {
    frame = 0;
    if (!active()) return;
    const dt = previous === undefined ? 0 : Math.min((now - previous) / 1000, 0.25);
    previous = now;
    const more = activity.advance(dt);
    draw();
    if (more) frame = requestAnimationFrame(tick);
    else {
      previous = undefined;
      save();
    }
  }
  function refresh() {
    draw();
    if (active() && !frame && activity.moving()) frame = requestAnimationFrame(tick);
  }
  function changed() {
    if (!active()) return;
    refresh();
    save();
  }
  function select(next, initial = false) {
    if (mode === next) return;
    cancel();
    const from = mode;
    if (!initial) host.stop();
    mode = next;
    guide.dataset.activity = mode;
    controls.hidden = actions.hidden = !active();
    for (const b of modes.children) b.setAttribute('aria-pressed', String(b.dataset.mode === mode));
    canvas.setAttribute('aria-describedby', active() ? 'benchMessage' : 'definition explain');
    if (active()) {
      activity.enter(mode, from === 'watch' ? host.snapshot() : null);
      refresh();
    } else if (!initial || (!restore?.has('t') && !restore?.has('v'))) {
      host.watch(initial ? host.snapshot() : activity.watchSettings());
    }
    if (!initial) save();
  }
  modes.hidden = false;
  for (const b of modes.children) b.onclick = () => select(b.dataset.mode);
  reduce.addEventListener(
    'change',
    () => {
      if (reduce.matches && active()) pause();
    },
    { signal: lifetime.signal },
  );
  function pause() {
    if (!active()) return;
    cancel();
    activity.pause();
    draw();
    save();
  }
  return {
    active,
    pause,
    select,
    mode: () => mode,
    start() {
      // Older shared movie links identify a variant or a specific time. A first
      // visit watches the story before it gets the bench.
      const request =
        restore?.get('mode') ??
        (Number(restore?.get('v')) > 0 || restore?.has('t') || host.first ? 'watch' : 'explore');
      select(['challenge', 'watch'].includes(request) ? request : 'explore', true);
    },
    paint(ctx, w, h) {
      activity.paint(ctx, w, h);
    },
    write(params) {
      params.set('mode', mode);
      if (active()) activity.write(params);
    },
    dispose() {
      cancel();
      lifetime.abort();
      delete guide.dataset.activity;
      canvas.setAttribute('aria-describedby', 'definition explain');
      controls.replaceChildren();
      actions.replaceChildren();
      message.textContent = '';
      controls.hidden = actions.hidden = modes.hidden = true;
      for (const b of modes.children) b.onclick = null;
    },
  };
}

// Keep slider constraints, shared URLs and screen-reader values in sync.
// Each row describes a key, label, minimum, maximum, increment and unit.
export function readDials(ranges, params) {
  const result = {};
  for (const [key, , min, max, step] of ranges) {
    if (!params?.has(key)) continue;
    const value = Number(params.get(key));
    if (value >= min && value <= max)
      result[key] = Number((min + Math.round((value - min) / step) * step).toFixed(8));
  }
  return result;
}
export function createDials(container, ranges, adjust) {
  const rows = ranges.map(([key, label, min, max, step, unit, spokenUnit]) => {
    const row = document.createElement('label');
    const name = document.createElement('span');
    name.textContent = label;
    const input = document.createElement('input');
    Object.assign(input, { type: 'range', min, max, step, id: 'bench-' + key });
    input.setAttribute('aria-label', label);
    // Only the number changes as the dial moves; the unit stays one term that explains itself.
    const value = document.createElement('span');
    const amount = document.createTextNode('');
    value.append(amount, ...rich((unit.startsWith('°') ? '' : ' ') + unit));
    row.append(name, input, value);
    container.append(row);
    input.oninput = () => adjust(key, input.valueAsNumber);
    const decimals = String(step).split('.')[1]?.length ?? 0;
    return { key, input, amount, row, decimals, unit, spokenUnit };
  });
  return (state, visible, locked) => {
    for (const { key, row, input, amount, unit, spokenUnit, decimals } of rows) {
      row.hidden = !visible(key);
      input.disabled = locked(key);
      input.value = state[key];
      const number = state[key].toFixed(decimals);
      amount.data = number;
      input.setAttribute('aria-valuetext', number + ' ' + (spokenUnit ?? unit));
      input.style.setProperty('--position', (100 * (state[key] - input.min)) / (input.max - input.min) + '%');
    }
  };
}
