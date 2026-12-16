// Orthographic sphere impostors. Solve the visible hemisphere at each fragment,
// including its depth. One context serves the atom, density and decay passes.
const vertex = `#version 300 es
layout(location=0) in vec4 sphere;
layout(location=1) in float species;
uniform vec2 viewport;
out vec2 uv;
flat out float kind;
flat out vec4 body;
void main(){
  uv=vec2((gl_VertexID&1)*2-1,(gl_VertexID>>1)*2-1);
  body=sphere;
  kind=species;
  vec2 pixel=sphere.xy+uv*sphere.w;
  gl_Position=vec4((pixel/viewport*2.-1.)*vec2(1.,-1.),0.,1.);
}`;
const fragment = `#version 300 es
precision highp float;
in vec2 uv;
flat in float kind;
flat in vec4 body;
uniform vec2 viewport;
uniform vec2 center;
uniform float extent;
uniform int focus;
out vec4 color;
void main(){
 float d=dot(uv,uv);
 if(d>1.)discard;
 float z=sqrt(max(0.,1.-d));
 bool activeKind=focus==0 || int(kind)==focus || (focus==4 && kind<3.);
 vec3 n=vec3(uv,z);
 vec3 p=vec3(body.xy-center,body.z)+body.w*n;
 gl_FragDepth=.51-.15*p.z/max(viewport.x,viewport.y)-(activeKind?.18:0.);
 vec3 key=normalize(vec3(-.55,-.76,.62));
 vec3 halfDir=normalize(key+vec3(0,0,1));
 float lit=max(0.,dot(n,key));
 float spec=max(0.,dot(n,halfDir));
 float rim=pow(1.-z,2.4);
 float radius=length(p)/extent;
 float ao=kind==3.?1.:mix(.26,1.,smoothstep(.36,1.,radius));
 float facing=dot(normalize(p),n);
 ao*=.7+.3*smoothstep(-.3,.8,facing);
 vec3 base=kind==1.?vec3(.92,.226,.115):kind==2.?vec3(.93,.835,.68):vec3(.05,.57,1.);
 vec3 shade=base*(.23+.93*lit)+vec3(.08,.11,.23)*max(0.,n.x);
 shade+=vec3(.93,.95,1.)*(.27*pow(spec,13.)+.48*pow(spec,58.));
 shade+=vec3(.33,.64,1.)*rim*(.58+.43*n.x);
 shade+=vec3(.15,.3,.63)*pow(max(0.,dot(n,normalize(vec3(.86,.48,.25)))),9.);
 shade*=ao;
 if(focus!=0 && activeKind)shade+=.42*rim;
 if(kind!=2. && body.w>5.){
   vec2 q=abs(uv);
   float mark=length(vec2(max(q.x-.29,0.),q.y));
   if(kind==1.)mark=min(mark,length(vec2(max(q.y-.29,0.),q.x)));
   float aa=max(fwidth(mark),.005);
   shade=mix(shade,kind==1.?vec3(1.,.96,.86):vec3(.025,.075,.15),1.-smoothstep(.055-aa*.5,.055+aa*.5,mark));
 }
 float alpha=activeKind?1.:.23;
 color=vec4(shade*alpha,alpha);
}`;

const density = `#version 300 es
precision highp float;
in vec2 uv;
flat in float kind;
flat in vec4 body;
uniform float strength;
out vec4 color;
void main(){
 float d=dot(uv,uv);
 if(d>1.)discard;
 float nearSide=smoothstep(-.65,.8,body.z);
 vec3 tint=mix(vec3(.48,.18,1.),vec3(.09,1.,.87),nearSide);
 float a=strength*(exp(-4.5*d)-.0111);
 tint=mix(tint,vec3(.61,.16,1.),smoothstep(.42,.94,kind));
 color=vec4(tint*a,a);
}`;

let renderer;
function create() {
  const surface = document.createElement('canvas');
  const gl = surface.getContext('webgl2', { alpha: true, antialias: true, premultipliedAlpha: true });
  if (!gl) return null;
  surface.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
    renderer = null;
  });
  surface.addEventListener('webglcontextrestored', () => {
    renderer = undefined;
  });
  function compile(type, source) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(shader));
    return shader;
  }
  const vs = compile(gl.VERTEX_SHADER, vertex);
  const programs = new Map();
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  for (let i = 0; i < 2; i++) {
    gl.enableVertexAttribArray(i);
    gl.vertexAttribPointer(i, i === 0 ? 4 : 1, gl.FLOAT, false, 20, i * 16);
    gl.vertexAttribDivisor(i, 1);
  }
  return (c, w, h, shader, data, uniforms) => {
    let program = programs.get(shader);
    if (!program) {
      program = gl.createProgram();
      gl.attachShader(program, vs);
      gl.attachShader(program, compile(gl.FRAGMENT_SHADER, shader));
      gl.linkProgram(program);
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program));
      programs.set(shader, program);
    }
    const scale = Math.min(c.getTransform().a, 2048 / Math.max(w, h));
    if (surface.width !== Math.round(w * scale)) surface.width = Math.round(w * scale);
    if (surface.height !== Math.round(h * scale)) surface.height = Math.round(h * scale);
    gl.viewport(0, 0, surface.width, surface.height);
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.useProgram(program);
    for (const [key, value] of Object.entries({ viewport: [w, h], ...uniforms })) {
      const loc = gl.getUniformLocation(program, key);
      if (Array.isArray(value)) gl.uniform2fv(loc, value);
      else if (key === 'focus') gl.uniform1i(loc, value);
      else gl.uniform1f(loc, value);
    }
    if (shader === density) {
      gl.disable(gl.DEPTH_TEST);
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE);
    } else {
      gl.enable(gl.DEPTH_TEST);
      gl.disable(gl.BLEND);
    }
    gl.bufferData(gl.ARRAY_BUFFER, data, gl.STREAM_DRAW);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, data.length / 5);
    c.drawImage(surface, 0, 0, w, h);
  };
}

export function pass(c, shader, data, uniforms) {
  if (renderer === undefined) renderer = create();
  if (!renderer) return false;
  try {
    renderer(c, c.canvas.clientWidth, c.canvas.clientHeight, shader, data, uniforms);
    return true;
  } catch (error) {
    console.warn('Atom renderer using canvas fallback', error);
    renderer = null;
    return false;
  }
}
const ids = { proton: 1, neutron: 2, electron: 3, nucleon: 4 };
export function spheres(c, bodies, cx, cy, focus) {
  let extent = 0;
  const data = new Float32Array(bodies.length * 5);
  bodies.forEach(({ x, y, z, r, kind }, i) => {
    if (kind !== 'electron') extent = Math.max(extent, Math.hypot(x - cx, y - cy, z) + r);
    data.set([x, y, z, r, ids[kind]], i * 5);
  });
  return pass(c, fragment, data, { center: [cx, cy], extent, focus: ids[focus] ?? 0 });
}

export function mist(c, cx, cy, r, points, count, project, brightness) {
  const data = new Float32Array(count * 5);
  for (let i = 0; i < count; i++) {
    const { x, y, z } = project(points[i]);
    data.set([cx + x * r, cy + y * r, z, r * (0.052 + 0.016 * (i % 7)), Math.hypot(x, y, z)], i * 5);
  }
  c.save();
  c.globalCompositeOperation = 'lighter';
  const painted = pass(c, density, data, { strength: 0.024 * brightness });
  c.restore();
  return painted;
}
