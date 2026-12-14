# Rebuilding the globe maps

> Status: stable · Updated 2026-12-13 · Applies to: 3D globe textures for the Moon and planets

Use the high resolution (2k) downloads from [Solar System Scope](https://www.solarsystemscope.com/textures/).
Keep the CC BY 4.0 credits in NOTICE and the wiki. From the repository root, with curl and
cwebp installed, run the following commands.

```sh
set -eu
src=https://www.solarsystemscope.com/textures/download
cache="$HOME/Build/radiation.space/planet-maps"
dest=site/static/textures
mkdir -p "$cache"
for name in mercury venus_atmosphere mars jupiter saturn uranus neptune moon; do
  curl -fsSL "$src/2k_$name.jpg" -o "$cache/$name.jpg"
  cwebp -quiet -q 88 -m 6 "$cache/$name.jpg" -o "$dest/${name%_atmosphere}-2k.webp"
done
curl -fsSL "$src/2k_saturn_ring_alpha.png" -o "$dest/saturn-rings.png"
```

The images are equirectangular. The ring map runs from the inner edge on the left to the
outer edge on the right. Surface shading and ring shadows come from the current solar
direction. JPL's J2000 constants give approximate spin, tilt and flattening. These textures
are for visual orientation, with reconstructed areas and enhanced saturation. They play
no role in the radiation calculations.
