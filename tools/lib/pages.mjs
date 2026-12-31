/**
 * Static reference pages for readers and search engines: one per isotope, element, primer lesson
 * and curated storm, with an index for each family.
 *
 *   isotopes/    from the primer's nuclide table (tools/lib/isotopes.mjs)
 *   lessons/     from the primer's lessons, teaching script and quizzes, with the stills of
 *                tools/render-lessons.mjs
 *   storms/      from services/ingest/library/storms.json and data/storm_series.json
 *
 * Every number comes from those owners. The pages work without a script; the storm pages add a
 * readout under the pointer (site/scripts/storm.js).
 */
import { siteHeader } from './header.mjs';
import { term } from '../../apps/shared/terms/term.js';
import fs from 'node:fs';
import path from 'node:path';
import { lessons } from '../../apps/particles/src/guide/index.js';
import { course, promises } from '../../apps/particles/src/guide/course.js';
import { tasks } from '../../apps/particles/src/guide/investigate.js';
import { energy } from '../../apps/particles/src/guide/decay-energy.js';
import { chartBranches, families, family, position } from '../../apps/particles/src/guide/nuclides.js';
import { nuclei } from '../../apps/collisions/src/abrasion.js';
import { gLevel, xrayClass } from '../../apps/shared/swpc-scales.js';
import { COMPONENTS, levelColor } from '../../apps/shared/palette.js';
import { SITE_URL } from './site.mjs';
import { loadRefs, escapeHtml as esc } from './refs.mjs';
import { kpText, windowText, linkTime, dayText } from './storm-library.mjs';
import * as iso from './isotopes.mjs';
import { elementName } from './elements.mjs';

