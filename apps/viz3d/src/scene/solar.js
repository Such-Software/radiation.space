/**
 * False-color Sun. The braided arcs are illustrative plasma structures, never
 * inferred field lines or a reconstruction of any particular recorded flare.
 */
import * as THREE from 'three';
import { R_SUN_AU, rng } from '../astro.js';

const vert = `
#include <common>
#include <logdepthbuf_pars_vertex>
varying vec3 vP;
varying float mu;
void main(){
  vP = position;
  vec4 p = modelViewMatrix * vec4(position, 1.);
  mu = dot(normalize(normalMatrix * normal), normalize(-p.xyz));
  gl_Position = projectionMatrix * p;
  #include <logdepthbuf_vertex>
}`;
const frag = `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec3 vP;
varying float mu;
uniform float time, flash;
float hash(vec3 p){
  p = fract(p * vec3(.1031,.103,.0973));
  p += dot(p, p.yxz + 33.33);
  return fract((p.x+p.y)*p.z);
}
float noise3(vec3 p){
  vec3 i = floor(p), f = fract(p);
  f = f*f*(3.-2.*f);
  return mix(mix(mix(hash(i), hash(i+vec3(1,0,0)), f.x),
                 mix(hash(i+vec3(0,1,0)), hash(i+vec3(1,1,0)), f.x), f.y),
             mix(mix(hash(i+vec3(0,0,1)), hash(i+vec3(1,0,1)), f.x),
                 mix(hash(i+vec3(0,1,1)), hash(i+vec3(1,1,1)), f.x), f.y), f.z);
}
void main(){
  #include <logdepthbuf_fragment>
  vec3 p = normalize(vP);
  float t = time * .035;
  float cell = noise3(p * 13. + t);
  vec3 q = p * 63. + 5. * vec3(cell,noise3(p*11.-t),noise3(p*14.+t));
  float vein = 1.-abs(2.*noise3(q)-1.);
  float grain = noise3(q*4.+t) * .62 + noise3(q*10.-t) * .38;
  float f = cell*.4 + vein*.26 + grain*.64;
  vec3 base = mix(vec3(.32,.026,.018),vec3(.99,.325,.035),smoothstep(.16,.88,f));
  base += vec3(.36,.48,.18)*smoothstep(.75,1.12,f);
  float rim = pow(1.-clamp(mu,0.,1.),4.);
  base = base * (.8 + .2*mu) + vec3(.54,.38,.14)*rim;
  float d = length(p-vec3(1,0,0));
  float ribbons = exp(-6.*d)*vein*grain;
  base += vec3(1.,.78,.46) * (ribbons*2.6 + flash*exp(-12.*d)*5.);
  gl_FragColor=vec4(base,1.);
}`;

// All strands in a single draw. A common pair of footpoints anchors each
// arcade, with varying inclination, height, and phase across the bundle.
function corona(uniforms) {
  const rand = rng(79628),
    points = [],
    attrs = [];
  for (let i = 0; i < 22; i++) {
    const main = i < 5;
    const lon = main ? (rand() - 0.5) * 0.16 : rand() * Math.PI * 2;
    const lat = main ? (rand() - 0.5) * 0.1 : (rand() - 0.5) * 1.6;
    const angle = main ? (rand() - 0.5) * 1.5 : rand() * Math.PI;
    const height = main ? 0.13 + i * 0.054 : 0.025 + rand() * 0.145;
    const width = height * (0.46 + 0.4 * rand());
    const lean = (rand() - 0.5) * 0.75;
    const basis = new THREE.Euler(angle, -lat, lon, 'ZYX');
    for (let strand = 0; strand < (main ? 52 : 14); strand++) {
      const s = rand() - 0.5,
        z = rand() - 0.5,
        phase = rand() * 6.28;
      const bright = (0.015 + rand() ** 5 * 0.33) * (main ? 1.15 : 1.65);
      const arc = (k) => {
        const a = Math.PI * k,
          h = Math.sin(a),
          y = Math.cos(a) * width * (1 + 0.26 * s);
        const wobble = 0.006 * Math.sin(k * 11 + phase);
        const p = new THREE.Vector3(
          1,
          y + 0.02 * z,
          z * 0.05 + y * 0.11 + h * (lean * height + s * 0.085 + wobble),
        );
        return p
          .normalize()
          .multiplyScalar(0.994 + h * height * (1 + 0.28 * z + wobble))
          .applyEuler(basis);
      };
      let prev = arc(0);
      const n = main ? 48 : 24;
      for (let j = 1; j <= n; j++) {
        const next = arc(j / n);
        points.push(...prev, ...next);
        for (const k of [j - 1, j]) attrs.push(k / n, phase, bright, main ? 1 : 0);
        prev = next;
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  g.setAttribute('arc', new THREE.Float32BufferAttribute(attrs, 4));
  const m = new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    vertexShader: `
#include <common>
#include <logdepthbuf_pars_vertex>
attribute vec4 arc;
uniform float time, flash, activity;
varying vec4 tint;
void main(){
  float phase = arc.y;
  float t = time * (.8 + .05*phase);
  float pulse = .5+.5*sin(2.6*t+phase+sin(4.*t+phase));
  float light = .23 + .38*pulse + arc.w*(activity*.68*pulse*pulse + flash*2.);
  light *= .76 + .24*sin(arc.x*16.-t*4.+phase);
  tint = vec4(1.,.36+.32*pulse,.08+.32*flash,arc.z*light);
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.);
  #include <logdepthbuf_vertex>
}`,
    fragmentShader: `
#include <common>
#include <logdepthbuf_pars_fragment>
varying vec4 tint;
void main(){
  #include <logdepthbuf_fragment>
  gl_FragColor=tint;
}`,
  });
  const lines = new THREE.LineSegments(g, m);
  lines.layers.enable(1);
  return lines;
}

export function solarSurface(world) {
  const uniforms = { time: { value: 0 }, flash: { value: 0 }, activity: { value: 0 } };
  const sun = new THREE.Mesh(
    new THREE.SphereGeometry(1, 128, 80),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: vert,
      fragmentShader: frag,
    }),
  );
  world.add(sun);
  let loops = null;
  return (scale, distance, time, lon, flash, activity) => {
    sun.scale.setScalar(scale * R_SUN_AU);
    sun.rotation.z = lon;
    uniforms.time.value = time;
    uniforms.flash.value = flash;
    uniforms.activity.value = activity;
    const near = distance < 0.17;
    if (near && !loops) {
      loops = corona(uniforms);
      sun.add(loops);
    }
    if (loops) loops.visible = near;
    if (near) sun.layers.disable(1);
    else sun.layers.enable(1);
  };
}
