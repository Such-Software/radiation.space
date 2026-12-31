---
title: Nuclear reactions in aluminum
nav: Reaction samples
summary: How we sample inelastic collisions, count the products and test the balance of charge, baryon number, energy and momentum.
status: stable
updated: 2026-12-14
card: og-collisions
card_alt: A cosmic ray striking a spacecraft wall
---

[Open the reaction sample](../lab/?mode=events) or [download the event data and histograms](../reactions.json).

[Iron event 1](../lab/?mode=events&run=Fe56-1&event=1&frame=lab&view=side&t=1)
produces **22 free neutrons**. [Iron event 8](../lab/?mode=events&run=Fe56-1&event=8&frame=lab&view=side&t=1)
produces **none**. Both start with the same iron-56 beam energy and the same
aluminum-27 target. In event 8, two large fragments carry away 80 of
the original 83 units of baryon number. The other three leave as free protons.

We study this variation by repeating the calculation with fixed inputs. Each
trial contributes one **inelastic reaction**, an interaction that can excite or
break up the nuclei and create new particles.

## Four views of a nuclear reaction

| Question                                             | Calculation                                                              | Observable                                                       |
| ---------------------------------------------------- | ------------------------------------------------------------------------ | ---------------------------------------------------------------- |
| Which nucleons lie in the path of the other nucleus? | [Projected geometry](../lab/?mode=geometry)                              | Number of sampled centers inside the opposite outline            |
| Which particles emerge from one reaction?            | [Reaction sample](../lab/?mode=events)                                   | Identities, energies and momenta of the products                 |
| How do yields vary with offset?                      | [Off-center hits](../lab/?mode=impact&run=Fe56-1&b=0.85&metric=neutrons) | Distribution of products in each interval of impact parameter    |
| Which particles reach the cabin?                     | [Transport through a wall](../collisions/?scene=wall&moment=impact)      | Tracks crossing a surface after propagation through the material |

