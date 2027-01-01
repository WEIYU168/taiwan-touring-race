// ───────────────────────── 合歡山（台14甲）的地標 ─────────────────────────
// 位置照地圖；外觀參考公開照片，尺寸與細節是示意。
const hhUV = (x0, y0, x1, y1) => [x0 / 512, 1 - y1 / 512, x1 / 512, 1 - y0 / 512]; // 路牌貼圖 PL.HHS 上的一塊（畫布座標）
const HHB = { shield: hhUV(4, 4, 124, 124), tablet: hhUV(136, 4, 256, 228), songxue: hhUV(264, 4, 324, 228), wuling: hhUV(332, 4, 392, 228), kunyang: hhUV(400, 4, 508, 112), xfk: hhUV(400, 120, 508, 228), dir: hhUV(4, 236, 252, 392), forest: hhUV(260, 236, 508, 392), main: hhUV(4, 400, 252, 452), shimen: hhUV(260, 400, 508, 452), hq: hhUV(4, 460, 252, 508), visitor: hhUV(260, 460, 508, 508) };
// 停車場：[起點, 終點, 內緣, 外緣（離中線，左正右負）, 停車機率]
const HHPARK = [[1686, 1744, 7.5, 29, 0.5], [3712, 3776, 7.5, 14.4, 0.62], [5122, 5176, 7.5, 14.4, 0.45], [8640, 8716, 7.5, 15, 0.45], [8800, 8842, -7.5, -14.4, 0.4]];

