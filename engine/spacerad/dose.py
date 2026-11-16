"""Dose-depth behind aluminum shielding with SHIELDOSE-2 (Seltzer 1994, NIST IR 5477) via IRBEM.

Uses the result's electron (all components), trapped-proton and untrapped-proton (GCR+SEP+
secondary) omnidirectional spectra.  Heavy ions, neutrons and photons are NOT included, so
deep-shielding GCR dose is underestimated (heavy ions contribute roughly half of free-space GCR
absorbed dose).  SHIELDOSE-2 energy domains: electrons 0.01-10 MeV, protons 0.01-10 GeV.
Returns dose rate in rad(material)/s for three geometries:
  [0] semi-infinite Al slab, [1] finite Al slab (both sides), [2] center of solid Al sphere.
"""
import numpy as np

DETECTORS = {'Al': 1, 'graphite': 2, 'Si': 3, 'air': 4, 'bone': 5, 'CaF2': 6, 'GaAs': 7,
             'LiF': 8, 'SiO2': 9, 'tissue': 10, 'water': 11}


def dose_depth(res, depths_mm=None, detector='Si', nucmeth=1):
    """SHIELDOSE-2 dose behind aluminum for the spectra of a Result.

    depths_mm: aluminum depths in mm (default 30 values, 0.01-100 mm); detector: a key of DETECTORS.
    Returns a dict of arrays in rad(detector)/s with shape (n_depth, 3), the last axis being the
    three geometries of the module docstring: 'electron', 'brems', 'proton_trapped',
    'proton_untrapped', 'total', plus 'depth_mm'.  For a Result in SEP fluence mode the values are
    event totals in rad.
    """
    from spacepy.irbempy import Shieldose2
    depths_mm = np.logspace(-2, 2, 30) if depths_mm is None else np.asarray(depths_mm, float)
    sd = Shieldose2()
    sd.set_shielding(depths=depths_mm, units='mm')
    E = res.E
    def clip(F, lo, hi, n=80):
        Eg = np.logspace(np.log10(lo), np.log10(hi), n)
        return Eg, np.maximum(np.interp(np.log(Eg), np.log(E), np.maximum(F, 0.0)), 1e-30)
    eE, eF = clip(res.total('e-'), 0.01, 10.0)
    sd.set_flux(eF, eE, 'e')
    ptr = res.data.get('H', {}).get('trapped', np.zeros_like(E))
    pun = sum(v for c, v in res.data.get('H', {}).items() if c in ('gcr', 'sep', 'secondary')) if 'H' in res.data else np.zeros_like(E)
    pE, pF = clip(ptr, 0.01, 10000.0)
    sd.set_flux(pF, pE, 'p_tr')
    uE, uF = clip(pun, 0.01, 10000.0)
    sd.set_flux(uF, uE, 'p_un')
    sd.get_dose(detector=DETECTORS[detector], nucmeth=nucmeth)
    r = sd.results
    return dict(depth_mm=depths_mm,
                electron=np.asarray(r['dose_electron']), brems=np.asarray(r['dose_bremsstrahlung']),
                proton_trapped=np.asarray(r['dose_proton_trapped']),
                proton_untrapped=np.asarray(r['dose_proton_untrapped']),
                total=np.asarray(r['dose_total']))
