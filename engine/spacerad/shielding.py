"""What the environment becomes inside a spacecraft: fold spacerad spectra through Geant4 response
matrices for an isotropically irradiated spherical aluminum shell (precomputed with
scripts/build_shield_matrices.py; Geant4 11.4.1, QBBC physics list, 0.1 mm production cut).

    from spacerad import shielding
    inside = shielding.fold(res, 5.0)          # Result behind 5 g/cm^2 Al (all secondaries included)
    shielding.dose(inside)                      # charged-particle dose & dose equivalent rates

The output keeps the component labels of the outside field (neutrons produced by GCR protons in the wall
are filed under 'gcr', and so on), and adds species 'pi' (pi+-) and 'mu' (mu+-).

What "inside" means: the mean over the interior of a 50 cm-radius vacuum void. Directions reaching an
interior point crossed the wall at angle theta to its normal (path t/cos theta, track-length weight
cos^2 theta), so for thin walls and steep spectra the interior average is ~0.6-0.8 of the value at the
exact center (where every path is radial), and closer to 1 for penetrating radiation.

Limits (also in res.flags):
  * isotropic incidence on a sphere; directional sources (solar photons) are treated as isotropic;
  * nuclei other than the simulated representatives (He, C, O, Ne, Mg, Si, Fe) use the nearest heavier
    representative with fragment charges shifted by the charge difference (ions Z>14: Si or Fe);
  * protons below 1 MeV, electrons below 10 keV and photons below 1 keV are taken to be stopped;
  * thicknesses between the simulated ones (0.3, 1, 3, 10, 30, 60, 100 g/cm^2) are log-log interpolated;
    outside that range the nearest simulated thickness is used (flagged);
  * dose(): charged particles as a point dose (fluence x stopping power); neutrons and photons as the
    mean dose in a 15 cm water sphere (Geant4 coefficients). These are two different target definitions, both
    reported separately.
"""
import glob
import os
import numpy as np

from .core import ALL_COMPONENTS, Result
from .constants import ELEMENTS

DATA_DIR = os.path.join(os.path.dirname(__file__), 'data', 'shield')
REPS = {'H': 'p', 'He': 'He', 'C': 'C', 'O': 'O', 'Ne': 'Ne', 'Mg': 'Mg', 'Si': 'Si', 'Fe': 'Fe'}
REP_Z = {'p': 1, 'He': 2, 'C': 6, 'O': 8, 'Ne': 10, 'Mg': 12, 'Si': 14, 'Fe': 26}
LEPTON_PHOTON = {'gamma': 'gamma', 'n': 'n', 'e-': 'e-', 'e+': 'e-'}   # e+ incident: e- matrix
_CACHE = {}


def available(material='Al'):
    """Areal thicknesses (g/cm^2, ascending) for which response matrices of `material` are bundled."""
    out = []
    for f in glob.glob(os.path.join(DATA_DIR, '%s_*gcm2.npz' % material)):
        try:
            out.append(float(os.path.basename(f)[len(material) + 1:-8]))
        except ValueError:
            pass
    return sorted(out)


MIN_HITS_FRAGMENT = 3


def _load(t, material='Al'):
    """Matrices for one thickness. Nuclear-fragment rows (output Z>=3) built from fewer than
    MIN_HITS_FRAGMENT Monte Carlo hits are zeroed: they are single rare events (target recoils,
    deep fragmentation) whose weight is dominated by sampling noise."""
    key = (material, t)
    if key not in _CACHE:
        d = np.load(os.path.join(DATA_DIR, '%s_%ggcm2.npz' % (material, t)))
        out = {k: d[k] for k in d.files}
        for k in list(out):
            if k.endswith('|R'):
                sp = k[:-2]
                R = out[k].astype(float)
                hits = out[sp + '|hits'].sum(axis=2)          # (n_inc, n_cat)
                mask = hits < MIN_HITS_FRAGMENT
                mask[:, :8] = False                           # gamma, n, e+-, pi, mu, H, He kept
                R[mask] = 0.0
                out[k] = R
        _CACHE[key] = out
    return _CACHE[key]


