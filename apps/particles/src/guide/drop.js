// Collective liquid-drop illustration. Radii, motion, emission tracks and
// time are art direction, not a prediction of fragment masses or energies.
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
uniform float zoom;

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
 float right=length(b*axes)-radii.y;
 float h=clamp(.5+.5*(right-left)/neck,0.,1.);
 return mix(right,left,h)-neck*h*(1.-h);
}
void main(){
 float t=phase;
 float gather=smoothstep(.03,.48,t);
 float split=pow(smoothstep(.48,1.,t),.8);
 float flash=exp(-pow(abs(t-.55)*17.,2.));
 float relax=sin(max(0.,t-.5)*36.)*exp(-max(0.,t-.5)*6.);
 vec2 p=uv*max(viewport.x,viewport.y)/min(viewport.x,viewport.y);
 p=rotate(.34+.09*sin(t*4.)+.12*tilt)*p;
 float scale=zoom*(1.+.19*smoothstep(.0,.36,t)-.37*smoothstep(.48,.92,t));
 p/=scale;
 vec2 centers=mix(vec2(-.37,.43)*gather+vec2(-.36,.44)*split,vec2(-.053,.43)*gather+vec2(-.13,.37)*split,alphaMode);
 vec2 radii=mix(vec2(.445,.37),vec2(.54,.155),alphaMode);
 float neck=mix(1.02,.013,smoothstep(.08,.58,t));
 float stretch=1.+(.28-.19*alphaMode)*sin(gather*2.5)-.15*split+.09*relax;
 float k=shape(vec3(p,0.),centers,radii,neck,stretch);
 float halo=exp(-abs(k)*7.);
 float seam=exp(-length(p-vec2(mix(.07,.52,alphaMode),0.))*7.)*flash;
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
 float side=smoothstep(centers.x-.01,centers.y+.01,p.x);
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
 if(alphaMode>.5 && p.x>centers.y-radii.y*stretch-.012) {
   float reveal=smoothstep(.53,.67,t);
   color=vec4(body+glow,1.-reveal);
   return;
 }
 color=vec4(body+glow,1.);
}`;

export function dropStage(t, alpha) {
  if (t < 0.2) return alpha ? 'The parent nucleus' : 'The nucleus stretches';
  if (t < 0.48) return alpha ? 'An alpha cluster forms' : 'The neck narrows';
  if (t < 0.66) return alpha ? 'The alpha particle separates' : 'Two fragments separate';
  if (t < 0.86) return alpha ? 'Two protons, two neutrons' : 'Neutrons and gamma rays escape';
  return alpha ? 'The daughter nucleus recoils' : 'Fission products vary';
}
function fallback(c, cx, cy, a, centers, radii, t, alpha) {
  c.save();
  c.translate(cx, cy);
  c.rotate(a);
  const reveal = ease((t - 0.53) / 0.14);
  const neck = ease((t - 0.15) / 0.26) * (1 - ease((t - 0.43) / 0.1));
  if (neck > 0) {
    const [left, right] = centers;
    const height = Math.max(1, Math.min(...radii) * neck);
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
  centers.forEach((x, i) => {
    const radius = radii[i];
    if (radius <= 0) return;
    const tint = i && !alpha ? '#8656ff' : '#f67843';
    c.globalAlpha = alpha && i ? (1 - reveal) * ease(t / 0.32) : 1;
    glow(c, x, 0, radius * 1.6, tint, '92');
    const gradient = c.createRadialGradient(x - radius * 0.32, -radius * 0.4, 0, x, 0, radius);
    gradient.addColorStop(0, '#fff3cd');
    gradient.addColorStop(0.27, tint);
    gradient.addColorStop(0.84, '#231d4c');
    gradient.addColorStop(1, '#6ed7ff');
    c.fillStyle = gradient;
    c.beginPath();
    c.ellipse(x, 0, radius, radius * (1 - 0.16 * Math.sin(t * Math.PI)), 0, 0, Math.PI * 2);
    c.fill();
  });
  c.restore();
}

function alphaCluster(c, x, y, r, turn, t) {
  const reveal = ease((t - 0.53) / 0.14);
  if (!reveal) return;
  c.save();
  c.globalAlpha = reveal;
  glow(c, x, y, r * 1.9, particleColors.alpha, 'bd');
  const tetrahedron = [
    [-1, -1, 1],
    [1, 1, 1],
    [-1, 1, -1],
    [1, -1, -1],
  ];
  const points = tetrahedron.map(([x, y, z], i) => ({
    x: x * Math.cos(turn) + z * Math.sin(turn),
    y: 0.81 * y + (z * Math.cos(turn) - x * Math.sin(turn)) * 0.5,
    z: (z * Math.cos(turn) - x * Math.sin(turn)) * 0.81 - y * 0.5,
    proton: i < 2,
  }));
  for (const p of points.sort((a, b) => a.z - b.z))
    bead(
      c,
      x + p.x * r * 0.36,
      y + p.y * r * 0.36,
      r * 0.52,
      p.proton ? particleColors.boundProton : particleColors.boundNeutron,
    );
  c.restore();
}

export function drawDrop(c, w, h, view, t, alpha, daughter) {
  const { yaw = 0, pitch = 0, zoom = 1, panX = 0, panY = 0 } = view;
  const cx = w / 2 + panX,
    cy = h / 2 + panY;
  const r = (Math.min(w, h) / 2) * zoom;
  const a = -0.34 - 0.09 * Math.sin(t * 4) - pitch * 0.12;
  const gather = ease((t - 0.03) / 0.45);
  const split = ease((t - 0.48) / 0.52) ** 0.8;
  const scale = r * (1 + 0.19 * ease(t / 0.36) - 0.37 * ease((t - 0.48) / 0.44));
  const left = scale * (alpha ? -0.053 * gather - 0.13 * split : -0.37 * gather - 0.36 * split);
  const right = scale * (alpha ? 0.64 * gather + 0.37 * split : 0.43 * gather + 0.44 * split);
  const local = (x, y = 0) => [
    cx + x * Math.cos(a) - y * Math.sin(a),
    cy + x * Math.sin(a) + y * Math.cos(a),
  ];
  glow(c, cx, cy, r * 1.18, '#194baf', 'a8');
  glow(c, ...local(right * 0.8), r * 0.7, alpha ? '#b24925' : '#5428cc', '86');

  if (
    !pass(c, surface, new Float32Array([cx, cy, 0, (Math.max(w, h) * zoom) / 2, 0]), {
      phase: t,
      alphaMode: Number(alpha),
      turn: yaw,
      tilt: pitch,
      zoom,
    })
  ) {
    fallback(
      c,
      cx,
      cy,
      a,
      [left, right],
      alpha ? [scale * 0.54, scale * 0.155] : [scale * (0.64 - 0.19 * gather), scale * 0.37 * gather],
      t,
      alpha,
    );
  }

  reactionFlash(c, ...local(scale * (alpha ? 0.52 : 0.07)), r * 1.3, t - 0.55, '#ffb878');
  if (alpha) {
    const [x, y] = local(right);
    alphaCluster(c, x, y, scale * 0.17, yaw + split * 3.2, t);
    // Equal and opposite momentum, different distances. Offset both
    // arrows to the same side so neither runs into a product label.
    for (const [where, dir] of [
      [left, -1],
      [right, 1],
    ]) {
      const [ax, ay] = local(where - dir * scale * 0.23, -scale * (dir < 0 ? 0.6 : 0.21));
      momentumArrow(
        c,
        r * 2,
        ax,
        ay,
        dir * Math.cos(a),
        dir * Math.sin(a),
        dir < 0 ? '#afead9' : '#ffbd79',
        t,
      );
    }
    if (t > 0.7) {
      c.save();
      c.globalAlpha = ease((t - 0.7) / 0.16);
      decayLabel(c, w, h, r < 160 ? 'α' : 'α · 2p + 2n', x, y + scale * 0.18 + 18, particleColors.alpha);
      if (daughter) {
        const [dx, dy] = local(left);
        decayLabel(c, w, h, daughter.id, dx, dy + scale * 0.54 + 20, '#ffac86');
      }
      c.restore();
    }
    return;
  }

  // One illustrative outcome. Neutrons and photons depart from excited
  // fragments, and the exact products and multiplicities vary by event.
  for (const [i, heading] of [-2.03, 1.55, 2.02, -1.01, 2.71].entries()) {
    const start = 0.62 + i * 0.032;
    const u = clamp((t - start) / (0.32 - i * 0.019));
    if (!u) continue;
    const photon = i >= 3;
    const angle = a + heading;
    const [ox, oy] = local(i % 2 ? left : right);
    const desired = r * (0.25 + (photon ? 0.54 : 0.45) * u);
    const dx = Math.cos(angle),
      dy = Math.sin(angle);
    const margin = r * 0.22;
    const limitX = dx >= 0 ? w - margin - ox : ox - margin;
    const limitY = dy >= 0 ? h - margin - oy : oy - margin;
    const distance = Math.max(r * 0.25, Math.min(desired, limitX / Math.abs(dx), limitY / Math.abs(dy)));
    const x = ox + distance * dx,
      y = oy + distance * dy;
    const color = photon ? particleColors.gamma : '#9cecff';
    c.save();
    c.globalAlpha = ease(u / 0.29);
    wake(c, x, y, angle, Math.min(r * 0.26, distance * u), r * 0.027, color);
    if (photon) {
      photonPacket(c, x, y, angle, r * 0.27 * ease(u / 0.5), color, 4, t * 38);
    } else {
      glow(c, x, y, r * 0.16, color, 'a8');
      bead(c, x, y, r * 0.036, particleColors.boundNeutron);
    }
    if ((i === 0 || i === 3) && t > 0.84) {
      c.globalAlpha = ease((t - 0.84) / 0.13);
      decayLabel(c, w, h, photon ? 'γ' : 'n', x + (photon ? -1 : 1) * (r * 0.052 + 17), y, color);
    }
    c.restore();
  }
}
