/**
 * The reference catalog (data/references.json) and how it is rendered.
 *
 * Content cites works by catalog id, never by an inline string, so one edit to the catalog
 * updates every page and every dangling or broken citation fails a check. The schema follows our
 * citations guide: kind, label, strength, verify, plus the fields each kind needs.
 */
import fs from 'node:fs';
import path from 'node:path';

export const KINDS = ['paper', 'data', 'gov', 'text', 'web', 'standard', 'software'];
export const STRENGTHS = ['primary', 'secondary', 'gov_data', 'educational', 'tertiary'];

/** Fields a catalog entry must carry, by kind. A list inside a list means "at least one of". */
export const REQUIRED = {
  all: ['kind', 'label', 'strength', 'verify'],
  paper: ['authors', 'title', 'year', 'venue', ['doi', 'url', 'arxiv', 'ntrs']],
  data: ['publisher', 'url', 'license'],
  gov: ['publisher', ['url', 'ntrs', 'doi']],
  text: ['authors', 'title', 'year', 'publisher'],
  web: ['url', 'accessed'],
  standard: ['publisher', 'title'],
  software: ['title', ['url', 'doi']],
};

export const escapeHtml = (s) =>
  String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

export function loadRefs(root) {
  const refs = JSON.parse(fs.readFileSync(path.join(root, 'data/references.json'), 'utf8'));
  const provenance = JSON.parse(fs.readFileSync(path.join(root, 'data/provenance.json'), 'utf8'));
  const get = (id) => {
    if (!refs[id]) throw new Error(`reference "${id}" is not in data/references.json`);
    return refs[id];
  };
  /** Best persistent link: DOI, then URL, then arXiv, then NASA NTRS. Null when there is none. */
  const url = (id) => {
    const r = get(id);
    if (r.doi) return `https://doi.org/${r.doi}`;
    if (r.url) return r.url;
    if (r.arxiv) return `https://arxiv.org/abs/${r.arxiv}`;
    if (r.ntrs) return `https://ntrs.nasa.gov/citations/${r.ntrs}`;
    return null;
  };
  /** Full citation as HTML. */
  const format = (id) => {
    const r = get(id);
    const parts = [];
    if (r.authors) parts.push(`${escapeHtml(r.authors)}${r.year ? ` (${r.year})` : ''}.`);
    else if (r.publisher) parts.push(`${escapeHtml(r.publisher)}${r.year ? ` (${r.year})` : ''}.`);
    if (r.title) parts.push(`<i>${escapeHtml(r.title)}</i>.`);
    if (r.venue) parts.push(`${escapeHtml(r.venue)}.`);
    if (r.authors && r.publisher) parts.push(`${escapeHtml(r.publisher)}.`);
    if (r.version) parts.push(`Version ${escapeHtml(r.version)}.`);
    if (!parts.length) parts.push(`${escapeHtml(r.label)}.`);
    const href = url(id);
    if (href)
      parts.push(
        `<a href="${escapeHtml(href)}" rel="noopener">${escapeHtml(href.replace(/^https?:\/\//, ''))}</a>`,
      );
    return parts.join(' ');
  };
  /** Every provenance row that cites a work: [{section, used_for}]. */
  const usedFor = (id) =>
    provenance.sections.flatMap((s) =>
      s.rows
        .filter((row) => row.refs.includes(id))
        .map((row) => ({ section: s.title, used_for: row.used_for })),
    );
  return {
    refs,
    provenance,
    has: (id) => id in refs,
    get,
    label: (id) => get(id).label,
    url,
    format,
    usedFor,
  };
}

/** Problems with one catalog entry's fields, as a list of messages. */
export function fieldProblems(id, r) {
  const out = [];
  const need = [...REQUIRED.all, ...(REQUIRED[r.kind] || [])];
  for (const f of need) {
    if (Array.isArray(f)) {
      if (!f.some((k) => r[k] != null && r[k] !== '')) out.push(`${id}: needs one of ${f.join(', ')}`);
    } else if (r[f] == null || r[f] === '') out.push(`${id}: missing "${f}"`);
  }
  if (r.kind && !KINDS.includes(r.kind)) out.push(`${id}: unknown kind "${r.kind}"`);
  if (r.strength && !STRENGTHS.includes(r.strength)) out.push(`${id}: unknown strength "${r.strength}"`);
  if (typeof r.verify !== 'boolean') out.push(`${id}: "verify" must be true or false`);
  if (!/^[a-z0-9_]+$/.test(id)) out.push(`${id}: ids are lowercase letters, digits and underscores`);
  return out;
}
