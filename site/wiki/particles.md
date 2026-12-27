---
title: Particle primer and interaction models
nav: Particle primer
summary: Explore atoms, light, ion beams and solar plasma. Compare calculated energy loss with illustrated particle tracks.
status: stable
updated: 2026-12-27
card: og-particles
card_alt: The particle primer: a copper atom with its electron shells
---

[Open the particle primer](../particles/) or [download the standalone viewer](../download/radiation-space-particles.html).
Select **Challenge** and choose an example to test your prediction. **Explore** returns to the lesson. Use **Chapters** to jump to a topic. Select **Details** for the assumptions and sources behind a drawing. **Labs** opens the experiments.

## Start with matter

[Rotate helium-4](../particles/?lesson=atom) and tap a particle to highlight others of its kind. The color key also works as a set of buttons. Pinch or scroll to zoom. On a keyboard, use the arrow keys to rotate, Shift and arrows to pan, + and − to zoom, and Home to reset the view.

Choose **Periodic table**, then a symbol. Tile colors indicate chemical families. Classifications at group boundaries are conventional. The [isotope pages](../isotopes/) list the same data as text. Search by symbol, atomic number or isotope (H-3 and 3-H both work). Switch to **Nuclide chart** to compare nearby nuclei. Protons increase upward and neutrons to the right. Select any occupied square to inspect that isotope. Select the isotope beside the table button to open a chart centered on it. The blue band follows the selected element. The filled tile marks your isotope. Color and symbol show stability or the first listed decay family. Dots mark additional modes. Listing order does not imply branching probability. **Z** highlights protons, **N** neutrons and **A** all nucleons. A = Z + N. A neutral atom has Z electrons. The packed nucleus and the spacing between shells are schematic.

Try [carbon-14](../particles/?lesson=atom&isotope=C-14) or [fluorine-18](../particles/?lesson=atom&isotope=F-18). **Play decay** illustrates a reported mode when supported. Pause or drag the timeline across the conversion to compare proton and neutron counts. **Replay decay** returns to the parent for another look. The rotating color boundary represents a change of identity. Beta minus emits an electron and an antineutrino. Beta plus emits a positron and a neutrino. Alpha emission releases a helium-4 nucleus. Spontaneous fission shows an illustrative split with variable products. The animation omits subsequent transitions and electron rearrangement. Playback time and directions are illustrative. Half-life describes a population, and an individual decay time is unpredictable.