def rep_for(sp):
    """Incident matrix and charge shift used for species `sp`."""
    if sp in LEPTON_PHOTON:
        return LEPTON_PHOTON[sp], 0
    if sp in REPS:
        return REPS[sp], 0
    Z = ELEMENTS.index(sp) + 1
    if Z <= 14:
        rep = min((r for r in REP_Z if REP_Z[r] >= Z), key=lambda r: REP_Z[r])
    else:
        rep = 'Si' if Z <= 20 else 'Fe'
    return rep, Z - REP_Z[rep]


def _bin_weights(res, sp, comp, inc, nsub=8):
    """Incident-bin weights for the fold. Each matrix row is the response averaged over its bin
    (log-uniform sampling), i.e. roughly the response at the bin's log-center. Weighting rows by the
    plain bin integral of a steep spectrum misplaces the flux inside the bin (it sits near the low edge),
    which matters where the response changes quickly, e.g. at the range threshold of a thin wall. So the
    flux in 8 sub-bins per bin is shared between the two bracketing bin centers, log-linearly."""
    lin = np.log(inc)
    fine = np.exp(np.concatenate([np.linspace(lin[i], lin[i + 1], nsub + 1)[:-1] for i in range(len(inc) - 1)]
                                 + [[lin[-1]]]))
    b = np.nan_to_num(res.binned(fine, sp, comp), nan=0.0)
    xs = 0.5 * (np.log(fine[:-1]) + np.log(fine[1:]))
    lc = 0.5 * (lin[:-1] + lin[1:])
    B = np.zeros(len(inc) - 1)
    k = np.clip(np.searchsorted(lc, xs) - 1, 0, len(lc) - 2)
    w = np.clip((xs - lc[k]) / (lc[k + 1] - lc[k]), 0.0, 1.0)
    np.add.at(B, k, b * (1 - w))
    np.add.at(B, k + 1, b * w)
    return B


def _fold_one(res, t, material='Al'):
    """Fold a Result through the matrices of one simulated thickness. Returns ({(species, component):
    spectrum on the output bins}, output bin edges)."""
    d = _load(t, material)
    cats = [str(c) for c in d['out_cats']]
    oe = d['out_edges']
    out = {}                      # (out_species, component) -> spectrum on out bins
    for sp in res.species():
        if sp in ('pi', 'mu'):        # no matrix: the few that leave the lunar ground stop here
            continue
        rep, dz = rep_for(sp)
        if rep + '|R' not in d:
            continue
        R, inc = d[rep + '|R'].astype(float), d[rep + '|edges']
        for comp in res.components(sp):
            b = _bin_weights(res, sp, comp, inc)            # cm^-2 s^-1 per incident bin
            if not np.any(b > 0):
                continue
            F = np.einsum('i,icj->cj', b, R)
            for k, c in enumerate(cats):
                if not np.any(F[k] > 0):
                    continue
                oc = c
                if dz and k >= 6 + 2:                     # nuclear fragments Z'>=3: shift charge
                    Zp = min(max(k - 5 + dz, 2), 28)
                    oc = ELEMENTS[Zp - 1]
                key = (oc, comp)
                out[key] = out.get(key, 0.0) + F[k]
    return out, oe