const link = (href, text, cls) => `<a${cls ? ` class="${cls}"` : ''} href="${esc(href)}">${text}</a>`;
const out = (href, text) => `<a href="${esc(href)}" rel="noopener">${esc(text)}</a>`;
const facts = (rows) =>
  `<dl class="facts">${rows
    .filter(([, v]) => v)
    .map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`)
    .join('')}</dl>`;
const table = (head, rows) =>
  `<div class="tablewrap"><table><thead><tr>${head.map((h) => `<th scope="col">${h}</th>`).join('')}</tr></thead><tbody>` +
  rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('') +
  '</tbody></table></div>';
const listText = (xs, word = 'and') =>
  xs.length < 2 ? xs.join('') : `${xs.slice(0, -1).join(', ')} ${word} ${xs.at(-1)}`;
const capital = (s) => s[0].toUpperCase() + s.slice(1);

export function buildPages({ root, site, cssHref, stormJs, sharedHead, emit }) {
  const template = fs.readFileSync(path.join(root, 'site/templates/page.html'), 'utf8');
  const sitemap = [];

  /** `trail` is [[href, text], ...] below the home page; the page itself comes last, by its `name`. */
  function write(
    rel,
    { kind, title, name, summary, description, content, trail = [], prev, next, image, imageAlt, about },
  ) {
    const address = rel.replace(/(^|\/)index\.html$/, '$1');
    const step = (p, label) =>
      p ? `<a href="${p[0]}"><span>${label}</span>${esc(p[1])}</a>` : '<span></span>';
    const dir = `${SITE_URL}/${kind}/`;
    const crumbs = [
      [`${SITE_URL}/`, 'radiation.space'],
      ...trail.map(([h, t]) => [new URL(h, dir).href, t]),
      [`${SITE_URL}/${address}`, name],
    ];
    const data = [
      {
        '@context': 'https://schema.org',
        '@type': 'BreadcrumbList',
        itemListElement: crumbs.map(([item, text], i) => ({
          '@type': 'ListItem',
          position: i + 1,
          name: text,
          item,
        })),
      },
      ...(about ? [{ '@context': 'https://schema.org', url: `${SITE_URL}/${address}`, ...about }] : []),
    ];
    const values = {
      head: sharedHead('../', {
        title: esc(title),
        description: esc(description),
        path: address,
        image,
        imageAlt: imageAlt && esc(imageAlt),
      }),
      title: esc(title),
      css: `../${cssHref}`,
      // Data, not a script: the policy does not run it and nothing on the page reads it.
      data: `<script type="application/ld+json">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`,
      root: '../',
      kind,
      crumbs: [link('../', 'Home'), ...trail.map(([h, t]) => link(h, esc(t)))].join(
        '<span aria-hidden="true">/</span>',
      ),
      page_title: esc(name),
      summary,
      content,
      prev: step(prev, 'Previous'),
      next: step(next, 'Next'),
      version: site.version,
      revision: site.revision,
    };
    let html = siteHeader(template, '../');
    for (const [key, value] of Object.entries(values)) html = html.split(`{{${key}}}`).join(value);
    const left = html.match(/\{\{[a-zA-Z_]+\}\}/);
    if (left) throw new Error(`pages: ${rel} has the unfilled placeholder ${left[0]}`);
    emit(rel, html);
    sitemap.push({ path: rel });
  }

  isotopePages(write);
  lessonPages(write, root);
  stormPages(write, root, stormJs);
  return { sitemap };
}

/* Isotopes */

const NUCLIDES = 'https://www-nds.iaea.org/relnsd/vcharthtml/api_v0_guide.html';
const nuclideSource =
  `<h2 id="sources">Source</h2><p>Half-lives, decay modes, abundances and mass excesses come from the ` +
  `${out(NUCLIDES, 'IAEA LiveChart of Nuclides')}, extracted October 18, 2023. Values are for ground states and omit their ` +
  `uncertainties. The table gives no branching ratios. ${link('../wiki/particles.html#start-with-matter', 'How we read the data')}.</p>`;

function isotopePages(write) {
  const paged = iso.pageIsotopes();
  const has = new Set(paged.map((r) => r.id));
  const name = (row) => iso.longName(row);
  const to = (row, text = name(row)) => (has.has(row.id) ? link(`${iso.isotopeSlug(row)}.html`, text) : text);
  const modeText = (row) =>
    iso.decays(row).map((d) => capital(d.name) + (d.daughter ? ` to ${to(d.daughter)}` : ''));
  const madeFrom = new Map();
  for (const row of paged)
    for (const d of new Set(iso.decays(row).flatMap((x) => x.daughter ?? [])))
      madeFrom.set(d, [...(madeFrom.get(d) ?? []), row]);
  const swatch = (row) => chartBranches(row)[0];
  const life = (row) => iso.lifeText(row);
  const list = [...iso.elements.values()];

  for (const [i, row] of paged.entries()) {
    const title = name(row);
    const alias = iso.ALIAS[row.id];
    const n = row.a - row.z;
    const el = elementName(row.z).toLowerCase();
    const modes = iso.decays(row);
    const stable = row.status === 'Stable';
    const known = !stable && life(row) !== 'Unknown';
    const nucleons = `${row.z} proton${row.z > 1 ? 's' : ''} and ${n || 'no'} neutron${n === 1 ? '' : 's'}`;
    const goes = listText(
      modes.map((m) => m.name + (m.daughter ? ` to ${name(m.daughter).toLowerCase()}` : '')),
      'or',
    );
    const kindOf = stable ? 'a stable' : row.status === 'Radioactive' ? 'a radioactive' : 'an';
    const summary =
      `${alias ? `${alias}, or ${title.toLowerCase()},` : title} is ${kindOf} isotope of ${el} with ${nucleons}.` +
      (known ? ` Its half-life is ${life(row)}.` : '') +
      (goes ? ` It undergoes ${goes}.` : '') +
      (Number(row.percent) > 0 ? ` It makes up ${row.percent}% of natural ${el}.` : '');
    const u = iso.atomicMass(row);
    const binding = iso.bindingPerNucleon(row);
    const activity = iso.activityText(row);
    const chain = iso.chain(row).slice(1);
    const parents = madeFrom.get(row) ?? [];
    const seconds = iso.halfLifeSeconds(row);

    let content =
      `<p class="act">${link(`../particles/?lesson=atom&isotope=${row.id}`, `Open ${row.id} in 3D`, 'go')}` +
      (nuclei[row.id.replace('-', '')]
        ? link(
            `../lab/?mode=geometry&p=${row.id.replace('-', '')}`,
            `Collide ${row.id} with aluminum`,
            'go quiet',
          )
        : '') +
      '</p>' +
      facts([
        ['Half-life', life(row)],
        ['Protons (Z)', row.z],
        ['Neutrons (N)', String(n)],
        ['Natural abundance', Number(row.percent) > 0 ? `${row.percent}%` : ''],
        ['Atomic mass', u ? `${u.toFixed(5)} u` : ''],
        ['Binding energy per nucleon', binding ? `${binding.toFixed(3)} ${term('mev', 'MeV')}` : ''],
        ['Activity of one gram', activity ?? ''],
      ]);
    if (modes.length) {
      const energies = modes.flatMap((m) => m.energies.map((e) => [m, e]));
      content += `<h2 id="decay">How it decays</h2><ul>${modeText(row)
        .map((t) => `<li>${t}</li>`)
        .join('')}</ul>`;
      if (energies.length) {
        const carries = (e) =>
          e.kinetic
            ? `${e.actor === 'alpha' ? 'Alpha' : 'Particle'} about ${energy(e.line?.kinetic ?? e.kinetic, e.digits)}`
            : e.endpoint
              ? `${e.actor === 'beta_plus' ? 'Positron' : 'Electron'} up to ${energy(e.endpoint, e.digits)}`
              : e.actor === 'electron_capture'
                ? 'Mostly the neutrino'
                : 'Shared by the products';
        const label = {
          alpha: 'Alpha',
          beta_minus: 'Beta minus',
          beta_plus: 'Beta plus',
          electron_capture: 'Electron capture',
        };
        content +=
          table(
            ['Mode', 'Energy released', 'Who carries it'],
            energies.map(([m, e]) => [label[e.actor] ?? capital(m.name), energy(e.q, e.digits), carries(e)]),
          ) +
          '<p class="note">Energies are for a decay straight to the daughter’s ground state. ' +
          'A daughter left excited keeps part of the energy and usually gives it off as gamma rays, which this table does not list.</p>';
      }
      if (seconds && !/^[<>≤≥]/.test(row.life))
        content += `<p>After 10 half-lives, about 0.1% of a sample is left.</p>`;
    }
    if (chain.length > 1)
      content +=
        `<h2 id="chain">Decay chain</h2><p>${title} leads to ${chain.length} other isotopes${chain.some((x) => x.status === 'Stable') ? `, ending at ${listText(chain.filter((x) => x.status === 'Stable').map((x) => to(x)))}` : ''}. This follows the reported alpha, beta and single-particle decays. Fission, cluster decay and delayed particles are left out.</p>` +
        table(
          ['Isotope', 'Half-life', 'Decay'],
          chain.map((x) => [to(x), life(x), modeText(x).join('<br>') || 'None observed']),
        );
    if (parents.length)
      content += `<h2 id="parents">Made by the decay of</h2><p class="chips">${parents.map((p) => to(p)).join(' ')}</p>`;
    content += neighborhood(row, has, swatch, life) + nuclideSource;
    write(`isotopes/${iso.isotopeSlug(row)}.html`, {
      kind: 'isotopes',
      name: alias ? `${alias} (${title})` : title,
      title: `${alias ? `${alias} (${title})` : title}: ${stable ? 'mass, abundance and binding energy' : `half-life, decay${chain.length > 1 ? ' chain' : ''} and energy`} · radiation.space`,
      summary,
      description: summary,
      content,
      trail: [
        ['./', 'Isotopes'],
        [`${iso.elementSlug(row.z)}.html`, elementName(row.z)],
      ],
      prev: paged[i - 1] && [`${iso.isotopeSlug(paged[i - 1])}.html`, name(paged[i - 1])],
      next: paged[i + 1] && [`${iso.isotopeSlug(paged[i + 1])}.html`, name(paged[i + 1])],
      image: 'og-particles.jpg',
      imageAlt: 'The particle primer: a copper atom with its electron shells',
    });
  }

  for (const [i, { z, symbol, list: all }] of list.entries()) {
    const full = elementName(z);
    const [r, c] = position(z);
    const stable = all.filter((x) => x.status === 'Stable');
    const natural = all.filter((x) => Number(x.percent) > 0);
    const longest = all
      .filter((x) => x.status === 'Radioactive' && !/^[<>≤≥]/.test(x.life))
      .sort((a, b) => iso.halfLifeSeconds(b) - iso.halfLifeSeconds(a))[0];
    const summary =
      `${full} (${symbol}) is element ${z}. ` +
      (stable.length
        ? `It has ${stable.length} stable isotope${stable.length > 1 ? 's' : ''}: ${listText(stable.map(name)).toLowerCase()}.`
        : 'It has no stable isotopes.') +
      (longest && iso.halfLifeSeconds(longest)
        ? ` The longest-lived radioactive one here is ${name(longest).toLowerCase()}, with a half-life of ${life(longest)}.`
        : '');
    write(`isotopes/${iso.elementSlug(z)}.html`, {
      kind: 'isotopes',
      name: `${full} isotopes`,
      title: `${full} isotopes: half-lives, abundance and decay · radiation.space`,
      summary,
      description: summary,
      content:
        `<p class="act">${link(`../particles/?lesson=atom&isotope=${all.find((x) => x === iso.elements.get(z).example).id}`, `Open ${full.toLowerCase()} in 3D`, 'go')}</p>` +
        facts([
          ['Atomic number', z],
          ['Family', family(z, r, c)],
          ['Isotopes listed', all.length],
          ['Found in nature', natural.length ? String(natural.length) : ''],
        ]) +
        `<h2 id="isotopes">All ${all.length} ${full.toLowerCase()} isotopes</h2>` +
        table(
          ['Isotope', 'Half-life', 'Abundance', 'Decay'],
          all.map((x) => [
            to(x),
            life(x),
            Number(x.percent) > 0 ? `${x.percent}%` : '',
            modeText(x).join('<br>') || (x.status === 'Stable' ? 'None observed' : 'Unknown'),
          ]),
        ) +
        nuclideSource,
      trail: [['./', 'Isotopes']],
      prev: list[i - 1] && [`${iso.elementSlug(z - 1)}.html`, elementName(z - 1)],
      next: list[i + 1] && [`${iso.elementSlug(z + 1)}.html`, elementName(z + 1)],
      image: 'og-particles.jpg',
      imageAlt: 'The particle primer: a copper atom with its electron shells',
    });
  }

  const often = [
    'H-3',
    'C-14',
    'F-18',
    'K-40',
    'Fe-56',
    'Co-60',
    'Sr-90',
    'Tc-99',
    'I-131',
    'Cs-137',
    'Ir-192',
    'Rn-222',
    'Ra-226',
    'Th-232',
    'U-235',
    'U-238',
    'Pu-238',
    'Pu-239',
    'Am-241',
    'Cf-252',
  ];
  write('isotopes/index.html', {
    kind: 'isotopes',
    name: 'Isotopes',
    title: 'Isotopes: half-lives, decay chains and binding energies · radiation.space',
    summary: `Pick an element to see its isotopes. ${paged.length} of the ${iso.isotopes.size.toLocaleString('en-US')} isotopes listed have a page with decay energies and the full chain.`,
    description: `Half-life, decay modes, decay chain, mass and binding energy for ${paged.length} isotopes of all 118 elements, from IAEA nuclear data.`,
    content:
      `<nav class="elements" aria-label="Elements">${list
        .map(({ z, symbol }) => {
          const [r, c] = position(z);
          return `<a href="${iso.elementSlug(z)}.html" style="--row:${r};--col:${c};--tile:${families[family(z, r, c)]}"><small>${z}</small><b>${symbol}</b><span>${elementName(z)}</span></a>`;
        })
        .join('')}</nav>` +
      `<h2 id="often">Often looked up</h2><p class="chips">${often.map((id) => to(iso.isotopes.get(id))).join(' ')}</p>` +
      nuclideSource,
    image: 'og-particles.jpg',
    imageAlt: 'The particle primer: a copper atom with its electron shells',
  });
}

/** The corner of the nuclide chart around one isotope: protons up, neutrons right, as in the primer. */
function neighborhood(row, has, swatch, life) {
  const n = row.a - row.z;
  const top = Math.min(118, Math.max(row.z + 2, 5));
  const left = Math.max(0, n - 3);
  const cells = [];
  const used = new Map();
  for (let z = top; z > top - 5; z--)
    for (let k = left; k < left + 7; k++) {
      const x = iso.elements.get(z)?.list.find((y) => y.a === z + k);
      const far = Math.abs(k - n) > 2 ? ' far' : '';
      if (!x) {
        cells.push(`<span class="void${far}"></span>`);
        continue;
      }
      const mark = swatch(x);
      const mode = mark.mode;
      const plain = {
        Stable: 'Stable',
        'B-': 'Beta minus',
        'B+': 'Beta plus',
        EC: 'Electron capture',
        'EC+B+': 'Capture or beta plus',
        A: 'Alpha',
        SF: 'Fission',
        N: 'Neutron',
        P: 'Proton',
        Other: 'Other',
        Radioactive: 'Mode unknown',
        Unknown: 'Unknown',
      }[mode];
      used.set(
        mode,
        `<span style="--tile:${mark.color}">${mode === 'Stable' ? '' : `${mark.mark} `}${plain}</span>`,
      );
      const inner = `<small>${mark.mark}</small><b>${x.id}</b>`;
      const attrs = `style="--tile:${mark.color}" title="${esc(`${iso.longName(x)}: ${life(x)}`)}"`;
      cells.push(
        x === row
          ? `<span class="here" aria-current="true" ${attrs}>${inner}</span>`
          : has.has(x.id)
            ? `<a class="${far.trim()}" href="${iso.isotopeSlug(x)}.html" ${attrs}>${inner}</a>`
            : `<span class="plain${far}" ${attrs}>${inner}</span>`,
      );
    }
  return (
    `<h2 id="nearby">Nearby on the nuclide chart</h2><p>Protons increase upward and neutrons to the right.</p>` +
    `<div class="chart">${cells.join('')}</div><p class="key">${[...used.values()].join('')}</p>`
  );
}

/* Lessons */

function lessonPages(write, root) {
  for (const [i, l] of lessons.entries()) {
    const c = course[l.id];
    const [question, answer, why] = tasks[l.id];
    const image = `lessons/${l.id}.jpg`;
    if (!fs.existsSync(path.join(root, 'site/static', image)))
      throw new Error(
        `pages: lesson "${l.id}" has no still at site/static/${image}; run tools/render-lessons.mjs`,
      );
    const alt = `${l.title}: ${l.body}`;
    const detail = [l.detail].flat();
    const sources = [...new Map(l.refs.map((r) => [r[1], r])).values()];
    write(`lessons/${l.id}.html`, {
      kind: 'lessons',
      name: l.title,
      title: `${l.title}${/\?$/.test(l.title) ? '' : ':'} ${c.ask === l.title ? 'an interactive lesson' : c.ask} · radiation.space`,
      summary: esc(c.ask),
      description: `${l.body} ${l.caption.join(' ')}`,
      content:
        `<a class="scene" href="../particles/?lesson=${l.id}"><img src="../${image}" width="1200" height="630" alt="${esc(alt)}"><span class="go">Open the live scene</span></a>` +
        `<p class="answer">${esc(l.body)}</p>` +
        `<h2 id="steps">Step by step</h2><ol class="steps">${l.variants
          .map(
            (v, k) =>
              `<li>${link(`../particles/?lesson=${l.id}&v=${k}`, esc(v))}<span>${esc(l.caption[k])}</span></li>`,
          )
          .join('')}</ol>` +
        `<h2 id="how">How it works</h2>${detail.map((d) => `<p>${esc(d)}</p>`).join('')}` +
        `<h2 id="space">In space</h2><p>${esc(c.space)}</p>` +
        `<h2 id="check">Check yourself</h2><details class="check"><summary>${esc(question)}</summary><p><b>${esc(l.variants[answer])}.</b> ${esc(why)}</p></details>` +
        `<h2 id="sources">Sources</h2><ul>${sources.map(([text, href]) => `<li>${out(href, text)}</li>`).join('')}</ul>`,
      trail: [['./', 'Lessons']],
      prev: lessons[i - 1] && [`${lessons[i - 1].id}.html`, lessons[i - 1].title],
      next: lessons[i + 1] && [`${lessons[i + 1].id}.html`, lessons[i + 1].title],
      image,
      imageAlt: alt,
      about: {
        '@type': 'LearningResource',
        name: l.title,
        description: l.body,
        learningResourceType: 'Interactive lesson',
        isAccessibleForFree: true,
        inLanguage: 'en',
        license: 'https://opensource.org/license/mit',
        image: `${SITE_URL}/${image}`,
      },
    });
  }
  const chapters = [...new Set(lessons.map((l) => l.name))];
  write('lessons/index.html', {
    kind: 'lessons',
    name: 'Radiation lessons',
    title: `${lessons.length} free lessons on atoms, light, ion beams and solar storms · radiation.space`,
    summary: `${lessons.length} short lessons, from one atom to a solar storm. Each has a live scene you can move.`,
    description: `${lessons.length} free interactive lessons on radiation: atoms and ions, light from radio to gamma rays, fast nuclei in matter and how the Sun erupts.`,
    content:
      `<p class="act">${link('../particles/', 'Start the primer', 'go')}</p>` +
      chapters
        .map(
          (name, k) =>
            `<h2>${esc(name)}</h2><p>${esc(promises[k])}</p><div class="cards">${lessons
              .filter((l) => l.name === name)
              .map(
                (l) =>
                  `<a href="${l.id}.html"><img src="${l.id}.jpg" width="1200" height="630" loading="lazy" alt=""><b>${esc(l.title)}</b><span>${esc(course[l.id].ask)}</span></a>`,
              )
              .join('')}</div>`,
        )
        .join(''),
    image: 'og-particles.jpg',
    imageAlt: 'The particle primer: a copper atom with its electron shells',
  });
}

/* Storms */

const SLUG = {
  '2003-10': 'halloween-2003',
  '2024-05': 'may-2024',
  '2017-09': 'september-2017',
  '1989-10': 'october-1989',
};
const HOUR = 3600e3;

function stormPages(write, root, stormJs) {
  const read = (rel) => JSON.parse(fs.readFileSync(path.join(root, rel), 'utf8'));
  const refs = loadRefs(root);
  const series = read('data/storm_series.json').storms;
  const storms = [...read('services/ingest/library/storms.json').storms].sort((a, b) =>
    a.from < b.from ? 1 : -1,
  );
  const cite = (id) => link(`../wiki/references.html#${id}`, esc(refs.label(id)), 'cite');
  const time = (t) => `${dayText(t)}${t.length > 10 ? `, ${t.slice(11, 16)}` : ''}`;
  const top = (s) => s.flares.reduce((a, b) => (Number(b.class.slice(1)) > Number(a.class.slice(1)) ? b : a));
  const peak = (s) => s.protons.reduce((a, b) => (b.ge10_pfu > a.ge10_pfu ? b : a));
  const peakText = (s) =>
    pfu(peak(s).ge10_pfu) + (/derived/.test(peak(s).as) ? ' <span class="own">our derivation</span>' : '');
  const pfu = (v) => `${v.toLocaleString('en-US')} pfu`;

  for (const [i, s] of storms.entries()) {
    if (!SLUG[s.id])
      throw new Error(`pages: storm "${s.id}" has no address; add it to SLUG in tools/lib/pages.mjs`);
    const data = series[s.id];
    if (!data)
      throw new Error(
        `pages: data/storm_series.json has no storm "${s.id}"; run tools/build-storm-series.mjs`,
      );
    const events = [
      ...s.flares.map((f) => [f.t, `${esc(f.class)} flare`, f.as, f.ref]),
      ...s.protons.map((p) => [p.t, `Protons above 10 MeV peak at ${pfu(p.ge10_pfu)}`, p.as, p.ref]),
      ...s.kp_max.t.map((t) => [
        t,
        `Kp reaches ${kpText(s.kp_max.value)} (3-hour interval)`,
        '',
        s.kp_max.ref,
      ]),
      ...s.gle.map((g) => [
        g.day,
        `Ground level enhancement ${g.n}: secondary particles reach detectors on the ground`,
        '',
        'oulu_gle_db',
      ]),
    ].sort((a, b) => (a[0] < b[0] ? -1 : 1));
    const replay = `../?v=2&t=${linkTime(s.share_t)}`;
    const days = Array.from({ length: data.hours / 24 }, (_, d) => d);
    const max = (column, from, n) => {
      const v = column.slice(from, from + n).filter((x) => x !== null);
      return v.length ? Math.max(...v) : null;
    };
    const none = '<span class="own">no data</span>';
    write(`storms/${SLUG[s.id]}.html`, {
      kind: 'storms',
      name: s.title,
      title: `${s.title}: flares, protons and Kp, hour by hour · radiation.space`,
      summary: esc(s.summary),
      description: s.summary,
      content:
        `<p class="act">${link(replay, 'Replay it in 3D', 'go')}</p>` +
        facts([
          ['Dates', esc(windowText(s.from, s.to))],
          ['Largest flare', `${esc(top(s).class)}`],
          [`Peak protons above 10 ${term('mev', 'MeV')}`, peakText(s)],
          ['Highest Kp', kpText(s.kp_max.value)],
        ]) +
        `<h2 id="record">Hour by hour</h2><p>Times are UTC.</p>` +
        stormCharts(data) +
        `<h2 id="timeline">Timeline</h2>` +
        table(
          ['Time (UTC)', 'Event', 'Source'],
          events.map(([t, what, as, ref]) => [
            time(t),
            what,
            `${as ? `<span class="own">${esc(as)}</span> ` : ''}${cite(ref)}`,
          ]),
        ) +
        `<h2 id="days">Daily peaks</h2>` +
        table(
          [
            'Day',
            'X-rays (watts per m²)',
            `Protons above 10 ${term('mev', 'MeV')} (${term('pfu', 'pfu')})`,
            term('kp', 'Kp'),
            'Wind (km/s)',
          ],
          days.map((d) => {
            const x = max(data.xrays_long, d * 24, 24);
            const p = max(data.protons_ge10, d * 24, 24);
            const w = max(data.wind_speed, d * 24, 24);
            const k = max(data.kp, d * 8, 8);
            return [
              dayText(new Date(Date.parse(data.t0) + d * 24 * HOUR).toISOString()),
              x === null
                ? none
                : `${xrayClass(x)} <span class="own">${x
                    .toExponential(1)
                    .replace('e-', ' × 10⁻')
                    .replace(/⁻(\d)$/, (_, e) => `⁻${'⁰¹²³⁴⁵⁶⁷⁸⁹'[e]}`)}</span>`,
              p === null ? none : Number(p.toPrecision(3)).toLocaleString('en-US'),
              k === null ? none : kpText(k),
              w === null ? none : String(Math.round(w)),
            ];
          }),
        ) +
        `<h2 id="reading">Reading the record</h2><ul>` +
        `<li><b>pfu</b> counts protons per cm² per second per steradian. NOAA calls a radiation storm at 10 pfu.</li>` +
        `<li><b>Kp</b> measures disturbance of Earth’s magnetic field from 0 to 9. NOAA calls a geomagnetic storm at 5. Bar colors step from green below a storm through G1 to G5.</li>` +
        `<li><b>Flare classes</b> in the timeline are as first reported where marked. The chart uses today’s calibration, so a flare can read differently there.</li>` +
        `<li>Solar wind times refer to the bow shock in front of Earth. Gaps mean no spacecraft upstream had data.</li></ul>` +
        `<p>${link('../wiki/live-space-weather.html', 'How we import and check the record')}. ` +
        `${link('../wiki/solar-energetic-particles.html', 'Where the protons come from')}. ` +
        `${link('../lessons/sun.html', 'Lesson: solar eruptions')}.</p>` +
        `<h2 id="sources">Sources</h2><ul>${[...new Set([...s.refs, 'omni_hro'])].map((r) => `<li>${cite(r)}</li>`).join('')}</ul>` +
        `<script defer src="../${stormJs}"></script>`,
      trail: [['./', 'Solar storms']],
      prev: storms[i - 1] && [`${SLUG[storms[i - 1].id]}.html`, storms[i - 1].title],
      next: storms[i + 1] && [`${SLUG[storms[i + 1].id]}.html`, storms[i + 1].title],
    });
  }
  write('storms/index.html', {
    kind: 'storms',
    name: 'Solar storms',
    title: 'Four great solar storms, hour by hour · radiation.space',
    summary:
      'Four storms from the satellite record, with flares, protons, solar wind and Kp. Replay any of them in 3D.',
    description: `Measured flares, protons, solar wind and Kp for four solar storms: ${listText(storms.map((s) => s.title))}. With charts, timelines and 3D replays.`,
    content:
      table(
        [
          'Storm',
          'Largest flare',
          `Peak protons above 10 ${term('mev', 'MeV')}`,
          `Highest ${term('kp', 'Kp')}`,
        ],
        storms.map((s) => [
          `${link(`${SLUG[s.id]}.html`, esc(s.title))}<br><span class="own">${esc(windowText(s.from, s.to))}</span>`,
          esc(top(s).class),
          peakText(s),
          kpText(s.kp_max.value),
        ]),
      ) +
      `<p>${link('../?watch=storm', 'Watch a storm in 3D')}. ${link('../', 'See today’s space weather')}.</p>`,
  });
}

