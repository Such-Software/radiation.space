/**
 * saveBlob picks the shell bridge, the share sheet (phones only) or a download, in that order.
 */
import test from 'node:test';
import assert from 'node:assert/strict';
import { saveBlob, saveText } from '../save.js';

function fakeEnv({ coarse = false, canShare = false, share, shell } = {}) {
  const log = [];
  const env = {
    log,
    Blob,
    File,
    RS_SHELL: shell,
    matchMedia: (q) => ({ matches: q === '(pointer: coarse)' && coarse }),
    navigator: {
      canShare: () => canShare,
      share: share ?? (async () => log.push('share')),
    },
    URL: { createObjectURL: () => 'blob:x', revokeObjectURL: (u) => log.push('revoke ' + u) },
    setTimeout: (fn) => fn(),
    document: {
      body: { appendChild: (a) => log.push('append ' + a.download) },
      createElement: () => ({ style: {}, click: () => log.push('click'), remove: () => log.push('remove') }),
    },
  };
  return env;
}

const blob = new Blob(['a,b\n'], { type: 'text/csv' });

test('a desktop that can share still downloads', async () => {
  const env = fakeEnv({ coarse: false, canShare: true });
  assert.equal(await saveBlob(blob, 'x.csv', env), 'download');
  assert.deepEqual(env.log, ['append x.csv', 'click', 'remove', 'revoke blob:x']);
});

test('a phone that can share files opens the share sheet', async () => {
  const env = fakeEnv({ coarse: true, canShare: true });
  assert.equal(await saveBlob(blob, 'x.png', env), 'share');
  assert.deepEqual(env.log, ['share']);
});

test('a closed share sheet is cancelled, a refused one downloads', async () => {
  const abort = Object.assign(new Error('x'), { name: 'AbortError' });
  const env = fakeEnv({ coarse: true, canShare: true, share: async () => Promise.reject(abort) });
  assert.equal(await saveBlob(blob, 'x.png', env), 'cancelled');
  const denied = Object.assign(new Error('x'), { name: 'NotAllowedError' });
  const env2 = fakeEnv({ coarse: true, canShare: true, share: async () => Promise.reject(denied) });
  assert.equal(await saveBlob(blob, 'x.png', env2), 'download');
});

test('a phone that cannot share files downloads', async () => {
  const env = fakeEnv({ coarse: true, canShare: false });
  assert.equal(await saveBlob(blob, 'x.png', env), 'download');
});

test('the shell bridge comes first', async () => {
  const got = [];
  const env = fakeEnv({ coarse: true, canShare: true, shell: { saveFile: async (b, n) => got.push(n) } });
  assert.equal(await saveText('a,b\n', 'x.csv', 'text/csv', env), 'shell');
  assert.deepEqual(got, ['x.csv']);
  assert.deepEqual(env.log, []);
});
