// Stateless GPU tracers: every particle's position is a closed-form function of time and its own
// seed attributes, evaluated in the vertex shader. No compute shaders, so it runs on any WebGL2.
import * as THREE from 'three';

const HEAD = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_vertex>
uniform vec3 uOrigin;      // floating origin (heliocentric AU) -- only for helio layers
uniform float uUseOrigin;
uniform float uFlow;       // display clock (s) for steady populations
uniform float uTau;        // sim seconds since event start (event layers)
uniform float uSize;
uniform float uPix;
uniform float uOpacity;
uniform vec3 uColor;
uniform vec4 uHole;       // heliocentric center (xyz) and radius (w) of Earth's magnetospheric cavity, AU
uniform float uGlow;      // spotlight: 0 normal; up to 1 the population swells and shimmers
uniform float uSizeK;     // point-size multiplier (spotlight, dimming)
uniform float uTime;      // wall-clock seconds, for the shimmer
varying float vA;
varying vec3 vC;
float hash11(float p){ p = fract(p * 0.1031); p *= p + 33.33; p *= p + p; return fract(p); }
const float SPIRAL_A = ${((((2 * Math.PI) / (25.38 * 86400)) * 1.495978707e8) / 400).toFixed(6)};
// arc length along an Archimedean (Parker) spiral from r=0: s(r) = 0.5 [ r sqrt(1+a^2 r^2) + asinh(a r)/a ]
float spiralS(float r){ float ar = SPIRAL_A * r; return 0.5 * (r * sqrt(1.0 + ar * ar) + log(ar + sqrt(1.0 + ar * ar)) / SPIRAL_A); }
float spiralR(float s){ float r = s / sqrt(1.0 + pow(SPIRAL_A * s / 1.6, 2.0));
  for (int i = 0; i < 4; i++){ float ar = SPIRAL_A * r; r -= (spiralS(r) - s) / sqrt(1.0 + ar * ar); r = max(r, 1e-4); }
  return r; }
`;

const FRAG = /* glsl */ `
#include <common>
#include <logdepthbuf_pars_fragment>
varying float vA;
varying vec3 vC;
void main(){
  #include <logdepthbuf_fragment>
  vec2 q = gl_PointCoord - 0.5; float d = length(q);
  float a = vA * (1.0 - smoothstep(0.22, 0.5, d));
  if (a < 0.003) discard;
  gl_FragColor = vec4(vC * a, a);
}`;

/** body: GLSL that defines `vec3 tracer(inout float a)` (and any attribute/uniform declarations). */
export function makePoints({
  count,
  attributes,
  body,
  uniforms = {},
  color = 0xffffff,
  size = 2.0,
  opacity = 0.8,
  helio = true,
  blending = THREE.AdditiveBlending,
}) {
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  for (const [name, [arr, n]] of Object.entries(attributes))
    g.setAttribute(name, new THREE.BufferAttribute(arr, n));
  g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e9);
  const mat = new THREE.ShaderMaterial({
    uniforms: Object.assign(
      {
        uOrigin: { value: new THREE.Vector3() },
        uUseOrigin: { value: helio ? 1 : 0 },
        uFlow: { value: 0 },
        uTau: { value: 0 },
        uSize: { value: size },
        uPix: { value: Math.min(window.devicePixelRatio || 1, 2) },
        uOpacity: { value: opacity },
        uColor: { value: new THREE.Color(color) },
        uHole: { value: new THREE.Vector4(0, 0, 0, 0) },
        uGlow: { value: 0 },
        uSizeK: { value: 1 },
        uTime: { value: 0 },
      },
      uniforms,
    ),
    vertexShader:
      HEAD +
      body +
      /* glsl */ `
void main(){
  float a = 1.0;
  vec3 p = tracer(a);
  if (uUseOrigin > 0.5 && length(p - uHole.xyz) < uHole.w) a = 0.0;
  vec4 mv = modelViewMatrix * vec4(p - uOrigin * uUseOrigin, 1.0);
  gl_Position = projectionMatrix * mv;
  #include <logdepthbuf_vertex>
  // Spotlight shimmer: each particle twinkles on its own phase while the population is featured.
  float tw = 0.5 + 0.5 * sin(uTime * 4.0 + hash11(float(gl_VertexID) * 1.37) * 40.0);
  // Contrast rather than brightness: a particle rises or dips on its own phase, so a dense
  // population sparkles instead of saturating.
  gl_PointSize = uSize * uPix * uSizeK * (1.0 + uGlow * 0.55 * tw);
  vA = a * uOpacity * (1.0 + uGlow * (1.5 * tw - 0.25)); vC = mix(uColor, vec3(1.0), 0.3 * uGlow * tw * tw);
  if (vA <= 0.002) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}`,
    fragmentShader: FRAG,
    transparent: true,
    depthWrite: false,
    blending,
  });
  const pts = new THREE.Points(g, mat);
  pts.frustumCulled = false;
  return pts;
}

export const f32 = (n, k = 1) => new Float32Array(n * k);
