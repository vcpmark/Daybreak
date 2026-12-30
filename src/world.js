// Road, land, grass, trees and roadside furniture.
import * as THREE from 'three';
import { N, STEP, LEN, HW, X, Y, Z, TX, TZ, K, VD, VH, land, near, ground, pose, bank } from './track.js';
import { patch, THROUGH, U } from './look.js';
import { rng, unpack, noise, fbm, smooth, clamp, lerp } from './util.js';
const M4 = new THREE.Matrix4(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), S = new THREE.Vector3(), UP = new THREE.Vector3(0, 1, 0), p = {};
const geo = (pos, idx, extra = {}) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); for (const k in extra) g.setAttribute(k, new THREE.Float32BufferAttribute(extra[k][0], extra[k][1])); g.setIndex(idx); g.computeVertexNormals(); return g; };
const GROUND = `
 vec2 w=vWP.xz;vec3 n1=texture2D(noiseT,w*.0043).rgb,n2=texture2D(noiseT,w*.031).rgb;
 vec3 gA=texture2D(grassT,w*.31).rgb,gB=texture2D(grassT,w.yx*.073+.37).rgb;vec3 gr=gA*(.45+1.1*dot(gB,vec3(.4)));
 float gl=dot(gr,vec3(.33));vec3 straw=gl*vec3(1.32,1.02,.50),lush=gl*vec3(.70,1.06,.36);
 float dry=smoothstep(.36,.66,n1.r*.6+n2.r*.4);gr=mix(lush,straw,dry);
 vec3 di=texture2D(dirtT,w*.24).rgb*texture2D(dirtT,w*.057+.2).rgb*3.4;
 float bare=clamp(vDirt*1.35+smoothstep(.64,.78,n2.g*.5+n1.g*.5)*.55-gA.g*.5*vDirt,0.,1.);
 diffuseColor.rgb=mix(gr*.82,di*vec3(.95,.83,.70),bare);`;
