/**
 * The live directory: what the site serves and what we keep.
 *
 *   latest/<feed>.json        the recent window of one feed, rewritten each run
 *   latest/summary.json       the present state of every feed, the one file the explorer polls
 *   latest/storms.json        storm episodes over our record (storms.mjs)
 *   archive/index.json        every feed's fields, units, cadence and coverage (index.mjs)
 *   archive/<feed>/YYYY/YYYY-MM-DD.ndjson   every row ever recorded, one JSON array per line
 *   archive/<feed>/YYYY/index.json          per day: rows, bytes, first and last time, coverage
 *   archive/<feed>/rollup/1h/YYYY/YYYY-MM.ndjson   hourly rollups (rollup.mjs)
 *   archive/<feed>/rollup/1d/YYYY.ndjson           daily rollups
 *   latest/derived.json       dose now, the model on the measured conditions (derive.mjs, once enabled)
 *   derived/state.json        its memo; derived/YYYY/YYYY-MM-DD.ndjson its history
 *   status.json               per feed and per post step: last attempt, last success, error; the
 *                             revision of the code that ran
 *
 * Files the site serves are replaced by rename, so a reader sees the old file or the new one,
 * never part of either. The archive only grows: a row is appended once, when first seen, and an
 * upstream revision of a row already recorded is not applied. Day files are appended to, which is
 * not atomic, so readers keep complete lines only (parseRows).
 */
import fs from 'node:fs';
import path from 'node:path';

/** How the job names itself to every upstream server. */
export const UA = 'radiation.space live ingest (+https://radiation.space/)';

/** Rows must be [ISO time, ...values], values numbers, strings or null, as many as fields. */
export function checkRows(feed, rows) {
  if (!Array.isArray(rows)) throw new Error('normalizer did not return a list');
  for (const r of rows) {
    if (!Array.isArray(r) || r.length !== feed.fields.length + 1) throw new Error('row has the wrong width');
    if (typeof r[0] !== 'string' || !Number.isFinite(Date.parse(r[0])))
      throw new Error('row has no valid time');
    for (const v of r.slice(1))
      if (!(v === null || typeof v === 'string' || (typeof v === 'number' && Number.isFinite(v))))
        throw new Error('row has a value that is not a number, string or null');
  }
}

/** A row dated later than this past the job's clock is not a measurement. */
export const FUTURE_SLACK_MS = 10 * 60e3;

/**
 * What a well-formed response can still get wrong, checked before anything is kept.
 *
 * - A row dated in the future is dropped. Kept, it would become the feed's newest row: the feed
 *   would read as fresh until that date, and the archive, which only takes rows later than its
 *   newest, would take nothing until then.
 * - A feed whose key column (its first field, or `feed.keyField`) is empty in every row fails. That
 *   is what a renamed or retyped upstream field looks like after the normalizer has turned what it
 *   could not read into null, and such rows would be archived for good as fresh measurements.
 *
 * @returns {{ rows: Array, future: number }} the rows to keep and how many were dropped
 */
export function guardRows(feed, rows, nowMs) {
  const kept = rows.filter((r) => Date.parse(r[0]) <= nowMs + FUTURE_SLACK_MS);
  const future = rows.length - kept.length;
  if (future && !kept.length) throw new Error(`upstream rows are all dated in the future (${future})`);
  const i = feed.keyField ? feed.fields.findIndex((f) => f.name === feed.keyField) : 0;
  if (i < 0) throw new Error(`feed has no field ${feed.keyField}`);
  if (feed.staleMin > 0 && kept.length && kept.every((r) => r[i + 1] === null))
    throw new Error(`upstream rows carry no ${feed.fields[i].name} values (a renamed or retyped field?)`);
  return { rows: kept, future };
}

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

/** The day file of a feed for a UTC day 'YYYY-MM-DD'. */
export const dayFile = (dir, feedId, day) =>
  path.join(dir, 'archive', feedId, day.slice(0, 4), `${day}.ndjson`);

/** How much of a day file's end appendArchive reads to find the rows already there. */
const TAIL_BYTES = 64 * 1024;

/**
 * The end of a day file: whether it ends mid-line (a torn append), the newest complete row's time
 * and the keys recorded at that time. Null when the file does not exist or is empty.
 */
function dayTail(file, key) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
  } catch (e) {
    if (e.code === 'ENOENT') return null;
    throw e;
  }
  try {
    const size = fs.fstatSync(fd).size;
    if (!size) return null;
    const n = Math.min(size, TAIL_BYTES);
    const buf = Buffer.alloc(n);
    fs.readSync(fd, buf, 0, n, size - n);
    let text = buf.toString('utf8');
    // A read that starts mid-file starts mid-line: drop that partial first line.
    if (n < size) text = text.slice(text.indexOf('\n') + 1);
    const { rows } = parseRows(text);
    let t = '';
    for (const r of rows) if (r[0] > t) t = r[0];
    return { torn: buf[n - 1] !== 0x0a, t, keys: new Set(rows.filter((r) => r[0] === t).map(key)) };
  } finally {
    fs.closeSync(fd);
  }
}

/**
 * Append rows to their day files; returns the rows appended per UTC day, { 'YYYY-MM-DD': n }.
 *
 * Safe to repeat: a row at or before the newest row a day file already holds is not appended again
 * (at that same time, only a key not yet there is), so a run killed after appending but before
 * status.json recorded its mark does not double the day when the next run fetches the same rows.
 * A file whose last append was cut off mid-line gets a newline first, so the torn line stays one
 * bad line (parseRows skips it) and does not swallow the next row.
 */
export function appendArchive(dir, feed, rows) {
  const key = keyOf(feed);
  const byDay = new Map();
  for (const r of rows) {
    const day = r[0].slice(0, 10);
    if (!byDay.has(day)) byDay.set(day, []);
    byDay.get(day).push(r);
  }
  const counts = {};
  for (const [day, dayRows] of byDay) {
    const file = dayFile(dir, feed.id, day);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const tail = dayTail(file, key);
    const add = tail
      ? dayRows.filter((r) => r[0] > tail.t || (r[0] === tail.t && !tail.keys.has(key(r))))
      : dayRows;
    if (!add.length) continue;
    const lead = tail && tail.torn ? '\n' : '';
    fs.appendFileSync(file, lead + add.map((r) => JSON.stringify(r)).join('\n') + '\n');
    counts[day] = add.length;
  }
  return counts;
}

/**
 * Rows of an ndjson text. Only complete lines count: text after the last newline is a row still
 * being appended and is dropped; a line that does not parse to an array is skipped and counted.
 */
export function parseRows(text) {
  const end = text.lastIndexOf('\n');
  const rows = [];
  let bad = 0;
  if (end < 0) return { rows, bad };
  for (const line of text.slice(0, end).split('\n')) {
    if (!line.trim()) continue;
    try {
      const r = JSON.parse(line);
      if (Array.isArray(r) && typeof r[0] === 'string') rows.push(r);
      else bad++;
    } catch {
      bad++;
    }
  }
  return { rows, bad };
}

/** The rows of one day file, or no rows when it does not exist. */
export function readDay(dir, feedId, day) {
  try {
    return parseRows(fs.readFileSync(dayFile(dir, feedId, day), 'utf8')).rows;
  } catch (e) {
    if (e.code === 'ENOENT') return [];
    throw e;
  }
}

/** Write a served file by rename unless it already holds exactly this text. */
export function writeIfChanged(file, text) {
  try {
    if (fs.readFileSync(file, 'utf8') === text) return false;
  } catch {
    // Missing or unreadable: write it.
  }
  writeAtomic(file, text);
  return true;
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
