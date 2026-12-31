/**
 * Wiki renderer: site/wiki/*.md to static HTML.
 *
 * The pages are plain Markdown with a small front matter block and a few directives that pull
 * facts from their single owner instead of restating them:
 *
 *   [@id]                      cite a work from data/references.json
 *   {{sources: <section>}}     the provenance table of one section of data/provenance.json
 *   {{model: <id>}}            method, validation and accuracy of one model from data/models.json
 *   {{models}}                 the summary table of every model
 *   {{references}}             the full bibliography, with where each work is used
 *   {{data-manifest}}          the precomputed tables and how each was produced
 *   {{not-modeled}}            what is left out and where to go instead, from data/provenance.json
 *   {{analytics-notice}}       what this build does about analytics, from site/analytics.json
 *   {{signup}}                 the updates form, when this deployment configures one (tools/lib/site.mjs)
 *   {{signup-notice}}          what this build does with an address typed into that form
 *   {{contact}}                the public contact address, when one is configured
 *   {{figure: <path> | <caption>}}   an image from the repository, with its caption
 *   {{include: <repo path>}}   a generated Markdown file, for example the validation results
 *   {{glossary}}               every unit and abbreviation the apps explain on tap, one anchor each
 *   {{storm-library}}          the curated storms of the historical library, with their sources,
 *                              from services/ingest/library/storms.json and requests.json
 *
 * A citation of an unknown id, a link to a missing page and an unknown directive all stop the
 * build with a message that names the page.
 */
import { siteHeader } from './header.mjs';
import fs from 'node:fs';
import path from 'node:path';
import { marked } from 'marked';
import { loadRefs, escapeHtml } from './refs.mjs';
import { analyticsNotice, signupNotice } from './site.mjs';
import { stormLibrary } from './storm-library.mjs';

