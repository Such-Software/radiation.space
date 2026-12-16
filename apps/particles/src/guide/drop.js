// Collective liquid-drop illustration. Radii, motion, emission tracks and
// time are art direction, not a prediction of fragment masses or energies.
import { pass } from './atom-gpu.js';
import { glow, photonPacket, bead, particleColors } from '../material.js';

const surface = `#version 300 es
precision highp float;
in vec2 uv;
out vec4 color;
uniform vec2 viewport;
uniform float phase;
uniform float alphaMode;
uniform float turn;
uniform float tilt;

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
 float split=smoothstep(.43,.91,t);
 float flash=exp(-pow(abs(t-.51)*17.,2.));
 float relax=sin(max(0.,t-.5)*36.)*exp(-max(0.,t-.5)*6.);
 vec2 p=uv*max(viewport.x,viewport.y)/min(viewport.x,viewport.y);
 p=rotate(.34+.09*sin(t*4.)+.12*tilt)*p;
 float scale=1.-.43*smoothstep(.14,.87,t);
 p/=scale;
 vec2 centers=mix(vec2(-.43,.53)*gather+vec2(-.52,.52)*split,vec2(-.08,.67)*gather+vec2(-.09,.77)*split,alphaMode);
 vec2 radii=mix(vec2(.445,.37),vec2(.54,.145),alphaMode);
 float neck=mix(1.02,.016,smoothstep(.08,.58,t));
 float stretch=1.+(.28-.19*alphaMode)*sin(gather*2.5)-.15*split+.09*relax;
 float k=shape(vec3(p,0.),centers,radii,neck,stretch);
 float halo=exp(-abs(k)*7.);
 float seam=exp(-length(p-vec2(mix(.09,.59,alphaMode),0.))*5.)*flash;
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
 vec3 hot=mix(vec3(1.,.24,.035),vec3(1.,.49,.11),side);
 vec3 body=mix(cold,hot,.1+.85*fire)*(.5+.68*key);
 body+=vec3(1.,.62,.20)*pow(fire,6.)*.84;
 body+=mix(blue,vec3(.95,.91,.66),key)*rim*1.7;
 body+=vec3(.1,.35,.82)*pow(max(0.,dot(n,normalize(vec3(.85,.6,.42)))),5.);
 body+=vec3(1.,.77,.46)*pow(key,9.)*.53;
 color=vec4(body+glow,1.);
}`;

const clamp = (x) => Math.min(1, Math.max(0, x));
const ease = (t) => clamp(t) ** 2 * (3 - 2 * clamp(t));
export function dropStage(t, alpha) {
  if (t < 0.18) return 'Nuclear density';
  if (t < 0.48) return alpha ? 'Alpha cluster' : 'The neck narrows.';
  if (t < 0.63) return alpha ? 'Alpha emission' : 'Scission';
  if (t < 0.88) return alpha ? 'Daughter recoil' : 'Neutrons and gamma rays';
  return alpha ? 'Alpha and daughter' : 'Fission products vary.';
}
export function drawDrop(c, w, h, view, t, alpha) {
  const cx = w / 2,
    cy = h / 2,
    r = Math.min(w, h) / 2;
  const a = -0.34 - 0.09 * Math.sin(t * 4) - view.pitch * 0.12;
  const flare = Math.exp(-(((t - 0.51) * 17) ** 2));
  const separation = ease((t - 0.43) / 0.48);
  c.save();
  c.translate(cx, cy);
  c.rotate(a);
  // Soft reflected light behind the liquid surface.
  glow(c, 0, 0, r, '#194baf', '52');
  const s = Math.max(w, h) / 2;
  c.restore();
  if (
    !pass(c, surface, new Float32Array([cx, cy, 0, s, 0]), {
      phase: t,
      alphaMode: Number(alpha),
      turn: view.yaw,
      tilt: view.pitch,
    })
  ) {
    c.save();
    c.translate(cx, cy);
    c.rotate(a);
    const u = ease(t / 0.68);
    for (const sign of [-1, 1]) {
      const x = sign * r * u * (alpha ? (sign === 1 ? 0.77 : 0.12) : 0.59);
      const radius = r * (0.56 - u * (alpha ? (sign === 1 ? 0.44 : 0.17) : 0.3));
      glow(c, x, 0, radius * 1.5, '#ff6e36', 'a0');
      const g = c.createRadialGradient(x - radius * 0.32, -radius * 0.4, 0, x, 0, radius);
      for (const [stop, color] of [
        [0, '#fff3b7'],
        [0.38, '#ff8332'],
        [0.8, '#812546'],
        [1, '#6de4ff'],
      ])
        g.addColorStop(stop, color);
      c.fillStyle = g;
      c.beginPath();
      c.ellipse(x, 0, radius * (1 + 0.25 * Math.sin(u * Math.PI)), radius, 0, 0, 2 * Math.PI);
      c.fill();
    }
    c.restore();
  }
  c.save();
  c.translate(cx, cy);
  c.rotate(a);
  c.globalCompositeOperation = 'lighter';
  const origin = r * (alpha ? 0.42 : 0.07);
  c.globalAlpha = flare;
  glow(c, origin, 0, r * 0.42, '#ffb965', 'ed');
  c.save();
  c.translate(origin, 0);
  c.scale(0.11, 1);
  glow(c, 0, 0, r * 0.87, '#fff9e9', 'ff');
  c.restore();
  c.globalAlpha = 1;
  if (!alpha) {
    for (const [i, angle] of [-1.94, 1.16, -0.96].entries()) {
      const u = clamp((t - 0.51 - 0.048 * i) / 0.42);
      if (!u) continue;
      c.save();
      c.rotate(angle);
      const x = r * (0.11 + 0.8 * u);
      const tail = c.createLinearGradient(x - 0.37 * r, 0, x, 0);
      tail.addColorStop(0, '#3674ff00');
      tail.addColorStop(1, '#b5fbff');
      c.fillStyle = tail;
      c.beginPath();
      c.moveTo(x - 0.37 * r, 0);
      c.lineTo(x, r * 0.009);
      c.lineTo(x, -r * 0.009);
      c.fill();
      glow(c, x, 0, r * 0.13, '#5edbff', 'dc');
      c.globalCompositeOperation = 'source-over';
      bead(c, x, 0, r * 0.036, particleColors.boundNeutron);
      c.restore();
    }
    if (t > 0.59)
      for (const angle of [2.18, -2.36]) {
        const u = clamp((t - 0.59) / 0.31);
        const d = r * (0.12 + u * 0.84);
        photonPacket(c, d * Math.cos(angle), d * Math.sin(angle), angle, r * 0.33, '#ffca55', 4, t * 42);
      }
  }
  c.restore();
  if (alpha && separation > 0.25) {
    const x = cx + r * 0.81 * Math.cos(a),
      y = cy + r * 0.81 * Math.sin(a);
    c.save();
    c.globalAlpha = ease((separation - 0.25) / 0.75);
    c.fillStyle = '#ffeca9';
    c.font = 'bold 21px sans-serif';
    c.textAlign = 'center';
    c.fillText('α', x, y + r * 0.12 + 16);
    c.restore();
  }
}