def mc_error(res, t, material='Al'):
    """Monte Carlo error of the charged-particle dose equivalent of `res` behind one simulated
    thickness `t`: {category: (mSv_day, sigma_mSv_day)} for H and He inside, and 'total' for
    their sum. Each matrix cell built from h hits carries a relative error 1/sqrt(h), and the cells
    are independent, so the variance of the folded dose is the sum of (cell dose)^2 / h. Slow
    secondary helium has a stopping power and a quality factor hundreds of times those of the fast
    particles around it, so a few hits can carry a large share of the dose equivalent; this is the
    number that says whether they do. The value is the direct sum over the matrix cells (no
    interpolation onto the energy grid), so it differs a little from dose(fold(res, t))."""
    d = _load(float(t), material)
    cats = [str(c) for c in d['out_cats']]
    oe = d['out_edges']
    Ec, dE = np.sqrt(oe[:-1] * oe[1:]), np.diff(oe)
    st = _stopping()
    out = {}
    for name in ('H', 'He'):
        k = cats.index(name)
        S = np.exp(np.interp(np.log(Ec), np.log(st['E']), np.log(np.maximum(st['G4_WATER|' + name], 1e-30))))
        w = dE * S * quality_icrp60(S * 0.1) * (Ec >= 1e-3) * 1.602176634e-10 * 86400e3
        tot = var = 0.0
        for sp in res.species():
            rep, _ = rep_for(sp)
            if rep + '|R' not in d:
                continue
            R, h = d[rep + '|R'].astype(float)[:, k, :], d[rep + '|hits'].astype(float)[:, k, :]
            for comp in res.components(sp):
                x = _bin_weights(res, sp, comp, d[rep + '|edges'])[:, None] * R * w
                tot += x.sum()
                var += np.where(h > 0, x ** 2 / np.maximum(h, 1), 0.0).sum()
        out[name] = (float(tot), float(np.sqrt(var)))
    out['total'] = (out['H'][0] + out['He'][0], float(np.hypot(out['H'][1], out['He'][1])))
    return out


def _to_grid(F, oe, E):
    """Put a spectrum on the matrix output bins (edges oe) onto the energy grid E.

    Between the centers of two adjacent populated bins the spectrum is interpolated log-log. A
    populated bin next to an empty one keeps its own value out to that edge, and an empty bin stays
    empty. Interpolating across empty bins instead would fill them with flux that the Monte Carlo
    never scored: for the sparse spectra of rare fragments behind thick walls that multiplied the
    integral by up to 30 (found on 2026-12-11, when the 60 and 100 g/cm2 tables were rerun)."""
    m = F > 0
    if not m.any():
        return np.zeros_like(E)
    n = len(F)
    lc = 0.5 * (np.log(oe[:-1]) + np.log(oe[1:]))
    lF = np.log(np.where(m, F, 1.0))
    x = np.log(E)
    j = np.clip(np.searchsorted(oe, E, side='right') - 1, 0, n - 1)        # the bin holding each grid point
    nb = np.clip(j + np.where(x >= lc[j], 1, -1), 0, n - 1)               # its neighbor on the same side
    joined = m[nb] & (nb != j)
    f = np.where(joined, (x - lc[j]) / np.where(joined, lc[nb] - lc[j], 1.0), 0.0)
    v = np.exp(lF[j] + f * (lF[nb] - lF[j]))
    return np.where(m[j] & (E >= oe[0]) & (E <= oe[-1]), v, 0.0)


