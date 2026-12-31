import * as T from 'three';
import { entryHeight, lead } from './history.js';
import { family, colors, examples } from './tracks.js';

// Screen-space ribbons with a soft halo. Each instance is one step in the transport
// history. All temporal state is derived from the clock, even on a backward seek.

export function ribbons(event, scale, uniforms, guided) {
  const g = new T.InstancedBufferGeometry();
  const quad = new T.PlaneGeometry(2, 2);
  g.index = quad.index;
  g.setAttribute('position', quad.attributes.position);
  const a = [],
    b = [],
    ink = [],
    groups = [],
    ids = [];
  for (const [index, track] of event.tracks.entries()) {
    const trace = guided && examples[event.id].includes(track.id);
    // The offscreen approach is an illustration before the recorded clock starts.
    const pts = track.parent
      ? track.points
      : [[-lead * event.durationNs, 0, entryHeight(event, -lead), 0], ...track.points];
    const col = new T.Color(colors[family(track.species)]).convertLinearToSRGB();
    const power = track.parent === 0 ? 2.4 : Math.min(1.3, 0.54 + Math.log10(1 + track.energyMeV) * 0.18);
    for (let i = 1; i < pts.length; i++) {
      const [t, x, y, z] = pts[i - 1],
        [end, X, Y, Z] = pts[i];
      if (end <= t || (x === X && y === Y && z === Z)) continue;
      ids.push(index);
      groups.push((trace ? 100 : 0) + Object.keys(colors).indexOf(family(track.species)));
      a.push(x * scale, y * scale, z * scale, t / event.durationNs);
      b.push(X * scale, Y * scale, Z * scale, end / event.durationNs);
      ink.push(col.r, col.g, col.b, power);
    }
  }
  for (const [name, list] of Object.entries({ a, b, ink }))
    g.setAttribute(name, new T.InstancedBufferAttribute(new Float32Array(list), 4));
  const role = new T.InstancedBufferAttribute(new Float32Array(ids.length), 1).setUsage(T.DynamicDrawUsage);
  g.setAttribute('role', role);
  g.setAttribute('trackId', new T.InstancedBufferAttribute(new Float32Array(ids), 1));
  g.setAttribute('groupId', new T.InstancedBufferAttribute(new Float32Array(groups), 1));
  g.instanceCount = a.length / 4;
  // The first segment is a visual continuation upstream. Its far end
  // follows the camera clipping plane, never a fixed point in the scene.
  const entry = new T.Vector2(12, entryHeight(event, 0) * scale);
  // The wall hides what lies behind it: tracks test depth against the solid parts, a second faint
  // pass keeps hidden stretches readable, and the glass panel veils the tracks below its top face.
  const wall = event.wall ? (event.wall.thicknessM * scale) / 2 : 0;
  const material = new T.ShaderMaterial({
    uniforms: {
      ...uniforms,
      entry: { value: entry },
      wall: { value: wall },
      hidden: { value: 0 },
      firstStep: { value: event.tracks[0].points[1][0] / event.durationNs },
    },
    transparent: true,
    depthTest: wall > 0,
    depthWrite: false,
    blending: T.NormalBlending,
    side: T.DoubleSide,
    forceSinglePass: true,
    vertexShader: `
 attribute vec4 a,b,ink;
 attribute float groupId,trackId,role; uniform bool historyOn; uniform float firstStep,selected; uniform float clock,spread,focus; uniform bool shower;
 uniform vec2 size,entry;
 varying vec4 tint;
 varying vec4 shape;
 varying vec3 place;
 varying float keep;
 void main(){
 vec3 stretch=vec3(spread,1.,spread);
 bool upstream=a.w<0.;
 vec4 p=projectionMatrix*modelViewMatrix*vec4(upstream?vec3(0.,entry.x,0.):a.xyz*stretch,1.);
 float f=clamp((clock-a.w)/max(1.e-10,b.w-a.w),0.,1.);
 vec4 q=projectionMatrix*modelViewMatrix*vec4(upstream?vec3(0.,entry.y,0.):mix(a.xyz,b.xyz,f)*stretch,1.);
 if(clock<a.w || p.w<.005 || q.w<.005 || (upstream && entry.x<=entry.y)){gl_Position=vec4(2.,2.,2.,1.);return;}
 vec2 d=(q.xy/q.w-p.xy/p.w)*.5*size;
 // Interpolate in screen space so the halo stays round even when the
 // upstream endpoint is at the near plane. Limit offscreen pixel lengths.
 if(upstream){
  d*=min(1.,(length(size)+length(q.xy/q.w*size))/max(length(d),.001));
  p=q;
  p.xy-=2.*d/size*q.w;
 }
 float len=length(d);
 vec2 axis=len<.001?vec2(1.,0.):d/len;
 float w=ink.a*clamp(size.y/820.,.78,2.);
 bool picked=focus==-2.?groupId>=100.:abs(mod(groupId,100.)-focus)<.1;
 bool muted=focus!=-1. && !picked && ink.a<2.;
 if(selected>=0.){picked=trackId==selected;muted=!picked;}
 if(historyOn){
  picked=role>.3;
  muted=role==0.;
  w=role==1.?1.65:role>.5?1.1:.72;
 }
 bool dense=shower && ink.a<2. && !picked;
 if(dense)w*=.78;
 if(picked)w*=1.6;
 float lead=step(clock,b.w);
 float u=(position.x+1.)*.5;
 place=upstream?vec3(0.,entry.y,0.):mix(a.xyz,mix(a.xyz,b.xyz,f),u);
 keep=picked?1.:0.;
 float offset=position.x*(lead*6.+.3)*w;
 float crossY=position.y*9.*w;
 gl_Position=mix(p,q,u);
 gl_Position.xy+=2.*(axis*offset+vec2(-axis.y,axis.x)*crossY)/size*gl_Position.w;
 shape=vec4((u*len+offset)/w,crossY,len,lead);
 shape.yz/=w;
 tint=vec4(ink.rgb, (.22+.48*exp(-3.*max(clock-(upstream?firstStep:b.w),0.)))*min(1.,len/w+.03));
 if(ink.a>2. || picked)tint.a*=1.8;
 if(dense)tint.a*=.42;
 if(muted)tint.a*=selected>=0.?.18:focus==-2.?.013:.04;
 shape.w*=muted?.01:(dense?.58:1.);
 if(historyOn){
  tint.a=(role==0.?.0008:(role==1.?1.05:role*.85))*min(1.,len/w+.015);
  if(role==1.)tint.rgb=mix(tint.rgb,vec3(1.),.23);
  shape.w*=role;
 }
 }
 `,
    fragmentShader: `
 varying vec4 shape,tint;
 varying vec3 place;
 varying float keep;
 uniform float wall,hidden;
 // How much of the track shows: the panel (1.3 m square) is glass, the rest of the wall is solid.
 float seen(){
 if(wall<=0.)return 1.;
 float side=sign(cameraPosition.y);
 float depth=wall-place.y*side;
 float cut=(side*wall-cameraPosition.y)/(place.y-cameraPosition.y);
 vec2 at=abs(cameraPosition.xz+(place.xz-cameraPosition.xz)*cut);
 float under=smoothstep(0.,wall*2.,depth)*step(max(at.x,at.y),.65);
 return mix(1.,mix(.34,.75,keep),under)*mix(1.,mix(.16,.5,keep),hidden);
 }
 void main(){
 float dx=max(-shape.x,shape.x-shape.z);
 float d=length(vec2(max(dx,0.),shape.y));
 float head=length(vec2(shape.x-shape.z,shape.y));
 float bulge=shape.w*(exp(-.38*head*head)+.45*exp(-.045*head*head));
 float ray=tint.a*(exp(-1.9*d*d)+.32*exp(-.32*d)+.08*exp(-.09*d*d));
 gl_FragColor=vec4(tint.rgb*1.14+vec3(.48)*bulge*bulge,min(1.,ray*1.3+bulge)*(1.-smoothstep(3.,8.8,d))*seen());
 }`,
  });
  const mesh = new T.Mesh(g, material);
  const aim = (_renderer, _scene, camera) => {
    // Depth along the incident +Y half-line is affine in world height.
    const m = camera.matrixWorldInverse.elements;
    const limit = m[6] > 0 ? Math.max(0.006, camera.near * 1.1) : camera.far * 0.99;
    const top = m[6] === 0 ? camera.far : (-limit - m[14]) / m[6];
    entry.set(Math.min(camera.far, top), entryHeight(event, uniforms.clock.value) * scale);
  };
  mesh.onBeforeRender = aim;
  if (wall) {
    const behind = material.clone();
    // clone() copies uniform values; the ghost pass must follow the same clock and selection
    behind.uniforms = { ...material.uniforms, hidden: { value: 1 } };
    behind.depthFunc = T.GreaterDepth;
    const ghost = new T.Mesh(g, behind);
    ghost.onBeforeRender = aim;
    ghost.frustumCulled = false;
    ghost.renderOrder = 3;
    mesh.add(ghost);
  }
  mesh.frustumCulled = false;
  mesh.renderOrder = 4;
  mesh.setLineage = (roles) => {
    for (let i = 0; i < ids.length; i++) role.array[i] = roles[ids[i]];
    role.needsUpdate = true;
  };
  return mesh;
}