// 兩點之間的細管（欄杆、車架、扶手）
function mbTube(mb, p, q, r, n = 4) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(d[0], d[1], d[2]) || 1, e = Math.abs(d[1]) / l < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const u = [e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]], m = Math.hypot(u[0], u[1], u[2]), v = [0, 0, 0];
  for (let k = 0; k < 3; k++) u[k] /= m; for (let k = 0; k < 3; k++) v[k] = (d[(k + 1) % 3] * u[(k + 2) % 3] - d[(k + 2) % 3] * u[(k + 1) % 3]) / l;
  const b = mb.nv; for (let a = 0; a <= n; a++) { const t = (a + 0.5) / n * TAU, c = Math.cos(t), s = Math.sin(t), N = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; for (const o of [p, q]) mb.v(o[0] + N[0] * r, o[1] + N[1] * r, o[2] + N[2] * r, N[0], N[1], N[2], a / n, 0); }
  for (let a = 0; a < n; a++) { const k = b + a * 2; mb.quad(k, k + 1, k + 3, k + 2); }
}
// 欄杆：沿著折線立柱，加幾道橫桿
function hhRail(mb, pts, h = 1.06, n = 3) {
  mb.lay(-1).col(0.64, 0.66, 0.68, 0.3);
  pts.forEach((p, k) => { mb.cyl(p[0], p[1], p[2], 0.03, 0.03, h, 5, false); if (k) for (let j = 1; j <= n; j++) { const a = pts[k - 1], y = h * j / n; mbTube(mb, [a[0], a[1] + y, a[2]], [p[0], p[1] + y, p[2]], j === n ? 0.032 : 0.017); } });
}
const lineP = (a, b, n) => Array.from({ length: n + 1 }, (_, k) => [lerp(a[0], b[0], k / n), lerp(a[1], b[1], k / n), lerp(a[2], b[2], k / n)]);
// 四坡屋頂：rl 是正脊的半長
function roofHip(mb, w, d, y, h, rl, over, c) {
  const X = w / 2 + over, Z = d / 2 + over, A = [[-X, y, Z], [X, y, Z], [X, y, -Z], [-X, y, -Z]], L = [-rl, y + h, 0], Q = [rl, y + h, 0];
  mb.lay(PL.CORR).col(c[0], c[1], c[2], 0.9); mb.q4(A[0], A[1], Q, L, 0, 0, w / 4, 1); mb.q4(A[2], A[3], L, Q, 0, 0, w / 4, 1); mb.q4(A[1], A[2], Q, Q, 0, 0, d / 4, 1); mb.q4(A[3], A[0], L, L, 0, 0, d / 4, 1);
  mb.lay(-1).col(c[0] * 0.7, c[1] * 0.7, c[2] * 0.7, 1); mb.box(0, y - 0.1, 0, X, 0.1, Z); mb.box(0, y + h, 0, rl + 0.1, 0.09, 0.12);
}
// 山屋：石砌牆腳、整排窗、四坡頂。o：{ wall, roof, trim, win 每開間窗寬, porch }
function lodge(mb, w, d, fl, o) {
  const fh = 3.1, H = fl * fh + 0.5, nb = Math.max(2, Math.round(w / 3.4)), bw = w / nb, W = o.wall, T = o.trim || [0.86, 0.85, 0.82];
  mb.lay(PL.CONC).col(W[0], W[1], W[2], 1); mb.box(0, H / 2, -d / 2, w / 2, H / 2, d / 2, 5); mb.lay(PL.SLATE).col(0.62, 0.62, 0.64, 1); mb.box(0, -0.35, -d / 2, w / 2 + 0.1, 1.35, d / 2 + 0.1, 3);
  for (let f = 0; f < fl; f++) for (let k = 0; k < nb; k++) { const x = -w / 2 + (k + 0.5) * bw, y = f * fh + 2.05, ww = bw * (o.win || 0.34); if (!f && k === (nb >> 1)) { mb.lay(-1).col(0.07, 0.09, 0.1, 0.6); mb.box(x, 1.25, 0.02, 0.85, 1.25, 0.05); continue; }
    for (const z of [0, -d]) { mb.lay(-1).col(T[0], T[1], T[2], 1); mb.box(x, y, z, ww + 0.1, 0.72, 0.06); mb.col(0.08, 0.11, 0.14, 0.6); mb.box(x, y, z, ww, 0.62, 0.08); } }
  if (fl > 1) { mb.lay(-1).col(T[0], T[1], T[2], 1); for (let f = 1; f < fl; f++) mb.box(0, f * fh + 0.45, -d / 2, w / 2 + 0.06, 0.09, d / 2 + 0.06); }
  const m0 = subM(mb, 0, 0, -d / 2); roofHip(mb, w, d, H, o.rh || d * 0.3, Math.max(0.5, w / 2 - d * 0.42), 1, o.roof); mb.m = m0;
  if (o.porch) { const p = o.porch; mb.lay(PL.SLATE).col(0.66, 0.66, 0.68, 1); for (const sx of [-1, 1]) mb.box(sx * p / 2, 1.5, 2.6, 0.32, 1.6, 0.32, 3); const m1 = subM(mb, 0, 0, 1.5); roofHip(mb, p + 0.8, 3, 3.1, 0.8, p / 2 - 0.9, 0.35, o.roof); mb.m = m1; }
}
// 停放的自用車（轎車／休旅車），車頭朝 +Z
function parkedCar(mb, R, x, z, ry) {
  const m0 = subM(mb, x, 0, z, ry), suv = R() < 0.55, c = [[0.92, 0.92, 0.91], [0.13, 0.14, 0.16], [0.56, 0.58, 0.61], [0.5, 0.07, 0.07], [0.14, 0.21, 0.34], [0.78, 0.77, 0.73]][R() * 6 | 0], top = suv ? 1.7 : 1.45;
  const S = [[-2.2, 0.74, 0.44, 0.86], [-2.1, 0.86, 0.3, 0.98], [-1.2, 0.89, 0.27, 1], [0.2, 0.89, 0.27, 0.98], [1.1, 0.88, 0.27, 0.95], [1.95, 0.84, 0.3, 0.8], [2.14, 0.7, 0.44, 0.62]];
  mb.lay(-1).col(c[0], c[1], c[2], 0.6);
  for (let k = 0; k < S.length; k++) { const a = S[k], b = S[k + 1]; if (!b) break; for (const sx of [-1, 1]) { mb.q4([sx * a[1], a[2], a[0]], [sx * b[1], b[2], b[0]], [sx * b[1] * 0.97, b[3], b[0]], [sx * a[1] * 0.97, a[3], a[0]]); } mb.q4([-a[1] * 0.97, a[3], a[0]], [a[1] * 0.97, a[3], a[0]], [b[1] * 0.97, b[3], b[0]], [-b[1] * 0.97, b[3], b[0]]); }
  for (const e of [S[0], S[6]]) mb.q4([-e[1], e[2], e[0]], [e[1], e[2], e[0]], [e[1] * 0.97, e[3], e[0]], [-e[1] * 0.97, e[3], e[0]]);
  const G = suv ? [[-2.05, 0.8, 0.99], [-1.75, 0.66, top - 0.04], [0.1, 0.66, top], [0.98, 0.8, 0.95]] : [[-1.7, 0.8, 0.98], [-0.95, 0.62, top - 0.03], [0.1, 0.62, top], [1.02, 0.8, 0.95]], g = (a, b, y) => { const t = (y - a[2]) / (b[2] - a[2]); return [lerp(a[1], b[1], t), y, lerp(a[0], b[0], t)]; };
  mb.q4([-G[1][1], G[1][2], G[1][0]], [G[1][1], G[1][2], G[1][0]], [G[2][1], G[2][2], G[2][0]], [-G[2][1], G[2][2], G[2][0]]); // 車頂
  for (const [a, b] of [[G[0], G[1]], [G[3], G[2]]]) { const p = g(a, b, a[2]), q = g(a, b, b[2]); mb.col(0.05, 0.07, 0.09, 0.6); mb.q4([-p[0], p[1], p[2]], [p[0], p[1], p[2]], [q[0], q[1], q[2]], [-q[0], q[1], q[2]]); }
  for (const sx of [-1, 1]) { mb.col(0.05, 0.07, 0.09, 0.6); mb.q4([sx * G[0][1], G[0][2], G[0][0]], [sx * G[3][1], G[3][2], G[3][0]], [sx * G[2][1], G[2][2], G[2][0]], [sx * G[1][1], G[1][2], G[1][0]]); mb.col(c[0], c[1], c[2], 0.6); mb.box(sx * 0.73, (top + 0.96) / 2, -0.5, 0.05, (top - 0.96) / 2, 0.05); }
  for (const z of [-1.34, 1.36]) for (const sx of [-1, 1]) { const N = 10; mb.col(0.05, 0.05, 0.055, 1); for (let k = 0; k < N; k++) { const a = k / N * TAU, b = (k + 1) / N * TAU, p = [Math.sin(a) * 0.33 + 0.33, Math.cos(a) * 0.33 + z], q = [Math.sin(b) * 0.33 + 0.33, Math.cos(b) * 0.33 + z]; mb.q4([sx * 0.68, p[0], p[1]], [sx * 0.9, p[0], p[1]], [sx * 0.9, q[0], q[1]], [sx * 0.68, q[0], q[1]]); mb.q4([sx * 0.9, p[0], p[1]], [sx * 0.9, q[0], q[1]], [sx * 0.9, 0.33, z], [sx * 0.9, 0.33, z]); } mb.col(0.62, 0.64, 0.66, 0.3); mb.box(sx * 0.905, 0.33, z, 0.012, 0.15, 0.15); }
  for (const sx of [-1, 1]) { mb.col(0.9, 0.92, 0.94, 0.6); mb.box(sx * 0.6, 0.64, 2.06, 0.17, 0.07, 0.08); mb.col(0.55, 0.04, 0.04, 0.6); mb.box(sx * 0.68, 0.8, -2.14, 0.12, 0.09, 0.06); }
  mb.col(0.93, 0.93, 0.92, 1); mb.box(0, 0.46, 2.15, 0.17, 0.07, 0.02); mb.box(0, 0.6, -2.2, 0.17, 0.07, 0.02); mb.m = m0;
}
// 公路車
function bicycle(mb, R, x, z, ry) {
  const m0 = subM(mb, x, 0, z, ry), c = [[0.8, 0.1, 0.1], [0.1, 0.4, 0.75], [0.92, 0.92, 0.9], [0.95, 0.66, 0.1]][R() * 4 | 0], t = (a, b, r = 0.018) => mbTube(mb, a, b, r, 3); mb.lay(-1);
  for (const w of [-0.5, 0.5]) { mb.col(0.06, 0.06, 0.065, 1); for (let k = 0; k < 14; k++) { const a = k / 14 * TAU, b = (k + 1) / 14 * TAU; t([0, 0.34 + Math.sin(a) * 0.33, w + Math.cos(a) * 0.33], [0, 0.34 + Math.sin(b) * 0.33, w + Math.cos(b) * 0.33], 0.014); } }
  mb.col(c[0], c[1], c[2], 0.6); const B = [0, 0.28, -0.08], H = [0, 0.82, 0.34], P = [0, 0.8, -0.2]; t(B, H, 0.022); t(B, P); t(P, H); t(P, [0, 0.34, -0.5], 0.012); t(B, [0, 0.34, -0.5], 0.012); t(H, [0, 0.34, 0.5]); t(P, [0, 0.94, -0.24], 0.014); mb.col(0.05, 0.05, 0.05, 1); mb.box(0, 0.96, -0.24, 0.06, 0.025, 0.13); t([-0.2, 0.94, 0.4], [0.2, 0.94, 0.4]); mb.m = m0;
}
// 貼著道路的鋪面：離中線 d0 到 d1，順著坡度走，外緣有收邊
const padY = (s, d, t, x, z) => { const o = Math.abs(d) - t.hw; return Math.max(lerp(t.y - t.bank * Math.sign(d) * t.hw - 0.1, t.y - 0.06, smooth(1.5, 5, o)), o < 7.5 ? shoulderY(s, d, t, x, z) + 0.05 : -1e9); };
function roadPt(s, d, lift = 0) { const t = trackAt(s, {}), x = t.x + t.nx * d, z = t.z + t.nz * d; return [x, padY(s, d, t, x, z) + lift, z]; }
function roadSlab(mb, s0, s1, d0, d1) {
  const m0 = mb.m, n = Math.ceil((s1 - s0) / 3), nd = Math.ceil(Math.abs(d1 - d0) / 3.5), P = []; mb.m = null;
  for (let k = 0; k <= n; k++) { const s = lerp(s0, s1, k / n); P.push(Array.from({ length: nd + 1 }, (_, j) => roadPt(s, lerp(d0, d1, j / nd)))); }
  for (let k = 0; k < n; k++) for (let j = 0; j < nd; j++) { mb.lay(PL.STONE).col(0.62, 0.47, 0.42, 1); mb.q4(P[k][j], P[k + 1][j], P[k + 1][j + 1], P[k][j + 1], k * 2, j * 2, k * 2 + 2, j * 2 + 2); }
  const low = p => [p[0], p[1] - 0.9, p[2]], up = p => [p[0], p[1] + 0.16, p[2]]; mb.lay(-1).col(0.84, 0.66, 0.12, 1);
  for (let k = 0; k < n; k++) mb.q4(low(P[k][nd]), low(P[k + 1][nd]), up(P[k + 1][nd]), up(P[k][nd])); mb.col(0.6, 0.59, 0.56, 1); for (const e of [P[0], P[n]]) for (let j = 0; j < nd; j++) mb.q4(low(e[j]), low(e[j + 1]), e[j + 1], e[j]);
  mb.m = m0;
}
// 順著路面坡度整平一塊地（停車場）；只清植被用 maskStrip
function flattenStrip(s0, s1, d0, d1, off, m = 9) {
  const tr = {}, sg = d0 + d1 > 0 ? 1 : -1, b = Math.max(Math.abs(d0), Math.abs(d1));
  for (let o = 0; o < TG.H.length; o++) {
    const s = TG.S[o], d = TG.D[o] * sg; if (s < s0 - m || s > s1 + m || d < 0 || d > b + m) continue; trackAt(s, tr);
    TG.H[o] = lerp(TG.H[o], tr.y + off, smooth(s0 - m, s0 - 2, s) * (1 - smooth(s1 + 2, s1 + m, s)) * (1 - smooth(b + 2, b + m, d)) * smooth(tr.hw + 2, tr.hw + 6, d)); if (s > s0 - 3 && s < s1 + 3 && d < b + 2) TG.MASK[o] |= 3;
  }
}
function maskStrip(s0, s1, d0, d1) { const sg = d0 + d1 > 0 ? 1 : -1, a = Math.min(Math.abs(d0), Math.abs(d1)), b = Math.max(Math.abs(d0), Math.abs(d1)); for (let o = 0; o < TG.H.length; o++) { const s = TG.S[o], d = TG.D[o] * sg; if (s >= s0 && s <= s1 && d >= a && d <= b) TG.MASK[o] |= 1; } }

