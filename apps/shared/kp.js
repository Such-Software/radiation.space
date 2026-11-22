/**
 * The planetary Kp index as it is published: in thirds, written 0, 0+, 1-, 1, 1+, ... 9-, 9. NOAA
 * SWPC's feed gives the decimal value (5.33 for 5+, 4.67 for 5-), and a number such as "Kp 5.3"
 * reads as a precision the index does not have. Share text and the conditions strip use kpText.
 */

/** The value in thirds, rounded: 5.33 is 16, 4.67 is 14; null when not a finite number. */
export function kpThirds(kp) {
  return typeof kp === 'number' && Number.isFinite(kp) ? Math.round(kp * 3) : null;
}

/** Kp as published: kpText(5.33) is '5+', kpText(4.67) is '5-', kpText(5) is '5'; '–' when unknown. */
export function kpText(kp) {
  const t = kpThirds(kp);
  if (t === null) return '–';
  const n = Math.round(t / 3),
    r = t - 3 * n;
  return `${n}${r > 0 ? '+' : r < 0 ? '-' : ''}`;
}
