"""Contract shared by radiation.space, the Hall of Particles and film renders."""
from collections import Counter
from hashlib import sha256
import json
import math
from pathlib import Path

import pytest

from scripts.build_cascade_events import DEFAULTS, PRESETS, SEEDS, atmosphere, clip, family, filename, simplify


def test_air_column():
    # US Standard Atmosphere 1976. Hydrostatic mass per unit area between 0 and 40 km.
    assert atmosphere(0)[2] == pytest.approx(1.225, rel=1e-4)
    assert atmosphere(11000)[1] == pytest.approx(22632, rel=1e-4)
    assert atmosphere(40000)[1] == pytest.approx(277.52, rel=1e-4)
    column = sum(500 * atmosphere(h)[2] for h in range(250, 40000, 500))
    assert column == pytest.approx((101325 - 277.52) / 9.80665, rel=.0002)


def test_clip_and_simplify():
    # An exactly collinear emission site must survive, as must a change in speed.
    path = [[0, 0, 0, 0], [1, 1, 0, 0], [2, 2, 0, 0], [3, 3, 0, 0], [5, 4, 0, 0]]
    assert clip(path, 4) == path[:-1] + [[4, 3.5, 0, 0]]
    assert simplify(path, {(1, 0, 0)}, .01) == [path[i] for i in [0, 1, 3, 4]]


@pytest.mark.parametrize("scene", ["wall", "atmosphere"])
@pytest.mark.parametrize("projectile", ["proton", "alpha", "Fe56", "gamma"])
def test_recorded_event(repo_dir, scene, projectile):
    path = Path(repo_dir) / "site" / "static" / "events" / filename(scene, projectile)
    e = json.loads(path.read_text())
    assert e["schema"] == 1 and e["id"] == scene
    assert e["provenance"]["simulatedTracks"] >= len(e["tracks"])
    primary = e["tracks"][0]
    assert primary["id"] == 1 and primary["parent"] == 0 and primary["process"] == "primary"
    assert primary["species"] == e["primary"]["species"] == projectile
    assert e["provenance"]["seed"] == SEEDS[scene][projectile]
    assert e["durationNs"] == PRESETS[scene]["duration"]
    assert primary["energyMeV"] == e["primary"]["energyMeV"] == PRESETS[scene]["energy"]
    assert primary["points"][-1] == [e["impactNs"], *e["impact"]]
    assert 0 < e["impactNs"] < e["durationNs"]
    if projectile == "gamma":
        assert e["impactProcess"] == "conv"
        assert {t["species"] for t in e["tracks"] if t["parent"] == 1} == {"e-", "e+"}
    else:
        assert "inelastic" in e["impactProcess"].lower()
    lo, hi = e["bounds"]
    seen = {}
    for track in e["tracks"]:
        points = track["points"]
        assert len(points) >= 2
        assert 0 <= points[0][0] < points[-1][0] <= e["durationNs"]
        assert all(a[0] < b[0] for a, b in zip(points, points[1:]))
        assert all(len(p) == 4 and all(math.isfinite(x) for x in p) for p in points)
        assert all(lo[i] <= p[i+1] <= hi[i] for p in points for i in range(3))
        assert track["id"] not in seen
        if track is not primary:
            # Delayed products may be born after the parent stopped here.
            assert any(v[1:] == points[0][1:] and v[0] <= points[0][0] for v in seen[track["parent"]])
        seen[track["id"]] = points
    if scene == "wall":
        half = e["wall"]["thicknessM"] / 2
        assert abs(e["impact"][1]) < half
        assert any(t["points"][-1][2] < -half for t in e["tracks"])
        if projectile == DEFAULTS[scene]:
            # Spoken count in the Block 4 pickup. Distinct tracks entering cabin air.
            assert sum(any(a[2] >= -half > b[2] for a, b in zip(p, p[1:])) for p in seen.values()) == 49
    else:
        assert 0 < e["impact"][1] < e["atmosphere"]["topM"]
        if projectile == DEFAULTS[scene]:
            muons = [t["points"][-1][1:] for t in e["tracks"]
                     if t["species"] in ("mu+", "mu-") and t["points"][-1][2] == 0]
            assert len(muons) == 2
            assert math.dist(*muons) == pytest.approx(3623, abs=1)


@pytest.mark.parametrize("scene, target, daughters, window", [
    ("wall", (13, 27, "Al27"), 38, 2447),
    ("atmosphere", (7, 14, "N14"), 20, 48678),
])
def test_secondary_clock(repo_dir, scene, target, daughters, window):
    root = Path(repo_dir) / "site" / "static"
    raw = (root / "events" / f"{scene}.json").read_bytes()
    event = json.loads(raw)
    tally = json.loads((root / "tallies" / f"{scene}.json").read_bytes())
    assert tally["eventSha256"] == sha256(raw).hexdigest()
    assert tally["seed"] == event["provenance"]["seed"]
    assert tally["id"] == scene and tally["schema"] == 1
    assert tally["durationNs"] == event["durationNs"]
    assert tally["impactNs"] == event["impactNs"]
    assert tally["impactTarget"] == dict(zip(("Z", "A", "species"), target))
    assert tally["impactDaughters"] == sum(tally["impactProducts"].values()) == daughters

    # Compare speed recorded at launch with both relativity and the first replay segment.
    mass = tally["primaryMassMeV"]
    beta = math.sqrt(1 - (mass / (mass + event["primary"]["energyMeV"]))**2)
    a, b = event["tracks"][0]["points"][:2]
    assert tally["primaryBeta"] == pytest.approx(beta, abs=1e-12)
    assert tally["primarySpeedKms"] == pytest.approx(beta * 299792.458, abs=1e-6)
    assert math.dist(a[1:], b[1:]) / (b[0]-a[0]) == pytest.approx(beta * .299792458, rel=1e-6)

    times, indices = tally["timesNs"], tally["familyIndices"]
    assert times == sorted(times) and 0 <= times[0] <= times[-1] <= event["durationNs"]
    assert len(times) == len(indices) == tally["windowSecondaries"] == window
    assert times.count(event["impactNs"]) == daughters
    groups = tally["families"]
    assert sum(g["total"] for g in groups) == tally["totalSecondaries"] == event["provenance"]["simulatedTracks"] - 1
    assert sum(g["displayed"] for g in groups) == tally["displayedSecondaries"] == len(event["tracks"]) - 1
    assert Counter(indices) == Counter({i: g["window"] for i, g in enumerate(groups) if g["window"]})
    assert all(g["total"] >= g["window"] >= g["displayed"] for g in groups)
    # Multiplicity matters when many siblings are born in the same step.
    births = Counter((time, groups[i]["name"]) for time, i in zip(times, indices))
    shown = Counter((t["points"][0][0], family(t["species"])) for t in event["tracks"] if t["parent"])
    assert not (shown - births)
