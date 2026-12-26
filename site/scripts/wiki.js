import { lookup } from '../../apps/particles/src/guide/nuclides.js';
import { lessons } from '../../apps/particles/src/guide/index.js';
import { emblem } from '../../apps/particles/src/guide/tiles.js';
import { activities, destinations } from './guide.js';
const $ = (id) => document.getElementById(id);
const side = document.querySelector('details.side');
if (matchMedia('(max-width:820px)').matches) side.open = false;
const el = (tag, text, cls) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (cls) node.className = cls;
  return node;
};
function route(title, caption, href, kind) {
  const a = el('a', null, 'route');
  a.href = href;
  if (kind) {
    if (!previews.has(kind)) previews.set(kind, emblem(kind));
    const original = previews.get(kind),
      icon = original.cloneNode();
    icon.getContext('2d').drawImage(original, 0, 0);
    a.append(icon);
  }
  const text = el('span');
  text.append(el('small', caption), el('strong', title));
  const arrow = el('span', '↗');
  arrow.setAttribute('aria-hidden', 'true');
  a.append(text, arrow);
  return a;
}
const index = [];
const previews = new Map();
for (const [kind, title, href] of destinations) index.push([title, kind, href, kind]);
for (const l of lessons) {
  index.push([
    l.title,
    'Lesson · ' + l.name,
    '../particles/?lesson=' + l.id,
    l.name,
    [
      l.id === 'atom' ? 'periodic table isotopes nuclide chart decay orbitals electron shells' : '',
      l.short,
      l.body,
      ...l.variants,
      ...l.caption,
      ...[l.detail].flat(),
    ].join(' '),
    l,
  ]);
}
for (const a of side.querySelectorAll('a'))
  index.push([a.textContent, 'Wiki', a.getAttribute('href'), null, a.dataset.topics]);
const norm = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
function find() {
  const terms = norm($('query').value).split(' ');
  const ranked = [];
  for (const row of index) {
    const title = norm(row[0]),
      key = norm(row[1]),
      words = norm(row[4] || '');
    const weights = terms.map((t) =>
      title.startsWith(t) ? 6 : title.includes(t) ? 4 : key.includes(t) ? 2 : words.includes(t) ? 1 : 0,
    );
    if (weights.every(Boolean)) ranked.push({ row, score: weights.reduce((a, b) => a + b, 0) });
  }
  ranked.sort((a, b) => b.score - a.score);
  const isotope = lookup($('query').value);
  if (isotope)
    ranked.unshift({
      row: [
        isotope.id,
        'Atom · ' + isotope.status,
        '../particles/?lesson=atom&isotope=' + isotope.id,
        'Matter',
      ],
    });
  $('matches').replaceChildren(
    ...ranked.map(({ row }) => {
      const [title, caption, href, kind, , lesson] = row;
      if (lesson && terms[0] && !terms.every((t) => norm(title).includes(t))) {
        const variant = lesson.variants.findIndex((label, i) =>
          terms.every((t) => norm(label + ' ' + lesson.caption[i]).includes(t)),
        );
        if (variant >= 0)
          return route(title + ' · ' + lesson.variants[variant], caption, href + '&v=' + variant, kind);
      }
      return route(title, caption, href, kind);
    }),
  );
  $('matches').scrollTop = 0;
  $('found').textContent = ranked.length
    ? ranked.length + (ranked.length === 1 ? ' result' : ' results')
    : 'No matches. Try “silicon” or “orbit”.';
}
const dialog = $('finder');
function open() {
  if (dialog.open) return;
  dialog.showModal();
  find();
  $('query').focus();
  $('query').select();
}
$('search').onclick = open;
$('query').oninput = find;
$('query').onkeydown = (e) => {
  if (e.key === 'Escape') {
    e.preventDefault();
    dialog.close();
    return;
  }
  if (e.key === 'Enter') $('matches').querySelector('a')?.click();
  if (e.key === 'ArrowDown') {
    e.preventDefault();
    $('matches').querySelector('a')?.focus();
  }
};
$('matches').onkeydown = (e) => {
  if (!['ArrowDown', 'ArrowUp'].includes(e.key)) return;
  e.preventDefault();
  if (e.key === 'ArrowDown') e.target.nextElementSibling?.focus();
  else (e.target.previousElementSibling ?? $('query')).focus();
};
document.addEventListener('keydown', (e) => {
  if (e.key === '/' && !dialog.open && !e.ctrlKey && !e.metaKey && !e.altKey) {
    e.preventDefault();
    open();
  }
});
if (location.hash === '#find') open();
window.addEventListener('hashchange', () => {
  if (location.hash === '#find') open();
});
dialog.onclose = () => {
  if (location.hash === '#find') history.replaceState(null, '', location.pathname + location.search);
};
const host = $('activity'),
  id = host.dataset.page,
  entry = activities[id];
