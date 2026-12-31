---
title: Collision geometry and relativistic kinematics
nav: Collision lab methods
summary: Calculation of the projected overlap, first contact and electric deflection in two reference frames.
status: stable
updated: 2026-12-13
card: og-lab
card_alt: The products of a simulated nuclear collision
---

For the same iron–aluminum encounter we estimate a projectile deflection of
**0.071°** in the [laboratory frame](../lab/?frame=lab&b=1.15&view=side)
and **0.266°** in the [center-of-momentum frame](../lab/?frame=cm&b=1.15&view=side).
The second observer travels along the beam at 71.1% of light speed.
The transverse momentum transfer is the same in both frames. The smaller
forward momentum in the second frame gives a larger angle.

## Initial conditions

The [nuclear collision lab](lab.md) starts with iron-56 at 1 GeV per nucleon and an
aluminum-27 target. The iron carries 56 GeV of kinetic energy in the **lab** frame.
The aluminum starts at rest. In the **center-of-momentum frame (CM)**, the two
momenta cancel. The lighter aluminum nucleus has to move faster than the iron.

| Incoming motion                                             |      Lab |       CM |
| ----------------------------------------------------------- | -------: | -------: |
| Iron speed and direction                                    | +0.876 c | +0.438 c |
| Aluminum speed and direction                                |        0 | −0.711 c |
| Iron length along the beam, relative to its rest length     |    48.2% |    89.9% |
| Aluminum length along the beam, relative to its rest length |     100% |    70.3% |

Here **c** is the speed of light. Positive means along the incoming beam.
Choose **Side view** to see the shortening along the direction of motion. Each frame
shows the two nuclei at one time according to that observer’s clocks.
Turning the camera changes the viewing angle while keeping those clocks fixed.

### From energy to speed

