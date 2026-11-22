// Number and unit formatting shared by the apps and the chart (apps/shared/chart). One copy, so a
// value reads the same in a tile, a table, a readout and an exported figure.

/**
 * A value in three significant figures: plain between 0.01 and 10⁴, else exponent notation without
 * the "+" (1.23e4, 4.10e-13). Zero prints "0".
 */
export const fmt = (v) => {
  if (!isFinite(v) || v === 0) return '0';
  const a = Math.abs(v);
  if (a >= 1e4 || a < 1e-2) return v.toExponential(2).replace('e+', 'e');
  return v.toPrecision(3);
};

const SUP = '⁻⁰¹²³⁴⁵⁶⁷⁸⁹';

/** An integer exponent in Unicode superscripts: sup(-3) is "⁻³". */
export const sup = (k) =>
  String(k)
    .split('')
    .map((c) => SUP['-0123456789'.indexOf(c)])
    .join('');
