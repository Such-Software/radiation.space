import { nuclearProfile } from './woods-saxon.js';

// The starting surface and light nuclei use the Gaussian isosurface from
// Barns & Neutrons. The bulk model uses two fitted Woods–Saxon fields.
// Work in bead-radius units. Cache the volume in object space so orbiting the
// camera only resamples it, and cache that image while the camera is still.
const grid = 48;
const ball = 1.7;
const iso = 0.7;
const cutoff = 2.25 * ball;
const stride = grid * grid;
// Intrinsic axis tilted relative to the camera at rest. Both yaw and pitch
// reveal the deformation without changing the underlying density.
const axisLength = Math.hypot(0.72, -0.62, 0.31);
const polarCosine = (x, y, z) =>
  (0.72 * x - 0.62 * y + 0.31 * z) / (Math.sqrt(x * x + y * y + z * z) * axisLength || 1);
// Use the smaller raster during rotation and the tour's pullback.
let volume, surface, context, lastCamera, lastMerge, lastFocus;

const same = (a, b) => a?.length === b.length && a.every((value, i) => value === b[i]);

function makeVolume(sites, key, profile) {
  const radius = Math.max(...sites.map(({ x, y, z }) => Math.hypot(x, y, z))) + 1;
  const fm = profile && profile.radius / radius;
  const extent = radius + (profile ? (3 * Math.max(profile.ap, profile.an)) / fm : 1.35);
  const spacing = (2 * extent) / (grid - 1);
  const density = new Float32Array(grid ** 3);
  const peak = new Float32Array(density.length);
  const protons = new Float32Array(density.length);

  function weights(center) {
    const start = Math.max(0, Math.ceil((center + extent - cutoff) / spacing));
    const end = Math.min(grid - 1, Math.floor((center + extent + cutoff) / spacing));
    return {
      start,
      values: Array.from({ length: end - start + 1 }, (_, i) =>
        Math.exp(-((((start + i) * spacing - extent - center) / ball) ** 2)),
      ),
    };
  }

  for (const site of sites) {
    const x = weights(site.x),
      y = weights(site.y),
      z = weights(site.z);
    const isProton = site.kind === 'proton';
    for (let k = 0; k < z.values.length; k++) {
      for (let j = 0; j < y.values.length; j++) {
        const yz = y.values[j] * z.values[k];
        const base = (k + z.start) * stride + (j + y.start) * grid + x.start;
        for (let i = 0; i < x.values.length; i++) {
          const weight = yz * x.values[i];
          peak[base + i] = Math.max(peak[base + i], weight);
          if (!profile) {
            density[base + i] += weight;
            if (isProton) protons[base + i] += weight;
          }
        }
      }
    }
  }
  if (profile) {
    // Convert grid distances to fm. At half the reference density the field
    // reaches the same display threshold as the initial schematic spheres.
    const factor = (2 * iso) / (profile.p0 + profile.n0);
    const mid = (grid - 1) / 2;
    for (let i = 0; i < density.length; i++) {
      const x = (i % grid) - mid;
      const y = (Math.floor(i / grid) % grid) - mid;
      const z = Math.floor(i / stride) - mid;
      const length = Math.sqrt(x * x + y * y + z * z);
      const r = length * spacing * fm;
      const scale = profile.shape(polarCosine(x, y, z));
      protons[i] = factor * profile.proton(r, scale);
      density[i] = protons[i] + factor * profile.neutron(r, scale);
    }
  }
  // Use the outermost occupied sample to compensate for the extra width
  // of overlapping tails. This keeps framing independent of the camera.
  let radiusSquared = 0;
  for (let i = 0; !profile && i < density.length; i++) {
    if (density[i] < iso) continue;
    const x = (i % grid) * spacing - extent;
    const y = (Math.floor(i / grid) % grid) * spacing - extent;
    const z = Math.floor(i / stride) * spacing - extent;
    radiusSquared = Math.max(radiusSquared, x * x + y * y + z * z);
  }
  const spread = Math.max(0, Math.sqrt(radiusSquared) - radius);
  return {
    key,
    extent,
    radius,
    spread,
    spacing,
    density,
    peak,
    protons,
    profile,
    field: new Float32Array(density.length),
  };
}

