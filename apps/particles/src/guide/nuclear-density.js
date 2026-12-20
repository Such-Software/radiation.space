// Adapted from the Gaussian isosurface in Barns & Neutrons' nucleus_metaball shader.
// Work in bead-radius units. Cache the volume in object space so orbiting the
// camera only resamples it, and cache that image while the camera is still.
const grid = 48;
const ball = 1.7;
const iso = 0.7;
const cutoff = 2.25 * ball;
const stride = grid * grid;
// Use the smaller raster during rotation and the tour's pullback.
let volume, surface, context, lastCamera, lastMerge, lastFocus;

const same = (a, b) => a?.length === b.length && a.every((value, i) => value === b[i]);

function makeVolume(sites, key) {
  const extent = Math.max(...sites.map(({ x, y, z }) => Math.hypot(x, y, z))) + 2.35;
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
          density[base + i] += weight;
          if (isProton) protons[base + i] += weight;
        }
      }
    }
  }
  // Use the outermost occupied sample to compensate for the extra width
  // of overlapping tails. This keeps framing independent of the camera.
  let radiusSquared = 0;
  for (let i = 0; i < density.length; i++) {
    if (density[i] < iso) continue;
    const x = (i % grid) * spacing - extent;
    const y = (Math.floor(i / grid) % grid) * spacing - extent;
    const z = Math.floor(i / stride) * spacing - extent;
    radiusSquared = Math.max(radiusSquared, x * x + y * y + z * z);
  }
  const radius = extent - 1.35;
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
  const { density: sum, peak, field: density, protons, spacing } = volume;
  // A single Gaussian crosses iso at one bead radius. The maximum over
  // sites therefore traces the original spheres. Add the neighbors'
  // contributions continuously until this is the summed nuclear field.
  for (let i = 0; i < sum.length; i++)
    density[i] =
      focus === 'proton'
        ? protons[i]
        : focus === 'neutron'
          ? sum[i] - protons[i]
          : peak[i] + merge * (sum[i] - peak[i]);
  const [xx, xy, xz, yx, yy, yz, zx, zy, zz] = camera;
  const midpoint = (grid - 1) / 2;
  const step = 0.94;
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
        haze = 0;
      const i = 4 * (row * pixels + col);
      for (let depth = edge; depth > -edge; depth -= step) {
        let x = x0 + xz * depth,
          y = y0 + yz * depth,
          z = z0 + zz * depth;
        const densityHere = sample(density, x, y, z);
        if (densityHere < iso) {
          haze = Math.max(haze, densityHere);
          prior = densityHere;
          continue;
        }
        // Refine the first crossing, then use the outward density gradient for light.
        const offset = (step * (densityHere - iso)) / (densityHere - prior);
        x += xz * offset;
        y += yz * offset;
        z += zz * offset;
        const epsilon = Math.min(1, 0.24 / spacing);
        const nx = sample(density, x - epsilon, y, z) - sample(density, x + epsilon, y, z);
        const ny = sample(density, x, y - epsilon, z) - sample(density, x, y + epsilon, z);
        const nz = sample(density, x, y, z - epsilon) - sample(density, x, y, z + epsilon);
        const length = Math.hypot(nx, ny, nz) || 1;
        const screenX = (nx * xx + ny * yx + nz * zx) / length;
        const screenY = (nx * xy + ny * yy + nz * zy) / length;
        const facing = Math.max(0, (nx * xz + ny * yz + nz * zz) / length);
        const lit = Math.max(0, -0.47 * screenX - 0.55 * screenY + 0.69 * facing);
        const specular = Math.max(0, -0.26 * screenX - 0.3 * screenY + 0.92 * facing) ** 18;
        const rim = (1 - facing) ** 2.4;
        const proton =
          focus === 'proton'
            ? 1
            : focus === 'neutron'
              ? 0
              : Math.min(1, sample(protons, x, y, z) / Math.max(iso, sample(sum, x, y, z)));
        const shade = 0.36 + 0.72 * lit;
        data[i] = (232 - 12 * proton) * shade + 42 * specular + 19 * rim;
        data[i + 1] = (211 - 111 * proton) * shade + 44 * specular + 32 * rim;
        data[i + 2] = (169 - 89 * proton) * shade + 48 * specular + 63 * rim;
        data[i + 3] = Math.min(255, 155 + facing * 400 - merge * rim * 50);
        break;
      }
      // Let the diffuse nuclear surface fade into its own Gaussian tails.
      // Use the peak along this sight line, so the halo follows the shape
      // on rotation and does not duplicate the rendered density inside.
      if (!data[i + 3] && haze && merge) {
        data[i] = 255;
        data[i + 1] = 174;
        data[i + 2] = 122;
        data[i + 3] = 88 * merge * (haze / iso) ** 2;
      }
    }
  }
  context.putImageData(image, 0, 0);
}

export function drawNuclearDensity(c, cx, cy, r, sites, project, merge = 1, focus = null, pixels = 224) {
  if (!sites.length || !(r > 0)) return;
  const key = sites.flatMap(({ x, y, z, kind }) => [x, y, z, kind]);
  if (!same(volume?.key, key)) {
    volume = makeVolume(sites, key);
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
