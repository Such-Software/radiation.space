// The silicon lab's address as pure functions: the experiment, its controls and where its timeline
// stands (?mode=beam&energyKeV=50&t=0.4000). What an experiment opens with is left out, so the
// opening view is the bare address; a link that names every value opens the same.
import { inputs, modes } from './models.js';

const FIRST = 'sweep';

/** Where the timeline stands when an experiment opens: the sweep and the bars at their start. */
export const defaultT = (mode) => (mode === 'sweep' || mode === 'deposits' ? 0 : 1);

/** Read a query string: { mode, p, u, film }. Values an experiment does not offer are ignored. */
export function readLink(search) {
  const q = new URLSearchParams(search);
  const mode = Object.hasOwn(modes, q.get('mode')) ? q.get('mode') : FIRST;
  const t = q.get('t');
  const u = t === null ? defaultT(mode) : Math.max(0, Math.min(1, Number(t) || 0));
  return { mode, p: inputs(mode, q), u, film: q.has('film') };
}

/** Write a view: '' for the opening view, else '?...'. */
export function writeLink({ mode, p, u }) {
  const q = new URLSearchParams();
  if (mode !== FIRST) q.set('mode', mode);
  const initial = inputs(mode, new URLSearchParams());
  for (const [k, v] of Object.entries(p)) if (v !== initial[k]) q.set(k, v);
  if (u.toFixed(4) !== defaultT(mode).toFixed(4)) q.set('t', u.toFixed(4));
  const s = q.toString();
  return s && '?' + s;
}
