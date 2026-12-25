// ───────────────────────── 各路線的專屬地標與街道家具 ─────────────────────────
// 距離場 → 網格（surface nets）：佛像、礁岩這類圓滑或不規則的造型。f(x,y,z) < 0 為實體，b = [x0,y0,z0,x1,y1,z1]，c = 格距
function sdfMesh(mb, f, b, c, col) {
  const nx = Math.ceil((b[3] - b[0]) / c) + 1, ny = Math.ceil((b[4] - b[1]) / c) + 1, nz = Math.ceil((b[5] - b[2]) / c) + 1;
  const F = new Float32Array(nx * ny * nz), id = new Int32Array(nx * ny * nz).fill(-1), at = (x, y, z) => x + nx * (y + ny * z);
  for (let z = 0, q = 0; z < nz; z++) for (let y = 0; y < ny; y++) for (let x = 0; x < nx; x++) F[q++] = f(b[0] + x * c, b[1] + y * c, b[2] + z * c);
  const E = [[0, 1], [2, 3], [4, 5], [6, 7], [0, 2], [1, 3], [4, 6], [5, 7], [0, 4], [1, 5], [2, 6], [3, 7]], v = new Float32Array(8);
  for (let z = 0; z < nz - 1; z++) for (let y = 0; y < ny - 1; y++) for (let x = 0; x < nx - 1; x++) {
    let m = 0; for (let k = 0; k < 8; k++) { v[k] = F[at(x + (k & 1), y + (k >> 1 & 1), z + (k >> 2))]; if (v[k] < 0) m |= 1 << k; }
    if (m === 0 || m === 255) continue;
    let px = 0, py = 0, pz = 0, n = 0;
    for (const [i, j] of E) { if ((v[i] < 0) === (v[j] < 0)) continue; const t = v[i] / (v[i] - v[j]); px += (i & 1) + ((j & 1) - (i & 1)) * t; py += (i >> 1 & 1) + ((j >> 1 & 1) - (i >> 1 & 1)) * t; pz += (i >> 2) + ((j >> 2) - (i >> 2)) * t; n++; }
    px = b[0] + (x + px / n) * c; py = b[1] + (y + py / n) * c; pz = b[2] + (z + pz / n) * c;
    const e = c * 0.6, gx = f(px + e, py, pz) - f(px - e, py, pz), gy = f(px, py + e, pz) - f(px, py - e, pz), gz = f(px, py, pz + e) - f(px, py, pz - e), l = Math.hypot(gx, gy, gz) || 1;
    col(mb, px, py, pz, gx / l, gy / l, gz / l); id[at(x, y, z)] = mb.v(px, py, pz, gx / l, gy / l, gz / l, (px + pz) * 0.12, py * 0.12);
  }
  for (let z = 1; z < nz - 1; z++) for (let y = 1; y < ny - 1; y++) for (let x = 1; x < nx - 1; x++) {
    const s = F[at(x, y, z)] < 0;
    const face = (s2, a, b2, c2, d) => { if (s === s2) return; const A = id[a], B = id[b2], C = id[c2], D = id[d]; if (A < 0 || B < 0 || C < 0 || D < 0) return; if (s) mb.quad(A, B, C, D); else mb.quad(D, C, B, A); };
    face(F[at(x + 1, y, z)] < 0, at(x, y - 1, z - 1), at(x, y, z - 1), at(x, y, z), at(x, y - 1, z));
    face(F[at(x, y + 1, z)] < 0, at(x - 1, y, z - 1), at(x - 1, y, z), at(x, y, z), at(x, y, z - 1));
    face(F[at(x, y, z + 1)] < 0, at(x - 1, y - 1, z), at(x, y - 1, z), at(x, y, z), at(x - 1, y, z));
  }
}
const sdEl = (x, y, z, a, b, c) => { const k0 = Math.hypot(x / a, y / b, z / c), k1 = Math.hypot(x / (a * a), y / (b * b), z / (c * c)); return k1 > 1e-6 ? k0 * (k0 - 1) / k1 : -Math.min(a, b, c); };
const sdCap = (x, y, z, ax, ay, az, bx, by, bz, r) => { const px = x - ax, py = y - ay, pz = z - az, dx = bx - ax, dy = by - ay, dz = bz - az, h = clamp((px * dx + py * dy + pz * dz) / (dx * dx + dy * dy + dz * dz), 0, 1); return Math.hypot(px - dx * h, py - dy * h, pz - dz * h) - r; };
const sMin = (a, b, k) => { const h = Math.max(k - Math.abs(a - b), 0) / k; return Math.min(a, b) - h * h * k * 0.25; };

