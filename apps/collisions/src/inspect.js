import * as T from 'three';

export const projectiles = { Fe56: 'Iron-56', proton: 'Proton', alpha: 'Helium-4', gamma: 'Gamma ray' };
const names = {
  ...projectiles,
  gamma: 'Photon',
  alpha: 'Alpha particle',
  'e-': 'Electron',
  'e+': 'Positron',
  'pi+': 'Positive pion',
  'pi-': 'Negative pion',
  pi0: 'Neutral pion',
  'mu+': 'Positive muon',
  'mu-': 'Negative muon',
  Mg25: 'Magnesium-25',
  He3: 'Helium-3',
  eta_prime: 'Eta prime',
  Ti47: 'Titanium-47',
  C10: 'Carbon-10',
  C12: 'Carbon-12',
  B10: 'Boron-10',
  B11: 'Boron-11',
  O14: 'Oxygen-14',
  O16: 'Oxygen-16',
  'kaon+': 'Positive kaon',
  'kaon-': 'Negative kaon',
};
export function particleName({ species }) {
  return names[species] ?? species[0].toUpperCase() + species.slice(1);
}
export function describe(track, parent) {
  const name = particleName(track);
  const immediate = track.via?.[0] ?? parent;
  const origin = immediate ? particleName(immediate) + ' → ' : '';
  return origin + name + ' · ' + birthEnergy(track);
}
export function birthEnergy(track) {
  const mev = track.energyMeV;
  const energy =
    mev >= 1000
      ? +(mev / 1000).toPrecision(3) + ' GeV'
      : mev >= 1
        ? +mev.toPrecision(3) + ' MeV'
        : +(mev * 1000).toPrecision(3) + ' keV';
  return energy + ' at birth';
}

// Project the same stretched, time-clipped segments as the vertex shader.
// A world-space ray tolerance would change with the camera distance.
export function picker(mesh, camera, uniforms) {
  const matrix = new T.Matrix4(),
    p = new T.Vector4(),
    q = new T.Vector4();
  const { a, b, trackId, groupId, role } = mesh.geometry.attributes;
  return (x, y, radius) => {
    const { x: w, y: h } = uniforms.size.value;
    const time = uniforms.clock.value,
      s = uniforms.spread.value,
      focus = uniforms.focus.value;
    matrix.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
    let best = radius * radius,
      id = -1;
    for (let i = 0; i < a.count; i++) {
      const start = a.getW(i),
        end = b.getW(i),
        group = groupId.getX(i);
      if (time < start) continue;
      if (uniforms.historyOn?.value) {
        if (role.getX(i) === 0) continue;
      } else if (
        trackId.getX(i) !== 0 &&
        focus !== -1 &&
        (focus === -2 ? group < 100 : group % 100 !== focus)
      )
        continue;
      p.set(a.getX(i) * s, a.getY(i), a.getZ(i) * s, 1);
      q.set(b.getX(i) * s, b.getY(i), b.getZ(i) * s, 1);
      if (start < 0) {
        const entry = mesh.material.uniforms.entry.value;
        if (entry.x <= entry.y) continue;
        p.y = entry.x;
        q.y = entry.y;
      } else if (time < end) q.lerp(p, (end - time) / (end - start));
      p.applyMatrix4(matrix);
      q.applyMatrix4(matrix);
      if (p.w < 0.005 || q.w < 0.005) continue;
      const dx = ((q.x / q.w - p.x / p.w) * w) / 2,
        dy = ((p.y / p.w - q.y / q.w) * h) / 2;
      const rx = x - ((1 + p.x / p.w) * w) / 2,
        ry = y - ((1 - p.y / p.w) * h) / 2;
      const f = T.MathUtils.clamp((rx * dx + ry * dy) / (dx * dx + dy * dy || 1), 0, 1);
      const d = (rx - f * dx) ** 2 + (ry - f * dy) ** 2;
      if (d < best) {
        best = d;
        id = trackId.getX(i);
      }
    }
    return id;
  };
}
