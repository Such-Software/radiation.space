// Load a live-data fixture (written by tools/chart-fixtures.mjs) as columns: { t, fields, col },
// t in UTC ms, col[name] the values with NaN where missing. Converting live rows to arrays is the
// live client's job in the apps; the tests do the same here.
import fs from 'node:fs';

export function loadFixture(name) {
  const doc = JSON.parse(fs.readFileSync(new URL(`fixtures/${name}.json`, import.meta.url), 'utf8'));
  const t = Float64Array.from(doc.rows, (r) => Date.parse(r[0]));
  const col = {};
  doc.fields.forEach((f, i) => {
    col[f.name] = Float64Array.from(doc.rows, (r) => (r[i + 1] == null ? NaN : r[i + 1]));
  });
  return { doc, t, fields: doc.fields, col };
}

/**
 * A real model spectrum as the spectrum explorer will hand it to the chart: protons at the ISS
 * orbit (400 km, 51.6°), φ = 600 MV, Kp 2, AP8/AE8 MIN, with the 2003 Oct 28 SEP event in fluence
 * mode, so SEP is in its own unit group and outside the Total.
 */
export async function fluenceSpectrum() {
  const SR = await import('../../../model/index.js');
  const ORBITS = JSON.parse(
    fs.readFileSync(new URL('../../../data/orbit_data.json', import.meta.url), 'utf8'),
  );
  const res = SR.evaluate({
    where: 'orbit',
    orbit: ORBITS.orbits.find((o) => o.key === 'c_400_51.6'),
    EP: ORBITS.EP,
    EE: ORBITS.EE,
    r_AU: 1,
    phi: 600,
    kp: 2,
    solar: 'min',
    sep: 'sep2003_oct28',
    sepMode: 'fluence',
    sepHours: 24,
    flare: null,
    geoWorst: false,
    openL5: true,
    acr: true,
    trappedCorr: false,
    jovian: true,
    dateMs: Date.parse('2026-11-22T00:00:00Z'),
    solarNeutrons: null,
  });
  const E = res.E;
  const d = res.data.H;
  const ids = Object.keys(d);
  const total = new Float64Array(E.length);
  for (const c of ids) if (c !== 'sep') for (let i = 0; i < E.length; i++) total[i] += d[c][i];
  const LABEL = { gcr: 'GCR', sep: 'SEP', trapped: 'Trapped (AP8/AE8)', secondary: 'Secondary' };
  return {
    title: 'Protons, differential spectrum',
    x: { label: 'kinetic energy (MeV)', domain: [E[0], E.at(-1)] },
    units: {
      rate: { label: 'omni flux (cm⁻² s⁻¹ MeV⁻¹)', csv: 'cm^-2 s^-1 MeV^-1' },
      fluence: { label: 'event fluence (cm⁻² MeV⁻¹)', csv: 'cm^-2 MeV^-1 (event fluence)' },
    },
    series: [
      ...ids.map((c) => ({
        id: c,
        label: LABEL[c] ?? c,
        x: E,
        y: d[c],
        unit: c === 'sep' ? 'fluence' : 'rate',
        width: 2,
      })),
      { id: 'total', label: 'Total', x: E, y: total, unit: 'rate', role: 'total', width: 1 },
    ],
    floor: Math.max(...total) * 1e-12,
    empty: 'None at this location',
  };
}

/** A recording stand-in for a canvas 2D context: every call and property write, in order. */
export function recordingContext({ charWidth = 6.5 } = {}) {
  const calls = [];
  const state = { lineDash: [], stack: [] };
  const props = {};
  const target = {
    calls,
    props,
    measureText: (text) => ({ width: String(text).length * charWidth }),
    setLineDash: (d) => {
      state.lineDash = [...d];
      calls.push(['setLineDash', [...d]]);
    },
    getLineDash: () => [...state.lineDash],
    save: () => {
      state.stack.push({ ...props, lineDash: state.lineDash });
      calls.push(['save']);
    },
    restore: () => {
      const s = state.stack.pop();
      if (s) {
        state.lineDash = s.lineDash;
        delete s.lineDash;
        Object.assign(props, s);
      }
      calls.push(['restore']);
    },
  };
  return new Proxy(target, {
    get(o, k) {
      if (k in o) return o[k];
      if (k in props) return props[k];
      return (...a) => calls.push([k, ...a]);
    },
    set(o, k, v) {
      props[k] = v;
      calls.push(['set', k, v]);
      return true;
    },
  });
}
