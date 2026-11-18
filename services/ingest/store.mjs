/**
 * The live directory: what the site serves and what we keep.
 *
 *   latest/<feed>.json        the recent window of one feed, rewritten each run
 *   latest/summary.json       the present state of every feed, the one file the explorer polls
 *   archive/<feed>/YYYY/YYYY-MM-DD.ndjson   every row ever recorded, one JSON array per line
 *   status.json               per feed: last attempt, last success, error, ETag, newest row
 *
 * Files the site serves are replaced by rename, so a reader sees the old file or the new one,
 * never part of either. The archive only grows: a row is appended once, when first seen, and an
 * upstream revision of a row already recorded is not applied.
 */
import fs from 'node:fs';
import path from 'node:path';

export function writeAtomic(file, text) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = path.join(path.dirname(file), `.${path.basename(file)}.${process.pid}.tmp`);
  fs.writeFileSync(tmp, text);
  fs.renameSync(tmp, file);
}

export function readJSON(file, fallback) {
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return fallback;
  }
}

const keyOf = (feed) => feed.rowKey || ((r) => r[0]);

/** Previous window plus new rows, new rows winning on the same key, trimmed to keepHours. */
export function mergeWindow(feed, prevRows, rows, nowMs) {
  const key = keyOf(feed);
  const m = new Map();
  for (const r of prevRows || []) m.set(key(r), r);
  for (const r of rows) m.set(key(r), r);
  const since = nowMs - feed.keepHours * 3600e3;
  return [...m.values()]
    .filter((r) => Date.parse(r[0]) >= since)
    .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : key(a) < key(b) ? -1 : 1));
}

/** Rows not yet archived: later than the newest archived time, or at it with an unseen key. */
export function unarchived(feed, rows, mark) {
  const key = keyOf(feed);
  const lastT = mark && mark.t;
  const seen = new Set((mark && mark.keys) || []);
  return rows.filter((r) => !lastT || r[0] > lastT || (r[0] === lastT && !seen.has(key(r))));
}

export function appendArchive(dir, feed, rows) {
  const byDay = new Map();
  for (const r of rows) {
    const day = r[0].slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(JSON.stringify(r));
  }
  for (const [day, lines] of byDay) {
    const file = path.join(dir, 'archive', feed.id, day.slice(0, 4), `${day}.ndjson`);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.appendFileSync(file, lines.join('\n') + '\n');
  }
}

/** The archive mark after appending: newest time and the keys recorded at it. */
export function nextMark(feed, mark, appended) {
  if (!appended.length) return mark || null;
  const key = keyOf(feed);
  const t = appended.reduce((a, r) => (r[0] > a ? r[0] : a), (mark && mark.t) || '');
  const keys = new Set(mark && mark.t === t ? mark.keys : []);
  for (const r of appended) if (r[0] === t) keys.add(key(r));
  return { t, keys: [...keys] };
}
