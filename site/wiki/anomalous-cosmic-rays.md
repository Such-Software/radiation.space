---
title: Anomalous cosmic rays
summary: Interstellar atoms that drift into the heliosphere, lose an electron, and are accelerated in its outer reaches. Near solar minimum they dominate helium, nitrogen, oxygen and neon at a few MeV per nucleon.
status: draft
updated: 2026-11-15
---

## What they are

Neutral atoms from interstellar space drift into the heliosphere unhindered by its magnetic
field. Sunlight and the solar wind ionize them, the wind picks them up and carries them outward,
and some are accelerated to between a few and a few tens of MeV per nucleon. They diffuse back
in as "anomalous" cosmic rays (ACR): anomalous because they showed up as an unexplained bump at
the low end of the cosmic-ray spectrum.

Two things set them apart. They are mostly singly charged, so for the same energy they are far
harder to bend than fully stripped cosmic rays and reach much deeper into Earth's magnetic
field. And they are very sensitive to the solar cycle: plentiful at solar minimum, almost gone
at maximum.

## How we model them

{{model: acr}}

- **Oxygen at 1 AU.** j(E) = 3.567×10⁻⁵ / (1 + (E / 6 MeV/n)^3.668) cm⁻² s⁻¹ sr⁻¹ (MeV/n)⁻¹,
  from 1 to 100 MeV/n. We fitted it to the HELIOS oxygen intensities at 9 to 13 and 13 to
  28 MeV/n for 1975 to 1977 [@marquardt_2018], after subtracting our own galactic oxygen at the
  same modulation.
- **Other elements.** Fixed ratios to oxygen at equal energy per nucleon [@reames_1999].
- **Solar cycle.** The intensity follows the neutron-monitor count rate to the 25th power
  [@leske_2005], with the rate tied to φ [@usoskin_2017]. It is capped at the 1975 to 1977
  level: the record cosmic-ray minimum of 2009 did not produce record anomalous cosmic rays
  [@leske_2013] [@rankin_2022].
- **Distance.** Gradients of 49 % per AU inside 1 AU, 35 from 1 to 5 AU, 13 from 5 to 15 AU
  and 4 beyond, stopped at 90 AU [@rankin_2022].
- **Charge.** Singly charged below 20 MeV/n and fully stripped above [@tylka_1997]. This sets
  the rigidity used for geomagnetic shielding.

The same population, trapped near L = 2, is described under
[the radiation belts](radiation-belts.md).

## Assumptions and limits

- Below about 9 MeV/n the spectrum is flattened by assumption. The measurements we fitted do
  not reach lower.
- The ratios to oxygen ignore the fact that each species is modulated a little differently.
- Expect a factor 2 at solar minimum and a factor 3 near maximum, where the suppression is a
  factor of several hundred and poorly known.

## Sources

{{sources: acr}}
