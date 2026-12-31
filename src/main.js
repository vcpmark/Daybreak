// Daybreak: loading, driving, rivals, camera and screens.
import * as THREE from 'three';
import * as Tr from './track.js';
import { U, SUN, SUNSKY, SUNCOL, sky, environment } from './look.js';
import { buildWorld, shootTrees } from './world.js';
import { buildCars, PAINTS } from './car.js';
import { Post } from './post.js';
import { Sound } from './sound.js';
import { clamp, lerp, smooth, damp, rng } from './util.js';
const $ = i => document.getElementById(i), LEN = Tr.LEN, HW = Tr.HW, LAPS = 3, RIV = 5, TEST = location.hash.startsWith('#test');
const save = (() => { let d = {}; try { d = JSON.parse(localStorage.getItem('daybreak') || '{}'); } catch { } return { get: (k, v) => d[k] ?? v, set(k, v) { d[k] = v; try { localStorage.setItem('daybreak', JSON.stringify(d)); } catch { } } }; })();
const MODES = [
  ['Easy', 'Drag to steer. The car brakes for bends by itself, so anyone can win.', { hold: .92, auto: 1, top: 64, ai: .985, grip: 1.12 }],
  ['Sport', 'Faster rivals. The car helps with braking, you hold the line.', { hold: .62, auto: .55, top: 71, ai: 1.035, grip: 1.06 }],
  ['Pro', 'No help. Drift to slow down, and mind the outside of every bend.', { hold: .34, auto: 0, top: 77, ai: 1.075, grip: 1.03 }]];