export function buildWorld(T, treeBuf, quality) {
  const root = new THREE.Group(), R = rng(27);
  // ---- land
  const landMat = patch(new THREE.MeshStandardMaterial({ roughness: .96 }), { key: 'land', uniforms: { grassT: { value: T.grass }, dirtT: { value: T.dirt } }, vpars: 'attribute float dirt;varying float vDirt;', vend: 'vDirt=dirt;', fpars: 'varying float vDirt;uniform sampler2D grassT,dirtT;', color: GROUND });
  { const ax = (c, half) => { const o = []; for (let v = -half; v <= half; v += 8) o.push(c + v); let st = 10, e = half; while (e < 2600) { e += st; st *= 1.16; o.push(c + e); o.unshift(c - e); } return o; };
    const xs = ax(-20, 560), zs = ax(262, 400), pos = [], idx = [], dirt = [];
    for (const z of zs) for (const x of xs) { const i = near(x, z); pos.push(x, land(x, z, i) - 1.5 * (1 - smooth(13, 21, i[0])), z); dirt.push(0); }
    const w = xs.length; for (let j = 0; j < zs.length - 1; j++) for (let i = 0; i < w - 1; i++) { const a = j * w + i; idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1); }
    const m = new THREE.Mesh(geo(pos, idx, { dirt: [dirt, 1] }), landMat); m.receiveShadow = true; root.add(m); }
  // ---- verges
  for (const side of [0, 1]) { const pos = [], idx = [], dirt = [], n = VD.length, sg = side ? 1 : -1;
    for (let r = 0; r <= N; r++) { const i = r % N; VD.forEach((v, j) => { pos.push(X[i] - TZ[i] * v * sg, VH[(i * 2 + side) * n + j] - (j == n - 1 ? .35 : 0), Z[i] + TX[i] * v * sg); dirt.push([1, .95, .5, .1, 0, 0, 0, 0][j]); }); }
    for (let r = 0; r < N; r++) for (let j = 0; j < n - 1; j++) { const a = r * n + j, b = a + n; side ? idx.push(a, a + 1, b, a + 1, b + 1, b) : idx.push(a, b, a + 1, a + 1, b, b + 1); }
    const m = new THREE.Mesh(geo(pos, idx, { dirt: [dirt, 1] }), landMat); m.receiveShadow = true; root.add(m); }
  // ---- road
  { const pos = [], idx = [], uv = [], c = [-1, -.5, 0, .5, 1], n = 5;
    for (let r = 0; r <= N; r++) { const i = r % N; for (const v of c) { const d = v * HW; pos.push(X[i] - TZ[i] * d, Y[i] - d * bank(i * LEN / N) + .012, Z[i] + TX[i] * d); uv.push(d, r * LEN / N); } }
    for (let r = 0; r < N; r++) for (let j = 0; j < n - 1; j++) { const a = r * n + j, b = a + n; idx.push(a, a + 1, b, a + 1, b + 1, b); }
    const mat = patch(new THREE.MeshStandardMaterial({ roughness: .8 }), { key: 'road', uniforms: { asT: { value: T.asphalt }, nrT: { value: T.asphalt_nr }, wearT: { value: T.wear }, len: { value: LEN } },
      vpars: 'attribute vec2 rd;varying vec2 vR;', vend: 'vR=rd;',
      fpars: `varying vec2 vR;uniform sampler2D asT,nrT,wearT;uniform float len;
 float band(float x,float c,float w){float f=fwidth(x)*.75+.004;return 1.-smoothstep(max(w-f,0.),w+f,abs(x-c));}`,
      color: `vec2 au=vWP.xz/3.;vec3 A=texture2D(asT,au).rgb,NR=texture2D(nrT,au).rgb;vec3 W=texture2D(wearT,vec2(vR.x/12.+.5,vR.y/60.)).rgb;
 vec3 W2=texture2D(noiseT,vWP.xz*.013).rgb;float hgt=dot(A,vec3(.333));
 float damp=smoothstep(.40,.80,W.g*.62+W2.r*.5);
 vec3 road=A*1.28*(.42+W.r*1.16)*mix(.55,1.,W.b);road*=mix(1.,.50,damp);
 float worn=smoothstep(.13,.42,hgt+.30*W2.b+(W.r-.5)*1.2+.12);
 float dash=step(fract(vR.y/9.),.36);float ln=max(band(abs(vR.x),5.62,.075),band(vR.x,0.,.065)*dash);
 float sl=0.;{float q=mod(vR.y+len*.5,len)-len*.5;float ck=mod(floor((vR.x+6.)/.6)+floor(q/.6),2.);float on=step(abs(q),.9);sl=on*step(abs(vR.x),5.5);ln=max(ln*(1.-on),sl*ck);road=mix(road,vec3(.012),sl*(1.-ck)*.85);}
 ln*=mix(.35,1.,worn)*.92;road=mix(road,vec3(.60,.585,.54)*(.75+hgt),ln);
 float gv=smoothstep(5.55,6.05,abs(vR.x)+(W2.g-.5)*1.3+(hgt-.3)*.6);road=mix(road,vec3(.16,.125,.09)*(.5+hgt*1.8),gv);
 diffuseColor.rgb=road;`,
      rough: 'roughnessFactor=mix(mix(NR.b,.62,ln*.6),.17+.25*hgt,damp*(1.-gv)*(1.-.4*ln));',
      normal: `{vec3 g=vec3((NR.xy*2.-1.)*mix(.52,.12,damp)*(1.-.5*ln),1.);float far=smoothstep(8.,70.,length(vViewPosition));g.xy*=1.-.8*far;normal=normalize(normal+(viewMatrix*vec4(g.x,0.,-g.y,0.)).xyz);}` });
    const g = geo(pos, idx, { rd: [uv, 2] }); const m = new THREE.Mesh(g, mat); m.receiveShadow = true; root.add(m); }
  // ---- kerbs on the inside of bends, steel barriers on the outside
  const metal = patch(new THREE.MeshStandardMaterial({ color: 0x9a9fa3, metalness: .85, roughness: .42, side: THREE.DoubleSide }), { key: 'metal', color: 'diffuseColor.rgb*=.55+.8*texture2D(noiseT,vec2(vWP.x+vWP.z,vWP.y*2.)*.21).b;', rough: 'roughnessFactor*=.7+.7*texture2D(noiseT,vWP.xz*.4).g;' });
  const posts = []; const rail = { pos: [], idx: [] }, kerb = { pos: [], idx: [], col: [] };
  const RP = [[0, .42], [.05, .47], [.05, .54], [0, .585], [0, .61], [.05, .655], [.05, .725], [0, .775]];
  const strip = (o, prof, i, sd, base, start) => { const n = prof.length, b = o.pos.length / 3; for (const [a, y] of prof) { const d = sd * (base - a), s = i * LEN / N; pose(s, d, p); o.pos.push(p.x, ground(s, Math.abs(base) > HW + .8 ? sd * base : sd * HW) + y, p.z); } if (!start) for (let j = 0; j < n - 1; j++) o.idx.push(b - n + j, b + j, b - n + j + 1, b - n + j + 1, b + j, b + j + 1); };
  let was = 0, kw = 0;
  for (let i = 0; i <= N; i++) { const a = i % N; let mk = 0; for (let j = -14; j <= 14; j++) { const k = K[(a + j + N) % N]; if (Math.abs(k) > Math.abs(mk)) mk = k; }
    const on = Math.abs(mk) > .0062 ? -Math.sign(mk) : 0; if (on) { strip(rail, RP, a, on, HW + 2.6, was !== on); if (i % 2 == 0) posts.push([a, on]); } was = on;
    const ko = Math.abs(K[a]) > .0068 ? Math.sign(K[a]) : 0; if (ko) { const n = kerb.pos.length; strip(kerb, [[.55, .02], [.38, .075], [-.25, .075], [-.45, -.02]], a, ko, HW, kw !== ko); for (let q = n; q < kerb.pos.length; q += 3) kerb.col.push(i * LEN / N); } kw = ko; }
  { const m = new THREE.Mesh(geo(rail.pos, rail.idx), metal); m.castShadow = m.receiveShadow = true; root.add(m);
    const km = patch(new THREE.MeshStandardMaterial({ roughness: .6, side: THREE.DoubleSide }), { key: 'kerb', vpars: 'attribute float ks;varying float vK;', vend: 'vK=ks;', fpars: 'varying float vK;', color: 'float kk=step(.5,fract(vK/3.));vec3 kn=texture2D(noiseT,vWP.xz*.6).rgb;diffuseColor.rgb=mix(vec3(.52,.50,.46),vec3(.36,.030,.022),kk)*(.55+.8*kn.b);' });
    const k = new THREE.Mesh(geo(kerb.pos, kerb.idx, { ks: [kerb.col, 1] }), km); k.receiveShadow = true; root.add(k);
    const pm = new THREE.InstancedMesh(new THREE.BoxGeometry(.09, 1, .14), metal, posts.length); posts.forEach(([a, sd], n) => { const s = a * LEN / N; pose(s, sd * (HW + 2.74), p); pm.setMatrixAt(n, M4.compose(V.set(p.x, ground(s, sd * (HW + 2.7)) + .22, p.z), Q.setFromAxisAngle(UP, Math.atan2(p.tx, p.tz)), S.set(1, 1, 1))); }); pm.castShadow = pm.receiveShadow = true; root.add(pm); }
  // ---- marker posts with reflectors
  { const list = []; for (let s = 12; s < LEN; s += 32) for (const sd of [-1, 1]) if (Math.abs(K[Math.floor(s / LEN * N)]) < .009) list.push([s, sd * (HW + 1.5)]);
    const g = new THREE.CylinderGeometry(.05, .055, 1.05, 8); const m = new THREE.InstancedMesh(g, patch(new THREE.MeshStandardMaterial({ roughness: .5 }), { key: 'post', vpars: 'varying float vy;', vend: 'vy=position.y;', fpars: 'varying float vy;', color: 'diffuseColor.rgb=vec3(.62,.61,.58);if(vy>.2&&vy<.42)diffuseColor.rgb=vec3(.02);if(vy>.27&&vy<.36)diffuseColor.rgb=vec3(.7,.12,.02);' }), list.length);
    list.forEach(([s, d], i) => { pose(s, d, p); m.setMatrixAt(i, M4.makeTranslation(p.x, ground(s, d) + .45, p.z)); }); m.castShadow = true; root.add(m); }
  // ---- arrow boards
  { const c = document.createElement('canvas'); c.width = 256; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#14161a'; x.fillRect(0, 0, 256, 128); x.fillStyle = '#e9e4d6'; for (let i = 0; i < 3; i++) { x.beginPath(); x.moveTo(30 + i * 74, 14); x.lineTo(66 + i * 74, 14); x.lineTo(98 + i * 74, 64); x.lineTo(66 + i * 74, 114); x.lineTo(30 + i * 74, 114); x.lineTo(62 + i * 74, 64); x.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; const mat = patch(new THREE.MeshStandardMaterial({ map: t, roughness: .45, side: THREE.DoubleSide }), { key: 'sign' });
    let last = -99; for (let i = 0; i < N; i += 7) if (Math.abs(K[i]) > .0085 && i - last > 12) { last = i; const s = i * LEN / N, sd = -Math.sign(K[i]); pose(s, sd * (HW + 4), p); const m = new THREE.Mesh(new THREE.PlaneGeometry(1.9, .95), mat); m.position.set(p.x, ground(s, sd * (HW + 4)) + 1.5, p.z); m.rotation.y = Math.atan2(-p.tx, -p.tz) + (K[i] > 0 ? -.35 : .35); if (K[i] < 0) m.scale.x = -1; m.castShadow = true; root.add(m); const l = new THREE.Mesh(new THREE.BoxGeometry(.07, 1.6, .07), metal); l.position.copy(m.position); l.position.y -= .75; root.add(l); } }
  // ---- start gantry
  { const c = document.createElement('canvas'); c.width = 2048; c.height = 192; const x = c.getContext('2d'); x.fillStyle = '#0d1013'; x.fillRect(0, 0, 2048, 192); x.fillStyle = '#f1ece0'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 128px "Helvetica Neue",Arial,sans-serif'; x.letterSpacing = '38px'; x.fillText('DAYBREAK', 1024, 102); for (let i = 0; i < 16; i++) for (let j = 0; j < 8; j++) if ((i + j) & 1) { x.fillRect(i * 24, j * 24, 24, 24); x.fillRect(2024 - i * 24, j * 24, 24, 24); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; const g = new THREE.Group(); pose(0, 0, p); g.position.set(p.x, p.y, p.z); g.rotation.y = Math.atan2(-p.tx, -p.tz);
    const steel = patch(new THREE.MeshStandardMaterial({ color: 0x17191c, metalness: .6, roughness: .45 }), { key: 'steel' }), add = (w, h, d, a, b, e) => { const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), steel); m.position.set(a, b, e); m.castShadow = m.receiveShadow = true; g.add(m); return m; };
    for (const sx of [-8.6, 8.6]) { for (const o of [-.35, .35]) add(.13, 7.6, .13, sx, 3.2, o); for (let y = 0; y < 6; y++) { const b = add(.06, 1.35, .06, sx, .6 + y * 1.05, 0); b.rotation.x = y % 2 ? .6 : -.6; } add(1.1, .5, 1.5, sx, .02, 0); }
    add(17.5, .12, .12, 0, 7, .35); add(17.5, .12, .12, 0, 7, -.35); add(17.5, .12, .12, 0, 5.5, .35); add(17.5, .12, .12, 0, 5.5, -.35);
    const b = new THREE.Mesh(new THREE.PlaneGeometry(14.6, 1.37), patch(new THREE.MeshStandardMaterial({ map: t, roughness: .5, side: THREE.DoubleSide }), { key: 'sign' })); b.position.set(0, 6.25, .44); b.castShadow = true; g.add(b); const b2 = b.clone(); b2.rotation.y = Math.PI; b2.position.z = -.44; g.add(b2); root.add(g); }
  // ---- trees: full models up close, pictures of those same models beyond
  const TB = unpack(treeBuf), kinds = [['aspen', 'aspen', 'bark_birch', [1.0, .90, .70]], ['oak', 'oak', 'bark_oak', [1.05, .80, .42]], ['ash', 'ash', 'bark_oak', [.95, .86, .60]], ['pine', 'pine', 'bark_oak', [.55, .62, .50]], ['bush', 'oak', 'bark_oak', [.95, .82, .45]], ['bush2', 'ash', 'bark_oak', [1.0, .80, .45]]];
  const SWAY = 'float vS=0.;{vec3 ip=vec3(instanceMatrix[3][0],0.,instanceMatrix[3][2]);float h=max(position.y,0.);transformed.x+=sin(time*1.3+ip.x*.3+position.z*1.7)*.012*h;transformed.z+=cos(time*1.1+ip.z*.3+position.x*1.9)*.010*h;transformed+=normal*sin(time*3.1+dot(position,vec3(3.1,2.3,2.7)))*.018;}';
  const NEARMAX = quality > 0 ? 26 : 14, types = kinds.map(([k, leaf, bark, tint]) => {
    const h = TB.head[k], s = h.s, mk = (o, a) => { const g = new THREE.BufferGeometry(); const q = TB.get(Int16Array, o.p), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] / 32767 * s; g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(TB.get(Int8Array, o.n), 3, true)); g.setAttribute('uv', a ? new THREE.BufferAttribute(TB.get(Uint8Array, o.u), 2, true) : new THREE.BufferAttribute(TB.get(Float32Array, o.u), 2)); if (a) g.setAttribute('ao', new THREE.BufferAttribute(TB.get(Uint8Array, o.a), 1, true)); g.setIndex(new THREE.BufferAttribute(TB.get(Uint16Array, o.i), 1)); return g; };
    const bg = mk(h.b), lg = mk(h.l, 1), lt = T['leaf_' + leaf];
    const bm = patch(new THREE.MeshStandardMaterial({ map: T[bark], roughness: .9 }), { key: 'bark' });
    const lm = patch(new THREE.MeshStandardMaterial({ map: lt, roughness: .62, alphaTest: .45, side: THREE.DoubleSide, alphaToCoverage: true, color: new THREE.Color(...tint) }), { key: 'leaf', soft: 1, vpars: 'attribute float ao;varying float vThru;', vend: 'vThru=ao;', fpars: 'varying float vThru;', vpos: SWAY, color: 'diffuseColor.rgb*=vThru;', glow: THROUGH('.085') });
    const B = new THREE.InstancedMesh(bg, bm, NEARMAX), Lf = new THREE.InstancedMesh(lg, lm, NEARMAX); B.castShadow = Lf.castShadow = B.receiveShadow = Lf.receiveShadow = true; B.frustumCulled = Lf.frustumCulled = false; B.count = Lf.count = 0;
    Lf.customDepthMaterial = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: lt, alphaTest: .4, side: THREE.DoubleSide }); root.add(B, Lf);
    let r = 0; for (const a of [bg, lg]) { a.computeBoundingBox(); r = Math.max(r, a.boundingBox.max.x, -a.boundingBox.min.x, a.boundingBox.max.z, -a.boundingBox.min.z); }
    return { k, bg, lg, lt, bt: T[bark], tint, h: h.h, r, B, Lf, all: [], far: null }; });
  const placeTree = (t, x, z, sc) => { const T0 = types[t], i = near(x, z); if (i[0] < HW + T0.r * sc * .55 + 3.2) return; const y = i[0] < 26 ? null : land(x, z, i); let yy = y; if (y === null) { const s = i[2] * LEN / N; pose(s, 0, p); yy = ground(s, (x - p.x) * -p.tz + (z - p.z) * p.tx); } T0.all.push({ x, y: yy - .12, z, s: sc, a: R() * 6.283, d: 0, tone: .8 + R() * .4 }); };
  const D = quality > 0 ? 1 : .7;
  for (let i = 0; i < 1250 * D; i++) { const s = R() * LEN, sd = R() < .5 ? -1 : 1, d = 11 + R() * R() * 60; pose(s, sd * d, p); const c = noise(p.x / 46 + 5, p.z / 46); if (c < .36) continue; const q = noise(p.x / 90 + 50, p.z / 90); const t = R() < .27 ? 4 + (R() < .5) : q > .56 ? 0 : q > .42 ? (R() < .6 ? 1 : 2) : R() < .55 ? 3 : 2; placeTree(t, p.x, p.z, .75 + R() * .55); }
  for (let i = 0; i < 9000 * D; i++) { const a = R() * 6.283, r = 60 + Math.sqrt(R()) * 1050, x = -20 + Math.cos(a) * r, z = 262 + Math.sin(a) * r * .9; if (fbm(x / 120 + 9, z / 120, 2) < .53) continue; const q = noise(x / 150 + 50, z / 150); placeTree(q > .6 ? 0 : q > .42 ? 1 + (R() < .5) : 3, x, z, .85 + R() * .7); }
  // ---- grass blades beside the road
  const gm = patch(new THREE.MeshStandardMaterial({ roughness: .75, side: THREE.DoubleSide }), { key: 'grass', soft: 1, vpars: 'attribute float tip;varying float vThru;varying vec3 vG;uniform sampler2D noiseT;',
    vpos: `{vec3 ip=(modelMatrix*vec4(instanceMatrix[3].xyz,1.)).xyz;float D=distance(ip.xz,cameraPosition.xz);float k=1.-smoothstep(48.,86.,D);transformed*=k;
 float g=sin(time*1.7+ip.x*.23+ip.z*.19)+.5*sin(time*4.1+ip.x*.9);transformed.x+=g*.05*tip*tip*k;transformed.z+=g*.03*tip*tip*k;
 vec3 n1=texture2D(noiseT,ip.xz*.0043).rgb,n2=texture2D(noiseT,ip.xz*.031).rgb;float dry=smoothstep(.36,.66,n1.r*.6+n2.r*.4);float v=fract(sin(dot(ip.xz,vec2(12.9,78.2)))*43758.5);
 vG=mix(vec3(.105,.155,.040),vec3(.30,.215,.085),clamp(dry+v*.5-.2,0.,1.))*(.28+.95*tip)*(.75+.5*v);}`, vend: 'vThru=tip;', fpars: 'varying float vThru;varying vec3 vG;', color: 'diffuseColor.rgb=vG;', glow: THROUGH('.13') });
  const blades = (n, h, w) => { const pos = [], idx = [], tip = [], nor = []; for (let i = 0; i < n; i++) { const a = R() * 6.28, r = Math.sqrt(R()) * .30, x = Math.cos(a) * r, z = Math.sin(a) * r, f = R() * 6.28, H = h * (.55 + R() * .75), l = H * (.15 + R() * .5), b = pos.length / 3, cx = Math.cos(f), cz = Math.sin(f); const at = (t, ww) => { const y = H * (t - .18 * t * t * (l / H)), o = l * t * t; for (const s of ww ? [-1, 1] : [0]) { pos.push(x + cx * o - cz * s * ww, y, z + cz * o + cx * s * ww); tip.push(t); nor.push(cx * .35, .9, cz * .35); } }; at(0, w); at(.55, w * .75); at(1, 0); idx.push(b, b + 1, b + 2, b + 1, b + 3, b + 2, b + 2, b + 3, b + 4); } const g = geo(pos, idx, { tip: [tip, 1] }); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return g; };
  const tufts = [blades(11, .32, .008), blades(9, .56, .007)], cells = Math.round(LEN / 24), per = quality > 0 ? 620 : 340;
  const grass = []; for (let c = 0; c < cells; c++) for (let v = 0; v < 2; v++) { const n = v ? per * .3 | 0 : per, m = new THREE.InstancedMesh(tufts[v], gm, n); let k = 0; const s0 = c / cells * LEN; pose(s0 + 12, 0, p); const ox = p.x, oz = p.z, oy = p.y; for (let i = 0; i < n; i++) { const s = s0 + R() * LEN / cells, sd = R() < .5 ? -1 : 1, d = sd * (HW + (v ? 1.3 : .55) + R() ** 1.7 * 15); pose(s, d, p); if (v && noise(p.x / 7, p.z / 7) < .42) continue; const z = .7 + R() * .7; m.setMatrixAt(k++, M4.compose(V.set(p.x - ox, ground(s, d) - oy - .02, p.z - oz), Q.setFromAxisAngle(UP, R() * 6.28), S.set(z * 1.2, z, z * 1.2))); } m.count = k; m.position.set(ox, oy, oz); m.receiveShadow = true; m.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 34); m.visible = false; root.add(m); grass.push({ m, n: k, x: ox, z: oz }); }
  // ---- round straw bales in the fields
  { const bm = patch(new THREE.MeshStandardMaterial({ roughness: 1 }), { key: 'bale', vpars: 'varying vec3 vL;', vend: 'vL=position;', fpars: 'varying vec3 vL;', color: 'float r=length(vL.xz);float q=texture2D(noiseT,vec2(atan(vL.z,vL.x)*2.2,vL.y*.9+r*4.)).b;diffuseColor.rgb=vec3(.42,.29,.12)*(.35+1.1*q)*(abs(vL.y)>.7?.72+.28*sin(r*42.):1.);' }), g = new THREE.CylinderGeometry(.85, .85, 1.45, 22, 1), l = []; for (let i = 0; i < 260 && l.length < 46; i++) { const s = R() * LEN, d = (R() < .5 ? -1 : 1) * (17 + R() * 45); pose(s, d, p); if (noise(p.x / 46 + 5, p.z / 46) > .4) continue; const n = near(p.x, p.z); if (n[0] < 15) continue; l.push([p.x, land(p.x, p.z, n) + .72, p.z, R() * 6.28]); } const m = new THREE.InstancedMesh(g, bm, l.length); l.forEach((b, i) => m.setMatrixAt(i, M4.compose(V.set(b[0], b[1], b[2]), Q.setFromEuler(new THREE.Euler(Math.PI / 2, 0, b[3])), S.set(1, 1, 1)))); m.castShadow = m.receiveShadow = true; root.add(m); }
  return { root, types, grass, update(cam, force) {
    for (const g of grass) { const d = Math.hypot(g.x - cam.position.x, g.z - cam.position.z); if (g.m.visible = d < 98) g.m.count = g.n * (d < 34 ? 1 : d < 60 ? .6 : .32) | 0; }
    if (!force && (this.tick = (this.tick || 0) + 1) % 9) return;
    const dir = cam.getWorldDirection(V).clone(), LOD = quality > 0 ? 74 : 52;
    for (const t of types) { let n = 0; const c = []; t.all.forEach((q, i) => { const dx = q.x - cam.position.x, dz = q.z - cam.position.z; q.d = Math.hypot(dx, dz); q.b = q.d < 24 || dx * dir.x + dz * dir.z > -12; if (q.d < LOD && q.b) c.push(q); }); c.sort((a, b) => a.d - b.d); c.length = Math.min(c.length, NEARMAX); for (const q of t.all) q.near = 0;
      for (const q of c) { q.near = 1; M4.compose(V.set(q.x, q.y, q.z), Q.setFromAxisAngle(UP, q.a), S.set(q.s, q.s, q.s)); t.B.setMatrixAt(n, M4); t.Lf.setMatrixAt(n++, M4); } t.B.count = t.Lf.count = n; t.B.instanceMatrix.needsUpdate = t.Lf.instanceMatrix.needsUpdate = true;
      const f = t.far; if (!f) continue; let k = 0; const a = f.geometry.attributes.inst; for (const q of t.all) if (!q.near) { a.array.set([q.x, q.y, q.z, q.s], k * 4); k++; } a.needsUpdate = true; f.geometry.instanceCount = k; } } };
}
// Photograph each tree once at start-up (colour + surface direction) for use at a distance.
export function shootTrees(renderer, world) {
  const cam = new THREE.OrthographicCamera(), old = renderer.getRenderTarget(), cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha();
  for (const t of world.types) { const H = t.h * 1.03, W = t.r * 1.03, w = 256, h = 384; cam.left = -W; cam.right = W; cam.top = H; cam.bottom = -.1; cam.near = 0; cam.far = 60; cam.position.set(0, 0, 30); cam.updateProjectionMatrix(); cam.updateMatrixWorld();
    const shot = nrm => { const sc = new THREE.Scene(), rt = new THREE.WebGLRenderTarget(w, h, { generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, samples: 4 }); const mk = (map, leaf) => new THREE.ShaderMaterial({ side: THREE.DoubleSide, uniforms: { m: { value: map }, tint: { value: new THREE.Color(...(leaf ? t.tint : [1, 1, 1])) } }, vertexShader: `varying vec2 u;varying vec3 n;varying float a;${leaf ? 'attribute float ao;' : ''}void main(){u=uv;n=normalize(normal);a=${leaf ? 'ao' : '.6'};gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}`, fragmentShader: `uniform sampler2D m;uniform vec3 tint;varying vec2 u;varying vec3 n;varying float a;void main(){vec4 c=texture2D(m,u);${leaf ? 'if(c.a<.4)discard;' : ''}gl_FragColor=${nrm ? 'vec4(normalize(n)*.5+.5,1.)' : 'vec4(sqrt(c.rgb*tint*a),1.)'};}` });
      sc.add(new THREE.Mesh(t.bg, mk(t.bt, 0)), new THREE.Mesh(t.lg, mk(t.lt, 1))); renderer.setRenderTarget(rt); renderer.setClearColor(nrm ? 0x80c080 : new THREE.Color().setRGB(.3 * t.tint[0], .3 * t.tint[1], .18 * t.tint[2]), 0); renderer.clear(); renderer.render(sc, cam); return rt.texture; };
    const col = shot(0), nor = shot(1), g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-W, -.1, 0, W, -.1, 0, W, H, 0, -W, H, 0], 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1], 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1], 2)); g.setIndex([0, 1, 2, 0, 2, 3]); const at = new THREE.InstancedBufferAttribute(new Float32Array(t.all.length * 4), 4); at.setUsage(THREE.DynamicDrawUsage); g.setAttribute('inst', at); g.instanceCount = 0;
    const m = patch(new THREE.MeshStandardMaterial({ map: col, roughness: .9, alphaTest: .35, alphaToCoverage: true }), { key: 'far', soft: 1, uniforms: { norT: { value: nor } }, vpars: 'attribute vec4 inst;varying float vThru;varying vec3 vRt;varying vec2 vQ;', vpos: 'vec3 fw=normalize(vec3(cameraPosition.x-inst.x,0.,cameraPosition.z-inst.z));vec3 rt=vec3(fw.z,0.,-fw.x);float fl=fract(inst.x*.37)>.5?1.:-1.;vRt=rt;transformed=inst.xyz+(rt*position.x*fl+vec3(0.,position.y,0.))*inst.w;vThru=clamp(position.y/' + H.toFixed(2) + '+.2,0.,1.);vQ=vec2(uv.x,fl);', fpars: 'varying float vThru;varying vec3 vRt;varying vec2 vQ;uniform sampler2D norT;', color: 'diffuseColor.rgb=sampledDiffuseColor.rgb*sampledDiffuseColor.rgb;', normal: '{vec3 q=texture2D(norT,vMapUv).xyz*2.-1.;q.x*=vQ.y;vec3 fw=vec3(-vRt.z,0.,vRt.x);normal=normalize((viewMatrix*vec4(vRt*q.x+vec3(0.,q.y,0.)+fw*max(q.z,.15),0.)).xyz);}', glow: THROUGH('.075') });
    t.far = new THREE.Mesh(g, m); t.far.frustumCulled = false; world.root.add(t.far); }
  renderer.setRenderTarget(old); renderer.setClearColor(cc, ca);
}
