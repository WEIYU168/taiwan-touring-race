// ───────────────────────── 房車車身曲面與零件 ─────────────────────────
// 車身是一張連續曲面 S(a, v)：
//   a＝沿車身平面輪廓的弧長（0＝車頭中央 → A＝車尾中央，左右對稱）
//   v＝斷面：0..1 由車底到葉子板頂緣，1..2 再往中線收攏成引擎蓋／行李箱
// 水箱罩、燈組、進氣口、排氣管…都用同一個曲面函數定位，所以會貼齊車身。車窗、輪拱與開口由著色器依 (a, 高度) 精確裁切。
const crv = (a, b, c, d, u) => 0.5 * (2 * b + (c - a) * u + (2 * a - 5 * b + 4 * c - d) * u * u + (3 * b - a - 3 * c + d) * u * u * u);
function monoCurve(K) { // 單調三次內插（不會過衝）
  K = K.slice().sort((p, q) => p[0] - q[0]); const n = K.length, d = [], m = [];
  for (let i = 0; i < n - 1; i++) d.push((K[i + 1][1] - K[i][1]) / (K[i + 1][0] - K[i][0]));
  m.push(d[0]); for (let i = 1; i < n - 1; i++) m.push(d[i - 1] * d[i] <= 0 ? 0 : 2 * d[i - 1] * d[i] / (d[i - 1] + d[i])); m.push(d[n - 2]);
  return x => {
    if (x <= K[0][0]) return K[0][1]; if (x >= K[n - 1][0]) return K[n - 1][1];
    let i = 0; while (x > K[i + 1][0]) i++; const h = K[i + 1][0] - K[i][0], t = (x - K[i][0]) / h, t2 = t * t, t3 = t2 * t;
    return (2 * t3 - 3 * t2 + 1) * K[i][1] + (t3 - 2 * t2 + t) * h * m[i] + (3 * t2 - 2 * t3) * K[i + 1][1] + (t3 - t2) * h * m[i + 1];
  };
}
// 平面輪廓（x, z）：車頭 → 前角 → 側面 → 後角 → 車尾
const CAR_PLAN = [[0, 2.28], [0.22, 2.272], [0.43, 2.243], [0.61, 2.176], [0.745, 2.05], [0.83, 1.865], [0.874, 1.64], [0.894, 1.36], [0.905, 1.0], [0.911, 0.55], [0.913, 0.1], [0.913, -0.4], [0.911, -0.9], [0.904, -1.32], [0.89, -1.66], [0.856, -1.92], [0.778, -2.1], [0.63, -2.203], [0.42, -2.248], [0.2, -2.261], [0, -2.265]];
// 斷面控制點 [外偏, 高度]：車底 → 頂緣
const CAR_FRONT = [[-0.42, 0.165], [-0.075, 0.135], [-0.014, 0.146], [0, 0.185], [-0.012, 0.27], [-0.014, 0.36], [-0.003, 0.45], [-0.009, 0.53], [-0.028, 0.6], [-0.06, 0.66], [-0.108, 0.706], [-0.18, 0.738]];
const CAR_REAR = [[-0.42, 0.235], [-0.09, 0.238], [-0.03, 0.256], [-0.004, 0.3], [0, 0.38], [-0.003, 0.47], [-0.022, 0.555], [-0.058, 0.63], [-0.068, 0.74], [-0.055, 0.855], [-0.036, 0.945], [-0.105, 0.976]];
const CAR_TOPY = [[-2.2, 0.955], [-1.8, 0.984], [-1.36, 0.984], [-0.8, 0.966], [0, 0.95], [0.6, 0.94], [0.9, 0.922], [1.2, 0.884], [1.5, 0.838], [1.8, 0.784], [2, 0.744], [2.15, 0.712]];
const CAR_CREASE = [[-2.2, 0.8], [-1.5, 0.766], [0, 0.724], [1, 0.7], [1.7, 0.655], [2.1, 0.62]];
const CAR_DECK = [[-2.17, 0.978], [-2, 0.996], [-1.8, 1.0], [-1.5, 0.998], [0.6, 0.952], [0.9, 0.945], [1.1, 0.925], [1.4, 0.888], [1.7, 0.842], [1.95, 0.788], [2.1, 0.738]];

function carSurface(sp) {
  const D = sp.dsg, zw = D.zw || CARGEO.zw, zfr = D.zf || 2.28, zrr = D.zr || 2.265, waist = D.waist === undefined ? 0.014 : D.waist;
  // 基準車長 ↔ 本車款（軸距、前後懸各自伸縮）
  const fwd = z => z > 1.36 ? zw + (z - 1.36) * (zfr - zw) / 0.92 : z < -1.36 ? -zw + (z + 1.36) * (zrr - zw) / 0.905 : z * zw / 1.36;
  const inv = z => z > zw ? 1.36 + (z - zw) * 0.92 / (zfr - zw) : z < -zw ? -1.36 + (z + zw) * 0.905 / (zrr - zw) : z * 1.36 / zw;
  const plan = CAR_PLAN.map(([x, z]) => [x * (D.wid || 1) - waist * Math.exp(-((z / 0.75) ** 2)), fwd(z) - (D.nose || 0) * smooth(1.6, 2.1, z) * (x / 0.83) ** 2 + (D.tail || 0) * smooth(1.6, 2.1, -z) * (x / 0.83) ** 2]), np = plan.length, X = [], Z = [], L = [0];
  const pp = i => i < 0 ? [-plan[-i][0], plan[-i][1]] : i >= np ? [-plan[2 * np - 2 - i][0], plan[2 * np - 2 - i][1]] : plan[i];
  for (let i = 0; i < np - 1; i++) for (let k = 0; k < 20; k++) { const a = pp(i - 1), b = pp(i), c = pp(i + 1), d = pp(i + 2), u = k / 20; X.push(crv(a[0], b[0], c[0], d[0], u)); Z.push(crv(a[1], b[1], c[1], d[1], u)); }
  X.push(0); Z.push(plan[np - 1][1]);
  for (let i = 1; i < X.length; i++) L.push(L[i - 1] + Math.hypot(X[i] - X[i - 1], Z[i] - Z[i - 1]));
  const N = X.length, A = L[N - 1], nm = [];
  for (let i = 0; i < N; i++) { const tx = i === 0 ? 1 : i === N - 1 ? -1 : X[i + 1] - X[i - 1], tz = i === 0 || i === N - 1 ? 0 : Z[i + 1] - Z[i - 1], l = Math.hypot(tx, tz); nm.push([-tz / l, tx / l]); }
  const segOf = a => { let lo = 0, hi = N - 1; while (hi - lo > 1) { const m = (lo + hi) >> 1; if (L[m] <= a) lo = m; else hi = m; } return lo; };
  const out = a => { a = clamp(a, 0, A); const lo = segOf(a), hi = lo + 1, u = (a - L[lo]) / (L[hi] - L[lo]); const nx = lerp(nm[lo][0], nm[hi][0], u), nz = lerp(nm[lo][1], nm[hi][1], u), l = Math.hypot(nx, nz); return [lerp(X[lo], X[hi], u), lerp(Z[lo], Z[hi], u), nx / l, nz / l]; };
  const cT = monoCurve(D.top || CAR_TOPY), cC = monoCurve(D.crease || CAR_CREASE), cD = monoCurve(D.deck || CAR_DECK), yT = z => cT(inv(z)), yC = z => cC(inv(z)), yD = z => cD(inv(z)), ys = D.sill || 0.15, lip = D.lip || 0, fit = (P, yE) => P.map(([o, y]) => [o, y + (yE - P[11][1]) * smooth(0.42, P[11][1], y)]), F = fit(D.front || CAR_FRONT, cD(inv(zfr - 0.18)) - 0.002), R = fit(D.rear || CAR_REAR, cD(inv(0.105 - zrr)) - 0.002 + lip), fl = D.flare === undefined ? 0.03 : D.flare, dome = D.dome === undefined ? 0.013 : D.dome, hip = D.hip === undefined ? 0.02 : D.hip;
  const side = z => { const t = yT(z), c = yC(z); return [[-0.42, ys + 0.02], [-0.1, ys], [-0.03, ys + 0.012], [-0.02, ys + 0.06], [-0.043, lerp(ys, c, 0.36)], [-0.04, lerp(ys, c, 0.62)], [-0.007, c - 0.04], [0.002, c], [-0.015, lerp(c, t, 0.38)], [-0.037, lerp(c, t, 0.72)], [-0.068, t - 0.018], [-0.115, t]]; };
  const cache = new Map();
  const prof = a => { const key = Math.round(a * 5000); let r = cache.get(key); if (r) return r; const o = out(a), wf = smooth(0.3, 0.92, o[3]), wr = smooth(0.3, 0.92, -o[3]), ws = 1 - wf - wr, S = side(o[1]), C = []; for (let j = 0; j < 12; j++) C.push([S[j][0] * ws + F[j][0] * wf + R[j][0] * wr, S[j][1] * ws + F[j][1] * wf + R[j][1] * wr]); r = { o, C, ws, wr }; cache.set(key, r); return r; };
  const at = (a, v) => {
    const { o, C, ws, wr } = prof(a), f = Math.min(1, v) * 11, k = Math.min(10, Math.floor(f)), u = f - k, p0 = C[Math.max(0, k - 1)], p1 = C[k], p2 = C[k + 1], p3 = C[Math.min(11, k + 2)];
    let off = crv(p0[0], p1[0], p2[0], p3[0], u); const y = crv(p0[1], p1[1], p2[1], p3[1], u);
    const dz = Math.abs(o[1]) - zw, dk = dz > 0 ? dz * 0.55 : dz; let ex = 0;
    if (Math.abs(dk) < 0.62) ex = fl * (dz > 0 ? 1 - (1 - ws) * smooth(0.36, 0.62, dz) : ws) * (1 - smooth(0.38, 0.62, Math.hypot(dk, (y - CARGEO.wr) * (y < CARGEO.wr ? 0.6 : 1)))); // 輪拱外擴
    if (ws > 0 && y > 0.5) ex += hip * Math.exp(-(((o[1] + zw) / 0.62) ** 2)) * smooth(0.5, 0.82, y) * ws; // 後葉子板隆起
    off += ex;
    let x = o[0] + o[2] * off, z = o[1] + o[3] * off;
    if (v <= 1) return [x, y, z];
    const q = v - 1, xq = x * (1 - q), w = smooth(0, 0.25, x), zi = inv(z), x0 = lerp(0.52, 0.34, sat((zi - 0.9) / 1.2));
    const L = lip * smooth(-1.94, -2.14, zi); let h = lerp(y - lip * wr, yD(z), Math.sin(q * PI / 2) * w) + (z < 0 ? Math.max(L * smooth(0, 0.35, q), lerp(lip * wr, L, smooth(0, 0.2, q)) * wr) : 0);
    if (z > 0) h += dome * smooth(x0 + 0.045, x0 - 0.045, xq) * smooth(2.09, 1.8, zi) * w;
    return [xq, h, z];
  };
  const nrm = (a, v) => { const e = 0.004, p = at(Math.max(0, a - e), v), q = at(Math.min(A, a + e), v), r = at(a, Math.max(0, v - e)), s = at(a, Math.min(2, v + e)); const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = s[0] - r[0], by = s[1] - r[1], bz = s[2] - r[2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz); if (l < 1e-10) return [0, S0.flip || 1, 0]; return [nx / l, ny / l, nz / l]; };
  if (nrm(A / 2, 0.55)[0] < 0) { const f = nrm; S0.flip = -1; } else S0.flip = 1;
  const sgn = S0.flip, nr = (a, v) => { const n = nrm(a, v); return [n[0] * sgn, n[1] * sgn, n[2] * sgn]; };
  const vOfY = (a, y) => { const { C } = prof(a); let lo = 0.12, hi = 1; for (let i = 0; i < 18; i++) { const m = (lo + hi) / 2, f = m * 11, k = Math.min(10, Math.floor(f)); if (crv(C[Math.max(0, k - 1)][1], C[k][1], C[k + 1][1], C[Math.min(11, k + 2)][1], f - k) < y) lo = m; else hi = m; } return (lo + hi) / 2; }; // 只算高度，不必算整個表面點
  // (a, 高度) → 表面點；a<0 或 a>A 為鏡射側；flip＝右側
  const pt = (a, y, off = 0, flip = 1) => { let m = flip; if (a < 0) { a = -a; m = -m; } else if (a > A) { a = 2 * A - a; m = -m; } const v = vOfY(a, y), p = at(a, v), n = nr(a, v); return { p: [(p[0] + n[0] * off) * m, p[1] + n[1] * off, p[2] + n[2] * off], n: [n[0] * m, n[1], n[2]] }; };
  const aOfZ = z => { let lo = 0.6, hi = A - 0.6; for (let i = 0; i < 22; i++) { const m = (lo + hi) / 2, k = segOf(m); if (lerp(Z[k], Z[k + 1], (m - L[k]) / (L[k + 1] - L[k])) > z) lo = m; else hi = m; } return (lo + hi) / 2; };
  const edge = z => { const p = at(aOfZ(z), 1); return [p[0], p[1]]; }; // 葉子板頂緣（車艙底邊）
  return { sp, D, A, at, nr, pt, out, aOfZ, edge, yT, yD, fwd, inv, zw, zf: zfr, zr: zrr };
}
const S0 = { flip: 1 };

