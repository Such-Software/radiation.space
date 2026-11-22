/**
 * Share links are on the public site whatever origin the page runs on, and share() picks the
 * shell bridge, then the system share sheet, then the clipboard.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { shareUrl, share, SITE } from '../share.js';

test('share links are absolute addresses on the public site', () => {
  assert.equal(SITE, 'https://radiation.space'); // the build defines __SITE_URL__; tests use the default
  assert.equal(shareUrl(''), 'https://radiation.space/');
  assert.equal(shareUrl('v=2&f=mars'), 'https://radiation.space/?v=2&f=mars');
  assert.equal(shareUrl('x=1', { path: '/explorer/' }), 'https://radiation.space/explorer/?x=1');
  assert.equal(shareUrl('v=2', { base: 'https://example.test/' }), 'https://example.test/?v=2');
});

const payload = { url: 'https://radiation.space/?v=2&f=mars', title: 'radiation.space', text: 'Mars' };

test('a native shell bridge comes first', async () => {
  const got = [];
  const env = {
    RadiationSpaceShell: { share: async (p) => (got.push(p), 'ok') },
    navigator: { share: async () => assert.fail('the share sheet is not used in the shell') },
  };
  assert.equal(await share(payload, { env }), 'shared');
  assert.deepEqual(got, [payload]);
  env.RadiationSpaceShell.share = async () => 'cancelled';
  assert.equal(await share(payload, { env }), 'cancelled');
});

test('then the system share sheet; closing it is a cancel, not an error', async () => {
  let shared = null;
  const env = { navigator: { share: async (p) => (shared = p), canShare: () => true } };
  assert.equal(await share(payload, { env }), 'shared');
  assert.deepEqual(shared, payload);
  env.navigator.share = async () => {
    throw Object.assign(new Error('closed'), { name: 'AbortError' });
  };
  assert.equal(await share(payload, { env }), 'cancelled');
});

test('then the clipboard; copy skips the share sheets', async () => {
  let copied = null;
  const clipboard = { writeText: async (s) => (copied = s) };
  // A share sheet that refuses (no user activation) falls back to the clipboard.
  const env = {
    navigator: {
      share: async () => {
        throw Object.assign(new Error('no'), { name: 'NotAllowedError' });
      },
      clipboard,
    },
  };
  assert.equal(await share(payload, { env }), 'copied');
  assert.equal(copied, payload.url);
  copied = null;
  const withSheet = { navigator: { share: async () => assert.fail('copy only'), clipboard } };
  assert.equal(await share(payload, { copy: true, env: withSheet }), 'copied');
  assert.equal(copied, payload.url);
  await assert.rejects(share(payload, { env: { navigator: {} } }));
});

test('files go to a share sheet that takes them, else the link goes alone', async () => {
  const files = [{ name: 'card.png' }];
  let shared = null;
  const env = {
    navigator: { share: async (p) => (shared = p), canShare: (p) => !p.files || p.files === files },
  };
  assert.equal(await share({ ...payload, files }, { env }), 'shared');
  assert.deepEqual(shared, { ...payload, files });
  env.navigator.canShare = (p) => !p.files;
  assert.equal(await share({ ...payload, files }, { env }), 'shared');
  assert.deepEqual(shared, payload);
  // The shell bridge gets the link only.
  const got = [];
  const shellEnv = { RadiationSpaceShell: { share: async (p) => got.push(p) } };
  await share({ ...payload, files }, { env: shellEnv });
  assert.deepEqual(got, [payload]);
});
