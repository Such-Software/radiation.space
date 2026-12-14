import * as THREE from 'three';
import { jdOf, OBLIQ } from '../astro.js';
import { zSphere } from '../earth.js';

// JPL NAIF pck00011.tpc, J2000 terms. Pole RA, declination, prime meridian,
// degrees/day, polar-to-equatorial radius ratio. An illustration of the spin,
// omitting precession, libration, differential rotation and weather.
const POLES = {
  mercury: [281.0103, 61.4155, 329.5988, 6.1385108, 2438.26 / 2440.53],
  venus: [272.76, 67.16, 160.2, -1.4813688, 1],
  mars: [317.2692, 54.4325, 176.04986, 350.89198244, 3376.2 / 3396.19],
  jupiter: [268.0566, 64.4953, 284.95, 870.536, 66854 / 71492],
  saturn: [40.589, 83.537, 38.9, 810.7939024, 54364 / 60268],
  uranus: [257.311, -15.175, 203.81, -501.1600928, 24973 / 25559],
  neptune: [299.36, 43.46, 249.978, 541.1397757, 24341 / 24764],
};
const D2R = Math.PI / 180;
const Z = new THREE.Vector3(0, 0, 1);
const X = new THREE.Vector3(1, 0, 0);

export function bodyFrame(key) {
  if (key === 'moon') return { orientation: new THREE.Quaternion(), ratio: 1 };
  const [ra, dec, , , ratio] = POLES[key];
  const orientation = new THREE.Quaternion()
    .setFromAxisAngle(X, -OBLIQ)
    .multiply(new THREE.Quaternion().setFromAxisAngle(Z, (90 + ra) * D2R))
    .multiply(new THREE.Quaternion().setFromAxisAngle(X, (90 - dec) * D2R));
  return { orientation, ratio };
}

export function spin(key, ms, pos, earth) {
  if (key === 'moon') return Math.atan2(earth[1] - pos[1], earth[0] - pos[0]);
  const [, , phase, rate] = POLES[key];
  return ((phase + rate * (jdOf(ms) - 2451545)) % 360) * D2R;
}

// Position in the body's equatorial frame. The sphere is squashed in object
// space, so the shadow ray tests below work in the same units as the rings.
const vertex = `
  #include <common>
  #include <logdepthbuf_pars_vertex>
  varying vec3 vP, vN, vEye;
  varying vec2 vUv;
  void main() {
    vP = position;
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.);
    vN = normalMatrix * normal;
    vEye = -mv.xyz;
    gl_Position = projectionMatrix * mv;
    #include <logdepthbuf_vertex>
  }`;
const shared = `
  #include <common>
  #include <logdepthbuf_pars_fragment>
  varying vec3 vP, vN, vEye;
  varying vec2 vUv;
  uniform vec3 uSun, uColor;
  uniform float uRatio, uSpin;
  uniform bool uMapped, uRingMap;
  uniform sampler2D uMap, uRings;
  vec4 bands(float r) {
    float u = (r - 1.24) / (2.27 - 1.24);
    if (u < 0. || u > 1.) return vec4(0.);
    return uRingMap ? texture2D(uRings, vec2(u,.5)) : vec4(.68,.57,.41,.42);
  }
  void main() {
    #include <logdepthbuf_fragment>
  `;
const end = `
    #include <colorspace_fragment>
  }`;
const surface =
  shared +
  `
    vec3 n = normalize(vec3(vP.xy, vP.z / (uRatio*uRatio)));
    float day = dot(n, uSun);
    vec3 albedo = uMapped ? texture2D(uMap, vUv - vec2(uSpin, 0.)).rgb : uColor;
    float light = pow(max(day,0.), .75);
    #ifdef RINGED
      // Where does a ray from this point to the Sun cross the equator?
      if (vP.z * uSun.z < 0.) {
        vec2 q = vP.xy - uSun.xy * (vP.z / uSun.z);
        light *= 1. - .84 * bands(length(q)).a;
      }
    #endif
    vec3 rgb = albedo * (.037 + 1.14 * light);
    #ifdef HAZE
      float limb = 1. - clamp(dot(normalize(vN), normalize(vEye)), 0., 1.);
      rgb += uColor * (.04 + .48 * smoothstep(-.15,.5,day)) * pow(limb, 3.);
    #endif
    gl_FragColor = vec4(rgb,1.);
  ` +
  end;
const rings =
  shared +
  `
    vec4 band = bands(length(vP.xy));
    // Cast the planet's shadow on the rings in a unit-sphere frame.
    vec3 ray = normalize(vec3(uSun.xy, uSun.z / uRatio));
    float separation = length(vP - ray * min(dot(vP, ray), 0.));
    float lit = smoothstep(.99, 1.01, separation);
    gl_FragColor = vec4(band.rgb * (.10 + 1.45 * lit), band.a);
  ` +
  end;

export function planet(def, tier) {
  const { key } = def;
  const { orientation, ratio } = bodyFrame(key);
  const inverse = orientation.clone().invert();
  const group = new THREE.Group();
  group.quaternion.copy(orientation);
  const uniforms = {
    uSun: { value: new THREE.Vector3() },
    uSpin: { value: 0 },
    uColor: { value: new THREE.Color(def.color) },
    uRatio: { value: ratio },
    uMap: { value: null },
    uMapped: { value: false },
    uRings: { value: null },
    uRingMap: { value: false },
  };
  const defines = {};
  if (key === 'saturn') defines.RINGED = 1;
  if (key !== 'mercury' && key !== 'moon') defines.HAZE = 1;
  const material = new THREE.ShaderMaterial({
    vertexShader: vertex,
    fragmentShader: surface,
    uniforms,
    defines,
  });
  const geometry = zSphere(1, 128, 64).scale(1, 1, ratio);
  group.add(new THREE.Mesh(geometry, material));
  if (key === 'saturn') {
    group.add(
      new THREE.Mesh(
        new THREE.RingGeometry(1.24, 2.27, 192),
        new THREE.ShaderMaterial({
          vertexShader: vertex,
          fragmentShader: rings,
          uniforms,
          transparent: true,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
      ),
    );
  }
  // Load only when visiting this planet. Downsample during decode for modest
  // devices. A missing file (such as in a standalone HTML build) leaves the tint.
  let requested = false;
  async function load(file, isRing = false) {
    try {
      const options = { imageOrientation: 'flipY' };
      if (tier === 'low' && !isRing) Object.assign(options, { resizeWidth: 1024, resizeHeight: 512 });
      const bitmap = await new THREE.ImageBitmapLoader()
        .setOptions(options)
        .loadAsync(new URL('textures/' + file, document.baseURI).href);
      const map = new THREE.CanvasTexture(bitmap);
      map.colorSpace = THREE.SRGBColorSpace;
      if (!isRing) map.wrapS = THREE.RepeatWrapping;
      uniforms[isRing ? 'uRings' : 'uMap'].value = map;
      uniforms[isRing ? 'uRingMap' : 'uMapped'].value = true;
    } catch (e) {
      console.warn(file, e?.message || e);
    }
  }
  function update(ms, position, earth, close) {
    if (close && !requested && location.protocol !== 'file:') {
      requested = true;
      load(key + '-2k.webp');
      if (key === 'saturn') load('saturn-rings.png', true);
    }
    uniforms.uSun.value.fromArray(position).negate().normalize().applyQuaternion(inverse);
    uniforms.uSpin.value = spin(key, ms, position, earth) / (2 * Math.PI);
  }
  return { def, group, update };
}