let quality = save.get('q', 1), mode = save.get('mode', 0), paintI = save.get('paint', 0), camMode = save.get('cam', 0), tiltOn = false;
const snd = new Sound(); snd.on = save.get('snd', true);
// ---------------------------------------------------------------- renderer
const canvas = $('view'); let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false }); } catch (e) { fail('This browser can\'t show 3D graphics. Try Safari or Chrome on a newer device.'); throw e; }
function fail(t) { $('lmsg').textContent = t; $('bar').hidden = true; }
canvas.addEventListener('webglcontextlost', e => { e.preventDefault(); $('load').hidden = false; $('load').style.opacity = 1; fail('Graphics were interrupted. Close and reopen the game.'); });
renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.autoClear = false; renderer.info.autoReset = false;
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera(60, 1, .25, 4200), post = new Post(renderer, TEST ? 2 : 4);
const sun = new THREE.DirectionalLight(SUNCOL, 1); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .035; sun.shadow.radius = 2.2; const sc = sun.shadow.camera; sc.near = 1; sc.far = 330; sc.layers.enable(1); scene.add(sun, sun.target);
let scale = 1, W = 1, H = 1;
function resize() { W = innerWidth; H = innerHeight; const dpr = Math.min(devicePixelRatio || 1, [1.25, 2, 2.5][quality]) * scale; renderer.setPixelRatio(dpr); renderer.setSize(W, H, false); post.size(Math.round(W * dpr), Math.round(H * dpr)); cam.aspect = W / H; }
addEventListener('resize', resize);
// ---------------------------------------------------------------- loading
const TEX = { asphalt: ['webp', 1], asphalt_nr: ['webp', 0], wear: ['webp', 0], grass: ['webp', 1], dirt: ['webp', 1], noise: ['webp', 0], car_ao: ['webp', 0], tread: ['webp', 0], leaf_aspen: ['webp', 1], leaf_oak: ['webp', 1], leaf_ash: ['webp', 1], leaf_pine: ['webp', 1], bark_birch: ['webp', 1], bark_oak: ['webp', 1], sky: ['jpg', 0] };
let world, cars, T = {};
async function load() {
  let done = 0; const total = Object.keys(TEX).length + 3, step = () => { $('bar').firstChild.style.width = ++done / total * 85 + '%'; };
  const tl = new THREE.TextureLoader(), bin = async f => { const r = await fetch('assets/' + f); if (!r.ok) throw Error(f); const b = await r.arrayBuffer(); step(); return b; };
  const tx = Promise.all(Object.entries(TEX).map(async ([k, [ext, srgb]]) => { const t = await tl.loadAsync('assets/' + k + '.' + ext); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace; t.anisotropy = /asph|wear|grass|dirt/.test(k) ? Math.min(8, renderer.capabilities.getMaxAnisotropy()) : 1; if (k == 'sky') t.wrapT = THREE.ClampToEdgeWrapping; if (k == 'car_ao') { t.channel = 1; t.flipY = false; } if (k == 'tread') { t.flipY = false; t.repeat.set(1, 4); } T[k] = t; step(); }));
  const [car, tree, env] = await Promise.all([bin('car.bin'), bin('trees.bin'), bin('env.hdr'), tx]);
  $('lmsg').textContent = 'Growing the trees'; await new Promise(r => setTimeout(r, 30));
  U.skyT.value = T.sky; U.noiseT.value = T.noise; scene.environment = environment(renderer, env); scene.environmentIntensity = 1.15; scene.add(sky());
  cars = buildCars(T, car, RIV); scene.add(cars.player, cars.riv, cars.blob);
  world = buildWorld(T, tree, quality); scene.add(world.root); shootTrees(renderer, world); buildDust();
  $('bar').firstChild.style.width = '94%'; await new Promise(r => setTimeout(r, 30));
}
// ---------------------------------------------------------------- dust, smoke, drifting leaves
let dust; const DN = 150, puffs = Array.from({ length: DN }, () => ({ l: 0, x: 0, y: 0, z: 0, vx: 0, vy: 0, vz: 0, s: 1, k: 0, m: 1 })); let pi = 0;
function buildDust() {
  const g = new THREE.InstancedBufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3)); g.setIndex([0, 1, 2, 0, 2, 3]);
  const a = new THREE.InstancedBufferAttribute(new Float32Array(DN * 4), 4), b = new THREE.InstancedBufferAttribute(new Float32Array(DN * 3), 3); a.setUsage(THREE.DynamicDrawUsage); b.setUsage(THREE.DynamicDrawUsage); g.setAttribute('a', a); g.setAttribute('b', b);
  dust = new THREE.Mesh(g, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { ...U }, vertexShader: 'attribute vec4 a;attribute vec3 b;varying vec2 u;varying vec3 vb;varying float vm;uniform vec3 sunDir;void main(){u=position.xy;vb=b;vec4 p=viewMatrix*vec4(a.xyz,1.);float c=cos(b.y),s=sin(b.y);p.xy+=mat2(c,s,-s,c)*position.xy*a.w*(b.z>1.5?vec2(1.,.45+.5*sin(b.y*3.)):vec2(1.));vec3 d=normalize(a.xyz-cameraPosition);vm=pow(max(dot(d,sunDir),0.),4.);gl_Position=projectionMatrix*p;}',
    fragmentShader: 'varying vec2 u;varying vec3 vb;varying float vm;uniform sampler2D noiseT;void main(){float r=length(u);if(r>1.)discard;if(vb.z>1.5){gl_FragColor=vec4(vec3(.75,.36,.06)*(.6+3.*vm),(1.-smoothstep(.8,1.,r))*vb.x);return;}float n=texture2D(noiseT,u*.16+vb.y).g;float a=(1.-smoothstep(.1,1.,r))*smoothstep(.25,.75,n+.25*(1.-r));vec3 c=vb.z>.5?vec3(.36,.27,.17):vec3(.52,.52,.53);gl_FragColor=vec4(c*(1.+3.2*vm),a*vb.x);}' }));
  dust.frustumCulled = false; dust.renderOrder = 9; scene.add(dust);
}
function puff(x, y, z, vx, vy, vz, s, k, m) { const q = puffs[pi = (pi + 1) % DN]; Object.assign(q, { l: 1, x, y, y0: y - .12, z, vx, vy, vz, s, k, m, r: Math.random() * 6.28 }); }
function stepDust(dt) { const a = dust.geometry.attributes.a, b = dust.geometry.attributes.b; puffs.forEach((q, i) => { if (q.l > 0) { q.l -= dt * (q.m > 1 ? .28 : 1.15); q.x += q.vx * dt; q.y += q.vy * dt; q.z += q.vz * dt; if (q.m <= 1) { q.vx *= 1 - 1.6 * dt; q.vz *= 1 - 1.6 * dt; q.s += dt * 2.1; q.y = Math.max(q.y, q.y0 + q.s * .92); } else q.r += dt * 4; } a.setXYZW(i, q.x, q.y, q.z, q.l > 0 ? q.s : 0); b.setXYZ(i, Math.max(0, q.l) * q.k, q.r || 0, q.m); }); a.needsUpdate = b.needsUpdate = true; }
// ---------------------------------------------------------------- race state
const NAMES = ['Juno', 'Mateo', 'Wren', 'Sable', 'Otis'];
const up = { engine: 0, tires: 0, tank: 0 }; // upgrades earned by learning
let state = 'load', me, riv = [], raceT = 0, count = 0, results = [], A = MODES[0][2];
const mkCar = (s, d) => ({ s, d, v: 0, psi: 0, yaw: 0, lap: 0, spin: 0, steer: 0, dist: s, roll: 0, pitch: 0, bounce: 0, acc: 0, fin: 0, x: 0, y: 0, z: 0 });
function grid() {
  me = mkCar(-52, 2.6); Object.assign(me, { boost: .35, boosting: 0, drift: 0, draft: 0, vd: 0, hit: 0, slip: 0, lapT: 0, laps: [], best: 0, off: 0 });
  riv = NAMES.map((n, i) => { const c = mkCar(-8 - i * 9, i % 2 ? 2.6 : -2.6); let p = (paintI + 1 + i) % PAINTS.length; return Object.assign(c, { name: n, paint: p, skill: 1.012 - i * .014, lane: c.d, want: c.d, wob: i * 2.1 }); });
  riv.forEach((r, i) => cars.rivalPaint(i, r.paint)); raceT = 0; results = [];
}
const g9 = 9.81, cornerV = (k, grip) => Math.sqrt(3.35 * g9 * grip / Math.max(Math.abs(k), 1e-4));
function ahead(s, v, grip) { let m = 999; for (let i = 0; i < 9; i++) { const q = i * (6 + v * .19), c = cornerV(Tr.curve(s + q), grip); m = Math.min(m, Math.sqrt(c * c + 2 * 21 * q)); } return m; }
function drive(dt) {
  const inp = readInput(), k = Tr.curve(me.s), v = me.v, onGrass = Math.abs(me.d) > HW + .5, driving = state == 'race';
  me.steer = damp(me.steer, inp.x, Math.abs(inp.x) > Math.abs(me.steer) ? 9 : 12, dt);
  // boost
  const wantB = driving && inp.boost && me.boost > .02 && (me.boosting || me.boost > .12); if (wantB && !me.boosting) { snd.note(180, .4, .12, 0, 'sawtooth'); buzz(18); } me.boosting = wantB ? 1 : 0; me.free = Math.max(0, (me.free || 0) - (wantB ? dt : 0)); if (wantB && !me.free) me.boost = Math.max(0, me.boost - dt * .30 * (1 - up.tank * .06));
  // speed
  const top = A.top * (1 + up.engine * .008) * (me.boosting ? 1.24 : 1) * (1 + .05 * me.draft), grip = A.grip * (1 + up.tires * .02), lim = ahead(me.s, v, grip * 1.08), auto = clamp((v - lim) / 5) * A.auto;
  let a = driving ? 15.5 * (1 - (v / top) ** 2.2) * (me.boosting ? 1.9 : 1) : -4; if (v > top) a = -(v - top) * 1.1; a -= auto * 24; if (inp.brake && driving) a = me.drift > .2 ? -6.5 : -23; a -= g9 * Tr.slope(me.s) * .5; if (onGrass) a -= clamp((Math.abs(me.d) - HW) / 2) * Math.max(0, v - 27) * .75;
  if (!driving && state != 'done') a = 0; me.v = clamp(v + a * dt, 0, 110); me.acc = damp(me.acc, a, 7, dt); me.braking = (inp.brake || auto > .25) && driving;
  // drift: hold the pedal while steering
  const dw = inp.brake && Math.abs(me.steer) > .25 && v > 22 && driving ? Math.sign(me.steer) : 0; const wasD = Math.abs(me.drift); me.drift = damp(me.drift, dw * .52, dw ? 3.2 : 4.5, dt); if (dw) { me.boost = Math.min(1, me.boost + dt * .26); me.dT = (me.dT || 0) + dt; } else { if (me.dT > .9) { say('Nice drift'); snd.note(660, .2, .12); snd.note(880, .3, .12, .09); } me.dT = 0; }
  // sideways motion: the road carries the car round, thumb moves it across, speed pushes it out
  const over = clamp(v / cornerV(k, grip) - .80, 0, .7), lat = me.steer * Math.min(3 + v * .20, 13.5) * (1 + Math.abs(me.drift) * .5) * (onGrass ? .75 : 1) * smooth(0, 8, v);
  let push = -k * v * v * (1 - A.hold) * .17 - Math.sign(k) * over * 9;
  me.vd = damp(me.vd || 0, lat, 7.5, dt); me.d += (me.vd + push) * dt; me.slip = damp(me.slip, clamp(over * 2.2 + Math.abs(me.drift) * 1.6 + (inp.brake && v > 15 ? .4 : 0)), 9, dt);
  if (Math.abs(inp.x) < .05 && A.hold > .9) me.d = damp(me.d, clamp(me.d, -HW + 1.5, HW - 1.5), 1.6, dt); // Easy keeps wandering cars on the road
  const wall = HW + 1.55; if (Math.abs(me.d) > wall) { const sg = Math.sign(me.d); if (me.vd * sg > 3 && !(me.hit > 0)) { knock(.5); me.v *= .93; me.hit = .4; } me.d = sg * wall; me.vd *= -.25; } me.hit = Math.max(0, (me.hit || 0) - dt);
  me.psi = Math.atan2(me.vd + push * .3, Math.max(v, 9)) * .95; me.s += me.v * Math.cos(me.psi) * dt / Math.max(.6, 1 - me.d * k);
  // draft
  let dr = 0; for (const r of riv) { const g = r.dist - me.dist; if (g > 4 && g < 24 && Math.abs(r.d - me.d) < 1.7 && v > 30) dr = 1; if (Math.abs(g) < 3.5 && Math.abs(r.d - me.d) < 3 && v > 30) me.boost = Math.min(1, me.boost + dt * .1); } me.draft = damp(me.draft || 0, dr, 3, dt); if (driving) me.boost = Math.min(1, me.boost + dt * (.018 + .11 * me.draft * dr));
}
function auto(c, dt, i) { // rivals, and the player's car after the finish
  const k = Tr.curve(c.s), gap = c.dist - me.dist, r = state == 'race' && !c.fin; let top = A.top * A.ai * (c.skill || 1) * .985;
  if (r && c !== me) top *= gap > 0 ? 1 - .10 * smooth(25, 170, gap) : 1 + .075 * smooth(20, 170, -gap); if (c.fin || state == 'done') top = 40;
  const lim = ahead(c.s, c.v, A.grip * (.94 + .06 * (c.skill || 1))), tv = Math.min(top, lim), a = clamp((tv - c.v) * 2.2, -22, 14.4 * (1 - (c.v / (top * 1.06)) ** 2.2) + (c.v < top ? 1 : 0)); c.v = Math.max(0, c.v + a * dt); c.acc = damp(c.acc, a, 6, dt); c.braking = a < -5;
  let want = Tr.line(c.s + c.v * .35) * .85 + Math.sin(raceT * .21 + (c.wob || 0)) * .8 + (c.lane || 0) * .22;
  for (const o of c === me ? riv : [me, ...riv]) { if (o === c) continue; const g = o.dist - c.dist; if (g > -5 && g < 19 && Math.abs(o.d - want) < 2.7 && (o.v < c.v + 3 || g < 7)) want = o.d + (o.d > .2 ? -3.2 : o.d < -.2 ? 3.2 : (i % 2 ? 3.2 : -3.2)); }
  want = clamp(want, -HW + 1.4, HW - 1.4); const vd = clamp((want - c.d) * 1.5, -6, 6) * smooth(0, 14, c.v); c.vd = damp(c.vd || 0, vd, 5, dt); c.d += c.vd * dt; c.psi = Math.atan2(c.vd, Math.max(c.v, 12)); c.steer = damp(c.steer, clamp(c.vd / 7), 6, dt); c.slip = 0; c.drift = damp(c.drift || 0, 0, 3, dt); c.s += c.v * dt / Math.max(.6, 1 - c.d * k);
}
function collide() { const all = [me, ...riv]; for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) { const a = all[i], b = all[j], ds = b.dist - a.dist, dd = b.d - a.d; if (Math.abs(ds) > 4.5 || Math.abs(dd) > 2.15) continue; const ox = 2.15 - Math.abs(dd), os = 4.5 - Math.abs(ds);
  if (ox < os * .75) { const p = Math.sign(dd || 1) * ox * .5; a.d -= p; b.d += p; const rel = (a.vd || 0) - (b.vd || 0); a.vd = (a.vd || 0) - rel * .6; b.vd = (b.vd || 0) + rel * .6; if (i == 0 && Math.abs(rel) > 2) knock(.25); }
  else { const f = ds > 0 ? [a, b] : [b, a], dv = f[0].v - f[1].v; f[0].s -= os * .5; f[1].s += os * .5; if (dv > 0) { f[0].v -= dv * .62; f[1].v += dv * .5; if (i == 0 && dv > 2) knock(clamp(dv / 14, .2, .8)); } } } }