// 車艙：roof＝側視屋頂線 [z, y]（擋風玻璃底 → 車頂 → 後窗底）
function carCabin(S) {
  const D = S.D, sp = S.sp, K = D.roof, z = [], y = [], n = K.length;
  for (let i = 0; i < n - 1; i++) for (let k = 0; k < 16; k++) { const a = K[Math.max(0, i - 1)], b = K[i], c = K[i + 1], d = K[Math.min(n - 1, i + 2)], u = k / 16; z.push(crv(a[0], b[0], c[0], d[0], u)); y.push(crv(a[1], b[1], c[1], d[1], u)); }
  z.push(K[n - 1][0]); y.push(K[n - 1][1]);
  const L = [0]; for (let i = 1; i < z.length; i++) L.push(L[i - 1] + Math.hypot(z[i] - z[i - 1], y[i] - y[i - 1]));
  const LL = L[L.length - 1], line = t => { const l = clamp(t, 0, 1) * LL; let i = 0; while (i < L.length - 2 && L[i + 1] < l) i++; const u = (l - L[i]) / (L[i + 1] - L[i]); return [lerp(z[i], z[i + 1], u), lerp(y[i], y[i + 1], u)]; };
  const Hm = Math.max(...y), rail = D.rail || 0.6, bow = monoCurve([[sp.cabR, -0.09], [sp.roofR, -0.045], [(sp.roofF + sp.roofR) / 2, 0], [sp.roofF, 0.07], [sp.cabF, 0.16]]);
  // t：0..1 沿屋頂線；c：0..1 側窗面、1..2 轉角、2..3 頂面
  const rows = new Map(), row = t => { // 同一個斷面會用到上百次，只算一次
    let r = rows.get(t); if (r) return r;
    const [zs, yR] = line(t), e = S.edge(zs), yb = e[1] - 0.006, wb = e[0] + 0.004, Hx = Hm - yb, H = Math.max(0, yR - yb), kH = sat(H / 0.3);
    const sx = yy => { const q = (yy - yb) / Hx; return lerp(wb, rail, q) + 0.05 * q * (1 - q); }, cr = lerp(0.012, 0.036, kH);
    rows.set(t, r = { zs, yR, yb, sx, cr, yr: Math.max(yb, yR - cr - 0.05 * 0.75), xr: sx(yR - cr), bw: bow(zs), sH: sat(H / 0.03) }); return r;
  };
  const at = (t, c) => {
    const { zs, yR, yb, sx, cr, yr, xr, bw, sH } = row(t), rc = 0.05, ty = x => yR - cr * (x / xr) * (x / xr);
    let x, yy, hb, hp = -1, q;
    if (c <= 1) { yy = lerp(yb, yr, c); x = sx(yy); hb = yy - yb; hp = yr - yy; q = 1.5; }
    else if (c <= 2) { const u = c - 1, p0 = [sx(yr), yr], p1 = [xr - 0.004, ty(xr) - 0.002], p2 = [xr - rc * 1.15, ty(xr - rc * 1.15)]; x = lerp(lerp(p0[0], p1[0], u), lerp(p1[0], p2[0], u), u); yy = lerp(lerp(p0[1], p1[1], u), lerp(p1[1], p2[1], u), u); q = lerp(1.2, 1 - rc * 1.15 / xr, Math.min(1, u * 1.5)); hb = yy - yb; }
    else { const u = c - 2; x = (xr - rc * 1.15) * (1 - u); yy = ty(x); q = x / xr; hb = yy - yb; }
    const bx = Math.min(1, x / xr), zz = zs + bw * (1 - bx * bx) * sH;
    return { p: [x, yy, zz], e: [hb, hp, q, zs] };
  };
  const nr = (t, c) => { const e = 0.004, p = at(Math.max(0, t - e), c).p, q = at(Math.min(1, t + e), c).p, r = at(t, Math.max(0, c - e * 4)).p, s = at(t, Math.min(3, c + e * 4)).p; const ax = q[0] - p[0], ay = q[1] - p[1], az = q[2] - p[2], bx = s[0] - r[0], by = s[1] - r[1], bz = s[2] - r[2]; let nx = ay * bz - az * by, ny = az * bx - ax * bz, nz = ax * by - ay * bx; const l = Math.hypot(nx, ny, nz) || 1; return [nx / l, ny / l, nz / l]; };
  const m = nr(0.5, 2.9), sg = m[1] < 0 ? -1 : 1;
  const tOfZ = zz => { let lo = 0, hi = 1; for (let i = 0; i < 20; i++) { const k = (lo + hi) / 2; if (line(k)[0] > zz) lo = k; else hi = k; } return (lo + hi) / 2; };
  return { at, nr: (t, c) => { const k = nr(t, c); return [k[0] * sg, k[1] * sg, k[2] * sg]; }, line, tOfZ, top: Hm };
}

