// ───────────────────────── 高山路線專用：植物與路牌貼圖 ─────────────────────────
// 第一次選到高山路線時才製作（不拖慢開場），做好後一直留著；其他路線用不到，畫面與速度都不受影響。
const ALP = { ready: false, t: {} };
Object.assign(LEAF, { FIR: 24, JUNI: 25, RHOW: 26, RHOR: 27, YUSH: 28, LILY: 29 }); // buildLeafTex 替這幾層預留了位置
function alpineLeaves() {
  const S = 256, L = [];
  const blossom = (P, x, y, r, c0, c1, R) => { const a0 = R() * TAU; for (let k = 0; k < 5; k++) { const a = a0 + k / 5 * TAU, g = 0.9 + R() * 0.12; P.dot(x + Math.cos(a) * r * 0.62, y + Math.sin(a) * r * 0.62, r * 0.56, rgb(c0[0] * g, c0[1] * g, c0[2] * g)); } P.dot(x, y, r * 0.3, rgb(...c1)); };
  // 24 冷杉枝條：左邊接樹幹、右邊是枝梢，小枝平展、短針葉密生
  L.push(mkLeafLayer(S, rgb(38, 58, 38), 31, (P, R) => {
    const twig = (x0, y0, a, l, g0) => { const x1 = x0 + Math.cos(a) * l, y1 = y0 + Math.sin(a) * l; P.line(x0, y0, x1, y1, 2, rgb(74, 62, 46)); const n = Math.round(l / 2);
      for (let i = 0; i < n; i++) { const f = i / n, g = g0 * (0.74 + R() * 0.46), nl = (8 + R() * 4) * (1 - f * 0.45), tip = f > 0.8 && R() < 0.6; for (const sd of [-1, 1]) { const la = a + sd * (1 - f * 0.5 + R() * 0.3), px = lerp(x0, x1, f), py = lerp(y0, y1, f); P.line(px, py, px + Math.cos(la) * nl, py + Math.sin(la) * nl, 1.5, tip ? rgb(66 * g, 92 * g, 52 * g) : rgb(38 * g, 64 * g, 42 * g)); } } };
    twig(2, S / 2, 0, S - 14, 0.95);
    for (let i = 0; i < 20; i++) { const f = 0.02 + i / 20 * 0.88, l = 16 + 98 * Math.pow(1 - f, 0.7) * (0.74 + R() * 0.4); for (const sd of [-1, 1]) { const a = sd * (1.02 - f * 0.36 + R() * 0.2), x0 = 2 + f * (S - 16), g = 0.84 + R() * 0.32; twig(x0, S / 2, a, l, g); if (l > 46) for (const q of [0.38, 0.66]) twig(x0 + Math.cos(a) * l * q, S / 2 + Math.sin(a) * l * q, a - sd * (0.62 + R() * 0.2), l * (0.5 - q * 0.3), g); } }
  }));
  // 25 玉山圓柏：鱗葉密生的短枝，灰綠色
  L.push(mkLeafLayer(S, rgb(64, 80, 54), 32, (P, R) => {
    for (let t = 0; t < 74; t++) { const a = R() * TAU, r = Math.sqrt(R()) * S * 0.38, x0 = S / 2 + Math.cos(a) * r, y0 = S / 2 + Math.sin(a) * r, la = a + (R() - 0.5) * 1.5, l = 22 + R() * 16, g = 0.68 + R() * 0.55, x1 = x0 + Math.cos(la) * l, y1 = y0 + Math.sin(la) * l; P.line(x0, y0, x1, y1, 3.4, rgb(58 * g, 74 * g, 50 * g));
      for (let i = 0; i < 9; i++) { const f = 0.15 + i / 9 * 0.9, sd = i % 2 ? 1 : -1, sl = 11 * (1 - f * 0.4); P.line(lerp(x0, x1, f), lerp(y0, y1, f), lerp(x0, x1, f) + Math.cos(la + sd * 0.7) * sl, lerp(y0, y1, f) + Math.sin(la + sd * 0.7) * sl, 2.6, rgb(74 * g, 92 * g, 60 * g)); } }
  }));
  // 26 玉山杜鵑：革質長葉輪生，枝頂一球白花、花苞帶粉紅
  L.push(mkLeafLayer(S, rgb(62, 84, 46), 33, (P, R) => {
    const W = []; for (let t = 0; t < 24; t++) { const a = t * 2.39996, r = Math.sqrt((t + 0.5) / 24) * S * 0.37; W.push([S / 2 + Math.cos(a) * r + (R() - 0.5) * 10, S / 2 + Math.sin(a) * r + (R() - 0.5) * 10]); }
    for (const [x, y] of W) { const n = 9 + (R() * 3 | 0), g0 = 0.72 + R() * 0.45; for (let i = 0; i < n; i++) { const la = i / n * TAU + R() * 0.4, g = g0 * (0.82 + R() * 0.36); P.leaf(x, y, 27 + R() * 9, 6.2, la, rgb(50 * g, 80 * g, 40 * g), rgb(96 * g, 116 * g, 70 * g)); } }
    W.forEach(([x, y], t) => { if (t % 5 > 2) return; const pk = R() < 0.4; for (let k = 0; k < 9; k++) { const a = k * 2.4, r = Math.sqrt(k / 9) * 13; blossom(P, x + Math.cos(a) * r, y + Math.sin(a) * r, 7.4, pk ? [240, 208, 210] : [246, 240, 232], pk ? [214, 142, 156] : [226, 206, 178], R); } });
  }));
  // 27 紅毛杜鵑：小葉、滿樹桃紅小花
  L.push(mkLeafLayer(S, rgb(84, 76, 46), 34, (P, R) => {
    for (let i = 0; i < 260; i++) { const a = R() * TAU, r = Math.sqrt(R()) * S * 0.44, g = 0.68 + R() * 0.6; P.leaf(S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 15 + R() * 7, 4.6, R() * TAU, rgb(64 * g, 84 * g, 40 * g), null); }
    for (let i = 0; i < 74; i++) { const a = R() * TAU, r = Math.sqrt(R()) * S * 0.42, g = 0.86 + R() * 0.26; blossom(P, S / 2 + Math.cos(a) * r, S / 2 + Math.sin(a) * r, 7.6 + R() * 2, [214 * g, 62 * g, 98 * g], [150, 28, 60], R); }
  }));
  // 28 玉山箭竹：一叢叢直立的矮竹。只畫深淺，顏色跟著地表的草色走（見 alpGrass）
  L.push(mkLeafLayer(S, rgb(140, 142, 118), 35, (P, R) => {
    for (let i = 0; i < 92; i++) { const u = 0.03 + R() * 0.94, x0 = S * u, top = 1 - Math.pow(Math.abs(u * 2 - 1), 2.1) * 0.66, h = S * (0.34 + R() * 0.62) * top, a = (R() - 0.5) * 0.44 + (u - 0.5) * 0.66, x1 = x0 + Math.sin(a) * h, y1 = S - h, g0 = 0.56 + R() * 0.5 * (1 - i / 260); P.line(x0, S - 1, x1, y1, 1.5, rgb(140 * g0, 136 * g0, 100 * g0));
      for (let k = 0; k < 8; k++) { const f = 0.22 + k / 8 * 0.8, g = g0 * (0.84 + R() * 0.34), dry = R() < 0.16, la = -PI / 2 + a + (k % 2 ? 1 : -1) * (0.26 + R() * 0.55); P.leaf(lerp(x0, x1, f), lerp(S, y1, f), 24 + R() * 20, 3.3, la, dry ? rgb(206 * g, 188 * g, 138 * g) : rgb(158 * g, 166 * g, 122 * g), null); } }
  }));
  // 29 臺灣百合：細葉莖頂開白色喇叭花
  L.push(mkLeafLayer(S, rgb(120, 136, 80), 36, (P, R) => {
    for (let i = 0; i < 5; i++) { const x0 = S * (0.28 + R() * 0.44), h = S * (0.62 + R() * 0.24), a = (x0 / S - 0.5) * 1.1, x1 = x0 + Math.sin(a) * h * 0.5, y1 = S - h; P.curve(x0, S - 2, x0, S - h * 0.5, x1, y1, 3, rgb(104, 124, 62)); for (let k = 0; k < 15; k++) { const f = 0.05 + k / 15 * 0.8, g = 0.8 + R() * 0.3; P.leaf(lerp(x0, x1, f * f), lerp(S, y1, f), 32 + R() * 14, 2.6, -PI / 2 + (k % 2 ? 1 : -1) * (0.7 + R() * 0.5), rgb(92 * g, 122 * g, 56 * g), null); }
      for (const sd of i % 2 ? [1] : [-1, 1]) { const la = sd > 0 ? 0.1 : PI - 0.1; for (let q = -1; q <= 1; q++) P.leaf(x1, y1, 44, 9, la + q * 0.3, rgb(246, 244, 236), rgb(222, 214, 196)); P.dot(x1 + Math.cos(la) * 36, y1 + Math.sin(la) * 36, 7, rgb(250, 248, 240)); } }
  }));
  return L;
}
// 合歡山路線的路牌與石材貼圖（補在建物貼圖陣列的預留層）
Object.assign(PL, { BROWN3: 40, HHS: 41, SLATE: 42, CLIFF: 43 });
function alpineSigns() {
  const S = 512, R = mulberry32(1414), C = () => { const c = mkCanvas(S); return [c, c.getContext('2d')]; }, out = []; let c, x;
  const text = (s, px, py, size, col, wgt = '700', maxW) => { x.font = `${wgt} ${size}px ${CJK}`; x.fillStyle = col; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(s, px, py, maxW); }, down = (s, px, y0, dy, size, col, wgt) => [...s].forEach((q, i) => text(q, px, y0 + i * dy, size, col, wgt));
  const plate = (x0, y0, w, h, bg, edge, r = 10, lw = 4) => { x.fillStyle = bg; x.beginPath(); x.roundRect(x0, y0, w, h, r); x.fill(); x.strokeStyle = edge; x.lineWidth = lw; x.beginPath(); x.roundRect(x0 + 7, y0 + 7, w - 14, h - 14, r * 0.7); x.stroke(); };
  // 40 觀光指示（棕底，2×4）
  [c, x] = C(); ['昆陽', '合歡主峰登山口', '武嶺', '松雪樓', '合歡尖山登山口', '石門山登山口', '克難關', '小風口'].forEach((d, i) => { const ox = (i % 2) * 256, oy = (i / 2 | 0) * 128; plate(ox + 6, oy + 14, 244, 100, '#6b3f1d', '#fff'); text(d, ox + 128, oy + 66, d.length > 4 ? 30 : 38, '#fff', '700', 214); }); out.push(c);
  // 41 省道盾牌、石碑、匾額與各種木牌（各區塊的位置見 11c_hehuan 的 HHB）
  [c, x] = C();
  x.lineJoin = 'round'; x.beginPath(); x.moveTo(22, 20); x.lineTo(106, 20); x.lineTo(64, 106); x.closePath(); x.strokeStyle = '#fff'; x.lineWidth = 32; x.stroke(); x.strokeStyle = '#0b4ea2'; x.lineWidth = 24; x.stroke(); x.fillStyle = '#0b4ea2'; x.fill(); text('14', 64, 40, 50, '#fff', '800'); text('甲', 64, 82, 32, '#fff', '800');
  x.fillStyle = '#f2efe7'; x.fillRect(136, 4, 120, 224); for (let i = 0; i < 26; i++) { x.strokeStyle = `rgba(120,118,112,${0.05 + R() * 0.12})`; x.lineWidth = 1 + R() * 2; x.beginPath(); const y = 4 + R() * 224; x.moveTo(136, y); x.bezierCurveTo(176, y + R() * 50 - 25, 216, y + R() * 50 - 25, 256, y + R() * 40 - 20); x.stroke(); }
  for (const [y, h, k] of [[4, 9, '#e0b23a'], [13, 5, '#2c5da6'], [214, 5, '#2c5da6'], [219, 9, '#e0b23a']]) { x.fillStyle = k; x.fillRect(136, y, 120, h); } down('武嶺', 214, 74, 72, 62, '#1b1b1d', '800'); down('標高', 160, 56, 25, 22, '#1b1b1d'); text('3275', 160, 112, 20, '#1b1b1d', '800'); down('公尺', 160, 140, 25, 22, '#1b1b1d');
  x.fillStyle = '#a3170f'; x.fillRect(264, 4, 60, 224); x.strokeStyle = '#e2b420'; x.lineWidth = 5; x.strokeRect(269, 9, 50, 214); down('松雪樓', 294, 52, 64, 42, '#f5d24e', '800');
  x.fillStyle = '#4a3322'; x.fillRect(332, 4, 60, 224); down('武嶺', 362, 62, 66, 46, '#f4efe2', '800'); text('3275 m', 362, 190, 17, '#f4efe2', '700');
  for (const [s, oy] of [['昆陽', 4], ['小風口', 120]]) { x.fillStyle = '#9a968e'; x.fillRect(400, oy, 108, 108); for (let i = 0; i < 300; i++) { x.fillStyle = R() < 0.5 ? 'rgba(40,38,34,0.16)' : 'rgba(255,255,255,0.14)'; x.fillRect(400 + R() * 106, oy + R() * 106, 2, 2); } text(s, 454, oy + 56, s.length > 2 ? 33 : 46, '#a81c12', '800'); }
  plate(4, 236, 248, 156, '#0b6b3a', '#fff'); text('↑', 128, 270, 40, '#fff', '800'); text('大禹嶺 太魯閣', 128, 318, 36, '#fff', '700', 222); text('Dayuling・Taroko', 128, 360, 21, '#fff', '500', 222);
  plate(260, 236, 248, 156, '#6b3f1d', '#fff'); text('合歡山', 384, 284, 50, '#fff', '800'); text('國家森林遊樂區', 384, 330, 28, '#fff', '700', 222); text('Hehuanshan', 384, 364, 19, '#fff', '500', 222);
  for (const [s, ox, oy, h] of [['合歡主峰步道', 4, 400, 52], ['石門山步道', 260, 400, 52], ['合歡山管理站', 4, 460, 48], ['遊客中心', 260, 460, 48]]) { x.fillStyle = '#4a3322'; x.fillRect(ox, oy, 248, h); text(s, ox + 124, oy + h / 2 + 2, 34, '#f4efe2', '700', 232); }
  out.push(c);
  // 42 板岩砌石：一層層長短不一的石塊，左右上下都接得起來
  [c, x] = C(); x.fillStyle = '#3c3b3a'; x.fillRect(0, 0, S, S);
  for (let y = 0; y < S;) { const h = S - y < 74 ? S - y : 26 + R() * 34 | 0, o = R() * S; for (let u = 0; u < S - 1;) { const w = S - u < 130 ? S - u : 46 + R() * 84, g = 0.66 + R() * 0.5, t = R() * 14 - 5; for (const k of [0, -S]) { const px = o + u + k; x.fillStyle = rgb(148 * g + t, 146 * g, 142 * g - t); x.beginPath(); x.roundRect(px + 2, y + 2, w - 4, h - 4, 5); x.fill(); x.fillStyle = 'rgba(255,255,255,0.13)'; x.fillRect(px + 5, y + 3, w - 10, 2.5); x.fillStyle = 'rgba(0,0,0,0.2)'; x.fillRect(px + 5, y + h - 6, w - 10, 3); for (let q = 0; q < 3; q++) { x.fillStyle = `rgba(20,20,22,${0.06 + R() * 0.1})`; x.fillRect(px + 4 + R() * w * 0.5, y + 4 + R() * (h - 9), w * (0.2 + R() * 0.3), 1.6); } } u += w; } y += h; }
  for (let i = 0; i < 9000; i++) { x.fillStyle = R() < 0.5 ? '#000' : '#fff'; x.globalAlpha = R() * 0.1; x.fillRect(R() * S, R() * S, 1 + R() * 3, 1 + R() * 3); } x.globalAlpha = 1; out.push(c);
  // 43 天然岩壁：一層層的板岩與零星的直向裂縫（貼的時候橫向拉長，層理才會水平延伸）
  out.push(pixCanvas(S, [[3, 5, 301], [9, 4, 302], [26, 3, 303]], (o, px, py, n, k, h) => {
    const p = py / S * 15 + (n - 0.5) * 2.2, id = ((Math.floor(p) % 15) + 15) % 15, f = p - Math.floor(p), m = hash2(px, py, 305), q = hash2(id, 3, 304), g = (0.72 + 0.4 * q) * (0.66 + 0.34 * smooth(0, 0.1 + 0.25 * q, f)) * (0.74 + 0.52 * h) * (0.86 + 0.28 * k) * (1 - 0.42 * smooth(0.6, 0.7, k) * (1 - smooth(0, 0.035, Math.abs(h - 0.5)))) + (m - 0.5) * 0.09, w = hash2(id, 9, 306) * 14;
    o[0] = (152 + w * 0.5) * g; o[1] = 147 * g; o[2] = (138 - w * 0.5) * g; }));
  return out;
}
// 枝條卡片：從 (x, y, z) 朝方位 a、仰角 e 伸出；roll 讓枝面左右傾斜，從側面看才不會變成一條線
function vbSpray(vb, x, y, z, a, e, len, w, roll, layer, t, k0, k1, sw) {
  const c = Math.cos(a), s = Math.sin(a), ce = Math.cos(e), se = Math.sin(e), dx = c * ce, dz = s * ce, cr = Math.cos(roll) * w / 2, sr = Math.sin(roll) * w / 2, ux = -s * cr - c * se * sr, uy = ce * sr, uz = c * cr - s * se * sr;
  const q = (f, v, k, g) => vb.v(x + dx * len * f + ux * v, y + se * len * f + uy * v, z + dz * len * f + uz * v, c * 0.62 * g + ux * v * 0.25, 0.62, s * 0.62 * g + uz * v * 0.25, f, v * 0.5 + 0.5, layer, t[0] * k, t[1] * k, t[2] * k, sw * (0.3 + 0.7 * f));
  const i0 = q(0, -1, k0, 0.5), i1 = q(1, -1, k1, 1), i2 = q(1, 1, k1, 1), i3 = q(0, 1, k0, 0.5); vb.quad(i0, i1, i2, i3);
}
// 板岩塊：八個角各自歪一點的扁方塊，六面各自的平面法線
function vbSlab(vb, R, cx, cy, cz, hx, hy, hz, ry, tilt, g) {
  const c = Math.cos(ry), s = Math.sin(ry), ct = Math.cos(tilt), st = Math.sin(tilt), P = [];
  for (let k = 0; k < 8; k++) { const x = (k & 1 ? 1 : -1) * hx * (0.78 + R() * 0.34), y = (k & 2 ? 1 : -1) * hy * (0.8 + R() * 0.3), z = (k & 4 ? 1 : -1) * hz * (0.78 + R() * 0.34), X = x * ct - y * st, Y = x * st + y * ct; P.push([cx + X * c + z * s, cy + Y, cz - X * s + z * c]); }
  for (const [a, b, d, e] of [[1, 5, 7, 3], [4, 0, 2, 6], [2, 3, 7, 6], [5, 4, 6, 7], [0, 1, 3, 2]]) { const A = P[a], B = P[b], D = P[e], ux = B[0] - A[0], uy = B[1] - A[1], uz = B[2] - A[2], vx = D[0] - A[0], vy = D[1] - A[1], vz = D[2] - A[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.hypot(nx, ny, nz) || 1, f = nx * (A[0] - cx) + ny * (A[1] - cy) + nz * (A[2] - cz) < 0 ? -1 : 1; nx *= f / l; ny *= f / l; nz *= f / l;
    const k = g * (0.84 + R() * 0.16), id = [a, b, d, e].map((q, i) => vb.v(P[q][0], P[q][1], P[q][2], nx, ny, nz, i === 1 || i === 2 ? 0.9 : 0.1, i > 1 ? 0.5 + hy : 0.5 - hy, LEAF.STONE, k * 0.98, k * 0.97, k, 0)); vb.quad(id[0], id[1], id[2], id[3]); }
}
// 任意方向的樹枝（vbTube 的斷面是水平的，橫枝會變扁）
function vbLimb(vb, p, q, r0, r1, sides, g) {
  const d = [q[0] - p[0], q[1] - p[1], q[2] - p[2]], l = Math.hypot(d[0], d[1], d[2]) || 1; for (let k = 0; k < 3; k++) d[k] /= l;
  const e = Math.abs(d[1]) < 0.8 ? [0, 1, 0] : [1, 0, 0], u = [e[1] * d[2] - e[2] * d[1], e[2] * d[0] - e[0] * d[2], e[0] * d[1] - e[1] * d[0]], m = Math.hypot(u[0], u[1], u[2]); for (let k = 0; k < 3; k++) u[k] /= m;
  const v = [d[1] * u[2] - d[2] * u[1], d[2] * u[0] - d[0] * u[2], d[0] * u[1] - d[1] * u[0]], I = [];
  for (let a = 0; a <= sides; a++) { const t = a / sides * TAU, c = Math.cos(t), s = Math.sin(t), n = [u[0] * c + v[0] * s, u[1] * c + v[1] * s, u[2] * c + v[2] * s]; for (const [P, r, w] of [[p, r0, 0], [q, r1, 1]]) I.push(vb.v(P[0] + n[0] * r, P[1] + n[1] * r, P[2] + n[2] * r, n[0], n[1], n[2], a / sides, w * l * 0.3, LEAF.STONE, g, g, g, 0.1 * w)); }
  for (let a = 0; a < sides; a++) vb.quad(I[a * 2], I[a * 2 + 1], I[a * 2 + 3], I[a * 2 + 2]);
}
const SPECIES_ALP = {
  // 台灣冷杉：塔形，枝條一層層平展、末端微微下垂
  fir: (R, L) => { const vb = new VB(), h = 10.5 + R() * 5, rad = 2.25 + R() * 0.55, y0 = 0.6 + R() * 1.1, lean = (R() - 0.5) * 0.6, hi = L.n > 0.9, nl = hi ? 15 : L.n > 0.3 ? 9 : 7, nb = hi ? 6 : 4;
    vbTube(vb, [[0, -0.7, 0, 0.3], [0, h * 0.3, 0, 0.2], [lean * 0.5, h * 0.65, 0, 0.11], [lean, h, 0, 0.015]], L.sides, LEAF.BARK, 0.62, 0.58, 0.54);
    for (let i = 0; i < nl; i++) { const f = i / (nl - 1), y = lerp(y0, h - 0.75, Math.pow(f, 0.94)), r = (rad * Math.pow(1 - f, 0.8) + 0.45) * (0.84 + R() * 0.3), a0 = R() * TAU;
      for (let k = 0; k < nb; k++) { const len = r * (0.82 + R() * 0.34), tv = (0.86 + R() * 0.26) * (0.84 + 0.16 * f); vbSpray(vb, lean * f, y + (R() - 0.5) * 0.3, 0, a0 + k / nb * TAU + (R() - 0.5) * 0.5, lerp(-0.36, 0.42, Math.pow(f, 1.7)) + (R() - 0.5) * 0.2, len, len * (hi ? 0.86 : 1.2), (k & 1 ? 1 : -1) * (0.3 + R() * 0.5), LEAF.FIR, [0.84, 0.86, 0.84], tv * 0.5, tv, 0.25 + 0.45 * f); } }
    for (let k = 0; k < (hi ? 26 : 8); k++) { const f = Math.pow(R(), 1.2), a = R() * TAU, rr = rad * Math.pow(1 - f, 0.8) * 0.5, sz = (1.5 - f * 0.7) * (hi ? 1 : 1.5); vbHang(vb, lean * f + Math.cos(a) * rr, lerp(y0 + 0.3, h - 1.3, f), Math.sin(a) * rr, sz, sz * 0.8, LEAF.FIR, [0.84, 0.86, 0.84], 0.62 + R() * 0.2, R, Math.cos(a), 0.5, Math.sin(a)); }
    for (let k = 0; k < 3; k++) vbSpray(vb, lean, h - 1.05, 0, k * 2.1, 1.28, 1.35, 0.62, 0, LEAF.FIR, [0.84, 0.86, 0.84], 0.8, 1, 0.7);
    return vb; },
  // 台灣鐵杉：比冷杉寬，枝葉一層層平展、樹頂圓鈍
  hemlock: (R, L) => { const vb = new VB(), h = 11.5 + R() * 4.5, lean = (R() - 0.5) * 1.4, hi = L.n > 0.9, np = hi ? 11 : 7, nb = hi ? 8 : L.n > 0.3 ? 5 : 4, T = [0.95, 0.95, 0.84];
    vbTube(vb, [[0, -0.7, 0, 0.32], [lean * 0.15, h * 0.3, 0, 0.21], [lean * 0.55, h * 0.66, 0, 0.11], [lean, h * 0.96, 0, 0.02]], L.sides, LEAF.BARK, 0.6, 0.55, 0.5);
    for (let i = 0; i < np; i++) { const f = i / (np - 1), y = lerp(h * 0.2, h * 0.95, Math.pow(f, 0.9)), r = (3 * Math.pow(1 - f, 0.52) + 0.7) * (0.74 + R() * 0.42), a0 = R() * TAU, cx = lean * lerp(0.1, 1, f);
      for (let k = 0; k < nb; k++) { const len = r * (0.66 + R() * 0.5), tv = (0.84 + R() * 0.3) * (0.82 + 0.18 * f); vbSpray(vb, cx, y + (R() - 0.5) * 0.35, 0, a0 + k / nb * TAU + (R() - 0.5) * 0.7, lerp(0.02, 0.62, f * f) + (R() - 0.5) * 0.22, len, len * (hi ? 0.74 : 1.1), (k & 1 ? 1 : -1) * (0.22 + R() * 0.4), LEAF.FIR, T, tv * 0.5, tv, 0.25 + 0.45 * f); } }
    for (let k = 0; k < (hi ? 22 : 8); k++) { const f = R(), a = R() * TAU, rr = 1.5 * Math.pow(1 - f, 0.6), sz = (1.7 - f * 0.6) * (hi ? 1 : 1.5); vbHang(vb, lean * f + Math.cos(a) * rr, lerp(h * 0.24, h * 0.86, f), Math.sin(a) * rr, sz, sz * 0.6, LEAF.FIR, T, 0.6 + R() * 0.2, R, Math.cos(a), 0.5, Math.sin(a)); }
    return vb; },
  // 枯立木：銀白色的樹幹與斷枝
  dead: (R, L) => { const vb = new VB(), h = 5.5 + R() * 5, lean = (R() - 0.5) * 1.1, n = L.n > 0.9 ? 16 : 9, at = f => [lean * f * f, h * f, 0];
    for (let k = 0; k < 4; k++) vbLimb(vb, k ? at(k / 4) : [0, -0.6, 0], at((k + 1) / 4), 0.22 - k * 0.05, 0.17 - k * 0.05 + (k === 3 ? 0.01 : 0), Math.max(4, L.sides - 1), 0.95);
    for (let k = 0; k < n; k++) { const f = 0.22 + 0.74 * k / n, a = k * 2.4 + R(), l = (1.15 - f) * 2.2 * (0.35 + R() * 0.9), p = at(f), up = l * (R() * 0.55 - 0.05); vbLimb(vb, p, [p[0] + Math.cos(a) * l, p[1] + up, Math.sin(a) * l], 0.06, 0.018, 3, 0.9); }
    return vb; },
  // 玉山圓柏：被風壓低的矮盤灌叢
  juniper: (R, L) => { const vb = new VB(), h = 0.9 + R() * 0.7, w = 1.5 + R() * 0.9; vbBlob(vb, R, [0, h * 0.42, 0], [w, h * 0.6, w], 40, 0.95, LEAF.JUNI, [0.74, 0.76, 0.7], [0, -h * 0.5, 0], w * 1.1, L); return vb; },
  // 玉山杜鵑（白花）、紅毛杜鵑（桃紅花）
  rhodoW: (R, L) => { const vb = new VB(), h = 1.3 + R() * 0.8, w = 1.15 + R() * 0.55; vbBlob(vb, R, [0, h * 0.5, 0], [w, h * 0.55, w], 34, 1.05, LEAF.RHOW, [0.7, 0.71, 0.69], [0, -h * 0.25, 0], w * 1.15, L); return vb; },
  rhodoR: (R, L) => { const vb = new VB(), h = 0.95 + R() * 0.65, w = 0.95 + R() * 0.5; vbBlob(vb, R, [0, h * 0.5, 0], [w, h * 0.56, w], 32, 0.85, LEAF.RHOR, [0.78, 0.76, 0.76], [0, -h * 0.25, 0], w * 1.15, L); return vb; },
  // 板岩碎塊
  slate: (R, L) => { const vb = new VB(), n = L.n > 0.9 ? 4 : 2; for (let k = 0; k < n; k++) { const s = k ? 0.35 + R() * 0.45 : 1, a = R() * TAU, r = k ? 0.6 + R() * 0.7 : 0; vbSlab(vb, R, Math.cos(a) * r, 0.16 * s, Math.sin(a) * r, 0.85 * s * (0.8 + R() * 0.5), (0.3 + R() * 0.28) * s, 0.6 * s * (0.8 + R() * 0.5), R() * TAU, (R() - 0.5) * 0.7, 0.6 + R() * 0.16); } return vb; }
};
function alpineAssets() {
  if (ALP.ready) return; ALP.ready = true;
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, TEX.leaf); alpineLeaves().forEach((a, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, LEAF.FIR + i, 256, 256, 1, gl.RGBA, gl.UNSIGNED_BYTE, a)); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, TEX.prop); alpineSigns().forEach((c, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, PL.BROWN3 + i, 512, 512, 1, gl.RGBA, gl.UNSIGNED_BYTE, canvasPixels(c))); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  addSpecies(SPECIES_ALP, 900); bakeImpostors();
  VEG.cover.bamboo = { mesh: vbCross(LEAF.YUSH, 1.8, 0.8, 3, [1, 1, 1], 1), fade: 'grass2', tint: 1 };
  VEG.cover.lily = { mesh: vbCross(LEAF.LILY, 0.7, 0.95, 2, [0.76, 0.77, 0.74], 1), fade: 'grass2' };
}
// 路邊的玉山箭竹叢：貼著護欄最密，往坡上漸疏；零星幾株野百合
function alpineCover(ch, s, tr, R) {
  const t2 = ALP.t;
  for (let sd = -1; sd <= 1; sd += 2) for (let k = 0; k < 28; k++) {
    const o = k < 5 ? 0.95 + R() * 1.2 : 2 + Math.pow(R(), 1.6) * 25, d = sd * (tr.hw + o), ss = s + R() * DS; trackAt(ss, t2);
    const x = t2.x + t2.nx * d, z = t2.z + t2.nz * d, gi = gridIdx(x, z), q = R(), sz = R(), rot = R() * TAU, tone = R(); if (gi < 0 || (TG.MASK[gi] & 1)) continue;
    if (k >= 5 && Math.abs(TG.D[gi]) < t2.hw + 0.9) continue; // 髮夾彎：不長到另一段路面上
    const lu = TG.LU[gi]; if (q < (lu === LU.ROCK ? 0.86 : lu === LU.FOREST ? 0.35 : 0)) continue;
    const y = o < 7 ? shoulderY(ss, d, t2, x, z) : gridH(x, z);
    if (k === 27 && q > 0.93) ch.cover.lily.push(x, y - 0.04, z, 0.75 + sz * 0.5, rot, tone, 1, 0);
    else ch.cover.bamboo.push(x, y - 0.08, z, (k < 5 ? 0.42 : 0.72) + sz * 0.5, rot, tone, (gridH(x - 2, z) - gridH(x + 2, z)) / 4, (gridH(x, z - 2) - gridH(x, z + 2)) / 4);
  }
}
// 路邊 150 公尺以外的森林：只種會畫成遠景貼片的距離，讓對面山坡也看得到一棵棵冷杉
function alpineForest(nCh) {
  const ids = SP_ID.fir.concat(SP_ID.hemlock);
  for (let gz = 2; gz < TG.nz - 2; gz++) for (let gx = 2; gx < TG.nx - 2; gx++) {
    const o = gz * TG.nx + gx, ad = Math.abs(TG.D[o]); if (TG.LU[o] !== LU.FOREST || TG.S[o] < 0 || ad < 150 || ad > 410 || TG.MASK[o] & 1 || hash2(gx, gz, 41) > 0.34 - (ad - 150) * 0.0006) continue;
    const x = TG.x0 + (gx + hash2(gx, gz, 42) - 0.5) * TG.cell, z = TG.z0 + (gz + hash2(gx, gz, 43) - 0.5) * TG.cell;
    VEG.chunks[clamp(Math.floor(TG.S[o] / DS / VEG.CHS), 0, nCh - 1)].trees.push(x, gridH(x, z) - 0.3, z, 0.85 + hash2(gx, gz, 44) * 0.5, hash2(gx, gz, 45) * TAU, hash2(gx, gz, 46), ids[hash2(gx, gz, 47) * ids.length | 0]);
  }
}