The parent starts at rest. The arrows show an example of how the product momenta add to zero. Recoil distances are exaggerated. The final pause shows the available ground-state energy where the mass data support it. We use the [atomic mass differences](https://ocw.mit.edu/courses/22-01-introduction-to-nuclear-engineering-and-ionizing-radiation-spring-2024/mit22_01_s24_decay.pdf#page=26), subtracting two electron rest energies for positron emission. Excited daughters, atomic rearrangement and recoil can reduce the energy carried by a particular particle.

For beta decay, the electron or positron shares energy with the neutrino or antineutrino and the daughter. Its displayed ceiling is an approximate upper bound. For two-body emission, we estimate kinetic energies in inverse proportion to mass numbers. These estimates assume a ground-state daughter. We omit energies for variable fission products, extrapolated or missing masses, and releases below ten times the combined mass uncertainty.

The [IAEA LiveChart ground states](https://www-nds.iaea.org/relnsd/vcharthtml/api_v0_guide.html) snapshot (extracted October 18, 2023, downloaded July 2, 2026) supplies stability, half-lives, reported modes, atomic mass excesses and abundances. The default uses the highest listed abundance, otherwise an example. Californium opens on Cf-252 to show both reported modes. Stable means no observed decay. Unknown means missing evidence. Limits retain their direction in time units, including inverted bounds for energy widths. Values omit uncertainties. Grouped EC+B+ entries offer separate illustrations without branching probabilities. See the [IAEA fluorine-18 data](https://www-nds.iaea.org/publications/tecdocs/sti-doc-1063.pdf#page=194).

Choose **Balls** or [Cloud](../particles/?lesson=atom&v=2) for the whole atom. Press **Atom tour** in either view to see the enlarged nucleus change from countable nucleons to a smooth density surface. As the camera pulls back, colored markers appear, one per electron. They fade into 6,000 samples of possible positions. Denser regions show where an electron is more likely to be found. **Resample** changes the positions while keeping the electron count fixed.

The nucleus and electron shells use different display scales. Helium’s tetrahedral arrangement helps us count the nucleons. See the [Berkeley notes on helium](https://bohr.physics.berkeley.edu/classes/221/notes/helium.pdf#page=23).

### Read the shells

In **Balls**, read from the inside out. Each ring counts one principal shell. Each colored segment represents one occupied orbital. A pair of markers shares that orbital. The rings stay face-on as you rotate the nucleus. Electrons do not follow these paths.

Try [neutral copper](../particles/?lesson=atom&isotope=Cu-63). Its shells contain **2, 8, 18, 1** electrons. Reading by color across the rings gives **7 s**, **12 p** and **10 d** electrons. The lone outer electron is in 4s. Select the electron count to see the full configuration, 1s² 2s² 2p⁶ 3s² 3p⁶ 3d¹⁰ 4s¹. Changing the isotope keeps this neutral ground-state configuration.

### Inspect an orbital

Hover over an electron in [Balls](../particles/?lesson=atom&isotope=Fe-56) or a region in [Cloud](../particles/?lesson=atom&v=2&isotope=Fe-56). Tap or click to inspect the angular shape, then tap again to clear it. Select the electron count to browse all occupied orbitals. Try [iron’s 3d orbital](../particles/?lesson=atom&v=2&isotope=Fe-56&orbital=3d_xy) and rotate through its nodal planes. Cyan and coral distinguish opposite signs of the real wavefunction. The overall sign is arbitrary.

We sample the squared [hydrogenic radial functions](https://simons.hec.utah.edu/TheoryPage/BookPDF/Appendix%20B-Hydrogenic%20Orbs.pdf) with the radial volume factor and the squared angular functions in a real spherical harmonic basis. The overview weights orbitals by occupancy and compresses shell radii. Hover previews preserve that scale. In the enlarged shape view and gallery, radius represents the absolute angular amplitude. These plots omit radial nodes so that the lobes and angular nodes stand out. Occupancies use the [NIST neutral configurations](https://math.nist.gov/DFTdata/atomdata/configuration.html) through uranium, with further adjustments for neptunium, curium and lawrencium. We label configurations from lawrencium onward as predicted. For partially filled subshells we choose one orientation and fill singly before pairing.

Hold the pointer still to see the orbital label, shell and electron count. Cloud estimates which occupied orbital contributes most to the density along that line of sight. Several orbitals can overlap at that point. An individual electron has no permanent label. These pictures omit many-electron correlations and relativistic effects.

In Cloud the nucleus is a smooth surface of overlapping Gaussian contributions from the same illustrative nucleon positions used in Balls. Tint follows local proton fraction. Choose **Nucleus** for a closer view of the countable model.

For [Cf-252](../particles/?lesson=atom&v=1&isotope=Cf-252), choose **Play decay** and a mode. The liquid-drop illustration follows the changing nuclear shape. Scrub to inspect the neck before separation. Surface color, light, relative sizes, and the number and directions of emitted particles are illustrative. No fragment yields are calculated.

Remove [one electron from helium](../particles/?lesson=ion). The nucleus still contains two protons, but only one electron remains to balance their charge. The ion now carries one positive elementary charge. Remove both electrons from helium-4 and the bare nucleus is an alpha particle.

[Recombine](../particles/?lesson=ion&v=2) starts with He⁺ and a free electron. In this example the ion binds the electron and emits a photon. This process is called [radiative recombination](https://heasarc.gsfc.nasa.gov/docs/xrayschool-2007/smith_emissionI.pdf#page=23). An isolated positive ion can remain charged. In a plasma, ionization and recombination can both occur.

The blue wave packet represents a free electron and the mint wave represents light. We draw one possible sequence. The slider controls the order of events. It gives no physical timescale or reaction probability.

## Follow a photon

In the [two-slit experiment](../particles/?lesson=photon), choose **Clear** and **Fire 1**. Each dot marks one detection. Start the beam and look for bands where the probability curve peaks. Drag the slits closer together. What happens to the spacing between bright bands?

For small angles, the predicted spacing is approximately λL/d. Here λ is wavelength, L is the distance to the screen and d is the distance between slit centers. **Geometry** lets you change L and the slit width. The width controls how far light spreads. [Slit diffraction](https://labs.phys.utk.edu/mbreinig/phys421/modules/m6/Slit%20interference.html)

**Mark paths** gives the two openings orthogonal polarizations. The paths are **distinguishable** because polarization tells you which slit a photon came through. Only one slit transmits horizontal light. The other transmits vertical light. A detector that accepts both adds their intensities, so the interference bands disappear. [Harvard’s single-photon demonstration](https://sciencedemonstrations.fas.harvard.edu/presentations/single-photon-interference)

The beam starts at 30 detections per second. **Reset** restores the optics and keeps the rate you chose. **Clear** empties the detector and pauses the beam. The wave animation compresses distance and time.

In the [four challenges](../particles/?lesson=photon&mode=challenge), double the band spacing, [identify a slit by polarization](../particles/?lesson=photon&mode=challenge&goal=polarization), recover the bands with a third polarizer, then tune a photon to 3.0 eV. You can also [watch a demonstration](../particles/?lesson=photon&mode=watch).

In the [quantum eraser](../particles/?lesson=photon&mode=challenge&goal=eraser), keep the slit filters crossed. Follow the laser from left to right. The blue bar marks the horizontal slit filter and the gold bar marks the vertical one. The third polarizer, the **analyzer**, sits between the slits and the detector.

Turn the analyzer in the beam, drag its larger dial or use the angle slider. All three control the same filter. The lower panels compare the detector without the analyzer and with it in place. The drawing magnifies the slit separation and the gap between the analyzer and detector for clarity.

**Photons/s** is the average count per second across the whole detector. At the default rate, each slit contributes 15 photons/s. Without the analyzer the detector receives 30 photons/s. Adding the analyzer halves that total. Turning it changes where the 15 photons/s land.

- At 0° the analyzer passes horizontal light alone. At 90° it passes vertical light alone. Each setting selects just one slit.
- At 45° the analyzer transmits half the light from each slit. Both contributions now share the same polarization. The transmitted photons carry no polarization clue to the slit. Bright and dark bands return.
- At 135° the center turns dark. Add this pattern to the 45° pattern and the bands cancel, recovering the original smooth distribution.

The model uses coherent light polarized at 45° incident on identical slits and ideal filters. By [Malus’s law](https://sciencedemonstrations.fas.harvard.edu/presentations/malus-law), the horizontal and vertical contributions transmit fractions cos² θ and sin² θ. They sum to one, so the total transmitted rate equals one slit’s input rate at every angle. The two screens use the same brightness scale. [Frank Rioux’s derivation](https://faculty.csbsju.edu/frioux/two-slit/WhichPathEraser.pdf)

Use the [spectrum](../particles/?lesson=spectrum) to compare photon energy and wavelength. Then try three ways matter can absorb light.

- [Infrared](../particles/?lesson=infrared) can excite a molecular vibration.
- [Visible light](../particles/?lesson=visible) can eject electrons from some surfaces. Switch from red to **More red**, then to **Blue**. The first change adds photons. The second increases the energy of each photon.
- [Ultraviolet](../particles/?lesson=ultraviolet) can excite hydrogen or ionize it. A single photon needs about 13.6 eV to ionize an isolated hydrogen atom in its ground state.

[X-rays and gamma rays](../particles/?lesson=xray-gamma) overlap in energy. We distinguish atomic emission and braking radiation from nuclear transitions in these examples. In astronomy the labels can also refer to energy bands.

## At a sodium surface

[Rotate the crystal](../particles/?lesson=visible) or open its [unit cell](../particles/?lesson=visible&v=3). At room temperature sodium has a body-centered cubic lattice with [428.8 pm spacing](https://www.nda.ac.jp/cc/mse/laboratories/Abe/abe_p004.html). Eight corner sites each contribute one eighth of an atom to the cell. The center contributes one whole atom. We draw an ideal surface and omit the shared electron density.

For a single photon, the maximum kinetic energy of an escaping electron is the photon energy minus the work function. We use [2.46 eV for sodium](https://openstax.org/books/university-physics-volume-3/pages/6-2-photoelectric-effect). A 660 nm photon supplies 1.88 eV. Three such photons arriving separately still fall short individually. A 440 nm photon supplies 2.82 eV, enough for an electron to escape with up to 0.36 eV. The animation illustrates one possible emission. We omit multiphoton processes and variations in surface condition.

Drag to rotate, pinch or scroll to zoom, and double-click to reset. Use Shift while dragging to pan. The keyboard equivalents are the arrows, plus and minus, Home, and Shift with the arrows.

Now [sweep photon energy across silicon](../particles/?lesson=silicon). Absorbing a photon inside a solid does not require an electron to escape the surface. The [silicon methods](silicon.md) explain the transmission curve.

## Compare ion beams

An [accelerator](../particles/?lesson=beams) can deliver a directed beam with a selected energy. A [solid alpha source](../particles/?lesson=alpha-sources) emits particles in many directions with energies set by the decay. Some stop inside the source.

Open [energy loss in water](../particles/?lesson=water). The beamline and ejected electrons illustrate the process. The 1 µm mark shows the unit of path length. We evaluate [stopping power](https://physics.nist.gov/PhysRefData/Star/Text/appendix.html) at one energy without integrating a slowing particle through a finite slab. Each point gives the mean kinetic energy a whole projectile transfers to electrons per micrometer at the selected energy. We compare equal kinetic energy per nucleon, so the speeds nearly match. At 100 MeV per nucleon, the proton carries 100 MeV and iron-56 carries 5,600 MeV.

We used [Geant4 Option 4](https://geant4.web.cern.ch/documentation/dev/plg_html/PhysicsListGuide/electromagnetic/Opt4.html) in liquid water at 1 g/cm³. The [calculation record](../water-stopping.json) lists the seven energies and eight reference comparisons. We include all energy transfers in the ionization process, including energy that secondary electrons carry away. Nuclear collisions and radiative losses are excluded. A local dose calculation would also require transport and a specified mass.

Proton and alpha values differ by less than 0.7% from the [NASA beam table](https://doi.org/10.1371/journal.pbio.3000669.t003) at the three energies checked. Iron-56 falls 1.9% below the [100 MeV per nucleon value](https://three.jsc.nasa.gov/articles/NSRLatBNL.pdf#page=5) and 4.7% above [Brookhaven’s 1,000 MeV per nucleon value](https://www.bnl.gov/nsrl/userguide/beam-ion-species-and-energies.php). These differences describe individual comparisons. They do not establish an uncertainty interval.

## From the Sun to Earth

In [solar plasma](../particles/?lesson=plasma), ions and electrons respond collectively to electric and magnetic fields. Follow [magnetic reconnection](../particles/?lesson=acceleration) to see how magnetic energy can heat the plasma and accelerate electrons. Compare [a flare and a shock](../particles/?lesson=sun) to separate the arrival of light from the arrival of particles.

## Reading the illustrations

The [lesson index](../particles/lessons.json) lists each example and its sources.
The [catalog](../particles/catalog.json) uses the same identifiers and family colors as the Hall of Particles for the seven entries they share.

The spectrum and water sliders select energy. Other lesson sliders show animation progress. Equal playback times
do not imply equal travel times. Colors identify particles. Line width and brightness
help distinguish paths. Neither measures energy deposition.

## Follow the energy

The three photon experiments start by choosing an interaction. In a detector,
the probabilities depend on photon energy and material. [NIST XCOM](https://physics.nist.gov/PhysRefData/Xcom/Text/intro.html)
tabulates photon interaction cross sections. We calculate the energy budget for
a selected process. We do not sample a process from those cross sections.

### Compton scattering

In the [662 keV example](../particles/?id=gamma&mode=compton&energy=662&angle=60&t=1),
rotate the outgoing photon using **Photon angle**. At 60° it carries about
401.76 keV. The recoiling electron receives 260.24 keV of kinetic energy.
If the scattered photon escapes, its energy cannot contribute to the signal
from that detector unless it returns.

We use the [free-electron relation](https://geant4.web.cern.ch/documentation/dev/prm_html/PhysicsReferenceManual/electromagnetic/gamma_incident/compton/compton.html)
with the electron initially at rest. For incident energy E and photon scattering
angle θ, the outgoing photon energy is E′ = E / [1 + (E / mₑc²)(1 − cos θ)].
The electron receives E − E′. Momentum conservation gives its direction.
The two track lengths are illustrative. Binding and initial electron momentum
can change this result in a material.

### Photoelectric absorption

In the [12 keV X-ray example](../particles/?id=xray&mode=photo&energy=12&t=1), absorption
ejects an electron from the innermost shell of a silicon atom. We subtract
the [silicon K edge](https://physics.nist.gov/PhysRefData/XrayMassCoef/ElemTab/z14.html)
of 1.8389 keV and neglect recoil. That leaves 10.1611 keV of kinetic energy.
The vacancy can relax through X-ray emission or Auger electron emission.
We leave that energy unassigned. Below the K edge, other shells remain available.
The shell drawing and emission angle are schematic. See the
[Geant4 photoelectric model](https://geant4.web.cern.ch/documentation/dev/prm_html/PhysicsReferenceManual/electromagnetic/gamma_incident/photoelectric/photoelec.html).

### Pair production

In [silicon-28](../particles/?id=gamma&mode=pair&energy=2000&t=1), we assume a
stationary atom that recoils without internal excitation. The incident photon
must supply two electron rest energies and enough energy for recoil. The
[fixed-target threshold](https://pdg.lbl.gov/2024/reviews/rpp2024-rev-kinematics.pdf)
is 2mₑc²(1 + mₑ/M), about 1022.018 keV for atomic mass M.
Above threshold we report the combined kinetic energy of both leptons and
the recoiling atom. The drawing chooses an illustrative opening angle.
Compare a separate [Geant4 event in aluminum](../collisions/?scene=wall&particle=gamma&moment=impact).

## Magnetic deflection

Compare the [electron](../particles/?id=beta_minus) and [positron](../particles/?id=beta_plus).
Each starts with momentum 100 MeV/c perpendicular to a uniform magnetic field.
At fixed momentum, changing the charge sign reverses the bend. The trajectory
covers 36 cm in vacuum. The [curvature relation](https://indico.cern.ch/event/438866/contributions/1085165/attachments/1257072/1856194/TrackerDesign_ZDrasal.pdf#page=7)
gives radius in meters as momentum in GeV/c divided by 0.299792458 × |q/e| × |B|
for B in tesla. Iron uses a narrower field range to keep the arc visible.
Neutral particles travel straight in this model. A neutron can still interact with a nucleus in matter.

## Displacement in silicon

[Rewind a single displacement](../particles/?id=alpha&count=1&t=0.83) to see
where the highlighted silicon atom started. We construct a
[diamond cubic lattice](https://cmp.df.unipi.it/roddaro/SSPnotes/ch01-bravais.html)
with four nearest neighbors per interior site. The incident alpha particle
can transfer momentum to a silicon nucleus. The pink ring marks the
vacated site. The mint atom occupies an interstitial position between sites.
Together these form a [Frenkel pair](https://indico.cern.ch/event/1068553/contributions/4537999/attachments/2334020/3978045/Silicon-Detector-Basics.pdf#page=22).

For the highlighted collision we choose a recoil direction and use a classical
elastic encounter with approximate masses in the ratio 4 to 28. The subsequent
path, final interstitial site, time and bond changes are illustrative. Raising
the [track count](../particles/?id=alpha&count=512&t=0.46) adds background paths.
It has no physical fluence scale. Predicting damage would require a material model
for energy transfer, atomic displacement, recombination and defect evolution.

In the [silicon lab](silicon.md), we examine photon attenuation, charge induction and displacement damage separately.

The primer does not calculate collected charge, detector efficiency, battery
output or lifetime. **Geant4 replay** opens a separate [saved transport event](collisions.md)
with its own incident energy, material and track cuts.
