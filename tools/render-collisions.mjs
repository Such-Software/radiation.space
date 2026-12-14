// Record the same deterministic slow-motion replay as the site, without controls.
// Requires the visual harness, ffmpeg and an existing site build.
import { launch, serveSite } from './visual/browser.mjs';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdirSync, readFileSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const out = process.env.COLLISION_OUTPUT || path.join(os.homedir(), 'Build/radiation.space/films/collisions');
const fps = 30,
  seconds = 14;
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
  for (const name of ['wall', 'atmosphere', 'wall-branch', 'atmosphere-branch']) {
    if (process.argv.length > 2 && !process.argv.slice(2).includes(name)) continue;
    await page.goto(site.url + 'collisions/?film&scene=' + name.replace('-branch', '&branch'));
    await page.evaluate(() => window.replay.ready);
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
        const result = await page.evaluate(
          (u) => {
            window.replay.draw(u);
            return document.querySelector('canvas').toDataURL('image/jpeg', 0.98).split(',')[1];
          },
          Math.min(1, frame / (seconds * fps)),
        );
        if (errors.length) throw new Error(errors.join('\n'));
        if (!child.stdin.write(Buffer.from(result, 'base64'))) await once(child.stdin, 'drain');
      }
    } finally {
      child.stdin.end();
    }
    const [code] = await done;
    if (code !== 0) throw new Error('ffmpeg failed rendering ' + file);
    console.log(file);
  }
} finally {
  await browser.close();
  site.close();
}
