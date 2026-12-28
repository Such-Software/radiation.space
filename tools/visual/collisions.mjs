// Run against a built site with the same Playwright + Chromium as the visual harness.
import assert from 'node:assert/strict';
import { launch, serveSite } from './browser.mjs';
import path from 'node:path';
import os from 'node:os';
import { mkdirSync } from 'node:fs';

const out = path.join(os.homedir(), 'Build/radiation.space/visual/collisions');
mkdirSync(out, { recursive: true });
const matrix = [
  [1280, 720, 2],
  [1512, 982, 2],
  [1920, 1080, 1],
  [844, 390, 3],
  [390, 844, 3],
  [1180, 820, 2],
];
const { browser } = await launch();
// A revision argument checks the live site instead of dist/.
const server = process.argv[2] ? { url: 'https://radiation.space/', close() {} } : await serveSite('dist');
const errors = [];
function layout() {
  const problems = [];
  const box = (n) => n.getBoundingClientRect();
  const visible = (n) => box(n).width > 0;
  const dialog = document.querySelector('dialog[open]');
  const modal = !!dialog;
  const root = modal ? dialog : document.querySelector('main');
  const actions = [...root.querySelectorAll('button,a,label,select,input[type=range]')].filter(visible);
  const touches = (a, b, gap = 0) =>
    a.right + gap > b.left && b.right + gap > a.left && a.bottom + gap > b.top && b.bottom + gap > a.top;
  for (const [i, n] of actions.entries()) {
    const r = box(n);
    if (r.width < 48 || r.height < 48) problems.push('small ' + n.outerHTML.slice(0, 45));
    for (const m of actions.slice(i + 1))
      if (touches(r, box(m), 7.9)) problems.push('gap ' + [n.id || n.textContent, m.id || m.textContent]);
    if (!modal && !n.closest('#cue') && touches(r, box(document.querySelector('#cue')), 7.9))
      problems.push('covers action ' + n.id);
    if (!modal && !n.closest('#intro') && touches(r, box(document.querySelector('#intro'))))
      problems.push('covers intro ' + n.id);
  }
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const sizes = new Set();
  let words = 0,
    runs = 0;
  if (!modal && visible(document.querySelector('#beam'))) {
    const beam = document.querySelector('#beam');
    words += beam.selectedOptions[0].textContent.split(/\s+/).length;
    runs++;
    sizes.add(parseFloat(getComputedStyle(beam).fontSize));
  }
  while (walker.nextNode()) {
    const node = walker.currentNode;
    const n = node.parentElement;
    if (n.tagName === 'OPTION' || !node.textContent.trim() || !visible(n)) continue;
    const r = box(n);
    const size = parseFloat(getComputedStyle(n).fontSize);
    sizes.add(size);
    words += node.textContent.trim().split(/\s+/).length;
    runs++;
    if (
      size < 12 ||
      n.scrollWidth > n.clientWidth + 1 ||
      r.left < 0 ||
      r.right > innerWidth + 0.1 ||
      (!modal && (r.top < 0 || r.bottom > innerHeight + 0.1))
    )
      problems.push('overflow ' + node.textContent.trim());
  }
  if (words > (modal ? 60 : 40) || sizes.size > 3 || (!modal && runs > 12))
    problems.push('text budget ' + [words, runs, ...sizes]);
  if (getComputedStyle(document.querySelector('canvas')).cursor === 'none') problems.push('hidden cursor');
  return problems;
}
try {
  const fallback = await browser.newPage({ viewport: { width: 390, height: 844 } });
  await fallback.addInitScript(() => {
    HTMLCanvasElement.prototype.getContext = () => null;
  });
  await fallback.goto(server.url + 'collisions/');
  assert.match(await fallback.textContent('#startup p'), /WebGL 2/);
  assert.equal(await fallback.isVisible('#play'), false);
  await fallback.click('#startup a');
  await fallback.waitForSelector('h1');
  await fallback.close();
  for (const [width, height, deviceScaleFactor] of matrix) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      hasTouch: deviceScaleFactor === 3,
    });
    page.setDefaultTimeout(15000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text());
    });
    const test = async (state) => {
      for (const problem of await page.evaluate(layout))
        errors.push([width, height, state, problem].join(' '));
    };
    await page.goto(server.url + 'collisions/');
    await page.evaluate(() => document.fonts.ready);
    const cue = () => page.locator('#play').evaluate((el) => getComputedStyle(el).animationName);
    assert.equal(await cue(), 'invite-play');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    assert.equal(await cue(), 'none');
    await page.emulateMedia({ reducedMotion: 'no-preference' });
    for (const id of ['wall', 'atmosphere']) {
      await page.click('#' + id);
      await test(id);
      await page.screenshot({ path: path.join(out, width + '-' + id + '.png'), scale: 'css' });
      if (width === 1280 && id === 'wall') {
        await page.mouse.move(width * 0.547, height * 0.27);
        assert.match(await page.textContent('#story'), /Iron-56/);
        await page.mouse.down();
        await page.mouse.up();
        await page.mouse.move(300, 350);
        assert.match(await page.textContent('#story'), /Iron-56/);
        await page.mouse.click(300, 350);
        assert.doesNotMatch(await page.textContent('#story'), /Iron-56/);
        await page.click('#wall');
      }
      await page.click('#play');
      assert.equal(await page.textContent('#clock'), 'Approach');
      assert.equal(await cue(), 'none');
      await page.waitForFunction(() => +document.querySelector('input[type=range]').value > 25);
      await page.click('#play');
      await test('paused');
      await page.click('#near');
      await page.click('#far');
      await page.click('#reset');
      await page.click('#info');
      await test('about ' + id);
      await page.click('#colors button:nth-child(2)');
      await page.focus('canvas');
      await page.mouse.move(width / 2, height / 2);
      const before = await page.inputValue('input[type=range]');
      const image = await page.screenshot({ scale: 'css' });
      await page.mouse.wheel(0, 240);
      await page.waitForTimeout(150);
      assert.equal(await page.inputValue('input[type=range]'), before);
      assert.ok(!image.equals(await page.screenshot({ scale: 'css' })));
      const rewind = await page.locator('#clock').textContent();
      await page.keyboard.press('ArrowLeft');
      assert.notEqual(await page.locator('#clock').textContent(), rewind);
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.locator('#clock').textContent(), rewind);
      await page.locator('input[type=range]').press('End');
      assert.equal(
        await page.locator('#count').textContent(),
        id === 'wall' ? '2,447 created · 332 tracks' : '48,678 created · 1,641 tracks',
      );
      await test('end');
      await page.click('#explore');
      await test('history');
      const selected = page.locator('#tree [aria-pressed=true]');
      assert.equal(await selected.getAttribute('data-track'), id === 'wall' ? '340' : '5901');
      await page.screenshot({ path: path.join(out, width + '-' + id + '-history.png'), scale: 'css' });
      await page.click('#replayChain');
      await page.waitForFunction(
        () =>
          document.querySelector('#tree [data-current]') ||
          +document.querySelector('input[type=range]').value > 5,
      );
      await page.click('#play');
      await page.click('#tree button[data-track]');
      await test('jump');
      await page.click('#dismiss');
      await page.click('#reset');
      await page.click('#near');
      await page.locator('input[type=range]').press('End');
      const pose = async () => page.locator('#reset').getAttribute('data-manual');
      assert.equal(await pose(), 'true');
      await page.click('#play');
      await page.waitForTimeout(150);
      assert.equal(await pose(), 'true');
      await page.click('#play');
      await page.click('#reset');
      assert.equal(await pose(), null);
      await page.click('#info');
      await page.click('#colors button');
      await page.locator('input[type=range]').press('End');
      await test('guided');
      assert.match(await page.locator('#story').textContent(), id === 'wall' ? /magnesium/ : /annihilates/);
      await page.screenshot({ path: path.join(out, width + '-' + id + '-guided.png'), scale: 'css' });
      for (const species of ['gamma', 'alpha', id === 'wall' ? 'proton' : 'Fe56']) {
        await page.selectOption('#beam', species);
        if (species === 'gamma') {
          await page.evaluate(() => {
            const slider = document.querySelector('input[type=range]');
            slider.value = 4000;
            slider.dispatchEvent(new Event('input'));
          });
          await page.waitForTimeout(300);
          await test('pair ' + id);
          assert.equal(await page.textContent('#process'), 'Pair production');
          await page.click('#explain');
          await test('explain pair');
          assert.ok(await page.isVisible('#pairSketch'));
          assert.match(await page.innerText('#lessonDetail'), /1\.022 MeV/);
          assert.equal(
            await page.locator('.pair-energy b').first().textContent(),
            id === 'wall' ? '56,000 MeV' : '80,000 MeV',
          );
          assert.ok(
            await page.evaluate(() => {
              const labels = [...document.querySelectorAll('.pair-path span')].map((el) =>
                el.getBoundingClientRect(),
              );
              const path = document.querySelector('.pair-path').getBoundingClientRect();
              return (
                labels.every((r) => r.right <= path.right && r.bottom <= path.bottom) &&
                labels[0].bottom < path.top + path.height / 2 &&
                labels[1].bottom < labels[2].top
              );
            }),
          );
          await page.click('#follow button');
          assert.equal(await page.textContent('#tree [aria-pressed=true]'), 'Positron');
          await page.click('#dismiss');
        }
        await page.locator('input[type=range]').press('End');
        assert.equal(new URL(page.url()).searchParams.get('particle'), species);
        assert.equal(await page.locator('.trace').count(), 0);
        await test(id + ' ' + species);
        if (species === 'gamma') assert.doesNotMatch(await page.textContent('#story'), /muons/);
      }
    }
    await page.click('#info');
    await page.click('#guide');
    await page.waitForSelector('h1');
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth), true);
    await page.click('a[href="../collisions/"]');
    await page.waitForSelector('#play');
    await page.close();
    console.log(width, height, deviceScaleFactor, 'cumulative issues', errors.length);
  }
} finally {
  await browser.close();
  server.close();
}
if (errors.length) {
  console.error([...new Set(errors)]);
  process.exitCode = 1;
}
