"""Spacecraft shielding: the Geant4 response-matrix fold and the dose estimate."""
import numpy as np
import pytest

from spacerad import Conditions, gcr, interplanetary, shielding
from spacerad.constants import ELEMENTS, MASS_NUMBER

THICKNESSES = [0.3, 1.0, 3.0, 10.0, 30.0]       # g/cm^2 of aluminum, up to a heavy spacecraft wall
THICK = [60.0, 100.0]                           # station interiors and storm shelters


@pytest.fixture(scope='module')
def gcr_1AU(date):
    return interplanetary(1.0, Conditions(date=date, phi_MV=450, components=('gcr',)))


@pytest.fixture(scope='module')
def folded(gcr_1AU):
    return {t: shielding.fold(gcr_1AU, t) for t in THICKNESSES}


def kinetic_energy_flux(res, Emin=1.0):
    """Kinetic energy carried by all species above Emin (MeV per nucleon for nuclei), MeV cm^-2 s^-1."""
    total, m = 0.0, res.E >= Emin
    for sp in res.species():
        A = MASS_NUMBER[ELEMENTS.index(sp) + 1] if sp in ELEMENTS else 1
        total += A * np.trapezoid((res.total(sp) * res.E)[m], res.E[m])
    return total


def test_the_simulated_thicknesses_are_bundled():
    available = shielding.available()
    assert set(THICKNESSES + THICK) <= set(available)
    assert available == sorted(available)


def test_zero_thickness_is_the_identity(gcr_1AU):
    out = shielding.fold(gcr_1AU, 0.0)
    for sp in gcr_1AU.species():
        assert np.array_equal(out.total(sp), gcr_1AU.total(sp))


def test_a_wall_cannot_create_energy(gcr_1AU, folded):
    """The kinetic energy flux inside stays at or below the incident one. Monte Carlo noise and the
    matrix binning allow a few percent; a thin wall is nearly transparent to cosmic rays."""
    incident = kinetic_energy_flux(gcr_1AU)
    ratio = np.array([kinetic_energy_flux(folded[t]) / incident for t in THICKNESSES])
    assert np.all(ratio < 1.05)
    assert np.all(ratio > 0.80)
    assert ratio[0] == pytest.approx(1.0, abs=0.05)
    assert ratio[-1] < ratio[0]


def test_a_thin_wall_barely_changes_penetrating_protons(gcr_1AU, folded):
    assert folded[0.3].integral('H', 10) == pytest.approx(gcr_1AU.integral('H', 10), rel=0.05)


def test_heavy_ions_fragment_and_neutrons_build_up_with_depth(folded):
    iron = [folded[t].integral('Fe', 10) for t in THICKNESSES]
    neutrons = [folded[t].integral('n', 1) for t in THICKNESSES]
    assert np.all(np.diff(iron) < 0)
    assert np.all(np.diff(neutrons) > 0)
    assert iron[-1] < 0.2 * iron[0]


def test_the_wall_makes_secondaries_absent_outside(gcr_1AU, folded):
    assert 'n' not in gcr_1AU.species() and 'pi' not in gcr_1AU.species()
    inside = folded[10.0]
    assert {'n', 'gamma', 'pi', 'mu', 'e+'} <= set(inside.species())
    # secondaries keep the component name of the population that made them
    assert inside.components('n') == ['gcr']
    assert any('component name' in f for f in inside.flags)


def test_intermediate_thickness_lies_between_its_neighbors(gcr_1AU, folded):
    mid = shielding.fold(gcr_1AU, 5.0)
    for sp, Emin in (('H', 10), ('Fe', 10), ('n', 1)):
        a, b = folded[3.0].integral(sp, Emin), folded[10.0].integral(sp, Emin)
        assert min(a, b) <= mid.integral(sp, Emin) <= max(a, b)


def test_thickness_outside_the_simulated_range_uses_the_nearest_and_says_so(gcr_1AU, folded):
    thinnest, thickest = shielding.available()[0], shielding.available()[-1]
    thick = shielding.fold(gcr_1AU, 2 * thickest)
    thin = shielding.fold(gcr_1AU, thinnest / 3)
    assert thick.integral('H', 10) == pytest.approx(shielding.fold(gcr_1AU, thickest).integral('H', 10))
    assert thin.integral('H', 10) == pytest.approx(shielding.fold(gcr_1AU, thinnest).integral('H', 10))
    assert any('beyond the largest' in f for f in thick.flags)
    assert any('below the thinnest' in f for f in thin.flags)


