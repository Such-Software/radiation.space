/** The public mirror's commits: same tree, message and dates, and no personal e-mail address. */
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

test('a such.software address stays, and a lookalike does not', () => {
  const raw = Buffer.from(
    'tree aaa\nauthor A <a@such.software> 1 +0000\ncommitter B <b@such.software.example> 2 +0000\n\nsubject\n',
  );
  assert.equal(
    rewrite(raw, new Map(), 'x@example.org').toString(),
    'tree aaa\nauthor A <a@such.software> 1 +0000\ncommitter B <x@example.org> 2 +0000\n\nsubject\n',
  );
});