// 燕尾曲面屋頂：屋面內凹、屋脊與簷角起翹（廟宇、牌樓）
function roofSwallow(mb, w, d, y, h, layer, over = 0.8, tail = 1) {
  const hw = w / 2 + over, hd = d / 2 + over, NX = 14, NT = 5, q = x => Math.abs(x) / hw;
  const ridge = x => y + h + Math.pow(q(x), 2.6) * 0.8 * tail, eave = x => y + Math.pow(q(x), 3.6) * 0.6 * tail;
  const pt = (x, t, sd) => [x, lerp(eave(x), ridge(x), 0.4 * t + 0.6 * t * t), sd * hd * (1 - t)];
  mb.lay(layer).col(1, 1, 1, 0.6);
  for (const sd of [1, -1]) {
    const b = mb.nv;
    for (let j = 0; j <= NT; j++) for (let i = 0; i <= NX; i++) { const x = lerp(-hw, hw, i / NX), t = j / NT, p = pt(x, t, sd), a = pt(x + 0.05, t, sd), c = pt(x, t + 0.02, sd); let ux = a[0] - p[0], uy = a[1] - p[1], uz = a[2] - p[2], vx = c[0] - p[0], vy = c[1] - p[1], vz = c[2] - p[2], nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; if (ny < 0) { nx = -nx; ny = -ny; nz = -nz; } const l = Math.hypot(nx, ny, nz); mb.v(p[0], p[1], p[2], nx / l, ny / l, nz / l, x / 2.2, t * hd / 1.5); }
    for (let j = 0; j < NT; j++) for (let i = 0; i < NX; i++) { const a = b + j * (NX + 1) + i; if (sd > 0) mb.quad(a, a + 1, a + NX + 2, a + NX + 1); else mb.quad(a + 1, a, a + NX + 1, a + NX + 2); }
  }
  // 山牆
  mb.lay(PL.BRICK).col(0.95, 0.8, 0.74, 1);
  for (const sx of [-1, 1]) for (let j = 0; j < NT; j++) { const x = sx * w / 2, a = pt(x, j / NT, 1), b = pt(x, (j + 1) / NT, 1); const A = [x, a[1] - 0.06, a[2]], B = [x, a[1] - 0.06, -a[2]], C = [x, b[1] - 0.06, -b[2]], D = [x, b[1] - 0.06, b[2]]; if (sx > 0) mb.q4(A, B, C, D, 0, 0, 1, 0.4); else mb.q4(B, A, D, C, 0, 0, 1, 0.4); }
  // 簷口滴水與正脊（兩端燕尾）
  mb.lay(-1);
  const N = 22, X = hw + 1.1 * tail;
  for (let i = 0; i < N; i++) {
    const a = lerp(-X, X, i / N), b = lerp(-X, X, (i + 1) / N);
    const rib = x => { const o = Math.max(0, Math.abs(x) - hw), y0 = o > 0 ? ridge(hw) + Math.pow(o / 1.1, 1.4) * 1.1 : ridge(x); return [y0 - 0.05, y0 + lerp(0.46, 0.09, smooth(hw * 0.8, X, Math.abs(x)))]; }, p = rib(a), r = rib(b);
    mb.col(0.86, 0.36, 0.12, 0.6); for (const sd of [1, -1]) { const z = 0.13 * sd; if (sd > 0) mb.q4([a, p[0], z], [b, r[0], z], [b, r[1], z], [a, p[1], z]); else mb.q4([b, r[0], z], [a, p[0], z], [a, p[1], z], [b, r[1], z]); }
    mb.col(0.16, 0.42, 0.34, 0.6); mb.q4([a, p[1], 0.15], [b, r[1], 0.15], [b, r[1], -0.15], [a, p[1], -0.15]);
    if (Math.abs(a) < hw && Math.abs(b) <= hw + 0.01) for (const sd of [1, -1]) { const e0 = pt(a, 0, sd), e1 = pt(b, 0, sd); mb.col(0.1, 0.36, 0.26, 0.6); if (sd > 0) mb.q4([a, e0[1] - 0.2, e0[2]], [b, e1[1] - 0.2, e1[2]], e1, e0); else mb.q4([b, e1[1] - 0.2, e1[2]], [a, e0[1] - 0.2, e0[2]], e0, e1); }
  }
  // 剪黏脊飾：中央寶塔、兩側彩色瓷片
  const ry = y + h + 0.4;
  if (w > 7) { mb.col(0.93, 0.74, 0.2, 0.6); mb.cyl(0, ry, 0, 0.34, 0.24, 0.5, 8, true); mb.col(0.1, 0.45, 0.62, 0.6); mb.cyl(0, ry + 0.5, 0, 0.42, 0.05, 0.3, 8, false); mb.col(0.93, 0.74, 0.2, 0.6); mb.cyl(0, ry + 0.75, 0, 0.2, 0.14, 0.45, 8, true); mb.ellipsoid(0, ry + 1.35, 0, 0.13, 0.24, 0.13, 8, 5);
    for (const sx of [-1, 1]) for (let k = 0; k < 7; k++) { const c = [[0.12, 0.5, 0.36], [0.85, 0.7, 0.18], [0.12, 0.4, 0.66], [0.82, 0.2, 0.14]][k % 4], x = sx * (hw * 0.24 + k * hw * 0.075); mb.col(c[0], c[1], c[2], 0.6); mb.ellipsoid(x, ridge(x) + 0.62 + 0.24 * Math.sin(k * 1.15), 0, hw * 0.052, 0.2, 0.12, 6, 4); } }
}

