// The Moon view: the dose on the surface against a shelter under soil, on every screen size.
// Run after building the site; a revision argument checks the live site instead.
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import { launch, serveSite } from './browser.mjs';
import { FIXTURE_NOW } from './views.mjs';

const out = homedir() + '/Build/radiation.space/visual/moon';
mkdirSync(out, { recursive: true });
const rev = process.argv[2];
const { browser } = await launch();
const site = rev ? null : await serveSite('dist');
const base = site?.url ?? 'https://radiation.space/';
const problems = [];
const sizes = rev
  ? [
      [1280, 720],
      [390, 844],
    ]
  : [
      [320, 568],
      [390, 844],
      [844, 390],
      [1180, 820],
      [1280, 720],
      [1920, 1080],
    ];

async function check([width, height]) {
  const phone = width <= 760 || height <= 500;
  const p = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: phone ? 3 : 1,
    hasTouch: phone,
    reducedMotion: 'reduce',
  });
  p.setDefaultTimeout(12000);
  p.on('pageerror', (e) => problems.push(`${width}: ${e.message}`));
  const shot = (name) => p.screenshot({ path: `${out}/${width}-${name}.png`, scale: 'css' });
  const readings = () => p.locator('#d-compare .dose-pair:first-child .dose-reading b').allInnerTexts();
  try {
    if (!rev) await p.clock.setFixedTime(new Date(FIXTURE_NOW));
    await p.goto(base + '?v=2&f=moon&u=dose&shot=1');
    if (rev) {
      const live = await p.evaluate(async () => (await (await fetch('/version.json')).json()).revision);
      assert.ok(live.startsWith(rev), `live revision ${live}`);
    }
    await p.waitForSelector('#d-compare .dose-pair');
    assert.equal(await p.inputValue('#d-wall'), 'soil200');
    assert.match(await p.innerText('#d-compare'), /Surface/);
    const deep = await readings();
    await shot('dose');
    await p.selectOption('#d-wall', 'soil50');
    await p.waitForFunction(
      (was) => document.querySelectorAll('#d-compare .dose-reading b')[1]?.textContent !== was,
      deep[1],
    );
    const shallow = await readings();
    assert.equal(shallow[0], deep[0], 'the surface dose does not depend on the shelter');
    const wide = await p.evaluate(() =>
      [...document.querySelectorAll('#drawer *')]
        .filter(
          (e) =>
            e.offsetParent &&
            e.scrollWidth > e.clientWidth + 1 &&
            getComputedStyle(e).overflowX === 'visible' &&
            e.clientWidth > 0,
        )
        .map((e) => e.id || e.className),
    );
    assert.deepEqual(wide, [], 'text overflows');
    // a storm: soil stops nearly all of it
    await p.click('#d-start');
    await p.waitForFunction(() => /Whole event/.test(document.querySelector('#d-ctx').textContent));
    const storm = await p.innerText('#d-compare .dose-pair:first-child');
    assert.match(storm, /9\d% lower/);
    await shot('storm');
    await p.click('#dr-t-spectra');
    await p.click('#p-tabs [data-k=n]');
    await p.waitForFunction(() => /From the ground/.test(document.querySelector('#p-chart').textContent));
    await shot('neutrons');
    console.log(width, height, 'surface', deep[0], '| 0.5 m', shallow[1], '| 2 m', deep[1]);
  } catch (e) {
    problems.push(`${width}x${height}: ${e.message}`);
    await shot('failed');
  }
  await p.close();
}

try {
  for (let i = 0; i < sizes.length; i += 2) await Promise.all(sizes.slice(i, i + 2).map(check));
} finally {
  await browser.close();
  site?.close?.();
}
console.log(problems.length ? problems.join('\n') : 'moon: 0 problems');
process.exit(problems.length ? 1 : 0);