def fold(res, thickness_gcm2, material='Al'):
    """Spectra inside a spherical `material` shell of the given areal thickness."""
    ts = available(material)
    if not ts:
        raise RuntimeError('No response matrices in %s; run scripts/build_shield_matrices.py' % DATA_DIR)
    t = float(thickness_gcm2)
    E = res.E
    out = Result(E, dict(res.meta))
    out.flags = list(res.flags)
    if t <= 0:
        for sp in res.species():
            for c in res.components(sp):
                out.add(sp, c, res.data[sp][c].copy())
        return out
    if t >= ts[-1]:
        pairs = [(ts[-1], 1.0)]
        if t > ts[-1] * 1.01:
            out.flags.append('Shield thickness beyond the largest simulated (%g g/cm2): using %g.' % (t, ts[-1]))
    elif t < ts[0] * 0.99:
        pairs = [(ts[0], 1.0)]
        out.flags.append('Shield thickness below the thinnest simulated (%g g/cm2): using %g g/cm2 '
                         '(a thinner wall passes more low-energy particles).' % (t, ts[0]))
    else:
        hi = min(x for x in ts if x >= t * 0.99); lo = max(x for x in ts if x <= t * 1.01)
        w = 0.0 if hi == lo else np.log(t / lo) / np.log(hi / lo)
        pairs = [(lo, 1 - w), (hi, w)] if hi != lo else [(lo, 1.0)]
    folded = {}
    for tt, w in pairs:
        if tt == 0.0:
            spec = {(sp, c): res.data[sp][c] for sp in res.species() for c in res.components(sp)}
        else:
            F, oe = _fold_one(res, tt, material)
            spec = {k: _to_grid(v, oe, E) for k, v in F.items()}
        folded[tt] = spec
    # Fixed order (species, then the canonical component order): the order in which components are
    # added sets the order in which Result.total() sums them, and so the last bits of every total.
    keys = sorted(set().union(*[set(s) for s in folded.values()]),
                  key=lambda k: (k[0], ALL_COMPONENTS.index(k[1]) if k[1] in ALL_COMPONENTS else len(ALL_COMPONENTS), k[1]))
    log_interp = all(tt > 0 for tt, _ in pairs) and len(pairs) == 2
    for k in keys:
        if log_interp:
            a = folded[pairs[0][0]].get(k, np.zeros_like(E)); b = folded[pairs[1][0]].get(k, np.zeros_like(E))
            w = pairs[1][1]
            both = (a > 0) & (b > 0)
            v = np.where(both, np.exp((1 - w) * np.log(np.where(both, a, 1)) + w * np.log(np.where(both, b, 1))),
                         (1 - w) * a + w * b)
        else:
            v = sum(wt * folded[tt].get(k, np.zeros_like(E)) for tt, wt in pairs)
        out.add(k[0], k[1], v)
    out.meta['shield'] = '%g g/cm2 %s sphere (Geant4 QBBC response matrices)' % (t, material)
    out.flags.append('Shielded spectra keep the component name of the outside population that produced them '
                     '(e.g. gcr neutrons are made in the wall by GCR).')
    out.flags.append('Shielded spectra: isotropic incidence on a spherical %s shell; directional sources '
                     '(Sun) treated as isotropic. Nuclei without their own matrix use the nearest simulated '
                     'heavier ion with shifted fragment charges.' % material)
    if 'gamma' in res.data and 'solar' in res.data['gamma']:
        out.flags.append('Solar soft X-rays below 1 keV are dropped (absorbed in any wall).')
    return out


# ---------------------------------------------------------------- dose from fluence
_STERN = {  # Sternheimer (1984) density-effect parameters: I (eV), Z/A, -C, X0, X1, a, m
    'Si': (173.0, 0.49848, 4.4355, 0.2015, 2.8716, 0.14921, 3.2546),
    'water': (75.0, 0.55508, 3.5017, 0.2400, 2.8004, 0.09116, 3.4773)}


def electron_collision_sp(E, target='water', positron=False):
    """ICRU 37 collision stopping power for e-/e+ (MeV cm^2/g)."""
    I, ZA, C, X0, X1, a, m = _STERN[target]
    me = 0.51099895
    tau = np.asarray(E, float) / me
    g = tau + 1
    b2 = 1 - 1 / g ** 2
    X = np.log10(np.sqrt(b2) * g)
    delta = np.where(X >= X1, 4.6052 * X - C,
                     np.where(X >= X0, 4.6052 * X - C + a * np.clip(X1 - X, 0, None) ** m, 0.0))
    if positron:
        F = 2 * np.log(2) - b2 / 12 * (23 + 14 / (tau + 2) + 10 / (tau + 2) ** 2 + 4 / (tau + 2) ** 3)
    else:
        F = 1 - b2 + (tau ** 2 / 8 - (2 * tau + 1) * np.log(2)) / (tau + 1) ** 2
    Ime = I * 1e-6 / me
    S = 0.153537 * ZA / b2 * (np.log(tau ** 2 * (tau + 2) / (2 * Ime ** 2)) + F - delta)
    return np.maximum(S, 0.0)