/** Four stacked panels on one time axis. Shapes stretch in SVG; every label is HTML, so it never shrinks. */
function stormCharts(data) {
  const H = 100;
  const panels = [
    {
      id: 'xrays_long',
      name: 'X-rays',
      unit: 'flare class',
      color: COMPONENTS.flare.color,
      log: [-8, -2],
      ticks: [
        [1e-6, 'C1'],
        [1e-5, 'M1'],
        [1e-4, 'X1'],
        [1e-3, 'X10'],
      ],
    },
    {
      id: 'protons_ge10',
      name: 'Protons above 10 MeV',
      unit: 'pfu',
      color: COMPONENTS.sep.color,
      log: [-1, 5],
      ticks: [
        [1, '1'],
        [10, '10'],
        [1e3, '1,000'],
        [1e5, '100,000'],
      ],
      mark: [10, 'Radiation storm'],
    },
    {
      id: 'wind_speed',
      name: 'Solar wind',
      unit: 'km/s',
      color: COMPONENTS.solar_wind.color,
      linear: [200, 1200],
      ticks: [
        [400, '400'],
        [800, '800'],
        [1200, '1,200'],
      ],
    },
    {
      id: 'kp',
      name: 'Kp',
      unit: '',
      linear: [0, 9],
      ticks: [
        [0, '0'],
        [5, '5'],
        [9, '9'],
      ],
      mark: [5, 'Geomagnetic storm'],
    },
  ];
  const W = data.hours;
  const start = Date.parse(data.t0);
  const month = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const every = 3;
  const days = Array.from({ length: Math.ceil(W / 24 / every) }, (_, k) => k * every);
  const dates = days
    .map((d, k) => {
      const at = new Date(start + d * 24 * HOUR);
      return `<span${k % 2 ? ' class="odd"' : ''} style="left:${((d * 2400) / W).toFixed(3)}%">${at.getUTCDate()} ${month[at.getUTCMonth()]}</span>`;
    })
    .join('');
  const html = panels.map((p) => {
    const y = (v) => {
      const f = p.log
        ? (Math.log10(Math.max(v, 10 ** p.log[0])) - p.log[0]) / (p.log[1] - p.log[0])
        : (v - p.linear[0]) / (p.linear[1] - p.linear[0]);
      return +(H * (1 - Math.min(1, Math.max(0, f)))).toFixed(2);
    };
    const values = data[p.id];
    let shape;
    if (p.id === 'kp')
      shape = values
        .map((v, k) =>
          v === null
            ? ''
            : `<rect x="${k * 3 + 0.3}" width="2.4" y="${y(v)}" height="${+(H - y(v)).toFixed(2)}" fill="${levelColor(gLevel(v))}"/>`,
        )
        .join('');
    else {
      let d = '';
      let pen = false;
      values.forEach((v, k) => {
        if (v === null) pen = false;
        else {
          d += `${pen ? 'L' : 'M'}${k + 0.5} ${y(v)}${pen ? '' : 'h0'}`;
          pen = true;
        }
      });
      shape = `<path d="${d}" fill="none" stroke="${p.color}" stroke-width="2" stroke-linejoin="round" stroke-linecap="round" vector-effect="non-scaling-stroke"/>`;
    }
    const grid = p.ticks
      .map(([v]) => `<path d="M0 ${y(v)}H${W}" class="grid" vector-effect="non-scaling-stroke"/>`)
      .join('');
    const mark = p.mark
      ? `<path d="M0 ${y(p.mark[0])}H${W}" class="limit" vector-effect="non-scaling-stroke"/>`
      : '';
    return (
      `<figure class="panel"><figcaption><b>${p.name}</b>${p.unit ? ` <span>${p.unit}</span>` : ''}${p.mark ? ` <span class="limitkey">${p.mark[1]} from ${p.mark[0]}</span>` : ''}<output data-series="${p.id}"></output></figcaption>` +
      `<div class="plot"><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" role="img" aria-label="${p.name} over the storm. The daily peaks are in the table below.">${grid}${mark}${shape}</svg>` +
      p.ticks.map(([v, t]) => `<span class="tick" style="top:${y(v)}%">${t}</span>`).join('') +
      '</div></figure>'
    );
  });
  const readout = JSON.stringify({
    t0: data.t0,
    hours: W,
    ...Object.fromEntries(panels.map((p) => [p.id, data[p.id]])),
  });
  return `<div class="storm" id="storm">${html.join('')}<div class="dates">${dates}</div></div><script type="application/json" id="storm-data">${readout}</script>`;
}
