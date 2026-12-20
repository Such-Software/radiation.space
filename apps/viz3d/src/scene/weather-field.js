// A reading at L1 gives a direction, not a map of spatial variations.
// Repeat unit arrows upstream of the bow shock as a schematic.
import * as THREE from 'three';
import { rsApp } from '../now/rsapp.js';
import { R_E_AU } from '../astro.js';

function arrowMesh() {
  const shape = [
    [0, 0],
    [0.022, 0],
    [0.022, 0.69],
    [0.093, 0.69],
    [0, 1],
  ].map(([r, y]) => new THREE.Vector2(r, y));
  const mesh = new THREE.InstancedMesh(
    new THREE.LatheGeometry(shape, 10),
    new THREE.MeshBasicMaterial({ transparent: true, opacity: 0.8, depthWrite: false }),
    63,
  );
  mesh.frustumCulled = false;
  mesh.visible = false;
  return mesh;
}

// A fixed side view keeps the direction readable even when the camera
// looks down the field, is far from Earth, or sits behind a phone sheet.
function diagram(direction) {
  const wind = direction === 'wind';
  const paths = wind ? 'M0 0h15m-4-4 4 4-4 4' : 'M0 8V-8m-4 4 4-4 4 4';
  const turn = direction === 'south' ? 180 : 0;
  let arrows = '';
  if (wind || direction === 'north' || direction === 'south') {
    for (let j = -1; j <= 1; j++)
      for (let i = 0; i < 2; i++)
        arrows += `<path transform="translate(${wind ? 4 + 23 * i : 10 + 22 * i} ${37 + 24 * j}) rotate(${turn})" d="${paths}"/>`;
  }
  return (
    '<svg aria-hidden="true" viewBox="0 0 100 74" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">' +
    arrows +
    '<path stroke="#6baee0" opacity=".6" d="M87 3C35 12 35 62 87 71"/><circle fill="#174b70" stroke="#94dbff" cx="79" cy="37" r="11"/><path stroke="#83e1cc" d="M73 31l7 2-2 5-6-2m17 1-6 1-2 5"/></svg>'
  );
}

