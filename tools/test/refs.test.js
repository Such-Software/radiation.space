/** The reference catalog library: field rules, link preference and where-used lookups. */
import test from 'node:test';
import assert from 'node:assert/strict';
import { fieldProblems, loadRefs } from '../lib/refs.mjs';
import { repoRoot } from '../lib/files.mjs';

const ROOT = repoRoot(import.meta.url);
const paper = {
  kind: 'paper',
  label: 'A & B (2020)',
  authors: 'A, B',
  title: 'T',
  year: 2020,
  venue: 'J 1, 2',
  doi: '10.1/x',
  strength: 'primary',
  verify: true,
};

test('a complete paper entry has no problems', () => {
  assert.deepEqual(fieldProblems('a_b_2020', paper), []);
});

test('each missing field is named', () => {
  for (const field of ['authors', 'title', 'year', 'venue', 'strength', 'label']) {
    const { [field]: _dropped, ...rest } = paper;
    const problems = fieldProblems('a_b_2020', rest);
    assert.ok(
      problems.some((p) => p.includes(`"${field}"`)),
      `no problem reported for a missing ${field}`,
    );
  }
});

test('a paper needs some way to be found', () => {
  const { doi: _dropped, ...rest } = paper;
  assert.ok(fieldProblems('a_b_2020', rest).some((p) => p.includes('doi')));
  assert.deepEqual(fieldProblems('a_b_2020', { ...rest, arxiv: '2001.00001' }), []);
});

test('unknown kinds, strengths and malformed ids are refused', () => {
  assert.ok(fieldProblems('a_b_2020', { ...paper, kind: 'blog' }).length > 0);
  assert.ok(fieldProblems('a_b_2020', { ...paper, strength: 'strong' }).length > 0);
  assert.ok(fieldProblems('A-B-2020', paper).length > 0);
  assert.ok(fieldProblems('a_b_2020', { ...paper, verify: 'yes' }).length > 0);
});

test('the catalog loads, and links prefer a DOI', () => {
  const refs = loadRefs(ROOT);
  const withDoi = Object.keys(refs.refs).find((id) => refs.refs[id].doi);
  assert.ok(withDoi, 'the catalog has no entry with a DOI');
  assert.ok(refs.url(withDoi).startsWith('https://doi.org/'));
  assert.throws(() => refs.get('no_such_work'), /not in data\/references.json/);
});

test('every provenance row cites works that exist', () => {
  const refs = loadRefs(ROOT);
  for (const section of refs.provenance.sections)
    for (const row of section.rows)
      for (const id of row.refs) assert.ok(refs.has(id), `${section.id}: unknown reference ${id}`);
});
