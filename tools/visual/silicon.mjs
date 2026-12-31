import { launch, serveSite } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const out = homedir() + '/Build/radiation.space/visual/silicon';
mkdirSync(out, { recursive: true });
const { browser } = await launch(),
  rev = process.argv[2],
  server = rev ? null : await serveSite('dist'),
  base = server?.url ?? 'https://radiation.space/';
const errors = [];
try {
  for (const [width, height, deviceScaleFactor] of [
    [390, 844, 3],
    [1280, 720, 2],
    ...(rev
      ? []
      : [
          [320, 568, 3],
          [844, 390, 3],
          [1180, 820, 2],
          [1512, 982, 2],
          [1920, 1080, 1],
        ]),
  ]) {
    const p = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      hasTouch: deviceScaleFactor === 3,
    });
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 240));
    });
    await p.goto(base + 'particles/');
    // The bare address opens the cover; Start leads to the first lesson and its labs.
    await p.click('#begin');
    // A phone reaches the labs through Chapters.
    if (await p.isVisible('#labs')) await p.click('#labs');
    else {
      await p.click('#topics');
      await p.click('#pages .rs-btn--quiet');
    }
    await p.click('#pages a[href="../silicon/"]');
    await p.waitForSelector('#thicknessUm');
    assert.equal(await p.inputValue('#mode'), 'sweep');
    assert.equal(await p.innerText('#elapsed'), '0.1 eV');
    assert.equal(await p.evaluate(() => location.search), '');
    if (rev)
      assert.ok(
        (await p.evaluate(async () => (await (await fetch('/version.json')).json()).revision)).startsWith(
          rev,
        ),
      );
    await p.evaluate(() => document.fonts.ready);
    async function audit(name, shot = false) {
      const faults = await p.evaluate(() => {
        const root = document.querySelector('dialog[open]') ?? document.querySelector('main'),
          bad = [];
        // The shared header has its own sizes and gaps (site/styles/ui.css): its edges are checked, no more.
        const nodes = [...root.querySelectorAll('button,select,input,a')].filter(
          (el) => el.offsetWidth && !el.closest('.rs-head'),
        );
        for (const n of root.querySelectorAll('.rs-head :is(a, button, h1)'))
          if (
            n.offsetWidth &&
            (n.scrollWidth > n.clientWidth + 1 || n.getBoundingClientRect().right > innerWidth)
          )
            bad.push('header ' + n.textContent);
        // 48 px under a finger, 44 px with a mouse
        const least = matchMedia('(pointer: coarse)').matches ? 47.9 : 43.9;
        for (const [i, n] of nodes.entries()) {
          const a = n.getBoundingClientRect();
          if (a.width < least || a.height < least || a.left < 0 || a.right > innerWidth + 0.5)
            bad.push(n.id + ' bounds');
          for (const m of nodes.slice(i + 1)) {
            const b = m.getBoundingClientRect();
            if (
              a.left < b.right + 7.9 &&
              a.right > b.left - 7.9 &&
              a.top < b.bottom + 7.9 &&
              a.bottom > b.top - 7.9
            )
              bad.push(n.id + ' gap ' + m.id);
          }
        }
        if (root.scrollWidth > root.clientWidth + 1) bad.push('overflow');
        const visible = root.innerText;
        let words =
          root.tagName === 'DIALOG' ? visible : visible.replace(root.querySelector('.rs-head').innerText, '');
        for (const el of root.querySelectorAll('select'))
          if (el.offsetWidth) words = words.replace(el.innerText, el.selectedOptions[0].label);
        const count = words.trim().split(/\s+/).length;
        if (count > (root.tagName === 'DIALOG' ? 60 : 40)) bad.push('words ' + count);
        return bad;
      });
      if (faults.length) errors.push([width, name, ...faults]);
      if (shot)
        await p.screenshot({ path: out + '/' + width + '-' + name + '.png', scale: 'css', fullPage: true });
    }

    for (const mode of ['sweep', 'beam', 'pulse', 'damage', 'power', 'deposits']) {
      await p.selectOption('#mode', mode);
      await audit(mode, true);
      assert.equal(await p.locator('.rs-btn--primary:visible').count(), 1);
      if (mode === 'sweep') {
        assert.match(await p.innerText('#results'), /Absorption length/);
        await p.locator('#time').press('End');
        assert.match(await p.innerText('#results'), /Mean free path/);
        assert.equal(await p.innerText('#elapsed'), '10 MeV');
        const rect = await p.locator('canvas').boundingBox();
        await p.mouse.click(rect.x + rect.width * 0.32, rect.y + rect.height * 0.8);
        assert.ok(Number(await p.inputValue('#time')) > 0 && Number(await p.inputValue('#time')) < 560);
      }
      if (mode === 'deposits') {
        const rect = await p.locator('canvas').boundingBox();
        await p.mouse.click(rect.x + rect.width * 0.52, rect.y + rect.height * 0.7);
        assert.equal(await p.innerText('#elapsed'), '11 / 20');
        await p.locator('#time').press('Home');
      }
      await p.click('#play');
      await p.waitForTimeout(150);
      await p.click('#play');
      await p.locator('#time').press('End');
      await p.click('#learn');
      await audit(mode + ' methods');
      await p.keyboard.press('Escape');
      for (const k of ['Home', 'End']) {
        for (const input of await p.locator('#controls input').all()) await input.press(k);
        await audit(mode + k);
      }
    }
    await p.selectOption('#mode', 'sweep');
    await p.locator('#time').press('End');
    await p.click('#compare-run');
    assert.equal(await p.inputValue('#mode'), 'deposits');
    assert.equal(await p.getAttribute('#energyKeV', 'aria-valuetext'), '1000 keV');
    await p.selectOption('#mode', 'beam');
    await p.locator('#energyKeV').press('Home');
    await p.locator('#energyKeV').press('ArrowRight');
    await p.click('#deposit');
    assert.equal(await p.inputValue('#depositKeV'), '20');
    assert.equal(await p.inputValue('#depthPct'), '46');
    if (width === 1280) {
      for (const mode of ['sweep', 'beam', 'pulse', 'damage', 'power', 'deposits']) {
        await p.goto(base + 'silicon/?film&mode=' + mode);
        await p.evaluate(() => window.replay.ready);
        assert.deepEqual(await p.locator('canvas').boundingBox(), { x: 0, y: 0, width, height });
        const sample = (t) =>
          p.evaluate((u) => {
            window.replay.draw(u);
            return document.querySelector('canvas').toDataURL();
          }, t);
        const a = await sample(0.3);
        assert.notEqual(a, await sample(0.8));
        assert.equal(a, await sample(0.3));
        const meta = await p.evaluate(() => window.replay.snapshot());
        assert.ok(meta.sources.length && meta.limits && meta.result);
      }
      await p.goto(base + 'wiki/silicon.html');
      assert.match(await p.innerText('body'), /silicon/i);
    }
    await p.close();
    console.log(width, errors.length);
  }
  console.log(errors.slice(0, 20));
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
  server?.close();
}
