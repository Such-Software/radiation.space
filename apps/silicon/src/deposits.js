import slab from '../../../site/static/silicon-slab.json' with { type: 'json' };
import { attenuation, energies } from '../../particles/src/attenuation.js';
export const provenance = slab.provenance;
export const countText = (n) => n.toLocaleString('en-US');
export const deposits = {
  question: 'How much energy stays?',
  controls: { energyKeV: ['Photon energy', 'keV', 100, energies] },
  calculate({ energyKeV }) {
    const run = slab.runs.find((x) => x.energyKeV === energyKeV);
    const bins = Array(20).fill(0);
    // Rebin the partial spectrum only. Keep the point masses at zero and full energy separate.
    const stride = energyKeV / 20 / run.deposit.binWidthKeV;
    if (!Number.isInteger(stride)) throw new Error('Histogram edges do not align');
    for (const [i, count] of Object.entries(run.deposit.partialHistogram))
      bins[Math.floor(Number(i) / stride)] += count;
    return { run, bins, provenance, expected: attenuation(energyKeV, provenance.thicknessUm).interaction };
  },
  readings({ run, expected }) {
    return [
      ['Incident photons', countText(run.primaries)],
      ['Interacted', countText(run.interactions)],
      ['Simulated fraction', (100 * run.probability).toPrecision(4) + '%'],
      ['Geant4 prediction', (100 * run.model.probability).toPrecision(4) + '%'],
      ['NIST prediction', (100 * expected).toPrecision(4) + '%'],
    ];
  },
  note: 'Select a bar to inspect partial deposits.',
  limits:
    'All percentages describe first interactions per incident photon. We compare a simulated sample with predictions from two sets of cross sections. Zero includes uncollided photons. The bars show partial deposits only.',
  sources: [
    {
      label: 'Livermore physics models',
      url: 'https://geant4.web.cern.ch/documentation/dev/prm_html/PhysicsReferenceManual/electromagnetic/index.html',
    },
    { label: 'NIST · Silicon', url: 'https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z14.html' },
  ],
};
export function plotDeposits(
  { run, bins },
  u,
  { w, h, s, pad, W, c, line, label, thickness, mint, blue, gold, white, muted },
) {
  const { zero, partial, full } = run.deposit;
  const k = Math.min(bins.length - 1, Math.floor(u * bins.length)),
    step = run.energyKeV / bins.length;
  const photons = countText(run.primaries) + ' × ' + run.energyKeV + ' keV';
  label(thickness(300, photons), pad, h * 0.075, muted);
  label(photons, w - pad, h * 0.075, white, 'right');
  let x = pad;
  for (const [i, [name, n, col]] of [
    ['Zero', zero, blue],
    ['Partial', partial, gold],
    ['Full', full, mint],
  ].entries()) {
    const align = ['left', 'center', 'right'][i];
    label(name, pad + (i * W) / 2, h * 0.194, col, align);
    label(countText(n), pad + (i * W) / 2, h * 0.284, white, align, 1.15);
    const width = (n / run.primaries) * W;
    c.fillStyle = col;
    c.fillRect(x, h * 0.36, width, s * 0.43);
    x += width;
  }
  label('Partial deposits', pad, h * 0.48, gold);
  label('Peak ' + countText(Math.max(...bins)), w - pad, h * 0.48, muted, 'right');
  const bw = W / bins.length,
    base = h * 0.82;
  line(pad, base, w - pad, base, muted);
  const peak = Math.max(1, ...bins);
  for (const [i, n] of bins.entries()) {
    const height = (n / peak) * h * 0.25;
    c.fillStyle = i === k ? gold : '#b1854a';
    c.fillRect(pad + i * bw + 1, base - height, bw - 2, height);
  }
  c.strokeStyle = gold;
  c.lineWidth = 1.5;
  c.strokeRect(pad + k * bw, h * 0.55, bw, h * 0.28);
  label(k * step + '–' + (k + 1) * step + ' keV', pad, h * 0.92, gold);
  label(countText(bins[k]) + (bins[k] === 1 ? ' event' : ' events'), w - pad, h * 0.92, white, 'right');
}
