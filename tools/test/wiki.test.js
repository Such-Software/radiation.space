/** The wiki renderer, run on the real pages: every page renders, cites and links soundly. */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildWiki } from '../lib/wiki.mjs';
import { repoRoot } from '../lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const site = { title: 'radiation.space', version: '0.0.0', revision: 'test' };
const pages = {}; // rendered pages, by output path
const figures = {}; // images the pages show, by output path
const result = buildWiki({
  root: ROOT,
  site,
  cssHref: 'assets/wiki.css',
  sharedHead: () => '',
  emit: (rel, content) => ((rel.endsWith('.html') ? pages : figures)[rel] = content),
});
const nav = JSON.parse(fs.readFileSync(path.join(ROOT, 'site/wiki/nav.json'), 'utf8')).flatMap(
  (g) => g.pages,
);

test('every page in the navigation is rendered, once', () => {
  assert.equal(result.pages, nav.length);
  for (const id of nav) assert.ok(pages[`wiki/${id}.html`], `wiki/${id}.html was not written`);
  assert.equal(new Set(nav).size, nav.length, 'a page is listed twice in nav.json');
});

test('every page has one title, marks itself in the navigation and fills its template', () => {
  for (const [rel, html] of Object.entries(pages)) {
    assert.equal(html.match(/<h1[ >]/g)?.length, 1, `${rel}: expected exactly one h1`);
    assert.ok(
      /class="navgroup"[\s\S]*aria-current="page"/.test(html),
      `${rel}: not marked in the navigation`,
    );
    assert.ok(!/\{\{[a-z_-]+/.test(html), `${rel}: an unfilled placeholder or directive remains`);
    assert.ok(!html.includes('[@'), `${rel}: an unrendered citation remains`);
  }
});

test('citations render as links into the bibliography, and each target exists', () => {
  assert.ok(result.citations > 100, `only ${result.citations} citations were rendered`);
  const bibliography = pages['wiki/references.html'];
  for (const [rel, html] of Object.entries(pages))
    for (const m of html.matchAll(/class="cite" href="references\.html#([a-z0-9_]+)"/g))
      assert.ok(
        bibliography.includes(`<li id="${m[1]}">`),
        `${rel}: cites ${m[1]}, which the bibliography does not list`,
      );
});

test('every component in the summary table links to a page that explains it', () => {
  const models = JSON.parse(fs.readFileSync(path.join(ROOT, 'data/models.json'), 'utf8')).models;
  for (const m of models) {
    assert.ok(nav.includes(m.page), `model ${m.id} points at missing page ${m.page}`);
    const source = fs.readFileSync(path.join(ROOT, `site/wiki/${m.page}.md`), 'utf8');
    assert.ok(source.includes(`{{model: ${m.id}}}`), `page ${m.page} does not show model ${m.id}`);
  }
});

test('every figure a page shows is written next to the pages', () => {
  for (const [rel, html] of Object.entries(pages))
    for (const m of html.matchAll(/<img src="(figures\/[^"]+)"/g)) {
      const file = figures[`wiki/${m[1]}`];
      assert.ok(file && file.length > 0, `${rel}: shows ${m[1]}, which was not written`);
    }
});
