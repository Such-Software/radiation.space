// Number and unit formatting shared by the apps and the chart (apps/shared/chart). One copy, so a
// value reads the same in a tile, a table, a readout and an exported figure.

/**
 * A value in three significant figures: plain from 0.01 up to about 1000, else exponent notation
 * without the "+" (1.23e3, 1.23e4, 4.10e-13). Zero prints "0"; a missing or non-finite value prints
 * "–", so it is not mistaken for a zero.
 */
export const fmt = (v) => {
  if (v == null || !Number.isFinite(v)) return '–';
  if (v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e4 || a < 1e-2) return v.toExponential(2).replace('e+', 'e');
  // toPrecision switches to exponent notation itself from 999.5 up; drop its "+" too
  return v.toPrecision(3).replace('e+', 'e');
};

const SUP = '⁻⁰¹²³⁴⁵⁶⁷⁸⁹';
const PLAIN = '-0123456789';

/** An integer exponent in Unicode superscripts: sup(-3) is "⁻³". */
export const sup = (k) =>
  String(k)
    .split('')
    .map((c) => SUP[PLAIN.indexOf(c)])
    .join('');

/** A power of ten as text: decade(-3) is "10⁻³". */
export const decade = (k) => '10' + sup(k);

/**
 * A unit written with plain exponents ("cm-2 s-1 sr-1", "cm^-2 MeV^-1", "W m-2") in superscripts
 * ("cm⁻² s⁻¹ sr⁻¹"). Only an exponent that follows a letter or a closing parenthesis changes.
 */
export const supUnits = (unit) =>
  String(unit).replace(/([A-Za-zµ)])\^?(-?\d+)(?![\d.])/g, (_, a, e) => a + sup(e));

/** A unit with superscript exponents in ASCII, for CSV headers: "cm⁻² s⁻¹" is "cm^-2 s^-1". */
export const asciiUnits = (unit) =>
  String(unit).replace(
    /[⁻⁰¹²³⁴⁵⁶⁷⁸⁹]+/g,
    (e) =>
      '^' +
      e
        .split('')
        .map((c) => PLAIN[SUP.indexOf(c)])
        .join(''),
  );

const pad2 = (n) => String(n).padStart(2, '0');

/** UTC clock time of a time in ms: "14:25". */
export const hhmm = (ms) => {
  const d = new Date(ms);
  return pad2(d.getUTCHours()) + ':' + pad2(d.getUTCMinutes());
};

/** UTC date of a time in ms: "2026-11-22". */
export const ymd = (ms) => new Date(ms).toISOString().slice(0, 10);

/** UTC date and time of a time in ms, to the minute: "2026-11-22 14:25 UTC". */
export const utc = (ms) => ymd(ms) + ' ' + hhmm(ms) + ' UTC';
