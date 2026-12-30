// Light, air and materials. Every surface shares one sun and one photographed sky:
// distance haze is read from that same photo, so land melts into it at the horizon.
import * as THREE from 'three';
export const SUN = new THREE.Vector3(Math.cos(.623) * Math.cos(.2), Math.sin(.2), Math.sin(.623) * Math.cos(.2)); // the light
export const SUNSKY = new THREE.Vector3(Math.cos(.623) * Math.cos(.14), Math.sin(.14), Math.sin(.623) * Math.cos(.14)); // where the photo shows it
export const SUNCOL = new THREE.Color(15, 9.6, 5.1);
export const U = { skyT: { value: null }, time: { value: 0 }, noiseT: { value: null }, sunDir: { value: SUN }, sunCol: { value: SUNCOL }, focus: { value: new THREE.Vector3() } };
const SKY = `
uniform sampler2D skyT; uniform vec3 sunDir; uniform vec3 sunCol; uniform float time;
vec3 skyAt(vec3 d,float lod){float e=asin(clamp(d.y,-1.,1.))*57.29578;vec2 uv=vec2(atan(d.z,d.x)*.15915494+.5,(clamp(e,-3.6,61.6)+4.043)/66.094);
 vec3 v=min(textureLod(skyT,uv,lod).rgb,.985);v*=v;return v/(1.-v);}
vec3 airCol(vec3 d){vec3 h=normalize(vec3(d.x,clamp(d.y,.03,.2),d.z));vec3 c=skyAt(h,5.5);float m=max(dot(d,sunDir),0.);return c*mix(.92,.70,pow(m,5.))+sunCol*.012*pow(m,6.);}
`;
// patch(material, opts): haze for all, plus optional shader pieces
export function patch(mat, o = {}) {
  const prev = mat.onBeforeCompile;
  mat.onBeforeCompile = (s, r) => {
    prev?.call(mat, s, r); Object.assign(s.uniforms, U, o.uniforms || {});
    s.vertexShader = s.vertexShader.replace('#include <fog_pars_vertex>', 'varying vec3 vWP;uniform float time;uniform vec3 focus;\n' + (o.vpars || ''))
      .replace('#include <fog_vertex>', `{vec4 q=vec4(transformed,1.);
#ifdef USE_INSTANCING
q=instanceMatrix*q;
#endif
vWP=(modelMatrix*q).xyz;}` + (o.vend || ''));
    if (o.vpos) s.vertexShader = s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + o.vpos);
    if (o.vnormal) s.vertexShader = s.vertexShader.replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n' + o.vnormal);
    let f = s.fragmentShader.replace('#include <fog_pars_fragment>', 'varying vec3 vWP;uniform sampler2D noiseT;' + SKY + (o.fpars || ''))
      .replace('#include <fog_fragment>', `{vec3 d=vWP-cameraPosition;float D=length(d);d/=D;
 float low=exp(-max(vWP.y+6.,0.)*.045);float mist=.55+.9*texture2D(noiseT,vWP.xz*.0011+time*.0006).r;
 float f=1.-exp(-(D*.00105+max(D-60.,0.)*.0034*low*mist));vec3 air=airCol(d),c=gl_FragColor.rgb;float ok=dot(c,vec3(1.));if(!(ok>=0.&&ok<900.))c=ok>=900.?vec3(60.):air*.3;gl_FragColor.rgb=mix(min(c,vec3(200.)),air,clamp(f,0.,1.));}`);
    if (o.color) f = f.replace('#include <map_fragment>', '#include <map_fragment>\n' + o.color);
    if (o.rough) f = f.replace('#include <roughnessmap_fragment>', '#include <roughnessmap_fragment>\n' + o.rough);
    if (o.normal) f = f.replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + o.normal);
    if (o.soft) f = f.replace('#include <normal_fragment_begin>', 'float faceDirection=1.;vec3 normal=normalize(vNormal);vec3 nonPerturbedNormal=normal;');
    if (o.glow) f = f.replace('#include <opaque_fragment>', o.glow + '\n#include <opaque_fragment>');
    s.fragmentShader = f;
  };
  mat.customProgramCacheKey = () => o.key || mat.type + JSON.stringify([o.vpos, o.color, o.rough, o.normal, o.soft, o.glow, o.vend, o.vnormal]);
  return mat;
}
// sunlight shining through leaves and grass from behind
export const THROUGH = (k) => `{vec3 vd=normalize(vWP-cameraPosition);float b=pow(max(dot(vd,sunDir),0.),2.5);outgoingLight+=diffuseColor.rgb*sunCol*${k}*(.12+b)*vThru;}`;
export function sky() {
  const m = new THREE.ShaderMaterial({ side: THREE.BackSide, depthWrite: false, uniforms: { ...U, sunSky: { value: SUNSKY } },
    vertexShader: 'varying vec3 vD;void main(){vD=position;vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.);gl_Position=p.xyww;}',
    fragmentShader: 'varying vec3 vD;uniform vec3 sunSky;' + SKY + `void main(){vec3 d=normalize(vD);vec3 c=skyAt(d,0.);float a=acos(clamp(dot(d,sunSky),-1.,1.));
 c+=vec3(90.,62.,34.)*(1.-smoothstep(.0085,.0125,a))+vec3(2.2,1.45,.7)*exp(-a*26.);gl_FragColor=vec4(c,1.);}` });
  const s = new THREE.Mesh(new THREE.SphereGeometry(10, 32, 24), m); s.frustumCulled = false; s.renderOrder = 5; return s;
}
export function environment(renderer, buf) { // env.hdr, plain RGBE
  const b = new Uint8Array(buf); let i = 0, nl = 0; while (nl < 4) if (b[i++] === 10) nl++;
  const w = 512, h = 256, out = new Uint16Array(w * h * 4), H = THREE.DataUtils.toHalfFloat;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const p = i + (y * w + x) * 4, q = ((h - 1 - y) * w + x) * 4, e = b[p + 3] ? 2 ** (b[p + 3] - 136) : 0; for (let k = 0; k < 3; k++) out[q + k] = H(b[p + k] * e); out[q + 3] = 15360; }
  const t = new THREE.DataTexture(out, w, h, THREE.RGBAFormat, THREE.HalfFloatType); t.mapping = THREE.EquirectangularReflectionMapping; t.colorSpace = THREE.LinearSRGBColorSpace; t.magFilter = t.minFilter = THREE.LinearFilter; t.needsUpdate = true;
  const g = new THREE.PMREMGenerator(renderer), r = g.fromEquirectangular(t).texture; t.dispose(); g.dispose(); return r;
}