// 車身網格（下半身＋車艙），左右鏡射；lod＝0 精細、1 粗略（遠車與陰影）
function buildCarBody(S, C, lod) {
  // lod：0 近看、2 十公尺外、1 遠處與影子
  const NA = [140, 46, 84][lod], VS = [], sp = S.sp; { const n1 = [32, 11, 20][lod], n2 = [14, 4, 8][lod]; for (let j = 0; j <= n1; j++) VS.push(0.04 + 0.96 * j / n1); for (let j = 1; j <= n2; j++) VS.push(1 + j / n2); }
  const NU = [64, 22, 40][lod], CS = lod === 1 ? [0, 0.5, 1, 1.5, 2, 2.5, 3] : lod === 2 ? [0, 0.2, 0.45, 0.7, 1, 1.35, 1.7, 2, 2.2, 2.45, 2.7, 3] : [0, 0.12, 0.25, 0.4, 0.55, 0.7, 0.85, 1, 1.2, 1.4, 1.6, 1.8, 2, 2.12, 2.25, 2.4, 2.55, 2.7, 2.85, 3];
  const V = VS.length, M = CS.length, nl = (NA + 1) * V, half = nl + (NU + 1) * M, nv = half * 2, pos = new Float64Array(nv * 3), nrm = new Float64Array(nv * 3), uv = new Float32Array(nv * 3), ext = new Float32Array(nv * 4);
  let o = 0;
  const put = (p, n, mid) => { if (mid) { n[0] = 0; const l = Math.hypot(n[1], n[2]) || 1; n[1] /= l; n[2] /= l; } pos[o * 3] = p[0]; pos[o * 3 + 1] = p[1]; pos[o * 3 + 2] = p[2]; nrm[o * 3] = n[0]; nrm[o * 3 + 1] = n[1]; nrm[o * 3 + 2] = n[2]; };
  for (let i = 0; i <= NA; i++) for (const v of VS) { const a = S.A * i / NA; put(S.at(a, v), S.nr(a, v), i === 0 || i === NA || v >= 1.999); uv[o * 3] = a; uv[o * 3 + 1] = v; o++; }
  for (let i = 0; i <= NU; i++) for (const c of CS) { const t = i / NU, g = C.at(t, c); put(g.p, C.nr(t, c), c >= 2.999); uv[o * 3 + 2] = 1; ext.set(g.e, o * 4); o++; }
  for (let k = 0, q = half * 3; k < half * 3; k += 3, q += 3) { pos[q] = -pos[k]; pos[q + 1] = pos[k + 1]; pos[q + 2] = pos[k + 2]; nrm[q] = -nrm[k]; nrm[q + 1] = nrm[k + 1]; nrm[q + 2] = nrm[k + 2]; } // 另一側鏡射
  uv.copyWithin(half * 3, 0, half * 3); ext.copyWithin(half * 4, 0, half * 4);
  const idx = new Uint16Array((NA * (V - 1) + NU * (M - 1)) * 12); let ni = 0;
  const tri = (i, j, k) => { i *= 3; j *= 3; k *= 3; const ux = pos[j] - pos[i], uy = pos[j + 1] - pos[i + 1], uz = pos[j + 2] - pos[i + 2], vx = pos[k] - pos[i], vy = pos[k + 1] - pos[i + 1], vz = pos[k + 2] - pos[i + 2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    if (Math.hypot(nx, ny, nz) < 1e-9) return; const s = nx * (nrm[i] + nrm[j] + nrm[k]) + ny * (nrm[i + 1] + nrm[j + 1] + nrm[k + 1]) + nz * (nrm[i + 2] + nrm[j + 2] + nrm[k + 2]);
    idx[ni] = i / 3; idx[ni + 1] = (s >= 0 ? j : k) / 3; idx[ni + 2] = (s >= 0 ? k : j) / 3; ni += 3; };
  const cell = (a, w) => { tri(a, a + w, a + w + 1); tri(a, a + w + 1, a + 1); };
  for (const b of [0, half]) for (let i = 0; i < NA; i++) for (let j = 0; j < V - 1; j++) { if (VS[j] >= 0.999 && pos[(i * V + j) * 3 + 2] < sp.cabF - 0.01 && pos[((i + 1) * V + j) * 3 + 2] > sp.cabR + 0.01) continue; cell(b + i * V + j, V); }
  const cab0 = ni; for (const b of [nl, half + nl]) for (let i = 0; i < NU; i++) for (let j = 0; j < M - 1; j++) cell(b + i * M + j, M); // 車室的三角形排在最後：玻璃那一層只要重畫車室
  const m = mkVAO([{ loc: 0, data: new Float32Array(pos), size: 3 }, { loc: 1, data: new Float32Array(nrm), size: 3 }, { loc: 2, data: uv, size: 3 }, { loc: 4, data: ext, size: 4 }], idx.slice(0, ni));
  m.cab0 = cab0; if (lod) m.geo = { p: pos, nv, i: idx, ni }; return m;
}
// 影子專用：車身、尾翼、四個輪子合成一個只有位置的網格，一台車一次畫完
function carShadowMesh(body, wing, zw, wid) {
  const wh = CARM.wheelLow.geo, nv = body.geo.nv + wing.nv + wh.nv * 4, P = new Float32Array(nv * 3), I = new (nv < 65536 ? Uint16Array : Uint32Array)(body.geo.ni + wing.ni + wh.ni * 4); let q = 0, e = 0;
  const tris = g => { for (let i = 0; i < g.ni; i++) I[e++] = g.i[i] + q / 3; };
  for (const g of [body.geo, wing]) { tris(g); P.set(g.p.subarray(0, g.nv * 3), q); q += g.nv * 3; }
  for (const sz of [1, -1]) for (const sx of [1, -1]) { tris(wh); for (let i = 0; i < wh.nv * 3; i += 3, q += 3) { P[q] = sx * (CARGEO.track * wid + wh.p[i]); P[q + 1] = wh.p[i + 1] + CARGEO.wr; P[q + 2] = sz * zw + sx * wh.p[i + 2]; } }
  body.geo = null; return mkVAO([{ loc: 0, data: P, size: 3 }], I);
}

// ── 貼著車身的零件工具 ──
// 四個點組成的面：依提供的法線自動決定正反面
function facet(mb, P, N, U) {
  const ux = P[1][0] - P[0][0], uy = P[1][1] - P[0][1], uz = P[1][2] - P[0][2], vx = P[2][0] - P[0][0], vy = P[2][1] - P[0][1], vz = P[2][2] - P[0][2];
  let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1; nx /= l; ny /= l; nz /= l;
  let s = 0; for (const n of N) s += n[0] * nx + n[1] * ny + n[2] * nz;
  const f = s < 0 ? -1 : 1, id = P.map((p, i) => { let n = N[i] || N[0]; if (Math.abs(n[0]) + Math.abs(n[1]) + Math.abs(n[2]) < 1e-6) n = [nx * f, ny * f, nz * f]; return mb.v(p[0], p[1], p[2], n[0], n[1], n[2], U ? U[i][0] : 0, U ? U[i][1] : 0); });
  if (P.length === 3) { if (s >= 0) mb.tri(id[0], id[1], id[2]); else mb.tri(id[0], id[2], id[1]); }
  else if (s >= 0) mb.quad(id[0], id[1], id[2], id[3]); else mb.quad(id[0], id[3], id[2], id[1]);
}
// 圓角四邊形（a, y）→ 輪廓點；Q = { q: [[a,y]×4], r }
function quadRing(Q, grow = 0, k = 5) {
  const q = Q.q, r = Q.r + grow, P = []; let ar = 0; for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; ar += a[0] * b[1] - b[0] * a[1]; } const sg = ar > 0 ? 1 : -1;
  for (let i = 0; i < 4; i++) { const p = q[(i + 3) % 4], c = q[i], n = q[(i + 1) % 4], a0 = Math.atan2(-(c[0] - p[0]) * sg, (c[1] - p[1]) * sg), a1r = Math.atan2(-(n[0] - c[0]) * sg, (n[1] - c[1]) * sg); let d = a1r - a0; while (d > PI) d -= TAU; while (d < -PI) d += TAU; for (let j = 0; j <= k; j++) { const a = a0 + d * j / k; P.push([c[0] + Math.cos(a) * r, c[1] + Math.sin(a) * r]); } }
  return densePath(P, true);
}
// 長邊加密，零件才會順著車身的弧面走
function densePath(P, closed, step = 0.045) { const O = [], n = P.length; for (let i = 0; i < n; i++) { const a = P[i], b = P[(i + 1) % n]; O.push(a); if (i === n - 1 && !closed) break; const m = Math.floor(Math.hypot(b[0] - a[0], b[1] - a[1]) / step); for (let k = 1; k <= m; k++) O.push([lerp(a[0], b[0], k / (m + 1)), lerp(a[1], b[1], k / (m + 1))]); } return O; }
const midOf = Q => [(Q.q[0][0] + Q.q[1][0] + Q.q[2][0] + Q.q[3][0]) / 4, (Q.q[0][1] + Q.q[1][1] + Q.q[2][1] + Q.q[3][1]) / 4];
// 凹槽：側壁＋底面
function carInset(mb, S, Q, depth, flip, wall, floor, shrink = 0.94) {
  const ring = quadRing(Q, 0.004), c = midOf(Q), n = ring.length, sc = (p, k) => [c[0] + (p[0] - c[0]) * k, c[1] + (p[1] - c[1]) * k], A = ring.map(p => S.pt(p[0], p[1], 0.001, flip)), q = ring.map(p => sc(p, shrink)), B = q.map(p => S.pt(p[0], p[1], -depth, flip)), o = S.pt(c[0], c[1], -depth, flip);
  wall(mb); for (let i = 0; i < n; i++) { const j = (i + 1) % n, m = [o.p[0] - A[i].p[0], o.p[1] - A[i].p[1], o.p[2] - A[i].p[2]]; facet(mb, [A[i].p, A[j].p, B[j].p, B[i].p], [m]); }
  floor(mb); carPatch(mb, S, Q, -depth, flip, 3, shrink);
}
// 貼合車身的曲面片（燈殼玻璃、凹槽底、徽飾）；uv 為 (a, 高度) 公尺
function carPatch(mb, S, Q, off, flip, rings = 3, shrink = 1, grow = 0) {
  const ring = quadRing(Q, grow), c = midOf(Q), n = ring.length, T = [];
  for (let r = 0; r <= rings; r++) for (let i = 0; i < n; i++) { const k = r / rings * shrink, a = c[0] + (ring[i][0] - c[0]) * k, y = c[1] + (ring[i][1] - c[1]) * k, s = S.pt(a, y, off, flip); T.push([s.p, s.n, [a, y]]); if (r === 0) { for (let j = 1; j < n; j++) T.push(T[T.length - 1]); break; } }
  for (let r = 0; r < rings; r++) for (let i = 0; i < n; i++) { const j = (i + 1) % n, a = T[r * n + i], b = T[r * n + j], d = T[(r + 1) * n + j], e = T[(r + 1) * n + i]; if (r === 0) facet(mb, [a[0], d[0], e[0]], [a[1], d[1], e[1]], [a[2], d[2], e[2]]); else facet(mb, [a[0], b[0], d[0], e[0]], [a[1], b[1], d[1], e[1]], [a[2], b[2], d[2], e[2]]); }
}
// 沿 (a, y) 路徑的飾條：寬 w、凸出 h
function carBead(mb, S, path, w, h, off, flip, closed = false) {
  path = densePath(path, closed);
  const n = path.length, seg = closed ? n : n - 1, O = [], I = [], Oi = [], Ii = [], N = [];
  for (let i = 0; i < n; i++) { const p = path[closed ? (i + n - 1) % n : Math.max(0, i - 1)], q = path[closed ? (i + 1) % n : Math.min(n - 1, i + 1)]; let dx = q[0] - p[0], dy = q[1] - p[1]; const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l; const c = path[i], a = [c[0] - dy * w / 2, c[1] + dx * w / 2], b = [c[0] + dy * w / 2, c[1] - dx * w / 2], pa = S.pt(a[0], a[1], off + h, flip), pb = S.pt(b[0], b[1], off + h, flip); O.push(pa.p); I.push(pb.p); N.push(pa.n); Oi.push(S.pt(a[0], a[1], off, flip).p); Ii.push(S.pt(b[0], b[1], off, flip).p); }
  for (let i = 0; i < seg; i++) { const j = (i + 1) % n, u = i / seg, u1 = (i + 1) / seg, up = [O[i][0] - I[i][0], O[i][1] - I[i][1], O[i][2] - I[i][2]], dn = up.map(v => -v); facet(mb, [O[i], O[j], I[j], I[i]], [N[i], N[j], N[j], N[i]], [[u, 1], [u1, 1], [u1, 0], [u, 0]]); if (h > 0.001) { facet(mb, [Oi[i], Oi[j], O[j], O[i]], [up]); facet(mb, [Ii[i], Ii[j], I[j], I[i]], [dn]); } }
}
// 以表面法線為 Z 軸的座標系
function normFrame(s, roll = 0) { const n = s.n; let rx = n[2], rz = -n[0]; const l = Math.hypot(rx, rz) || 1; rx /= l; rz /= l; const ux = n[1] * rz, uy = n[2] * rx - n[0] * rz, uz = -n[1] * rx, c = Math.cos(roll), d = Math.sin(roll); return M4.fromBasis(M4.create(), rx * c + ux * d, uy * d, rz * c + uz * d, ux * c - rx * d, uy * c, uz * c - rz * d, n[0], n[1], n[2], s.p[0], s.p[1], s.p[2]); }
// 圓盤／圓頂（法線 +Z）
function domeZ(mb, r, h, seg = 16, rings = 4) { const b = mb.nv; for (let j = 0; j <= rings; j++) for (let i = 0; i <= seg; i++) { const f = j / rings * PI / 2, a = i / seg * TAU, s = Math.sin(f), c = Math.cos(f); mb.v(Math.cos(a) * r * s, Math.sin(a) * r * s, h * c, Math.cos(a) * s * h / r, Math.sin(a) * s * h / r, c + 1e-3, Math.cos(a) * s, Math.sin(a) * s); } for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = b + j * (seg + 1) + i; mb.quad(a, a + seg + 1, a + seg + 2, a + 1); } }
function ringZ(mb, r0, r1, z0, z1, seg = 20) { for (let i = 0; i < seg; i++) { const a = i / seg * TAU, b = (i + 1) / seg * TAU, P = (t, r, z) => [Math.cos(t) * r, Math.sin(t) * r, z], dr = r1 - r0, dz = z1 - z0, l = Math.hypot(dr, dz), N = t => [-Math.cos(t) * dz / l, -Math.sin(t) * dz / l, dr / l]; const id = [mb.v(...P(a, r0, z0), ...N(a)), mb.v(...P(a, r1, z1), ...N(a)), mb.v(...P(b, r1, z1), ...N(b)), mb.v(...P(b, r0, z0), ...N(b))]; mb.quad(...id); } }