function sample(data, x, y, z) {
  const i = Math.floor(x),
    j = Math.floor(y),
    k = Math.floor(z);
  if (i < 0 || j < 0 || k < 0 || i >= grid - 1 || j >= grid - 1 || k >= grid - 1) return 0;
  const u = x - i,
    v = y - j,
    w = z - k;
  const p = i + j * grid + k * stride;
  const a = data[p] * (1 - u) + data[p + 1] * u;
  const b = data[p + grid] * (1 - u) + data[p + grid + 1] * u;
  const d = data[p + stride] * (1 - u) + data[p + stride + 1] * u;
  const e = data[p + stride + grid] * (1 - u) + data[p + stride + grid + 1] * u;
  return (a * (1 - v) + b * v) * (1 - w) + (d * (1 - v) + e * v) * w;
}

function paint(camera, merge, focus, pixels) {
  const { density: sum, peak, field: density, protons, spacing, profile } = volume;
  // Trace half the reference density for the selected species or their sum.
  const pScale = profile ? (profile.p0 + profile.n0) / profile.p0 : 1;
  const nScale = profile ? (profile.p0 + profile.n0) / profile.n0 : 1;
  // The maximum over Gaussian sites traces the initial schematic spheres.
  // The tour interpolates between two illustrations, not physical motion.
  for (let i = 0; i < sum.length; i++)
    density[i] =
      focus === 'proton'
        ? protons[i] * pScale
        : focus === 'neutron'
          ? (sum[i] - protons[i]) * nScale
          : peak[i] + merge * (sum[i] - peak[i]);
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = camera;
  const midpoint = (grid - 1) / 2;
  const step = 0.94;
  const epsilon = Math.min(1, 0.24 / spacing);
  const footprint = (grid - 1) / pixels;
  // A conservative band around the isosurface, in density units. Once
  // the ray is this far inside the surface the entire pixel is covered.
  const edgeBand = footprint * 0.5;
  const green = focus === 'neutron' ? 223 : 148;
  const blue = focus === 'neutron' ? 185 : 110;
  const image = context.createImageData(pixels, pixels);
  const { data } = image;
  for (let row = 0; row < pixels; row++) {
    const v = (((row + 0.5) / pixels) * 2 - 1) * midpoint;
    for (let col = 0; col < pixels; col++) {
      const u = (((col + 0.5) / pixels) * 2 - 1) * midpoint;
      const limit = midpoint ** 2 - u ** 2 - v ** 2;
      if (limit <= 0) continue;
      const edge = Math.sqrt(limit);
      const x0 = midpoint + xx * u + xy * v;
      const y0 = midpoint + yx * u + yy * v;
      const z0 = midpoint + zx * u + zy * v;
      let prior = 0,
        peakValue = 0,
        peakDepth = 0,
        crossing;
      const i = 4 * (row * pixels + col);
      for (let depth = edge; depth > -edge; depth -= step) {
        const value = sample(density, x0 + xz * depth, y0 + yz * depth, z0 + zz * depth);
        if (value > peakValue) {
          peakValue = value;
          peakDepth = depth;
        }
        if (value >= iso) {
          // Shade the first crossing. Keep sampling grazing rays for
          // coverage so a second lobe behind the first stays opaque.
          crossing ??= depth + (step * (value - iso)) / (value - prior);
          if (value >= iso + edgeBand) break;
        }
        prior = value;
      }
      // In the diffuse tail only the peak along this sight line matters.
      if (peakValue < iso - edgeBand) {
        if (!peakValue || !merge) continue;
        data[i] = 255;
        data[i + 1] = green;
        data[i + 2] = blue;
        data[i + 3] = 104 * merge * (peakValue / iso) ** 2;
        continue;
      }
      const depth = crossing ?? peakDepth;
      const x = x0 + xz * depth,
        y = y0 + yz * depth,
        z = z0 + zz * depth;
      const nx = sample(density, x - epsilon, y, z) - sample(density, x + epsilon, y, z);
      const ny = sample(density, x, y - epsilon, z) - sample(density, x, y + epsilon, z);
      const nz = sample(density, x, y, z - epsilon) - sample(density, x, y, z + epsilon);
      const length = Math.hypot(nx, ny, nz) || 1;
      const screenX = (nx * xx + ny * yx + nz * zx) / length;
      const screenY = (nx * xy + ny * yy + nz * zy) / length;
      const facing = crossing === undefined ? 0 : Math.max(0, (nx * xz + ny * yz + nz * zz) / length);
      // At the silhouette a ray grazes the surface. Estimate how much of
      // this pixel lies inside by measuring peak density relative to the
      // threshold in units of one pixel's change across the gradient.
      let coverage = 1;
      if (peakValue < iso + edgeBand) {
        const width = Math.min(edgeBand, (footprint * length) / (2 * epsilon));
        const t = Math.max(0, Math.min(1, 0.5 + (peakValue - iso) / (2 * width)));
        coverage = t * t * (3 - 2 * t);
      }
      const lit = Math.max(0, -0.47 * screenX - 0.55 * screenY + 0.69 * facing);
      const specular = Math.max(0, -0.26 * screenX - 0.3 * screenY + 0.92 * facing) ** 18;
      const rim = (1 - facing) ** 2.4;
      const proton =
        focus === 'proton'
          ? 1
          : focus === 'neutron'
            ? 0
            : Math.min(1, sample(protons, x, y, z) / Math.max(1e-6, sample(sum, x, y, z)));
      // Faint latitude guides follow the actual half-density surface. They
      // give the eye a fixed equator to follow when turning the nucleus.
      const bulk = profile ? merge : 0;
      let guide = 0;
      if (bulk && pixels >= 224) {
        const u = Math.abs(polarCosine(x - midpoint, y - midpoint, z - midpoint));
        const band = Math.min(u, Math.abs(u - 0.5), Math.abs(u - Math.sqrt(0.75)));
        guide = (u < 0.25 ? 62 : 32) * bulk * Math.sqrt(facing) * Math.exp(-(((band * pixels) / 2.6) ** 2));
      }
      const shade = 0.3 + 0.77 * lit;
      const glow = bulk * (1 - facing) ** 1.4;
      // Blend in premultiplied alpha so the warm halo cannot leave a
      // dark fringe over either the sky or the electron cloud.
      const surfaceAlpha = coverage * Math.min(255, 155 + facing * 400 - merge * rim * 50);
      const haloAlpha = (1 - coverage) * 104 * merge * Math.min(1, peakValue / iso) ** 2;
      const alpha = surfaceAlpha + haloAlpha;
      if (!alpha) continue;
      const body = surfaceAlpha / alpha,
        tail = 1 - body;
      data[i] =
        body * ((240 - 12 * proton) * shade + 56 * specular + 32 * rim + 135 * glow + guide) + tail * 255;
      data[i + 1] =
        body * ((223 - 130 * proton - bulk * 30) * shade + 61 * specular + 45 * rim + 53 * glow + guide) +
        tail * green;
      data[i + 2] =
        body * ((185 - 114 * proton - bulk * 23) * shade + 67 * specular + 78 * rim + 22 * glow + guide) +
        tail * blue;
      data[i + 3] = alpha;
    }
  }
  context.putImageData(image, 0, 0);
}

