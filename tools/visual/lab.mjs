// Exercise both projections, the sampled model and the independent recorded event.
import assert from 'node:assert/strict';
import { launch, loadPlaywright, serveSite } from './browser.mjs';
import path from 'node:path';
import os from 'node:os';
import { mkdirSync } from 'node:fs';
const out = path.join(os.homedir(), 'Build/radiation.space/visual/lab');
mkdirSync(out, { recursive: true });
const { browser } = await launch();
// A revision argument checks the live site instead of dist/.
const server = process.argv[2] ? { url: 'https://radiation.space/', close() {} } : await serveSite('dist');
const errors = [];
function layout() {
  const dialog = document.querySelector('dialog[open]');
  const root =
    dialog || document.querySelector('main:not([hidden]),#studio:not([hidden]),#sweep:not([hidden])');
  const problems = [];
  // The header and the page bar belong to every mode. A group (tabs, a list, the event stepper) is
  // one box: its items touch, and only the group keeps 8 px from its neighbors.
  const bar = dialog ? [] : document.querySelectorAll('.rs-head :is(a,button), .rs-bar :is(a,button,select)');
  const nodes = [...bar, ...root.querySelectorAll('button,a,select,input')].filter((n) => n.offsetWidth);
  const group = (n) => n.closest('.rs-seg,.ePager,.rs-site,#modes,#species,.products,.quiet,#labNav nav');
  // Controls are 44 px with a mouse, 48 on a touch screen, where a tab is 44 inside its group.
  const touch = matchMedia('(pointer: coarse)').matches;
  for (const [i, n] of nodes.entries()) {
    const a = n.getBoundingClientRect();
    const tab = n.parentElement.classList.contains('rs-seg');
    const low = n.matches('.rs-head *, input');
    const least = tab ? (touch ? 43.9 : 37.9) : touch && !low ? 47.9 : 43.9;
    const narrow = n.matches('.ePager .rs-btn--icon') ? 39.9 : tab ? 37.9 : least;
    if (a.width < narrow || a.height < least)
      problems.push('small ' + (n.id || n.tagName) + ' ' + Math.round(a.width) + 'x' + Math.round(a.height));
    if (n.tagName !== 'SELECT' && n.scrollWidth > n.clientWidth + 1)
      problems.push('cut off ' + n.textContent);
    if (
      a.left < -0.1 ||
      a.right > innerWidth + 0.1 ||
      (!dialog && (a.top < 0 || a.bottom > innerHeight + 0.1))
    )
      problems.push('off screen ' + n.id);
    for (const m of nodes.slice(i + 1)) {
      const b = m.getBoundingClientRect();
      if (group(n) && group(n) === group(m)) continue;
      if (
        a.top < b.bottom + 7.9 &&
        b.top < a.bottom + 7.9 &&
        a.left < b.right + 7.9 &&
        b.left < a.right + 7.9
      )
        problems.push('gap ' + n.id + ' ' + m.id);
    }
  }
  // A closed native select shows just the current option. Chromium also
  // returns the hidden choices in innerText.
  let visible = root.innerText;
  for (const sel of root.querySelectorAll('select')) {
    if (sel.offsetWidth) visible = visible.replace(sel.innerText, sel.selectedOptions[0].label);
  }
  // Terms are read one at a time; the header is the same on every page and is not counted.
  const words = visible.trim().split(/\s+/).length;
  if (words > (dialog ? 60 : 40))
    problems.push('word budget ' + words + ': ' + visible.trim().replace(/\s+/g, ' '));
  // The geometry scene runs to the window's edges, past its column, so ask the page itself.
  const page = dialog || document.body;
  if (page.scrollWidth > page.clientWidth + 1) problems.push('horizontal scroll');
  return problems;
}
/** Escape closes every one of the lab's dialogs, in Chromium and in WebKit. */
async function escapes(engine) {
  const page = await engine.newPage({ viewport: { width: 1280, height: 800 } });
  page.setDefaultTimeout(10000);
  const open = async (query, ready) => {
    await page.goto(server.url + 'lab/?' + query);
    await page.waitForSelector(ready);
  };
  const closes = async (id) => {
    await page.waitForSelector(`#${id}[open]`);
    await page.keyboard.press('Escape');
    assert.equal(await page.locator(`#${id}[open]`).count(), 0, `Escape leaves #${id} open`);
  };
  await open('mode=events&t=1', '#headline:not(:empty)');
  assert.doesNotMatch(await page.innerText('body'), /\bCM\b|\bOffset\b/);
  await page.click('#analyze');
  await page.click('#report canvas');
  await closes('analysis');
  await page.click('#serial');
  await closes('atlas');
  await page.click('.lab-menu');
  await closes('labNav');
  await open('mode=geometry', '#counts:not(:empty)');
  assert.doesNotMatch(await page.innerText('body'), /\bCM\b|\bOffset\b/);
  for (const id of ['how', 'setup', 'counts']) {
    // Focus returns to the button, whose tip then shows until the mouse moves.
    await page.mouse.move(5, 795);
    await page.waitForSelector('#rs-tip', { state: 'hidden' });
    await page.click('#' + id);
    await closes('panel');
  }
  await open('mode=impact', '#bRange:not(:empty)');
  assert.doesNotMatch(await page.innerText('body'), /\bCM\b|\bOffset\b/);
  await page.click('#how');
  await closes('bGuide');
  await page.click('#bDetails');
  await closes('bTable');
  await page.click('#bDetails');
  await page.click('#bBrowse');
  await closes('bEvent');
  await closes('bTable');
  await page.close();
}
try {
  await escapes(browser);
  const webkit = await (await loadPlaywright(process.env, 'webkit')).launch();
  await escapes(webkit).finally(() => webkit.close());
  for (const [width, height, deviceScaleFactor] of [
    [390, 844, 3],
    [844, 390, 3],
    [1180, 820, 2],
    [1280, 720, 2],
    [1512, 982, 2],
    [1920, 1080, 1],
    [320, 568, 3],
  ]) {
    const page = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      hasTouch: deviceScaleFactor === 3,
    });
    page.setDefaultTimeout(10000);
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (e) => {
      if (e.type() === 'error') errors.push(e.text().slice(0, 260));
    });
    const audit = async (name, shot = false) => {
      await page.waitForTimeout(100);
      for (const message of await page.evaluate(layout)) {
        errors.push([width, name, message].join(' '));
        console.error(errors.at(-1));
      }

      if (shot) await page.screenshot({ path: path.join(out, width + '-' + name + '.png'), scale: 'css' });
    };
    const click = (id) => page.click('#' + id);
    const openDeflection = async () => {
      if (await page.isVisible('#toAim')) return click('toAim');
      await page.click('.lab-menu');
      await page.click('#labNav [data-offset="1.15"]');
    };
    // The other experiments are links in the page bar where they fit, and always in its menu.
    const openMode = async (link, row) => {
      if (await page.isVisible('#' + link)) return click(link);
      await page.click('.lab-menu');
      await click(row);
    };
    const openReport = () => click('analyze');
    const close = () => page.keyboard.press('Escape');
    const range = (id, v) =>
      page.evaluate(
        ([id, v]) => {
          const el = document.getElementById(id);
          el.value = v;
          el.dispatchEvent(new Event('input'));
          el.dispatchEvent(new Event('change'));
        },
        [id, v],
      );
    await page.goto(server.url + 'lab/?mode=impact&b=0.05');
    await page.waitForSelector('#bMean:not(:empty)');
    assert.equal(await page.innerText('#bMean'), '29.59');
    await audit('central', true);
    await click('how');
    await audit('impact-guide');
    await close();
    await range('bSlider', 0.85);
    await audit('grazing', true);
    assert.equal(await page.innerText('#bMean'), '5.80');
    await click('bDetails');
    await audit('frequencies', true);
    await click('bPrevious');
    assert.equal(await page.locator('#bRows tr:first-child td:nth-child(2)').innerText(), '30');
    await close();
    await page.selectOption('#bMetric', 'largest');
    assert.equal(await page.innerText('#bMedian'), '48');
    await page.locator('#bMap').press('End');
    await audit('rare', true);
    assert.ok(await page.locator('#bCount.sparse').isVisible());
    await page.selectOption('#bMetric', 'neutrons');
    await click('bDetails');
    await audit('thin', true);
    assert.equal(await page.locator('#bRows tr').count(), 3);
    await click('bBrowse');
    await click('bLater');
    await audit('products-thin', true);
    assert.match(await page.innerText('#bProducts'), /Manganese-55/);
    await click('bAngle');
    await page.waitForSelector('#headline:not(:empty)');
    assert.equal(await page.innerText('#headline'), 'Manganese-55');
    await audit('mn-angle', true);
    await page.goto(server.url + 'lab/?mode=impact&run=Fe56-1');
    await page.waitForSelector('#bRange:not(:empty)');
    await range('bSlider', 1.15);
    await click('bGeometry');
    await page.waitForSelector('#scaleToggle');
    await page.click('.lab-menu');
    await click('navImpact');
    await page.waitForSelector('#bRange:not(:empty)');
    assert.equal(await page.inputValue('#bSlider'), '1.15');
    await click('bExample');
    await page.waitForSelector('#serial:not(:empty)');
    await page.goto(server.url + 'lab/?mode=events&t=1');
    await page.waitForSelector('#headline:not(:empty)');
    await openReport();
    await page.selectOption('#report select', 'photons');
    await page.click('.reportOffset');
    await page.waitForSelector('#bRange:not(:empty)');
    assert.equal(await page.inputValue('#bMetric'), 'photons');
    assert.match(await page.innerText('#bExample'), /^Replay event 1$/);
    await openMode('eventsLink', 'navEvents');
    await page.waitForSelector('#headline:not(:empty)');
    assert.equal(await page.innerText('#headline'), '52 products');
    await audit('velocity', true);
    await click('how');
    await audit('reading');
    await page
      .getByRole('button', { name: /Follow neutron/ })
      .last()
      .click();
    await page.waitForTimeout(720);
    await audit('neutron', true);
    assert.match(await page.innerText('#story'), /562 MeV/);
    await click('observerCM');
    await page.waitForFunction(
      () =>
        document.querySelector('#story').textContent.includes('299 MeV') &&
        !document.querySelector('.moving'),
    );
    await audit('boost', true);
    await click('serial');
    await click('most');
    await click('openEvent');
    await openDeflection();
    await page.waitForSelector('#scaleToggle');
    await openMode('eventsLink', 'navEvents');
    await page.waitForSelector('#headline:not(:empty)');
    assert.equal(await page.innerText('#headline'), '78 products');
    await click('how');
    await page
      .getByRole('button', { name: /Follow neutron/ })
      .last()
      .click();
    await click('observerCM');
    await page.waitForFunction(
      () =>
        document.querySelector('#story').textContent.includes('299 MeV') &&
        !document.querySelector('.moving'),
    );
    await page.selectOption('#angle', 'plot');
    await audit('scatter', true);
    await openReport();
    await audit('particle', true);
    assert.match(await page.innerText('#report'), /108.58°/);
    await click('yields');
    await audit('yields', true);
    await page.selectOption('#report select', 'neutrons');
    assert.match(await page.innerText('#report'), /10.14/);
    await audit('neutrons');
    const chart = page.locator('#report canvas');
    await chart.press('Home');
    assert.match(await page.innerText('.yieldStats'), /With 0 free neutrons/);
    assert.match(await page.innerText('.yieldStats'), /2\/128/);
    await chart.press('ArrowRight');
    assert.match(await page.innerText('.yieldStats'), /10\/128/);
    await click('explainReport');
    await audit('yield-help');
    await click('backReport');
    assert.equal(await page.inputValue('#report select'), 'neutrons');
    await click('balance');
    await audit('balance', true);
    await click('explainReport');
    await audit('balance-help');
    await click('backReport');
    assert.match(await page.innerText('#report'), /Residual/);
    await click('products');
    await audit('products-table');
    await page.locator('.product').nth(1).click();
    await audit('pion');
    await click('serial');
    await audit('atlas', true);
    await click('most');
    assert.match(await page.innerText('#atlasValue'), /78 products/);
    await click('fewest');
    assert.match(await page.innerText('#atlasValue'), /6 products/);
    await range('browse', 8);
    await click('openEvent');
    await audit('event8');
    assert.equal(await page.innerText('#headline'), '9 products');
    await click('prior');
    await click('nextEvent');
    await click('recenter');
    await range('seek', 90);
    await page.waitForTimeout(700);
    await audit('incoming', true);
    await click('vertex');
    await audit('vertex', true);
    await click('playEvent');
    await page.waitForTimeout(220);
    await click('playEvent');
    assert.ok(Number(await page.inputValue('#seek')) > 280);
    await page.selectOption('#beamChoice', 'C12-0.2');
    await range('seek', 1000);
    await audit('carbon');
    if (await page.isVisible('#species')) {
      await page.locator('#species button').first().click();
      await audit('filter');
      await page.locator('#species button').first().click();
    }
    await page.selectOption('#beamChoice', 'He4-1');
    await range('seek', 1000);
    await audit('helium');
    const bookmark = new URL(page.url()).search;
    await page.click('.lab-menu');
    await audit('experiments', true);
    await close();
    await openDeflection();
    await page.waitForFunction(() => document.getElementById('phase').textContent === 'Near miss');
    assert.equal(await page.inputValue('#view'), 'side');
    assert.equal(new URL(page.url()).searchParams.get('p'), 'He4');
    assert.equal(new URL(page.url()).searchParams.get('frame'), new URLSearchParams(bookmark).get('frame'));
    await range('clock', 1000);
    await audit('deflection', true);
    await click('scaleToggle');
    await page.click('.lab-menu');
    await audit('switch', true);
    await page.click('#labNav [data-offset="0.8"]');
    await page.waitForFunction(() => document.getElementById('phase').textContent.length > 0);
    assert.equal(await page.inputValue('#offset'), '80');
    await openMode('eventsLink', 'navEvents');
    await page.waitForSelector('#scope');
    assert.equal(new URL(page.url()).search, bookmark);
    await page.goto(server.url + 'lab/?mode=geometry&b=0.6');
    await page.waitForFunction(() => document.getElementById('counts').textContent.includes('20 of 83'));
    assert.ok(await page.isHidden('#fallback'));
    await audit('start', true);
    await click('counts');
    await audit('counts', true);
    await click('remnants');
    await audit('spectators');
    await click('reset');
    await page.selectOption('#view', 'beam');
    await page.waitForTimeout(800);
    await audit('beam', true);
    await range('offset', 0);
    await page.waitForFunction(() => document.getElementById('counts').textContent.includes('70 of 83'));
    await range('offset', 115);
    await audit('miss', true);
    assert.ok(await page.isHidden('#counts'));
    await click('play');
    await range('offset', 80);
    await page.waitForFunction(() => document.querySelector('#clock').valueAsNumber > 0);
    assert.equal(await page.inputValue('#view'), 'beam');
    await range('clock', 400);
    await audit('contact', true);
    assert.equal(await page.innerText('#phase'), 'First contact');
    await range('clock', 1000);
    await audit('breakup', true);
    assert.match(await page.innerText('#hint'), /77 spectators/);
    await click('how');
    await audit('settings');
    await click('holdFraming');
    await audit('held');
    assert.equal(await page.innerText('#phase'), 'First contact');
    await click('how');
    await click('holdFraming');
    assert.equal(await page.inputValue('#clock'), '400');
    await click('cm');
    await audit('frames');
    await click('resume');
    await click('lab');
    assert.ok(await page.isHidden('dialog'));
    await page.selectOption('#view', 'top');
    await page.waitForTimeout(750);
    await audit('top', true);
    await page.selectOption('#view', 'side');
    await range('offset', 60);
    await page.waitForTimeout(750);
    await range('offset', 150);
    await range('clock', 1000);
    await audit('bend', true);
    await click('how');
    await click('scale');
    assert.equal(new URL(page.url()).searchParams.get('scale'), 'true');
    await range('offset', 60);
    await range('clock', 1000);
    await audit('separated', true);
    await range('clock', 790);
    await audit('cut', true);
    await range('clock', 500);
    await audit('closest', true);
    await click('how');
    await audit('limits');
    await click('more');
    await audit('ablation');
    await close();
    await click('setup');
    await audit('setup', true);
    await page.selectOption('#ion', 'He4');
    await page.selectOption('#material', 'Fe56');
    await page.selectOption('#energy', '0.2');
    await click('shuffle');
    await click('apply');
    await audit('custom');
    await click('setup');
    assert.equal(await page.inputValue('#energy'), '0.2');
    await close();
    await click('play');
    await page.waitForTimeout(240);
    await click('play');
    assert.ok(Number(await page.inputValue('#clock')) > 500);
    await page.click('.lab-menu');
    await click('navWall');
    await audit('wall', true);
    await range('record', 400);
    assert.match(await page.innerText('#total'), /392/);
    await range('record', 1000);
    assert.match(await page.innerText('#total'), /2,447/);
    await audit('products', true);
    await page.click('#compare a');
    await page.waitForSelector('#tree [aria-pressed=true]');
    assert.match(await page.innerText('#tree [aria-pressed=true]'), /magnesium-25/i);
    await page.goto(server.url + 'collisions/?scene=wall&moment=impact');
    await click('explain');
    await page.click('#toLab');
    await page.waitForSelector('#offset');
    console.log(width, height, 'cumulative problems', errors.length);
    await page.close();
  }
} finally {
  server.close();
  await browser.close();
}
if (errors.length) {
  console.error(errors);
  process.exitCode = 1;
}
