import { energyBudget, scattering } from './energy.js';
import { photoemission } from './sodium.js';
import { wafer, probePosition } from './wafer.js';
import { response } from '../sweep.js';
import { inspect } from './view.js';
import { water, waterReading } from './water.js';
import { emblem } from './tiles.js';
import { radiation, spectrum, spectrumReading } from './radiation.js';
import { matter, plasma } from './matter.js';
import { light } from './light.js';
import { ions } from './ions.js';
const $ = (id) => document.getElementById(id);
const icon = (path) => '<svg aria-hidden="true" viewBox="0 0 24 24"><path d="' + path + '"/></svg>';
const paths = [
  'M12 8a4 4 0 1 0 .01 0M4 5Q12 -1 20 5M4 19Q12 25 20 19M4 5a2 2 0 1 0 .01 0',
  'M1 12Q4 -6 8 12T15 12T23 12',
  'M1 12h21M15 5l7 7-7 7M3 6h6M3 18h6',
  'M12 6a6 6 0 1 0 .01 0M12 1v3M12 20v3M1 12h3M20 12h3M4 4l2 2M18 18l2 2M4 20l2-2M18 6l2-2',
];
export const chapters = [
  ['Matter', [matter[0], matter[1], radiation]],
  ['Light', [light[0], spectrum, matter[2], ...light.slice(1), wafer]],
  ['Ion beams', [...ions.slice(0, 4), water, ions[4]]],
  ['Space plasma', plasma],
];
export const lessons = chapters.flatMap(([name, items], group) =>
  items.map((item, i) => ({ ...item, group, name, i })),
);
const experiments = [
  ['Compton scattering', '?id=gamma&mode=compton', 1],
  ['Photoelectric effect', '?id=xray&mode=photo', 1],
  ['Pair production', '?id=gamma&mode=pair', 1],
  ['Magnetic deflection', '?id=proton&mode=field', 2],
  ['Silicon crystal', '?id=alpha&mode=lattice', 0],
  ['Silicon lab', '../silicon/', 0],
  ['Collision lab', '../lab/', 2],
  ['ISS wall', '../collisions/?scene=wall&particle=Fe56', 2],
  ['Air shower', '../collisions/?scene=atmosphere', 3],
  ['Spectrum explorer', '../explorer/', 3],
  ['Silicon sweep', '?lesson=silicon', 1],
  ['Compare beams in water', '?lesson=water', 2],
  ['Trace solar particles', '?lesson=sun&v=2', 3],
];
const offline = globalThis.location?.protocol === 'file:';
const pad = (i) => String(i).padStart(2, '0');
const el = (tag, text = '', cls = '') => {
  const a = document.createElement(tag);
  a.textContent = text;
  a.className = cls;
  return a;
};
function panel(title) {
  $('atlasTitle').textContent = title;
  const host = $('pages');
  host.replaceChildren();
  if (!$('atlas').open) $('atlas').showModal();
  $('atlasTitle').focus({ preventScroll: true });
  $('atlas').scrollTop = 0;
  return host;
}
function moreLink(host, title, fn) {
  const a = el('button', title, 'moreLink');
  a.onclick = fn;
  host.append(a);
}
function addLab(host, [name, href, group]) {
  if (offline && !href.startsWith('?')) return;
  const a = el('a', '', 'route');
  a.href = href;
  a.append(emblem(href.startsWith('?lesson=') && group >= 2 ? chapters[group][0] : name));
  a.append(el('span', name), el('span', '↗', 'arrow'));
  host.append(a);
}
function labs() {
  const host = panel('Experiments');
  const grid = el('div', '', 'routes');
  host.append(grid);
  for (const entry of experiments) addLab(grid, entry);
}
export function openIndex(current, go) {
  const host = panel('Chapters');
  const grid = el('div', '', 'routes groups');
  host.append(grid);
  chapters.forEach(([name, items], i) => {
    const a = el('button', '', 'route');
    a.append(emblem(name));
    const summary = el('span', name);
    summary.append(el('small', items.length + ' lessons'));
    a.append(summary, el('span', '→', 'arrow'));
    if (lessons[current]?.group === i) a.setAttribute('aria-current', 'true');
    a.onclick = () => {
      const list = panel(name);
      moreLink(list, '← All chapters', () => openIndex(current, go));
      for (const item of items) {
        const j = lessons.findIndex((x) => x.id === item.id);
        const link = el('a', '', 'route');
        link.href = '?lesson=' + item.id;
        if (j === current) link.setAttribute('aria-current', 'page');
        link.append(el('span', pad(j + 1), 'ordinal'), el('span', item.title));
        if (go)
          link.onclick = (e) => {
            if (e.ctrlKey || e.metaKey || e.shiftKey) return;
            e.preventDefault();
            $('atlas').close();
            go(j);
          };
        list.append(link);
      }
    };
    grid.append(a);
  });
  moreLink(host, 'Explore the labs ↗', labs);
}
function detail(item, v) {
  const host = panel(item.title);
  const paragraphs = Array.isArray(item.detail) ? item.detail : [item.detail];
  for (const paragraph of paragraphs) host.append(el('p', paragraph));
  moreLink(host, 'Sources', () => {
    const list = panel('Sources');
    moreLink(list, '← ' + item.short, () => detail(item, v));
    for (const [name, url] of item.refs) {
      const a = el('a', name);
      a.href = url;
      a.rel = 'noopener noreferrer';
      a.target = '_blank';
      list.append(a);
    }
  });
  if (item.id === 'silicon' && !offline)
    addLab(host, ['Change wafer thickness', '../silicon/?mode=sweep&t=' + $('time').value / 1000, 1]);
  const related = {
    atom: 4,
    ion: 3,
    ionization: 1,
    photon: 0,
    visible: 10,
    ultraviolet: 1,
    'xray-gamma': 5,
    interactions: [1, 0, 2][v],
    protons: 3,
    beams: 3,
    'alpha-sources': 4,
    stopping: 11,
    fragments: 6,
    plasma: 3,
    acceleration: 12,
    sun: 9,
  }[item.id];
  if (related !== undefined) {
    const link = [...experiments[related]];
    if (item.id === 'interactions' && v === 1)
      link[1] += '&energy=' + scattering.energyKeV + '&angle=' + scattering.angleDeg;
    if (['ionization', 'ultraviolet'].includes(item.id)) link[0] = 'Try X-rays on silicon';
    addLab(host, link);
  }
}
export function startGuide(query) {
  const canvas = $('illustration'),
    ctx = canvas.getContext('2d'),
    film = query.has('film');
  const reduce = matchMedia('(prefers-reduced-motion: reduce)');
  $('guide').hidden = false;
  let j,
    item,
    v,
    t,
    frame = 0,
    previous,
    poster;
  const draw = () => {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    const W = Math.round(w * d),
      H = Math.round(h * d);
    if (canvas.width !== W || canvas.height !== H) {
      canvas.width = W;
      canvas.height = H;
    }
    ctx.save();
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.clearRect(0, 0, w, h);
    ctx.beginPath();
    item.draw(ctx, w, h, t, v, viewer.state);
    ctx.restore();
    $('time').value = Math.round(t * 1000);
    if (item.before) {
      const message = item.before(t, v) || item.caption[v];
      if ($('explain').textContent !== message) $('explain').textContent = message;
      $('time').setAttribute(
        'aria-valuetext',
        (item.reading?.(t, v) ?? Math.round(t * 100) + '%') + '. ' + message,
      );
    } else if (item.id === spectrum.id) {
      const { value, wavelength } = spectrumReading(t);
      const selected = Math.abs(t - item.position(v)) < 1e-6;
      $('time').setAttribute('aria-valuetext', value + ', ' + wavelength);
      $('variants').children[v].setAttribute('aria-pressed', String(selected));
      const message = selected ? item.caption[v] : 'Higher energy means a shorter wavelength.';
      if ($('explain').textContent !== message) $('explain').textContent = message;
    } else if (item.id === 'silicon') {
      const description = item.reading(t);
      $('time').setAttribute('aria-valuetext', description);
      canvas.setAttribute('aria-label', item.title + '. ' + description);
      const msg = item.message(t);
      if ($('explain').textContent !== msg) $('explain').textContent = msg;
      for (const [i, b] of [...$('variants').children].entries())
        b.setAttribute('aria-pressed', String(Math.abs(t - item.position(i)) < 1e-6));
    } else if (item.reading) $('time').setAttribute('aria-valuetext', item.reading(t, v));
    else $('time').setAttribute('aria-valuetext', Math.round(t * 100) + '%');
  };
  const viewer = inspect(canvas, draw);
  function save(push = false) {
    if (offline || film) return;
    const params = new URLSearchParams({ lesson: item.id, v });
    if (!poster && !push) params.set('t', t.toFixed(8));
    history[push ? 'pushState' : 'replaceState'](null, '', '?' + params);
  }
  function stop() {
    cancelAnimationFrame(frame);
    frame = 0;
    $('run').setAttribute('aria-label', t >= 1 ? 'Replay' : 'Play');
    $('run').innerHTML = icon('M6 3v18l15-9z');
  }
  function tick(now) {
    t = Math.min(1, t + Math.min(100, Math.max(now - previous, 0)) / (item.duration ?? 9000));
    previous = now;
    draw();
    if (t >= 1) {
      stop();
      save();
    } else frame = requestAnimationFrame(tick);
  }
  function play() {
    if (frame) {
      stop();
      save();
      return;
    }
    if (t >= 1 || poster) t = 0;
    poster = false;
    previous = performance.now();
    $('run').setAttribute('aria-label', 'Pause');
    $('run').innerHTML = icon('M5 4h5v16H5zM14 4h5v16h-5z');
    frame = requestAnimationFrame(tick);
  }
  function compare(k, animate) {
    v = k;
    for (const [i, a] of [...$('variants').children].entries())
      a.setAttribute('aria-pressed', String(v === i));
    $('explain').textContent = item.caption[v];
    canvas.setAttribute(
      'aria-label',
      item.title +
        '. ' +
        item.variants[v] +
        '. ' +
        (item.describe?.(v) ?? '') +
        (item.id === 'visible'
          ? ' Arrow keys rotate, Shift and arrows pan, plus and minus zoom, Home resets.'
          : ''),
    );
    if (animate) {
      const hold = !frame && !poster && !item.position;
      stop();
      // A paused frame is a useful comparison. Switch examples at that
      // instant, retaining the shared slider position and deep link.
      if (item.id !== 'water' && !hold) {
        poster = true;
        t = item.position?.(v) ?? 0.86;
      }
      save();
      if (!hold && !reduce.matches && !item.position) play();
    }
    draw();
  }
  function go(index, restore) {
    if (index === lessons.length) return labs();
    j = index;
    item = lessons[j];
    viewer.enable(!film && item.id === 'visible');
    v = Math.min(item.variants.length - 1, Math.max(0, Math.floor(Number(restore?.get('v')) || 0)));
    poster = !restore?.has('t');
    t = poster ? (item.position?.(v) ?? 0.86) : Math.max(0, Math.min(1, Number(restore.get('t')) || 0));
    stop();
    document.title = item.title + ' · Particle primer · radiation.space';
    $('guide').dataset.lesson = item.id;
    $('time').setAttribute(
      'aria-label',
      item.id === spectrum.id || item.id === 'silicon'
        ? 'Photon energy'
        : item.id === 'water'
          ? 'Kinetic energy per nucleon'
          : 'Animation position',
    );
    $('lessonTitle').textContent = item.title;
    $('chapter').innerHTML = icon(paths[item.group]);
    $('chapter').append(item.name);
    $('definition').textContent = item.body;
    $('prev').disabled = j === 0;
    $('position').textContent = pad(j + 1) + '/' + pad(lessons.length);
    $('next').textContent = lessons[j + 1]?.short ?? 'Labs';
    $('steps').style.setProperty('--progress', (100 * (j + 1)) / lessons.length + '%');
    $('variants').replaceChildren(
      ...item.variants.map((name, i) => {
        const b = el('button', name);
        b.onclick = () => compare(i, true);
        return b;
      }),
    );
    $('variants').hidden = item.variants.length < 2;
    compare(v, false);
    if (!restore) {
      save(true);
      $('lessonTitle').focus({ preventScroll: true });
      window.scrollTo(0, 0);
    }
  }
  canvas.onclick = (e) => {
    if (item.id === 'silicon' && e.offsetY >= 0.71 * canvas.clientHeight) {
      t = probePosition(canvas, e.offsetX);
      poster = false;
      stop();
      draw();
      save();
      return;
    }
    if (
      item.id !== spectrum.id ||
      e.offsetY < 0.2 * canvas.clientHeight ||
      e.offsetY > 0.56 * canvas.clientHeight
    )
      return;
    t = Math.min(1, Math.max(0, (e.offsetX / canvas.clientWidth - 0.07) / 0.86));
    poster = false;
    stop();
    draw();
    save();
  };
  $('run').onclick = play;
  $('time').oninput = () => {
    t = $('time').valueAsNumber / 1000;
    poster = false;
    stop();
    draw();
    save();
  };
  $('prev').onclick = () => go(j - 1);
  $('next').onclick = () => go(j + 1);
  $('topics').onclick = () => {
    stop();
    save();
    openIndex(j, go);
  };
  $('labs').onclick = () => {
    stop();
    save();
    labs();
  };
  $('deeper').onclick = () => {
    stop();
    save();
    detail(item, v);
  };
  function load(q) {
    go(
      Math.max(
        0,
        lessons.findIndex((x) => x.id === q.get('lesson')),
      ),
      q,
    );
  }
  addEventListener('popstate', () => {
    $('atlas').close();
    load(new URLSearchParams(location.search));
  });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && frame) {
      stop();
      save();
    }
  });
  load(query);
  const ready = document.fonts.ready.then(draw);
  new ResizeObserver(draw).observe(canvas);
  if (film)
    window.replay = {
      ready,
      draw(u) {
        t = Math.min(1, Math.max(0, u));
        draw();
      },
      snapshot() {
        return {
          schema: 1,
          revision: __REVISION__,
          lesson: item.id,
          variant: item.id === 'silicon' ? 'Energy sweep' : item.variants[v],
          fraction: t,
          description: item.body,
          caption: $('explain').textContent,
          result:
            item.id === 'visible'
              ? photoemission(v)
              : item.id === 'silicon'
                ? response(t)
                : item.id === spectrum.id
                  ? spectrumReading(t)
                  : item.id === 'water'
                    ? waterReading(t)
                    : ['ionization', 'ultraviolet', 'interactions'].includes(item.id)
                      ? energyBudget(item.id, v)
                      : null,
          limits: item.detail,
          sources: item.refs.map(([label, url]) => ({ label, url })),
        };
      },
    };
}