def _stopping():
    """Stopping-power tables (MeV cm^2/g) on the grid st['E'] (MeV/n), keyed 'G4_WATER|H' etc."""
    if 'stop' not in _CACHE:
        d = np.load(os.path.join(DATA_DIR, 'stopping.npz'))
        st = {k: d[k] for k in d.files}
        # Nuclei: proton stopping power (Geant4) times the Barkas effective charge squared,
        # Z_eff = Z [1 - exp(-125 beta Z^-2/3)]. (G4EmCalculator ion values from these bindings are
        # corrupted for some ions after earlier queries, e.g. He and Ar-Ca in water; where they are
        # sane they agree with this to ~2-5 % above 1 MeV/n.)
        from .constants import M_P
        E = st['E']
        g = 1 + E / M_P
        beta = np.sqrt(1 - 1 / g ** 2)
        for Z, el in enumerate(ELEMENTS, start=1):
            if Z == 1:
                continue
            zeff2 = (Z * (1 - np.exp(-125 * beta * Z ** (-2.0 / 3.0)))) ** 2
            for m in ('G4_WATER', 'G4_Si'):
                st['%s|%s' % (m, el)] = st[m + '|H'] * zeff2
        _CACHE['stop'] = st
    return _CACHE['stop']


def quality_icrp60(L_keV_um):
    """ICRP Publication 60 quality factor Q(L) for unrestricted LET in water, L in keV/um."""
    L = np.asarray(L_keV_um, float)
    return np.where(L < 10, 1.0, np.where(L <= 100, 0.32 * L - 2.2, 300 / np.sqrt(np.maximum(L, 1e-9))))


def _neutral():
    """Neutron and photon dose coefficients (neutral_dose.npz), or None if the file is absent."""
    if 'neutral' not in _CACHE:
        f = os.path.join(DATA_DIR, 'neutral_dose.npz')
        _CACHE['neutral'] = {k: v for k, v in np.load(f).items()} if os.path.exists(f) else None
    return _CACHE['neutral']


KNOCK_ON_CUT = 0.43   # MeV


def knock_on_loss(sp, E, target='water', cut=KNOCK_ON_CUT):
    """Energy an ion, pion or muon gives per g/cm^2 to electrons it knocks on above `cut` (MeV cm^2/g).

    The stopping power already holds this energy. Behind a wall the same electrons arrive from the wall
    and are in the folded electron spectrum, so dose() takes this amount off the electron dose. The
    cut is the energy above which the wall tables carry knock-on electrons: with 0.43 MeV this formula
    gives the tables' electron dose behind 1 and 3 g/cm^2 for ions of 0.2 to 2 GeV per nucleon within
    about 15 %. E in MeV (per nucleon for nuclei)."""
    from .constants import ELEMENTS, MASS_NUMBER, M_E, M_P, M_U
    if sp in ('pi', 'mu'):
        Z, m, M = 1, (139.570 if sp == 'pi' else 105.658), None
    elif sp in ELEMENTS:
        Z = ELEMENTS.index(sp) + 1
        m = M_P if Z == 1 else M_U
        M = m * MASS_NUMBER.get(Z, 2 * Z)
    else:
        return np.zeros_like(E)
    M = m if M is None else M
    g = 1 + E / m
    b2 = 1 - 1 / g ** 2
    T = np.maximum(2 * M_E * b2 * g * g / (1 + 2 * g * M_E / M + (M_E / M) ** 2), cut)
    za = 0.55508 if target == 'water' else 0.49848
    return 0.5 * 0.307075 * za * Z * Z / np.maximum(b2, 1e-12) * (np.log(T / cut) - b2 * (1 - cut / T))


