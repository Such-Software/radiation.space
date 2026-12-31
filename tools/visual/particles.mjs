import { launch, serveSite } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const out = homedir() + '/Build/radiation.space/visual/particles';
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
    await p.goto(base);
    await p.locator('[aria-controls=moremenu]:visible').first().click();
    await p.click('#moremenu a[href="particles/"]');
    // The bare address opens the cover; Start leads to the first lesson and its labs.
    await p.click('#begin');
    // A phone reaches the labs through Chapters.
    if (await p.isVisible('#labs')) await p.click('#labs');
    else {
      await p.click('#topics');
      await p.click('#pages .rs-btn--quiet');
    }
    await p.click('#pages a[href="?id=gamma&mode=compton"]');
    await p.waitForSelector('#readings:not(:empty)');
    if (rev)
      assert.ok(
        (await p.evaluate(async () => (await (await fetch('/version.json')).json()).revision)).startsWith(
          rev,
        ),
      );
    await p.evaluate(() => document.fonts.ready);
    async function audit(name, shot = false) {
      const faults = await p.evaluate(() => {
        const root = document.querySelector('dialog[open]') ?? document.querySelector('#lab'),
          bad = [];
        const nodes = [...root.querySelectorAll('button,select,input,a')].filter(
          // The brand, the site links and the menu are the shared header's, on every page.
          (el) => el.offsetWidth && !el.closest('.rs-site, .rs-mark'),
        );
        for (const [i, n] of nodes.entries()) {
          const a = n.getBoundingClientRect();
          const least = matchMedia('(pointer: coarse)').matches ? 47.9 : 43.9;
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
        let words = root.innerText;
        const head = root.querySelector('.rs-head');
        if (head) words = words.replace(head.innerText, '');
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
    await audit('compton', true);
    assert.match(await p.innerText('#readings'), /401.76/);
    await p.click('#play');
    await p.waitForTimeout(180);
    await p.click('#play');
    await p.locator('#clock').press('End');
    for (const mode of ['pair', 'photo']) {
      await p.selectOption('#experiment', mode);
      await audit(mode, true);
      await p.locator('#energy').press('Home');
      assert.match(await p.innerText('#readings'), /Unavailable/);
    }
    for (const id of await p.locator('#particle option').evaluateAll((nodes) => nodes.map((n) => n.value))) {
      await p.selectOption('#particle', id);
      await audit(id, ['alpha', 'proton'].includes(id));
      if (id === 'alpha') {
        await p.locator('#count').press('End');
        await p.locator('#clock').press('Home');
        await p.locator('#clock').press('End');
        await p.click('#reset');
      }
      await p.click('#info');
      await audit(id + '-about');
      await p.getByText('Model limits', { exact: true }).click();
      await audit(id + '-methods');
      await p.getByText('References', { exact: true }).click();
      await audit(id + '-sources');
      await p.keyboard.press('Escape');
    }
    await p.selectOption('#experiment', 'lattice');
    assert.equal(await p.inputValue('#particle'), 'alpha');
    if (width === 1280) {
      await p.goto(base + 'particles/?id=alpha&count=512&film=1');
      await p.evaluate(() => window.replay.ready);
      const sample = async (t) =>
        p.evaluate((u) => {
          window.replay.draw(u);
          return document.querySelector('#crystal').toDataURL();
        }, t);
      const hit = await sample(0.43);
      assert.notEqual(hit, await sample(0.84));
      assert.equal(hit, await sample(0.43));
      const record = await p.evaluate(() => window.replay.snapshot());
      assert.equal(record.inputs.count, 512);
      assert.equal(record.result, null);
      await p.goto(base + 'particles/?id=gamma&mode=compton&film=1');
      await p.evaluate(() => window.replay.ready);
      const photon = await p.evaluate(() => window.replay.snapshot());
      assert.equal(photon.result.photonKeV.toFixed(2), '401.76');
      await p.goto(base + 'wiki/particles.html');
      assert.match(await p.innerText('body'), /Frenkel pair/);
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
