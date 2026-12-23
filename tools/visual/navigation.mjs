import { launch, serveSite } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const out = homedir() + '/Build/radiation.space/visual/navigation';
mkdirSync(out, { recursive: true });
const { browser } = await launch(),
  rev = process.argv[2],
  site = rev ? null : await serveSite('dist'),
  base = site?.url ?? 'https://radiation.space/';
const errors = [];
try {
  for (const [width, height, dpr] of [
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
      deviceScaleFactor: dpr,
      hasTouch: dpr === 3,
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(4000);
    p.on('pageerror', (e) => errors.push([width, p.url(), e.message]));
    for (const path of [
      '?v=2&f=iss&shot=1',
      'particles/',
      'particles/?id=alpha',
      'silicon/',
      'collisions/',
      'lab/?mode=geometry',
      'lab/?mode=events',
      'lab/?mode=impact',
      'mission/',
      'explorer/',
      'wiki/particles.html',
    ]) {
      try {
        await p.goto(base + path, { timeout: 25000 });
        if (path.startsWith('?')) {
          if (rev)
            assert.ok(
              await p.evaluate(
                async (r) => (await (await fetch('/version.json')).json()).revision.startsWith(r),
                rev,
              ),
            );
          await p.click('[aria-controls=moremenu]:visible');
        }
        const button = p.locator('.rs-menu-trigger:visible').first();
        if (path.startsWith('lab/') && !(await button.count())) await p.click('.lab-menu:visible');
        await button.waitFor();
        const b = await button.boundingBox();
        assert.ok(
          b.width >= 47 && b.height >= 47 && b.x >= -1 && b.x + b.width <= width + 1,
          JSON.stringify(b),
        );
        await button.click();
        const sheet = p.locator('#rs-directory[open]');
        await sheet.waitFor();
        const issues = await sheet.evaluate((root) => {
          const bad = [];
          if (
            root.scrollWidth > root.clientWidth + 1 ||
            document.documentElement.scrollWidth > innerWidth + 1
          )
            bad.push('overflow');
          for (const el of root.querySelectorAll('button,a')) {
            if (el.offsetWidth < 47 || el.offsetHeight < 47 || el.scrollWidth > el.clientWidth + 2)
              bad.push(el.textContent);
          }
          return bad;
        });
        assert.deepEqual(issues, []);
        assert.equal(await sheet.locator('.rs-place').count(), 8);
        assert.equal(await sheet.locator('[aria-current]').count(), 1);
        if (!rev && path === 'particles/')
          await p.screenshot({ path: out + '/' + width + '.png', scale: 'css' });
        await p.keyboard.press('Escape');
        await sheet.waitFor({ state: 'hidden' });
      } catch (e) {
        errors.push([width, path, e.message.slice(0, 180)]);
        console.log(errors.at(-1));
      }
    }
    if (width === 390 || width === 1280) {
      await p.goto(base + 'particles/?lesson=atom&isotope=O-16', { timeout: 25000 });
      const compass = p.locator('.rs-menu-trigger:visible').first();
      const onward = p.locator('#rs-directory .rs-onward');
      async function checkIsotope(id) {
        const picker = p.locator('#mass');
        await picker.waitFor();
        assert.equal(new URL(p.url()).searchParams.get('isotope'), id);
        assert.equal(await picker.innerText(), id);
        assert.equal(await picker.getAttribute('aria-haspopup'), 'dialog');
      }
      await compass.click();
      await onward.click();
      await p.waitForSelector('#setup');
      assert.equal(await p.evaluate(() => new URLSearchParams(location.search).get('p')), 'O16');
      await compass.click();
      await onward.click();
      await checkIsotope('O-16');
      await compass.click();
      await p.click('#rs-directory .rs-find');
      await p.waitForSelector('#finder[open]');
      await p.fill('#query', 'Cf-252');
      await p.click('#matches a[href*="isotope=Cf-252"]');
      await checkIsotope('Cf-252');
      await compass.click();
      assert.match(await onward.innerText(), /Fe-56/);
    }
    await p.close();
    console.log(width, errors.length);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  site?.close();
}
