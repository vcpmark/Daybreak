// The car: one detailed model for the player, one light version shared by all rivals.
import * as THREE from 'three';
import { patch } from './look.js';
import { unpack } from './util.js';
export const WHEELS = [[.915, .384, 1.485], [-.915, .384, 1.485], [.985, .384, -1.314], [-.985, .384, -1.314]];
const lin = c => new THREE.Color(c);
export const PAINTS = [['Ember', 0x8c0906, .5], ['Alpine', 0x0b48a8, .6], ['Forest', 0x0b4a2a, .6], ['Solar', 0xc87400, .4], ['Pearl', 0xd9d6cc, .2], ['Graphite', 0x30353c, .85]];
export function buildCars(T, buf, rivals) {
  const B = unpack(buf), ao = T.car_ao;
  const geo = (h) => { const g = new THREE.BufferGeometry(), q = B.get(Int16Array, h.p), f = new Float32Array(q.length); for (let i = 0; i < q.length; i++) f[i] = q[i] / 32767 * h.s; g.setAttribute('position', new THREE.BufferAttribute(f, 3)); g.setAttribute('normal', new THREE.BufferAttribute(B.get(Int8Array, h.n), 3, true)); const v = new THREE.BufferAttribute(B.get(Uint16Array, h.v), 2, true); g.setAttribute('uv1', v); g.setAttribute('uv', h.u ? new THREE.BufferAttribute(B.get(Float32Array, h.u), 2) : v);
    if (h.c) { const c = B.get(Uint8Array, h.c), n = c.length / 4, o = new Float32Array(n * 3), r = new Float32Array(n); for (let i = 0; i < n; i++) { for (let k = 0; k < 3; k++) o[i * 3 + k] = (c[i * 4 + k] / 255) ** 2; r[i] = (c[i * 4 + 3] / 255) ** 2; } g.setAttribute('color', new THREE.BufferAttribute(o, 3)); g.setAttribute('ro', new THREE.BufferAttribute(r, 1)); }
    g.setIndex(new THREE.BufferAttribute(h.w == 2 ? B.get(Uint16Array, h.i) : B.get(Uint32Array, h.i), 1)); return g; };
  const AO = { aoMap: ao, aoMapIntensity: .8 }, VR = { vpars: 'attribute float ro;varying float vRo;', vend: 'vRo=ro;', fpars: 'varying float vRo;', rough: 'roughnessFactor=vRo;' };
  // under-body darkening: the lower and further inside, the less sky it sees
  const bc = document.createElement('canvas'); bc.width = 512; bc.height = 64; { const x = bc.getContext('2d'); x.fillStyle = '#000'; x.fillRect(0, 0, 512, 64); x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.font = '600 46px "Avenir Next","Helvetica Neue",Arial,sans-serif'; x.letterSpacing = '14px'; x.fillText('DAYBREAK', 263, 34); } const badge = new THREE.CanvasTexture(bc); badge.anisotropy = 4;
  const paint = () => patch(new THREE.MeshPhysicalMaterial({ color: 0xb01208, metalness: .3, roughness: .47, clearcoat: 1, clearcoatRoughness: .025, side: THREE.DoubleSide }), { key: 'paint', uniforms: { badgeT: { value: badge } }, vpars: 'varying vec3 vB;varying float vLy;', vend: 'vLy=position.y;vB=vec3(position.xy,normal.z);', fpars: 'varying vec3 vB;varying float vLy;uniform sampler2D badgeT;float bdg=0.;', rough: 'roughnessFactor=mix(roughnessFactor,.25,bdg);', color: 'if(vB.z<-.4&&abs(vB.x)<.42&&abs(vB.y-.66)<.0525){bdg=texture2D(badgeT,vec2(.5-vB.x/.84,.5+(vB.y-.66)/.105)).r;}diffuseColor.rgb=mix(diffuseColor.rgb,vec3(.62),bdg);diffuseColor.rgb*=mix(.45,1.,smoothstep(.12,.55,vLy));{float fl=fract(sin(dot(floor(gl_FragCoord.xy),vec2(12.9898,78.233)))*43758.5);diffuseColor.rgb*=.985+.03*fl;}' });
  const M = { paint: paint(),
    gloss: patch(new THREE.MeshPhysicalMaterial({ color: 0x0b0b0c, roughness: .3, clearcoat: 1, clearcoatRoughness: .04, side: THREE.DoubleSide }), { key: 'gloss' }),
    glass: patch(new THREE.MeshPhysicalMaterial({ color: 0x030506, roughness: .03, transparent: true, opacity: .62, specularIntensity: 1, ior: 1.6, side: THREE.DoubleSide, depthWrite: false }), { key: 'glass', glow: '{float fr=pow(1.-abs(dot(normalize(vViewPosition),normal)),4.);diffuseColor.a=mix(diffuseColor.a,1.,fr);}' }),
    trim: patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...AO }), { key: 'trim', ...VR }),
    wtrim: patch(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, ...AO }), { key: 'trim', ...VR }),
    rim: patch(new THREE.MeshStandardMaterial({ color: 0xb9bcc2, metalness: 1, roughness: .2, ...AO }), { key: 'rim' }),
    rimdark: patch(new THREE.MeshStandardMaterial({ color: 0x17181a, metalness: .8, roughness: .34, ...AO }), { key: 'rim' }),
    tread: patch(new THREE.MeshStandardMaterial({ color: 0x161617, roughness: .78, normalMap: T.tread, ...AO }), { key: 'tread' }),
    head: patch(new THREE.MeshStandardMaterial({ color: 0x050505, emissive: lin(0xcfe2ff), emissiveIntensity: 5 }), { key: 'lit' }),
    brake: patch(new THREE.MeshStandardMaterial({ color: 0x120000, emissive: lin(0xff1206), emissiveIntensity: 1.6 }), { key: 'lit' }),
    signal: patch(new THREE.MeshStandardMaterial({ color: 0x1a0800, emissive: lin(0xff6a10), emissiveIntensity: .35 }), { key: 'lit' }) };
  // ---- player
  const player = new THREE.Group(), body = new THREE.Group(); player.add(body); const P = B.head.parts;
  for (const k in P.body0) { const m = new THREE.Mesh(geo(P.body0[k]), M[k]); m.receiveShadow = k != 'glass'; if (k == 'glass') m.renderOrder = 8; body.add(m); }
  const wheels = WHEELS.map((w, i) => { const g = new THREE.Group(), spin = new THREE.Group(); g.position.set(...w); g.add(spin); player.add(g); return { g, spin, right: i % 2 }; });
  for (const k in P.wheel0) { const g = geo(P.wheel0[k]); for (const w of wheels) { const m = new THREE.Mesh(g, M[k]); m.receiveShadow = true; if (w.right) m.rotation.y = Math.PI; w.spin.add(m); } }
  const ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); // casts the player's shadow from the light model
  for (const k of ['paint', 'gloss', 'trim']) { const m = new THREE.Mesh(geo(P.body1[k]), ghost); m.castShadow = true; m.onBeforeRender = () => {}; m.layers.set(1); body.add(m); }
  for (const w of wheels) { const m = new THREE.Mesh(geo(P.wheel1.tread), ghost); m.castShadow = true; m.layers.set(1); if (w.right) m.rotation.y = Math.PI; w.spin.add(m); }
  // ---- rivals, drawn together
  const riv = new THREE.Group(), rb = [], M4 = new THREE.Matrix4(), W4 = new THREE.Matrix4(), E = new THREE.Euler(), Q = new THREE.Quaternion(), V = new THREE.Vector3(), O = new THREE.Vector3(1, 1, 1);
  const rm = { ...M, paint: paint(), brake: M.brake.clone(), glass: patch(new THREE.MeshPhysicalMaterial({ color: 0x030506, roughness: .03, ior: 1.6, side: THREE.DoubleSide }), { key: 'gl2' }) }; patch(rm.brake, { key: 'lit' }); rm.paint.color.set(0xffffff);
  for (const k in P.body1) { const m = new THREE.InstancedMesh(geo(P.body1[k]), rm[k], rivals); if (k == 'paint') m.instanceColor = new THREE.InstancedBufferAttribute(new Float32Array(rivals * 3), 3); m.castShadow = k == 'paint' || k == 'gloss'; m.receiveShadow = true; m.frustumCulled = false; riv.add(m); rb.push(m); }
  const wh = []; for (const k in P.wheel1) { const m = new THREE.InstancedMesh(geo(P.wheel1[k]), M[k], rivals * 4); m.castShadow = k == 'tread'; m.frustumCulled = false; riv.add(m); wh.push(m); }
  // ---- soft contact shadow under every car (the sun's own shadow is separate)
  const sg = new THREE.PlaneGeometry(3.3, 5.5); sg.rotateX(-Math.PI / 2); const sm = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, vertexShader: 'varying vec2 u;void main(){u=uv*2.-1.;gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.);}', fragmentShader: 'varying vec2 u;void main(){vec2 q=max(abs(u)-vec2(.42,.56),0.)/vec2(.58,.44);float a=1.-smoothstep(0.,1.,length(q));gl_FragColor=vec4(0.,0.,0.,a*a*.86);}' });
  const blob = new THREE.InstancedMesh(sg, sm, rivals + 1); blob.frustumCulled = false; blob.renderOrder = 6;
  const setBlob = (i, x, y, z, q) => blob.setMatrixAt(i, M4.compose(V.set(x, y + .03, z), q, O));
  return { player, body, wheels, riv, blob, M, setBlob,
    paint(i) { M.paint.color.set(PAINTS[i][1]); M.paint.metalness = PAINTS[i][2]; },
    rivalPaint(i, c) { rb.find(m => m.instanceColor).setColorAt(i, lin(PAINTS[c][1])); rb.find(m => m.instanceColor).instanceColor.needsUpdate = true; },
    placeRival(i, pos, quat, steer, spin) { M4.compose(pos, quat, O); for (const m of rb) m.setMatrixAt(i, M4); WHEELS.forEach((w, j) => { E.set(j % 2 ? -spin : spin, (j < 2 ? steer : 0) + (j % 2 ? Math.PI : 0), 0, 'YXZ'); W4.compose(V.set(...w), Q.setFromEuler(E), O).premultiply(M4); for (const m of wh) m.setMatrixAt(i * 4 + j, W4); }); setBlob(i + 1, pos.x, pos.y, pos.z, quat); },
    flush() { for (const m of [...rb, ...wh, blob]) m.instanceMatrix.needsUpdate = true; } };
}
