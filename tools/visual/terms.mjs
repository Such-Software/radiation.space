#!/usr/bin/env node
/**
 * Find units and abbreviations on screen that do not explain themselves. Opens each page state,
 * walks its visible text and reports every glossary label or `also` form that is not inside a term.
 *
 *   node tools/visual/terms.mjs [home explorer ...] [--size 390x844]
 *
 * Text drawn on a canvas is not seen. terms-allow.json lists, per page, what may stay unmarked.
 */
import fs from 'node:fs';
import path from 'node:path';
import { repoRoot } from '../lib/files.mjs';
import { launch, serveSite } from './browser.mjs';
import { STATES } from './terms-states.mjs';

const ROOT = repoRoot(import.meta.url);
const glossary = JSON.parse(fs.readFileSync(path.join(ROOT, 'apps/shared/terms/glossary.json'), 'utf8'));
const allow = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/visual/terms-allow.json'), 'utf8'));
const args = process.argv.slice(2);
const sizeAt = args.indexOf('--size');
const sizes = (sizeAt >= 0 ? args.splice(sizeAt, 2)[1].split(',') : ['1440x810', '390x844']).map((s) =>
  s.split('x').map(Number),
);
const pages = args.length ? args : Object.keys(STATES);
// Single letters and everyday words would match everywhere; the pages mark those by hand.
const words = Object.values(glossary)
  .flatMap((g) => [g.label, ...(g.also || [])])
  .filter((w) => w.length > 1 && !/^(ns|heavy ions|cutoff|inelastic|X-ray class)$/.test(w));

const { browser } = await launch({ tool: 'terms' });
const server = await serveSite(process.env.SITE || path.join(ROOT, 'dist'));
let misses = 0;
await Promise.all(
  pages.flatMap((name) =>
    sizes.map(async ([width, height]) => {
      const phone = width < 700;
      const page = await browser.newPage({ viewport: { width, height }, hasTouch: phone, isMobile: phone });
      const seen = new Set();
      for (const [state, href, act] of STATES[name]) {
        await page.goto(server.url + href, { waitUntil: 'load' });
        await page.waitForTimeout(1200);
        try {
          if (act) await act(page, { phone });
        } catch (e) {
          console.log(`${name} ${width} ${state}: could not open (${e.message.split('\n')[0]})`);
          misses++;
          continue;
        }
        await page.waitForTimeout(400);
        const found = await page.evaluate((list) => {
          const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
          const re = new RegExp(`(?<![\\p{L}\\p{N}/])(${list.map(esc).join('|')})(?![\\p{L}\\p{N}])`, 'gu');
          const out = [];
          const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
          while (walker.nextNode()) {
            const el = walker.currentNode.parentElement;
            if (el.closest('.rs-term, script, style, template, #rs-tip, #rs-directory, option, svg'))
              continue;
            if (!el.checkVisibility({ opacityProperty: true, visibilityProperty: true })) continue;
            const r = el.getBoundingClientRect();
            if (r.width < 2 || r.height < 2) continue;
            const text = walker.currentNode.data.trim();
            for (const m of text.matchAll(re))
              out.push([m[1], text.slice(0, 80), el.id ? `#${el.id}` : `${el.tagName}.${el.className}`]);
          }
          return out;
        }, words);
        for (const [word, text, at] of found) {
          if ((allow[name] || []).some((a) => text.includes(a) || at === a)) continue;
          const line = `${word}  "${text}"  ${at}`;
          if (seen.has(line)) continue;
          seen.add(line);
          misses++;
          console.log(`${name} ${width} ${state}: ${line}`);
        }
      }
      await page.close();
    }),
  ),
);
await browser.close();
server.close();
console.log(`terms: ${misses ? `${misses} unexplained` : 'every unit and abbreviation explains itself'}`);
process.exitCode = misses ? 1 : 0;