// 遮陽傘與躺椅
function beachUmbrella(mb, R, x, z) {
  const m0 = subM(mb, x, 0, z, R() * TAU), P = [[0.9, 0.16, 0.12], [0.95, 0.72, 0.1], [0.08, 0.42, 0.72], [0.1, 0.56, 0.42], [0.93, 0.42, 0.12], [0.86, 0.3, 0.52]], a = P[R() * 6 | 0], b = R() < 0.65 ? [0.96, 0.95, 0.92] : P[R() * 6 | 0], r = 1.35 + R() * 0.35, h = 2.15 + R() * 0.25;
  mb.lay(-1).col(0.86, 0.86, 0.84, 0.6); mb.cyl(0, -0.4, 0, 0.028, 0.028, h + 0.5, 5, false);
  for (let k = 0; k < 8; k++) { const c = k % 2 ? a : b, a0 = k / 8 * TAU, a1 = (k + 1) / 8 * TAU, am = (a0 + a1) / 2, p0 = [Math.cos(a0) * r, h - 0.42, Math.sin(a0) * r], p1 = [Math.cos(a1) * r, h - 0.42, Math.sin(a1) * r], q0 = [Math.cos(a0) * r * 0.55, h - 0.12, Math.sin(a0) * r * 0.55], q1 = [Math.cos(a1) * r * 0.55, h - 0.12, Math.sin(a1) * r * 0.55];
    mb.col(c[0], c[1], c[2], 1); mb.q4(p1, p0, q0, q1); const n = [Math.cos(am) * 0.35, 0.94, Math.sin(am) * 0.35], i0 = mb.v(...q1, ...n), i1 = mb.v(...q0, ...n), i2 = mb.v(0, h, 0, 0, 1, 0); mb.tri(i0, i1, i2); mb.q4(p0, p1, [p1[0], p1[1] - 0.16, p1[2]], [p0[0], p0[1] - 0.16, p0[2]]); }
  for (const sx of [-1, 1]) { mb.col(0.93, 0.92, 0.88, 1); mb.box(sx * 0.62, 0.26, 0.1, 0.29, 0.035, 0.62); mb.q4([sx * 0.62 - 0.29, 0.28, -0.5], [sx * 0.62 + 0.29, 0.28, -0.5], [sx * 0.62 + 0.29, 0.72, -1.0], [sx * 0.62 - 0.29, 0.72, -1.0]); mb.box(sx * 0.62, 0.12, 0.4, 0.25, 0.12, 0.03); mb.box(sx * 0.62, 0.12, -0.4, 0.25, 0.12, 0.03); }
  mb.m = m0;
}
// 夜市攤車：帆布棚、燈泡、橫招
function stall(mb, R, w) {
  const P = [[0.85, 0.16, 0.12], [0.95, 0.66, 0.12], [0.1, 0.4, 0.7], [0.12, 0.52, 0.36], [0.92, 0.4, 0.14]], c = P[R() * 5 | 0], h = 2.35;
  mb.lay(-1).col(0.62, 0.64, 0.66, 0.3); for (const sx of [-1, 1]) for (const z of [-0.75, 0.75]) mb.cyl(sx * (w / 2 - 0.06), 0, z, 0.025, 0.025, h, 5, false);
  mb.lay(PL.CANVAS).col(c[0], c[1], c[2], 1); const u = w / 2.4;
  mb.q4([-w / 2 - 0.1, h - 0.1, 1.15], [w / 2 + 0.1, h - 0.1, 1.15], [w / 2 + 0.1, h + 0.42, 0], [-w / 2 - 0.1, h + 0.42, 0], 0, 0, u, 1); mb.q4([w / 2 + 0.1, h - 0.1, -1.0], [-w / 2 - 0.1, h - 0.1, -1.0], [-w / 2 - 0.1, h + 0.42, 0], [w / 2 + 0.1, h + 0.42, 0], 0, 0, u, 1);
  mb.q4([-w / 2 - 0.1, h - 0.38, 1.16], [w / 2 + 0.1, h - 0.38, 1.16], [w / 2 + 0.1, h - 0.1, 1.16], [-w / 2 - 0.1, h - 0.1, 1.16], 0, 0, u, 0.3);
  mb.lay(-1).col(0.78, 0.8, 0.82, 0.3); mb.box(0, 0.5, 0.35, w / 2 - 0.1, 0.42, 0.42); mb.col(0.9, 0.91, 0.92, 0.3); mb.box(0, 0.94, 0.35, w / 2 - 0.04, 0.025, 0.48);
  detail(mb, R, (m, r) => { m.lay(-1); for (let k = 0; k < 9; k++) { const q = [[0.8, 0.4, 0.16], [0.9, 0.72, 0.2], [0.35, 0.6, 0.22], [0.85, 0.2, 0.16]][r() * 4 | 0]; m.col(q[0], q[1], q[2], 1); m.ellipsoid((k / 8 - 0.5) * (w - 0.5), 1.02, 0.35 + (r() - 0.5) * 0.4, 0.11, 0.07, 0.11, 6, 4); } });
  const cell = R() * 16 | 0, uv = cellUV(cell, 2, 8); mb.lay(PL.KSIGN).col(1, 1, 1, 1); mb.q4([-w / 2 + 0.1, 0.12, 0.79], [w / 2 - 0.1, 0.12, 0.79], [w / 2 - 0.1, 0.8, 0.79], [-w / 2 + 0.1, 0.8, 0.79], uv[0], uv[1], uv[2], uv[3]);
  detail(mb, R, m => { m.lay(-1).col(1, 0.86, 0.55, 0.1); for (let k = 0; k < 4; k++) m.ellipsoid((k / 3 - 0.5) * (w - 0.5), h - 0.36, 0.9, 0.055, 0.075, 0.055, 6, 4); });
}
// 路燈
function lampPost(mb, arm = 2.4, h = 8.2) {
  mb.lay(-1).col(0.74, 0.76, 0.77, 0.3); mb.cyl(0, -0.5, 0, 0.1, 0.06, h + 0.5, 8, false); mb.box(0, 0.1, 0, 0.17, 0.1, 0.17);
  for (let k = 0; k < 5; k++) { const a = k / 5, b = (k + 1) / 5, ya = h - 0.35 + 0.55 * Math.sin(a * 1.45), yb = h - 0.35 + 0.55 * Math.sin(b * 1.45); mb.q4([0.03, ya, arm * a], [0.03, ya + 0.07, arm * a], [0.03, yb + 0.07, arm * b], [0.03, yb, arm * b]); mb.q4([-0.03, ya, arm * b], [-0.03, yb + 0.07, arm * b], [-0.03, ya + 0.07, arm * a], [-0.03, ya, arm * a]); mb.q4([-0.03, ya + 0.07, arm * a], [-0.03, yb + 0.07, arm * b], [0.03, yb + 0.07, arm * b], [0.03, ya + 0.07, arm * a]); }
  mb.col(0.66, 0.68, 0.7, 0.3); mb.box(0, h + 0.2, arm + 0.3, 0.13, 0.05, 0.36); mb.col(0.98, 0.97, 0.9, 0.1); mb.box(0, h + 0.14, arm + 0.32, 0.1, 0.012, 0.28);
}
// 遊艇／帆船：船身放樣
function yacht(mb, R, x, y, z, ry, L, sail) {
  const m0 = subM(mb, x, y, z, ry), B = L * 0.15, N = 10, navy = R() < 0.5 ? [0.05, 0.12, 0.28] : [0.62, 0.08, 0.08];
  const sec = t => { const w = B * (0.8 + 0.2 * Math.sin(Math.min(1, t * 1.7) * PI / 2)) * Math.sqrt(Math.max(0, 1 - Math.pow(t, 3.4))), dk = L * 0.075 + L * 0.03 * t * t; return { z: (t - 0.45) * L, P: [[0, -0.5], [w * 0.7, -0.22], [w * 0.95, 0.2], [w * 1.0, 0.34], [w * 1.02, dk]] }; };
  for (let j = 0; j < N; j++) { const a = sec(j / N), b = sec((j + 1) / N); for (const sx of [-1, 1]) for (let k = 0; k < 4; k++) { if (k === 2) mb.lay(-1).col(navy[0], navy[1], navy[2], 0.6); else mb.lay(-1).col(0.95, 0.95, 0.94, 0.6); const A = [sx * a.P[k][0], a.P[k][1], a.z], C = [sx * b.P[k][0], b.P[k][1], b.z], D = [sx * b.P[k + 1][0], b.P[k + 1][1], b.z], E = [sx * a.P[k + 1][0], a.P[k + 1][1], a.z]; if (sx > 0) mb.q4(C, A, E, D); else mb.q4(A, C, D, E); }
    mb.col(0.78, 0.7, 0.56, 1); const e = a.P[4], f = b.P[4]; mb.q4([-e[0], e[1] - 0.02, a.z], [e[0], e[1] - 0.02, a.z], [f[0], f[1] - 0.02, b.z], [-f[0], f[1] - 0.02, b.z]); }
  { const a = sec(0); mb.col(0.95, 0.95, 0.94, 0.6); mb.q4([-a.P[4][0], -0.4, a.z], [a.P[4][0], -0.4, a.z], [a.P[4][0], a.P[4][1], a.z], [-a.P[4][0], a.P[4][1], a.z]); }
  const dk = L * 0.078, cab = (z0, z1, w, h0, h1, rake, c, a) => { mb.col(c[0], c[1], c[2], a); const P = [[-w, h0, z0], [w, h0, z0], [w, h0, z1], [-w, h0, z1]], Q = [[-w * 0.86, h1, z0 + rake * 0.3], [w * 0.86, h1, z0 + rake * 0.3], [w * 0.8, h1, z1 - rake], [-w * 0.8, h1, z1 - rake]]; mb.q4(P[1], P[0], Q[0], Q[1]); mb.q4(P[2], P[1], Q[1], Q[2]); mb.q4(P[3], P[2], Q[2], Q[3]); mb.q4(P[0], P[3], Q[3], Q[0]); mb.q4(Q[3], Q[2], Q[1], Q[0]); };
  const W = [0.95, 0.95, 0.93], K = [0.05, 0.07, 0.09];
  if (sail) {
    cab(-L * 0.1, L * 0.22, B * 0.62, dk, dk + 0.42, 0.5, W, 0.6); cab(-L * 0.04, L * 0.17, B * 0.625, dk + 0.14, dk + 0.3, 0.42, K, 0.6);
    const H = L * 1.25; mb.col(0.86, 0.87, 0.88, 0.3); mb.cyl(0, dk, L * 0.08, 0.075, 0.05, H, 6, true); mb.box(0, dk + 1.25, -L * 0.13, 0.05, 0.05, L * 0.2); for (const f of [0.42, 0.7]) mb.box(0, dk + H * f, L * 0.08, B * 0.5, 0.02, 0.03);
    if (sail === 2) { mb.col(0.96, 0.96, 0.95, 1); const S0 = [0, dk + 1.4, L * 0.07], S1 = [0.5, dk + 1.4, -L * 0.32], S2 = [0.1, dk + H * 0.96, L * 0.07]; mb.q4(S0, S1, [0.36, dk + H * 0.5, -L * 0.16], S2); mb.q4([0, dk + 0.4, L * 0.5], [0.55, dk + 0.7, L * 0.12], [0.3, dk + H * 0.4, L * 0.13], [0.05, dk + H * 0.84, L * 0.1]); }
    else { mb.col(navy[0], navy[1], navy[2], 1); mb.ellipsoid(0, dk + 1.38, -L * 0.12, 0.13, 0.16, L * 0.19, 8, 6); }
  } else { cab(-L * 0.28, L * 0.2, B * 0.78, dk, dk + 1.0, 1.3, W, 0.6); cab(-L * 0.2, L * 0.17, B * 0.785, dk + 0.42, dk + 0.8, 1.15, K, 0.6); cab(-L * 0.22, L * 0.02, B * 0.6, dk + 1.0, dk + 1.75, 0.8, W, 0.6); mb.col(K[0], K[1], K[2], 0.6); mb.box(0, dk + 1.4, -L * 0.02, B * 0.45, 0.2, 0.3); mb.col(0.85, 0.86, 0.87, 0.3); mb.cyl(0, dk + 1.7, -L * 0.16, 0.05, 0.03, 1.8, 5, true); mb.box(0, dk + 2.7, -L * 0.16, 0.5, 0.03, 0.03); }
  mb.m = m0;
}
// 度假飯店：逐層陽台
function hotelBlock(mb, R, w, d, fl, tint) {
  const fh = 3.3, H = 4.2 + (fl - 1) * fh, nb = Math.round(w / 4.2), bw = w / nb;
  mb.lay(PL.CONC).col(tint[0], tint[1], tint[2], 1); mb.box(0, H / 2 - 1.5, -d / 2 - 1.5, w / 2, H / 2 + 1.5, d / 2, 5, 1 | 2 | 4 | 32);
  mb.lay(PL.GLASS).col(0.9, 1, 1, 0.6); mb.q4([-w / 2, 0, -1.5], [w / 2, 0, -1.5], [w / 2, 3.9, -1.5], [-w / 2, 3.9, -1.5], 0, 0, nb, 1);
  for (let f = 1; f < fl; f++) { const y = 4.2 + (f - 1) * fh;
    mb.lay(PL.FACADE2).col(tint[0], tint[1], tint[2], 1); mb.q4([-w / 2, y, -1.5], [w / 2, y, -1.5], [w / 2, y + fh, -1.5], [-w / 2, y + fh, -1.5], 0, 0, nb, 1);
    mb.lay(-1).col(tint[0], tint[1], tint[2], 1); mb.box(0, y - 0.1, -0.7, w / 2, 0.13, 0.82); mb.col(0.72, 0.82, 0.86, 0.6); mb.box(0, y + 0.52, 0.06, w / 2 - 0.1, 0.4, 0.02); mb.col(0.9, 0.9, 0.9, 0.3); mb.box(0, y + 0.95, 0.06, w / 2 - 0.05, 0.03, 0.04); }
  mb.lay(-1).col(tint[0] * 0.95, tint[1] * 0.95, tint[2] * 0.95, 1); for (let k = 0; k <= nb; k++) mb.box(-w / 2 + k * bw, H / 2 + 2, -0.72, 0.12, H / 2 - 2, 0.8);
  mb.box(0, H + 0.3, -0.7, w / 2 + 0.2, 0.55, 1.0); mb.box(0, 4.0, 1.6, w * 0.16, 0.18, 2.4); for (const sx of [-1, 1]) mb.cyl(sx * w * 0.14, 0, 3.6, 0.2, 0.2, 3.9, 10, false);
  mb.box(-w * 0.2, H + 1.6, -d * 0.55, w * 0.12, 1.6, 2.4); mb.lay(PL.STEEL).col(0.85, 0.87, 0.9, 0.3); for (const q of [0.12, 0.26]) mb.cyl(w * q, H, -d * 0.6, 1.0, 1.0, 2.2, 12, true);
}
Object.assign(PROP_EXTRA, {
  hotel(mb, it, R) { hotelBlock(mb, R, 34, 13, it.fl || 7, [[0.96, 0.94, 0.9], [0.94, 0.88, 0.78], [0.9, 0.94, 0.95]][(it.seed || 0) % 3]); },
  // 八卦山大佛：黑色坐佛、蓮花座，高約 22 m
  buddha(mb) {
    mb.lay(PL.STONE).col(0.86, 0.86, 0.84, 1); mb.cyl(0, -1, 0, 11.5, 11.5, 1.6, 32, true); mb.cyl(0, 0.6, 0, 9.6, 9.6, 0.7, 32, true);
    for (let r = 0; r < 2; r++) for (let k = 0; k < 20; k++) { const a = (k + r * 0.5) / 20 * TAU, R1 = r ? 8.6 : 9.2, c = Math.cos(a), s = Math.sin(a), m0 = subM(mb, c * R1, 1.55 + r * 0.85, s * R1, -a); mb.lay(-1).col(0.92 - r * 0.05, 0.9 - r * 0.05, 0.86 - r * 0.04, 1); mb.ellipsoid(0.05, 0.1, 0, 0.62, 0.95, 1.42, 9, 6); mb.m = m0; } // 蓮瓣
    mb.lay(-1).col(0.9, 0.88, 0.84, 1); mb.cyl(0, 1.2, 0, 8.6, 8.2, 2.2, 32, true);
    const f = (X, Y, z) => { const x = Math.abs(X), y = Y - 3.3;
      let d = sdEl(x, y - 1.7, z - 0.9, 8.2, 1.75, 4.6); d = sMin(d, sdEl(x - 5.4, y - 1.9, z - 2.2, 2.7, 1.6, 2.7), 0.8);                 // 盤腿
      const fold = 0.09 * Math.sin((y - x * 0.55) * 3.4 + Math.sin(X * 0.8) * 0.6);
      d = sMin(d, sdEl(x, y - 6.6, z + 0.3, 3.9, 5.4, 2.8) + fold * smooth(-1, 1.4, z), 1.2);                                              // 軀幹、衣紋
      d = sMin(d, sdCap(x, y, z, 0, 10.7, -0.35, 3.7, 10.0, -0.3, 1.6), 0.9);                                                             // 肩
      d = sMin(d, sdCap(x, y, z, 4.5, 9.6, -0.2, 5.3, 5.2, 0.5, 1.32) + fold * 0.8, 0.5); d = sMin(d, sdCap(x, y, z, 5.3, 5.0, 0.7, 1.9, 3.9, 3.9, 1.0), 0.45); // 上臂、前臂
      d = sMin(d, sdEl(x, y - 3.75, z - 4.3, 2.3, 0.62, 1.25), 0.35);                                                                      // 禪定印
      d = sMin(d, sdCap(x, y, z, 0, 11.4, -0.2, 0, 13, 0, 1.25), 0.4);
      let h = sdEl(x, y - 15.2, z - 0.1, 2.2, 2.75, 2.35); h = sMin(h, sdEl(x, y - 13.7, z - 0.7, 1.5, 1.2, 1.5), 0.6);                       // 臉
      const hair = Math.min(sdEl(x, y - 16.1, z + 0.25, 2.42, 2.1, 2.45), sdEl(x, y - 18.3, z + 0.35, 1.2, 1.05, 1.25)) - 0.07 * Math.sin(X * 6) * Math.sin(Y * 6) * Math.sin(z * 6);
      h = y > 15.9 - z * 0.12 ? Math.min(h, hair) : Math.min(h, Math.max(hair, z - 0.6));
      h = sMin(h, sdCap(x, y, z, 0, 15.6, 2.25, 0, 14.7, 2.62, 0.2), 0.3); h = sMin(h, sdCap(x, y, z, 0.35, 15.72, 2.2, 1.35, 15.66, 1.85, 0.12), 0.2); h = sMin(h, sdEl(x, y - 13.95, z - 2.2, 0.62, 0.17, 0.3), 0.15); // 鼻、眉眼、唇
      h = sMin(h, sdEl(x - 2.2, y - 14.7, z + 0.15, 0.3, 1.45, 0.55), 0.2);                                                                // 垂耳
      return sMin(d, h, 0.25); };
    mb.lay(-1); sdfMesh(mb, f, [-9.6, 2.2, -5.2, 9.6, 23.6, 7.2], 0.36, (m, x, y, z, nx, ny) => { const g = 0.2 + 0.05 * ny; m.col(g, g, g * 1.04, 0.95); });
    // 香爐、石燈籠
    mb.col(0.3, 0.24, 0.14, 0.3); mb.lathe(0, -1.2, 16, [[0.7, 0], [0.9, 0.2], [1.15, 0.9], [1.0, 1.3], [1.2, 1.45]], 14); for (const sx of [-1, 1]) { mb.lay(PL.STONE).col(0.8, 0.8, 0.77, 1); mb.box(sx * 9, 0, 15, 0.5, 1.2, 0.5, 2); mb.box(sx * 9, 1.6, 15, 0.7, 0.4, 0.7, 2); mb.cyl(sx * 9, 2, 15, 0.9, 0.1, 0.7, 4, false); }
  },
  // 鵝鑾鼻燈塔：白色圓塔、圓形砲座基座、黑色塔頂
  lighthouse(mb) {
    const W = [0.95, 0.95, 0.93];
    mb.lay(-1).col(...W, 1); mb.lathe(0, -1.5, 0, [[7.2, 0], [7.2, 4.6], [7.6, 4.8], [7.6, 5.2], [7.0, 5.3], [3.2, 5.6]], 36);
    for (let k = 0; k < 16; k++) { const a = k / 16 * TAU, m0 = subM(mb, Math.cos(a) * 7.2, 1.6, Math.sin(a) * 7.2, -a); if (k % 4) { mb.col(0.1, 0.12, 0.14, 0.6); mb.box(0.02, 0, 0, 0.05, 0.6, 0.24); mb.col(0.8, 0.8, 0.78, 1); mb.box(0.05, 0.68, 0, 0.08, 0.06, 0.36); } else { mb.col(0.2, 0.3, 0.28, 0.6); mb.box(0.02, -0.55, 0, 0.05, 1.15, 0.55); } mb.m = m0; }
    mb.col(...W, 1);
    mb.lathe(0, 3.6, 0, [[3.3, 0], [3.0, 0.6], [2.85, 3], [2.55, 8], [2.35, 12.4], [2.5, 12.8], [2.95, 13.2], [3.05, 13.3], [3.05, 13.6], [1.4, 13.62]], 32);
    for (const [y, a] of [[6.8, 0.4], [10.2, 1.6], [13, 0.2]]) { const rr = 2.72 - (y - 6.6) * 0.055, m0 = subM(mb, Math.cos(a + 1) * rr, y, Math.sin(a + 1) * rr, -a - 1); mb.col(0.1, 0.12, 0.14, 0.6); mb.box(0, 0, 0, 0.06, 0.5, 0.26); mb.m = m0; }
    mb.col(0.93, 0.93, 0.92, 0.3); for (let k = 0; k < 24; k++) { const a = k / 24 * TAU; mb.cyl(Math.cos(a) * 2.95, 17.2, Math.sin(a) * 2.95, 0.03, 0.03, 1.0, 4, false); } for (const y of [17.7, 18.2]) for (let k = 0; k < 24; k++) { const a = k / 24 * TAU, b = (k + 1) / 24 * TAU, p = [Math.cos(a) * 2.95, y, Math.sin(a) * 2.95], q = [Math.cos(b) * 2.95, y, Math.sin(b) * 2.95]; mb.q4(q, p, [p[0], y + 0.06, p[2]], [q[0], y + 0.06, q[2]]); }
    mb.col(...W, 1); mb.cyl(0, 17.2, 0, 1.55, 1.55, 0.9, 20, true); mb.lay(PL.GLASS).col(1, 1, 1, 0.6); mb.cyl(0, 18.1, 0, 1.45, 1.45, 1.9, 16, false); mb.lay(-1).col(1, 0.95, 0.8, 0.1); mb.ellipsoid(0, 19, 0, 0.55, 0.75, 0.55, 10, 6);
    mb.col(0.08, 0.09, 0.09, 0.6); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; mb.cyl(Math.cos(a) * 1.5, 18.1, Math.sin(a) * 1.5, 0.045, 0.045, 1.9, 4, false); } mb.lathe(0, 20, 0, [[1.75, 0], [1.72, 0.14], [1.3, 0.7], [0.6, 1.15], [0.2, 1.3], [0.24, 1.6], [0.02, 1.8]], 20); mb.cyl(0, 21.6, 0, 0.03, 0.02, 1.5, 5, false);
    // 白色圍牆與步道、管理房舍
    for (let k = 0; k < 28; k++) { if (k === 20 || k === 21 || k === 22) continue; const a = (k + 0.5) / 28 * TAU, m0 = subM(mb, Math.cos(a) * 17, 0, Math.sin(a) * 17, -a); mb.col(...W, 1); mb.box(0, 0.5, 0, 0.22, 1.1, 1.92); mb.box(0, 1.66, 0, 0.32, 0.08, 1.95); mb.m = m0; }
    mb.lay(PL.CONC).col(0.92, 0.88, 0.8, 1); mb.box(0, 0.05, 16, 1.4, 0.1, 10, 3, 4); mb.lay(-1).col(...W, 1); mb.box(-24, 1.6, -6, 6.5, 2.2, 3.4); mb.col(0.2, 0.3, 0.28, 0.6); for (let k = 0; k < 4; k++) mb.box(-28.2 + k * 2.8, 1.9, -2.56, 0.5, 0.7, 0.05); mb.col(0.86, 0.86, 0.84, 1); mb.box(-24, 3.95, -6, 7, 0.16, 3.9);
  },
  // 船帆石：崖壁崩落入海的珊瑚礁岩，下窄上寬、頂上長滿灌叢
  sailrock(mb) {
    subM(mb, 0, 0, 0); for (let k = 0; k < 11; k++) if (k % 4 !== 3) mb.m[k] *= 1.3; // 視覺上放大三成，路上看得更清楚
    const f = (x, y, z) => {
      const lean = Math.sin(y * 0.09) * 1.6, tw = 1 + 0.12 * Math.sin(y * 0.55 + 1);
      let d = sdEl(x - lean, y - 7.5, z, 6.4 * tw, 11.5, 4.6 * tw); d = sMin(d, sdEl(x + 2.6 - lean, y - 13, z - 0.4, 4.2, 6.4, 3.5), 2); d = sMin(d, sdEl(x - 3.6, y - 1.6, z - 1.2, 5.6, 4.4, 5.2), 2); d = sMin(d, sdEl(x + 6.5, y - 0.4, z + 2, 4.6, 2.6, 3.8), 1.5); d = sMin(d, sdEl(x - 1.4, y - 17.6, z + 0.2, 2.4, 3.2, 2.2), 1.4);
      const n = ridged(x * 0.16 + 3, z * 0.16 + y * 0.09, 3, 411) - 0.5, v = vnoise(x * 0.75 + z * 0.4, y * 0.2 + z * 0.6, 412) - 0.5, p = vnoise(x * 1.3 + 5, y * 1.2 + z * 1.3, 413) - 0.5, ledge = Math.sin(y * 1.5 + 2.4 * vnoise(x * 0.3, z * 0.3, 414)) * 0.22;
      return d + n * 1.9 + v * 1.5 + p * 0.7 + ledge; };
    mb.lay(PL.STONE); sdfMesh(mb, f, [-13, -3.2, -9, 13, 23.5, 9], 0.62, (m, x, y, z, nx, ny) => { const wet = 1 - smooth(1.8, 5, y + 1.6 * vnoise(x, z, 5)), g = 0.5 + 0.34 * vnoise(x * 0.5 + 7, y * 0.8 + z * 0.5, 6), veg = smooth(0.25, 0.62, ny + (vnoise(x * 0.9, z * 0.9 + y * 0.3, 8) - 0.5) * 0.9) * smooth(5, 11, y); let r = 1.12 * g, gg = 1.05 * g, b = 0.93 * g; r = lerp(r, 0.34, wet * 0.8); gg = lerp(gg, 0.32, wet * 0.8); b = lerp(b, 0.28, wet * 0.8); m.col(lerp(r, 0.36, veg), lerp(gg, 0.46, veg), lerp(b, 0.24, veg), 1); });
    for (const [x, z, r] of [[-15, 5, 1.8], [12, -8, 2.2], [15, 4, 1.4], [-9, -10, 1.6]]) { const g = (X, Y, Z) => sdEl(X - x, Y - 0.6, Z - z, r * 1.3, r, r) + (vnoise(X * 0.8, Z * 0.8 + Y * 0.5, 415) - 0.5) * 1.3; sdfMesh(mb, g, [x - r * 2.2, -2, z - r * 2, x + r * 2.2, r * 2.2, z + r * 2], 0.55, m => m.col(0.24, 0.22, 0.2, 1)); }
  },
  // 風力發電機
  turbine(mb, it) {
    const H = 45, a0 = (it.s % 7) * 0.4; mb.lay(-1).col(0.95, 0.95, 0.95, 0.6); mb.cyl(0, -3, 0, 1.5, 0.85, H + 3, 14, false); mb.box(0, H + 0.6, -1.1, 0.9, 0.95, 2.7); mb.ellipsoid(0, H + 0.6, 2.1, 0.85, 0.85, 1.1, 10, 7);
    for (let k = 0; k < 3; k++) { const a = a0 + k * TAU / 3, c = Math.cos(a), s = Math.sin(a), P = (r, o, z) => [c * r - s * o, H + 0.6 + s * r + c * o, 2.3 + z]; for (let j = 0; j < 4; j++) { const r0 = 0.8 + j * 5.6, r1 = r0 + 5.6, w0 = [0.45, 1.15, 0.85, 0.55][j], w1 = [1.15, 0.85, 0.55, 0.12][j]; mb.q4(P(r0, -w0 * 0.35, 0.15), P(r1, -w1 * 0.35, 0.1), P(r1, w1 * 0.65, -0.1), P(r0, w0 * 0.65, -0.2)); mb.q4(P(r0, w0 * 0.65, -0.26), P(r1, w1 * 0.65, -0.14), P(r1, -w1 * 0.35, 0.02), P(r0, -w0 * 0.35, 0.04)); } }
  },
  // 核三廠：兩座圓頂圍阻體、汽機廠房與排氣塔
  npp(mb) {
    for (const sx of [-1, 1]) { mb.lay(PL.CONC).col(0.93, 0.92, 0.88, 1); mb.cyl(sx * 27, -6, 0, 13.5, 13.5, 36, 32, false); mb.lay(-1).col(0.86, 0.85, 0.81, 1); mb.lathe(sx * 27, 30, 0, [[13.5, 0], [13.9, 0.2], [13.9, 1], [13, 1.2], [11.6, 4.4], [8.6, 7.4], [4.6, 9.2], [0.1, 9.8]], 32); mb.lay(PL.CONC).col(0.8, 0.82, 0.82, 1); mb.box(sx * 27, 5, -19, 15, 12, 9, 8); mb.box(sx * 27 + 14, 8, 6, 5, 14, 8, 8); mb.lay(-1).col(0.92, 0.9, 0.86, 0.6); mb.cyl(sx * 27 + 14, 20, 6, 1.1, 1.1, 24, 10, false); }
    mb.lay(PL.CORR).col(0.62, 0.72, 0.8, 0.6); mb.box(0, 6, -44, 58, 12, 14, 4); mb.lay(PL.CONC).col(0.88, 0.87, 0.83, 1); mb.box(0, 1, 22, 44, 7, 6, 6);
  },
  // 墾丁國家公園牌樓：四柱三間、黃瓦
  parkgate(mb, it) {
    const C = 7.6, S = 13.2, y0 = groundY(it.x, it.z) - it.y, m0 = subM(mb, 0, y0, 0);
    for (const x of [-S, -C, C, S]) { const big = Math.abs(x) === C, h = big ? 9.2 : 6.2; mb.lay(PL.STONE).col(0.9, 0.9, 0.87, 1); mb.box(x, 0.2, 0, 0.95, 1.4, 0.95, 2); mb.lay(PL.CONC).col(0.97, 0.96, 0.93, 1); mb.box(x, 1.6 + h / 2, 0, 0.55, h / 2, 0.55, 3); mb.lay(-1).col(0.72, 0.13, 0.08, 0.6); mb.box(x, h + 0.7, 0, 0.62, 0.28, 0.62); }
    const beam = (x0, x1, y, h) => { mb.lay(PL.FRIEZE).col(1, 1, 1, 1); mb.box((x0 + x1) / 2, y, 0, (x1 - x0) / 2, h, 0.34, 3); };
    beam(-C, C, 10.1, 0.42); beam(-C, C, 7.3, 0.3); for (const sx of [-1, 1]) { beam(Math.min(sx * C, sx * S), Math.max(sx * C, sx * S), 7.0, 0.36); beam(Math.min(sx * C, sx * S), Math.max(sx * C, sx * S), 5.4, 0.24); }
    roofSwallow(mb, C * 2 + 1.6, 2.2, 10.9, 1.9, PL.TILE_O, 0.9, 1); for (const sx of [-1, 1]) { const m1 = subM(mb, sx * (C + S) / 2, 0, 0); roofSwallow(mb, S - C + 1, 1.8, 7.7, 1.4, PL.TILE_O, 0.7, 0.8); mb.m = m1; }
    const uv = cellUV(0, 2, 2); mb.lay(PL.GATEPL).col(1, 1, 1, 1); for (const k of [1, -1]) mb.q4([-4.6 * k, 7.65, 0.42 * k], [4.6 * k, 7.65, 0.42 * k], [4.6 * k, 9.65, 0.42 * k], [-4.6 * k, 9.65, 0.42 * k], uv[0] + 0.005, uv[1] + 0.165, uv[2] - 0.005, uv[3] - 0.165);
    mb.m = m0;
  },
  // 鵬灣跨海大橋：如揚帆的單塔斜張，塔柱自橋面兩側升起、向後傾斜
  pylon(mb) {
    const H = 47, cz = t => -13 * Math.pow(t, 1.5) + 3 * Math.sin(t * PI), hx = t => t < 0.52 ? lerp(8.4, 1.15, Math.pow(t / 0.52, 0.9)) : lerp(1.15, 0.45, (t - 0.52) / 0.48), pw = t => lerp(1.25, 0.55, t), pd = t => lerp(2.3, 1.1, t), y = t => lerp(-9, H, t), N = 22;
    mb.lay(-1).col(0.93, 0.94, 0.94, 0.75);
    for (const sx of [-1, 1]) for (let j = 0; j < N; j++) { const a = j / N, b = (j + 1) / N, R4 = t => { const x = sx * hx(t), w = pw(t), d = pd(t); return [[x - w, y(t), cz(t) + d], [x + w, y(t), cz(t) + d], [x + w, y(t), cz(t) - d], [x - w, y(t), cz(t) - d]]; }, A = R4(a), B = R4(b); for (let k = 0; k < 4; k++) { const q = (k + 1) % 4; mb.q4(A[k], A[q], B[q], B[k], 0, a * 14, 0.6, b * 14); } if (j === N - 1) mb.q4(B[0], B[1], B[2], B[3]); }
    mb.lay(PL.CONC).col(0.93, 0.93, 0.91, 1); mb.box(0, -3.4, 0.4, 9.2, 0.9, 1.8, 4); for (const sx of [-1, 1]) mb.box(sx * 8.4, -13, 0.4, 3.4, 5, 4.4, 4);
    mb.lay(-1).col(0.82, 0.84, 0.86, 0.6);
    const tube = (p, q, r) => { const dx = q[0] - p[0], dy = q[1] - p[1], dz = q[2] - p[2], l = Math.hypot(dx, dy, dz), ux = dz / l, uz = -dx / l, vx = 0, vy = 1; const e = [[ux * r, 0, uz * r], [-ux * r * 0.5 + vx, r * 0.87 * vy, -uz * r * 0.5], [-ux * r * 0.5, -r * 0.87, -uz * r * 0.5]]; for (let k = 0; k < 3; k++) { const a = e[k], b = e[(k + 1) % 3]; mb.q4([p[0] + a[0], p[1] + a[1], p[2] + a[2]], [p[0] + b[0], p[1] + b[1], p[2] + b[2]], [q[0] + b[0], q[1] + b[1], q[2] + b[2]], [q[0] + a[0], q[1] + a[1], q[2] + a[2]]); } };
    for (let c = 0; c < 11; c++) for (const sx of [-1, 1]) { const t = 0.55 + c * 0.041, top = [sx * hx(t) * 0.9, y(t), cz(t)]; for (const dir of [1, -1]) { const L = dir > 0 ? 22 + c * 15 : 26 + c * 10, tr = trackAt(clamp(GEO.cur.bridge + L, 0, S_END), {}); const dy = tr.y - trackAt(GEO.cur.bridge, {}).y; const wx = tr.x + tr.nx * sx * (tr.hw + 1.75), wz = tr.z + tr.nz * sx * (tr.hw + 1.75), m = mb.m, rx = wx - m[12], rz = wz - m[14]; tube([m[0] * rx + m[2] * rz, dy + 0.2, m[8] * rx + m[10] * rz], top, 0.115); } }
  },
  // 遊艇會館：出挑樓板、列柱、弧形屋頂
  clubhouse(mb) {
    const W = 15, D = 6, z0 = -D;
    mb.lay(PL.CONC).col(0.9, 0.89, 0.86, 1); mb.box(0, 0.15, z0 + 0.6, W + 3.2, 0.3, D + 3.4, 5);
    mb.lay(PL.GLASS).col(1, 1, 1, 0.6); mb.box(0, 2.35, z0 - 0.4, W - 1.4, 1.95, D - 1.2, 5, 51); mb.box(-1.5, 6.1, z0 - 0.9, W - 3.6, 1.6, D - 2, 5, 51);
    mb.lay(-1).col(0.95, 0.95, 0.94, 0.7); mb.box(0, 4.4, z0 + 0.3, W + 1.4, 0.17, D + 1.9); mb.box(W - 2.6, 2.3, z0 - 0.4, 1.4, 2.1, D - 0.9); mb.box(W - 3.4, 6.1, z0 - 1.4, 0.35, 1.75, D - 1);
    for (let k = -3; k <= 3; k++) mb.cyl(k * 4.8, 0.3, z0 + D + 1.5, 0.17, 0.17, 4, 12, false);
    mb.col(0.78, 0.8, 0.82, 0.3); for (const y of [4.95, 5.4]) { mb.box(0, y, z0 + D + 2.05, W + 1.2, 0.025, 0.025); for (const sx of [-1, 1]) mb.box(sx * (W + 1.25), y, z0 + 0.3, 0.025, 0.025, D + 1.75); }
    for (let k = -10; k <= 10; k++) mb.box(k * (W + 1.2) / 10, 5, z0 + D + 2.05, 0.02, 0.42, 0.02);
    const N = 18, X = t => lerp(-W - 0.6, W + 2.2, t), Y = t => 7.9 + 1.7 * Math.sin(t * PI * 0.86 + 0.18) - t * 0.5, zf = z0 + D + 1.4, zb = z0 - D - 0.2; // 弧形屋頂
    mb.col(0.96, 0.96, 0.95, 0.7); for (let j = 0; j < N; j++) { const a = j / N, b = (j + 1) / N, xa = X(a), xb = X(b), ya = Y(a), yb = Y(b), th = 0.24; mb.q4([xa, ya, zf], [xb, yb, zf], [xb, yb, zb], [xa, ya, zb]); mb.q4([xa, ya - th, zb], [xb, yb - th, zb], [xb, yb - th, zf], [xa, ya - th, zf]); mb.q4([xa, ya - th, zf], [xb, yb - th, zf], [xb, yb, zf], [xa, ya, zf]); mb.q4([xb, yb - th, zb], [xa, ya - th, zb], [xa, ya, zb], [xb, yb, zb]); }
    for (let k = 0; k < 6; k++) { const t = 0.1 + k * 0.16; mb.cyl(X(t), 4.5, zf - 0.8, 0.09, 0.09, Y(t) - 4.6, 8, false); }
    mb.lay(PL.WOOD).col(0.92, 0.88, 0.82, 1); mb.box(0, 0.33, z0 + D + 2.4, W + 3, 0.03, 1.5, 2);
  },
  // 遊艇碼頭：浮動棧橋與停泊的船
  marina(mb, it, R) {
    let sh = 6; while (sh < 70 && groundY(it.x + mb.m[8] * sh, it.z + mb.m[10] * sh) < 0.5) sh += 1; // 岸邊到棧橋的引橋
    mb.lay(PL.WOOD).col(0.95, 0.92, 0.86, 1); mb.box(0, 0.75, (sh - 8) / 2, 1.5, 0.1, (sh + 10) / 2, 2); mb.lay(-1).col(0.93, 0.93, 0.92, 0.3); for (const sx of [-1, 1]) for (const y of [1.25, 1.7]) mb.box(sx * 1.48, y, (sh - 8) / 2, 0.03, 0.03, (sh + 10) / 2);
    const D = z => { mb.lay(PL.WOOD).col(0.95, 0.92, 0.86, 1); return z; };
    D(); mb.box(0, 0.62, -9, 34, 0.12, 1.6, 2); mb.lay(-1).col(0.85, 0.86, 0.86, 1); mb.box(0, 0.35, -9, 33.8, 0.2, 1.4);
    for (let p = -2; p <= 2; p++) { const x = p * 15; D(); mb.box(x, 0.6, -29, 1.0, 0.1, 19, 2); mb.lay(-1).col(0.82, 0.83, 0.83, 1); mb.box(x, 0.32, -29, 0.85, 0.2, 18.8); mb.col(0.93, 0.93, 0.92, 0.6); for (let k = 0; k < 4; k++) mb.cyl(x + 1.15, -4, -14 - k * 10.5, 0.16, 0.16, 6.4, 8, true);
      for (let k = 0; k < 4; k++) for (const sx of [-1, 1]) { if (R() < 0.16) continue; const L = 7.5 + R() * 4.5; yacht(mb, R, x + sx * (1.6 + L * 0.5), 0.12, -14.5 - k * 9.4 + (R() - 0.5), sx > 0 ? PI / 2 : -PI / 2, Math.min(L, 11.2), R() < 0.55 ? 1 : 0); } }
    mb.lay(-1).col(0.95, 0.95, 0.94, 0.6); for (const sx of [-1, 1]) mb.box(sx * 34, 1.2, -9, 0.08, 0.7, 1.6);
  },
  boat(mb, it, R) { yacht(mb, R, 0, 0.1, 0, R() * TAU, it.L || 9, it.sail === undefined ? 2 : it.sail); },
  umbrellas(mb, it, R) { for (let k = 0; k < it.n; k++) { const x = (k - (it.n - 1) / 2) * 4.3 + (R() - 0.5) * 1.4, z = (R() - 0.5) * 5, wx = mb.m[0] * x + mb.m[8] * z + it.x, wz = mb.m[2] * x + mb.m[10] * z + it.z, gy = groundY(wx, wz); if (gy < ROUTE.sea + 0.55) continue; const m0 = subM(mb, 0, gy - it.y, 0); beachUmbrella(mb, R, x, z); mb.m = m0; } },
  // 魚塭水車：增氧打起的白色水花
  aerator(mb) {
    mb.lay(-1).col(0.1, 0.3, 0.62, 0.6); for (const sx of [-1, 1]) mb.box(sx * 0.75, 0.12, 0, 0.2, 0.13, 0.95); mb.col(0.7, 0.72, 0.74, 0.3); mb.box(0, 0.42, 0, 1.6, 0.03, 0.03); mb.box(0, 0.5, 0, 0.2, 0.16, 0.24);
    for (const sx of [-1.45, 1.45]) { mb.col(0.16, 0.4, 0.7, 0.6); for (let k = 0; k < 8; k++) { const a = k / 8 * TAU; mb.q4([sx - 0.16, 0.42 + Math.sin(a) * 0.1, Math.cos(a) * 0.1], [sx + 0.16, 0.42 + Math.sin(a) * 0.1, Math.cos(a) * 0.1], [sx + 0.16, 0.42 + Math.sin(a) * 0.42, Math.cos(a) * 0.42], [sx - 0.16, 0.42 + Math.sin(a) * 0.42, Math.cos(a) * 0.42]); } mb.col(0.94, 0.96, 0.97, 1); mb.ellipsoid(sx, 0.12, 0.55, 0.34, 0.26, 0.55, 8, 5); mb.ellipsoid(sx, 0.06, 1.4, 0.4, 0.12, 0.7, 8, 4); }
  }
});
// 沿線街道家具：沙灘傘、攤車、路燈、橋墩、魚塭水車、賽道看板
function buildFurniture(mbAt) {
  const R = mulberry32(8123), tr = {}, put = (s, d, face, y) => { const f = roadFrame(s, d, face); f.m[13] = y === undefined ? groundY(f.x, f.z) : y; const mb = mbAt(s); mb.m = f.m; return mb; };
  for (let s = 130; s < S_END - 20; s += 2) {
    const zn = zoneOf(s), i = s / DS | 0, br = ROUTE.bridge(s), hw = TR.hw[i];
    if (br > 0.5 && s % 40 === 0) { trackAt(s, tr); const gy = Math.min(gridH(tr.x, tr.z), ROUTE.sea) - 3, top = tr.y - 2.5, mb = mbAt(s); mb.m = frameM(tr.x, 0, tr.z, tr.tx, tr.tz); mb.lay(PL.CONC).col(0.86, 0.86, 0.84, 1); mb.box(0, (gy + top - 0.6) / 2, 0, 1.9, (top - 0.6 - gy) / 2, 0.8, 4, 51); mb.box(0, top - 0.55, 0, hw - 0.2, 0.55, 1.0, 4); mb.m = null; }
    const lampStep = zn.lamps || (br > 0.5 ? 32 : 0);
    if (lampStep && s % lampStep === 0 && !inJunction(s, 10)) for (const sg of [1, -1]) { if (br < 0.5 && br > 0.02) continue; if (br < 0.5 && zn.lampSide && zn.lampSide !== sg) continue; const mb = put(s, sg * (hw + (br > 0.5 ? 1.75 : BARRIER_OFF + 0.75)), 2, br > 0.5 ? TR.y[i] : undefined); lampPost(mb, br > 0.5 ? 2 : 2.4); mb.m = null; }
    if (zn.stalls && s % 6 === 0 && !inJunction(s, 9)) for (const sg of [1, -1]) { if (R() > zn.stalls) continue; const f = roadFrame(s, sg * (hw + 3.1), 2); if (ROUTE.streetSkip(s, sg)) continue; const mb = put(s, sg * (hw + 3.1), 2, TR.y[i] + 0.02); stall(mb, R, 2.4 + R() * 1.2); mb.m = null; }
    if (zn.circuit && s % 12 === 0 && s < S_END - 30) for (const sg of [1, -1]) { let c = 0; for (let q = -5; q <= 5; q++) c = Math.max(c, Math.abs(TR.k[clamp(i + q, 0, TR.n - 1)])); if (c > 0.0085 || R() < 0.12) continue; const mb = put(s, sg * (hw + BARRIER_OFF + 0.9), 2), uv = cellUV((s / 36 | 0) * 3 % 8, 2, 4); mb.lay(PL.BOARD).col(1, 1, 1, 1); mb.q4([-5.6, 0.1, 0], [5.6, 0.1, 0], [5.6, 1.25, 0], [-5.6, 1.25, 0], uv[0], uv[1] + 0.02, uv[2], uv[3] - 0.02); mb.lay(-1).col(0.5, 0.52, 0.54, 0.3); mb.q4([5.6, 0.1, -0.05], [-5.6, 0.1, -0.05], [-5.6, 1.25, -0.05], [5.6, 1.25, -0.05]); mb.m = null; }
  }
}