// ── 外觀套件：材質編號放在 uv.z（見 12_car.js 的著色器）
const CM = { HEX: 1, LENS: 2, DRL: 3, TAIL: 4, AMBER: 5, CARBON: 6, CHROME: 7, ACCENT: 8, DECAL: 9, TYRE: 10, RIM: 11, DISC: 12, CALIPER: 13, RIMBLUR: 14, PLATE: 15, SCREEN: 16, CLOTH: 17, COVER: 18, VISOR: 19, PAINT: 20, MIRROR: 21 };
function buildCarKit(S, C) {
  const mb = new MB(16384), gb = new MB(2048), sp = S.sp, D = S.D, A = S.A, yb0 = D.sill || 0.15;
  const black = m => m.lay(-1).col(0.012, 0.012, 0.013, 1), gloss = m => m.lay(-1).col(0.012, 0.012, 0.013, 0.5), chrome = m => m.lay(CM.CHROME).col(0.8, 0.81, 0.83, 1), body = m => m.lay(-1).col(0, 0, 0, 0.1), carbon = m => m.lay(CM.CARBON).col(0.04, 0.04, 0.045, 1);
  const bq = Q => ({ q: Q.q.map(p => [A - p[0], p[1]]), r: Q.r });
  const ringOf = (Q, g) => quadRing(Q, g, 5);
  // ── 車頭：水箱罩
  if (D.gr) {
    carInset(mb, S, D.gr, 0.055, 1, black, m => m.lay(D.grT === 'hex' ? CM.HEX : -1).col(0.02, 0.02, 0.022, 1), 0.96);
    const q = D.gr.q, y0 = q[0][1], y1 = q[2][1], xa = y => lerp(Math.abs(q[0][0]), Math.abs(q[2][0]), sat((y - y0) / (y1 - y0)));
    if (D.grT === 'bars') { const n = 15; for (let k = -n; k <= n; k++) { const x = k / n * (xa(y0) - 0.012); chrome(mb); carBead(mb, S, [[x, y0], [x * 1.05, (y0 + y1) / 2], [x * xa(y1) / xa(y0), y1]], 0.009, 0.022, -0.03, 1); } }
    if (D.grT === 'slats') for (let k = 0; k < 5; k++) { const y = lerp(y0 + 0.012, y1 - 0.012, k / 4), w = xa(y) - 0.004; (k === 2 ? chrome : gloss)(mb); carBead(mb, S, Array.from({ length: 13 }, (_, i) => [lerp(-w, w, i / 12), y]), 0.013, 0.02, -0.032, 1); }
    (D.grF === 'chrome' ? chrome : gloss)(mb); carBead(mb, S, ringOf(D.gr, 0.007), 0.017, 0.009, -0.002, 1, true);
  }
  // 下進氣口、兩側導風口
  if (D.lw) { carInset(mb, S, D.lw, 0.05, 1, black, m => m.lay(CM.HEX).col(0.016, 0.016, 0.018, 1), 0.96); gloss(mb); carBead(mb, S, ringOf(D.lw, 0.004), 0.01, 0.005, -0.001, 1, true); }
  if (D.ik) for (const f of [1, -1]) { carInset(mb, S, D.ik, 0.06, f, black, m => m.lay(CM.HEX).col(0.014, 0.014, 0.016, 1), 0.9); const q = D.ik.q; (sp.wing === 'gt' ? m => m.lay(CM.ACCENT).col(1, 1, 1, 1) : gloss)(mb); carBead(mb, S, [[lerp(q[0][0], q[3][0], 0.1) + 0.006, lerp(q[0][1], q[3][1], 0.1)], [lerp(q[0][0], q[3][0], 0.9) + 0.006, lerp(q[0][1], q[3][1], 0.9)]], 0.012, 0.012, 0, f); gloss(mb); const m = 0.5; carBead(mb, S, [[lerp(q[0][0], q[3][0], m) + 0.02, lerp(q[0][1], q[3][1], m)], [lerp(q[1][0], q[2][0], m) - 0.012, lerp(q[1][1], q[2][1], m)]], 0.012, 0.03, -0.045, f); }
  // 頭燈：燈殼、投射鏡、日行燈、外罩
  for (const f of [1, -1]) {
    const Q = D.hl; carInset(mb, S, Q, 0.06, f, m => m.lay(-1).col(0.02, 0.021, 0.024, 0.5), m => m.lay(-1).col(0.03, 0.032, 0.036, 0.3), 0.93); gloss(mb); carBead(mb, S, ringOf(Q, 0.003), 0.008, 0.003, -0.001, f, true);
    for (const [a, y, r] of D.proj) { const s = S.pt(a, y, -0.05, f); mb.m = normFrame({ p: s.p, n: [s.n[0] * 0.55, 0, 1].map((v, i, w) => v / Math.hypot(w[0], w[1], w[2])) }); mb.lay(CM.CHROME).col(0.55, 0.57, 0.6, 1); ringZ(mb, r * 1.28, r * 1.02, 0.03, 0.006, 22); ringZ(mb, r * 1.36, r * 1.28, 0.022, 0.03, 22); mb.lay(CM.LENS).col(1, 1, 1, 1); domeZ(mb, r, r * 0.62, 20, 5); mb.m = null; }
    for (const P of D.drl) { mb.lay(CM.DRL).col(1, 1, 1, 1); carBead(mb, S, P.p, P.w || 0.011, 0.008, -0.022, f); }
    if (D.ind) { mb.lay(CM.AMBER).col(1, 0.5, 0.05, 1); carBead(mb, S, D.ind, 0.007, 0.004, -0.024, f); }
    gb.lay(CM.COVER).col(1, 1, 1, 1); carPatch(gb, S, Q, 0.001, f, 4, 1, 0.004);
  }
  if (D.bar) { mb.lay(CM.DRL).col(1, 1, 1, 1); const w = D.bar[0]; gloss(mb); carBead(mb, S, Array.from({ length: 41 }, (_, i) => [lerp(-w, w, i / 40), D.bar[1]]), 0.034, 0.002, 0, 1); mb.lay(CM.DRL).col(1, 1, 1, 1); carBead(mb, S, Array.from({ length: 41 }, (_, i) => [lerp(-w + 0.01, w - 0.01, i / 40), D.bar[1]]), 0.012, 0.004, 0.001, 1); }
  // 徽飾：前、後
  const badge = (a, y, r) => { const s = S.pt(a, y, 0.002); mb.m = normFrame(s); chrome(mb); ringZ(mb, r * 1.12, r * 0.98, 0, 0.007, 24); mb.lay(CM.DECAL).col(1, 1, 1, 1); const b = mb.nv; for (const [x, yy] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) mb.v(x * r, yy * r, 0.004, 0, 0, 1, (x + 1) / 2 * 0.09375, 0.90625 + (1 - yy) / 2 * 0.09375); mb.quad(b, b + 1, b + 2, b + 3); mb.m = null; };
  badge(0, D.bdF || 0.69, 0.034); badge(A, D.bdR || 0.79, 0.034);
  // 車尾：車款名稱、車牌框、反光片、排氣管、後擾流
  const mi = CAR_MODELS.indexOf(sp), decal = (b0, y0, w, h, u0, v0, u1, v1, off = 0.0015) => { mb.lay(CM.DECAL).col(1, 1, 1, 1); const n = 8; for (let i = 0; i < n; i++) { const q = k => { const a = b0 + w * (k / n - 0.5), p = S.pt(A + a, y0 - h / 2, off), r = S.pt(A + a, y0 + h / 2, off); return [p, r, lerp(u0, u1, k / n)]; }, L = q(i), M = q(i + 1); facet(mb, [L[0].p, M[0].p, M[1].p, L[1].p], [L[0].n, M[0].n, M[1].n, L[1].n], [[L[2], v1], [M[2], v1], [M[2], v0], [L[2], v0]]); } };
  { const u = (mi % 2) * 0.5, v = 0.25 + (mi / 2 | 0) * 0.0625; decal(D.nmX === undefined ? -0.36 : D.nmX, D.nmY || 0.79, 0.4, 0.05, u, v, u + 0.5, v + 0.0625); }
  const plate = (a, y) => { const s = S.pt(a, y, 0.004), n = s.n; s.n = [0, n[1] * 0.6, n[2] > 0 ? 1 : -1]; mb.m = normFrame(s); gloss(mb); mb.box(0, 0, 0.002, 0.205, 0.07, 0.008); mb.lay(CM.PLATE).col(1, 1, 1, 1); const b = mb.nv; for (const [x, yy, u, v] of [[-1, -1, 0, 1], [1, -1, 1, 1], [1, 1, 1, 0], [-1, 1, 0, 0]]) mb.v(x * 0.19, yy * 0.052, 0.016, 0, 0, 1, u, v); mb.quad(b, b + 1, b + 2, b + 3); mb.m = null; };
  plate(0, D.pf || 0.3); plate(A, D.pr || 0.67);
  { gloss(mb); const y = (D.pr || 0.67) + 0.078; carBead(mb, S, [[A - 0.2, y], [A, y], [A + 0.2, y]], 0.016, 0.02, -0.004, 1); mb.lay(CM.DRL).col(0.5, 0.5, 0.5, 1); carBead(mb, S, [[A - 0.05, y - 0.012], [A + 0.05, y - 0.012]], 0.006, 0.004, 0.01, 1); }
  for (const f of [1, -1]) { mb.lay(CM.TAIL).col(0.5, 0, 0, 1); carBead(mb, S, [[A - 0.77, 0.4], [A - 0.93, 0.404]], 0.018, 0.003, 0, f); }
  if (sp.opt[1]) { const y = (D.pr || 0.67) + 0.105; chrome(mb); carBead(mb, S, [[A - 0.47, y], [A + 0.47, y]], 0.014, 0.007, 0, 1); for (const f of [1, -1]) carBead(mb, S, [[S.aOfZ(S.zw - 0.45), yb0 + 0.105], [S.aOfZ(0.45 - S.zw), yb0 + 0.105]], 0.011, 0.005, 0, f); }
  if (D.ex) for (const f of D.exC ? [1] : [1, -1]) {
    carInset(mb, S, bq(D.ex), 0.09, f, black, black, 0.96); chrome(mb); if (D.exF === 'dark') gloss(mb); carBead(mb, S, ringOf(bq(D.ex), 0.003), 0.013, 0.012, -0.004, f, true);
    for (const [b, r] of D.pipes) { const s = S.pt(A - b, midOf(D.ex)[1], -0.03, f); mb.m = normFrame({ p: s.p, n: [0, 0, -1] }); mb.lay(CM.CHROME).col(0.62, 0.62, 0.65, 1); ringZ(mb, r, r, -0.06, 0.045, 22); ringZ(mb, r, r * 0.86, 0.045, 0.047, 22); mb.lay(-1).col(0.008, 0.008, 0.008, 1); ringZ(mb, r * 0.86, r * 0.84, 0.047, -0.06, 22); const c = mb.nv; mb.v(0, 0, -0.05, 0, 0, 1); for (let i = 0; i <= 18; i++) mb.v(Math.cos(i / 18 * TAU) * r, Math.sin(i / 18 * TAU) * r, -0.05, 0, 0, 1); for (let i = 0; i < 18; i++) mb.tri(c, c + 1 + i, c + 2 + i); mb.m = null; }
  }
  { // 後擾流：斜板與導流鰭片
    const w = D.dfW || 0.56, zf = -(S.zr - 0.445), zr = -(S.zr - 0.05), yf = 0.15, yr = 0.262; carbon(mb); facet(mb, [[-w, yf, zf], [w, yf, zf], [w, yr, zr], [-w, yr, zr]], [[0, -0.95, -0.3]]); const nf = sp.wing === 'gt' ? 7 : 5;
    for (let k = 0; k < nf; k++) { const x = lerp(-w * 0.92, w * 0.92, k / (nf - 1)), t = 0.006; gloss(mb); for (const s of [-1, 1]) facet(mb, [[x + s * t, yf + 0.01, zf + 0.06], [x + s * t, yr, zr], [x + s * t, yr - 0.085, zr - 0.012], [x + s * t, yf - 0.028, zf + 0.1]], [[s, 0, 0]]); facet(mb, [[x - t, yr, zr - 0.001], [x + t, yr, zr - 0.001], [x + t, yr - 0.085, zr - 0.012], [x - t, yr - 0.085, zr - 0.012]], [[0, 0, -1]]); facet(mb, [[x - t, yr - 0.085, zr - 0.012], [x + t, yr - 0.085, zr - 0.012], [x + t, yf - 0.028, zf + 0.1], [x - t, yf - 0.028, zf + 0.1]], [[0, -1, 0]]); }
    if (sp.wing === 'gt') { mb.lay(CM.TAIL).col(1, 0, 0, 1); mb.box(0, 0.235, -(S.zr - 0.03), 0.045, 0.02, 0.008); }
  }
  // 前下巴、側裙：沿車身輪廓
  const blade = (a0, a1, n, y, h, eo, ei, mat, f = 1) => { mat(mb); let pv = null; for (let i = 0; i <= n; i++) { const a = lerp(a0, a1, i / n), aa = Math.abs(a), o = S.out(aa), sx = (a < 0 ? -1 : 1) * f, e = typeof eo === 'function' ? eo(aa) : eo, O = [(o[0] + o[2] * e) * sx, o[1] + o[3] * e], I = [(o[0] - o[2] * ei) * sx, o[1] - o[3] * ei], N = [o[2] * sx, 0, o[3]]; if (pv) { facet(mb, [[pv.O[0], y + h, pv.O[1]], [O[0], y + h, O[1]], [I[0], y + h, I[1]], [pv.I[0], y + h, pv.I[1]]], [[0, 1, 0]]); facet(mb, [[pv.O[0], y - h, pv.O[1]], [O[0], y - h, O[1]], [I[0], y - h, I[1]], [pv.I[0], y - h, pv.I[1]]], [[0, -1, 0]]); facet(mb, [[pv.O[0], y - h, pv.O[1]], [O[0], y - h, O[1]], [O[0], y + h, O[1]], [pv.O[0], y + h, pv.O[1]]], [pv.N, N, N, pv.N]); } pv = { O, I, N }; } };
  const gt = sp.wing === 'gt', a1 = S.aOfZ(S.zw + 0.41), yb = D.sill || 0.15;
  blade(-a1, a1, 52, yb - 0.03, 0.007, a => (gt ? 0.075 : 0.022) * (1 - 0.5 * smooth(0.75, 1.1, a)), 0.35, carbon);
  for (const f of [1, -1]) { blade(S.aOfZ(S.zw - 0.405), S.aOfZ(0.405 - S.zw), 20, gt ? yb - 0.012 : yb + 0.01, gt ? 0.014 : 0.026, gt ? 0.03 : -0.012, 0.12, gt ? carbon : gloss, f);
    if (gt) { for (const y of [0.4, 0.475]) blade(0.88, 1.13, 7, y, 0.004, a => 0.075 * smooth(0.86, 1.0, a) + 0.012, 0.02, carbon, f); } }
  if (gt) { mb.lay(-1).col(0.75, 0.05, 0.03, 0.6); const s = S.pt(0.42, 0.262, 0.03); mb.box(s.p[0], s.p[1], s.p[2], 0.011, 0.02, 0.03); }
  // 車底板與輪艙
  black(mb); mb.box(0, yb + 0.015, (S.zf - S.zr) / 2, 0.5, 0.012, (S.zf + S.zr) / 2 - 0.25); for (const sx of [-1, 1]) mb.box(sx * 0.66, yb + 0.015, 0, 0.2, 0.012, S.zw - 0.42);
  for (const f of [1, -1]) for (const w of [1, -1]) {
    const zw = S.zw * w, RR = 0.402, n = 20, xi = 0.5, xs = (z, y) => Math.abs(S.pt(S.aOfZ(z), clamp(y, yb + 0.02, 0.9), 0).p[0]), P = i => { const a = lerp(-0.42, PI + 0.42, i / n); return [zw + Math.cos(a) * RR, CARGEO.wr + Math.sin(a) * RR, Math.cos(a), Math.sin(a)]; };
    for (let i = 0; i < n; i++) { const p = P(i), q = P(i + 1); black(mb); facet(mb, [[xi * f, p[1], p[0]], [(xs(p[0], p[1]) - 0.004) * f, p[1], p[0]], [(xs(q[0], q[1]) - 0.004) * f, q[1], q[0]], [xi * f, q[1], q[0]]], [[0, -p[3], -p[2]], [0, -p[3], -p[2]], [0, -q[3], -q[2]], [0, -q[3], -q[2]]]); facet(mb, [[xi * f, p[1], p[0]], [xi * f, q[1], q[0]], [xi * f, CARGEO.wr, zw]], [[f, 0, 0]]); }
    // 輪拱飾邊
    const r0 = 0.374, r1 = gt ? 0.412 : D.clad ? 0.424 : 0.392, e = gt ? 0.016 : D.clad ? 0.01 : 0.004, Q = (a, r, o) => { const z = zw + Math.cos(a) * r, y = CARGEO.wr + Math.sin(a) * r; return [(xs(z, y) + o) * f, y, z]; }; (gt || D.clad ? gloss : m => m.lay(CM.PAINT).col(0, 0, 0, 1))(mb);
    const aS = -Math.asin((CARGEO.wr - yb - 0.035) / r0), m = 30; for (let i = 0; i < m; i++) { const a = lerp(aS, PI - aS, i / m), b = lerp(aS, PI - aS, (i + 1) / m), rm = (r0 + r1) / 2, nA = [f * 0.8, Math.sin(a) * 0.6, Math.cos(a) * 0.6], nB = [f * 0.8, Math.sin(b) * 0.6, Math.cos(b) * 0.6]; facet(mb, [Q(a, r0, e), Q(b, r0, e), Q(b, rm, e), Q(a, rm, e)], [[f, 0, 0]]); facet(mb, [Q(a, rm, e), Q(b, rm, e), Q(b, r1, 0), Q(a, r1, 0)], [nA, nB, nB, nA]); facet(mb, [Q(a, r0, e), Q(b, r0, e), Q(b, r0, -0.03), Q(a, r0, -0.03)], [[0, -Math.sin(a), -Math.cos(a)], [0, -Math.sin(b), -Math.cos(b)], [0, -Math.sin(b), -Math.cos(b)], [0, -Math.sin(a), -Math.cos(a)]]); }
  }
  // 門把、後視鏡
  for (const f of [1, -1]) {
    for (const z of [0.1, -0.86]) { const a = S.aOfZ(z), y = S.yT(z) - 0.148; gloss(mb); carBead(mb, S, [[a - 0.108, y], [a + 0.108, y]], 0.034, 0.0015, 0, f); (sp.opt[1] ? chrome : body)(mb); carBead(mb, S, [[a - 0.1, y - 0.001], [a - 0.05, y + 0.003], [a + 0.05, y + 0.004], [a + 0.1, y + 0.002]], 0.02, 0.013, 0.001, f); }
    const zm = sp.cabF - 0.235, ye = S.edge(zm), cx = 0.995, cy = ye[1] + 0.062; gloss(mb); facet(mb, [[ye[0] * f, ye[1] - 0.005, zm + 0.05], [ye[0] * f, ye[1] - 0.005, zm - 0.03], [(cx - 0.07) * f, cy - 0.02, zm - 0.015], [(cx - 0.07) * f, cy - 0.02, zm + 0.03]], [[-f * 0.4, 0.9, 0]]); facet(mb, [[ye[0] * f, ye[1] - 0.03, zm + 0.05], [ye[0] * f, ye[1] - 0.03, zm - 0.03], [(cx - 0.07) * f, cy - 0.045, zm - 0.015], [(cx - 0.07) * f, cy - 0.045, zm + 0.03]], [[f * 0.4, -0.9, 0]]); facet(mb, [[ye[0] * f, ye[1] - 0.03, zm + 0.05], [ye[0] * f, ye[1] - 0.005, zm + 0.05], [(cx - 0.07) * f, cy - 0.02, zm + 0.03], [(cx - 0.07) * f, cy - 0.045, zm + 0.03]], [[0, 0, 1]]);
    const rx = 0.108, ry = 0.066, rz = 0.085, N = 24, J = 7, se = t => { const c = Math.cos(t), s = Math.sin(t); return [Math.sign(c) * Math.pow(Math.abs(c), 0.72), Math.sign(s) * Math.pow(Math.abs(s), 0.72)]; }, V = (i, j) => { const [c, s] = se(i / N * TAU), h = j / J * PI / 2, k = Math.sin(h); return { p: [(cx + c * rx * k) * f, cy + s * ry * k, zm + Math.cos(h) * rz], n: [c * k / rx * f, s * k / ry, Math.cos(h) / rz].map((v, q, w) => v / Math.hypot(w[0], w[1], w[2])), s }; };
    for (let i = 0; i < N; i++) { for (let j = 0; j < J; j++) { const a = V(i, j), b = V(i + 1, j), c = V(i + 1, j + 1), d = V(i, j + 1); (d.s < -0.42 ? gloss : body)(mb); facet(mb, [a.p, b.p, c.p, d.p], [a.n, b.n, c.n, d.n]); } const a = V(i, J), b = V(i + 1, J); (a.s < -0.42 ? gloss : body)(mb); const a2 = [a.p[0], a.p[1], zm - 0.03], b2 = [b.p[0], b.p[1], zm - 0.03]; facet(mb, [a.p, b.p, b2, a2], [a.n, b.n, b.n, a.n]); gloss(mb); const ce = [cx * f, cy, zm - 0.024], a3 = [lerp(ce[0], a2[0], 0.9), lerp(ce[1], a2[1], 0.9), zm - 0.024], b3 = [lerp(ce[0], b2[0], 0.9), lerp(ce[1], b2[1], 0.9), zm - 0.024]; facet(mb, [a2, b2, b3, a3], [[0, 0, -1]]); mb.lay(CM.MIRROR).col(0.5, 0.52, 0.55, 1); facet(mb, [ce, a3, b3], [[f * 0.12, 0, -1]], [[0.5, 0.5], ...[a3, b3].map(q => [0.5 - (q[0] - ce[0]) / rx / 2, 0.5 + (q[1] - ce[1]) / ry / 2])]); }
    mb.lay(CM.AMBER).col(1, 0.5, 0.05, 1); facet(mb, [[(cx + rx * 0.9) * f, cy - 0.008, zm + 0.038], [(cx + rx * 0.99) * f, cy - 0.008, zm - 0.006], [(cx + rx * 0.99) * f, cy + 0.004, zm - 0.006], [(cx + rx * 0.9) * f, cy + 0.004, zm + 0.038]], [[f * 0.8, 0, 0.6]]);
  }
  // 雨刷（貼著擋風玻璃）、鯊魚鰭天線
  const onGlass = (zs, x, off) => { const t = C.tOfZ(zs); let lo = 2, hi = 3; for (let i = 0; i < 14; i++) { const m = (lo + hi) / 2; if (C.at(t, m).p[0] > Math.abs(x)) lo = m; else hi = m; } const g = C.at(t, lo), n = C.nr(t, lo), s = x < 0 ? -1 : 1; return [(g.p[0] + n[0] * off) * s, g.p[1] + n[1] * off, g.p[2] + n[2] * off]; };
  const zc = sp.cabF - 0.035; for (const [x0, x1, dz] of [[0.02, 0.56, 0.05], [-0.62, -0.1, 0.085]]) { black(mb); let pv = null; for (let i = 0; i <= 8; i++) { const u = i / 8, x = lerp(x0, x1, u), z = zc - dz * u, a = onGlass(z, x, 0.016), b = onGlass(z - 0.018, x, 0.016), c = onGlass(z - 0.009, x, 0.004); if (pv) { facet(mb, [pv[0], a, b, pv[1]], [[0, 0.8, 0.6]]); facet(mb, [pv[1], b, c, pv[2]], [[0, 0.9, -0.3]]); facet(mb, [pv[0], a, c, pv[2]], [[0, 0, 1]]); } pv = [a, b, c]; } }
  { const z = sp.roofR + 0.16, t = C.tOfZ(z), g = C.at(t, 3).p; body(mb); if (gt) gloss(mb); const N = 9; for (let i = 0; i < N; i++) { const P = k => { const u = k / N, h = 0.062 * Math.pow(Math.sin(Math.pow(u, 1.7) * PI * 0.93 + 0.1), 0.8), w = 0.026 * Math.sin(u * PI * 0.9 + 0.12), zz = z + 0.09 - u * 0.18, y0 = C.at(C.tOfZ(zz), 3).p[1] - 0.004; return [zz, y0, h, w]; }, a = P(i), b = P(i + 1); for (const s of [-1, 1]) facet(mb, [[s * a[3], a[1], a[0]], [s * b[3], b[1], b[0]], [s * 0.003, b[1] + b[2], b[0]], [s * 0.003, a[1] + a[2], a[0]]], [[s, 0.25, 0.1]]); } }
  const wb = new MB(2048); buildCarWing(wb, S, C, { carbon, gloss, body, chrome });
  if (D.vent) for (const f of [1, -1]) for (let k = 0; k < 4; k++) { const z = 1.62 - k * 0.055, y = S.at(S.aOfZ(z), 1.55)[1], x = 0.34; gloss(mb); facet(mb, [[(x - 0.09) * f, y + 0.004, z], [(x + 0.09) * f, y - 0.002, z - 0.012], [(x + 0.09) * f, y + 0.012, z - 0.038], [(x - 0.09) * f, y + 0.017, z - 0.026]], [[0, 0.8, 0.6]]); }
  const wing0 = mb.ni; mb.append(wb); return { kit: Object.assign(mb.build(), { wing0 }), glass: gb.build(), wing: wb }; // 尾翼排在最後，遠車只畫這一段
}
// 機翼斷面（沿 X 展開）
function wingLoft(mb, span, chord, thick, camber, yAt, zAt, pitch) {
  const N = 14, prof = []; for (let i = 0; i <= N; i++) { const u = i / N, th = thick * (1.48 * Math.sqrt(u) - 0.63 * u - 1.76 * u * u + 1.42 * u * u * u - 0.51 * u * u * u * u), c = -camber * 4 * u * (1 - u); prof.push([u, c + th, c - th]); }
  const K = 16, cp = Math.cos(pitch), spn = Math.sin(pitch), P = (x, u, h) => { const z = 0.5 - u, t = [z * chord, h * chord]; return [x, yAt(x) + t[1] * cp - t[0] * spn, zAt(x) + t[0] * cp + t[1] * spn]; };
  for (let k = 0; k < K; k++) { const x0 = lerp(-span, span, k / K), x1 = lerp(-span, span, (k + 1) / K); for (const sd of [1, 2]) for (let i = 0; i < N; i++) { const a = P(x0, prof[i][0], prof[i][sd]), b = P(x1, prof[i][0], prof[i][sd]), c = P(x1, prof[i + 1][0], prof[i + 1][sd]), d = P(x0, prof[i + 1][0], prof[i + 1][sd]), dz = prof[i + 1][sd] - prof[i][sd], n = sd === 1 ? [0, 1, dz * N] : [0, -1, -dz * N]; const l = Math.hypot(n[1], n[2]); facet(mb, [a, b, c, d], [[0, n[1] / l, n[2] / l]], [[x0 * 8, i * chord / N * 8], [x1 * 8, i * chord / N * 8], [x1 * 8, (i + 1) * chord / N * 8], [x0 * 8, (i + 1) * chord / N * 8]]); } }
}
function buildCarWing(mb, S, C, M) {
  const sp = S.sp, D = S.D;
  if (sp.wing === 'gt') { // 鵝頸式 GT 尾翼
    const y = 1.29, z = -2.08; M.carbon(mb); wingLoft(mb, 0.78, 0.31, 0.055, 0.045, x => y + 0.012 * (1 - (x / 0.78) ** 2), () => z, 0.13); wingLoft(mb, 0.78, 0.1, 0.06, 0.05, x => y + 0.062, () => z - 0.165, 0.5);
    for (const f of [-1, 1]) { const E = [[z + 0.2, y - 0.07], [z + 0.17, y + 0.06], [z - 0.17, y + 0.12], [z - 0.24, y + 0.12], [z - 0.24, y - 0.02], [z - 0.05, y - 0.12], [z + 0.12, y - 0.12]]; for (const s of [-1, 1]) { mb.lay(CM.ACCENT).col(1, 1, 1, 1); for (let i = 1; i < E.length - 1; i++) facet(mb, [[f * 0.785 + s * 0.005, E[0][1], E[0][0]], [f * 0.785 + s * 0.005, E[i][1], E[i][0]], [f * 0.785 + s * 0.005, E[i + 1][1], E[i + 1][0]]], [[s, 0, 0]]); }
      M.gloss(mb); const W = [[-1.86, 0.995], [-1.9, 1.12], [-1.94, 1.24], [-1.99, 1.33], [-2.06, 1.335], [-2.11, 1.31]], w = [0.055, 0.04, 0.036, 0.034, 0.03, 0.022]; for (let i = 0; i < W.length - 1; i++) { const a = W[i], b = W[i + 1], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy), nz = dy / l, ny = -dz / l, q = (p, k, s, x) => [f * 0.4 + x, p[1] + ny * k * s, p[0] + nz * k * s]; for (const x of [-0.007, 0.007]) facet(mb, [q(a, w[i], 1, x), q(b, w[i + 1], 1, x), q(b, w[i + 1], -1, x), q(a, w[i], -1, x)], [[Math.sign(x), 0, 0]]); for (const s of [-1, 1]) facet(mb, [q(a, w[i], s, -0.007), q(b, w[i + 1], s, -0.007), q(b, w[i + 1], s, 0.007), q(a, w[i], s, 0.007)], [[0, ny * s, nz * s]]); }
      mb.box(f * 0.4, 0.998, -1.86, 0.03, 0.006, 0.07); }
  } else if (sp.wing === 'roof') { // 車頂尾翼
    const t = C.tOfZ(sp.roofR + 0.03), g = C.at(t, 3).p, y = g[1] + 0.004, z = g[2] - 0.1; M.body(mb); if (D.wingC) M.carbon(mb); wingLoft(mb, 0.575, 0.3, 0.05, 0.03, x => y + 0.012 - 0.05 * Math.pow(Math.abs(x) / 0.575, 2.4), x => z + 0.03 * (x / 0.575) ** 2, 0.1); M.gloss(mb); for (const f of [-1, 1]) facet(mb, [[f * 0.576, y - 0.03, z + 0.16], [f * 0.576, y - 0.035, z - 0.12], [f * 0.6, y - 0.14, z - 0.13], [f * 0.6, y - 0.12, z + 0.02]], [[f, 0.2, 0]]); mb.lay(CM.TAIL).col(1, 0, 0, 1); mb.box(0, y - 0.018, z - 0.136, 0.13, 0.007, 0.004);
  }
}
// ── 車輪：胎＋輪圈（會轉）、煞車碟盤與卡鉗（不轉）；軸向 X，外側 +X
function buildCarWheel(style, lod) {
  const mb = new MB(8192), hb = new MB(2048), bb = new MB(1024), W = 0.118, seg = lod ? 20 : 56;
  const rev = (m, prof, s = seg) => { const b0 = m.nv; for (let k = 0; k < prof.length; k++) { const a = prof[Math.max(0, k - 1)], b = prof[Math.min(prof.length - 1, k + 1)], dr = b[0] - a[0], dx = b[1] - a[1], l = Math.hypot(dr, dx) || 1; for (let i = 0; i <= s; i++) { const t = i / s * TAU, c = Math.cos(t), q = Math.sin(t); m.v(prof[k][1], q * prof[k][0], c * prof[k][0], -dr / l, q * dx / l, c * dx / l, i / s, prof[k][0]); } } for (let k = 0; k < prof.length - 1; k++) for (let i = 0; i < s; i++) { const a = b0 + k * (s + 1) + i, P = [a, a + 1, a + s + 2, a + s + 1]; const p = m.p, e = (i0, i1) => [p[i1 * 3] - p[i0 * 3], p[i1 * 3 + 1] - p[i0 * 3 + 1], p[i1 * 3 + 2] - p[i0 * 3 + 2]], u = e(P[0], P[1]), v = e(P[0], P[2]), n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], q = m.n, o = a + s + 2; if (n[0] * (q[a * 3] + q[o * 3]) + n[1] * (q[a * 3 + 1] + q[o * 3 + 1]) + n[2] * (q[a * 3 + 2] + q[o * 3 + 2]) >= 0) m.quad(P[0], P[1], P[2], P[3]); else m.quad(P[0], P[3], P[2], P[1]); } };
  mb.lay(CM.TYRE).col(0.02, 0.02, 0.021, 1); rev(mb, [[0.236, -W + 0.012], [0.262, -W], [0.3, -W - 0.004], [0.318, -W + 0.006], [0.328, -W + 0.024], [0.33, -0.05], [0.33, 0.05], [0.328, W - 0.024], [0.318, W - 0.006], [0.3, W + 0.004], [0.262, W], [0.236, W - 0.012]]);
  if (lod) { mb.lay(CM.RIMBLUR).col(0.5, 0.5, 0.52, 1); rev(mb, [[0.236, 0.106], [0.215, 0.09], [0.05, 0.062], [0.001, 0.064]]); return { spin: mb.build(), geo: { p: mb.p, nv: mb.nv, i: mb.i, ni: mb.ni } }; }
  const dark = style === 0 || style === 3, rim = dark ? [0.05, 0.05, 0.055] : [0.52, 0.53, 0.55];
  const mat = (m, k = 1) => m.lay(CM.RIM).col(rim[0] * k, rim[1] * k, rim[2] * k, 1);
  mat(mb, 0.7); rev(mb, [[0.212, 0.05], [0.212, -0.09], [0.225, -0.106]]); mat(mb, dark ? 1.3 : 1.05); rev(mb, [[0.212, 0.05], [0.216, 0.092], [0.226, 0.106], [0.238, 0.107], [0.241, 0.1]]);
  // 輪輻：由輪轂（x≈.066）往輪緣外張
  const xf = r => lerp(style === 5 ? 0.09 : 0.068, 0.1, Math.pow(sat((r - 0.045) / 0.17), 0.7)), spoke = (a0, a1, w0, w1, th, r0 = 0.04, r1 = 0.216, k = 1) => { const N = 6; for (let i = 0; i < N; i++) { const P = (u, s, d) => { const r = lerp(r0, r1, u), a = lerp(a0, a1, u), w = lerp(w0, w1, u) * (1 + 0.35 * Math.pow(Math.abs(u - 0.45) * 2, 3)) / 2, c = Math.cos(a), q = Math.sin(a); return [xf(r) - d, q * r + c * w * s, c * r - q * w * s]; }, u = i / N, v = (i + 1) / N, am = lerp(a0, a1, u), t = [0, Math.cos(am), -Math.sin(am)], bv = 0.35; mat(mb, k);
    const f = [[0.94, t[1] * -bv, t[2] * -bv], [0.94, t[1] * bv, t[2] * bv]]; facet(mb, [P(u, -1, 0.004), P(v, -1, 0.004), P(v, 0, 0), P(u, 0, 0)], [f[0]]); facet(mb, [P(u, 0, 0), P(v, 0, 0), P(v, 1, 0.004), P(u, 1, 0.004)], [f[1]]); mat(mb, k * 0.6); for (const s of [-1, 1]) facet(mb, [P(u, s, 0.004), P(v, s, 0.004), P(v, s, th), P(u, s, th)], [[0, t[1] * s, t[2] * s]]); } };
  const T5 = TAU / 5;
  if (style === 0) for (let k = 0; k < 10; k++) spoke(k * TAU / 10, k * TAU / 10, 0.022, 0.019, 0.03);
  else if (style === 1) for (let k = 0; k < 5; k++) for (const s of [-1, 1]) { spoke(k * T5 + s * 0.05, k * T5 + s * 0.3, 0.02, 0.017, 0.03); }
  else if (style === 2) for (let k = 0; k < 20; k++) spoke(k * TAU / 20, k * TAU / 20, 0.0105, 0.012, 0.022);
  else if (style === 3) for (let k = 0; k < 5; k++) spoke(k * T5, k * T5, 0.05, 0.036, 0.034);
  else if (style === 4) for (let k = 0; k < 7; k++) { spoke(k * TAU / 7, k * TAU / 7 + 0.22, 0.026, 0.02, 0.03); spoke(k * TAU / 7, k * TAU / 7 - 0.14, 0.015, 0.012, 0.026, 0.06); }
  else for (let k = 0; k < 9; k++) { spoke(k * TAU / 9, k * TAU / 9 + 0.32, 0.05, 0.078, 0.012, 0.06, 0.216, 0.55); spoke(k * TAU / 9 + 0.05, k * TAU / 9 + 0.37, 0.008, 0.008, 0.02, 0.06, 0.216, 1.3); }
  mat(mb); rev(mb, [[0.062, 0.03], [0.062, 0.064], [0.056, 0.07], [0.03, 0.071]], 28); mb.lay(CM.ACCENT).col(1, 1, 1, 1); rev(mb, [[0.03, 0.071], [0.027, 0.076], [0.001, 0.077]], 20);
  for (let k = 0; k < 5; k++) { const a = k * T5 + 0.63, y = Math.sin(a) * 0.046, z = Math.cos(a) * 0.046; mb.lay(CM.CHROME).col(0.4, 0.4, 0.42, 1); const b = mb.nv; mb.v(0.078, y, z, 1, 0, 0); for (let i = 0; i <= 6; i++) mb.v(0.077, y + Math.sin(i / 6 * TAU) * 0.0075, z + Math.cos(i / 6 * TAU) * 0.0075, 1, 0, 0); for (let i = 0; i < 6; i++) mb.tri(b, b + 1 + i, b + 2 + i); }
  // 高速時的旋轉模糊輪面
  bb.lay(CM.RIMBLUR).col(rim[0], rim[1], rim[2], 1); rev(bb, [[0.216, 0.092], [0.19, xf(0.19) + 0.001], [0.14, xf(0.14) + 0.001], [0.1, xf(0.1) + 0.001], [0.06, xf(0.06) + 0.001], [0.03, 0.0715]], 40);
  // 碟盤、卡鉗
  hb.lay(CM.DISC).col(0.36, 0.35, 0.35, 1); rev(hb, [[0.082, 0.026], [0.176, 0.026]], 40); rev(hb, [[0.176, 0.026], [0.176, 0.0]], 40); hb.lay(-1).col(0.03, 0.03, 0.03, 1); rev(hb, [[0.001, 0.045], [0.07, 0.045], [0.082, 0.026]], 24); rev(hb, [[0.2, -0.05], [0.001, -0.05]], 24);
  hb.lay(CM.CALIPER).col(1, 1, 1, 1); { const a0 = 0.45, a1 = 1.35, n = 8, r0 = 0.128, r1 = 0.198, x1 = 0.052, x0 = -0.02; for (let i = 0; i < n; i++) { const a = lerp(a0, a1, i / n), b = lerp(a0, a1, (i + 1) / n), P = (t, r, x) => [x, Math.sin(t) * r, -Math.cos(t) * r], m = (a + b) / 2; facet(hb, [P(a, r0, x1), P(b, r0, x1), P(b, r1 - 0.008, x1), P(a, r1 - 0.008, x1)], [[1, 0, 0]], [[i / n, 0], [(i + 1) / n, 0], [(i + 1) / n, 1], [i / n, 1]]); facet(hb, [P(a, r1 - 0.008, x1), P(b, r1 - 0.008, x1), P(b, r1, x1 - 0.012), P(a, r1, x1 - 0.012)], [[0.7, Math.sin(m) * 0.7, -Math.cos(m) * 0.7]]); facet(hb, [P(a, r1, x1 - 0.012), P(b, r1, x1 - 0.012), P(b, r1, x0), P(a, r1, x0)], [[0, Math.sin(m), -Math.cos(m)]]); facet(hb, [P(a, r0, x1), P(b, r0, x1), P(b, r0, x0), P(a, r0, x0)], [[0, -Math.sin(m), Math.cos(m)]]); } for (const a of [a0, a1]) facet(hb, [[x1, Math.sin(a) * r0, -Math.cos(a) * r0], [x1, Math.sin(a) * (r1 - 0.008), -Math.cos(a) * (r1 - 0.008)], [x0, Math.sin(a) * r1, -Math.cos(a) * r1], [x0, Math.sin(a) * r0, -Math.cos(a) * r0]], [[0, Math.cos(a) * (a === a0 ? -1 : 1), Math.sin(a) * (a === a0 ? -1 : 1)]]); }
  return { spin: mb.build(), hub: hb.build(), blur: bb.build() };
}
// ── 內裝：儀表台、賽車椅、防滾籠、車手（由車窗看得到；車內視角共用）
function buildCarCabin(driver) {
  const mb = new MB(8192), dk = m => m.lay(-1).col(0.035, 0.035, 0.038, 1), tube = (P, r, mat) => { mat(mb); for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1], dx = b[0] - a[0], dy = b[1] - a[1], dz = b[2] - a[2], l = Math.hypot(dx, dy, dz) || 1; let ux = dy / l, uy = -dx / l, uz = 0; if (Math.hypot(ux, uy) < 0.1) { ux = 1; uy = 0; } { const k = Math.hypot(ux, uy, uz); ux /= k; uy /= k; } const vx = (dy * uz - dz * uy) / l, vy = (dz * ux - dx * uz) / l, vz = (dx * uy - dy * ux) / l, S = 7; for (let s = 0; s < S; s++) { const t = s / S * TAU, t1 = (s + 1) / S * TAU, N = q => [ux * Math.cos(q) + vx * Math.sin(q), uy * Math.cos(q) + vy * Math.sin(q), uz * Math.cos(q) + vz * Math.sin(q)], n = N(t), n1 = N(t1); facet(mb, [[a[0] + n[0] * r, a[1] + n[1] * r, a[2] + n[2] * r], [b[0] + n[0] * r, b[1] + n[1] * r, b[2] + n[2] * r], [b[0] + n1[0] * r, b[1] + n1[1] * r, b[2] + n1[2] * r], [a[0] + n1[0] * r, a[1] + n1[1] * r, a[2] + n1[2] * r]], [n, n, n1, n1]); } } };
  dk(mb); mb.box(0, 0.26, -0.35, 0.74, 0.02, 1.3); mb.box(0, 0.86, -1.45, 0.7, 0.02, 0.3); mb.box(0, 0.6, -1.16, 0.7, 0.27, 0.02);
  // 儀表台：上緣圓弧、儀表罩、中控螢幕、中央鞍座
  { const PR = [[0.98, 0.9], [0.86, 0.925], [0.7, 0.925], [0.61, 0.905], [0.575, 0.87], [0.57, 0.8], [0.6, 0.72], [0.66, 0.62]]; for (let i = 0; i < PR.length - 1; i++) { const a = PR[i], b = PR[i + 1], dz = b[0] - a[0], dy = b[1] - a[1], l = Math.hypot(dz, dy); mb.lay(i < 4 ? CM.CLOTH : -1).col(0.03, 0.03, 0.032, 1); facet(mb, [[-0.78, a[1], a[0]], [0.78, a[1], a[0]], [0.78, b[1], b[0]], [-0.78, b[1], b[0]]], [[0, -dz / l, dy / l * 1]], [[0, 0], [8, 0], [8, 1], [0, 1]]); } }
  { // 儀表罩：拱形、前緣有厚度；數位儀表微微後仰
    const N = 14, hx = 0.172, Y = x => 0.946 + 0.034 * (1 - (x / hx) ** 2), th = 0.011; mb.lay(CM.CLOTH).col(0.028, 0.028, 0.03, 1);
    for (let i = 0; i < N; i++) { const x0 = lerp(-hx, hx, i / N), x1 = lerp(-hx, hx, (i + 1) / N), X0 = 0.36 + x0, X1 = 0.36 + x1, y0 = Y(x0), y1 = Y(x1), nx = -(y1 - y0) / (x1 - x0); facet(mb, [[X0, y0, 0.52], [X1, y1, 0.52], [X1, y1 - 0.012, 0.74], [X0, y0 - 0.012, 0.74]], [[nx, 1, -0.05]]); facet(mb, [[X0, y0, 0.52], [X1, y1, 0.52], [X1, y1 - th, 0.522], [X0, y0 - th, 0.522]], [[0, 0.2, -1]]); facet(mb, [[X0, y0 - th, 0.522], [X1, y1 - th, 0.522], [X1, y1 - th, 0.6], [X0, y0 - th, 0.6]], [[0, -1, 0]]); }
    for (const f of [1, -1]) { const x = 0.36 + f * hx; facet(mb, [[x, 0.946, 0.52], [x, 0.946, 0.74], [x, 0.84, 0.6], [x, 0.84, 0.545]], [[f, 0, 0]]); facet(mb, [[x - f * 0.012, 0.935, 0.52], [x, 0.946, 0.52], [x, 0.84, 0.545], [x - f * 0.012, 0.84, 0.545]], [[0, 0, -1]]); }
  }
  mb.lay(CM.SCREEN).col(1, 1, 1, 1); { const b = mb.nv; for (const [x, y, u, v] of [[0.508, 0.82, 0, 0], [0.212, 0.82, 1, 0], [0.212, 0.93, 1, 1], [0.508, 0.93, 0, 1]]) mb.v(x, y, 0.55 + (y - 0.82) * 0.28, 0, 0.26, -0.96, u, v); mb.quad(b, b + 1, b + 2, b + 3); const c = mb.nv; for (const [x, y, u, v] of [[0.1, 0.79, 0, 2], [-0.12, 0.79, 1, 2], [-0.12, 0.93, 1, 3], [0.1, 0.93, 0, 3]]) mb.v(x, y, 0.555, 0, 0.15, -1, u, v); mb.quad(c, c + 1, c + 2, c + 3); }
  mb.lay(CM.CARBON).col(0.04, 0.04, 0.045, 1); mb.box(0, 0.5, 0.2, 0.09, 0.09, 0.5, 0.1); mb.lay(CM.CHROME).col(0.5, 0.5, 0.52, 1); mb.cyl(0, 0.59, 0.22, 0.012, 0.012, 0.09, 10); mb.lay(-1).col(0.02, 0.02, 0.02, 0.6); mb.ellipsoid(0, 0.7, 0.22, 0.026, 0.026, 0.026, 12, 8); for (const y of [0.86]) for (const x of [-0.68, -0.44, 0.66]) { mb.m = M4.translate(M4.create(), x, y - 0.03, 0.572); mb.lay(-1).col(0.05, 0.05, 0.055, 0.3); ringZ(mb, 0.036, 0.042, 0, -0.006, 18); mb.m = null; }
  // 賽車椅
  for (const sx of [1, -1]) { const x = sx * 0.36; mb.lay(CM.CLOTH).col(0.05, 0.05, 0.055, 1); mb.ellipsoid(x, 0.47, -0.2, 0.2, 0.08, 0.26, 16, 8); mb.ellipsoid(x, 0.78, -0.46, 0.19, 0.33, 0.075, 16, 10); mb.ellipsoid(x, 1.1, -0.5, 0.125, 0.12, 0.06, 14, 8); for (const s of [-1, 1]) { mb.ellipsoid(x + s * 0.19, 0.5, -0.18, 0.045, 0.1, 0.24, 10, 7); mb.ellipsoid(x + s * 0.2, 0.86, -0.4, 0.045, 0.2, 0.1, 10, 7); mb.ellipsoid(x + s * 0.135, 1.12, -0.44, 0.03, 0.1, 0.08, 9, 6); } mb.lay(CM.ACCENT).col(1, 1, 1, 1); for (const s of [-1, 1]) mb.box(x + s * 0.075, 0.86, -0.383, 0.02, 0.17, 0.006); }
  // 防滾籠
  const cage = driver ? m => m.lay(-1).col(0.62, 0.63, 0.65, 0.6) : m => m.lay(-1).col(0.06, 0.062, 0.066, 0.6); tube([[0.7, 0.28, -0.68], [0.68, 0.95, -0.7], [0.55, 1.26, -0.7], [0, 1.3, -0.7], [-0.55, 1.26, -0.7], [-0.68, 0.95, -0.7], [-0.7, 0.28, -0.68]], 0.019, cage); tube([[0.66, 0.92, -0.7], [-0.62, 0.32, -0.7]], 0.016, cage); tube([[-0.66, 0.92, -0.7], [0.62, 0.32, -0.7]], 0.016, cage); for (const s of [1, -1]) { tube([[s * 0.55, 1.26, -0.7], [s * 0.57, 1.265, 0], [s * (driver ? 0.66 : 0.7), 1.05, 0.44], [s * (driver ? 0.74 : 0.78), 0.86, 0.72]], driver ? 0.017 : 0.013, cage); tube([[s * 0.55, 1.24, -0.72], [s * 0.6, 0.88, -1.4]], 0.016, cage); tube([[s * 0.71, 0.42, -0.62], [s * 0.72, 0.6, 0.4]], 0.016, cage); }
  // 內後視鏡
  mb.lay(-1).col(0.02, 0.02, 0.02, 0.6); mb.box(0, 1.225, 0.33, 0.115, 0.03, 0.012); mb.lay(CM.MIRROR).col(0.45, 0.47, 0.5, 1); mb.q4([0.105, 1.2, 0.317], [-0.105, 1.2, 0.317], [-0.105, 1.25, 0.317], [0.105, 1.25, 0.317]);
  if (!driver) { // 車內視角專用：門板、扶手、中控開關、儀表台縫線
    for (const f of [1, -1]) { mb.lay(CM.CLOTH).col(0.035, 0.035, 0.038, 1); mb.box(f * 0.785, 0.6, 0.02, 0.012, 0.25, 0.72); mb.lay(CM.CARBON).col(0.045, 0.045, 0.05, 1); mb.box(f * 0.768, 0.78, 0.05, 0.012, 0.028, 0.6, 0.1); mb.lay(CM.ACCENT).col(1, 1, 1, 1); mb.box(f * 0.757, 0.748, 0.05, 0.004, 0.004, 0.58); dk(mb); mb.box(f * 0.745, 0.62, 0.02, 0.035, 0.022, 0.3); mb.lay(CM.CHROME).col(0.55, 0.56, 0.58, 1); mb.box(f * 0.752, 0.7, 0.32, 0.008, 0.009, 0.055); }
    mb.lay(CM.ACCENT).col(1, 1, 1, 1); mb.box(0, 0.927, 0.704, 0.77, 0.0016, 0.0022); mb.lay(CM.CARBON).col(0.04, 0.04, 0.045, 1); mb.box(0, 0.7, 0.545, 0.16, 0.062, 0.02, 0.1);
    for (let i = 0; i < 6; i++) { const x = 0.115 - i * 0.046; mb.lay(-1).col(0.14, 0.14, 0.15, 0.6); mb.box(x, 0.728, 0.521, 0.012, 0.012, 0.006); mb.lay(-1).col(...[[0.85, 0.12, 0.1], [0.9, 0.62, 0.1], [0.75, 0.76, 0.78], [0.2, 0.62, 0.35], [0.75, 0.76, 0.78], [0.2, 0.45, 0.85]][i], 0.6); mb.box(x, 0.73, 0.512, 0.0045, 0.009, 0.007); mb.lay(CM.CHROME).col(0.5, 0.5, 0.52, 1); mb.m = M4.mul(M4.create(), M4.translate(M4.create(), x, 0.682, 0.524), M4.rotX(M4.create(), -PI / 2)); mb.cyl(0, 0, 0, 0.011, 0.01, 0.014, 12); mb.m = null; }
  }
  if (driver) { // 車手：安全帽、賽車服、握著方向盤的雙手
    const x = 0.36, suit = m => m.lay(-1).col(1, 1, 1, 0.2); suit(mb); mb.ellipsoid(x, 0.8, -0.3, 0.19, 0.27, 0.12, 16, 10); mb.ellipsoid(x, 0.98, -0.3, 0.215, 0.085, 0.115, 14, 8);
    for (const s of [1, -1]) { suit(mb); tube([[x + s * 0.19, 0.97, -0.28], [x + s * 0.25, 0.78, -0.08], [x + s * 0.2, 0.84, 0.16], [x + s * 0.16, 0.87, 0.31]], 0.05, suit); mb.lay(-1).col(0.02, 0.02, 0.02, 1); mb.ellipsoid(x + s * 0.158, 0.875, 0.335, 0.036, 0.05, 0.04, 10, 7); tube([[x + s * 0.09, 0.55, -0.15], [x + s * 0.14, 0.62, 0.25], [x + s * 0.12, 0.42, 0.62]], 0.075, suit); }
    mb.lay(CM.ACCENT).col(1, 1, 1, 1); mb.ellipsoid(x, 1.165, -0.27, 0.128, 0.142, 0.15, 22, 14); mb.lay(-1).col(0.92, 0.92, 0.9, 0.5); mb.ellipsoid(x, 1.2, -0.274, 0.045, 0.113, 0.151, 12, 12); mb.lay(CM.VISOR).col(0.02, 0.02, 0.03, 1); mb.ellipsoid(x, 1.165, -0.225, 0.119, 0.052, 0.118, 20, 8); mb.lay(-1).col(0.03, 0.03, 0.03, 0.6); mb.ellipsoid(x, 1.08, -0.2, 0.06, 0.035, 0.09, 12, 6);
    const N = 22; mb.m = M4.mul(M4.create(), M4.translate(M4.create(), x, 0.84, 0.36), M4.rotX(M4.create(), -0.35)); for (let s = 0; s < N; s++) { const a = s / N * TAU, b = (s + 1) / N * TAU; mb.lay(-1).col(0.02, 0.02, 0.02, 1); facet(mb, [[Math.cos(a) * 0.15, Math.sin(a) * 0.15, 0], [Math.cos(b) * 0.15, Math.sin(b) * 0.15, 0], [Math.cos(b) * 0.182, Math.sin(b) * 0.182, 0], [Math.cos(a) * 0.182, Math.sin(a) * 0.182, 0]], [[0, 0, -1]]); } mb.box(0, 0, 0, 0.155, 0.018, 0.01); mb.m = null;
  }
  return mb.build();
}
