/**
 * The spectrum explorer in a browser: a scenario survives a reload, old and damaged links open the
 * opening view, the help line stands where a reader needs it, every control is large enough and
 * nothing is cut off, at the sizes of a phone, a tablet and a desktop.
 *
 *   node tools/visual/explorer.mjs [revision]   dist/, or radiation.space when a revision is given
 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { launch, serveSite } from './browser.mjs';

const out = homedir() + '/Build/radiation.space/visual/explorer';
mkdirSync(out, { recursive: true });
const rev = process.argv[2];
const { browser } = await launch({ tool: 'explorer' });
const server = rev ? null : await serveSite('dist');
const base = (server?.url ?? 'https://radiation.space/') + 'explorer/';
const errors = [];

/** Controls under 44 px (48 px on touch screens), clipped text, a page wider than its window. */
const audit = (page, least) =>
  page.evaluate((min) => {
    const bad = [];
    const seen = (el) => el.checkVisibility({ visibilityProperty: true }) && !el.closest('#rs-directory');
    for (const el of document.querySelectorAll(
      '.rs-btn, .rs-select, summary, input:not([type="checkbox"]), .rsc-menu-btn',
    )) {
      if (!seen(el)) continue;
      const r = el.getBoundingClientRect();
      if (r.height < min - 0.5) bad.push(`${el.id || el.textContent.trim()} is ${r.height} px tall`);
      if (r.left < 0 || r.right > innerWidth + 0.5)
        bad.push(`${el.id || el.textContent.trim()} leaves the page`);
    }
    for (const el of document.querySelectorAll(
      '.rs-btn, .rs-seg button, .rs-page, p, dt, dd, summary, #particle',
    ))
      if (seen(el) && el.scrollWidth > el.clientWidth + 1 && !el.matches('.rsc-vh'))
        bad.push(`cut off: ${el.id || el.textContent.trim().slice(0, 40)}`);
    if (document.documentElement.scrollWidth > innerWidth) bad.push('the page scrolls sideways');
    return bad;
  }, least);

try {
  for (const [width, height, touch] of [
    [390, 844, true],
    [360, 640, true],
    [820, 1180, true],
    [1440, 810, false],
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      hasTouch: touch,
      isMobile: touch,
      serviceWorkers: 'block',
    });
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(`${width}: ${e.message}`));
    p.on('console', (m) => m.type() === 'error' && errors.push(`${width}: ${m.text().slice(0, 200)}`));
    const query = () => p.evaluate(() => location.search);
    const open = async (q = '') => {
      await p.goto(base + q);
      await p.waitForFunction(() => /\d/.test(document.querySelector('#probe-value').textContent));
      await p.evaluate(() => document.fonts.ready);
    };
    const shot = (name) => p.screenshot({ path: `${out}/${width}-${name}.png`, fullPage: true });

    await open();
    assert.equal(await query(), '');
    // the help line: on the first screen of a desktop, right under the chart on a phone
    const box = (sel) => p.locator(sel).boundingBox();
    const [help, chart] = [await box('#chart-help'), await box('#chart')];
    if (!touch) assert.ok(help.y + help.height <= height, 'the help line is above the fold');
    assert.ok(help.y - (chart.y + chart.height) < 16, 'the help line is right under the chart');
    await shot('open');

    // the acceptance scenario, set by hand and read back
    await p.selectOption('#particle', 'Fe');
    await p.click('#reg-ip');
    await p.click('[data-r="1.52"]');
    await p.selectOption('#shield', '10');
    await p.click('#advanced > summary');
    await p.click('[data-phi="480"]');
    const link = '?sp=iron&at=ip1.52&sh=10&phi=480';
    assert.equal(await query(), link);
    const state = () =>
      p.evaluate(() => [
        document.querySelector('#particle').value,
        document.querySelector('#reg-ip').getAttribute('aria-pressed'),
        document.querySelector('#rau-v').textContent,
        document.querySelector('#shield').value,
        document.querySelector('#phi').value,
        document.querySelector('#place').textContent,
      ]);
    const before = await state();
    await p.reload();
    await p.waitForFunction(() => /\d/.test(document.querySelector('#probe-value').textContent));
    assert.deepEqual(await state(), before);
    assert.deepEqual(before.slice(0, 5), ['Fe', 'true', '1.52', '10', '480']);
    assert.equal(await query(), link);
    // a slider goes to the address once it rests
    await p.click('#advanced > summary');
    await p.locator('#phi').press('ArrowRight');
    await p.waitForFunction(() => location.search.endsWith('phi=490'));

    await open('?sp=iron&hide=acr.total');
    assert.equal(await query(), '?sp=iron&hide=acr.total');
    assert.equal(await p.innerText('#place'), 'Space Station orbit · 400 km above Earth');
    await open('?sp=oxygen&hide=acr.total');
    assert.deepEqual(await p.locator('.rsc-off .rsc-ll').allInnerTexts(), ['Anomalous cosmic rays', 'Total']);
    await open('?at=zzz&sh=7');
    assert.equal(await query(), '');
    assert.match(await p.innerText('#place'), /^Space Station/);

    for (const [name, q] of [
      ['panels', ''],
      ['storm', '?at=ip1&sh=10&ev=sep2003_oct28&evm=flu&fl=X5&sn=2003oct28'],
    ]) {
      await open(q);
      await p.evaluate(() => document.querySelectorAll('details').forEach((d) => (d.open = true)));
      await p.waitForTimeout(400);
      for (const b of await audit(p, touch ? 48 : 44)) errors.push(`${width} ${name}: ${b}`);
      await shot(name);
    }
    // a term says what it means, and its keyboard stop reaches a label's unit
    await open();
    await p.locator('#controls .rs-term[data-term="gcm2"]').click();
    assert.match(await p.innerText('#rs-tip'), /^Grams per square centimeter/);
    await p.keyboard.press('Escape');
    assert.equal(await p.locator('#rs-tip').isVisible(), false);
    await p.close();
    console.log(width, errors.length);
  }
  if (!rev) {
    // the one-file copy, opened from disk
    const p = await browser.newPage();
    p.on('pageerror', (e) => errors.push(`one file: ${e.message}`));
    await p.goto(new URL('../../dist/download/radiation-space-explorer.html', import.meta.url).href);
    await p.waitForFunction(() => /\d/.test(document.querySelector('#probe-value').textContent));
    assert.equal(await p.locator('.rs-mark, .rs-site').count(), 0);
    await p.close();
  }
  console.log(errors.length ? errors.join('\n') : 'explorer: 0 problems');
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
  server?.close();
}
