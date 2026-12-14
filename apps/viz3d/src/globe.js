// The Earth's surface: NASA's Blue Marble by day and Black Marble (city lights) by night, a sea
// that glints, and the atmosphere as a thin blue rim. The globe starts with the drawn coastline
// map (earth.js), which needs no download, and takes the photographs when they arrive: the page
// never waits for them. A phone or a weak device (scene/tier.js) asks for the 2048-pixel maps, a
// desktop for the 4096-pixel ones.
import * as THREE from 'three';

/** The maps under the site root (site/static/textures/, from NASA Visible Earth, public domain). */
const MAPS = {
  full: { day: 'textures/earth-day-4k.webp', night: 'textures/earth-night-4k.webp' },
  low: { day: 'textures/earth-day-2k.webp', night: 'textures/earth-night-2k.webp' },
};

/**
 * The globe's material: a standard lit material with three additions in its shader. The night map
 * shows only on the side away from the Sun; water (read from the day map's color) is smoother
 * than land, so the Sun glints on it; and the lit limb picks up the blue of the air.
 * @param {THREE.Texture} placeholder  the drawn map, shown until the photographs load
 */
export function globeMaterial(placeholder) {
  const m = new THREE.MeshStandardMaterial({
    map: placeholder,
    roughness: 0.9,
    metalness: 0,
    emissive: 0x000000,
  });
  m.userData.photo = { value: 0 };
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPhoto = m.userData.photo;
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform float uPhoto;\nfloat rsDay = 1.0;')
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
  float rsSea = uPhoto * smoothstep(0.015, 0.09, diffuseColor.b - max(diffuseColor.r, diffuseColor.g));
  roughnessFactor = mix(roughnessFactor, 0.42, rsSea);`,
      )
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
  #if NUM_POINT_LIGHTS > 0
    rsDay = smoothstep(-0.12, 0.22, dot(normal, normalize(pointLights[0].position + vViewPosition)));
  #endif
  totalEmissiveRadiance *= 1.0 - rsDay;`,
      )
      .replace(
        '#include <opaque_fragment>',
        `float rsRim = pow(1.0 - clamp(dot(normal, normalize(vViewPosition)), 0.0, 1.0), 3.0);
  outgoingLight += vec3(0.30, 0.55, 1.0) * rsRim * (0.08 + 0.75 * rsDay);
  #include <opaque_fragment>`,
      );
  };
  return m;
}

/**
 * The air seen edge-on beyond the limb: a shell a little larger than the globe, drawn from inside
 * out and added to what is behind it, bright toward the Sun and gone on the night side.
 * @param {THREE.BufferGeometry} geometry  a sphere of about 1.035 Earth radii
 */
export function atmosphere(geometry) {
  const mat = new THREE.ShaderMaterial({
    uniforms: { uSun: { value: new THREE.Vector3(1, 0, 0) } },
    vertexShader: `#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vN; varying vec3 vV;
void main(){
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `#include <common>
#include <logdepthbuf_pars_fragment>
uniform vec3 uSun; varying vec3 vN; varying vec3 vV;
void main(){
  #include <logdepthbuf_fragment>
  // the back faces of the shell: the normal points away from the eye, most at the centre
  float edge = 1.0 - clamp(dot(-vN, vV), 0.0, 1.0);
  float glow = pow(edge, 2.2) * smoothstep(0.0, 0.25, 1.0 - edge);
  float day = smoothstep(-0.25, 0.35, dot(vN, uSun));
  gl_FragColor = vec4(vec3(0.32, 0.58, 1.0) * glow * day * 0.9, 1.0);
}`,
    side: THREE.BackSide,
    blending: THREE.AdditiveBlending,
    transparent: true,
    depthWrite: false,
  });
  const mesh = new THREE.Mesh(geometry, mat);
  const p = new THREE.Vector3();
  let light = null;
  // the Sun's direction in view space, from the scene's one point light (scene/renderer.js)
  mesh.onBeforeRender = (_r, scene, camera) => {
    light ||= scene.children.find((o) => o.isPointLight);
    if (!light) return;
    mat.uniforms.uSun.value
      .copy(light.getWorldPosition(p))
      .sub(mesh.getWorldPosition(new THREE.Vector3()))
      .transformDirection(camera.matrixWorldInverse);
  };
  return mesh;
}

/**
 * Fetch the photographs and put them on the material. Resolves when both are on (or to false when
 * either failed, and the drawn map stays). Call it after the first frames have drawn.
 * @param {THREE.MeshStandardMaterial} material  from globeMaterial
 * @param {{ tier?: 'full' | 'low', anisotropy?: number, base?: string }} [o]
 */
export async function loadGlobeMaps(
  material,
  { tier = 'full', anisotropy = 8, base = document.baseURI } = {},
) {
  if (new URL(base).protocol === 'file:') return false; // Standalone HTML keeps the drawn map.
  // decoded off the main thread, so a frame is not held up by a 4096-pixel image
  const loader = new THREE.ImageBitmapLoader().setOptions({ imageOrientation: 'flipY' });
  const get = (file) =>
    loader.loadAsync(new URL(file, base).href).then((bitmap) => {
      const t = new THREE.CanvasTexture(bitmap);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = anisotropy;
      return t;
    });
  try {
    const [day, night] = await Promise.all([get(MAPS[tier].day), get(MAPS[tier].night)]);
    const old = material.map;
    material.map = day;
    material.emissiveMap = night;
    material.emissive.set(0xffe2b0);
    material.emissiveIntensity = 0.9;
    material.userData.photo.value = 1;
    material.needsUpdate = true;
    old?.dispose();
    return true;
  } catch (e) {
    console.warn('earth maps:', e?.message || e);
    return false;
  }
}
