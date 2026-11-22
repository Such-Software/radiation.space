/**
 * The web app manifest: every icon and screenshot it names exists in site/static/ with the size it
 * declares, and the install requirements hold (a 192 and a 512 icon, a separate maskable icon,
 * one narrow and one wide screenshot). The images come from tools/render-cards.mjs.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';

const statics = new URL('../../site/static/', import.meta.url);
const manifest = JSON.parse(fs.readFileSync(new URL('manifest.webmanifest', statics), 'utf8'));

/** Width and height from a PNG's header. */
const pngSize = (buf) => {
  assert.equal(buf.toString('latin1', 1, 4), 'PNG', 'a PNG file');
  return `${buf.readUInt32BE(16)}x${buf.readUInt32BE(20)}`;
};

test('every manifest image exists with its declared size and type', () => {
  for (const img of [...manifest.icons, ...manifest.screenshots]) {
    const url = new URL(img.src, statics);
    assert.ok(fs.existsSync(url), `site/static/${img.src} exists`);
    assert.ok(!/^(\/|[a-z]+:)/.test(img.src), `${img.src} is relative, like every link on the site`);
    if (img.type === 'image/png') assert.equal(pngSize(fs.readFileSync(url)), img.sizes, img.src);
  }
});

test('the manifest has what install prompts look for', () => {
  const png = manifest.icons.filter((i) => i.type === 'image/png');
  for (const size of ['192x192', '512x512'])
    assert.ok(
      png.some((i) => i.sizes === size && i.purpose === 'any'),
      `an "any" icon of ${size}`,
    );
  const maskable = manifest.icons.filter((i) => /maskable/.test(i.purpose));
  assert.equal(maskable.length, 1, 'one maskable icon');
  assert.equal(maskable[0].purpose, 'maskable', 'its own file: a maskable crop cuts a full-bleed icon');
  assert.deepEqual(manifest.screenshots.map((s) => s.form_factor).sort(), ['narrow', 'wide']);
  assert.equal(manifest.start_url, './');
  assert.equal(manifest.id, './');
});