export function installWeatherField(app) {
  const { earth, st } = app,
    rs = rsApp(),
    key = app.$('field-key');
  const mesh = arrowMesh();
  earth.gse.add(mesh);
  const glyph = new THREE.Object3D(),
    axis = new THREE.Vector3(0, 1, 0),
    dir = new THREE.Vector3();
  const inv = new THREE.Quaternion();
  const eye = new THREE.Vector3(),
    forward = new THREE.Vector3();
  let selection,
    framing = false;
  function select(value) {
    selection = value;
    const wind = value?.key === 'wind';
    key.hidden = !wind && value?.key !== 'mag';
    if (key.hidden) return;
    app.endHighlight?.();
    const bz = value.bz;
    const direction = wind
      ? 'wind'
      : !Number.isFinite(bz)
        ? 'missing'
        : bz > 0
          ? 'north'
          : bz < 0
            ? 'south'
            : 'zero';
    if (key.dataset.direction === direction) return;
    key.dataset.direction = direction;
    const title = {
      wind: 'Sun → Earth',
      north: 'Bz points north',
      south: 'Bz points south',
      zero: 'Bz is zero',
      missing: 'No current Bz reading',
    }[direction];
    const description = wind
      ? 'Arrows show the solar wind’s direction.'
      : direction === 'missing'
        ? 'Direction unavailable for this time.'
        : 'North–south component of the solar wind’s magnetic field (GSM).';
    key.innerHTML = diagram(direction) + '<div><b>' + title + '</b><br>' + description + '</div>';
  }
  rs.on('weather-field', select);
  select(rs.last('weather-field'));
  return ({ sE, dist, eP }) => {
    const selected = selection?.key;
    const preview = !!app.emph?.ids.has('sw');
    const wind = app.spotId ? app.spotId === 'sw' : selected === 'wind';
    const bz = selection?.bz;
    const showBz = selected === 'mag' && !app.spotId && Number.isFinite(bz) && bz !== 0;
    const magnetic = showBz && !preview;
    const active = !app.storm.active && !app.tour && (!app.emph || preview);
    if (!framing && !wind && selected !== 'mag' && !preview) {
      mesh.visible = false;
      return null;
    }
    const distance = dist(eP) / (sE * R_E_AU);
    // Selection, never a passing hover, reveals the upstream region in an
    // Earth overview. Keep close inspections and other destinations intact.
    const requested = wind || showBz;
    if (requested !== framing) {
      framing = requested;
      if (!requested) app.frameWeather(null);
      else if (
        st.focus === 'earth' &&
        !st.follow &&
        !app.flight &&
        !app.tour &&
        !app.storm.active &&
        distance >= 18 &&
        distance < 90
      ) {
        const aspect = Math.min(1.35, app.three.camera.aspect);
        const reach =
          (1.3 * earth.mp.r0 + 9) / (Math.tan(THREE.MathUtils.degToRad(app.three.camera.fov / 2)) * aspect) +
          6;
        app.frameWeather(Math.min(90, reach) * R_E_AU);
      }
    }
    mesh.visible = active && (wind || preview || magnetic) && distance > 10 && distance < 160 && sE < 40;
    if (mesh.visible) {
      const camera = app.three.camera;
      inv.copy(earth.gse.quaternion).invert();
      eye
        .copy(camera.position)
        .sub(earth.root.position)
        .applyQuaternion(inv)
        .divideScalar(sE * R_E_AU);
      forward.set(0, 0, -1).applyQuaternion(camera.quaternion).applyQuaternion(inv);
      if (magnetic) {
        // GSM +Z is the north dipole projected perpendicular to Earth–Sun.
        dir
          .set(0, 0, 1)
          .applyQuaternion(earth.magC.quaternion)
          .applyQuaternion(earth.geo.quaternion)
          .applyQuaternion(earth.eq.quaternion)
          .applyQuaternion(inv);
        dir.x = 0;
        dir.normalize().multiplyScalar(Math.sign(bz));
      } else dir.set(-1, 0, 0);
      glyph.quaternion.setFromUnitVectors(axis, dir);
      mesh.material.color.set(magnetic ? (bz > 0 ? 0x77deff : 0xffac77) : 0xff8875);
      const nose = 1.3 * earth.mp.r0;
      let i = 0;
      for (let j = -3; j <= 3; j++)
        for (let k = 0; k < 9; k++) {
          const phase = magnetic || app.reducedMotion ? 0.5 : (st.flow * 0.35 + (j + 3) * 0.08) % 1;
          const z = j * 3.5,
            y = (Math.floor(k / 3) - 1) * 13;
          // Arc the front of the sheet around the same conic as earth.js.
          const lateral2 = y * y + z * z;
          const p = nose * 1.81;
          const shockX =
            (p * p - lateral2) / (p * 0.81 + Math.sqrt(Math.max(0, p * p - (1 - 0.81 ** 2) * lateral2)));
          const lane = (k % 3) + 1 - phase;
          glyph.position.set(shockX + 1.55 + 3.5 * lane, y, z);
          // Cap apparent size near the camera. Arrow length never encodes speed or strength.
          const depth = forward.dot(glyph.position) - forward.dot(eye);
          const fade = Math.min(1, lane * 3, (3 - lane) * 3);
          const length = Math.max(0.001, Math.min(2.1, depth * 0.047) * fade);
          glyph.position.addScaledVector(dir, -length / 2);
          glyph.scale.setScalar(length);
          glyph.updateMatrix();
          mesh.setMatrixAt(i++, glyph.matrix);
        }
      mesh.instanceMatrix.needsUpdate = true;
    }
    return active && (wind || preview) && !!app.layers['sw|0']
      ? 'wind'
      : selected === 'mag' || wind
        ? 'field'
        : null;
  };
}
