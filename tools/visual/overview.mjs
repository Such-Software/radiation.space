import { launch, serveSite } from './browser.mjs';
import { FIXTURE_NOW } from './views.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const out = homedir() + '/Build/radiation.space/visual/overview';
mkdirSync(out, { recursive: true });
const { browser } = await launch(),
  rev = process.argv[2],
  site = rev ? null : await serveSite('dist'),
  base = site?.url ?? 'https://radiation.space/';
const errors = [];
try {
  for (const [width, height] of [
    [1300, 1300],
    [390, 844],
    ...(rev
      ? []
      : [
          [320, 568],
          [844, 390],
          [1180, 820],
          [1280, 720],
          [1512, 982],
          [1920, 1080],
        ]),
  ]) {
    const phone = width <= 760 || height <= 500;
    const p = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor: phone ? 3 : 2,
      hasTouch: phone,
      reducedMotion: 'reduce',
    });
    p.on('pageerror', (e) => errors.push([width, e.message]));
    p.setDefaultTimeout(20000);
    const shot = (name) => p.screenshot({ path: out + '/' + width + '-' + name + '.png', scale: 'css' });
    try {
      if (!rev) await p.clock.setFixedTime(new Date(FIXTURE_NOW));
      await p.goto(base + '?v=2&shot=1', { timeout: 25000 });
      if (rev)
        assert.ok(
          await p.evaluate(
            async (r) => (await (await fetch('/version.json')).json()).revision.startsWith(r),
            rev,
          ),
        );
      await p.waitForSelector('#legend .ln', { state: 'attached' });
      if (!phone) {
        await p.hover('#legend [data-row=sw]');
        await p.waitForSelector('#leg-preview');
        await shot('hover');
        await p.focus('#legend [data-row=tp]');
        assert.match(await p.innerText('#leg-preview'), /radiation belt/);
        await p.locator('#legend [data-row=tp]').blur();
        await p.mouse.move(width / 2, height / 2);
        await p.waitForSelector('#leg-preview', { state: 'hidden' });
        await p.click('#legend [data-row=sw]');
        await p.mouse.move(width / 2, height / 2);
        await p.waitForFunction(() => parseFloat(document.getElementById('scale').textContent) > 35);
        await p.click('#c-ok');
        await p.waitForFunction(() => parseFloat(document.getElementById('scale').textContent) === 30);
        await p.click('#legend [data-row=gcr_p]');
        await p.click('#c-ok');
      }
      if (await p.isVisible('#now-bar')) await p.click('#now-bar');
      if (!phone) {
        await p.hover('.nc-row[data-id=speed] button');
        await p.waitForSelector('#leg-preview');
        assert.match(await p.innerText('#leg-preview'), /Sun/);
      }
      await p.click('.nc-row[data-id=protons] button');
      await p.waitForSelector('#nd-c-protons canvas');
      assert.equal(await p.locator('.nd-chart').count(), 1);
      for (const feed of ['mag', 'kp', 'xrays', 'wind']) {
        await p.selectOption('#nd-choice', feed);
        await p.waitForSelector('#nd-c-' + feed + ' canvas');
        await p.mouse.move(width / 2, height / 2);
        const key = p.locator('#field-key');
        assert.equal(await key.isVisible(), ['wind', 'mag'].includes(feed));
        if (feed === 'wind') assert.equal(await key.getAttribute('data-direction'), 'wind');
        if (feed === 'mag') {
          const direction = await key.getAttribute('data-direction');
          if (!rev) assert.equal(direction, 'south');
          else assert.match(direction, /^(north|south|zero|missing)$/);
          await shot('magnetic');
        }
        assert.equal(await p.locator('.nd-chart').count(), 1);
      }
      await p.waitForSelector('#nd-c-wind canvas');
      if (!phone)
        await p.waitForFunction(() => parseFloat(document.getElementById('scale').textContent) > 35);
      await shot('weather');
      await p.click('#now-close');
      assert.equal(await p.isVisible('#field-key'), false);
      await p.goto(base + '?v=2&f=iss&u=dose&shot=1', { timeout: 25000 });
      await p.waitForSelector('.dose-reading');
      await p.waitForTimeout(350);
      await shot('dose');
      assert.equal(await p.locator('.dose-reading').count(), 4);
      assert.equal(await p.locator('.d-extra[open]').count(), 0);
      assert.equal(await p.locator('#drawer').evaluate((el) => el.scrollWidth <= el.clientWidth + 1), true);
      await p.click('#choose-orbit');
      await p.waitForSelector('#p-orbs .oc');
      await p.click('#choose-orbit');
      await p.selectOption('#d-wall', '1');
      await p.waitForSelector('#dose:not(.pending) .dose-reading');
      assert.equal(await p.locator('.dose-reading').count(), 4);
      await p.click('#d-refs summary');
      await p.waitForSelector('#d-hum text');
      await p.click('#d-refs summary');
      await p.click('.d-extra:first-of-type summary');
      await p.waitForSelector('.drow');
      assert.deepEqual(
        await p.locator('.dose-reading b').allTextContents(),
        await p.locator('.drow .dv b').allTextContents(),
      );
    } catch (e) {
      errors.push([width, e.message.slice(0, 230)]);
      console.log(e.message.slice(0, 360));
    }
    await p.close();
    console.log(width, errors.at(-1) || 'ok');
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  site?.close();
}
