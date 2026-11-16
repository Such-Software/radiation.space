---
title: Solar-flare neutrons
summary: Neutrons made when flare-accelerated ions strike the solar atmosphere. They fly straight from the Sun, and the slow ones decay before they arrive.
status: draft
updated: 2026-11-15
---

## What they are

Neutrons carry no charge, so the magnetic field that guides solar protons does nothing to them.
They leave the flare in straight lines. A free neutron lives about fifteen minutes on average,
so whether one reaches Earth depends on its speed: about three quarters of 1 GeV neutrons
survive the trip to 1 AU, and only about 2 % of 10 MeV neutrons do.

They have been detected from a small number of large flares. We offer two.

## How we model them

{{model: solar_neutrons}}

- **Emission.** The spectrum Chupp derived for the flare of 1982 June 3 [@chupp_1990], in the
  form given by Bieber et al. [@bieber_2005]:
  Q(E) = 1.293×10³⁰ E^(3/8) exp[−(E / 0.016 MeV)^(1/4)] neutrons sr⁻¹ MeV⁻¹.
  The flare of 2003 October 28 is 0.93 times this [@bieber_2005].
- **Transport.** Inverse-square dilution, and decay in flight with the free-neutron lifetime of
  878.4 s [@pdg_2024], stretched by time dilation.
- **Shadow.** Near Earth, neutrons reach only the sunlit part of an orbit.
- **Modes.** "Fluence" is the whole event. "Peak" spreads it over 600 s, after the 65 s
  impulsive phase and the longer emission that followed in 1982 [@forrest_1986].

## Assumptions and limits

- The spectrum was measured from about 50 to 1000 MeV. Below 50 MeV it is an extrapolation.
- All energies are shown at once. In reality the fast neutrons arrive first and the slow ones
  up to hours later, so "peak" overstates how broad the spectrum is at any instant.
- Expect a factor 2 for these two flares. For any other flare we have no basis.
- The protons that neutrons leave behind when they decay are not included.

## Sources

{{sources: solar_neutrons}}
