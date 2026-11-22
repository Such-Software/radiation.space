/**
 * Primitives for compact, link-safe query strings, shared by the apps' address codecs (the 3D
 * explorer's codec v2 in apps/viz3d/src/state/codec.js; the spectrum explorer and the mission
 * game build their own schemas on these).
 *
 * A link has to survive being pasted into a chat or an e-mail. Messaging apps detect links by
 * their characters and drop trailing punctuation, so a value uses only the unreserved characters
 * of RFC 3986 (A-Z a-z 0-9 - . _ ~) and a whole query never ends in '.', '_' or '~'. Values are
 * written without percent-encoding: what the encoder writes is what the reader sees.
 *
 * No DOM; runs in Node for the tests.
 */

/** RFC 3986 unreserved characters only. */
const UNRESERVED = /^[A-Za-z0-9\-._~]*$/;

/** True when `s` is made of unreserved characters only. */
export const isUnreserved = (s) => UNRESERVED.test(s);

/**
 * True when a query string (without '?') survives link detection: `k=v` pairs joined by '&',
 * every key and value unreserved, and the last character not '.', '_' or '~'.
 */
export function linkSafe(query) {
  if (query === '') return true;
  if (/[._~]$/.test(query)) return false;
  return query.split('&').every((pair) => {
    const [k, v, extra] = pair.split('=');
    return extra === undefined && v !== undefined && k !== '' && isUnreserved(k) && isUnreserved(v);
  });
}

/**
 * A number in at most `sig` significant digits, in its shortest decimal form: no exponent, no
 * trailing zeros, no trailing point, and never '-0'. num(0.000468, 3) is '0.000468',
 * num(29.96, 3) is '30', num(-0.4, 2) is '-0.4'.
 */
export function num(x, sig = 3) {
  if (!Number.isFinite(x)) throw new RangeError(`num: not a finite number: ${x}`);
  const v = +x.toPrecision(sig);
  if (v === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(v)));
  let s = v.toFixed(Math.min(100, Math.max(0, sig - 1 - e)));
  if (s.includes('.')) s = s.replace(/0+$/, '').replace(/\.$/, '');
  return s === '-0' ? '0' : s;
}

/** Parse a number written by num(); null for anything else (empty, NaN, an exponent, a sign alone). */
export function parseNum(s) {
  if (typeof s !== 'string' || !/^-?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  const v = Number(s);
  return Number.isFinite(v) ? v : null;
}

/** Fields joined by '_': tuple(['30re', 215, 22]) is '30re_215_22'. */
export const tuple = (list) => list.map(String).join('_');
/** The fields of a tuple, as strings. */
export const parseTuple = (s) => (s ? String(s).split('_') : []);

/** Tokens joined by '.': tokens(['belts', 'sep01', '~gcrhe']) is 'belts.sep01.~gcrhe'. */
export const tokens = (list) => list.map(String).join('.');
/** The tokens of a list, empty ones dropped. */
export const parseTokens = (s) => (s ? String(s).split('.').filter(Boolean) : []);

/**
 * The query string, without '?', for `pairs` ([key, value] in the order given). Pairs whose value
 * is null, undefined or '' are left out. Throws on a key or value outside the unreserved set, so
 * an encoder cannot write a link that a chat app would cut.
 */
export function writeQuery(pairs) {
  const out = [];
  for (const [k, v] of pairs) {
    if (v === null || v === undefined || v === '') continue;
    const s = String(v);
    if (!isUnreserved(k) || !isUnreserved(s)) throw new Error(`writeQuery: not link-safe: ${k}=${s}`);
    out.push(`${k}=${s}`);
  }
  return out.join('&');
}
