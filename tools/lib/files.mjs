/** File-walking helpers shared by the checks. */
import fs from 'node:fs';
import path from 'node:path';

const SKIP = new Set(['node_modules', '.git', 'dist', '__pycache__', '.pytest_cache']);

/** Every file under `dir` (relative to `root`) whose name passes `keep`, as repo-relative paths. */
export function walk(root, dir, keep = () => true) {
  const out = [];
  const abs = path.join(root, dir);
  if (!fs.existsSync(abs)) return out;
  for (const entry of fs.readdirSync(abs, { withFileTypes: true })) {
    if (SKIP.has(entry.name)) continue;
    const rel = path.join(dir, entry.name);
    if (entry.isDirectory()) out.push(...walk(root, rel, keep));
    else if (keep(entry.name)) out.push(rel);
  }
  return out.sort();
}

/** The repository root: the nearest directory at or above the calling file that holds package.json. */
export function repoRoot(metaUrl) {
  let dir = path.dirname(new URL(metaUrl).pathname);
  while (!fs.existsSync(path.join(dir, 'package.json'))) {
    const up = path.dirname(dir);
    if (up === dir) throw new Error(`no package.json at or above ${metaUrl}`);
    dir = up;
  }
  return dir;
}
