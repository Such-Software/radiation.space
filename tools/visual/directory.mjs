import { launch, serveSite } from './browser.mjs';
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
const out = homedir() + '/Build/radiation.space/visual/directory';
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
    p.setDefaultTimeout(15000);
    p.on('pageerror', (e) => errors.push(e.message));
    async function audit(name, sel) {
      const issue = await p.locator(sel).evaluate((root) => {
        const r = root.getBoundingClientRect();
        const faults = [];
        if (r.left < -0.5 || r.right > innerWidth + 0.5 || root.scrollWidth > root.clientWidth + 1)
          faults.push('overflow');
        for (const n of root.querySelectorAll('a,button,input')) {
          if (!n.offsetWidth || n.closest('.mm-foot')) continue;
          if (n.offsetHeight < 47 || n.offsetWidth < 47 || n.scrollWidth > n.clientWidth + 2)
            faults.push(n.id || n.innerText);
        }
        return faults;
      });
      if (issue.length) errors.push([width, name, issue]);
      if (!rev) await p.screenshot({ path: out + '/' + width + '-' + name + '.png', scale: 'css' });
    }
    await p.goto(base + '?v=2&f=iss&shot=1');
    if (rev)
      assert.ok(
        await p.evaluate(
          async (r) => (await (await fetch('/version.json')).json()).revision.startsWith(r),
          rev,
        ),
      );
    const mobile = width <= 760 || height <= 500;
    await p.click(mobile ? '#tab-more' : '#tb-more');
    await p.waitForSelector('#moremenu:not([hidden])');
    await p.waitForTimeout(300);
    await audit('home', '#moremenu');
    await p.click('#moremenu a[href$="wiki/#find"]');
    await p.waitForSelector('#finder[open]');
    await p.fill('#query', 'silicon');
    await audit('search', '#finder');
    assert.ok(await p.locator('#matches a[href*="silicon"]').count());
    await p.fill('#query', '56-Cu');
    assert.match(await p.locator('#matches a').first().getAttribute('href'), /isotope=Cu-56$/);
    await audit('isotope', '#finder');
    await p.fill('#query', 'periodic table');
    assert.ok(await p.locator('#matches a[href*="lesson=atom"]').count());
    await p.fill('#query', 'noitemsfound');
    assert.match(await p.innerText('#found'), /No matches/);
    await p.keyboard.press('Escape');
    await p.waitForSelector('#activity canvas');
    await p.click('#activity button');
    await p.waitForTimeout(160);
    await p.click('#activity button');
    await audit('guide', '#activity');
    await p.goto(base + 'wiki/silicon.html');
    await p.locator('#activity input').press('End');
    assert.match(await p.getAttribute('#activity input', 'aria-valuetext'), /10 MeV/);
    await audit('wafer', '#activity');
    await p.click('#activity a[href*="mode=sweep"]');
    await p.waitForSelector('#thicknessUm');
    assert.equal(await p.innerText('#elapsed'), '10 MeV');
    await p.goto(base + '?v=2&f=iss&shot=1');
    await p.click(mobile ? '#tab-probe' : '#tb-probe');
    await p.waitForSelector('#sample-flux');
    await p.click('#sample-open');
    await p.click('#sample-pin');
    await p.waitForSelector('#sample-base strong');
    assert.match(await p.innerText('#sample-base'), /ISS/);
    await audit('compare', '#probe-mode');
    await p.click('#sample-pin');
    assert.equal(await p.innerText('#sample-base'), '');
    if (width === 390) {
      await p.goto(base + 'explorer/');
      await p.waitForSelector('#probe');
      await p.locator('.rsc-box').first().tap();
      await p.waitForSelector('.rsc-lhead:not([hidden])');
      await p.locator('#probe').press('End');
      await p.waitForSelector('.rsc-lhead', { state: 'hidden' });
      assert.equal(await p.inputValue('#probe'), await p.getAttribute('#probe', 'max'));
    }
    await p.close();
    console.log(width, errors);
  }
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  site?.close();
}