Object.assign(PROP_EXTRA, {
  // 武嶺觀景台：石砌平台、面向道路的人字形階梯、平台上的石碑亭
  wuling(mb, it, R) {
    const H = 3.6, W = 11.5, zb = -4.4, zf = 3.1, zc = (zb + zf) / 2, hz = (zf - zb) / 2;
    mb.lay(PL.SLATE).col(0.6, 0.6, 0.63, 1); mb.box(0, H / 2 - 5, zc, W, H / 2 + 5, hz, 3); mb.lay(PL.CONC).col(0.66, 0.63, 0.6, 1); mb.box(0, H + 0.03, zc, W - 0.05, 0.05, hz - 0.05, 3);
    mb.col(0.8, 0.79, 0.77, 1); for (const sx of [-1, 1]) { mb.box(sx * (W - 0.2), H + 0.14, zc, 0.26, 0.1, hz + 0.05, 2); mb.box(sx * (W + 1.7) / 2, H + 0.14, zf - 0.2, (W - 1.7) / 2, 0.1, 0.26, 2); } mb.box(0, H + 0.14, zb + 0.2, W, 0.1, 0.26, 2);
    const yr = H + 0.24, B = [[-1.7, yr, zf - 0.2], [-W + 0.2, yr, zf - 0.2], [-W + 0.2, yr, zb + 0.2], [W - 0.2, yr, zb + 0.2], [W - 0.2, yr, zf - 0.2], [1.7, yr, zf - 0.2]]; let pts = []; for (let k = 0; k < 5; k++) { const a = B[k], b = B[k + 1], q = lineP(a, b, Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[2] - a[2]) / 1.9))); pts = pts.concat(k ? q.slice(1) : q); } hhRail(mb, pts);
    // 階梯
    const N = 15, x0 = 8.9, x1 = 1.7, z = zf + 0.95; mb.lay(PL.CONC).col(0.7, 0.69, 0.67, 1); mb.box(0, -1.2, z, 9.6, 1.24, 1.05, 3);
    for (const sx of [-1, 1]) { for (let k = 0; k < N; k++) { const x = lerp(x0, x1, (k + 0.5) / N); mb.lay(PL.CONC).col(0.72, 0.71, 0.69, 1); mb.box(sx * x, (k + 1) * H / N - 0.05, z, (x0 - x1) / N / 2 + 0.03, 0.06, 0.8); }
      mb.lay(-1).col(0.3, 0.34, 0.36, 0.6); for (const zz of [z - 0.82, z + 0.82]) mb.q4([sx * (x0 + 0.1), -0.12, zz], [sx * x1, H - 0.34, zz], [sx * x1, H + 0.02, zz], [sx * (x0 + 0.1), 0.24, zz]); mb.cyl(sx * 4.4, -0.2, z, 0.11, 0.11, H * 0.6, 8, false); mb.cyl(sx * 1.5, -0.2, z + 0.6, 0.11, 0.11, H + 0.1, 8, false);
      hhRail(mb, lineP([sx * x0, 0.15, z + 0.84], [sx * x1, H + 0.02, z + 0.84], 5), 0.98); }
    mb.lay(PL.CONC).col(0.72, 0.71, 0.69, 1); mb.box(0, H - 0.05, z, x1, 0.1, 0.86); hhRail(mb, lineP([-x1, H + 0.05, z + 0.84], [x1, H + 0.05, z + 0.84], 2), 0.98);
    // 碑亭：粉紅花崗石柱、琉璃瓦頂、白色大理石碑
    const p = -1.5; mb.lay(PL.STONE).col(0.86, 0.84, 0.8, 1); mb.box(0, H + 0.24, p, 2.5, 0.18, 1.3, 2); mb.box(0, H + 0.52, p, 2.1, 0.12, 0.95, 2);
    mb.lay(-1).col(0.8, 0.56, 0.5, 0.6); for (const sx of [-1, 1]) { mb.cyl(sx * 1.55, H + 0.62, p, 0.19, 0.17, 3.2, 14, false); mb.col(0.86, 0.84, 0.8, 1); mb.cyl(sx * 1.55, H + 0.62, p, 0.28, 0.24, 0.2, 14, true); mb.col(0.8, 0.56, 0.5, 0.6); }
    mb.lay(PL.FRIEZE).col(1, 1, 1, 1); mb.box(0, H + 3.98, p, 1.95, 0.2, 0.2, 3); { const m0 = subM(mb, 0, 0, p); roofSwallow(mb, 3.5, 1.3, H + 4.18, 0.85, PL.TILE_O, 0.75, 0.6); mb.m = m0; }
    mb.lay(-1).col(0.93, 0.92, 0.88, 0.6); mb.box(0, H + 1.95, p, 0.74, 1.33, 0.13); mb.lay(PL.HHS).col(1, 1, 1, 0.8); for (const k of [1, -1]) mb.q4([-0.7 * k, H + 0.66, p + 0.14 * k], [0.7 * k, H + 0.66, p + 0.14 * k], [0.7 * k, H + 3.24, p + 0.14 * k], [-0.7 * k, H + 3.24, p + 0.14 * k], ...HHB.tablet);
    mb.lay(-1).col(0.7, 0.72, 0.74, 0.3); mb.cyl(-W + 1, H, zb + 0.8, 0.07, 0.045, 7.4, 8, true); mb.box(-W + 1, H + 7.3, zb + 1.2, 0.14, 0.06, 0.5);
    const m0 = subM(mb, 0, H + 0.1, 0); for (const [x, zz, ry] of [[1.9, 0.9, 2.7], [-1.1, 1.3, 3.3], [-4.6, -3.5, 0.2], [-5.5, -3.4, -0.3], [5.4, -3.5, 0.1], [6.3, -3.3, 0.5], [7.4, 1.4, 3.4], [-8, 1.6, 2.2]]) detail(mb, R, (m, r) => person(m, r, x, zz, ry)); detail(mb, R, (m, r) => { bicycle(m, r, -2, 0.7, 1.45); bicycle(m, r, 3.1, 0.2, 1.7); }); mb.m = m0;
  },
  // 停車場：鋪面、停車格、停放的車
  hhpark(mb, it, R) {
    const [s0, s1, d0, d1, p] = HHPARK[it.q], sg = Math.sign(d0), rows = Math.abs(d1) > 20 ? 2 : 1; roadSlab(mb, s0, s1, d0, d1); const m0 = mb.m;
    for (let r = 0; r < rows; r++) { const b = d1 - sg * (r ? 15 : 0.3), a = b - sg * 5.1; for (let s = s0 + 2; s < s1 - 1; s += 2.7) { mb.m = null; mb.lay(-1).col(0.9, 0.9, 0.88, 1); const A = roadPt(s, a, 0.02), B = roadPt(s, b, 0.02), C = roadPt(s + 0.12, b, 0.02), D = roadPt(s + 0.12, a, 0.02); mb.q4(A, B, C, D);
      if (s + 2.7 < s1 - 1 && R() < p) { const f = roadPt(s + 1.4, (a + b) / 2), t = trackAt(s + 1.4, {}), n = R() < 0.6 ? 1 : -1; mb.m = frameM(f[0], f[1], f[2], t.nx * sg * n, t.nz * sg * n); parkedCar(mb, R, (R() - 0.5) * 0.2, (R() - 0.5) * 0.3, (R() - 0.5) * 0.04); } } }
    mb.m = m0;
  },
  hhlodge(mb, it) { lodge(mb, it.w, it.dp, it.fl, it.o); if (it.sign) { const w = it.o.porch ? 3.4 : 4; signQuad(mb, w, w * 0.2, it.o.porch ? 2.55 : 2.9, PL.HHS, it.sign); } },
  // 松雪樓：四層、雙簷四坡頂，陽台是藍綠色玻璃
  songxue(mb, it, R) {
    const w = 46, d = 15, fh = 3.5, D = [0.66, 0.67, 0.66], T = [0.78, 0.84, 0.86], nb = 12, bw = w / nb, RF = [0.27, 0.29, 0.31];
    mb.lay(PL.SLATE).col(0.62, 0.62, 0.64, 1); mb.box(0, -2.4, -d / 2, w / 2 + 0.3, 3.4, d / 2 + 0.3, 3); mb.lay(PL.CONC).col(...D, 1); mb.box(0, fh * 1.5, -d / 2, w / 2, fh * 1.5, d / 2, 5); mb.box(0, fh * 3.6, -d / 2, w / 2 - 4, fh * 0.9, d / 2 - 2, 5);
    for (let f = 0; f < 4; f++) { const y = f * fh, hi = f === 3, W = hi ? w / 2 - 4 : w / 2, z = hi ? -2 : 0, n = hi ? 9 : nb, b = W * 2 / n;
      for (let k = 0; k < n; k++) { const x = -W + (k + 0.5) * b; for (const s of [0, 1]) { const zz = s ? -d - z : z; mb.lay(-1).col(...T, 1); mb.box(x, y + 1.75, zz, b * 0.36, 1.02, 0.07); mb.col(0.2, 0.27, 0.32, 0.6); mb.box(x, y + 1.75, zz, b * 0.32, 0.92, 0.1); } }
      if (f && !hi) { mb.lay(-1).col(...T, 1); mb.box(0, y + 0.05, 0.75, W, 0.11, 0.85); mb.col(0.36, 0.66, 0.64, 0.6); mb.box(0, y + 0.62, 1.52, W - 0.1, 0.42, 0.03); mb.col(0.8, 0.82, 0.83, 0.3); mb.box(0, y + 1.07, 1.52, W, 0.035, 0.05); mb.lay(PL.CONC).col(...D, 1); for (let k = 0; k <= nb; k += 2) mb.box(-w / 2 + k * bw, y + fh / 2, 0.72, 0.13, fh / 2, 0.8); } }
    { const m0 = subM(mb, 0, 0, -d / 2); roofHip(mb, w, d, fh * 3, 2.4, w / 2 - 6, 1.9, RF); roofHip(mb, w - 8, d - 4, fh * 4.5, 3.2, w / 2 - 9, 1.5, RF); mb.m = m0; }
    // 板岩門廊、直式匾額、廣場
    for (const sx of [-1, 1]) { mb.lay(PL.SLATE).col(0.72, 0.7, 0.68, 1); mb.box(sx * 4.6, 1.7, 5.4, 0.55, 1.9, 0.55, 3); } { const m0 = subM(mb, 0, 0, 3); roofHip(mb, 11, 6, 3.6, 1.2, 3.6, 0.6, RF); mb.m = m0; }
    mb.lay(PL.HHS).col(1, 1, 1, 0.8); mb.q4([6.6, 0.9, 1.8], [7.7, 0.9, 1.8], [7.7, 5, 1.8], [6.6, 5, 1.8], ...HHB.songxue); mb.lay(-1).col(0.5, 0.05, 0.04, 0.6); mb.box(7.15, 2.95, 1.7, 0.62, 2.12, 0.07);
    mb.lay(PL.STONE).col(0.62, 0.47, 0.42, 1); mb.box(0, -0.1, 11, 27, 0.14, 11, 1.5); for (const x of [-20, -14.5, -11.8, 13, 18.6, 21.4]) parkedCar(mb, R, x, 14, R() < 0.5 ? 0 : PI);
  },
  rockwall(mb, it) {
    // 路塹岩壁：一層層的板岩，順著道路彎，頂端長草、接回山坡
    const m0 = mb.m, { s0, s1, sg, H, d0 } = it, Rr = mulberry32(it.seed), n = Math.round((s1 - s0) / 1.25), C = [], back = it.back || 5; mb.m = null;
    for (let i = 0; i <= n; i++) { const f = i / n, s = lerp(s0, s1, f), t = trackAt(s, {}), h = H * smooth(0, 0.16, f) * (1 - smooth(0.84, 1, f)) * (0.62 + 0.62 * vnoise(s / 6.5, it.seed, 77)) + 0.15, row = [];
      const at = (d, y) => [t.x + t.nx * d * sg, y, t.z + t.nz * d * sg], g = d => { const p = at(d, 0); return groundY(p[0], p[2]); };
      for (let j = 0; j <= 7; j++) { const v = j / 7, e = Math.floor(v * 3.2 + vnoise(s / 4, j * 0.3, it.seed) * 1.6) * 0.34; row.push(at(d0 + v * h * 0.2 + (j ? e + (Rr() - 0.5) * 0.45 : 0), t.y - 1.3 + (h + 1.3) * v + (j && j < 7 ? (Rr() - 0.5) * 0.3 : 0))); }
      const dt = d0 + h * 0.2 + 1.2; row.push(at(dt + back * 0.4, Math.max(t.y + h * 0.96, g(dt + back * 0.4) + 0.1))); row.push(at(dt + back * 0.8, Math.max(t.y + h * 0.82, g(dt + back * 0.8) + 0.1))); row.push(at(dt + back, g(dt + back) - 0.8)); C.push({ row, s }); }
    // 逐點的法線、貼圖座標與明暗（凹處較暗）：岩層連續延伸，不會一格一格
    const W = n + 1, P = (i, j) => C[i].row[j], VN = new Float32Array(W * 11 * 3), FN = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < 10; j++) { const q = sg > 0 ? [[i, j], [i + 1, j], [i + 1, j + 1], [i, j + 1]] : [[i + 1, j], [i, j], [i, j + 1], [i + 1, j + 1]], [a, b, c, e] = q.map(k => P(...k)), U = [c[0] - a[0], c[1] - a[1], c[2] - a[2]], V = [e[0] - b[0], e[1] - b[1], e[2] - b[2]], N = [U[1] * V[2] - U[2] * V[1], U[2] * V[0] - U[0] * V[2], U[0] * V[1] - U[1] * V[0]], l = Math.hypot(...N) || 1; N.forEach((x, k) => { N[k] = x / l; for (const [u, v] of q) VN[(u * 11 + v) * 3 + k] += N[k]; }); FN.push([q, N]); }
    for (const [q, N] of FN) {
      const [i, j] = q[0], top = N[1] > 0.66 + 0.2 * vnoise(C[i].s / 1.7, j * 1.3, it.seed + 9); mb.lay(top ? -1 : PL.CLIFF);
      const id = q.map(([u, v]) => { const p = P(u, v), o = (u * 11 + v) * 3, l = Math.hypot(VN[o], VN[o + 1], VN[o + 2]) || 1, s = C[u].s; let dip = 0; if (u && u < n && v && v < 8) { const a = P(u - 1, v), b = P(u + 1, v), c = P(u, v - 1), e = P(u, v + 1); for (let k = 0; k < 3; k++) dip += ((a[k] + b[k] + c[k] + e[k]) / 4 - p[k]) * VN[o + k] / l; }
        const k = (0.74 + 0.3 * vnoise(s / 3.1, p[1] / 1.9, it.seed + 3)) * clamp(1 - dip * 1.5, 0.5, 1.15); if (top) mb.col(0.42 * k, 0.45 * k, 0.23 * k, 1); else mb.col(k, 0.98 * k, 0.95 * k, 1);
        return mb.v(p[0], p[1], p[2], N[0] * 0.5 + VN[o] / l * 0.5, N[1] * 0.5 + VN[o + 1] / l * 0.5, N[2] * 0.5 + VN[o + 2] / l * 0.5, s / 9, (p[1] + s * 0.16) / 5); });
      mb.quad(...id);
    }
    mb.m = m0;
  },
  // 登山口：木牌與步道；pts 是 [s, d] 折線
  trail(mb, it) {
    faceCar(mb, it, () => signPostWood(mb, it.sign)); const m0 = mb.m, tr = {}; mb.m = null; let P = null, acc = 0;
    for (let q = 0; q < it.pts.length - 1; q++) { const [a, c] = it.pts[q], [b, e] = it.pts[q + 1], n = Math.ceil(Math.hypot(b - a, e - c) / 1.2); for (let k = 0; k <= n; k++) { const s = lerp(a, b, k / n), d = lerp(c, e, k / n), ds = b - a, dd = e - c, l = Math.hypot(ds, dd) || 1, t = trackAt(s, tr), E = o => { const ss = -dd / l * o, oo = ds / l * o, x = t.x + t.nx * (d + oo) + t.tx * ss, z = t.z + t.nz * (d + oo) + t.tz * ss; return [x, groundY(x, z) + 0.07, z]; }, L = E(-0.8), Q = E(0.8); if (P) { mb.lay(PL.CONC).col(0.64, 0.59, 0.49, 1); mb.q4(P[0], P[1], Q, L, 0, acc * 0.3, 0.4, ++acc * 0.3); } P = [L, Q]; } }
    mb.m = m0;
  },
  // 刻地名的立石
  namestone(mb, it) { const m0 = mb.m; faceCar(mb, it); mb.lay(PL.SLATE).col(0.8, 0.79, 0.77, 1); mb.box(0, 0.1, 0, 1.5, 0.35, 0.6, 2); mb.lay(-1).col(0.58, 0.57, 0.54, 1); mb.box(0, 1.35, 0, 1.2, 0.98, 0.2); mb.ellipsoid(0, 2.25, 0, 1.2, 0.34, 0.22, 14, 6); mb.lay(PL.HHS).col(1, 1, 1, 1); mb.q4([-1, 0.5, 0.21], [1, 0.5, 0.21], [1, 2.3, 0.21], [-1, 2.3, 0.21], ...it.uv); mb.m = m0; },
  // 武嶺的直式木牌
  woodsign(mb, it) { const m0 = mb.m; faceCar(mb, it); mb.lay(PL.WOOD).col(0.5, 0.62, 0.46, 1); for (const sx of [-1, 1]) mb.box(sx * 0.62, 1.8, 0, 0.09, 1.9, 0.09, 1); mb.box(0, 3.62, 0, 0.9, 0.09, 0.14, 1); mb.box(0, 0.62, 0, 0.6, 0.07, 0.07, 1); mb.lay(PL.HHS).col(1, 1, 1, 1); for (const k of [1, -1]) mb.q4([-0.4 * k, 0.72, 0.05 * k], [0.4 * k, 0.72, 0.05 * k], [0.4 * k, 3.5, 0.05 * k], [-0.4 * k, 3.5, 0.05 * k], ...it.uv); mb.m = m0; }
});
// 立石、木牌往來車方向轉約 35 度，開車時看得到字
function faceCar(mb, it, f) { const m0 = subM(mb, 0, 0, 0, it.d < 0 ? 0.62 : -0.62); if (f) { f(); mb.m = m0; } }
function signPostWood(mb, uv) { mb.lay(PL.WOOD).col(0.72, 0.62, 0.5, 1); for (const sx of [-1, 1]) mb.cyl(sx * 1.75, -0.5, 0, 0.13, 0.12, 3.4, 8, true); mb.box(0, 2.72, 0, 2.1, 0.07, 0.24, 1); mb.box(0, 2.1, -0.02, 1.72, 0.42, 0.06, 1); mb.lay(PL.HHS).col(1, 1, 1, 1); mb.q4([-1.65, 1.76, 0.06], [1.65, 1.76, 0.06], [1.65, 2.45, 0.06], [-1.65, 2.45, 0.06], ...uv); }

