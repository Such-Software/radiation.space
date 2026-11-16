---
title: Dose
summary: From particle spectra to what a person or a chip absorbs, and how the "dose here" panel compares it with familiar reference doses.
status: draft
updated: 2026-11-15
---

## Three quantities

- **Absorbed dose** is energy deposited per unit mass, in gray (Gy). In silicon it is often
  given in rad: 1 Gy = 100 rad.
- **Dose equivalent**, in sievert (Sv), weights absorbed dose by how damaging the radiation is
  to tissue. A slow heavy nucleus does far more harm per gray than a gamma ray. The weight is
  the **quality factor** Q, which depends on how densely the particle deposits energy.
- **Total ionizing dose** in silicon is what degrades electronics over a mission.

## How we compute dose

{{model: dose_fold}}

Starting from the spectra inside a wall (see [shielding](shielding.md)):

- **Charged particles** give a point dose: fluence times stopping power, integrated over
  energy. Proton stopping powers come from Geant4. Heavier nuclei use the proton value scaled
  by the Barkas effective charge [@barkas_1963]. Electrons and positrons use the collision
  stopping power of ICRU Report 37 [@icru_37] [@sternheimer_1984].
- **The quality factor** is Q(L) from ICRP Publication 60 [@icrp_60], evaluated at each
  particle's energy loss rate in water.
- **Neutrons and photons** deposit energy through the particles they set in motion, which needs
  a volume. We use the mean dose in a water sphere of 15 cm radius per unit fluence, computed
  with Geant4.

The charged and neutral parts therefore answer slightly different questions, a point and a
body-sized sphere. Both are reported.

## The "dose here" panel

Click empty space in the [3D explorer](../) and the panel shows four targets.

| Target                   | What it stands for                                                                           |
| ------------------------ | -------------------------------------------------------------------------------------------- |
| Astronaut on a spacewalk | Dose equivalent at 5 g/cm² depth, the depth of blood-forming organs, behind a 0.3 g/cm² suit |
| Astronaut inside         | The same, behind the wall you choose: 1, 3, 10 or 30 g/cm²                                   |
| Silicon chip, exposed    | Absorbed dose in silicon behind a 0.3 g/cm² lid                                              |
| Silicon chip inside      | Absorbed dose in silicon behind the chosen wall                                              |

Thicknesses between the five simulated ones are interpolated in the logarithm of thickness.
Dose in silicon is the dose in water times the ratio of stopping powers: 0.80 for ions, 0.84
for electrons and positrons, 0.90 for photons and about 0.05 for neutrons, because silicon has
no hydrogen.

Each target gets a bar split by particle type, a total for the duration you choose, and a
marker on a logarithmic ladder of reference doses.

### The reference ladder

{{sources: dose_ladder}}

## How well it does

- Behind 10 g/cm² at 1 AU, a chip receives 29.6 mrad(Si)/day in the model. The silicon detector
  of the Radiation Assessment Detector measured 33.2 on the way to Mars [@zeitlin_2013].
- The crew value there, 1.1 mSv/day, is below the 1.84 mSv/day measured, because ours includes
  5 g/cm² of body in front of the organ.
- On an orbit like the Space Station's, crew inside 10 g/cm² come out near 0.85 mSv/day, about
  twice the 0.2 to 0.5 mSv/day reported for the Station. The trapped-proton model is the weak point; see
  [the radiation belts](radiation-belts.md).
- The model's mean quality factor on the Station is lower than measured [@berger_2016], because
  a point dose leaves out the fragments that protons make inside the body itself.

Treat every dose here as good to a factor 2 to 3. The full comparisons are on the
[validation](validation.md) page.

## Why the quiet-time dose is higher far from the Sun

The Sun's steady output is sunlight and the 1 keV solar wind. A suit or a hull stops both in
its first micrometers, so neither adds to the dose inside. In quiet times that dose comes from
[galactic cosmic rays](galactic-cosmic-rays.md), which arrive from outside and are partly held
back by the solar wind. Their intensity therefore grows slowly outward: in this model a
spacewalk is about 1.5 mSv/day between 0.1 and 1 AU and about 2.2 mSv/day at 15 AU.

The inverse-square intuition is right for solar storms. Inside 1 AU the peak rate of a solar
particle event scales as r⁻²·⁷, so at 0.11 AU the peak of the October 2003 event is about 400
times its value at Earth. The dose panel says which regime you are in.

## Dose against depth in the Python engine

{{model: dose_shieldose}}

The Python engine also offers SHIELDOSE-2 [@seltzer_1994], the long-standing tool for dose
behind aluminum from trapped particles and solar protons. It gives dose against depth for a
slab and a solid sphere.