@pytest.mark.parametrize('species, rep, shift', [('H', 'p', 0), ('Fe', 'Fe', 0), ('N', 'O', -1), ('Ca', 'Si', 6),
                                                 ('Ni', 'Fe', 2), ('e+', 'e-', 0), ('gamma', 'gamma', 0)])
def test_species_without_a_matrix_borrow_the_nearest_simulated_one(species, rep, shift):
    assert shielding.rep_for(species) == (rep, shift)


def test_dose_bookkeeping_is_consistent(folded):
    d = shielding.dose(folded[10.0], 'water')
    assert d['total_Gy_s'] == pytest.approx(d['charged_Gy_s'] + d['neutral_Gy_s'])
    assert d['total_Gy_s'] == pytest.approx(sum(v[0] for v in d['by_species'].values()))
    assert d['total_Sv_s'] == pytest.approx(sum(v[1] for v in d['by_species'].values()))
    assert d['mGy_day'] == pytest.approx(d['total_Gy_s'] * 86400e3)
    assert d['Q'] == pytest.approx(d['mSv_day'] / d['mGy_day']) and d['Q'] >= 1.0
    assert all(h >= g * (1 - 1e-12) for g, h in d['by_species'].values())       # Q >= 1 for every species
    assert d['neutrals_included'] and d['neutral_Gy_s'] > 0
    assert not shielding.dose(folded[10.0], 'Si')['neutrals_included']          # silicon: charged particles only


def test_mean_quality_factor_falls_as_heavy_ions_fragment(folded):
    Q = [shielding.dose(folded[t], 'water')['Q'] for t in THICKNESSES]
    assert np.all(np.diff(Q) < 0)


def test_dose_behind_thick_walls_is_not_monte_carlo_noise(gcr_1AU, folded):
    """Past 30 g/cm^2 the dose equivalent of cosmic rays levels off: fragmentation has removed the
    heavy ions and neutrons build up. Before the proton and helium matrices were rerun with ten
    times the primaries (2026-12-11), a handful of single-hit helium recoils put the 100 g/cm^2 value
    50 % above the 60 g/cm^2 one, with a statistical error of 0.5 mSv/day on 2.0."""
    at30 = shielding.dose(folded[30.0], 'water')['mSv_day']
    for t in THICK:
        H = shielding.dose(shielding.fold(gcr_1AU, t), 'water')['mSv_day']
        assert 0.8 * at30 < H < 1.25 * at30
    for t in THICKNESSES + THICK:
        H = shielding.dose(shielding.fold(gcr_1AU, t), 'water')['mSv_day']
        recoil, sigma = shielding.mc_error(gcr_1AU, t)['total']
        assert 0 < recoil < H
        assert sigma < 0.03 * H


def test_regridding_leaves_empty_bins_empty():
    """A sparse spectrum (a rare fragment: a few populated bins with gaps between) keeps its integral
    on the energy grid. Interpolating across the gaps used to multiply it several times over."""
    oe = np.logspace(0, 3, 31)
    E = np.logspace(-1, 4, 501)
    F = np.zeros(30)
    F[[4, 5, 11, 20]] = [2.0, 1.0, 0.5, 0.01]
    g = shielding._to_grid(F, oe, E)
    assert np.trapezoid(g, E) == pytest.approx(np.sum(F * np.diff(oe)), rel=0.08)
    for j in np.nonzero(F == 0)[0]:
        inside = (E > oe[j]) & (E < oe[j + 1])
        assert np.all(g[inside] == 0)
    assert np.all(g[(E < oe[4]) | (E > oe[21])] == 0)
    # a fully populated smooth spectrum is still interpolated log-log between bin centers
    Ec = np.sqrt(oe[:-1] * oe[1:])
    smooth = shielding._to_grid(Ec ** -2.0, oe, E)
    m = (E > Ec[0]) & (E < Ec[-1])
    assert smooth[m] == pytest.approx(E[m] ** -2.0, rel=1e-9)


def test_cruise_dose_agrees_with_msl_rad(date):
    """MSL/RAD, cruise to Mars, Dec 2011 to Jul 2012 (Zeitlin et al. 2013; Guo et al. 2015): silicon
    0.332 +- 0.023 mGy/day, plastic 0.461 +- 0.092 mGy/day, 1.84 +- 0.33 mSv/day, behind a broad
    shielding distribution mostly below 10-20 g/cm^2. We ask for agreement within 30 % at 10 g/cm^2."""
    phi = float(np.mean([gcr.phi_for_date(y) for y in np.linspace(2011.92, 2012.55, 20)]))
    inside = shielding.fold(interplanetary(1.2, Conditions(date=date, phi_MV=phi)), 10.0)
    water, silicon = shielding.dose(inside, 'water'), shielding.dose(inside, 'Si')
    assert silicon['mGy_day'] == pytest.approx(0.332, rel=0.30)
    assert water['mGy_day'] == pytest.approx(0.461, rel=0.30)
    assert water['mSv_day'] == pytest.approx(1.84, rel=0.30)