// 合歡山路線的地標規劃（由 planProps 呼叫）
function planHehuan(add, tr) {
  const Y = s => trackAt(s, tr).y, put = (type, s, d, o = {}) => add(type, s, d, Object.assign({ r: 0, flat: false, y: Y(s) - 0.06 }, o)), gnd = (s, d) => { const t = trackAt(s, tr); return groundY(t.x + t.nx * d, t.z + t.nz * d); };
  const dark = [0.27, 0.3, 0.3], green = [0.2, 0.33, 0.27], brown = [0.36, 0.25, 0.18];
  HHPARK.forEach(([s0, s1, d0, d1], q) => { flattenStrip(s0, s1, d0, d1, -0.36); put('hhpark', (s0 + s1) / 2, (d0 + d1) / 2, { q, seed: 40 + q }); });
  // 昆陽：停車場後方的公廁與立石
  add('hhlodge', 1722, 38, { r: 9, pave: 1, y: Y(1722) - 0.1, w: 15, dp: 6.5, fl: 1, o: { wall: [0.82, 0.78, 0.7], roof: green, win: 0.2 } }); put('namestone', 1694, 9.4, { uv: HHB.kunyang, y: gnd(1694, 9.4) });
  // 合歡主峰登山口
  put('trail', 3026, 9.6, { y: gnd(3026, 9.6), sign: HHB.main, pts: [[3026, 9], [3046, 17], [3078, 27], [3118, 36], [3166, 50], [3214, 70], [3250, 92]] }); maskStrip(3004, 3040, 6, 20);
  // 武嶺：觀景台在右、停車場在左，停車場後面是岩壁
  put('wuling', 3786, -12.2, { r: 13 }); put('woodsign', 3781, 8.6, { uv: HHB.wuling, y: gnd(3781, 8.6) }); add('hhlodge', 3846, -27, { r: 8, pave: 1, y: Y(3846) - 1.3, w: 11, dp: 5, fl: 1, o: { wall: [0.72, 0.7, 0.66], roof: [0.5, 0.17, 0.13], win: 0.18 } });
  const wall = (s0, s1, sg, H, d0, back) => { put('rockwall', (s0 + s1) / 2, sg * d0, { s0, s1, sg, H, d0, back, seed: s0 | 0 }); maskStrip(s0 - 1, s1 + 1, sg * (d0 - 1), sg * (d0 + H * 0.2 + (back || 5) + 1)); };
  wall(3706, 3782, 1, 5.2, 16.2);
  // 松雪樓、遊客中心
  { const y = gnd(5104, -187) - 2.2; add('pad', 5104, -174, { r: 15, y: y - 0.3 }); add('songxue', 5104, -187, { r: 24, y: y - 0.1 }); }
  add('hhlodge', 5150, 21, { r: 13, pave: 1, y: Y(5150) + 0.15, w: 27, dp: 11, fl: 2, sign: HHB.visitor, o: { wall: [0.7, 0.66, 0.6], roof: dark, win: 0.38, porch: 6 } });
  // 石門山登山口、克難關
  put('trail', 5562, -9.6, { y: gnd(5562, -9.6), sign: HHB.shimen, pts: [[5562, -9], [5578, -15], [5606, -19], [5640, -22], [5690, -28]] }); maskStrip(5540, 5576, -6, -18);
  wall(6424, 6468, -1, 8.5, 8.2, 4); wall(6462, 6506, 1, 9.5, 8.2, 5);
  // 合歡山管理站、小風口
  add('hhlodge', 8690, 24, { r: 15, pave: 1, y: Y(8690) + 0.5, w: 31, dp: 12, fl: 2, sign: HHB.hq, o: { wall: [0.74, 0.7, 0.62], roof: brown, win: 0.36, porch: 6 } }); put('namestone', 8860, -10, { uv: HHB.xfk, y: gnd(8860, -10) }); maskStrip(8850, 8867, -7, -14);
  // 其他路塹：山坡陡的地方零星露出岩壁
  const Rw = mulberry32(3275), busy = (a, b, sg) => HHPARK.some(p => Math.sign(p[2]) === sg && b > p[0] - 12 && a < p[1] + 12) || PROPS.plan.some(p => Math.sign(p.d) === sg && Math.abs(p.d) < 45 && p.type !== 'pad' && (p.s0 ? b > p.s0 - 30 && a < p.s1 + 30 : b > p.s - 26 && a < p.s + 26)); let last = [0, 0];
  for (let s = 240; s < 8600; s += 20) for (const sg of [1, -1]) { const q = Rw(), L = 20 + Rw() * 30, h = Rw(), t = trackAt(s, tr), d = t.hw + 9, k = sg > 0 ? 0 : 1; let up = 1e9; for (const ds of [0, L / 2, L]) up = Math.min(up, gnd(s + ds, sg * d) - trackAt(s + ds, tr).y); if (up < 1.7 || q > 0.45 || s - last[k] < 110 || busy(s, s + L, sg)) continue; wall(s, s + L, sg, Math.min(5.5, up * 0.9 + 0.8 + h * 1.4), t.hw + 3.3, 4.5); last[k] = s + L; }
}
const hehuanSigns = () => { const B = (s, k) => [s, PL.BROWN3, cellUV(k, 2, 4), 2.4, 1.2], H = (s, uv, w, h) => [s, PL.HHS, uv, w, h]; return [H(210, HHB.shield, 0.9, 0.9), H(420, HHB.forest, 2.7, 1.7), B(1600, 0), H(2240, HHB.shield, 0.9, 0.9), B(2940, 1), B(3600, 2), [3940, PL.WARN2, [0, 0.26, 0.5, 0.74], 1.05, 1.05], H(4080, HHB.dir, 2.7, 1.7), H(4640, HHB.shield, 0.9, 0.9), B(5020, 3), B(5330, 4), B(5490, 5), B(6380, 6), [6700, PL.WARN2, [0, 0.26, 0.5, 0.74], 1.05, 1.05], H(7240, HHB.shield, 0.9, 0.9), B(8560, 7)]; };