export function drawNuclearDensity(c, cx, cy, r, sites, project, merge = 1, focus = null, pixels = 224) {
  if (!sites.length || !(r > 0)) return;
  const key = sites.flatMap(({ x, y, z, kind }) => [x, y, z, kind]);
  if (!same(volume?.key, key)) {
    const profile = nuclearProfile({ a: sites.length, z: sites.filter((p) => p.kind === 'proton').length });
    volume = makeVolume(sites, key, profile);
    lastCamera = undefined;
  }
  const camera = [
    project({ x: 1, y: 0, z: 0 }),
    project({ x: 0, y: 1, z: 0 }),
    project({ x: 0, y: 0, z: 1 }),
  ].flatMap(({ x, y, z }) => [x, y, z]);
  if (sites.length === 1) merge = 1;
  if (!surface) {
    surface = document.createElement('canvas');
    context = surface.getContext('2d');
  }
  if (surface.width !== pixels) {
    surface.width = surface.height = pixels;
    lastCamera = undefined;
  }
  if (focus !== lastFocus || merge !== lastMerge || !same(lastCamera, camera)) {
    paint(camera, merge, focus, pixels);
    lastFocus = focus;
    lastMerge = merge;
    lastCamera = camera;
  }
  const displayRadius = (r * volume.extent) / (volume.radius + volume.spread * merge);
  c.drawImage(surface, cx - displayRadius, cy - displayRadius, 2 * displayRadius, 2 * displayRadius);
}
