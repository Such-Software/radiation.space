---
title: Solar-flare neutrons
summary: Relativistic flight time and radioactive decay determine which neutrons from a solar flare can reach an observer at 1 AU.
status: draft
updated: 2026-12-13
---

Accelerated ions striking the solar atmosphere can release neutrons. A neutron
has no electric charge, so the interplanetary magnetic field does not bend its
path. The [storm sequence](../?watch=storm) shows this difference between
neutrons and [solar protons](solar-energetic-particles.md). A neutron must also
survive the flight.

## Transit to Earth

For a neutron of kinetic energy E in MeV, we calculate γ = 1 + E / 939.56542
and speed v = c√(1 − 1/γ²). At distance d the travel time is t = d/v.
The survival probability is exp[−t/(γτ)], where τ = 878.4 s is the mean lifetime
in the neutron’s rest frame [@pdg_2024]. The factor γ accounts for time dilation.

| Kinetic energy | Flight time over 1 AU | Fraction surviving |
| -------------- | --------------------: | -----------------: |
| 10 MeV         |              57.5 min |              2.06% |
| 100 MeV        |              19.4 min |              30.1% |
| 1,000 MeV      |              9.51 min |              73.0% |

A photon covers the same distance in 8.32 minutes. Even simultaneous emission
therefore produces a spread in arrival times.

## Event spectrum

In the [neutron spectrum](../explorer/?sp=neutrons), select **Interplanetary**,
**Earth** and no shielding. Under **Solar events**, set **Solar-flare neutrons**
to **3 Jun 1982** and **Show the storm as** to **Total over the event (fluence)**. In **Compare energy ranges**,
the solar-neutron column gives about 208 neutrons cm⁻² from 10 to 100 MeV and
148 cm⁻² from 100 to 1,000 MeV. These counts integrate the event.

For this flare we use the emission spectrum of Chupp [@chupp_1990] in the form
given by Bieber et al. [@bieber_2005],

**Q(E) = 1.293 × 10³⁰ E³⁄⁸ exp[−(E / 0.016)¹⁄⁴]**,

in neutrons sr⁻¹ MeV⁻¹ for E in MeV. The 28 October 2003 case uses 0.93 times
this spectrum. We multiply Q by the survival probability and divide by d²
with d in centimeters. For an Earth orbit we also multiply by the sunlit fraction.

## Interpretation of rates

The **Peak** setting divides the fluence by 600 s at every energy. The 1982
observations included a 65 s impulsive phase and extended emission [@forrest_1986].
The calculation cannot resolve either the source history or the arrival-time
spread in the table. **Average over the event** divides by the selected duration.

The measured range was approximately 50–1,000 MeV. The calculation extends
from 1 MeV to 10 GeV, so the lower example bin includes extrapolated values.
We omit the protons produced by neutron decay.

{{model: solar_neutrons}}

## Sources

{{sources: solar_neutrons}}
