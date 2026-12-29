/**
 * Publish `main` to the public mirror on GitHub.
 *
 *   node tools/mirror.mjs            write the mirror's commits and push them
 *   node tools/mirror.mjs --check    say whether the mirror is up to date; changes nothing
 *
 * The mirror carries every commit of `main` with the same tree, message and dates. Only e-mail
 * addresses differ: a such.software address stays, and any other becomes a GitHub no-reply address,
 * so the hashes differ from ours.
 * The same commit always gives the same mirrored commit, so a push only ever adds to the mirror and
 * is never forced. Nothing but `main` is published: no other branch, no tag.
 */
import { execFileSync, spawnSync } from 'node:child_process';
import { repoRoot } from './lib/files.mjs';

const REMOTE = 'git@github.com:Such-Software/radiation.space.git';
const NOREPLY = '5955987+jwinterm@users.noreply.github.com';
const cwd = repoRoot(import.meta.url);
const git = (args, input) =>
  execFileSync('git', args, { cwd, input, maxBuffer: 1 << 28, stdio: ['pipe', 'pipe', 'inherit'] });
const line = (...args) => git(args).toString().trim();
const refuse = (why) => {
  console.error(`mirror: refused: ${why}`);
  process.exit(1);
};

/** A raw commit object with its parents mapped and its addresses outside such.software replaced. */
export function rewrite(raw, parents, email = NOREPLY) {
  const end = raw.indexOf('\n\n');
  const head = raw
    .subarray(0, end)
    .toString()
    .split('\n')
    .map((l) => {
      if (l.startsWith('parent ')) {
        const to = parents.get(l.slice(7));
        if (!to) throw new Error(`mirror: parent ${l.slice(7)} was not mirrored`);
        return `parent ${to}`;
      }
      return l.replace(/^((?:author|committer) .*)<(?![^>]*@such\.software>)[^>]*>/, `$1<${email}>`);
    })
    .join('\n');
  return Buffer.concat([Buffer.from(head), raw.subarray(end)]);
}

function main() {
  const check = process.argv.includes('--check');
  const tip = line('rev-parse', 'main');
  // The push below skips the pre-push gate, which has already passed on what our own remote holds.
  const upstream = line('ls-remote', 'such-gitea', 'refs/heads/main').split(/\s/)[0];
  if (upstream !== tip) refuse('main is not what our own remote holds; push there first');
  const map = new Map();
  for (const id of line('rev-list', '--topo-order', '--reverse', 'main').split('\n')) {
    const out = rewrite(git(['cat-file', 'commit', id]), map);
    map.set(id, git(['hash-object', '-t', 'commit', '-w', '--stdin'], out).toString().trim());
  }
  const mirrored = map.get(tip);
  if (line('rev-parse', `${tip}^{tree}`) !== line('rev-parse', `${mirrored}^{tree}`))
    refuse('the mirrored files differ from ours');
  const at = line('ls-remote', REMOTE, 'refs/heads/main').split(/\s/)[0];
  if (at === mirrored) return console.log(`mirror: up to date at ${mirrored.slice(0, 12)}`);
  if (at && ![...map.values()].includes(at)) refuse(`the mirror holds ${at.slice(0, 12)}, not ours`);
  if (check) {
    console.log(`mirror: behind; ${at ? at.slice(0, 12) : 'empty'}, should be ${mirrored.slice(0, 12)}`);
    process.exit(1);
  }
  git(['update-ref', 'refs/mirror/main', mirrored]);
  const push = spawnSync('git', ['push', '--no-verify', REMOTE, 'refs/mirror/main:refs/heads/main'], {
    cwd,
    stdio: 'inherit',
  });
  if (push.status) process.exit(push.status ?? 1);
  console.log(`mirror: published ${tip.slice(0, 12)} as ${mirrored.slice(0, 12)}, ${map.size} commits`);
}
if (
  process.argv[1] &&
  import.meta.url.endsWith('/tools/mirror.mjs') &&
  process.argv[1].endsWith('mirror.mjs')
)
  main();
