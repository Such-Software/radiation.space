/** The public mirror's commits: same tree, message and dates, no e-mail address of ours. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { rewrite } from '../mirror.mjs';

test('a mirrored commit changes only its parents and addresses', () => {
  const raw = Buffer.from(
    'tree aaa\nparent p1\nauthor A Person <a@example.org> 1 +0000\ncommitter B <b@example.org> 2 -0500\n\n' +
      'subject <keep@example.org>\n\nauthor in the body <keep@example.org> µ\n',
  );
  const out = rewrite(raw, new Map([['p1', 'q1']]), 'x@users.noreply.github.com').toString();
  assert.equal(
    out,
    'tree aaa\nparent q1\nauthor A Person <x@users.noreply.github.com> 1 +0000\n' +
      'committer B <x@users.noreply.github.com> 2 -0500\n\n' +
      'subject <keep@example.org>\n\nauthor in the body <keep@example.org> µ\n',
  );
  assert.throws(() => rewrite(raw, new Map()), /was not mirrored/);
});