let shake = 0; function knock(f) { shake = Math.max(shake, f); snd.thud(); buzz(25); }
const buzz = n => { try { navigator.vibrate?.(n); } catch { } };
// ---------------------------------------------------------------- placing cars on the road
const P = {}, F = new THREE.Vector3(), Rr = new THREE.Vector3(), Up = new THREE.Vector3(), Mx = new THREE.Matrix4(), Qt = new THREE.Quaternion(), Vp = new THREE.Vector3();
function seat(c, dt) {
  Tr.pose(c.s, c.d, P); const a = c.psi + (c.drift || 0), ca = Math.cos(a), sa = Math.sin(a), hx = P.tx * ca - P.tz * sa, hz = P.tz * ca + P.tx * sa; c.x = P.x; c.z = P.z;
  const h = (f, r) => { const x = f * ca - r * sa, y = f * sa + r * ca; return Tr.ground(c.s + x, c.d + y); }; const fl = h(1.45, -.9), fr = h(1.45, .9), bl = h(-1.35, -.9), br = h(-1.35, .9); c.y = damp(c.y || (fl + fr + bl + br) / 4, (fl + fr + bl + br) / 4, 40, dt);
  F.set(hx * 2.8, (fl + fr - bl - br) / 2, hz * 2.8).normalize(); Rr.set(-hz * 1.8, (fr + br - fl - bl) / 2, hx * 1.8).normalize(); Up.crossVectors(Rr, F).normalize(); Rr.crossVectors(F, Up); Mx.makeBasis(Rr.clone().negate(), Up, F); Qt.setFromRotationMatrix(Mx); c.hx = hx; c.hz = hz; c.spin += c.v * dt / .384; Vp.set(c.x, c.y, c.z);
}
const E = new THREE.Euler();
function show(dt) {
  seat(me, dt); const p = cars.player; p.position.copy(Vp); p.quaternion.copy(Qt); cars.setBlob(0, Vp.x, Vp.y, Vp.z, Qt);
  const k = Tr.curve(me.s), g = Math.abs(me.d) > HW ? 1 : 0, rough = (Math.sin(me.s * 1.9) + Math.sin(me.s * 3.7)) * .5 * clamp(me.v / 40) * (g ? .035 : .005);
  me.roll = damp(me.roll, clamp(-k * me.v * me.v * .0011 - (me.vd || 0) * .0035, -.06, .06), 6, dt); me.pitch = damp(me.pitch, clamp(-me.acc * .0016, -.022, .03), 6, dt); cars.body.rotation.set(-me.pitch * -1, 0, me.roll * -1); cars.body.position.y = rough + .004;
  cars.wheels.forEach((w, i) => { w.spin.rotation.x = me.spin; w.g.rotation.y = i < 2 ? -(me.steer * .30 + k * 2.6) + me.drift * 1.1 : 0; w.g.position.y = .384 + rough * .3; });
  cars.M.brake.emissiveIntensity = damp(cars.M.brake.emissiveIntensity, me.braking ? 11 : 1.5, 18, dt);
  riv.forEach((r, i) => { seat(r, dt); cars.placeRival(i, Vp, Qt, -(r.steer * .2 + Tr.curve(r.s) * 2.4), r.spin); }); cars.flush();
}
// ---------------------------------------------------------------- camera
const cp = new THREE.Vector3(), ct = new THREE.Vector3(), tmp = new THREE.Vector3(); let camA = 0, camInit = true, fov = 60, orbit = 0, cyaw = 0;
function setFov(h) { const vf = 2 * Math.atan(Math.tan(h * Math.PI / 360) / cam.aspect) * 180 / Math.PI; cam.fov = clamp(cam.aspect < 1 ? vf : Math.min(vf, 62 + (h - 44) * .8), 30, 92); }
function camera(dt) {
  if (state == 'menu' || state == 'done' || state == 'load') {
    orbit += dt * .10; const a = state == 'done' ? -orbit * 1.6 - .6 : -.72 + Math.sin(orbit * .8) * .5, R = state == 'done' ? 6.6 : 6.5, yaw = Math.atan2(me.hx, me.hz) + a; tmp.set(me.x + Math.sin(yaw) * R, me.y + (state == 'done' ? 1.5 : 1.05), me.z + Math.cos(yaw) * R); tmp.y = Math.max(tmp.y, me.y + .8); cam.position.copy(tmp); cam.up.set(0, 1, 0); ct.set(me.x, me.y + (cam.aspect < 1 ? (state == 'done' ? -1.35 : .50) : .5), me.z); if (cam.aspect > 1) { const o = state == 'done' ? -1.5 : 1.55; ct.x += Math.cos(yaw) * o; ct.z -= Math.sin(yaw) * o; } cam.lookAt(ct); setFov(cam.aspect < 1 ? 50 : 58); camInit = true; cam.updateProjectionMatrix(); return; }
  const v = me.v / 80, yaw = Math.atan2(me.hx, me.hz), base = Math.atan2(P0.tx, P0.tz); let ty = base + angle(yaw - base) * .55; if (camInit) cyaw = ty; cyaw += angle(ty - cyaw) * (1 - Math.exp(-dt * 7.5));
  const C = camMode, fx = Math.sin(cyaw), fz = Math.cos(cyaw), back = [5.9, 4.5, -2.55][C] + (cam.aspect > 1 && C < 2 ? 1.1 : 0) + (C < 2 ? v * .55 + me.acc * .018 + me.boosting * .35 : 0), hh = [1.78, 1.34, .82][C] + (cam.aspect > 1 && C < 2 ? .22 : 0); camBack = camInit ? back : damp(camBack, back, 5, dt);
  const rx = -fz, rz = fx, sx = C < 2 ? -(me.vd || 0) * .035 : 0; cp.set(me.x - fx * camBack + rx * sx, 0, me.z - fz * camBack + rz * sx); const gy = me.y - Tr.slope(me.s) * camBack; camY = camInit ? gy : damp(camY, gy, 14, dt); cp.y = camY + hh;
  shake = damp(shake, 0, 6, dt); const j = (v * v * .010 + shake * .10 + (Math.abs(me.d) > HW ? .02 : 0)) * (C == 2 ? .5 : 1), t = U.time.value; cp.x += Math.sin(t * 47) * j; cp.y += Math.sin(t * 61 + 1) * j; cam.position.copy(cp);
  Tr.pose(me.s + 16 + me.v * .22, me.d * .8, P); const lx = me.x + fx * 14, lz = me.z + fz * 14; ct.set(lerp(lx, P.x, .42), me.y + Tr.slope(me.s) * 14 + (C == 2 ? 1 : .95), lerp(lz, P.z, .42)); cam.up.set(Math.sin(me.roll * .25) * rx, 1, Math.sin(me.roll * .25) * rz); cam.lookAt(ct);
  const hf = (cam.aspect < 1 ? 45 : 60) + 15 * v * v + me.boosting * 7; fov = camInit ? hf : damp(fov, hf, 3.2, dt); setFov(fov); cam.updateProjectionMatrix(); camInit = false;
}
let camBack = 6, camY = 0; const P0 = {}, angle = a => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };
const Lx = new THREE.Vector3(), Ly = new THREE.Vector3(); Lx.crossVectors(new THREE.Vector3(0, 1, 0), SUN).normalize(); Ly.crossVectors(SUN, Lx);
function light() { // keep the sun's shadow map centred on what the camera sees, snapped to whole texels so edges never crawl
  cam.getWorldDirection(tmp); const far = state == 'race' || state == 'count' ? 40 : 12, half = state == 'race' || state == 'count' ? 58 : 26; tmp.y = 0; tmp.normalize().multiplyScalar(far).add(me ? Vp.set(me.x, me.y, me.z) : cam.position); const tx = half * 2 / 2048, a = Math.round(tmp.dot(Lx) / tx) * tx, b = Math.round(tmp.dot(Ly) / tx) * tx, c = tmp.dot(SUN); sun.target.position.set(0, 0, 0).addScaledVector(Lx, a).addScaledVector(Ly, b).addScaledVector(SUN, c); sun.position.copy(sun.target.position).addScaledVector(SUN, 190); if (sc.right !== half) { sc.left = -half; sc.right = half; sc.top = half * .72; sc.bottom = -half * .72; sc.updateProjectionMatrix(); }
}
// ---------------------------------------------------------------- input
const keys = {}, touch = { id: null, x0: 0, x: 0, boost: 0, brake: 0 }; let tilt = 0, tilt0 = null;
function readInput() { let x = 0; if (keys.ArrowLeft || keys.a) x -= 1; if (keys.ArrowRight || keys.d) x += 1; if (touch.id !== null) { const r = clamp((touch.x - touch.x0) / Math.min(92, W * .2), -1, 1); x = Math.sign(r) * Math.abs(r) ** 1.25; } else if (tiltOn) { const q = clamp(tilt / 24, -1, 1); x = Math.sign(q) * Math.max(0, Math.abs(q) - .06); } const o = { x, boost: touch.boost || keys[' '] || keys.ArrowUp || keys.Shift, brake: touch.brake || keys.ArrowDown || keys.s };
  const pad = navigator.getGamepads?.()[0]; if (pad) { if (Math.abs(pad.axes[0]) > .08) o.x = pad.axes[0]; o.boost ||= pad.buttons[0]?.pressed || pad.buttons[5]?.pressed; o.brake ||= pad.buttons[1]?.pressed || pad.buttons[6]?.pressed; } if (bot) Object.assign(o, bot()); return o; }