// Optical marker for the first inelastic interaction, centered on its recorded vertex.
export function flare(event, scale, uniforms) {
  const geometry = new T.PlaneGeometry(2, 2);
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, when: { value: event.impactNs / event.durationNs } },
    transparent: true,
    blending: T.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
    vertexShader: `varying vec2 v;
 void main(){v=position.xy; vec4 pos=modelViewMatrix*vec4(0.,0.,0.,1.);pos.xy+=v*.38;gl_Position=projectionMatrix*pos;}`,
    fragmentShader: `varying vec2 v; uniform float clock,when;
 void main(){
 float age=clock-when;
 float pulse=exp(-age*12.);
 if(age<0.)discard;
 vec2 u=v/(.55+.45*pulse);
 float r=length(u);
 float core=exp(-r*24.)*2.+exp(-r*5.)*.4;
 float glint=exp(-abs(u.y)*160.-abs(u.x)*4.);
 vec3 c=mix(vec3(.22,.59,1.),vec3(1.,.74,.43),pulse);
 gl_FragColor=vec4((core+glint*.7)*(.38+pulse)*c,1.);
 }`,
  });
  const mesh = new T.Mesh(geometry, mat);
  mesh.position.fromArray(event.impact).multiplyScalar(scale);
  mesh.renderOrder = 5;
  return mesh;
}
