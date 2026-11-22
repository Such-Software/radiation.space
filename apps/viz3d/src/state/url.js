/**
 * The address the explorer opened with, decoded once at boot. Nothing else reads the query.
 *
 * Every address today is a legacy one (state/legacy.js). Codec v2 (architecture 4.3, task T10)
 * dispatches here on `v=2` and returns the same shape.
 */
import { decodeLegacy } from './legacy.js';

/**
 * @param {URLSearchParams} searchParams
 * @param {number} [now]  the wall clock, for a link without a time
 * @returns {{ version: number, state: object, boot: object, dev: object }}
 */
export function decode(searchParams, now = Date.now()) {
  return decodeLegacy(searchParams, now);
}
