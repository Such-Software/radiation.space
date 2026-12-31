import { nuclei } from '../../apps/collisions/src/abrasion.js';
import { emblem } from '../../apps/particles/src/guide/tiles.js';
import { initTerms } from '../../apps/shared/terms/terms.js';

// Hosted apps share the same map. Resolve from the page so subdirectory
// deployments work and no UI state needs to travel through a remote service.
const root = new URL(document.currentScript.dataset.siteRoot, location.href);
const routes = [
  ['particles/', 'Particle primer', 'Matter', '21 short lessons', 'Learn'],
  ['wiki/', 'Wiki', 'Light', 'Methods and sources', 'Learn'],
  ['mission/', 'Fly to Mars', 'Fly to Mars', 'Plan and fly a mission', 'Play'],
  ['explorer/', 'Spectrum explorer', 'Spectrum explorer', 'Measure ISS flux', 'Labs'],
  ['collisions/', 'Cosmic ray collisions', 'Air shower', 'Trace particle showers', 'Labs'],
  ['lab/', 'Collision lab', 'Collision lab', 'Collide nuclei', 'Labs'],
  ['silicon/', 'Silicon lab', 'Silicon lab', 'Test a detector', 'Labs'],
  ['', '3D home', 'Earth orbit', 'Radiation around Earth, live', 'Home'],
];
const next = {
  'isotopes/': ['particles/?lesson=atom', 'Build an atom, shell by shell'],
  'lessons/': ['particles/', 'Start the particle primer'],
  'storms/': ['?watch=storm', 'Watch a solar storm in 3D'],
  '': ['explorer/', 'Measure the radiation spectrum'],
  'particles/': ['silicon/?mode=sweep', 'See photons interact with silicon'],
  'explorer/': ['mission/', 'Shield a crew on the way to Mars'],
  'mission/': ['wiki/mission.html', 'How mission dose is calculated'],
  'collisions/': ['lab/?mode=events', 'Inspect a nuclear reaction'],
  'lab/': ['collisions/?scene=wall', 'Follow fragments through the ISS wall'],
  'silicon/': ['particles/?id=alpha&mode=lattice', 'Follow a hit through a crystal'],
  'wiki/': ['particles/?lesson=atom', 'Build an atom, shell by shell'],
};
function suggestion(current) {
  const q = new URLSearchParams(location.search);
  if (current === 'particles/' && !q.has('id') && (q.get('lesson') || 'atom') === 'atom') {
    const isotope = q.get('isotope') || 'He-4';
    const beam = isotope.replace('-', '');
    if (Object.hasOwn(nuclei, beam) && /^([A-Z][a-z]?)-(\d+)$/.test(isotope))
      return ['lab/?mode=geometry&p=' + beam, 'Aim ' + isotope + ' at aluminum'];
    return ['lab/?mode=geometry&p=Fe56', 'Explore a collision with Fe-56'];
  }
  if (current === 'lab/' && q.get('mode') === 'geometry') {
    const beam = q.get('p') || 'Fe56';
    if (Object.hasOwn(nuclei, beam)) {
      const isotope = beam.replace(/(\d+)/, '-$1');
      return ['particles/?lesson=atom&isotope=' + isotope, 'Look inside ' + isotope];
    }
  }
  if (current === 'collisions/' && q.get('scene') === 'atmosphere')
    return ['wiki/atmospheric-secondaries.html', 'What reaches the ground?'];
  if (current === 'silicon/' && q.get('mode') === 'sweep')
    return ['particles/?lesson=silicon', 'How photons release charge'];
  if (current === 'wiki/') {
    const activity = document.querySelector('#activity a[href]');
    if (activity)
      return [activity.href, activity.querySelector('strong')?.textContent || 'Open the related experiment'];
  }
  return next[current];
}
function create(tag, cls, text) {
  const node = document.createElement(tag);
  node.className = 'rs-' + cls;
  if (text) node.textContent = text;
  return node;
}
function link(path, cls, title) {
  const a = create('a', cls, title);
  a.href = new URL(path, root).href;
  return a;
}
const sheet = create('dialog', 'directory');
sheet.id = 'rs-directory';
sheet.setAttribute('aria-labelledby', 'rs-title');
const header = create('div', 'heading');
const title = create('h2', 'title', 'Explore radiation.space');
title.id = 'rs-title';
const close = create('button', 'close', '×');
close.type = 'button';
close.setAttribute('aria-label', 'Close site menu');
close.onclick = () => sheet.close();
header.append(title, close);
const grid = create('div', 'places');
// The static reference pages (tools/lib/pages.mjs) are not places on the map: none is marked.
const reference = ['isotopes/', 'lessons/', 'storms/'].find((path) =>
  location.pathname.startsWith(new URL(path, root).pathname),
);
const current =
  reference ||
  routes.find(([path]) => location.pathname.startsWith(new URL(path, root).pathname) && path)?.[0] ||
  '';
const search = link('wiki/#find', 'find', 'Find isotopes, lessons or labs');
search.prepend(create('span', 'lens'));
const onward = link('', 'onward');
const updates = link('wiki/contact.html', 'updates', 'Get updates by email');
sheet.append(header, search, grid, onward, updates);
function populate() {
  let group = '';
  for (const [path, name, kind, hint, heading] of routes) {
    if (heading !== group) grid.append(create('h3', 'group', (group = heading)));
    const a = link(path, 'place');
    const label = create('span', 'name', name);
    const here = path === current;
    if (here) a.setAttribute('aria-current', 'location');
    label.append(create('small', 'hint', here ? 'You are here' : hint));
    const art = emblem(kind);
    art.className = 'rs-illustration';
    a.append(art, label);
    grid.append(a);
  }
}
function open() {
  if (!sheet.isConnected) {
    populate();
    document.body.append(sheet);
  }
  const [href, label] = suggestion(current);
  onward.href = new URL(href, root).href;
  onward.replaceChildren(
    create('span', 'kicker', 'Try next'),
    create('span', 'suggestion', label),
    create('span', 'arrow', '→'),
  );
  document.dispatchEvent(new Event('site-menu-open'));
  sheet.showModal();
  sheet.scrollTop = 0;
}
document.querySelectorAll('.rs-menu-trigger, [data-site-menu]').forEach((button) => {
  button.addEventListener('click', open);
});
sheet.addEventListener('click', (e) => {
  if (e.target !== sheet) return;
  const r = sheet.getBoundingClientRect();
  if (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom) sheet.close();
});
sheet.addEventListener('keydown', (e) => e.stopPropagation());
sheet.addEventListener('click', (e) => {
  if (e.target.closest('a')) sheet.close();
});

// The wiki and the reference pages have no script of their own that starts the terms.
initTerms();
