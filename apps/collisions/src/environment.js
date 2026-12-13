import * as T from 'three';

// The photographic backdrop is illustrative. Its curvature is deliberately independent
// of the local transport volume (flat, 500 m atmospheric layers or a laboratory slab).
export function backdrop(air, uniforms, earth) {
  const mat = new T.ShaderMaterial({
    uniforms: { ...uniforms, air: { value: air }, earth: { value: earth } },
    depthTest: false,
    depthWrite: false,
    vertexShader: `varying vec2 st;
 void main(){st=uv;gl_Position=vec4(position.xy,1.,1.);}`,
    fragmentShader: `
 varying vec2 st;
 uniform vec2 size;
 uniform float azimuth;
 uniform bool air;
 uniform sampler2D earth;
 float hash(vec2 p) {
 vec3 p3=fract(vec3(p.xyx)*.1031);
 p3+=dot(p3,p3.yzx+33.33);
 return fract((p3.x+p3.y)*p3.z);
 }
 float flecks(vec2 v,float cutoff){
 vec2 uv=fract(v)-.5;
 return smoothstep(cutoff,1.,hash(floor(v)))*exp(-dot(uv,uv)*100.);
 }
 float noise(vec2 p){
 vec2 f=fract(p),i=floor(p);
 f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1)),f.x),f.y);
 }
 float billows(vec2 v){
 float c=0.,weight=.5;
 for(int i=0;i<6;i++){
 c+=weight*noise(v);
 v=mat2(1.6,1.2,-1.2,1.6)*v;
 weight*=.52;
 }
 return c;
 }
 void main(){
 vec2 p=(st-.5)*vec2(size.x/size.y,1.);
 float tilt=air?.0:.21;
 float h=p.y+(air?.325:.31)+p.x*(p.x*.14-tilt);
 float yaw=.32*sin(azimuth);
 vec2 v=p+vec2(yaw,0.);
 float stars=flecks(v*79.,.966)+flecks(v*39.,.97)*.72+flecks(v*149.,.98)*.44;
 vec3 sky=vec3(.009,.019,.05)+stars*vec3(.68,.84,1.);
 float sun=exp(-abs(p.x-.52)*2.9);
 float light=.19+.81*sun;
 vec3 haze=vec3(.09,.40,.86)*exp(-abs(h)*(air?5.:16.))
 +vec3(.27,.5,.9)*exp(-abs(h)*88.)+vec3(1.,.84,.65)*exp(-abs(h)*320.)*sun;
 vec3 col=sky+haze*light;
 if(h<0.){
 vec2 coords=vec2(.498+.17*v.x,.71-sqrt(-h)*.4);
 vec3 land=texture2D(earth,coords).rgb;
 vec2 loc=coords*vec2(2.,1.)*87.;
 float cover=billows(loc);
 float clouds=smoothstep(.46,.75,cover);
 vec3 sea=land*vec3(.76,.96,1.08)+vec3(.045,.096,.17);
 col=mix(sea,vec3(.38,.64,.86)*cover,clouds)*(.46+.98*sun)+haze*light;
 }
 if(air && h>0. && h<.42){
 float density=exp(-h*6.)*(1.-smoothstep(.24,.42,h));
 vec2 flow=vec2(v.x*3.,h*32.);
 float vapor=billows(flow);
 col+=density*vec3(.08,.17,.26)*(.42+vapor);
 col+=pow(vapor,4.)*vec3(.47,.72,.92)*density;
 }
 col+=vec3(.013,.024,.038)*exp(-length(p)*3.);
 col*=1.-.46*dot(st-.5,st-.5);
 gl_FragColor=vec4(col+(hash(floor(gl_FragCoord.xy))-.5)/255.,1.);
 }`,
  });
  const mesh = new T.Mesh(new T.PlaneGeometry(2, 2), mat);
  mesh.frustumCulled = false;
  mesh.renderOrder = -10;
  return mesh;
}

export function slab(thickness) {
  const group = new T.Group();
  const body = new T.BoxGeometry(1.3, thickness, 1.3);
  const plate = new T.Mesh(
    body,
    new T.ShaderMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      vertexShader: `varying vec3 local,N;
 void main(){local=position;N=normal;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`,
      fragmentShader: `
 varying vec3 local,N;
 float line(float d,float width){return 1.-smoothstep(width,width+fwidth(d),abs(d));}
 void main(){
 vec2 v=local.xz;
 vec2 edge=.65-abs(v);
 float d=min(edge.x,edge.y);
 vec2 grid=abs(fract(v*8.+.5)-.5)/8.;
 float shine=exp(-abs(v.x-v.y*.4-.34)*4.);
 float brushed=fract(sin(floor(v.y*1600.))*3184.);
 vec3 c=vec3(.10,.21,.32)+vec3(.24,.33,.41)*(shine+.12*brushed);
 float rim=line(d-.022,.001)+line(d-.028,.0005)+line(d-.11,.001);
 float tick=abs(fract((abs(v.x)+abs(v.y)+d)*48.)-.5)/48.;
 float hashMarks=step(.042,d)*step(d,.068)*line(tick,.00045);
 vec2 bolts=vec2(min(grid.x,grid.y),d-.086);
 float bolt=step(.068,d)*line(length(bolts)-.007,.002);
 float fine=line(min(grid.x,grid.y),.00015);
 float ring=line(length(v)-.16,.0006)+line(length(v)-.166,.0002);
 c+=vec3(.53,.79,.93)*(rim*.6+hashMarks+bolt+fine*.25+ring*.5);
 float a=.30+.37*smoothstep(.32,.63,length(v))+.23*rim;
 if(abs(N.y)<.5){ c=vec3(.32,.48,.66)*(.54+shine)+.12;a=.8; }
 gl_FragColor=vec4(c,a);
 }`,
    }),
  );
  group.add(
    plate,
    new T.LineSegments(
      new T.EdgesGeometry(body),
      new T.LineBasicMaterial({ color: 0xb9e6ff, transparent: true, opacity: 0.68 }),
    ),
  );
  return group;
}
