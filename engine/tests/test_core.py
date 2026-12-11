"""Assembly of the components: Result containers, interplanetary space, points and orbits."""
import numpy as np
import pytest

from spacerad import ALL_COMPONENTS, Conditions, Orbit, Result, at_point, gcr, interplanetary, orbit_average


@pytest.fixture(scope='module')
def quiet_1AU(date):
    return interplanetary(1.0, Conditions(date=date, phi_MV=600))


def test_binned_fluxes_add_up_across_adjacent_bins(quiet_1AU):
    edges = [1.0, 10.0, 100.0, 1000.0, 1e4]
    for sp in ('H', 'He', 'Fe', 'gamma', 'e-'):
        parts = quiet_1AU.binned(edges, sp)
        whole = quiet_1AU.binned([edges[0], edges[-1]], sp)[0]
        assert parts.sum() == pytest.approx(whole, rel=1e-3)
        assert np.all(parts >= 0)


def test_integral_is_the_binned_flux_and_total_is_the_sum_of_components(quiet_1AU):
    assert quiet_1AU.integral('H', 10, 1000) == pytest.approx(quiet_1AU.binned([10, 1000], 'H')[0])
    by_component = sum(quiet_1AU.integral('gamma', 1e-2, 10, comp=c) for c in quiet_1AU.components('gamma'))
    assert quiet_1AU.integral('gamma', 1e-2, 10) == pytest.approx(by_component, rel=1e-3)
    assert np.allclose(quiet_1AU.total('H'), sum(quiet_1AU.data['H'].values()))
    assert np.all(quiet_1AU.total('pi') == 0)                                   # absent species: zeros


def test_binned_handles_empty_and_out_of_range_bins(quiet_1AU):
    b = quiet_1AU.binned([1e6, 1e7, 1e8], 'H')                                  # above the energy grid
    assert np.all(b == 0)


def test_gcr_in_free_space_is_the_isotropic_intensity_times_4_pi(quiet_1AU):
    E = np.logspace(1, 5, 4000)
    expected = 4 * np.pi * np.trapezoid(gcr.gcr_intensity(1, E, 600.0, 1.0), E)
    assert quiet_1AU.integral('H', 10, comp='gcr') == pytest.approx(expected, rel=5e-3)


def test_interplanetary_space_has_no_earth_bound_components(quiet_1AU):
    present = {c for sp in quiet_1AU.species() for c in quiet_1AU.components(sp)}
    assert present.isdisjoint({'trapped', 'trapped_acr', 'albedo', 'secondary', 'geo_plasma'})
    assert {'gcr', 'acr', 'jovian', 'cxb', 'solar', 'solar_wind'} <= present
    assert present <= set(ALL_COMPONENTS)


def test_events_appear_only_when_requested(date):
    quiet = interplanetary(1.0, Conditions(date=date, phi_MV=600))
    storm = interplanetary(1.0, Conditions(date=date, phi_MV=600, sep_event='sep2003_oct28', flare='X17',
                                           solar_neutrons='2003oct28'))
    assert 'sep' not in quiet.components('H') and 'solar_n' not in quiet.components('n')
    assert storm.integral('H', 10, comp='sep') > 1e4 * storm.integral('H', 10, comp='gcr')
    assert storm.integral('n', 10, comp='solar_n') > 0
    assert {'flare', 'flare_hxr', 'flare_lines'} <= set(storm.components('gamma'))


def test_components_can_be_switched_off(date):
    res = interplanetary(1.0, Conditions(date=date, phi_MV=600, components=('gcr',), max_Z=2))
    assert res.species() == ['e-', 'H', 'He']
    assert all(res.components(sp) == ['gcr'] for sp in res.species())


def test_caveats_are_flagged_where_the_models_are_extrapolated(date):
    far = interplanetary(20.0, Conditions(date=date, phi_MV=600))
    near = interplanetary(0.2, Conditions(date=date, phi_MV=600))
    active = interplanetary(1.0, Conditions(date=date, phi_MV=900))
    assert any('5 AU' in f for f in far.flags)
    assert any('0.3 AU' in f for f in near.flags)
    assert any('ACR' in f for f in active.flags)
    assert not any('5 AU' in f or '0.3 AU' in f for f in interplanetary(1.0, Conditions(date=date, phi_MV=500)).flags)


def test_phi_comes_from_the_date_inside_the_table_and_must_be_given_outside_it():
    from datetime import datetime, timezone
    inside = Conditions(date=datetime(2003, 10, 28, tzinfo=timezone.utc))
    assert 700 < inside.phi() < 1500                                            # near solar maximum
    assert 800 < Conditions(date=datetime(2025, 1, 1, tzinfo=timezone.utc)).phi() < 900   # the Oulu series after Table 2
    with pytest.raises(ValueError, match='phi'):
        Conditions(date=datetime(2100, 1, 1, tzinfo=timezone.utc)).phi()
    assert Conditions(phi_MV=450).phi() == 450.0


