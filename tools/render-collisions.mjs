// Record the same deterministic slow-motion replay as the site, without controls.
// Requires the visual harness, ffmpeg and an existing site build.
import { lessons } from '../apps/particles/src/guide/index.js';
import { launch, serveSite } from './visual/browser.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const out = process.env.COLLISION_OUTPUT || path.join(os.homedir(), 'Build/radiation.space/films/collisions');
const fps = 30,
  seconds = 14;
// Primer films are opt-in. The existing collision export list stays the default.
const silicon = ['sweep', 'beam', 'pulse', 'damage', 'power', 'deposits'];
const primer = {
  ...Object.fromEntries(
    lessons.flatMap((l) =>
      l.variants.map((_, i) => ['guide-' + l.id + '-' + (i + 1), 'lesson=' + l.id + '&v=' + i]),
    ),
  ),
  'silicon-single': 'id=alpha&count=1',
  'silicon-shower': 'id=alpha&count=512',
  compton: 'id=gamma&mode=compton&energy=662&angle=60',
  photoelectric: 'id=xray&mode=photo&energy=12',
  pair: 'id=gamma&mode=pair&energy=2000',
};
const { revision } = JSON.parse(readFileSync('dist/version.json'));
mkdirSync(out, { recursive: true });
const { browser } = await launch();
const site = await serveSite('dist');
try {
  const page = await browser.newPage({ viewport: { width: 1920, height: 1080 } });
  const errors = [];
  page.on('pageerror', (err) => errors.push(err.message));
  page.on('console', (msg) => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  const selected = process.argv.slice(2);
  const presets = ['wall', 'atmosphere', 'wall-branch', 'atmosphere-branch'];
  for (const name of selected)
    if (!presets.includes(name) && !Object.hasOwn(primer, name) && !silicon.includes(name))
      throw new Error('Unknown film ' + name);
  for (const name of selected.length ? selected : presets) {
    const isPrimer = Object.hasOwn(primer, name) || silicon.includes(name);
    const url = silicon.includes(name)
      ? 'silicon/?film&mode=' + name
      : isPrimer
        ? 'particles/?film&' + primer[name]
        : 'collisions/?film&scene=' + name.replace('-branch', '&branch');
    await page.goto(site.url + url);
    await page.evaluate(() => window.replay.ready);
    if (silicon.includes(name) || name.startsWith('guide-')) {
      const box = await page.locator(name.startsWith('guide-') ? '#illustration' : 'canvas').boundingBox();
      if (!box || box.x !== 0 || box.y !== 0 || box.width !== 1920 || box.height !== 1080)
        throw new Error('Film canvas does not fill the film frame for ' + name);
    }
    const file = path.join(out, name + '.mp4');
    const child = spawn(
      'ffmpeg',
      [
        '-nostdin',
        '-hide_banner',
        '-loglevel',
        'error',
        '-y',
        '-f',
        'image2pipe',
        '-framerate',
        String(fps),
        '-i',
        '-',
        '-an',
        '-pix_fmt',
        'yuv420p',
        '-c:v',
        'libx264',
        '-crf',
        '15',
        '-preset',
        'fast',
        '-metadata',
        'comment=' + revision,
        '-movflags',
        '+faststart',
        file,
      ],
      { stdio: ['pipe', 'ignore', 'inherit'] },
    );
    const done = once(child, 'close');
    try {
      for (let frame = 0; frame < (seconds + 1) * fps; frame++) {
        const u = Math.min(1, frame / (seconds * fps));
        let bytes;
        if (isPrimer && !silicon.includes(name)) {
          // Include model labels and explanatory captions in the full shot.
          await page.evaluate((t) => window.replay.draw(t), u);
          bytes = await page.screenshot({ type: 'jpeg', quality: 98 });
        } else {
          const result = await page.evaluate((u) => {
            window.replay.draw(u);
            return document.querySelector('canvas').toDataURL('image/jpeg', 0.98).split(',')[1];
          }, u);
          bytes = Buffer.from(result, 'base64');
        }
        if (errors.length) throw new Error(errors.join('\n'));
        if (!child.stdin.write(bytes)) await once(child.stdin, 'drain');
      }
    } finally {
      child.stdin.end();
    }
    const [code] = await done;
    if (code !== 0) throw new Error('ffmpeg failed rendering ' + file);
    if (isPrimer) {
      const snapshot = await page.evaluate(() => window.replay.snapshot());
      writeFileSync(
        path.join(out, name + '.json'),
        JSON.stringify({ url, seconds, fps, holdSeconds: 1, ...snapshot }, null, 2) + '\n',
      );
    }
    console.log(file);
  }
} finally {
  await browser.close();
  site.close();
}
