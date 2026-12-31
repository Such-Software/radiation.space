import { launch, serveSite } from './browser.mjs';
import { shells } from '../../apps/particles/src/guide/shells.js';
import { tasks, retryHint } from '../../apps/particles/src/guide/investigate.js';
import { lessons } from '../../apps/particles/src/guide/index.js';
import { mkdirSync } from 'node:fs';
import { homedir } from 'node:os';
import assert from 'node:assert/strict';
const out = homedir() + '/Build/radiation.space/visual/guide';
mkdirSync(out, { recursive: true });
const { browser } = await launch(),
  rev = process.argv[2],
  server = rev ? null : await serveSite('dist'),
  base = server?.url ?? 'https://radiation.space/';
const errors = [];
// SIZES=390,1280 checks only those widths.
const only = process.env.SIZES?.split(',').map(Number);
try {
  for (const [width, height, deviceScaleFactor] of [
    [390, 844, 3],
    [1280, 720, 2],
    ...(rev
      ? []
      : [
          [320, 568, 3],
          [1270, 1320, 2],
          [844, 390, 3],
          [1180, 820, 2],
          [1440, 810, 1],
          [1512, 982, 2],
          [1920, 1080, 1],
        ]),
  ].filter(([w]) => !only || only.includes(w))) {
    const p = await browser.newPage({
      viewport: { width, height },
      deviceScaleFactor,
      hasTouch: deviceScaleFactor === 3,
      reducedMotion: 'reduce',
    });
    p.setDefaultTimeout(10000);
    p.on('pageerror', (e) => errors.push(e.message));
    p.on('console', (m) => {
      if (m.type() === 'error') errors.push(m.text().slice(0, 200));
    });
    await p.goto(base + 'particles/');
    // The bare address opens the cover. It fits the width, its controls are
    // large enough to tap, and Start opens the first lesson.
    await p.waitForSelector('#cover:not([hidden])');
    await p.evaluate(() => document.fonts.ready);
    assert.equal(await p.isHidden('#guide'), true);
    assert.equal(await p.locator('#path .route').count(), 4);
    assert.equal(await p.innerText('#begin'), 'Start');
    const cover = await p.evaluate(() => {
      const bad = [];
      if (document.documentElement.scrollWidth > innerWidth + 1) bad.push('overflow');
      for (const b of document.querySelectorAll('#cover :is(button, a)')) {
        if (b.closest('.rs-site, .rs-mark')) continue; // the shared header's
        const r = b.getBoundingClientRect();
        const least = matchMedia('(pointer: coarse)').matches ? 47.9 : 43.9;
        if (r.width < least || r.height < least || b.scrollWidth > b.clientWidth + 1)
          bad.push('size ' + (b.id || b.innerText));
      }
      if (document.querySelector('#cover').innerText.trim().split(/\s+/).length > 60) bad.push('words');
      return bad;
    });
    if (cover.length) errors.push([width, 'cover', ...cover]);
    if (width === 390 || width === 1280)
      await p.screenshot({ path: out + '/' + width + '-cover.png', scale: 'css', fullPage: true });
    await p.click('#begin');
    await p.waitForSelector('#guide:not([hidden])');
    assert.equal(await p.getAttribute('#guide', 'data-stage'), 'explore');
    if (rev)
      assert.ok(
        (await p.evaluate(async () => (await (await fetch('/version.json')).json()).revision)).startsWith(
          rev,
        ),
      );
    async function audit(name, shot = false) {
      const issues = await p.evaluate(() => {
        const root = document.querySelector('dialog[open]') ?? document.querySelector('#guide'),
          bad = [];
        // The brand, the site links and the menu are the shared header's, on every page.
        const shared = '.rs-site, .rs-mark';
        const buttons = [...root.querySelectorAll('button,input,a')].filter(
          (b) => b.offsetWidth && !b.closest(shared),
        );
        for (const icon of root.querySelectorAll('.orbitalGrid canvas')) {
          const box = icon.getBoundingClientRect(),
            button = icon.parentElement.getBoundingClientRect();
          if (
            box.top < button.top ||
            box.left < button.left ||
            box.right > button.right ||
            box.bottom > button.bottom
          )
            bad.push('orbital preview outside button');
        }
        // Sizes and gaps from docs/STYLE.md. The parts of one switch share an edge.
        const coarse = matchMedia('(pointer: coarse)').matches;
        const rects = buttons.map((b) => b.getBoundingClientRect());
        buttons.forEach((el, i) => {
          const a = rects[i];
          const least = (el.closest('.rs-seg') ? (coarse ? 44 : 38) : coarse ? 48 : 44) - 0.1;
          if (
            a.width < least ||
            a.height < least ||
            a.left < 0 ||
            a.right > innerWidth + 0.5 ||
            el.scrollWidth > el.clientWidth + 1
          )
            bad.push(
              'size ' +
                (el.id || el.innerText) +
                ' ' +
                [a.width, a.height, el.scrollWidth, el.clientWidth].map(Math.round),
            );
          if (
            rects
              .slice(i + 1)
              .some(
                (b, k) =>
                  !(
                    el.closest('.rs-seg') && el.closest('.rs-seg') === buttons[i + 1 + k].closest('.rs-seg')
                  ) &&
                  a.left < b.right + 7.9 &&
                  b.left < a.right + 7.9 &&
                  a.top < b.bottom + 7.9 &&
                  b.top < a.bottom + 7.9,
              )
          )
            bad.push('gap ' + (el.id || el.innerText));
        });
        if (root.scrollWidth > root.clientWidth + 1) bad.push('overflow');
        // Audit the instructions separately from the searchable data rows.
        const entries = root.querySelector('.periodic,.isotopeList,.nuclides,.orbitalGrid,.contents');
        let copy = entries ? root.innerText.replace(entries.innerText, '') : root.innerText;
        // The quiz box is always on the page, so it has a budget of its own.
        const quiz = root.querySelector('#quiz');
        const words = (text) => text.trim().split(/\s+/).length;
        // The list of units is a key, like the data rows.
        const units = root.querySelector('.unitsHere');
        if (units) copy = copy.replace(units.innerText, '');
        if (quiz) {
          // The header, the way on and the step numbers are the same on every lesson. Without them
          // the lesson itself has 36 words, where the whole page had 40.
          copy = [...root.children]
            .filter((el) => el.checkVisibility() && !el.matches('.rs-head, #steps, #quiz'))
            .map((el) => el.innerText)
            .join('\n')
            .replace(/^\d (?=\S)/gm, '');
          if (words(quiz.innerText) > 50) bad.push('quiz words ' + words(quiz.innerText));
          const box = quiz.getBoundingClientRect();
          if (!(box.width > 200 && box.height > 60)) bad.push('quiz hidden');
        }
        const count = words(copy);
        if (count > (quiz ? 36 : 60)) bad.push('words ' + count);
        return bad;
      });
      if (issues.length) errors.push([width, name, ...issues]);
      if (shot)
        await p.screenshot({ path: out + '/' + width + '-' + name + '.png', scale: 'css', fullPage: true });
    }
    await p.click('#position');
    assert.equal(await p.locator('.contents .route').count(), lessons.length);
    assert.equal(await p.getAttribute('.contents [aria-current]', 'href'), '?lesson=atom');
    await audit('contents', width === 390 || width === 1280);
    await p.locator('.contents .route').last().click();
    assert.equal(await p.innerText('#lessonTitle'), lessons.at(-1).title);
    await p.click('#position');
    assert.ok(
      await p.locator('.contents [aria-current]').evaluate((a) => {
        const row = a.getBoundingClientRect(),
          box = a.closest('nav').getBoundingClientRect();
        return row.top >= box.top && row.bottom <= box.bottom;
      }),
    );
    await p.locator('.contents .route').first().click();
    for (const [j, l] of lessons.entries()) {
      assert.equal(await p.innerText('#lessonTitle'), l.title);
      if (l.id === 'photon') {
        const mode = (name) => p.click('#activityModes [data-mode="' + name + '"]');
        const dial = (name, value) =>
          p.locator('#bench-' + name).evaluate((input, v) => {
            input.value = v;
            input.dispatchEvent(new Event('input'));
          }, value);
        const reading = () => p.getAttribute('#illustration', 'aria-label');
        // A first visit watches the story before it gets the bench.
        assert.equal(await p.getAttribute('#guide', 'data-activity'), 'watch');
        await mode('explore');
        assert.equal(await p.getAttribute('#guide', 'data-activity'), 'explore');
        assert.equal(await p.isVisible('#run'), false);
        assert.equal(await p.inputValue('#bench-rate'), '30');
        await audit('bench', width === 390 || width === 1280);
        await p.click('[data-fire]');
        assert.match(await reading(), /1 hit\. One photon/);
        await p.click('[data-fire]');
        assert.match(await reading(), /2 hits/);
        await dial('rate', 50);
        assert.match(await reading(), /2 hits/);
        await p.click('[data-stream]');
        await p.waitForFunction(() =>
          document.querySelector('#illustration').getAttribute('aria-label').includes('50 hits per second'),
        );
        await p.click('[data-clear]');
        assert.match(await reading(), /0 hits/);
        await p.click('[data-path=upper]');
        assert.match(await reading(), /Single-slit/);
        await p.click('[data-path=lower]');
        assert.equal(await p.isDisabled('[data-fire]'), true);
        await p.click('[data-path=upper]');
        await p.click('[data-path=lower]');
        await p.click('[data-path=marked]');
        assert.match(await reading(), /Which-path/);
        await audit('paths');
        await p.click('[data-optics]');
        await dial('distance', 1.5);
        await dial('width', 16);
        await audit('geometry');
        await p.reload();
        await p.waitForSelector('#bench-nm');
        assert.equal(await p.inputValue('#bench-distance'), '1.5');
        assert.equal(await p.inputValue('#bench-width'), '16');
        assert.equal(await p.getAttribute('[data-path=marked]', 'aria-pressed'), 'true');
        await p.click('[data-reset]');
        assert.equal(await p.inputValue('#bench-rate'), '50');
        await dial('rate', 1);
        await p.click('[data-reset]');
        assert.equal(await p.inputValue('#bench-rate'), '1');
        assert.equal(await p.innerText('[data-stream]'), 'Start beam');
        await p.click('[data-help]');
        await audit('instrumentDetails');
        await p.keyboard.press('Escape');
        await mode('challenge');
        await audit('doubleSpacing');
        await p.click('[data-help]');
        assert.match(await reading(), /40 µm/);
        await dial('spacing', 40);
        assert.match(await reading(), /1 of 4 solved/);
        await audit('spacingSolved', width === 390);
        const why = async (name, excerpt) => {
          assert.equal(await p.innerText('[data-help]'), 'Why?');
          await p.click('[data-help]');
          assert.ok((await p.innerText('#atlas')).includes(excerpt));
          await audit(name);
          await p.keyboard.press('Escape');
        };
        await why('spacingExplanation', '40 µm');
        const advance = p.locator('[data-advance]');
        assert.match(await advance.innerText(), /Next goal.+Polarization/);
        assert.equal(await advance.evaluate((b) => getComputedStyle(b).animationName), 'none');
        if (width === 1280) {
          await p.emulateMedia({ reducedMotion: 'no-preference' });
          assert.equal(await advance.evaluate((b) => getComputedStyle(b).animationDelay), '5s');
          await p.emulateMedia({ reducedMotion: 'reduce' });
        }
        await advance.click();
        const changeSlit = (slit) => p.click('[data-slit=' + slit + '][data-axis=horizontal]');
        await audit('polarization');
        await p.click('[data-stream]');
        await changeSlit('upper');
        assert.equal(await p.innerText('[data-stream]'), 'Start beam');
        assert.match(await reading(), /bands vanished/);
        assert.match(await p.innerText('#benchMessage'), /one broad peak/);
        assert.equal(await advance.isVisible(), false);
        await audit('polarized', width === 390 || width === 1280);
        assert.equal(await p.isVisible('[data-slit=lower]'), false);
        await p.click('[data-identify=lower]');
        assert.match(await p.innerText('#benchFeedback'), /vertical/);
        assert.equal(await advance.isVisible(), false);
        await audit('wrongFilter');
        await p.click('[data-reset]');
        assert.equal(await p.inputValue('#bench-rate'), '1');
        assert.equal(await p.locator('[data-axis=vertical][aria-pressed=true]').count(), 2);
        await changeSlit('lower');
        await mode('explore');
        await mode('challenge');
        assert.match(await reading(), /bands vanished/);
        await p.click('[data-identify=lower]');
        assert.match(await p.innerText('#benchFeedback'), /Correct · lower/);
        await audit('filterMatchedToSlit');
        await changeSlit('upper');
        assert.match(await reading(), /2 of 4 solved/);
        await audit('matchingPolarization');
        await why('polarizationExplanation', 'only the lower slit');
        await advance.click();
        assert.match(await reading(), /lower slit/);
        assert.equal(await p.isVisible('[data-fire]'), false);
        assert.match(await p.innerText('#benchFeedback'), /Each slit · 0\.5 photons\/s/);
        await audit('eraser');
        await p.click('[data-check]');
        assert.match(await reading(), /Only one slit/);
        await audit('eraserRetry');
        const mini = p.locator('.miniAnalyzer');
        const relativeTop = () => mini.evaluate((el) => el.offsetTop);
        const top = await relativeTop();
        const box = await mini.boundingBox();
        assert.ok(box.width >= 48 && box.height >= 48);
        assert.match(await reading(), /lower filter is horizontal/);
        await mini.click({ position: { x: box.width / 2, y: box.height * 0.2 } });
        assert.equal(await p.inputValue('#bench-angle'), '90');
        assert.equal(await relativeTop(), top);
        assert.match(await reading(), /upper slit’s vertical/);
        await dial('angle', 45);
        assert.match(await reading(), /100%/);
        assert.equal(await advance.isVisible(), false);
        assert.match(await p.innerText('#benchFeedback'), /Half from each slit.*0\.5 photons\/s/s);
        await audit('eraserBalanced', width === 390 || width === 1280);
        await p.click('[data-check]');
        assert.match(await reading(), /3 of 4 solved/);
        assert.match(await reading(), /Bright center/);
        assert.equal(await mini.isVisible(), false);
        await audit('eraserSolved');
        await p.click('[data-flip]');
        assert.match(await reading(), /135 degrees, 0.5/);
        assert.match(await reading(), /Dark center/);
        await audit('eraserComplement');
        await why('eraserExplanation', '0.5 photons/s at every angle');
        await advance.click();
        await p.click('[data-fire]');
        assert.match(await reading(), /shorter wavelength/);
        await audit('missedEnergy');
        await dial('nm', 411);
        assert.match(await reading(), /3.02 eV rounds to 3.0 eV/);
        await audit('readyToFire');
        await p.click('[data-fire]');
        assert.match(await reading(), /4 of 4 solved/);
        await audit('goalsSolved');
        await why('energyExplanation', '411 nm');
        await advance.click();
        assert.equal(await p.inputValue('#bench-rate'), '1');
        assert.equal(await p.innerText('[data-progress]'), 'Goal 1/4');
        await mode('explore');
        assert.equal(await p.inputValue('#bench-spacing'), '75');
        await mode('watch');
        assert.equal(await p.isVisible('#run'), true);
      }
      for (const [i, variant] of l.variants.entries()) {
        await p.evaluate((v) => {
          document.querySelector('#variants').children[v].click();
          if (
            ['atom', 'ion', 'spectrum', 'silicon', 'visible'].includes(
              document.querySelector('#guide').dataset.lesson,
            )
          )
            return;
          document.querySelector('#time').value = 760;
          document.querySelector('#time').dispatchEvent(new Event('input'));
        }, i);
        assert.equal(
          await p.innerText('#variants button:nth-child(' + (i + 1) + ') .stepNumber'),
          String(i + 1),
        );
        if (l.id === 'atom' && i !== 1) assert.equal(await p.textContent('#explain .familyBadge'), 's2');
        else assert.equal(await p.innerText('#explain'), l.caption[i]);
        if (['atom', 'ion'].includes(l.id)) {
          if (l.id === 'atom') assert.equal(await p.isHidden('#scaleNote'), i === 1);
          assert.equal(await p.isHidden('#resample'), i === 1);
          assert.equal(await p.isHidden('[data-kind="electron"]'), l.id === 'atom' && i === 1);
          await p.evaluate(() => document.querySelector('#deeper').click());
          await audit(l.id + i + 'Notes');
          assert.ok(
            (await p.getAttribute('#pages .route', 'href')).startsWith(
              l.id === 'atom' ? '?lesson=ion' : '?lesson=ionization',
            ),
          );
          await p.keyboard.press('Escape');
        }
        await audit(
          l.id + i,
          (i === 0 || ['atom', 'ion'].includes(l.id)) && [390, 1280, 1270].includes(width) && !rev,
        );
      }
      if (l.id === 'ionization') {
        const slider = p.locator('#time');
        await slider.press('End');
        assert.equal(await p.innerText('#run'), 'Replay');
        await p.locator('#variants button').first().click();
        assert.equal(await p.innerText('#run'), 'Play');
        assert.match(await slider.getAttribute('aria-valuetext'), /1.91 nm/);
        await slider.press('Home');
        await p.locator('#variants button').nth(1).click();
        assert.equal(await slider.inputValue(), '0');
        assert.match(await slider.getAttribute('aria-valuetext'), /24.8 nm/);
        await slider.press('End');
        assert.match(await slider.getAttribute('aria-valuetext'), /0.243 nm/);
        const side = p.locator('#sideRun');
        const hasSidebar = width > 740 && height > 560;
        assert.equal(await side.isVisible(), hasSidebar);
        if (hasSidebar) {
          assert.equal(await side.innerText(), 'Replay');
          await side.click();
          assert.equal(await p.innerText('#run'), 'Pause');
          await p.click('#run');
          assert.equal(await side.innerText(), 'Play');
          await p.click('#run');
          assert.equal(await side.innerText(), 'Pause');
          await side.click();
          assert.equal(await p.innerText('#run'), 'Play');
          await slider.press('End');
        }
      }
      if (l.id === 'silicon') {
        const slider = p.locator('#time');
        await slider.press('Home');
        assert.match(await slider.getAttribute('aria-valuetext'), /^0.1 eV, Reflect/);
        await slider.press('End');
        assert.match(await slider.getAttribute('aria-valuetext'), /^10 MeV, Interact/);
      }
      if (l.id === 'photon') {
        const control = p.locator('#tune');
        await control.press('Home');
        assert.equal(await p.innerText('#tuned'), '400 nm');
        const time = p.locator('#time');
        for (const variant of [0, 1, 2]) {
          await time.evaluate((input) => {
            input.value = 820;
            input.dispatchEvent(new Event('input'));
          });
          await p.locator('#variants button').nth(variant).click();
          assert.equal(await time.inputValue(), '0');
          assert.equal(await p.innerText('#run'), 'Play');
          assert.equal(await p.innerText('#tuned'), '400 nm');
          if (variant) assert.match(await time.getAttribute('aria-valuetext'), /1 detection$/);
        }
        await time.press('End');
        const a = await p.getAttribute('#illustration', 'aria-label');
        await control.press('End');
        assert.equal(await p.innerText('#tuned'), '700 nm');
        const other = await p.getAttribute('#illustration', 'aria-label');
        assert.notEqual(a, other);
        assert.equal(new URL(p.url()).searchParams.get('nm'), '700');
        await p.reload();
        assert.equal(await p.innerText('#tuned'), '700 nm');
        await audit('twoSlits', width === 390 || width === 1280);
      }
      if (l.id === 'visible') {
        assert.equal(await p.locator('#variants button').count(), 3);
        await p.locator('#variants button').first().click();
        const slider = p.locator('#time');
        await slider.press('Home');
        assert.match(await slider.getAttribute('aria-valuetext'), /^700 nm.*No emission/);
        await slider.press('End');
        assert.match(await slider.getAttribute('aria-valuetext'), /^400 nm.*kinetic energy/);
        await audit('aboveThreshold', width === 390 || width === 1280);
      }
      if (l.id === 'spectrum' || l.id === 'water') {
        const slider = p.locator('#time');
        await slider.press('Home');
        assert.match(await slider.getAttribute('aria-valuetext'), l.id === 'water' ? /^10 MeV/ : /^1 peV/);
        await slider.press('End');
        assert.match(await slider.getAttribute('aria-valuetext'), l.id === 'water' ? /^1000 MeV/ : /^1 TeV/);
      }
      const [, answer, why] = tasks[l.id];
      await p.evaluate(() => document.querySelector('#challenge').click());
      assert.equal(await p.getAttribute('#quiz', 'data-state'), 'open');
      assert.equal(await p.isVisible('#variants'), false);
      assert.equal(await p.innerText('#question'), tasks[l.id][0]);
      if (l.id !== 'atom') {
        await p.evaluate(() => {
          document.querySelector('#run').click();
          document.querySelector('#time').dispatchEvent(new Event('input'));
        });
        assert.equal(await p.getAttribute('#quiz', 'data-state'), 'open');
        assert.equal(await p.isVisible('#answers'), true);
      }
      for (const k of [...l.variants.keys()]) {
        if (k > 0 && (await p.isVisible('#retry'))) {
          await p.evaluate(() => document.querySelector('#retry').click());
          assert.equal(await p.isVisible('#answers'), true);
        }
        if (await p.locator('#answers button').nth(k).isHidden()) {
          assert.ok(l.id === 'fragments' && k === 2);
          continue;
        }
        await p.evaluate((k) => document.querySelector('#answers').children[k].click(), k);
        assert.equal(await p.getAttribute('#verdict', 'data-result'), k === answer ? 'correct' : 'retry');
        assert.equal(await p.isVisible('#answers'), false);
        assert.equal(await p.innerText('#retry'), k === answer ? 'Compare' : 'Try again');
        assert.ok((await p.innerText('#verdict strong')).includes(l.variants[k]));
        if (k === answer) assert.ok((await p.innerText('#verdict')).includes(why));
        else assert.ok((await p.innerText('#verdict')).includes(retryHint(l.id, k)));
        await audit(l.id + 'Challenge' + k, l.id === 'atom' && [390, 1280].includes(width));
      }
      if (l.id === 'spectrum' || l.id === 'silicon') {
        await p.locator('#time').press('Home');
        assert.equal(await p.getAttribute('#quiz', 'data-state'), 'open');
        assert.equal(await p.innerText('#quizHint'), 'Choose an answer.');
      }
      await p.evaluate(() => document.querySelector('#challenge').click());
      assert.equal(await p.getAttribute('#quiz', 'data-state'), 'solved');
      assert.match(await p.innerText('#next'), /^(Next: |Finish)/);
      await p.evaluate(() => document.querySelector('#deeper').click());
      await audit(l.id + 'Detail', l.id === 'atom');
      await p.evaluate(() => document.querySelector('#pages button').click());
      await audit(l.id + 'Sources');
      assert.equal(await p.locator('#pages a').count(), l.refs.length);
      await p.keyboard.press('Escape');
      if (j < lessons.length - 1) await p.evaluate(() => document.querySelector('#next').click());
    }
    await p.click('#topics');
    await audit('chapters', width === 390 || width === 1280);
    await p.locator('#pages .route').first().click();
    await audit('matter');
    await p.locator('#pages a').first().click();
    assert.equal(await p.innerText('#lessonTitle'), lessons[0].title);
    await p.click('#next');
    await p.goBack();
    assert.equal(await p.innerText('#lessonTitle'), lessons[0].title);
    // A phone reaches the labs through Chapters.
    if (await p.isVisible('#labs')) await p.click('#labs');
    else {
      await p.click('#topics');
      await p.click('#pages .rs-btn--quiet');
    }
    await audit('labs', width === 390 || width === 1280);
    await p.keyboard.press('Escape');
    assert.ok(await p.isVisible('#run'));
    await p.click('#element');
    assert.equal(await p.locator('.periodic button').count(), 118);
    await audit('table', true);
    const carbon = p.locator('.periodic button').nth(5);
    if (deviceScaleFactor === 3) await carbon.tap();
    else await carbon.click();
    assert.equal(await p.innerText('#isotope'), 'C-12');
    await p.click('#mass');
    await audit('masses', true);
    assert.ok(await p.locator('.nuclides .isotopeRow[data-id="C-12"]').count());
    await p.click('[data-id="C-14"]');
    assert.match(await p.innerText('#stability'), /Radioactive/);
    assert.equal(await p.textContent('[data-kind=neutron] strong'), 'N=8');
    await audit('carbon', true);
    await p.click('#deeper');
    await audit('carbonDetail');
    await p.keyboard.press('Escape');
    await p.click('#decay');
    assert.equal(await p.innerText('#isotope'), 'N-14');
    assert.equal(await p.innerText('#run'), 'Replay decay');
    await p.goBack();
    assert.equal(await p.innerText('#isotope'), 'C-14');
    await p.reload();
    await p.waitForSelector('#decay');
    await p.click('#element');
    await p.fill('#pages input', '2');
    await p.press('#pages input', 'Enter');
    assert.equal(await p.innerText('#isotope'), '⁴He nucleus');
    if (width === 390) await p.emulateMedia({ reducedMotion: 'no-preference' });
    for (const [i, [id, branch, result]] of [
      ['F-18', 0, 'O-18'],
      ['3-H', null, 'He-3'],
      ['Be-8', null, '⁴He nucleus'],
      ['252-Cf', 1, 'Cf-252'],
    ].entries()) {
      await p.click('#element');
      if (i === 1 || i === 3) {
        await p.fill('#pages input', i === 1 ? 'H' : 'Cf');
        await p.press('#pages input', 'Enter');
        await p.click('#mass');
        await audit('isotopes' + i);
        await p.click('[data-id="' + (i === 1 ? 'H-3' : 'Cf-252') + '"]');
      } else {
        await p.fill('#pages input', id);
        await p.press('#pages input', 'Enter');
      }
      await p.click('#element');
      await p.getByText('Nuclide chart', { exact: true }).click();
      await audit('chart' + i, i === 3);
      await p.locator('.nuclides [aria-pressed=true]').click();
      await p.click('#decay');
      if (branch !== null) {
        await audit('branches' + i);
        await p.locator('.branch').nth(branch).click();
      }
      if (width === 390) {
        assert.equal(await p.innerText('#run'), 'Pause decay');
        await p.waitForTimeout(4900);
        await audit('decay' + i, true);
        await p.waitForFunction(
          () => !document.querySelector('#run').getAttribute('aria-label').startsWith('Pause'),
          null,
          { timeout: 40000 },
        );
      }
      assert.equal(await p.innerText('#isotope'), result);
      await audit('product' + i);
      if (i === 1 && width === 390) {
        await p.click('#run');
        for (const [value, expected] of [
          [300, 1],
          [750, 2],
          [100, 1],
        ]) {
          await p.evaluate((value) => {
            const input = document.querySelector('#time');
            input.value = value;
            input.dispatchEvent(new Event('input'));
          }, value);
          assert.equal(await p.textContent('[data-kind=proton] strong'), 'Z=' + expected);
        }
        await p.evaluate(() => {
          const input = document.querySelector('#time');
          input.value = 840;
          input.dispatchEvent(new Event('input'));
        });
        assert.match(await p.innerText('#explain'), /endpoint ≈ 18\.6 keV/);
        await audit('tritiumEnergy', true);
        await p.click('#deeper');
        assert.match(await p.innerText('#pages'), /endpoint/);
        assert.match(await p.innerText('.energyRanges'), /0–3\.44 eV/);
        assert.match(await p.innerText('.energyRanges'), /0–18\.6 keV/);
        await audit('betaExplanation', true);
        await p.keyboard.press('Escape');
        assert.equal(await p.inputValue('#time'), '840');
        await p.click('#decay');
      }
      if (i === 3) {
        const scrub = async (value) =>
          p.evaluate((value) => {
            const input = document.querySelector('#time');
            input.value = value;
            input.dispatchEvent(new Event('input'));
            return document.querySelector('#illustration').toDataURL();
          }, value);
        const neck = await scrub(290);
        assert.notEqual(await scrub(730), neck);
        assert.match(await p.innerText('#explain'), /Gamma/);
        assert.equal(await scrub(290), neck);
        await audit('scission', width === 390 || width === 1270);
        await p.click('#decay');
        await p.emulateMedia({ reducedMotion: 'no-preference' });
        await p.click('#decay');
        await p.locator('.branch').first().click();
        const alpha = await scrub(550);
        assert.match(await p.innerText('#explain'), /Two protons, two neutrons/);
        await audit('alphaReveal', width === 390 || width === 1270);
        assert.notEqual(await scrub(850), alpha);
        assert.match(await p.innerText('#explain'), /6.12 MeV/);
        await audit('alphaEnergy');
        assert.equal(await scrub(550), alpha);
      }
    }
    await p.emulateMedia({ reducedMotion: 'reduce' });
    await p.goto(base + 'particles/?lesson=atom&isotope=Cu-63');
    await p.waitForSelector('#scaleNote');
    assert.equal(await p.innerText('.shellKey > span:first-child'), 'Shells 2·8·18·1');
    assert.deepEqual(await p.locator('.familyBadge').allTextContents(), ['s7', 'p12', 'd10']);
    await audit('copperShells', true);
    if (width === 844) assert.ok((await p.locator('#illustration').boundingBox()).height >= 230);
    await p.click('#challenge');
    await p.locator('#answers button').last().click();
    assert.equal(await p.getAttribute('#verdict', 'data-result'), 'correct');
    await p.click('#challenge');
    assert.match(await p.innerText('#mass'), /Cu-63/);
    await p.locator('#variants button').first().click();
    await p.click('[data-kind=electron]');
    assert.deepEqual(await p.locator('.shellTitle .familyBadge').allTextContents(), [
      '1s2',
      '2s2',
      '2p6',
      '3s2',
      '3p6',
      '3d10',
      '4s1',
    ]);
    await audit('copperLevels', true);
    await p.getByRole('button', { name: 'Show 2p subshell, 6 electrons' }).click();
    const copper = p.locator('#explain[data-inspect]');
    assert.match(await copper.innerText(), /2p\s+6e⁻\s+3 orbitals\s+Pinned/);
    assert.equal(new URL(p.url()).searchParams.get('orbital'), '2p');
    await audit('copperSubshell', true);
    await p.reload();
    assert.match(await copper.innerText(), /6e⁻/);
    await p.click('[data-kind=electron]');
    await p.getByRole('button', { name: 'Show 3d subshell, 10 electrons' }).click();
    assert.match(await copper.innerText(), /10e⁻\s+5 orbitals/);
    await audit('copper3d', true);
    await p.locator('#illustration').press('ArrowRight');
    assert.match(await copper.innerText(), /5 orbitals\s+Pinned/);
    await p.click('[data-kind=electron]');
    await p.locator('.orbitalGrid [data-orbital]').filter({ hasText: '2p' }).first().click();
    assert.match(await copper.innerText(), /2e⁻\s+1 orbital/);
    assert.equal(new URL(p.url()).searchParams.get('orbital'), '2p_x');
    await p.press('#illustration', 'Escape');
    await p.click('#mass');
    await audit('copper', true);
    assert.ok(await p.locator('.nuclides .rowBand').isVisible());
    assert.ok(await p.locator('.isotopeRow[data-id="Cu-63"][aria-pressed=true][data-mode="Stable"]').count());
    assert.ok(await p.locator('.isotopeRow[data-id="Cu-64"] .branchDot[data-mode="B-"]').count());
    await p.keyboard.press('Escape');
    for (const isotope of ['H-1', 'Cf-252']) {
      await p.goto(base + 'particles/?lesson=atom&isotope=' + isotope);
      await p.waitForSelector('.shellKey');
      await audit(isotope + 'Shells', true);
      await p.click('#run');
      await p.click('#run');
      for (const [value, expected] of [
        [0, /From the nucleus/],
        [100, isotope === 'H-1' ? /proton/ : /nucleon/],
        [240, /nuclear density/],
        [600, /electron/],
        [770, /possible/],
        [920, /probability/],
      ]) {
        await p.evaluate((value) => {
          const input = document.querySelector('#time');
          input.value = value;
          input.dispatchEvent(new Event('input'));
        }, value);
        assert.match(await p.innerText('#explain'), expected);
        await audit(isotope + value, width === 390 || width === 1280);
      }
    }
    await p.goto(base + 'particles/?lesson=atom&isotope=Fe-56');
    await p.waitForSelector('#element');
    for (const [i, name] of ['Shells', 'Nucleus', 'Cloud'].entries()) {
      const button = p.locator('#variants button').nth(i);
      assert.equal((await button.innerText()).replace(/\s+/g, ' '), i + 1 + ' ' + name);
      await button.click();
      await p.locator('#illustration').press('ArrowRight');
      await audit('iron' + name, width === 390 || width === 1270);
      const image = await p.evaluate(() => document.querySelector('#illustration').toDataURL());
      if (i === 1) {
        assert.equal(await p.getAttribute('#schematic', 'aria-pressed'), 'true');
        await p.click('#density');
        assert.equal(await p.getAttribute('#density', 'aria-pressed'), 'true');
        assert.equal(new URL(p.url()).searchParams.get('nucleus'), 'density');
        const density = await p.locator('#illustration').evaluate((c) => c.toDataURL());
        assert.ok(image !== density);
        await audit('ironDensity', width === 390 || width === 1280);
        await p.click('#deeper');
        assert.match(await p.innerText('#pages .reading h3'), /Woods–Saxon/);
        await audit('ironProfile', width === 390 || width === 1280);
        await p.keyboard.press('Escape');
        await p.click('[data-kind=proton]');
        assert.equal(await p.innerText('#explain'), 'Proton density');
        assert.ok(density !== (await p.locator('#illustration').evaluate((c) => c.toDataURL())));
        await p.click('#schematic');
        assert.ok(image === (await p.locator('#illustration').evaluate((c) => c.toDataURL())));
        await p.click('#deeper');
        assert.match(await p.innerText('#pages .reading h3'), /MeV/);
        const energies = (await p.locator('.modelEnergy strong').allTextContents()).map((s) =>
          Number(s.replace('−', '-')),
        );
        assert.ok(energies[1] < energies[0]);
        await audit('ironPotential', width === 390 || width === 1280);
        await p.keyboard.press('Escape');
        continue;
      }
      await p.click('[data-kind=electron]');
      await audit('orbitals', i === 2 && width === 390);
      await p.locator('.orbitalGrid button').filter({ hasText: '3d' }).last().click();
      assert.match(await p.innerText('#explain[data-inspect]'), /3d/);
      assert.notEqual(image, await p.evaluate(() => document.querySelector('#illustration').toDataURL()));
      await audit('inspect' + name, width === 390 || width === 1270);
      await p.press('#illustration', 'Escape');
      if (i === 2) {
        const box = await p.locator('#illustration').boundingBox();
        const r = Math.min(box.width, box.height) * 0.48;
        await p
          .locator('#illustration')
          .hover({ position: { x: box.width / 2 + r * 0.13, y: box.height / 2 } });
        await p.waitForTimeout(330);
        assert.equal(await p.locator('#explain[data-inspect]').count(), 0);
        const marker = shells(26, 0).markers[0];
        const point = { x: box.width / 2 + marker.x * r, y: box.height / 2 + marker.y * r };
        if (deviceScaleFactor === 3) await p.locator('#illustration').tap({ position: point });
        else await p.locator('#illustration').hover({ position: point });
        const info = p.locator('#explain[data-inspect]');
        await info.waitFor({ timeout: 2000 });
        assert.match(await info.innerText(), /[spdf][\s\S]*e⁻/);
        const label = await info.innerText();
        await p.locator('#illustration').hover({ position: { ...point, x: point.x + 2 } });
        await p.waitForTimeout(310);
        assert.equal(await info.innerText(), label);
        if (deviceScaleFactor !== 3) {
          const beforePin = await p.locator('#illustration').evaluate((c) => c.toDataURL());
          await p.locator('#illustration').click({ position: point });
          assert.ok(
            beforePin === (await p.locator('#illustration').evaluate((c) => c.toDataURL())),
            'Pinning must retain the preview',
          );
        }
        assert.match(await info.innerText(), /Pinned/);
        await p.locator('#illustration').click({ position: { x: 6, y: 6 } });
        await p.waitForSelector('.shellKey');
      }
    }
    await p.goto(base + 'particles/?lesson=atom');
    await p.waitForSelector('#element');
    const pixels = () => p.evaluate(() => document.querySelector('#illustration').toDataURL());
    const initial = await pixels();
    await p.locator('#illustration').press('ArrowRight');
    assert.notEqual(await pixels(), initial);
    await p.click('#resetModel');
    assert.equal(await pixels(), initial);
    const area = await p.locator('#illustration').boundingBox();
    const scale = Math.min(area.width, area.height) * 0.48 * 0.213;
    await p
      .locator('#illustration')
      .click({ position: { x: area.width / 2 + scale * 0.88, y: area.height / 2 + scale * 0.47 } });
    assert.equal(await p.getAttribute('[data-kind="proton"]', 'aria-pressed'), 'true');
    await p.click('#resample');
    assert.notEqual(await pixels(), initial);
    await p.click('[data-kind="proton"]');
    assert.equal(await p.getAttribute('[data-kind="proton"]', 'aria-pressed'), 'true');
    for (const [kind, code] of [
      ['proton', 'Z=2'],
      ['neutron', 'N=2'],
      ['nucleon', 'A=4'],
    ]) {
      const key = p.locator('[data-kind="' + kind + '"]');
      assert.equal(await key.locator('strong').textContent(), code);
      if ((await key.getAttribute('aria-pressed')) !== 'true') await key.click();
      assert.equal(await key.getAttribute('aria-pressed'), 'true');
      await audit('key' + kind);
    }
    await p.locator('#variants button').nth(2).click();
    // Every step of the atom has the tour button, and the pressed step follows the tour.
    for (const i of [0, 1, 2]) {
      await p.locator('#variants button').nth(i).click();
      assert.equal(await p.innerText('#run'), 'Play tour');
      assert.equal(await p.locator('button:visible', { hasText: 'tour' }).count(), 1);
    }
    assert.ok(await p.isHidden('#time'));
    await p.click('#run');
    assert.equal(await p.innerText('#run'), 'Pause tour');
    for (const [value, step] of [
      [200, 1],
      [550, 0],
      [800, 2],
    ]) {
      await p.evaluate((v) => {
        const input = document.querySelector('#time');
        input.value = v;
        input.dispatchEvent(new Event('input'));
      }, value);
      assert.equal(
        await p.locator('#variants button').nth(step).getAttribute('aria-pressed'),
        'true',
        'tour ' + value,
      );
    }
    await p.locator('#time').press('Home');
    assert.match(await p.innerText('#explain'), /nucleus/);
    await p.locator('#time').press('End');
    assert.equal(await p.innerText('#isotope'), '6,000 samples');
    await p.click('#next');
    assert.ok(await p.isVisible('#run'));
    await p.click('#run');
    await p.waitForTimeout(150);
    await p.click('#run');
    assert.equal(await p.innerText('#isotope'), '⁴He');
    await p.locator('#variants button').nth(2).click();
    await p.locator('#time').press('Home');
    assert.equal(await p.innerText('#isotope'), '⁴He²⁺');
    await p.evaluate(() => {
      const slider = document.querySelector('#time');
      slider.value = '500';
      slider.dispatchEvent(new Event('input'));
    });
    assert.equal(await p.innerText('#isotope'), '⁴He⁺');
    await p.locator('#time').press('End');
    assert.equal(await p.innerText('#isotope'), '⁴He');
    await p.click('#next');
    await p.click('#run');
    await p.waitForTimeout(200);
    await p.click('#run');
    await acceptance(p, base, width);
    if (width === 1280) {
      await p.goto(base + 'particles/?lesson=visible&v=2&film');
      await p.evaluate(() => window.replay.ready);
      const sample = (t) =>
        p.evaluate((f) => {
          window.replay.draw(f);
          return document.querySelector('#illustration').toDataURL();
        }, t);
      const before = await sample(0.3);
      assert.notEqual(before, await sample(0.8));
      assert.equal(before, await sample(0.3));
      assert.deepEqual(await p.locator('#illustration').boundingBox(), { x: 0, y: 0, width, height });
    }
    console.log(width, errors.length);
    await p.close();
  }
  // Each kind of fault once, with where it shows up.
  const faults = new Map();
  for (const e of errors)
    for (const fault of Array.isArray(e) ? e.slice(2) : [e])
      faults.set(fault, [...(faults.get(fault) ?? []), Array.isArray(e) ? e[0] + ' ' + e[1] : '']);
  for (const [fault, where] of [...faults].slice(0, 40))
    console.log(fault, '|', where.length, '|', where.slice(0, 5).join(', '));
  assert.equal(errors.length, 0);
} finally {
  await browser.close();
  server?.close();
}

