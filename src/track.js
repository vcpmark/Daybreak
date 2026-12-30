// The circuit: a closed curve sampled every 2 m. s = metres along the lap, d = metres right of centre.
import { clamp, lerp, smooth, fbm } from './util.js';
const P = [[0,0],[150,0],[290,15],[400,90],[420,220],[330,300],[210,270],[120,330],[130,450],[30,540],[-120,520],[-200,420],[-170,300],[-280,220],[-400,240],[-470,140],[-400,30],[-260,50],[-140,10]];
export const HW = 6;             // half the road's width
export const STEP = 2;
const cr = (a, b, c, d, t) => .5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
let pts = []; const m = P.length;
for (let i = 0; i < m; i++) for (let j = 0; j < 60; j++) { const q = k => P[(i + k + m) % m], t = j / 60; pts.push([cr(q(-1)[0], q(0)[0], q(1)[0], q(2)[0], t), cr(q(-1)[1], q(0)[1], q(1)[1], q(2)[1], t)]); }
function resample(p, n) {
  const a = [0]; for (let i = 0; i < p.length; i++) { const q = p[(i + 1) % p.length]; a.push(a[i] + Math.hypot(q[0] - p[i][0], q[1] - p[i][1])); }
  const L = a[p.length], out = []; n ||= Math.round(L / STEP); let k = 0;
  for (let i = 0; i < n; i++) { const s = i / n * L; while (a[k + 1] < s) k++; const t = (s - a[k]) / (a[k + 1] - a[k]), q = p[(k + 1) % p.length]; out.push([lerp(p[k][0], q[0], t), lerp(p[k][1], q[1], t)]); }
  return [out, L];
}
let L; [pts, L] = resample(pts);
for (let r = 0; r < 90; r++) pts = pts.map((p, i) => { const a = pts[(i + pts.length - 1) % pts.length], b = pts[(i + 1) % pts.length]; return [p[0] * .4 + (a[0] + b[0]) * .3, p[1] * .4 + (a[1] + b[1]) * .3]; });
[pts, L] = resample(pts);
export const N = pts.length, LEN = L; const ds = L / N;
export const X = new Float32Array(N), Z = new Float32Array(N), Y = new Float32Array(N), TX = new Float32Array(N), TZ = new Float32Array(N), K = new Float32Array(N), G = new Float32Array(N), LINE = new Float32Array(N);
const w = i => (i % N + N) % N;
for (let i = 0; i < N; i++) { X[i] = pts[i][0]; Z[i] = pts[i][1]; const u = i / N * Math.PI * 2; Y[i] = 7.5 * Math.sin(u * 2 + 2.2) + 4.5 * Math.sin(u * 3 + .4) + 1.3 * Math.sin(u * 9 + 1); }
for (let i = 0; i < N; i++) { const a = w(i - 1), b = w(i + 1), x = X[b] - X[a], z = Z[b] - Z[a], l = Math.hypot(x, z); TX[i] = x / l; TZ[i] = z / l; G[i] = (Y[b] - Y[a]) / (2 * ds); }
{ const k = new Float32Array(N); for (let i = 0; i < N; i++) { const a = w(i - 2), b = w(i + 2); k[i] = ((TX[b] - TX[a]) * -TZ[i] + (TZ[b] - TZ[a]) * TX[i]) / (4 * ds); }
  for (let i = 0; i < N; i++) { let s = 0; for (let j = -5; j <= 5; j++) s += k[w(i + j)]; K[i] = s / 11; }
  // a gentle racing line: drift wide before a bend, hug the inside through it
  let l = K.map(v => clamp(v * 190, -3.4, 3.4)); for (let r = 0; r < 60; r++) l = l.map((v, i) => (l[w(i - 1)] + v + l[w(i + 1)]) / 3); LINE.set(l); }
const at = (A, s) => { const f = ((s % L + L) % L) / ds, i = Math.floor(f), t = f - i; return lerp(A[w(i)], A[w(i + 1)], t); };
export const curve = s => at(K, s), line = s => at(LINE, s), slope = s => at(G, s);
// Road tilts slightly into bends.
export const bank = s => clamp(at(K, s) * 3.2, -.055, .055);
export function pose(s, d, out) {
  let tx = at(TX, s), tz = at(TZ, s); const l = Math.hypot(tx, tz); tx /= l; tz /= l;
  out.x = at(X, s) - tz * d; out.z = at(Z, s) + tx * d; out.y = at(Y, s) - d * bank(s); out.tx = tx; out.tz = tz; return out;
}
// ---- land height: follows the road nearby, rolls into hills further out
export function near(x, z) { // [distance to road centre, blended road height, nearest index]
  let best = 1e9, bi = 0, sw = 0, sh = 0;
  for (let i = 0; i < N; i += 2) { const a = X[i] - x, b = Z[i] - z, q = a * a + b * b; if (q < best) { best = q; bi = i; } const v = 1 / (q + 9), v3 = v * v * v; sw += v3; sh += v3 * Y[i]; }
  return [Math.sqrt(best), sh / sw, bi];
}
export function land(x, z, info = near(x, z)) {
  const [d, h] = info, r = Math.hypot(x + 20, z - 260);
  const hills = (fbm(x / 210 + 3, z / 210, 3) - .47) * 46 + (fbm(x / 60, z / 60, 3) - .5) * 5;
  const far = smooth(520, 1500, r) * (30 + 190 * fbm(x / 640 + 7, z / 640 + 2, 4)) - smooth(500, 760, r) * 10;
  return lerp(h - .22, h * .45 + hills + far + 2, smooth(13, 95, d));
}
// Verge profile saved per 2 m row so grass, posts and cars can find the ground quickly.
export const VD = [6, 6.5, 7.4, 9, 11.5, 15, 20, 27];
export const VH = new Float32Array(N * VD.length * 2);
for (let i = 0; i < N; i++) for (let side = 0; side < 2; side++) VD.forEach((v, j) => {
  const d = side ? v : -v, x = X[i] - TZ[i] * d, z = Z[i] + TX[i] * d, e = Y[i] - d * clamp(K[i] * 3.2, -.055, .055);
  VH[(i * 2 + side) * VD.length + j] = j == 0 ? e : lerp(e - .05 - .16 * smooth(6.5, 9, v), land(x, z), smooth(7, 20, v)) + (j > 2 ? (fbm(x / 5, z / 5, 2) - .5) * .35 : 0);
});
export function ground(s, d) {
  const a = Math.abs(d); if (a <= HW) return at(Y, s) - d * bank(s);
  const f = ((s % L + L) % L) / ds, i = Math.floor(f) % N, t = f - Math.floor(f), side = d > 0 ? 1 : 0; let j = 0; while (j < VD.length - 2 && VD[j + 1] < a) j++;
  const u = clamp((a - VD[j]) / (VD[j + 1] - VD[j])), q = r => { const b = (r * 2 + side) * VD.length; return lerp(VH[b + j], VH[b + j + 1], u); };
  return lerp(q(i), q((i + 1) % N), t);
}