const slug = (text) =>
  text
    .toLowerCase()
    .replace(/<[^>]+>/g, '')
    .replace(/&[a-z]+;/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

/** Split "---\nkey: value\n---\nbody" into {meta, body}. */
function frontMatter(source, page) {
  const m = source.match(/^---\n([\s\S]*?)\n---\n/);
  if (!m) throw new Error(`wiki: ${page} has no front matter`);
  const meta = {};
  for (const line of m[1].split('\n')) {
    const i = line.indexOf(':');
    if (i > 0) meta[line.slice(0, i).trim()] = line.slice(i + 1).trim();
  }
  for (const key of ['title', 'summary', 'status', 'updated'])
    if (!meta[key]) throw new Error(`wiki: ${page} front matter is missing "${key}"`);
  return { meta, body: source.slice(m[0].length) };
}

export function buildWiki({
  root,
  site,
  cssHref,
  jsHref,
  sharedHead,
  emit,
  analytics = null,
  signup = null,
}) {
  const dir = path.join(root, 'site/wiki');
  const refs = loadRefs(root);
  const models = JSON.parse(fs.readFileSync(path.join(root, 'data/models.json'), 'utf8'));
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'data/MANIFEST.json'), 'utf8'));
  const nav = JSON.parse(fs.readFileSync(path.join(dir, 'nav.json'), 'utf8'));
  const template = fs.readFileSync(path.join(root, 'site/templates/wiki.html'), 'utf8');

  const pageIds = nav.flatMap((group) => group.pages);
  const onDisk = fs
    .readdirSync(dir)
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.slice(0, -3));
  for (const id of onDisk)
    if (!pageIds.includes(id)) throw new Error(`wiki: ${id}.md is not listed in nav.json`);
  for (const id of pageIds)
    if (!onDisk.includes(id)) throw new Error(`wiki: nav.json lists "${id}" but ${id}.md does not exist`);

  const sources = Object.fromEntries(
    pageIds.map((id) => [id, frontMatter(fs.readFileSync(path.join(dir, `${id}.md`), 'utf8'), `${id}.md`)]),
  );
  let citations = 0;

  const cite = (id, page) => {
    if (!refs.has(id)) throw new Error(`wiki: ${page} cites [@${id}], which is not in data/references.json`);
    citations++;
    return `<a class="cite" href="references.html#${id}">${escapeHtml(refs.label(id))}</a>`;
  };
  const citeList = (ids, page) => ids.map((id) => cite(id, page)).join('; ');

  const table = (head, rows) =>
    `<div class="tablewrap"><table><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>` +
    rows.map((r) => `<tr>${r.map((c) => `<td>${c}</td>`).join('')}</tr>`).join('') +
    '</tbody></table></div>';
  const inline = (text) => marked.parseInline(String(text));

  const directives = {
    sources(arg, page) {
      const section = refs.provenance.sections.find((s) => s.id === arg);
      if (!section)
        throw new Error(
          `wiki: ${page} asks for sources "${arg}", which is not a section of data/provenance.json`,
        );
      return table(
        ['Used for', 'Source', 'Basis'],
        section.rows.map((row) => [
          inline(row.used_for),
          [
            row.refs.length ? citeList(row.refs, page) : '<span class="own">this project</span>',
            row.detail ? inline(row.detail) : '',
          ]
            .filter(Boolean)
            .join('<br>'),
          escapeHtml(row.basis || ''),
        ]),
      );
    },
    model(arg, page) {
      const m = models.models.find((x) => x.id === arg);
      if (!m) throw new Error(`wiki: ${page} asks for model "${arg}", which is not in data/models.json`);
      return (
        '<dl class="model">' +
        `<dt>Method</dt><dd>${inline(m.method)}</dd>` +
        `<dt>Checked against</dt><dd>${inline(m.checked_against || 'Nothing independent yet.')}</dd>` +
        `<dt>Expect</dt><dd>${inline(m.expect)}</dd>` +
        '</dl>'
      );
    },
    models(arg, page) {
      return table(
        ['Component', 'Method', 'Checked against', 'Expect'],
        models.models.map((m) => {
          if (!pageIds.includes(m.page))
            throw new Error(`wiki: data/models.json sends "${m.id}" to missing page "${m.page}"`);
          return [
            `<a href="${m.page}.html">${escapeHtml(m.name)}</a>`,
            inline(m.method),
            inline(m.checked_against || ''),
            inline(m.expect),
          ];
        }),
      );
    },
    glossary() {
      const entries = Object.entries(
        JSON.parse(fs.readFileSync(path.join(root, 'apps/shared/terms/glossary.json'), 'utf8')),
      ).sort(([, a], [, b]) => a.name.localeCompare(b.name));
      return `<dl class="glossary">${entries
        .map(([id, g]) => {
          const page = sources[g.page];
          if (!page) throw new Error(`wiki: glossary entry "${id}" names missing page "${g.page}"`);
          const symbols = [g.label, ...(g.also || [])]
            .filter((s) => s.toLowerCase() !== g.name.toLowerCase())
            .join(', ');
          return (
            `<dt id="${id}">${escapeHtml(g.name)}${symbols ? ` <span class="sym">${escapeHtml(symbols)}</span>` : ''}</dt>` +
            `<dd>${escapeHtml(g.say)} <a href="${g.page}.html">${escapeHtml(page.meta.title)}</a></dd>`
          );
        })
        .join('')}</dl>`;
    },
    references(arg, page) {
      const ids = Object.keys(refs.refs).sort((a, b) => refs.label(a).localeCompare(refs.label(b)));
      return (
        '<ul class="refs">' +
        ids
          .map((id) => {
            const r = refs.get(id);
            const used = refs.usedFor(id);
            const status = r.verify
              ? `<span class="badge ok" title="Bibliographic record confirmed against the publisher${r.accessed ? ` on ${r.accessed}` : ''}">record confirmed</span>`
              : '<span class="badge todo" title="Bibliographic record not yet confirmed against the publisher">record not yet confirmed</span>';
            return (
              `<li id="${id}"><div class="ref">${refs.format(id)}</div>` +
              `<div class="refmeta"><span class="badge">${escapeHtml(r.kind)}</span><span class="badge">${escapeHtml(r.strength.replace('_', ' '))}</span>${status}</div>` +
              (r.note ? `<div class="refnote">${inline(r.note)}</div>` : '') +
              (used.length
                ? `<details><summary>Used for (${used.length})</summary><ul>${used.map((u) => `<li><b>${escapeHtml(u.section)}.</b> ${inline(u.used_for)}</li>`).join('')}</ul></details>`
                : '') +
              '</li>'
            );
          })
          .join('') +
        '</ul>'
      );
    },
    figure(arg, page) {
      const [file, caption] = arg.split('|').map((x) => x.trim());
      if (!caption) throw new Error(`wiki: ${page}: {{figure: <repo path> | <caption>}} needs a caption`);
      if (!fs.existsSync(path.join(root, file)))
        throw new Error(`wiki: ${page} shows ${file}, which does not exist`);
      const name = path.basename(file);
      emit(`wiki/figures/${name}`, fs.readFileSync(path.join(root, file)));
      return `<figure><img src="figures/${name}" alt="${escapeHtml(caption)}" loading="lazy"><figcaption>${inline(caption)}</figcaption></figure>`;
    },
    'analytics-notice'() {
      return `<p>${inline(analyticsNotice(analytics))}</p>`;
    },
    signup() {
      if (!signup) return '<p>Updates by email are not set up on this copy of the site.</p>';
      // Sent by site/scripts/wiki.js. The second field is a trap for scripts and stays hidden.
      return (
        `<form class="signup" data-endpoint="${escapeHtml(signup.endpoint)}" data-app="${escapeHtml(signup.app)}" novalidate>` +
        '<label for="signup-email">Email address</label>' +
        '<div class="signup-row">' +
        '<input id="signup-email" name="email" type="email" autocomplete="email" inputmode="email" placeholder="you@example.org" required>' +
        '<input name="website" type="text" tabindex="-1" autocomplete="off" aria-hidden="true" class="signup-trap">' +
        '<button type="submit">Get updates</button>' +
        '</div>' +
        '<p class="signup-status" role="status"></p>' +
        '</form>'
      );
    },
    'signup-notice'() {
      return `<p>${inline(signupNotice(signup))}</p>`;
    },
    contact() {
      if (!signup?.contact) return '';
      const a = escapeHtml(signup.contact);
      return `<p class="contact">Write to <a href="mailto:${a}">${a}</a>.</p>`;
    },
    'not-modeled'() {
      return (
        '<ul>' +
        refs.provenance.not_modeled
          .map((x) => `<li><b>${escapeHtml(x.topic)}.</b> ${inline(x.pointer)}</li>`)
          .join('') +
        '</ul>'
      );
    },
    'data-manifest'() {
      return table(
        ['File', 'What it holds', 'Produced by', 'Tools', 'Size'],
        Object.entries(manifest.files).map(([name, f]) => [
          `<code>${escapeHtml(name)}</code>`,
          inline(f.description),
          f.generator ? `<code>${escapeHtml(f.generator)}</code>` : inline(f.source),
          escapeHtml(f.tools || ''),
          `${(f.bytes / 1024).toFixed(0)} kB`,
        ]),
      );
    },
    'storm-library'(arg, page) {
      return stormLibrary(root, { cite: (id) => cite(id, page), inline });
    },
    include(arg, page, renderer) {
      const file = path.join(root, arg);
      if (!fs.existsSync(file)) throw new Error(`wiki: ${page} includes ${arg}, which does not exist`);
      const text = fs
        .readFileSync(file, 'utf8')
        .replace(/^# .*\n/, '')
        .replace(/^> Status:.*\n/m, '')
        .replace(/^(#+) /gm, '#$1 ');
      return marked.parse(text, { renderer });
    },
  };

  function render(id) {
    const { meta, body } = sources[id];
    const page = `${id}.md`;
    const headings = [];
    const renderer = new marked.Renderer();
    renderer.heading = function ({ tokens, depth }) {
      const html = this.parser.parseInline(tokens);
      const anchor = slug(html);
      if (depth === 2) headings.push({ anchor, html });
      return `<h${depth} id="${anchor}">${html}</h${depth}>\n`;
    };
    renderer.table = function (token) {
      const cell = (c, tag) => `<${tag}>${this.parser.parseInline(c.tokens)}</${tag}>`;
      return (
        `<div class="tablewrap"><table><thead><tr>${token.header.map((c) => cell(c, 'th')).join('')}</tr></thead><tbody>` +
        token.rows.map((r) => `<tr>${r.map((c) => cell(c, 'td')).join('')}</tr>`).join('') +
        '</tbody></table></div>\n'
      );
    };
    renderer.link = function ({ href, title, tokens }) {
      const text = this.parser.parseInline(tokens);
      let target = href;
      const external = /^(https?:|mailto:)/.test(href);
      if (!external && !href.startsWith('#') && !href.startsWith('../')) {
        const [file, hash] = href.split('#');
        if (!file.endsWith('.md'))
          throw new Error(`wiki: ${page} links to "${href}"; link wiki pages as <page>.md`);
        const other = file.slice(0, -3);
        if (!pageIds.includes(other)) throw new Error(`wiki: ${page} links to missing page "${file}"`);
        target = `${other}.html${hash ? `#${hash}` : ''}`;
      }
      const attrs = external ? ' rel="noopener"' : target.startsWith('../download/') ? ' download' : '';
      return `<a href="${escapeHtml(target)}"${title ? ` title="${escapeHtml(title)}"` : ''}${attrs}>${text}</a>`;
    };

    // Directives render to HTML. Each is swapped for a token so Markdown never re-reads that
    // HTML, and put back once the page is rendered.
    const blocks = [];
    const expanded = body
      .replace(/^\{\{([a-z-]+)(?::\s*([^}]+))?\}\}$/gm, (all, name, arg) => {
        if (!directives[name]) throw new Error(`wiki: ${page} uses unknown directive {{${name}}}`);
        blocks.push(directives[name]((arg || '').trim(), page, renderer));
        return `\nWIKIBLOCK${blocks.length - 1}END\n`;
      })
      .replace(/\[@([a-z0-9_]+)\]/g, (all, refId) => cite(refId, page));
    const content = marked
      .parse(expanded, { renderer })
      .replace(/<p>WIKIBLOCK(\d+)END<\/p>/g, (all, n) => blocks[+n]);
    if (/WIKIBLOCK\d+END/.test(content))
      throw new Error(`wiki: ${page} has a directive that is not on a line of its own`);

    const navHtml = nav
      .map(
        (group) =>
          `<div class="navgroup"><div class="navtitle">${escapeHtml(group.title)}</div>` +
          group.pages
            .map(
              (p) =>
                `<a data-topics="${escapeHtml([sources[p].meta.title, sources[p].meta.summary, ...(sources[p].body.match(/^##+ .+$/gm) || [])].join(' '))}" href="${p}.html"${p === id ? ' aria-current="page"' : ''}>${escapeHtml(sources[p].meta.nav || sources[p].meta.title)}</a>`,
            )
            .join('') +
          '</div>',
      )
      .join('');
    const toc =
      headings.length > 1
        ? `<nav class="toc" aria-label="On this page"><div class="navtitle">On this page</div>${headings.map((h) => `<a href="#${h.anchor}">${h.html}</a>`).join('')}</nav>`
        : '';
    const order = pageIds.indexOf(id);
    const link = (p, label) =>
      p
        ? `<a href="${p}.html"><span>${label}</span>${escapeHtml(sources[p].meta.title)}</a>`
        : '<span></span>';
    const title = id === 'index' ? `Wiki: ${site.title}` : `${meta.title}: ${site.title} wiki`;

    const values = {
      head: sharedHead('../', {
        title,
        description: meta.summary,
        path: id === 'index' ? 'wiki/' : `wiki/${id}.html`,
        ...(meta.card ? { image: `${meta.card}.jpg`, imageAlt: meta.card_alt || meta.title } : {}),
      }),
      title,
      css: `../${cssHref}`,
      js: `../${jsHref}`,
      root: '../',
      nav: navHtml,
      toc,
      page_id: id,
      page_title: escapeHtml(meta.title),
      summary: marked.parseInline(meta.summary),
      content,
      prev: link(pageIds[order - 1], 'Previous'),
      next: link(pageIds[order + 1], 'Next'),
      status: escapeHtml(meta.status),
      updated: escapeHtml(meta.updated),
      version: site.version,
      revision: site.revision,
    };
    let html = siteHeader(template, '../');
    for (const [key, value] of Object.entries(values)) html = html.split(`{{${key}}}`).join(value);
    const left = html.match(/\{\{[a-z_]+\}\}/);
    if (left) throw new Error(`wiki: template placeholder ${left[0]} was not filled`);
    emit(`wiki/${id}.html`, html);
  }

  for (const id of pageIds) {
    const card = sources[id].meta.card;
    if (card && !fs.existsSync(path.join(root, 'site/static', `${card}.jpg`)))
      throw new Error(
        `wiki: ${id}.md names preview card "${card}", but site/static/${card}.jpg does not exist`,
      );
    render(id);
  }
  return {
    pages: pageIds.length,
    citations,
    sitemap: pageIds.map((id) => ({ path: `wiki/${id}.html`, updated: sources[id].meta.updated })),
  };
}
