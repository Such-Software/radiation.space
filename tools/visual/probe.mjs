// Run after building the site. Exercise the real hit area, camera and both tabs.
import assert from 'node:assert/strict';
import { launch, serveSite } from './browser.mjs';
const { browser } = await launch();
// A revision argument checks the live site instead of dist/.
const site = process.argv[2] ? { url: 'https://radiation.space/', close() {} } : await serveSite('dist');
try {
  for (const [width, height] of [
    [1280, 720],
    [390, 844],
  ]) {
    const page = await browser.newPage({ viewport: { width, height }, hasTouch: width === 390 });
    const errors = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.setDefaultTimeout(15000);
    await page.goto(site.url + '?v=2&f=iss&shot=1');
    await page.click(width === 390 ? '#tab-probe' : '#tb-probe');
    await page.waitForSelector('#sample-flux');
    const reading = page.locator('#sample-reading');
    await page.waitForFunction(() =>
      document.querySelector('#sample-reading').textContent.includes('Total dose'),
    );
    const day = await reading.innerText();
    await page.click('#sample-open');
    await page.selectOption('#d-dur', '30');
    await page.waitForFunction(() => document.querySelector('#sample-wall').textContent.includes('30'));
    assert.notEqual(await reading.innerText(), day);
    await page.click('#sample-pin');
    const saved = await page.innerText('#sample-base');
    assert.match(saved, /ISS orbit/);
    assert.match(saved, /30/);
    await page.click('#dr-t-spectra');
    await page.waitForTimeout(800);
    const marker = page.locator('#sample-marker');
    const { x, y } = await marker.boundingBox();
    const check = async () => {
      assert.equal(await page.getAttribute('#dr-t-spectra', 'aria-selected'), 'true');
      assert.ok(await page.isVisible('#drawer'));
      assert.match(await page.innerText('#sample-name'), /ISS orbit/);
      assert.match(await page.innerText('#sample-wall'), /30/);
      assert.ok(await page.isVisible('#sample-flux'));
    };
    await page.mouse.dblclick(x, y);
    await page.waitForTimeout(500);
    await check();
    await page.mouse.dblclick(x * 0.6, y * 0.6);
    await page.waitForFunction(
      () => !document.querySelector('#sample-name').textContent.includes('ISS orbit'),
    );
    assert.ok(await page.isVisible('#drawer'));
    if ((await page.innerText('#sample-name')) === 'Earth') assert.ok(await page.isHidden('#sample-flux'));
    await page.mouse.dblclick(x, y);
    await page.waitForSelector('#sample-flux');
    await check();
    assert.equal(await page.innerText('#sample-base'), saved);
    assert.equal(await page.locator('#sample-flux small').count(), 4);
    assert.deepEqual(errors, []);
    await page.close();
    console.log(width, height, 'ISS sampling passed');
  }
} finally {
  await browser.close();
  site.close();
}