def test_belt_model_follows_solar_activity_unless_pinned():
    assert Conditions(phi_MV=400).trapped_model() == 'min'
    assert Conditions(phi_MV=900).trapped_model() == 'max'
    assert Conditions(phi_MV=900, trapped_solar='min').trapped_model() == 'min'
    # native field epochs of AP8MIN, AP8MAX and AE8 (ECSS-E-ST-10-04C Table 9-1)
    assert Conditions(phi_MV=400).trapped_epoch('p') == 1964.0
    assert Conditions(phi_MV=900).trapped_epoch('p') == 1970.0
    assert Conditions(phi_MV=400).trapped_epoch('e') == 1960.0


def test_csv_output_round_trips(quiet_1AU, tmp_path):
    path = tmp_path / 'binned.csv'
    quiet_1AU.to_csv(str(path), edges=[1, 10, 100], species=['H'])
    lines = path.read_text().splitlines()
    header = [i for i, line in enumerate(lines) if not line.startswith('#')][0]
    assert lines[header] == 'species,component,E_lo,E_hi,flux'
    rows = [line.split(',') for line in lines[header + 1:]]
    assert {r[0] for r in rows} == {'H'}
    total = [float(r[4]) for r in rows if r[1] == 'total']
    assert total == pytest.approx(list(quiet_1AU.binned([1, 10, 100], 'H')), rel=1e-4)
    diff = tmp_path / 'diff.csv'
    quiet_1AU.to_csv_differential(str(diff), species=['H'])
    body = [line for line in diff.read_text().splitlines() if not line.startswith('#')]
    assert body[0].startswith('E_MeV,H:') and len(body) == len(quiet_1AU.E) + 1


def test_result_accumulates_components():
    res = Result(np.array([1.0, 10.0]))
    res.add('H', 'gcr', np.array([1.0, 2.0]))
    res.add('H', 'gcr', np.array([1.0, 2.0]))
    res.add('H', 'sep', np.array([5.0, 0.0]))
    assert list(res.data['H']['gcr']) == [2.0, 4.0]
    assert list(res.total('H')) == [7.0, 4.0]
    assert res.species() == ['H'] and res.components('H') == ['gcr', 'sep']


@pytest.mark.irbem
def test_low_orbit_sees_the_magnetosphere_at_work(date):
    """Inside the magnetosphere: fewer cosmic rays than free space, trapped particles, albedo, no solar wind."""
    cond = Conditions(date=date, phi_MV=600, kp=2, trapped_solar='min')
    leo, series = orbit_average(Orbit.circular(400, 51.6), cond, step_s=120)
    free = interplanetary(1.0, cond)
    shielded_fraction = leo.integral('H', 10, comp='gcr') / free.integral('H', 10, comp='gcr')
    assert 0.05 < shielded_fraction < 0.5
    assert leo.integral('H', 10, comp='trapped') > 1.0                          # the South Atlantic Anomaly
    assert leo.integral('n', 1, comp='albedo') > 0
    assert 'solar_wind' not in leo.components('H')
    assert np.all(series['Rc'] >= 0) and series['Rc'].max() < 17.5
    assert 0 < series['p10'].max() and (series['p10'] > 0).mean() < 0.3         # trapped protons only in the anomaly
    assert not any('Armstrong' in f for f in leo.flags)          # the x2 flight-data factor is opt-in


@pytest.mark.irbem
def test_trapped_protons_concentrate_in_the_south_atlantic_anomaly(date):
    cond = Conditions(date=date, phi_MV=600, components=('trapped',))
    anomaly = at_point(500, -30, -45, cond).integral('H', 10, comp='trapped')
    elsewhere = at_point(500, 30, 120, cond).integral('H', 10, comp='trapped')
    assert anomaly > 1e3 and elsewhere < 1e-3 * anomaly


@pytest.mark.irbem
def test_user_supplied_trapped_spectra_replace_ap8(date):
    E = np.logspace(-1, 2.5, 30)
    cond = Conditions(date=date, phi_MV=600, components=('trapped',), trapped_override={'p': (E, np.full_like(E, 7.0))})
    res = at_point(500, -30, -45, cond)
    assert res.integral('H', 1, 100, comp='trapped') == pytest.approx(7.0 * 99.0, rel=1e-3)
    assert any('trapped_override' in f for f in res.flags)
