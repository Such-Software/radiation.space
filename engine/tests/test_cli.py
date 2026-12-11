"""Command-line interface."""
import pytest

from spacerad.__main__ import main


def test_list_events_names_every_reference_event(capsys):
    from spacerad import sep
    main(['list-events'])
    out = capsys.readouterr().out
    assert all(key in out for key in sep.EVENTS)


def test_interplanetary_run_writes_binned_and_differential_tables(tmp_path, capsys):
    out = tmp_path / 'cruise'
    main(['ip', '--r', '1.0', '--phi', '450', '--no-plot', '--edges', '1,10,100,1000', '--out', str(out)])
    binned = (tmp_path / 'cruise_binned.csv').read_text().splitlines()
    rows = [line.split(',') for line in binned if not line.startswith('#')]
    assert rows[0] == ['species', 'component', 'E_lo', 'E_hi', 'flux']
    assert any(r[:2] == ['H', 'gcr'] for r in rows) and any(r[:2] == ['Fe', 'gcr'] for r in rows)
    assert any(line.startswith('# phi_MV: 450') for line in binned)
    assert (tmp_path / 'cruise_diff.csv').exists()
    assert 'H     >10' in capsys.readouterr().out


def test_shielded_run_reports_dose(tmp_path, capsys):
    main(['ip', '--r', '1.0', '--phi', '450', '--shield', '10', '--shield-dose', '--no-plot', '--out', str(tmp_path / 's')])
    out = capsys.readouterr().out
    assert 'mGy/day' in out and 'mSv/day' in out


def test_orbit_without_an_altitude_is_refused_with_a_reason(capsys):
    with pytest.raises(SystemExit) as stop:
        main(['orbit', '--inc', '51.6', '--phi', '600'])
    assert stop.value.code == 2
    assert '--perigee' in capsys.readouterr().err


def test_a_date_outside_the_phi_table_is_refused_with_a_reason(tmp_path):
    with pytest.raises(ValueError, match='phi'):
        main(['ip', '--r', '1.0', '--date', '2030-01-01', '--no-plot', '--out', str(tmp_path / 'x')])


@pytest.mark.irbem
def test_point_run_in_the_south_atlantic_anomaly(tmp_path, capsys):
    main(['point', '--alt', '500', '--lat', '-30', '--lon', '-45', '--phi', '600', '--trapped-correction', '--no-plot',
          '--out', str(tmp_path / 'saa')])
    out = capsys.readouterr().out
    assert 'trapped' in out and 'Armstrong' in out


@pytest.mark.irbem
def test_user_trapped_spectrum_file_may_carry_a_header_line(tmp_path, capsys):
    """Regression: a CSV with the documented ``E_MeV,flux`` header line crashed the reader."""
    spectrum = tmp_path / 'ap9_p.csv'
    spectrum.write_text('# orbit-averaged protons from another model\nE_MeV,flux\n1,100\n10,10\n100,1\n')
    main(['orbit', '--perigee', '500', '--inc', '28.5', '--phi', '600', '--components', 'trapped',
          '--trapped-p-file', str(spectrum), '--no-plot', '--out', str(tmp_path / 'ap9')])
    assert 'trapped_override' in capsys.readouterr().out


def test_user_trapped_spectrum_file_with_bad_rows_is_refused_with_a_reason(tmp_path):
    spectrum = tmp_path / 'broken.csv'
    spectrum.write_text('E_MeV,flux\n1,100\nten,10\n')
    with pytest.raises(SystemExit, match='line 3'):
        main(['orbit', '--perigee', '500', '--inc', '28.5', '--phi', '600', '--trapped-p-file', str(spectrum),
              '--no-plot', '--out', str(tmp_path / 'x')])
    empty = tmp_path / 'empty.csv'
    empty.write_text('E_MeV,flux\n')
    with pytest.raises(SystemExit, match='at least two'):
        main(['orbit', '--perigee', '500', '--inc', '28.5', '--phi', '600', '--trapped-p-file', str(empty),
              '--no-plot', '--out', str(tmp_path / 'x')])