We take the [atomic mass of each isotope](https://physics.nist.gov/cgi-bin/Compositions/stand_alone.pl?ascii=ascii2&ele=&isotype=some)
and subtract the masses of its electrons, neglecting their binding energy.
Call the resulting nuclear rest energies M₁ and M₂, in GeV. For projectile
kinetic energy K, the following steps use the [Particle Data Group’s kinematics conventions](https://pdg.lbl.gov/2024/reviews/rpp2024-rev-kinematics.pdf)
[@pdg_2024]. We write momentum times c as P, also in GeV.

1. The incoming energy is E₁ = M₁ + K. Its momentum follows from P² = E₁² − M₁².
2. The projectile speed as a fraction of c is β = P/E₁. The CM observer moves at
   β₀ = P/(E₁ + M₂) because the stationary target contributes energy but zero momentum.
3. In CM the iron velocity in units of c is (β − β₀)/(1 − ββ₀). Aluminum’s is −β₀.
   For either nucleus moving at speed v, the length along the beam scales by
   √(1 − v²/c²). The two transverse dimensions stay the same.

## Transverse overlap

[Look along the beam at a 0.60× offset](../lab/?frame=cm&b=0.6&view=beam).
You are looking at the two dimensions that stay the same. Change frames or
increase the energy. The outlines still cover the same nucleon centers.

Each nucleus has an approximate [sharp radius](https://openstax.org/books/university-physics-volume-3/pages/10-1-properties-of-nuclei)
R = 1.2 × ∛A femtometers (fm), where A counts protons and neutrons.
The **impact parameter** b measures the sideways separation of the incoming
straight paths. The slider divides b by R₁ + R₂. For iron and aluminum, 0.60×
means 0.60 × 8.19 fm, or **4.91 fm**.

Take x along the beam and put the incoming iron center at y = b. For an iron
nucleon with local coordinates (x, y, z), the test is (y + b)² + z² < R₂².
For aluminum, use (y − b)² + z² < R₁². The x coordinate never enters the test.

The random seed fixes the sampled positions and which markers are protons.
We draw candidate centers uniformly inside each sphere, rejecting any within
1 fm of an accepted center in that nucleus for visual separation. The test
counts the centers swept by the opposite outline over a hypothetical full pass.
A gold marker can be deep inside a nucleus when the surfaces first touch.

## First contact

[Try a head-on approach](../lab/?frame=lab&b=0&view=side). At first touch, the
distance between the centers along the beam equals the two **shortened** radii
added together. With an offset, the curved edges meet farther from the centerline.

To find that point, imagine drawing horizontal lines across both shapes in
the side view. At height y above the target center, the target reaches
√(R₂² − y²)/γ₂ toward the projectile. The projectile reaches
√(R₁² − (y − b)²)/γ₁ toward the target. Here γ is the reciprocal of the
length factor above. The largest sum of the two reaches gives the center
separation along x at first touch. We find it by bisecting the slope of that sum.

Divide this separation by the rate at which the x coordinates close to get
the time remaining until the centers would line up in x under free motion.
For the 0.60× example, first touch comes **18.1 yoctoseconds** before that
alignment in Lab and **15.5 yoctoseconds** before it in CM. One yoctosecond
is 10⁻²⁴ seconds. With an oblique approach, different points on the two
surfaces can be first to touch according to the two observers.

**The on-screen clock reads zero at first touch.** When there are participants,
the approach occupies 40% of playback. After a brief hold we switch to an exploded
diagram. We restore rest lengths, move the two spectator groups apart and arrange
participants on a spiral to keep them visible. No physical time, momentum or
fragment identity is assigned to this layout. With zero participants the approach
uses the full timeline.
For a miss, zero marks when the undeflected centers would line up in x.
The animation begins with a separation along x of 2.1 times the sum of the
radii. A miss continues to the matching time on the far side. The time slider
shows the fraction of that animation, so halfway has a different meaning for
an approach that ends at contact.

## Electric deflection

Beyond 1.00×, the model uses electric repulsion between two positive charges.
The incoming impact parameter describes the aim before the bend. The actual
paths curve apart. The reported angle compares incoming and outgoing directions
far from the encounter, so the slope at the edge of the screen can differ slightly.

For a small turn we estimate the sideways push along the original straight
path. With distances in fm, let D = 0.001439965 × Z₁Z₂ GeV·fm, where each
Z counts protons. On the straight path, the center distance at time t
is r = √(b² + (βct)²). The sideways force is D × b / r³.
Integrating over the pass gives the
[transverse impulse](https://arxiv.org/pdf/hep-ph/9804348#page=5) times c,
**Q = 2D/(bβ)**.

A change of frame along x leaves Q unchanged. The iron’s forward momentum
is smaller in CM, which makes the same sideways push produce a larger angle.
Call the magnitude of either incoming CM momentum times c **P′**.
We rotate the two equal and opposite momenta through an angle θ with
sin θ = Q/P′. We then transform the outgoing momenta back to Lab, including
the aluminum’s recoil. This preserves total energy and momentum between the
incoming and outgoing states. In the [near miss](../lab/?mode=geometry&b=1.15&view=side&play=1), we track the centers of both nuclei.
We draw the nuclei as round miniatures so the paths remain visible. Their apparent size and shape
do not measure the gap between nuclear surfaces. The dashed reference paths retain the original offset. To display a
small deflection we multiply each transverse displacement from its reference path
by the same labeled factor. We choose the factor to fit the view and round it to
two significant figures before drawing. A label of ×150 means a 0.01 fm shift
appears as 1.5 fm. This changes the apparent slope. The reported angle
and speeds always use the original calculation. The animation spreads the turn smoothly across
the pass using the time profile of the approximate force.

## Limits of the approximation

The sharp switch from contact to a miss is a teaching choice. Real nuclei have
diffuse edges. Strong forces, electric deflection and excitation can affect a
grazing encounter. A projected overlap alone cannot tell you which nucleons
interact. The near-miss calculation omits those strong forces, excitation and
the change in travel time caused by the electric interaction.

For how physicists estimate fragments, see the [LISE++ abrasion and ablation guide](https://lise.frib.msu.edu/AA).
To follow actual simulated tracks, [replay the separate Geant4 wall event](../collisions/?scene=wall&moment=impact).
The lab’s impact parameter and seed do not control that event.
