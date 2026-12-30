// The "camera": glow, sun shafts, speed blur, film response, grain.
import * as THREE from 'three';
const VS = 'varying vec2 u;void main(){u=position.xy*.5+.5;gl_Position=vec4(position.xy,0.,1.);}';
export class Post {
  constructor(r, samples) {
    this.r = r; const f = { type: THREE.HalfFloatType, colorSpace: THREE.LinearSRGBColorSpace, magFilter: THREE.LinearFilter, minFilter: THREE.LinearFilter };
    this.main = new THREE.WebGLRenderTarget(4, 4, { ...f, samples }); this.mips = Array.from({ length: 6 }, () => new THREE.WebGLRenderTarget(4, 4, { ...f, depthBuffer: false })); this.ups = Array.from({ length: 5 }, () => new THREE.WebGLRenderTarget(4, 4, { ...f, depthBuffer: false }));
    this.cam = new THREE.Camera(); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3)); this.q = new THREE.Mesh(g); this.q.frustumCulled = false;
    const M = (fs, uniforms) => new THREE.ShaderMaterial({ vertexShader: VS, fragmentShader: 'varying vec2 u;' + fs, uniforms, depthTest: false, depthWrite: false });
    this.down = M(`uniform sampler2D t;uniform vec2 px;uniform float first;vec3 s(vec2 o){vec3 c=min(texture2D(t,u+o*px).rgb,vec3(60.));return c.r+c.g+c.b>=0.?c:vec3(0.);}
void main(){vec3 a=s(vec2(-1.,-1.)),b=s(vec2(1.,-1.)),c=s(vec2(-1.,1.)),d=s(vec2(1.,1.)),e=s(vec2(0.));vec3 r;
if(first>.5){vec4 w=1./(1.+vec4(max(a.r,a.g),max(b.r,b.g),max(c.r,c.g),max(d.r,d.g)));r=(a*w.x+b*w.y+c*w.z+d*w.w)/dot(w,vec4(1.));}else r=e*.5+(a+b+c+d)*.125;gl_FragColor=vec4(r,1.);}`, { t: { value: null }, px: { value: new THREE.Vector2() }, first: { value: 0 } });
    this.up = M(`uniform sampler2D t,b;uniform vec2 px;uniform float k;void main(){vec3 c=texture2D(t,u).rgb*4.;c+=(texture2D(t,u+vec2(px.x,0.)).rgb+texture2D(t,u-vec2(px.x,0.)).rgb+texture2D(t,u+vec2(0.,px.y)).rgb+texture2D(t,u-vec2(0.,px.y)).rgb)*2.;c+=texture2D(t,u+px).rgb+texture2D(t,u-px).rgb+texture2D(t,u+vec2(px.x,-px.y)).rgb+texture2D(t,u+vec2(-px.x,px.y)).rgb;gl_FragColor=vec4(mix(texture2D(b,u).rgb,c/16.,k),1.);}`, { t: { value: null }, b: { value: null }, px: { value: new THREE.Vector2() }, k: { value: .62 } });
    this.fin = M(`uniform sampler2D t,bl,sm;uniform vec2 foe,sun,res;uniform float blur,shaft,time,boost,fade,expo;uniform vec4 car;uniform vec2 turn;
float h(vec2 p){return fract(sin(dot(p,vec2(12.9898,78.233)))*43758.5453);}
vec3 film(vec3 c){const mat3 A=mat3(.59719,.076,.0284,.35458,.90834,.13383,.04823,.01566,.83777);const mat3 B=mat3(1.60475,-.10208,-.00327,-.53108,1.10813,-.07276,-.07367,-.00605,1.07602);c=A*c;vec3 a=c*(c+.0245786)-.000090537,b=c*(.983729*c+.432951)+.238081;return clamp(B*(a/b),0.,1.);}
void main(){float n=h(gl_FragCoord.xy+fract(time)*61.);vec2 d=u-foe;d.x*=res.x/res.y;float r=length(d);
 float mask=smoothstep(.82,1.35,length((u-car.xy)/car.zw));
 vec2 v=((u-foe)*smoothstep(.06,.62,r)*blur+turn*smoothstep(.02,.3,r))*mask;
 vec3 c=texture2D(t,u).rgb;if(!(c.r+c.g+c.b>=0.))c=vec3(0.);
 if(dot(v,v)>1e-7){vec3 s=vec3(0.);for(int i=0;i<9;i++){float k=(float(i)+n)/9.-.5;vec2 q=u-v*k;s+=min(texture2D(t,q).rgb,vec3(24.));}c=s/9.;}
 float fr=dot(u-.5,u-.5);c.r=mix(c.r,texture2D(t,u+(u-.5)*fr*.006).r,.7*(1.-step(1e-7,dot(v,v))));
 vec3 g=texture2D(bl,u).rgb;c=mix(c,g,.075+.05*boost);
 if(shaft>.001){vec2 s=(sun-u)*.72;vec3 a=vec3(0.);float w=1.;for(int i=0;i<14;i++){vec3 x=texture2D(sm,u+s*(float(i)+n)/14.).rgb;a+=max(x-1.6,0.)*w;w*=.93;}c+=a*vec3(1.,.80,.55)*.0085*shaft;}
 c*=1.18*(1.-fr*.85);c=film(c*expo);
 float l=dot(c,vec3(.2126,.7152,.0722));c=mix(vec3(l),c,1.10);c=pow(max(c,0.),vec3(1./2.2));c=mix(c,c*c*(3.-2.*c),.16);
 c+=(h(gl_FragCoord.xy*1.3+time)-.5)*.014*(1.-l*.6);gl_FragColor=vec4(c*fade,1.);}`, { t: { value: null }, bl: { value: null }, sm: { value: null }, foe: { value: new THREE.Vector2(.5, .5) }, sun: { value: new THREE.Vector2() }, res: { value: new THREE.Vector2() }, turn: { value: new THREE.Vector2() }, car: { value: new THREE.Vector4(.5, .3, .1, .1) }, blur: { value: 0 }, shaft: { value: 0 }, time: { value: 0 }, boost: { value: 0 }, fade: { value: 1 }, expo: { value: 1.45 } });
  }
  size(w, h) { this.main.setSize(w, h); let a = w, b = h; for (let i = 0; i < 6; i++) { a = Math.max(2, a >> 1); b = Math.max(2, b >> 1); this.mips[i].setSize(a, b); if (i < 5) this.ups[i].setSize(a, b); } this.fin.uniforms.res.value.set(w, h); }
  pass(m, out) { this.q.material = m; this.r.setRenderTarget(out); this.r.render(this.q, this.cam); }
  render(scene, cam) {
    const r = this.r; r.setRenderTarget(this.main); r.clear(); r.render(scene, cam); let s = this.main; const d = this.down.uniforms;
    this.mips.forEach((m, i) => { d.t.value = s.texture; d.px.value.set(1 / s.width, 1 / s.height); d.first.value = i ? 0 : 1; this.pass(this.down, m); s = m; });
    for (let i = 4; i >= 0; i--) { const e = this.up.uniforms; e.t.value = s.texture; e.b.value = this.mips[i].texture; e.px.value.set(1 / s.width, 1 / s.height); this.pass(this.up, this.ups[i]); s = this.ups[i]; }
    const f = this.fin.uniforms; f.t.value = this.main.texture; f.bl.value = s.texture; f.sm.value = this.mips[2].texture; this.pass(this.fin, null);
  }
}