if (entry) {
  const [slug, v, title] = entry,
    l = lessons.find((item) => item.id === slug);
  const canvas = el('canvas'),
    controls = el('div', null, 'inspect'),
    play = el('button', '▶'),
    input = el('input'),
    caption = el('div', null, 'outcome');
  const launch = route(title, 'Open lesson · ' + l.name, '../particles/?lesson=' + slug + '&v=' + v);
  play.type = 'button';
  play.setAttribute('aria-label', 'Play illustration');
  input.type = 'range';
  input.min = 0;
  input.max = 1000;
  input.setAttribute(
    'aria-label',
    l.id === 'water'
      ? 'Kinetic energy per nucleon'
      : l.id === 'silicon'
        ? 'Photon energy'
        : 'Animation position',
  );
  canvas.setAttribute('role', 'img');
  canvas.setAttribute('aria-label', l.body + ' ' + l.variants[v]);
  controls.append(play, input);
  host.append(launch, canvas, caption, controls);
  let t = l.position?.(v) ?? 0.84,
    frame = 0,
    previous = 0,
    poster = true;
  function draw() {
    const w = canvas.clientWidth,
      h = canvas.clientHeight,
      d = Math.min(devicePixelRatio, 2);
    if (!w || !h) return;
    if (canvas.width !== Math.round(w * d) || canvas.height !== Math.round(h * d)) {
      canvas.width = Math.round(w * d);
      canvas.height = Math.round(h * d);
    }
    const c = canvas.getContext('2d');
    c.save();
    c.setTransform(d, 0, 0, d, 0, 0);
    c.clearRect(0, 0, w, h);
    c.beginPath();
    l.draw(c, w, h, t, v);
    c.restore();
    input.value = Math.round(t * 1000);
    input.setAttribute('aria-valuetext', l.reading?.(t, v) ?? Math.round(t * 100) + '%');
    const message = l.message?.(t) || l.before?.(t, v) || l.caption[v];
    if (caption.textContent !== message) caption.textContent = message;
    if (slug === 'silicon') {
      const lab = host.querySelector('a[href*="mode=sweep"]');
      if (lab) lab.href = '../silicon/?mode=sweep&t=' + t.toFixed(6);
    }
    launch.href = '../particles/?lesson=' + slug + '&v=' + v + '&t=' + t.toFixed(6);
  }
  function pause() {
    cancelAnimationFrame(frame);
    frame = 0;
    play.textContent = '▶';
    play.setAttribute('aria-label', 'Play illustration');
  }
  function tick(now) {
    t = Math.min(1, t + Math.max(0, Math.min(100, now - previous)) / (l.duration ?? 9000));
    previous = now;
    draw();
    if (t === 1) pause();
    else frame = requestAnimationFrame(tick);
  }
  play.onclick = () => {
    if (frame) return pause();
    if (poster || t === 1) t = 0;
    poster = false;
    previous = performance.now();
    play.textContent = 'Ⅱ';
    play.setAttribute('aria-label', 'Pause illustration');
    frame = requestAnimationFrame(tick);
  };
  input.oninput = () => {
    pause();
    poster = false;
    t = input.valueAsNumber / 1000;
    draw();
  };
  new ResizeObserver(draw).observe(canvas);
  document.fonts.ready.then(draw);
  new IntersectionObserver(([e]) => {
    if (!e.isIntersecting) pause();
  }).observe(canvas);
  document.addEventListener('site-menu-open', pause);
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause();
  });
}
for (const [kind, title, href, pages] of destinations)
  if (pages.split(' ').includes(id)) host.append(route(title, kind, href, kind));

// Follow the heading just below the sticky header while reading.
const sections = [...document.querySelectorAll('.toc a')]
  .map((link) => ({
    link,
    heading: document.getElementById(decodeURIComponent(link.hash.slice(1))),
  }))
  .filter((s) => s.heading);
const bar = document.querySelector('.top');
let activeSection,
  pending = false;
function readingPosition() {
  pending = false;
  const end = document.documentElement.scrollHeight - innerHeight;
  const progress = end > 0 ? Math.min(1, Math.max(0, scrollY / end)) : 0;
  bar.style.setProperty('--read', progress);
  const line = bar.offsetHeight + 100;
  const current =
    progress === 1
      ? sections.at(-1)
      : sections.findLast((s) => s.heading.getBoundingClientRect().top <= line);
  if (current === activeSection) return;
  activeSection?.link.removeAttribute('aria-current');
  current?.link.setAttribute('aria-current', 'location');
  activeSection = current;
}
function followReading() {
  if (!pending) requestAnimationFrame(readingPosition);
  pending = true;
}
addEventListener('scroll', followReading, { passive: true });
new ResizeObserver(followReading).observe(document.body);

// The updates form (tools/lib/wiki.mjs, {{signup}}). The page's policy closes form-action, so the
// address is sent by script to the endpoint this deployment configured, and nowhere else.
for (const form of document.querySelectorAll('form.signup')) {
  const status = form.querySelector('.signup-status');
  const button = form.querySelector('button');
  const say = (text, state) => {
    status.textContent = text;
    form.dataset.state = state;
  };
  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    const email = form.elements.email.value.trim();
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)) {
      say('Enter an email address.', 'error');
      form.elements.email.focus();
      return;
    }
    button.disabled = true;
    say('Sending…', 'busy');
    try {
      const response = await fetch(form.dataset.endpoint, {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, app: form.dataset.app, website: form.elements.website.value }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(result.error || 'Could not sign you up. Try again in a minute.');
      say('Check your inbox and confirm to finish.', 'done');
      form.elements.email.value = '';
      // The standard lead event: a count for the dashboard, never the address.
      window.umami?.track('lead', { form: 'updates' });
    } catch (error) {
      say(
        error instanceof TypeError
          ? 'Could not reach the signup service. Try again in a minute.'
          : error.message,
        'error',
      );
    } finally {
      button.disabled = false;
    }
  });
}
