// Collective liquid-drop illustration. Radii, motion, emission tracks and
// time are art direction, not a prediction of fragment masses or energies.
import { drawNuclearDensity } from './nuclear-density.js';
import { packing } from './nucleus.js';
import { pass } from './atom-gpu.js';
import { glow, photonPacket, bead, particleColors } from '../material.js';
import { clamp, decayLabel, ease, momentumArrow, reactionFlash, wake } from './decay-effects.js';

const surface = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform vec2 viewport;
uniform float phase;
uniform float alphaMode;
uniform float turn;
uniform float tilt;
uniform float angle;
uniform vec2 centers;
uniform vec2 radii;
uniform float stretch;
uniform float neck;

mat2 rotate(float a){return mat2(cos(a),sin(a),-sin(a),cos(a));}
float noise(vec3 p){
 vec3 f=fract(p);f=f*f*(3.-2.*f);
 vec3 i=floor(p);
 vec4 q=dot(i,vec3(1.,57.,113.))+vec4(0.,1.,57.,58.);
 vec4 h=mix(fract(sin(q)*4375.5),fract(sin(q+113.)*4375.5),f.z);
 return mix(mix(h.x,h.y,f.x),mix(h.z,h.w,f.x),f.y);
}
float shape(vec3 p, vec2 centers,vec2 radii,float neck,float stretch){
 vec3 a=p-vec3(centers.x,0.,0.);
 vec3 b=p-vec3(centers.y,0.,0.);
 vec3 axes=vec3(1./stretch,sqrt(stretch),sqrt(stretch));
 float left=length(a*axes)-radii.x;
 if(alphaMode>.5) return left;
 float right=length(b*axes)-radii.y;
 float h=clamp(.5+.5*(right-left)/neck,0.,1.);
 return mix(right,left,h)-neck*h*(1.-h);
}
void main(){
 float t=phase;
 float split=smoothstep(.48,1.,t);
 float flash=exp(-pow(abs(t-.48)*23.,2.));
 vec2 p=rotate(-angle)*uv*max(viewport.x,viewport.y)/min(viewport.x,viewport.y);
 float k=shape(vec3(p,0.),centers,radii,neck,stretch);
 float halo=exp(-abs(k)*7.);
 float edge=centers.x+radii.x*stretch;
 float seam=exp(-length(p-vec2(edge,0.))*8.)*flash;
 vec3 amber=vec3(1.,.26,.04);
 vec3 blue=vec3(.06,.52,1.);
 vec3 glow=mix(blue,amber,.5-.42*p.x)*(.25*halo+.27*exp(-abs(k)*43.));
 glow+=seam*vec3(2.,1.,.46);
 if(k>0.){
   color=vec4(glow,max(max(glow.r,glow.b),glow.g));
   return;
 }
 // A monotone slice through the two smooth ellipsoids has one front root.
 float lo=0.,hi=.94;
 for(int i=0;i<11;i++){
   float mid=(lo+hi)*.5;
   if(shape(vec3(p,mid),centers,radii,neck,stretch)<0.)lo=mid;else hi=mid;
 }
 vec3 pos=vec3(p,lo);
 vec2 e=vec2(.003,0.);
 float d=shape(pos,centers,radii,neck,stretch);
 vec3 n=normalize(vec3(shape(pos+e.xyy,centers,radii,neck,stretch)-d,shape(pos+e.yxy,centers,radii,neck,stretch)-d,shape(pos+e.yyx,centers,radii,neck,stretch)-d));
 float side=alphaMode>.5 ? 0. : smoothstep(centers.x-.01,centers.y+.01,p.x);
 vec3 cell=pos;
 cell.x-=mix(centers.x,centers.y,side);
 cell.xz=rotate(turn+t*1.8+side*split*1.9)*cell.xz;
 cell.yz=rotate(tilt-t*.9)*cell.yz;
 float grain=noise(cell*12.+3.*noise(cell*5.))+noise(cell*32.)*.38+noise(cell*86.)*.18;
 float fire=smoothstep(.55,1.27,grain+.23*flash);
 float rim=pow(1.-max(n.z,0.),1.55);
 float key=max(0.,dot(n,normalize(vec3(-.6,-.8,.4))));
 vec3 cold=vec3(.018,.042,.14);
 vec3 hot=mix(vec3(1.,.21,.045),vec3(.4,.10,.87),side*(1.-alphaMode));
 vec3 body=mix(cold,hot,.1+.85*fire)*(.5+.68*key);
 body+=vec3(1.,.62,.20)*pow(fire,6.)*.84;
 body+=mix(blue,vec3(.95,.91,.66),key)*rim*1.7;
 body+=vec3(.1,.35,.82)*pow(max(0.,dot(n,normalize(vec3(.85,.6,.42)))),5.);
 body+=vec3(1.,.77,.46)*pow(key,9.)*.53;
 float lattice=noise(cell*116.);
 float corona=pow(max(0.,sin(grain*15.+rim*4.)),4.);
 body+=mix(blue,vec3(1.,.49,.16),key)*rim*corona*.55;
 body*=.90+.22*lattice;
 color=vec4(body+glow,1.);
}`;

export function dropStage(t, alpha) {
  if (alpha) {
    if (t < 0.2) return 'The parent nucleus';
    if (t < 0.4) return 'An alpha cluster near the surface';
    if (t < 0.6) return 'The alpha tunnels out';
    if (t < 0.82) return 'Two protons, two neutrons';
    return 'The daughter nucleus recoils';
  }
  if (t < 0.2) return 'The nucleus stretches';
  if (t < 0.48) return 'The neck narrows';
  if (t < 0.58) return 'Charged fragments repel';
  if (t < 0.77) return 'Hot fragments emit neutrons';
  if (t < 0.98) return 'Gamma rays carry off energy';
  return 'Fission products vary';
}

// One geometry in units of half the short viewport dimension. The two
// renderers, the flash and every emission use the same centers and surfaces.
export function fissionPose(t) {
  const gather = ease((t - 0.03) / 0.45);
  const dt = Math.max(0, t - 0.48);
  // Accelerate just after scission and coast. Keep the pre-evaporation
  // center of mass fixed for this illustrative asymmetric split.
  const distance = 0.722 * gather + 0.96 * (dt - 0.045 * (1 - Math.exp(-dt / 0.045)));
  const radius = 0.5 - 0.103 * gather;
  const stretch =
    1 + 0.22 * Math.sin(gather * 2.48) * Math.exp(-dt * 12) + 0.032 * Math.sin(dt * 40) * Math.exp(-dt * 7);
  return {
    centers: [-0.44 * distance, 0.56 * distance],
    radii: [radius * Math.cbrt(0.56), radius * Math.cbrt(0.44)],
    stretch,
    neck: 0.012 + 0.7 * (1 - ease((t - 0.13) / 0.36)),
  };
}

function alphaPose(t, mass) {
  // Pan to leave room for the alpha. After escape the two bodies travel
  // opposite ways with an inverse mass ratio in the moving camera frame.
  const equal = mass === 8;
  const shift = equal ? 0 : -0.27 * ease((t - 0.12) / 0.54);
  const flight = clamp((t - 0.48) / 0.52);
  const separation = (equal ? 0.72 : 0.735) + (equal ? 0.49 : 0.4) * flight;
  const left = shift - (4 / mass) * separation;
  return {
    centers: [left, left + separation],
    radii: [equal ? 0.28 : 0.54 - 0.065 * ease((t - 0.26) / 0.44), equal ? 0.28 : 0.18],
    stretch: 1,
    neck: 0,
  };
}

function fallback(c, cx, cy, angle, r, pose, alpha) {
  const { centers, radii, stretch, neck } = pose;
  c.save();
  c.translate(cx, cy);
  c.rotate(angle);
  c.scale(r * stretch, r / Math.sqrt(stretch));
  const [left, right] = centers.map((x) => x / stretch);
  if (!alpha && right - left < radii[0] + radii[1] + neck / 2) {
    const height = Math.min(...radii) * ease(neck / 0.52);
    const gradient = c.createLinearGradient(0, -height, 0, height);
    gradient.addColorStop(0, '#80333d');
    gradient.addColorStop(0.38, '#f68748');
    gradient.addColorStop(1, '#39294d');
    c.fillStyle = gradient;
    c.beginPath();
    c.moveTo(left, -height);
    c.bezierCurveTo(0, -height * 0.35, 0, -height * 0.35, right, -height);
    c.lineTo(right, height);
    c.bezierCurveTo(0, height * 0.35, 0, height * 0.35, left, height);
    c.closePath();
    c.fill();
  }
  for (const [i, x] of [left, right].entries()) {
    if (alpha && i) break;
    const radius = radii[i] + neck * 0.22;
    const tint = i ? '#8656ff' : '#f67843';
    glow(c, x, 0, radius * 1.6, tint, '92');
    const gradient = c.createRadialGradient(x - radius * 0.32, -radius * 0.4, 0, x, 0, radius);
    gradient.addColorStop(0, '#fff3cd');
    gradient.addColorStop(0.27, tint);
    gradient.addColorStop(0.84, '#231d4c');
    gradient.addColorStop(1, '#6ed7ff');
    c.fillStyle = gradient;
    c.beginPath();
    c.arc(x, 0, radius, 0, Math.PI * 2);
    c.fill();
  }
  c.restore();
}

// The same four sites underlie the density surface and the counting model.
// Fade between representations in flight, with no switch in trajectory.
const helium = packing({ a: 4, z: 2 });
const extent = 1 + Math.max(...helium.map((p) => Math.hypot(p.x, p.y, p.z)));
export function alphaReveal(t) {
  return ease((t - 0.56) / 0.1) * (1 - ease((t - 0.79) / 0.14));
}
function alphaCluster(c, x, y, r, turn, reveal, opacity) {
  if (!opacity) return;
  const project = (p) => ({
    x: p.x * Math.cos(turn) + p.z * Math.sin(turn),
    y: p.y,
    z: p.z * Math.cos(turn) - p.x * Math.sin(turn),
  });
  c.save();
  c.globalAlpha = opacity;
  glow(c, x, y, r * 1.88, particleColors.alpha, 'a2');
  c.globalAlpha = opacity * (1 - 0.84 * reveal);
  drawNuclearDensity(c, x, y, r, helium, project, 1, null, 112);
  if (reveal) {
    c.globalAlpha = opacity * reveal * 0.97;
    const scale = r / extent;
    const points = helium.map((p) => ({ ...project(p), kind: p.kind }));
    for (const p of points.sort((a, b) => a.z - b.z)) {
      bead(
        c,
        x + p.x * scale,
        y + p.y * scale,
        scale,
        p.kind === 'proton' ? particleColors.boundProton : particleColors.boundNeutron,
      );
    }
  }
  c.restore();
}

// One example, not a yield or angular distribution. Neutrons evaporate
// from accelerating fragments. Add the fragment velocity to each neutron
// in the lab frame. Photons leave later without that velocity addition.
function emission(start, side, direction, photon = false) {
  const { centers, radii, stretch } = fissionPose(start);
  const vx = Math.cos(direction),
    vy = Math.sin(direction);
  const distance = radii[side] / Math.hypot(vx / stretch, vy * Math.sqrt(stretch));
  const origin = [centers[side] + distance * vx, distance * vy];
  const boost = (side ? 0.56 : -0.44) * (1 - Math.exp(-(start - 0.48) / 0.045));
  const dx = vx + (photon ? 0 : boost);
  return {
    start,
    side,
    origin,
    photon,
    angle: Math.atan2(vy, dx),
    speed: photon ? 2.55 : 1.04 * Math.hypot(dx, vy),
  };
}
export const promptEmissions = [
  emission(0.58, 1, -2.0),
  emission(0.632, 0, 1.52),
  emission(0.69, 0, -1.22),
  emission(0.77, 0, 1.24, true),
  emission(0.82, 1, 1.81, true),
];

function drawPrompt(c, w, h, local, r, angle, t) {
  for (const [i, particle] of promptEmissions.entries()) {
    const { start, origin, photon, speed } = particle;
    if (t < start) continue;
    const dt = t - start;
    const distance = dt * speed * r;
    const heading = angle + particle.angle;
    const [ox, oy] = local(...origin);
    const x = ox + distance * Math.cos(heading);
    const y = oy + distance * Math.sin(heading);
    const color = photon ? particleColors.gamma : '#9cecff';
    c.save();
    c.globalAlpha = 1 - ease(dt / 0.09);
    glow(c, ox, oy, r * 0.21, color, 'de');
    c.globalAlpha = ease(dt / 0.027);
    wake(c, x, y, heading, Math.min(r * 0.4, distance), r * 0.032, color);
    if (photon) {
      photonPacket(c, x, y, heading, Math.min(distance, r * 0.34), color, 3.5, dt * 50);
    } else {
      glow(c, x, y, r * 0.16, color, 'b6');
      bead(c, x, y, r * 0.044, particleColors.boundNeutron);
    }
    if (i === 0 || i === 4) {
      c.globalAlpha = ease((dt - 0.055) / 0.084);
      decayLabel(c, w, h, photon ? 'γ' : 'n', x + (photon ? -1 : 1) * (r * 0.1 + 18), y, color);
    }
    c.restore();
  }
}

export function drawDrop(c, w, h, view, t, alpha, daughter) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0, atom } = view;
  const cx = w / 2 + panX,
    cy = h / 2 + panY;
  const r = (Math.min(w, h) / 2) * zoom;
  const angle = -0.36 - pitch * 0.12;
  const local = (x, y = 0) => [
    cx + r * (x * Math.cos(angle) - y * Math.sin(angle)),
    cy + r * (x * Math.sin(angle) + y * Math.cos(angle)),
  ];
  // Be-8 breaks up into two identical helium nuclei.
  const pair = alpha && atom.a === 8;
  const pose = alpha ? alphaPose(t, atom.a) : fissionPose(t);
  const [left, right] = pose.centers;
  const [large, small] = pose.radii;
  glow(c, cx, cy, r * 1.18, '#194baf', 'a8');
  glow(c, ...local(right * 0.8), r * 0.7, alpha ? '#b24925' : '#5428cc', '86');

  if (pair) {
    const split = 0.48 + 0.52 * ease((t - 0.21) / 0.29);
    alphaCluster(c, ...local(left * split), r * large, 1.1 + yaw, alphaReveal(t), 1);
    alphaCluster(c, ...local(right * split), r * small, 1.1 + yaw, alphaReveal(t), 1);
  } else if (
    !pass(c, surface, new Float32Array([cx, cy, 0, (Math.max(w, h) * zoom) / 2, 0]), {
      phase: t,
      alphaMode: Number(alpha),
      turn: yaw,
      tilt: pitch,
      angle,
      ...pose,
    })
  ) {
    fallback(c, cx, cy, angle, r, pose, alpha);
  }

  if (!alpha) {
    const split = fissionPose(0.48);
    const seam = split.centers[0] + split.radii[0] * split.stretch;
    reactionFlash(c, ...local(seam), r * 0.94, t - 0.48, '#ffb878');
    drawPrompt(c, w, h, local, r, angle, t);
    return;
  }

  const [x, y] = local(right);
  if (!pair) {
    // The inner cluster fades before the exterior alpha appears. No
    // classical track through the barrier, and no fission-like neck.
    const surface = left + large * 0.76;
    const cluster = ease((t - 0.18) / 0.15) * (1 - ease((t - 0.4) / 0.08));
    alphaCluster(c, ...local(surface), r * small, 1.1 + yaw, 0, 0.78 * cluster);
    reactionFlash(c, ...local(left + large), r * 0.63, t - 0.455, '#ffb878');
    alphaCluster(c, x, y, r * small, 1.1 + yaw, alphaReveal(t), ease((t - 0.465) / 0.06));
  }
  for (const [where, dir, radius] of [
    [left, -1, large],
    [right, 1, small],
  ]) {
    const [ax, ay] = local(where - dir * 0.23, -radius - 0.08);
    momentumArrow(
      c,
      2 * r,
      ax,
      ay,
      dir * Math.cos(angle),
      dir * Math.sin(angle),
      dir < 0 ? '#afead9' : '#ffbd79',
      t,
    );
  }
  if (t > 0.62) {
    c.save();
    c.globalAlpha = ease((t - 0.62) / 0.1);
    decayLabel(c, w, h, r < 160 || pair ? 'α' : 'α · 2p + 2n', x, y + r * small + 18, particleColors.alpha);
    if (daughter) {
      const [dx, dy] = local(left);
      decayLabel(c, w, h, pair ? 'α' : daughter.id, dx, dy + r * large + 20, '#ffac86');
    }
    c.restore();
  }
}