The [geometry experiment](lab-methods.md#transverse-overlap) lets us choose
the sideways offset, or **impact parameter** b. Start with a [near miss](../lab/?mode=geometry&b=1.15&view=side&play=1),
then try [grazing contact](../lab/?mode=geometry&b=0.8&view=beam) or a [head-on approach](../lab/?mode=geometry&b=0&view=beam).
The slider sets b relative to the sum of the two model radii. Below 1 the projected
outlines overlap. We can count the nucleon centers inside that overlap.

For the reaction sample we set the projectile, target and beam energy.
Geant4 samples the offset internally. We [record the successful draw](impact.md#how-we-record-the-offset)
and match it to the outgoing particles. Iron event 1 has b = 4.15 fm. In
event 8 the offset is 7.12 fm. Select **Off-center hits** to compare the event with
other reactions in its interval. A product count alone cannot identify b.

## Sampling method

We use Geant4 11.4.1 [@geant4_2016] with the Python bindings [@geant4_pybind]
and a stationary aluminum-27 target. The beam travels along the positive x axis in the
laboratory frame. The energy setting specifies kinetic energy **per nucleon**.
At 1 GeV/n, iron-56 carries 56 GeV, carbon-12 carries 12 GeV and helium-4 carries 4 GeV.
Comparing projectiles at this setting holds the energy per nucleon fixed while
changing the total kinetic energy, charge and number of nucleons.

The [FTFP_BERT physics list](https://geant4.web.cern.ch/documentation/dev/plg_html/PhysicsListGuide/reference_PL/FTFP_BERT.html)
uses the **Binary Light Ion Cascade** for nucleus–nucleus reactions at the
energies sampled here. The cascade covers 0 to 6 GeV/n, overlapping the
higher-energy Fritiof model from 3 to 6 GeV/n. Both beam settings in this study
lie below that overlap. The [cascade model](https://geant4.web.cern.ch/documentation/dev/prm_html/PhysicsReferenceManual/hadronic/BinaryCascade/modeling.html)
describes collisions inside the nuclei. Excited remnants can then release
additional particles as they lose excitation energy. We count the products
Geant4 returns at the end of this process. The intermediate stages inside
the reaction model do not each produce a row in our data.

### Isolating the first reaction

We place one ion in bulk aluminum (`G4_Al`) with 30 m of material available
along the beam. This long path lets Geant4 sample an interaction. The only
active processes for the incident ion are transportation and its inelastic
process. We disable ionization losses and elastic scattering so the beam
reaches the reaction at the specified energy and direction. The Geant4 production range cut is 0.1 mm.
This setting controls thresholds for creating certain secondary particles.
It does not remove reaction products according to their displayed path length.

We record the outgoing particles on the first step and stop before transporting
any of them. A neutral pion, for example, counts once here. The [air shower
replay](collisions.md#pion-production-and-decay-in-air) can also count the
photons from its subsequent decay.

The sample describes outcomes **given that an inelastic reaction occurred**.
To calculate the chance that an incident nucleus reacts in a spacecraft wall
we would also need its interaction probability along the path and its energy
loss in the material. The [transport replay](collisions.md#iron-fragmentation-in-aluminum)
includes that preceding flight and follows later generations of particles.

## What the counts mean

The animation replays **one saved reaction**. **Products** lists its particles and
**Balance** checks their totals. **Yields** compares two samples of 128 reactions
each. The plots share the same axes. The gold triangle marks the selected event
in the upper plot. [Yields by offset](impact.md) uses a larger
sample of 16,384 reactions per beam setting, including the 128 replays.

Open **Analyze → Yields** and select **Free neutrons** for iron at 1 GeV/n.
Drag to 2 or use the **−** and **+** controls. The **With 2**
column shows that 16 of the 128 reactions released two free neutrons at this energy.
The **Mean** column includes all 128 reactions, even the two that released none.

The **multiplicity** of an event is the
number of outgoing particles. A free neutron counts once. A helium-4 nucleus
also counts once, as one fragment, although it contains four nucleons. We count
nuclei with mass number A ≥ 2 as fragments, including deuterons. Protons and
neutrons bound inside those fragments do not enter the free-particle counts.
Other species such as pions contribute to the total multiplicity.

### Six runs on aluminum-27

Each row summarizes **128 reactions**. We retain all 768 events in generation
order with their complete product lists. The histograms include events with zero
particles of the selected kind.

Choose **Event** to compare the total product count with the largest baryon
number A in each reaction. Several events can occupy the same point. The slider
selects an event by its number. In [iron event 59](../lab/?mode=events&run=Fe56-1&event=59&t=1)
there are six products and the largest has A = 55. In [iron event 88](../lab/?mode=events&run=Fe56-1&event=88&t=1)
there are 78 products, including 31 free neutrons, and the largest has A = 15.
These examples are the extremes of this finite sample. Neither count measures the impact parameter.

| Beam                                         | GeV/n | Mean products | Observed range | Mean free neutrons |
| -------------------------------------------- | ----: | ------------: | -------------: | -----------------: |
| [Iron-56](../lab/?mode=events&run=Fe56-1)    |   1.0 |         30.10 |        6 to 78 |              10.14 |
| [Iron-56](../lab/?mode=events&run=Fe56-0.2)  |   0.2 |         23.56 |        6 to 59 |               8.46 |
| [Carbon-12](../lab/?mode=events&run=C12-1)   |   1.0 |         16.69 |        5 to 37 |               4.84 |
| [Carbon-12](../lab/?mode=events&run=C12-0.2) |   0.2 |         13.35 |        5 to 29 |               4.12 |
| [Helium-4](../lab/?mode=events&run=He4-1)    |   1.0 |         13.76 |        5 to 29 |               4.18 |
| [Helium-4](../lab/?mode=events&run=He4-0.2)  |   0.2 |         11.28 |        6 to 22 |               3.40 |

The range gives the smallest and largest total product counts in each run.
The two decimal places let readers check the arithmetic. A new random seed
can change the means, and 128 reactions provide little information about
rare outcomes.

### Mean yield and event fraction

For iron at 1 GeV/n, 128 reactions produced 1,298 free neutrons. Dividing
gives **10.14 neutrons per reaction**. A different statistic measures how
often a reaction produces at least ten neutrons. Summing the frequencies
from ten upward gives **59 of 128 reactions**, or 46.1 %. A reaction with
22 free neutrons contributes 22 to the first numerator and one to the second.

## Reading the velocity map

[View an iron reaction from the side](../lab/?mode=events&run=Fe56-1&event=1&frame=lab&view=side&t=1).
The common origin marks the **reaction vertex**, the point where the model
returns the products. After the reaction we draw each product along its
momentum direction. At a fixed instant during the expansion its distance from the
vertex is proportional to its speed. The distance illustrates the motion
the products would have if they continued freely. It gives no range in
aluminum. A particle heading toward the camera can project close to the
vertex even at high speed. Rotate the view or check the numerical values
before comparing speeds. Color identifies the outgoing particle family. We draw
larger dots for nuclear fragments and emphasize the selected product.
Glow and line thickness carry no energy, dose or physical size scale.
**3D view** holds the camera during playback. **Orbit** rotates the view.
In the **Angle plot**, the protractor preserves the measured angle. For small
forward angles a separate inset enlarges the angle by the factor shown.
The URL parameter `t` is a fraction of playback. The
[vertex](../lab/?mode=events&run=Fe56-1&event=1&frame=lab&view=side&t=0.28)
occurs at `t=0.28`. The final view at `t=1` shows the full expansion.
Neither value specifies elapsed time in the material.

In the [energy plot](../lab/?mode=events&run=Fe56-1&event=1&frame=lab&view=plot&t=1),
the polar angle is measured from the incident beam. A product at 0° moves
forward, one at 90° moves across the beam and one at 180° moves backward.
The energy coordinate gives kinetic energy for the **whole product** in MeV.
The **Products** table identifies each particle separately when points overlap.
Select a product, then **Inspect**. The two columns give its kinematics in the laboratory and center-of-momentum frames. The momentum
components refer to the original beam axes, even when the camera has rotated.
An asterisk after an isotope identifies an excited state in the recorded sample.

For a product with rest energy M and kinetic energy K, its total energy is
E = M + K. Let p be the magnitude of its momentum. The speed in units of
light speed is pc/E [@pdg_2024]. This explains why a heavy fragment can have
more kinetic energy than a proton but appear closer to the vertex.

[Change to the center-of-momentum frame](../lab/?mode=events&run=Fe56-1&event=1&frame=cm&view=side&t=1).
We change the observer along the beam so that the incoming momenta cancel.
The angles, speeds and kinetic energies can change. The product identities
and counts stay fixed. The [frame calculation](lab-methods.md#from-energy-to-speed)
gives the transformation for the incoming nuclei.

### One neutron seen by two observers

Choose **Follow neutron** or [select product 1 in the laboratory](../lab/?mode=events&run=Fe56-1&event=1&product=1&frame=lab&view=polar&t=1).
The **Angle plot** rotates the coordinate axes about the beam so the selected
momentum lies in the screen plane. Its angle on the protractor is then the
three-dimensional polar angle. Other products can still appear foreshortened.

The first product in the saved list for iron event 1 is a neutron. Its
laboratory kinetic energy is 562.05 MeV and its polar angle is 40.81°.
The [same neutron in the center-of-momentum frame](../lab/?mode=events&run=Fe56-1&event=1&frame=cm&view=plot&t=1&product=1)
has 299.43 MeV and an angle of 108.58°. That observer travels along
the beam faster than the neutron’s forward velocity component. The neutron
therefore moves backward along the beam axis in that frame.

The viewer opens in the laboratory frame with aluminum-27 at rest. Switch frames in a 3D view to see the intermediate
observers. We vary the observer speed along the beam, applying a Lorentz
transformation to each recorded four-momentum at each step. This changes
the viewpoint in velocity space. No additional force acts on the neutron.
**Export the data** always supplies the original laboratory record.

## Balance at the vertex

In **Analyze → Balance**, compare the incoming iron and aluminum with the
products of one reaction. The initial electric charge is 26 + 13 = **39**
in units of the proton charge. The initial **baryon number** is 56 + 27 =
**83**. Each proton and neutron contributes one unit of baryon number, free
or bound. A charged pion contributes to charge but has zero baryon number.

[Iron event 8](../lab/?mode=events&run=Fe56-1&event=8&frame=lab&view=plot&t=1)
has just nine products. This small inventory makes the two sums easy to check.

| Products      | Number | Total baryon number | Total charge in proton units |
| ------------- | -----: | ------------------: | ---------------------------: |
| Manganese-55  |      1 |                  55 |                          +25 |
| Magnesium-25  |      1 |                  25 |                          +12 |
| Protons       |      3 |                   3 |                           +3 |
| Negative pion |      1 |                   0 |                           −1 |
| Photons       |      3 |                   0 |                            0 |
| **Sum**       |  **9** |              **83** |                      **+39** |

Omitting the pion would leave the baryon sum unchanged but give a charge of +40.

For energy we include the rest energies of the projectile, target and
products. A sum of kinetic energies alone misses changes in nuclear binding
and the energy required to create particles. The target has zero kinetic
energy in the laboratory but contributes its full rest energy.

We report a **residual**, the incoming value minus the accounted outgoing
value. For energy we also subtract any energy deposited locally. For momentum
we subtract the outgoing vectors component by component before taking the
magnitude of the difference. Opposite directions can cancel even when both
particles have high momenta. These checks test internal consistency. They
cannot establish how often a particular isotope forms in an experiment.

In iron event 1 the incoming energy is 133,216.314 MeV and the products
carry 133,216.404 MeV, with zero local deposit. Using the unrounded values
gives a residual of −0.091 MeV. We retain the discrepancy in the record.
Across all 768 events, charge and baryon number balance exactly. The largest
absolute energy residual is 0.121 MeV and the largest magnitude of a momentum
residual is 0.095 MeV/c in the lab.

## Reproducing the calculation

Save [reactions.json](../reactions.json) next to this Python script. It uses
the histogram for the complete iron run and the product list for the eighth
saved event. The original gallery numbers examples from 1 to 128, while the file uses
IDs 0 through 127. Histogram keys in JSON are strings, so we convert them to
integers before comparing or multiplying them.

```python
import json
from pathlib import Path

data = json.loads(Path("reactions.json").read_text())
run = next(r for r in data["runs"]
           if r["projectile"] == "Fe56" and r["gevPerN"] == 1)
h = {int(k): v for k, v in run["summary"]["neutrons"]["histogram"].items()}
n = sum(h.values())
assert n == run["reactions"] == 128
print(sum(k * v for k, v in h.items()))          # 1298 neutrons
print(sum(v for k, v in h.items() if k >= 10))  # 59 reactions

products = run["events"][7]["products"]
print(len(products), sum(p["baryon"] for p in products),
      sum(p["charge"] for p in products))        # 9 83 39
```

The file stores momenta in `pMeV` as three components in MeV/c. The fields
`massMeV` and `kineticMeV` give the particle’s rest energy and kinetic energy
in MeV. The `residual` object uses the target rest frame. The `audit` object
covers every reaction in the run. Event order matches the generator.

To repeat the simulation itself, we use `engine/scripts/build_reactions.py`
with the Geant4 data libraries [@geant4_data_sets] and the versions in
`provenance`. Each run records its own seed and active processes. For the
iron run at 1 GeV/n the seed is 15831. The histograms summarize model outcomes.
Comparisons with an experimental fragment spectrum would additionally require
the same acceptance angles, energy thresholds and particle selection.