@pytest.mark.parametrize('E_MeV, water, silicon', [(0.1, 4.115, 3.238), (1.0, 1.849, 1.512), (10.0, 1.968, 1.692)])
def test_electron_stopping_power_matches_icru_37(E_MeV, water, silicon):
    """Collision stopping power in MeV cm^2/g (ICRU Report 37, as tabulated by NIST ESTAR)."""
    assert shielding.electron_collision_sp(np.array([E_MeV]), 'water')[0] == pytest.approx(water, rel=0.015)
    assert shielding.electron_collision_sp(np.array([E_MeV]), 'Si')[0] == pytest.approx(silicon, rel=0.015)


def test_icrp60_quality_factor():
    """Q(L) = 1 below 10 keV/um, 0.32 L - 2.2 up to 100, 300 / sqrt(L) above (ICRP Publication 60)."""
    Q = shielding.quality_icrp60(np.array([1.0, 10.0, 50.0, 100.0, 400.0]))
    assert Q == pytest.approx([1.0, 1.0, 13.8, 29.8, 15.0])
    L = np.logspace(0, 3, 200)
    assert np.all(shielding.quality_icrp60(L) >= 1.0) and shielding.quality_icrp60(L).max() <= 30.0


def test_ion_stopping_power_scales_with_charge_squared_at_high_energy():
    """Barkas effective charge tends to Z for fast ions, so S_ion / S_proton tends to Z^2 at equal MeV/n."""
    st = shielding._stopping()
    i = np.argmin(np.abs(st['E'] - 1000.0))
    assert st['G4_WATER|Fe'][i] / st['G4_WATER|H'][i] == pytest.approx(26 ** 2, rel=1e-3)
    assert st['G4_WATER|He'][i] / st['G4_WATER|H'][i] == pytest.approx(4.0, rel=1e-3)
    # minimum-ionizing protons in water: about 2 MeV cm^2/g, near 2.5 GeV
    fast = st['E'] > 100.0
    assert 1.8 < st['G4_WATER|H'][fast].min() < 2.1
    assert 1500.0 < st['E'][fast][np.argmin(st['G4_WATER|H'][fast])] < 4000.0


def test_fold_is_reproducible_to_the_last_bit_across_processes(engine_dir):
    """Regression: the fold added components in set-iteration order, which Python randomizes per process,
    so totals differed in their last bits from run to run and generated fixtures never regenerated identically."""
    import subprocess
    import sys
    code = ('import sys; sys.path.insert(0, %r)\n'
            'from spacerad import Conditions, interplanetary, shielding\n'
            'r = shielding.fold(interplanetary(1.0, Conditions(phi_MV=450)), 1.0)\n'
            'print(r.components("n"), repr(float(r.integral("n", 1))), repr(shielding.dose(r)["mSv_day"]))\n' % engine_dir)
    outputs = set()
    for seed in ('0', '1', '2', '3'):
        run = subprocess.run([sys.executable, '-c', code], capture_output=True, text=True, timeout=120,
                             env={'PYTHONHASHSEED': seed, 'PYTHONDONTWRITEBYTECODE': '1', 'PATH': ''})
        assert run.returncode == 0, run.stderr[-2000:]
        outputs.add(run.stdout)
    assert len(outputs) == 1, outputs


def test_knock_on_electrons_from_the_wall_are_not_counted_twice():
    """Behind a thin wall the electrons are the ions' own knock-ons, which the stopping power holds."""
    from datetime import datetime, timezone
    from spacerad import Conditions, interplanetary
    r = interplanetary(1.0, Conditions(date=datetime(2025, 1, 1, tzinfo=timezone.utc), phi_MV=450,
                                       components=('gcr',)))
    f = shielding.fold(r, 1.0)
    d = shielding.dose(f)
    ions = sum(v[0] for k, v in d['by_species'].items() if k not in ('e-', 'e+', 'n', 'gamma', 'pi', 'mu'))
    assert d['by_species']['e-'][0] < 0.01 * ions
    f.meta.pop('shield')      # the same spectra without the wall's mark: electrons count in full
    raw = shielding.dose(f)
    assert 0.03 < raw['by_species']['e-'][0] / ions < 0.07
    deep = shielding.dose(shielding.fold(r, 60.0))['by_species']
    assert deep['e-'][0] > 2 * deep['e+'][0] * 0.9     # shower electrons stay
