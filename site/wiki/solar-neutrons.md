---
title: Solar-flare neutrons
summary: Neutrons from flare-accelerated ions, propagated ballistically from the Sun with decay in flight.
status: draft
updated: 2026-12-13
---

> **Which particles ignore the magnetic spiral?** [Watch the solar storm](../?watch=storm). A neutron carries no electric charge, so it can travel straight across the curved magnetic field lines. Many decay before they get here.

## Definition

Neutrons produced by flare-accelerated ions in the solar atmosphere are unaffected by the
interplanetary magnetic field and propagate in straight lines. With a mean lifetime of about
15 minutes, survival to 1 AU depends on energy: about three quarters at 1 GeV and about 2 % at
10 MeV. Solar neutrons have been detected from a small number of large flares; two are
represented.

## Model

{{model: solar_neutrons}}

- **Emission.** The spectrum derived by Chupp for the flare of 1982 June 3 [@chupp_1990], in the
  form given by Bieber et al. [@bieber_2005]:
  Q(E) = 1.293×10³⁰ E^(3/8) exp[−(E / 0.016 MeV)^(1/4)] neutrons sr⁻¹ MeV⁻¹.
  The flare of 2003 October 28 is 0.93 times this spectrum [@bieber_2005].
- **Transport.** Inverse-square dilution and decay in flight with the free-neutron lifetime of
  878.4 s [@pdg_2024], with relativistic time dilation.
- **Shadow.** Near Earth, neutrons reach only the sunlit part of an orbit.
- **Modes.** "Fluence" is the event total; "peak" distributes it over 600 s, after the 65 s
  impulsive phase and extended emission of 1982 [@forrest_1986].

## Assumptions and limitations

- The spectrum was measured from about 50 to 1000 MeV and is extrapolated below 50 MeV.
- All energies are evaluated simultaneously, whereas arrival is dispersed over up to hours; the
  "peak" spectrum therefore overstates the instantaneous spectral breadth.
- Expected accuracy is a factor of 2 for these two flares; other flares are not constrained.
- Protons from neutron decay are not included.

## Sources

{{sources: solar_neutrons}}