def dose(res, target='water', Emin_e=0.01, neutrals=True):
    """Dose-rate estimate from a (usually shielded) Result.

    Charged particles: point dose in a small `target` ('water' or 'Si'), fluence x stopping power, with
    ICRP 60 Q(L) from the water LET.  Neutrons and photons (neutrals=True, water only): mean dose and
    dose equivalent in a 15 cm-radius water sphere per unit fluence, from Geant4
    (scripts/build_neutral_dose.py). This includes capture gammas and recoils, but cannot exceed the
    energy carried in, unlike a thin-target kerma.
    Behind a wall (a result of fold()) the electron dose is reduced by the energy the ions hand to
    knock-on electrons, which their stopping power already counts (knock_on_loss), down to zero at most.
    Returns dict(total_Gy_s, total_Sv_s, charged_Gy_s, neutral_Gy_s, by_species={sp: (Gy_s, Sv_s)},
    mGy_day, mSv_day, Q)."""
    st = _stopping()
    E = res.E
    key = 'G4_WATER' if target == 'water' else 'G4_Si'
    Est = st['E']
    by = {}
    tot_D = tot_H = 0.0
    knock = 0.0
    shielded = bool(res.meta.get('shield'))
    for sp in res.species():
        if sp in ('gamma', 'n'):
            continue
        F = res.total(sp)
        if not np.any(F > 0):
            continue
        if sp in ('e-', 'e+'):
            m = E >= Emin_e
            S = electron_collision_sp(E, 'Si' if target == 'Si' else 'water', sp == 'e+')
            Sw = electron_collision_sp(E, 'water', sp == 'e+')
        else:
            cat = sp
            if (key + '|' + cat) not in st:
                continue
            m = E >= 1e-3
            S = np.exp(np.interp(np.log(E), np.log(Est), np.log(np.maximum(st[key + '|' + cat], 1e-30))))
            Sw = np.exp(np.interp(np.log(E), np.log(Est), np.log(np.maximum(st['G4_WATER|' + cat], 1e-30))))
        # nuclei: flux per MeV/n times the ion's stopping power at that MeV/n
        integrand = F * S * m
        D = np.trapezoid(integrand, E) * 1.602176634e-10
        Q = quality_icrp60(Sw * 0.1)
        H = np.trapezoid(integrand * Q, E) * 1.602176634e-10
        by[sp] = (D, H)
        tot_D += D; tot_H += H
        if shielded and sp not in ('e-', 'e+'):
            knock += np.trapezoid(F * knock_on_loss(sp, E, target) * m, E) * 1.602176634e-10
    if knock > 0 and 'e-' in by:
        cut = min(knock, by['e-'][0])
        by['e-'] = (by['e-'][0] - cut, by['e-'][1] - cut)
        tot_D -= cut; tot_H -= cut
    charged = tot_D
    nd = _neutral() if (neutrals and target == 'water') else None
    if nd is not None:
        for sp in ('n', 'gamma'):
            if sp not in res.data or (sp + '|edges') not in nd:
                continue
            b = res.binned(nd[sp + '|edges'], sp)
            D = float(np.sum(b * nd[sp + '|D'])) * 1e-12
            H = float(np.sum(b * nd[sp + '|H'])) * 1e-12
            by[sp] = (D, H)
            tot_D += D; tot_H += H
    day = 86400 * 1e3
    return dict(total_Gy_s=tot_D, total_Sv_s=tot_H, charged_Gy_s=charged, neutral_Gy_s=tot_D - charged,
                by_species=by, mGy_day=tot_D * day, mSv_day=tot_H * day,
                Q=(tot_H / tot_D if tot_D > 0 else float('nan')), target=target,
                neutrals_included=nd is not None)