let bot = null;
canvas.addEventListener('pointerdown', e => { if (touch.id === null) { touch.id = e.pointerId; touch.x0 = touch.x = e.clientX; try { canvas.setPointerCapture(e.pointerId); } catch { } } });
canvas.addEventListener('pointermove', e => { if (e.pointerId === touch.id) { touch.x = e.clientX; const m = Math.min(92, W * .2), d = touch.x - touch.x0; if (Math.abs(d) > m) touch.x0 = touch.x - Math.sign(d) * m; } }); // the centre follows the thumb, so turning back is instant
for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) canvas.addEventListener(n, e => { if (e.pointerId === touch.id) touch.id = null; });
for (const k of ['boost', 'brake']) { const b = $(k), set = (v, e) => { e?.preventDefault(); touch[k] = v; b.classList.toggle('down', !!v); }; b.addEventListener('pointerdown', e => { set(1, e); try { b.setPointerCapture(e.pointerId); } catch { } }); for (const n of ['pointerup', 'pointercancel', 'lostpointercapture']) b.addEventListener(n, e => set(0, e)); b.addEventListener('contextmenu', e => e.preventDefault()); }
addEventListener('keydown', e => { const k = e.key.length == 1 ? e.key.toLowerCase() : e.key; keys[k] = 1; if (k.startsWith('Arrow') || (k == ' ' && state == 'race')) e.preventDefault(); if (k == 'p' || k == 'Escape') state == 'pause' ? resume() : pause(); if (k == 'c') { camMode = (camMode + 1) % 3; camInit = true; } });
addEventListener('keyup', e => { keys[e.key.length == 1 ? e.key.toLowerCase() : e.key] = 0; });
document.addEventListener('touchmove', e => e.preventDefault(), { passive: false }); document.addEventListener('gesturestart', e => e.preventDefault());
function onTilt(e) { const a = screen.orientation?.angle ?? window.orientation ?? 0, t = a == 90 ? e.beta : a == 270 || a == -90 ? -e.beta : e.gamma; if (t == null) return; tilt0 ??= t; tilt = damp(tilt, t - tilt0, 14, 1 / 60); }
async function setTilt(v) { if (v) { try { if (DeviceOrientationEvent.requestPermission && await DeviceOrientationEvent.requestPermission() !== 'granted') v = false; } catch { v = false; } if (v) { tilt0 = null; addEventListener('deviceorientation', onTilt); } } if (!v) removeEventListener('deviceorientation', onTilt); tiltOn = v; opts(); }
// ---------------------------------------------------------------- screens
const fmt = t => `${Math.floor(t / 60)}:${(t % 60).toFixed(2).padStart(5, '0')}`, ord = n => n + (['th', 'st', 'nd', 'rd'][n] || 'th'); let msgT = 0;
function say(t, big, dur = 1.4) { const m = $('msg'); m.textContent = t; m.className = big ? 'big num' : ''; m.style.opacity = 1; msgT = dur; }
const place = () => 1 + riv.filter(r => (r.fin ? 1e6 - r.fin : r.dist) > (me.fin ? 1e6 - me.fin : me.dist)).length;
const mapC = $('map').getContext('2d'); let mapBox; const mp = (x, z) => [12 + (x - mapBox[0]) * mapBox[4], 12 + (z - mapBox[1]) * mapBox[4]];
{ const mx = Math.max(...Tr.X), mn = Math.min(...Tr.X), zx = Math.max(...Tr.Z), zn = Math.min(...Tr.Z); mapBox = [mn, zn, mx, zx, Math.min(210 / (mx - mn), 252 / (zx - zn))]; }
function hud() {
  const p = place(); $('pos').innerHTML = `${p}<small>/${RIV + 1}</small>`; $('lap').textContent = `Lap ${clamp(me.lap, 1, LAPS)}/${LAPS}\n${fmt(raceT)}`; $('lap').style.whiteSpace = 'pre'; $('speed').innerHTML = `${Math.round(me.v * 2.23694)}<small>mph</small>`; const b = $('boost'); b.querySelector('.fg').style.strokeDashoffset = 252 * (1 - me.boost); b.classList.toggle('full', me.boost > .98 || !!me.boosting);
  const c = mapC; c.clearRect(0, 0, 234, 276); c.beginPath(); for (let i = 0; i < Tr.N; i += 6) { const q = mp(Tr.X[i], Tr.Z[i]); i ? c.lineTo(...q) : c.moveTo(...q); } c.closePath(); c.lineJoin = 'round'; c.strokeStyle = '#0006'; c.lineWidth = 13; c.stroke(); c.strokeStyle = '#fff6e6d9'; c.lineWidth = 6; c.stroke(); for (const r of [...riv, me]) { c.beginPath(); c.arc(...mp(r.x, r.z), r === me ? 12 : 8, 0, 7); c.fillStyle = r === me ? '#ffb347' : '#1d2430'; c.fill(); c.lineWidth = 3; c.strokeStyle = '#fff6e6'; c.stroke(); }
}
function screenOf(n) { for (const i of ['menu', 'paused', 'end']) $(i).hidden = i !== n; $('hud').hidden = !(state == 'race' || state == 'count'); }
function toMenu() { state = 'menu'; grid(); me.lap = 0; orbit = 0; cars.paint(paintI); snd.quiet = true; screenOf('menu'); world.update(cam, true); }
function startRace() { snd.start(); snd.quiet = false; A = MODES[mode][2]; grid(); cars.paint(paintI); me.lap = 0; state = 'count'; count = 3.6; camInit = true; cam0 = 1; screenOf(null); lastN = 9; for (const q of puffs) q.l = 0; if (tiltOn) tilt0 = null; wake(); if (window.Arcade?.claim()) me.boost = 1; }
let lastN = 9, cam0 = 0, prev;
function pause() { if (state != 'race' && state != 'count') return; prev = state; state = 'pause'; snd.quiet = true; snd.update(0, 0, 0, 0, .1, 0); opts(); screenOf('paused'); }
function resume() { if (state != 'pause') return; state = prev; snd.quiet = false; snd.start(); screenOf(null); lastT = performance.now(); if (tiltOn) tilt0 = null; wake(); }
let lock; async function wake() { try { lock = await navigator.wakeLock?.request('screen'); } catch { } }
document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); snd.c?.suspend(); } });
function finish() {
  me.fin = raceT; const p = place(); state = 'done'; orbit = 0; snd.note(523, .5, .15); snd.note(659, .5, .15, .13); snd.note(784, .8, .16, .26); try { lock?.release(); } catch { }
  const key = 'best' + mode, best = Math.min(...me.laps), old = save.get(key, 0), rec = !old || best < old; if (rec) save.set(key, best);
  const all = [{ name: 'You', t: raceT, me: 1 }, ...riv.map(r => ({ name: r.name, t: r.fin || raceT + (LAPS * LEN - r.dist) / (A.top * .8) }))].sort((a, b) => a.t - b.t);
  $('res').textContent = ['You won', 'Second place', 'Third place', 'Fourth place', 'Fifth place', 'Sixth place'][p - 1]; $('rank').innerHTML = all.map((r, i) => `<li${r.me ? ' class="me"' : ''}><span>${i + 1}</span><span>${r.name}</span><span>${fmt(r.t)}</span></li>`).join(''); $('best').textContent = rec ? `New best lap: ${fmt(best)}` : `Best lap ${fmt(best)}. Your record is ${fmt(old)}`;
  screenOf(null); setTimeout(() => state == 'done' && screenOf('end'), TEST ? 0 : 1300);
}
function opts() { const s = (i, t) => $(i).lastElementChild.textContent = t; s('oCam', ['Chase', 'Close', 'Bumper'][camMode]); s('oSnd', snd.on ? 'On' : 'Off'); s('oQ', ['Smooth', 'High', 'Ultra'][quality]); s('oTilt', tiltOn ? 'Tilt' : 'Drag'); }
$('oCam').onclick = () => { camMode = (camMode + 1) % 3; save.set('cam', camMode); camInit = true; opts(); }; $('oSnd').onclick = () => { snd.toggle(!snd.on); save.set('snd', snd.on); opts(); }; $('oQ').onclick = () => { quality = (quality + 1) % 3; save.set('q', quality); scale = 1; held = false; resize(); opts(); }; $('oTilt').onclick = () => setTilt(!tiltOn);
if (!('DeviceOrientationEvent' in window) || !('ontouchstart' in window)) $('oTilt').hidden = true;
$('pause').onclick = pause; $('resume').onclick = resume; $('quit').onclick = $('home').onclick = toMenu; $('race').onclick = $('again').onclick = () => { snd.start(); const go = won => { startRace(); if (won) me.boost = Math.max(me.boost, won > 1 ? 1 : .7); }; window.Arcade ? Arcade.moment('Fuel up for the race', go) : go(0); };
PAINTS.forEach(([n, c], i) => { const b = document.createElement('button'); b.setAttribute('aria-label', n + ' paint'); b.innerHTML = `<i style="background:#${c.toString(16).padStart(6, '0')}"></i>`; b.onclick = () => { paintI = i; save.set('paint', i); cars.paint(i); riv.forEach((r, j) => cars.rivalPaint(j, r.paint = (i + 1 + j) % PAINTS.length)); picks(); }; $('paints').append(b); });
MODES.forEach(([n], i) => { const b = document.createElement('button'); b.textContent = n; b.onclick = () => { mode = i; save.set('mode', i); picks(); }; $('modes').append(b); });
function picks() { [...$('paints').children].forEach((b, i) => b.setAttribute('aria-pressed', i == paintI)); [...$('modes').children].forEach((b, i) => b.setAttribute('aria-pressed', i == mode)); $('how').textContent = MODES[mode][1]; }
// ---------------------------------------------------------------- game shelf, math bonus, screen breaks (arcade.js)
document.querySelectorAll('[data-arcade]').forEach(b => b.onclick = () => window.Arcade?.[b.dataset.arcade]());
// Pit stop: offered for a few seconds after each lap. The race waits while the question is up.
function pitAsks() {
  const p = place(), q = [], tank = Math.floor(me.boost * 10), [t1, t2] = me.laps.slice(-2).map(Math.round);
  if (p < RIV + 1) q.push({ a: RIV + 1, b: p, ask: `There are ${RIV + 1} cars and you're in place ${p}. How many cars are behind you?` });
  if (tank > 0 && tank < 10) q.push({ a: 10, b: tank, ask: `Your boost tank holds 10. It has ${tank} in it. How much more will fill it?` });
  if (t2 && t1 !== t2 && Math.max(t1, t2) < 100) q.push({ a: Math.max(t1, t2), b: Math.min(t1, t2), ask: `Your last two laps took ${t1} and ${t2} seconds. How many seconds apart are they?` });
  return q.sort(() => Math.random() - .5);
}
$('pit').onclick = () => { if (state != 'race' || !me.pit) return; me.pit = 0; Arcade.power({ title: 'Pit stop', asks: pitAsks() }, won => { if (!won) return; me.boost = 1; me.free = won * 2.5; say('Super boost ready', 0, 2); }); };
const upgraded = () => { for (const k in up) up[k] = window.Arcade?.level(k) || 0; };
const shelf = () => window.Arcade?.init({
  id: 'day', bonus: 'a full tank of boost', muted: () => !snd.on,
  safe: () => state == 'menu' || state == 'pause' || (state == 'done' && !$('end').hidden),
  pause() { const was = state; pause(); return state != was; }, resume,
  reward() { if (!['race', 'count', 'pause'].includes(state)) return false; me.boost = 1; },
  upgraded,
  upgrades: [
    { id: 'engine', name: 'Engine', line: 'A higher top speed' },
    { id: 'tires', name: 'Tires', line: 'More grip in the bends' },
    { id: 'tank', name: 'Boost tank', line: 'Boost lasts longer' }]
});
// ---------------------------------------------------------------- one step of the game
function tick(dt) {
  U.time.value += dt; if (state == 'pause') return;
  if (state == 'count') { count -= dt; const n = Math.ceil(count - .6); if (n !== lastN && n > 0 && n < 4) { say(n, 1, .8); snd.note(440, .18, .2); lastN = n; } if (count <= .6) { state = 'race'; say('Go', 1, .8); snd.note(880, .5, .22); buzz(40); } }
  if (state == 'race') { raceT += dt; me.pit = Math.max(0, (me.pit || 0) - dt); } $('pit').hidden = !(state == 'race' && me.pit > 0 && window.Arcade);
  if (state == 'race' || state == 'done') { const sub = Math.ceil(dt / .018), h = dt / sub; for (let q = 0; q < sub; q++) { if (state == 'race') drive(h); else auto(me, h, 0); riv.forEach((r, i) => auto(r, h, i)); for (const c of [me, ...riv]) c.dist = c.s; collide(); } 
    const l = Math.floor(me.s / LEN) + 1; if (state == 'race' && l > me.lap) { if (me.lap > 0) { const t = raceT - me.lapT; me.laps.push(t); if (l <= LAPS) say(l == LAPS ? 'Final lap' : `Lap ${fmt(t)}`, 0, 2); snd.note(740, .2, .12); } me.lapT = raceT; me.lap = l; if (l > LAPS) finish(); else if (l > 1) me.pit = 9; }
    for (const r of riv) if (!r.fin && r.s >= LAPS * LEN) r.fin = raceT; }
  else for (const c of [me, ...riv]) c.dist = c.s;
  Tr.pose(me.s, me.d, P0); show(dt); camera(dt); light(); effects(dt); world.update(cam, camInit || cam0); cam0 = 0; U.focus.value.set(me.x, me.y, me.z);
  if (msgT > 0 && (msgT -= dt) <= 0) $('msg').style.opacity = 0; if (state == 'race' || state == 'count') hud();
  snd.update(me.v, state == 'race' ? (me.braking ? 0 : 1) : state == 'count' ? .25 + .25 * Math.sin(U.time.value * 7) : 0, state == 'race' ? me.slip : 0, me.boosting || 0, dt, state != 'count');
}
let em = 0; const ndc = new THREE.Vector3();
function effects(dt) {
  em += dt * clamp(me.v / 30); const back = o => [me.x - me.hx * 1.4 - me.hz * o, me.y + .12, me.z - me.hz * 1.4 + me.hx * o], grass = Math.abs(me.d) > HW - .6;
  if (state == 'race' && em > .028) { em = 0; for (const o of [-.95, .95]) { const [x, y, z] = back(o), r = () => Math.random() - .5; if (grass && me.v > 12) puff(x, y, z, me.hx * me.v * .3 + r() * 2, .8 + Math.random(), me.hz * me.v * .3 + r() * 2, .35, .5, 1); else if (me.slip > .38 && me.v > 18) puff(x, y, z, me.hx * me.v * .3 + r(), .5 + Math.random() * .5, me.hz * me.v * .3 + r(), .3, .42 * me.slip, 0); } }
  if (Math.random() < dt * (me.v > 5 ? 9 : 2)) { const f = 14 + Math.random() * 26, w = (Math.random() - .5) * 26; puff(cam.position.x + me.hx * f - me.hz * w, me.y + 2.5 + Math.random() * 5, cam.position.z + me.hz * f + me.hx * w, .8, -.75, .5, .045 + Math.random() * .035, 1, 2); }
  stepDust(dt); const f = post.fin.uniforms, live = state == 'race' || state == 'done'; f.time.value = U.time.value % 100; ndc.set(P0.tx, Tr.slope(me.s), P0.tz).multiplyScalar(400).add(cam.position).project(cam); f.foe.value.set(clamp(ndc.x * .5 + .5, -.2, 1.2), clamp(ndc.y * .5 + .5, .2, .8));
  f.blur.value = state == 'race' ? .060 * clamp(me.v / 75) ** 1.6 * (1 + me.boosting * .5) : 0; const dy = angle(Math.atan2(me.hx, me.hz) - (effects.y ?? 0)); effects.y = Math.atan2(me.hx, me.hz); f.turn.value.set(live && state == 'race' ? clamp(-dy / Math.max(dt, .008) * .006, -.012, .012) : 0, 0); f.boost.value = damp(f.boost.value, me.boosting || 0, 5, dt);
  ndc.set(me.x, me.y + .55, me.z).project(cam); const d = cam.position.distanceTo(ndc.clone().set(me.x, me.y, me.z)), hh = 1 / (d * Math.tan(cam.fov * Math.PI / 360)); f.car.value.set(ndc.x * .5 + .5, ndc.y * .5 + .5, camMode == 2 ? .7 : 1.45 * hh / cam.aspect * .5 * 1.05, camMode == 2 ? .22 : .95 * hh * .5 * 1.1); if (camMode == 2 && state == 'race') f.car.value.set(.5, .06, .8, .28);
  ndc.copy(SUNSKY).multiplyScalar(1000).add(cam.position); tmp.copy(ndc).sub(cam.position).normalize(); const fw = cam.getWorldDirection(new THREE.Vector3()).dot(tmp); ndc.project(cam); f.sun.value.set(ndc.x * .5 + .5, ndc.y * .5 + .5); f.shaft.value = smooth(.35, .8, fw); f.expo.value = damp(f.expo.value, 1.45 - .62 * smooth(.25, .98, fw), camInit || !live ? 30 : 2.2, dt); // like an eye: narrows when facing the sun
}
// ---------------------------------------------------------------- run
let lastT = 0, trial = null, held = false, slow = 0, frames = 0, sum = 0;
function loop(t) {
  requestAnimationFrame(loop); const raw = (t - lastT) / 1000; lastT = t; if (document.hidden || raw <= 0) return; tick(Math.min(raw, .05)); renderer.info.reset(); post.render(scene, cam);
  if (raw < .2 && state != 'pause') { sum += raw; if (++frames == 50) { const ms = sum / 50 * 1000; frames = sum = 0;
    if (trial) { if (ms > trial.ms * .93) { scale = trial.scale; held = true; resize(); } trial = null; slow = 0; } // no faster with fewer pixels (a 30 fps battery cap, say): put the detail back
    else if (!held && ms > 20.5 && scale > .5) { if (++slow > 1) { trial = { ms, scale }; scale = Math.max(.5, scale * (ms > 30 ? .74 : .86)); resize(); } } else slow = 0; } } // steady pace beats extra pixels
}
try { resize(); await load(); picks(); opts(); resize(); toMenu(); shelf(); upgraded(); tick(.016); await renderer.compileAsync?.(scene, cam); post.render(scene, cam); $('bar').firstChild.style.width = '100%'; $('load').style.opacity = 0; setTimeout(() => $('load').hidden = true, 900); if (!TEST) requestAnimationFrame(t => { lastT = t; loop(t); }); }
catch (e) { console.error(e); fail('Something didn\'t load. Check your connection and reopen the game.'); }
if (TEST) window.day = { tick, draw: () => { renderer.info.reset(); post.render(scene, cam); return { ...renderer.info.render }; }, startRace, setBot: f => bot = f, get: () => ({ state, me, riv, raceT, place: me && place() }), setMode: i => mode = i, go(s, n = 60) { const f = s - me.s; for (const c of [me, ...riv]) c.s += f; me.v = Math.max(me.v, 50); camInit = true; for (let i = 0; i < n; i++) tick(.016); }, cam: i => { camMode = i; camInit = true; }, camera: cam, post, world, scene, THREE, Tr, snd, sun };
if ('serviceWorker' in navigator && location.protocol == 'https:' && !/claude/.test(location.hostname)) navigator.serviceWorker.register('sw.js').catch(() => { });