/** The quiz is in reach in every lesson and mode, a lesson can be skipped, and Continue goes back. */
async function acceptance(p, base, width) {
  const primer = base + 'particles/';
  const store = (value) =>
    p.evaluate((v) => {
      localStorage.clear();
      if (v) localStorage.setItem('rs-primer-1', JSON.stringify(v));
    }, value);
  const check = async (name) => {
    const seen = await p.evaluate(() => {
      const box = document.querySelector('#quiz').getBoundingClientRect();
      const primary = [...document.querySelectorAll('.rs-btn--primary')].filter((b) =>
        b.checkVisibility({ visibilityProperty: true }),
      );
      return {
        size: box.width > 200 && box.height > 60,
        reach:
          box.top + scrollY >= 0 &&
          box.bottom + scrollY <= document.documentElement.scrollHeight &&
          box.left >= 0 &&
          box.right <= innerWidth,
        primary: primary.map((b) => b.id),
      };
    });
    assert.deepEqual(seen, { size: true, reach: true, primary: ['challenge'] }, width + ' ' + name);
  };
  await p.goto(primer);
  await store(null);
  for (const l of lessons) {
    await p.goto(primer + '?lesson=' + l.id);
    await p.waitForSelector('#guide:not([hidden])');
    await check(l.id);
    if (l.id !== 'photon') continue;
    for (const mode of ['explore', 'challenge', 'watch']) {
      await p.click('#activityModes [data-mode=' + mode + ']');
      await check('photon ' + mode);
    }
    for (const mode of ['explore', 'challenge']) {
      await p.click('#activityModes [data-mode=' + mode + ']');
      await p.click('#challenge');
      assert.equal(await p.innerText('#question'), tasks.photon[0]);
      assert.equal(await p.locator('#answers button:visible').count(), l.variants.length);
      await p.getByRole('button', { name: 'Back to lesson' }).click();
      assert.equal(await p.getAttribute('#guide', 'data-activity'), mode);
    }
  }
  // Skipping moves on and solves nothing.
  await store(null);
  await p.goto(primer + '?lesson=atom');
  assert.equal(await p.innerText('#next'), 'Skip to ' + lessons[1].short);
  await p.click('#next');
  assert.equal(await p.innerText('#lessonTitle'), lessons[1].title);
  await p.goto(primer);
  assert.match(await p.innerText('#path .route'), /0\/3/);
  // Continue opens the lesson left off at, however often the cover is opened.
  await store({ last: 'photon', solved: ['atom', 'ion', 'radiation'] });
  for (let i = 0; i < 3; i++) {
    await p.goto(primer);
    assert.equal(await p.innerText('#begin'), 'Continue');
    assert.equal(await p.evaluate(() => JSON.parse(localStorage.getItem('rs-primer-1')).last), 'photon');
  }
  await p.click('#begin');
  assert.equal(await p.innerText('#lessonTitle'), lessons[3].title);
}
