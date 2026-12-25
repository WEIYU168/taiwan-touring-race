// ───────────────────────── 地標、建物、護欄、標誌 ─────────────────────────
const PROPS = { chunks: [], detail: [], plan: [], CH: 30, DCH: 10 };
// 小東西（機車、路人、鐵窗、攤位食物）放進 40 m 一段的細節網格，各做精細與簡化兩份：近處畫精細版、稍遠畫簡化版、更遠不畫
function detail(mb, R, fn) {
  const D = mb.dt; if (!D) { fn(mb, R); return; }
  const rec = []; let i = 0; D.hi.m = D.lo.m = mb.m;
  fn(D.hi, () => { const v = R(); rec.push(v); return v; }); fn(D.lo, () => rec[i++]); D.hi.m = D.lo.m = null; // 兩份用同一組亂數
}
function frameM(x, y, z, fx, fz) { return M4.fromBasis(M4.create(), fz, 0, -fx, 0, 1, 0, fx, 0, fz, x, y, z); }
function roadFrame(s, d, face /* 1: 面向來車, 2: 面向道路, 0: 順向 */, yOff = 0) {
  const t = trackAt(s, {}), x = t.x + t.nx * d, z = t.z + t.nz * d, sg = d < 0 ? -1 : 1;
  let fx = t.tx, fz = t.tz;
  if (face === 1) { fx = -t.tx; fz = -t.tz; } else if (face === 2) { fx = -sg * t.nx; fz = -sg * t.nz; }
  return { m: frameM(x, 0, z, fx, fz), x, z, t, fx, fz };
}
const cellUV = (i, cols, rows) => [(i % cols) / cols, 1 - (Math.floor(i / cols) + 1) / rows, (i % cols + 1) / cols, 1 - Math.floor(i / cols) / rows];
function signQuad(mb, w, h, y0, layer, uv, flip) {
  mb.lay(layer).col(1, 1, 1, 1);
  const u0 = flip ? uv[2] : uv[0], u1 = flip ? uv[0] : uv[2];
  mb.q4([-w / 2, y0, 0.03], [w / 2, y0, 0.03], [w / 2, y0 + h, 0.03], [-w / 2, y0 + h, 0.03], u0, uv[1], u1, uv[3]);
  mb.lay(-1).col(0.55, 0.57, 0.58, 0.3); mb.q4([w / 2, y0, -0.02], [-w / 2, y0, -0.02], [-w / 2, y0 + h, -0.02], [w / 2, y0 + h, -0.02]);
}
function signPost(mb, s, d, layer, uv, w, h, y0 = 1.9, flip = false) {
  const f = roadFrame(s, d, 1); const y = groundY(f.x, f.z); f.m[13] = y; mb.m = f.m;
  mb.lay(-1).col(0.6, 0.62, 0.63, 0.3); mb.cyl(0, -0.3, -0.05, 0.04, 0.04, y0 + h + 0.3, 6, true);
  signQuad(mb, w, h, y0, layer, uv, flip); mb.m = null;
}
function roofGable(mb, w, d, y, h, layer, over = 0.6, tail = 0) {
  const hw = w / 2 + over, hd = d / 2 + over; mb.lay(layer);
  mb.q4([-hw, y, hd], [hw, y, hd], [hw, y + h, 0], [-hw, y + h, 0], 0, 0, w / 2.2, 1.6);
  mb.q4([hw, y, -hd], [-hw, y, -hd], [-hw, y + h, 0], [hw, y + h, 0], 0, 0, w / 2.2, 1.6);
  mb.lay(-1);
  for (const sx of [-1, 1]) { const a = mb.v(sx * (w / 2), y, d / 2, sx, 0, 0), b = mb.v(sx * (w / 2), y, -d / 2, sx, 0, 0), c = mb.v(sx * (w / 2), y + h * (1 - over / hd), 0, sx, 0, 0); if (sx > 0) mb.tri(a, b, c); else mb.tri(b, a, c); }
  if (tail) { mb.box(0, y + h + 0.12, 0, hw, 0.14, 0.16); for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) mb.box(sx * (hw + 0.3 + k * 0.45), y + h + 0.2 + k * k * 0.16 * tail, 0, 0.3, 0.1, 0.12); }
}
// 以目前 mb.m 為基準，暫時套用局部平移／旋轉；回傳舊矩陣以便還原
function subM(mb, x, y, z, ry = 0) {
  const m0 = mb.m, t = M4.translate(M4.create(), x, y, z);
  if (ry) M4.mul(t, t, M4.rotY(M4.create(), ry));
  const m = M4.create(); if (m0) M4.mul(m, m0, t); else m.set(t);
  mb.m = m; return m0;
}
const SHIRTS = [[0.85, 0.85, 0.82], [0.12, 0.2, 0.42], [0.62, 0.1, 0.1], [0.16, 0.36, 0.22], [0.92, 0.72, 0.18], [0.35, 0.35, 0.37], [0.9, 0.5, 0.55], [0.2, 0.55, 0.7], [0.05, 0.05, 0.06], [0.75, 0.38, 0.16]];
const PANTS = [[0.1, 0.12, 0.2], [0.06, 0.06, 0.07], [0.28, 0.26, 0.22], [0.45, 0.42, 0.36], [0.18, 0.22, 0.32]];
const SKINS = [[0.82, 0.62, 0.48], [0.74, 0.54, 0.4], [0.64, 0.45, 0.32], [0.86, 0.68, 0.55]];
// 站立的路人（約 1.55–1.8 m），腳底在原點、面向 +Z
function person(mb, R, x, z, ry, o = {}) {
  const m0 = subM(mb, x, 0, z, ry), k = 0.88 + R() * 0.14;
  const sh = SHIRTS[R() * SHIRTS.length | 0], pa = PANTS[R() * PANTS.length | 0], sk = SKINS[R() * SKINS.length | 0];
  const skirt = R() < 0.18, armF = (R() - 0.5) * 0.3, lean = (R() - 0.5) * 0.06;
  mb.lay(-1);
  // 鞋、腿
  mb.col(0.06, 0.06, 0.06, 1); for (const sx of [-1, 1]) mb.ellipsoid(sx * 0.095 * k, 0.04, 0.04, 0.055, 0.045, 0.12, 8, 4);
  mb.col(pa[0], pa[1], pa[2], 1);
  if (skirt) { mb.col(sk[0], sk[1], sk[2], 1); for (const sx of [-1, 1]) mb.cyl(sx * 0.09 * k, 0.07, 0, 0.045, 0.055, 0.45 * k, 8, false); mb.col(pa[0], pa[1], pa[2], 1); mb.cyl(0, 0.48 * k, 0, 0.24 * k, 0.15 * k, 0.42 * k, 12, false); }
  else for (const sx of [-1, 1]) { mb.cyl(sx * 0.095 * k, 0.07, 0, 0.058, 0.075, 0.48 * k, 8, false); mb.cyl(sx * 0.09 * k, 0.55 * k, 0, 0.075, 0.09, 0.36 * k, 8, false); }
  mb.ellipsoid(0, 0.92 * k, 0, 0.17 * k, 0.11 * k, 0.11 * k, 12, 6);
  // 軀幹、肩
  mb.col(sh[0], sh[1], sh[2], 1);
  mb.ellipsoid(0, 1.18 * k, lean, 0.18 * k, 0.27 * k, 0.11 * k, 14, 8);
  mb.ellipsoid(0, 1.38 * k, lean, 0.21 * k, 0.07 * k, 0.1 * k, 12, 5);
  // 手臂（上臂袖子、前臂與手掌膚色）
  for (const sx of [-1, 1]) {
    const ax = sx * 0.225 * k, f = sx * armF;
    mb.col(sh[0], sh[1], sh[2], 1); mb.ellipsoid(ax, 1.25 * k, lean + f * 0.3, 0.05, 0.15 * k, 0.05, 8, 5);
    mb.col(sk[0], sk[1], sk[2], 1); mb.ellipsoid(ax + sx * 0.012, 0.98 * k, lean + f, 0.04, 0.14 * k, 0.04, 8, 5);
    mb.ellipsoid(ax + sx * 0.015, 0.8 * k, lean + f * 1.2, 0.035, 0.06, 0.025, 6, 4);
  }
  // 頸、頭、頭髮
  mb.col(sk[0], sk[1], sk[2], 1); mb.cyl(0, 1.42 * k, lean, 0.045, 0.042, 0.08, 8, false);
  const hy = 1.6 * k; mb.ellipsoid(0, hy, lean + 0.01, 0.085, 0.108, 0.095, 12, 8); mb.ellipsoid(0, hy - 0.015, lean + 0.095, 0.016, 0.022, 0.016, 5, 3);
  for (const sx of [-1, 1]) mb.ellipsoid(sx * 0.085, hy, lean, 0.013, 0.024, 0.016, 5, 3);
  const hair = R() < 0.15 ? [0.5, 0.48, 0.45] : [0.05, 0.04, 0.035];
  mb.col(hair[0], hair[1], hair[2], 1); mb.ellipsoid(0, hy + 0.045, lean - 0.008, 0.09, 0.075, 0.1, 12, 6);
  if (R() < 0.4) mb.ellipsoid(0, hy - 0.02, lean - 0.05, 0.088, 0.09, 0.07, 10, 5);
  if (o.hat === 'cone' || (o.farm && R() < 0.5)) { mb.col(0.82, 0.74, 0.5, 1); mb.cyl(0, hy + 0.07, lean, 0.26, 0.0, 0.16, 14, false); }
  else if (R() < 0.25) { const c = SHIRTS[R() * SHIRTS.length | 0]; mb.col(c[0], c[1], c[2], 1); mb.ellipsoid(0, hy + 0.06, lean, 0.095, 0.05, 0.1, 10, 5); mb.box(0, hy + 0.04, lean + 0.12, 0.07, 0.006, 0.05); }
  mb.m = m0;
}
// 機車（車頭朝 +Z）
function scooter(mb, R, x, z, ry) {
  const m0 = subM(mb, x, 0, z, ry), lo = mb.lo; // 停放的機車數量很多：遠看的簡化版只留輪廓
  const pal = [[0.85, 0.85, 0.83], [0.08, 0.08, 0.09], [0.6, 0.08, 0.08], [0.15, 0.3, 0.6], [0.55, 0.57, 0.6], [0.9, 0.82, 0.62], [0.35, 0.55, 0.4]], c = pal[R() * pal.length | 0];
  mb.lay(-1);
  mb.col(0.03, 0.03, 0.03, 1); for (const wz of [0.6, -0.55]) mb.ellipsoid(0, 0.2, wz, 0.05, 0.2, 0.2, 10, 6);
  if (!lo) { mb.col(0.5, 0.5, 0.52, 0.3); for (const wz of [0.6, -0.55]) mb.ellipsoid(0, 0.2, wz, 0.055, 0.1, 0.1, 6, 4); }
  mb.col(0.12, 0.12, 0.12, 1); mb.box(0, 0.3, 0.02, 0.15, 0.035, 0.32, 0, 1 | 2 | 4 | 16 | 32 | 64);
  mb.col(c[0], c[1], c[2], 0.6);
  mb.ellipsoid(0, 0.5, -0.42, 0.19, 0.2, 0.42, 12, 7);
  mb.ellipsoid(0, 0.62, 0.48, 0.16, 0.36, 0.1, 10, 7);
  if (!lo) mb.ellipsoid(0, 0.34, 0.6, 0.06, 0.06, 0.18, 6, 4);
  mb.col(0.05, 0.05, 0.05, 1); mb.ellipsoid(0, 0.72, -0.34, 0.15, 0.055, 0.36, 10, 5);
  mb.col(0.08, 0.08, 0.08, 1); if (!lo) mb.cyl(0, 0.62, 0.55, 0.025, 0.025, 0.42, 5, true); mb.box(0, 1.04, 0.55, 0.33, 0.018, 0.018, 0, 4 | 16 | 32 | 64);
  mb.col(c[0], c[1], c[2], 0.6); mb.ellipsoid(0, 1.0, 0.58, 0.13, 0.07, 0.08, 9, 5);
  if (!lo) {
    mb.col(0.95, 0.95, 0.9, 0.3); mb.ellipsoid(0, 1.0, 0.655, 0.06, 0.035, 0.015, 6, 4);
    mb.col(0.8, 0.15, 0.05, 0.3); mb.box(0, 0.6, -0.84, 0.08, 0.025, 0.01);
    mb.col(0.5, 0.5, 0.52, 0.3); for (const sx of [-1, 1]) { mb.box(sx * 0.2, 1.12, 0.52, 0.006, 0.08, 0.006, 0, 1 | 2 | 16 | 32 | 64); mb.box(sx * 0.22, 1.21, 0.52, 0.04, 0.025, 0.006); }
  }
  mb.m = m0;
}
// 鐵窗（外推式鐵窗與遮雨小頂）＋冷氣室外機，對齊立面貼圖的窗位
function windowExtras(mb, R, w, floors, fh, bays) {
  const bw = w / bays, gc = [[0.82, 0.84, 0.85], [0.55, 0.58, 0.6], [0.3, 0.42, 0.36], [0.85, 0.85, 0.8]][R() * 4 | 0];
  for (let f = 1; f < floors; f++) for (let b = 0; b < bays; b++) {
    const cx = -w / 2 + (b + 0.5) * bw, y0 = f * fh + 0.277 * fh, y1 = f * fh + 0.66 * fh, hx = bw * 0.375, dz = 0.32;
    if (R() < 0.6) {
      mb.lay(-1).col(gc[0], gc[1], gc[2], 0.3);
      mb.box(cx, y0, dz / 2, hx + 0.02, 0.02, dz / 2 + 0.02, 0, 31 | 64); mb.box(cx, y1, dz / 2, hx + 0.02, 0.02, dz / 2 + 0.02, 0, 31 | 64); // 31＝不畫貼牆的背面
      for (const sx of [-1, 1]) { mb.box(cx + sx * hx, (y0 + y1) / 2, dz, 0.018, (y1 - y0) / 2, 0.018, 0, 1 | 2 | 16 | 32 | 64); mb.box(cx + sx * hx, (y0 + y1) / 2, dz / 2, 0.012, 0.012, dz / 2, 0, 15 | 64); }
      const nb = Math.max(5, Math.round(hx * 2 / 0.13)); for (let i = 1; i < nb; i++) mb.box(cx - hx + i * hx * 2 / nb, (y0 + y1) / 2, dz, 0.007, (y1 - y0) / 2, 0.007, 0, 1 | 2 | 16 | 64);
      mb.box(cx, (y0 + y1) / 2, dz, hx, 0.008, 0.008, 0, 4 | 8 | 16 | 64);
      if (R() < 0.7) { const rc = R() < 0.5 ? [0.25, 0.45, 0.62] : [0.72, 0.72, 0.7]; mb.lay(PL.CORR).col(rc[0], rc[1], rc[2], 0.6); mb.q4([cx - hx - 0.1, y1 + 0.02, dz + 0.12], [cx + hx + 0.1, y1 + 0.02, dz + 0.12], [cx + hx + 0.1, y1 + 0.22, -0.02], [cx - hx - 0.1, y1 + 0.22, -0.02], 0, 0, hx, 0.3); }
    }
    if (R() < 0.55) {
      const ax = cx + 0.295 * bw, ay = f * fh + 0.15 * fh, aw = bw * 0.095;
      mb.lay(-1).col(0.84, 0.85, 0.82, 1); mb.box(ax, ay, 0.17, aw, 0.27, 0.15, 0, 31 | 64);
      { const m0 = subM(mb, ax - aw * 0.22, ay, 0.322); mb.m = M4.mul(M4.create(), mb.m, M4.rotX(M4.create(), PI / 2)); mb.col(0.22, 0.23, 0.23, 1); mb.cyl(0, -0.005, 0, 0.17, 0.17, 0.01, 12, true); mb.m = m0; }
      mb.col(0.5, 0.5, 0.5, 0.3); mb.box(ax, ay - 0.3, 0.17, aw + 0.03, 0.015, 0.17, 0, 31 | 64);
    }
  }
}
function townhouse(mb, R, w, d, floors, opt = {}) {
  const fh = 3.3, H = floors * fh, bays = Math.max(1, Math.round(w / 4.2)), bw = w / bays, shop = opt.shop !== false, kt = ROUTE.key === 'kenting';
  const tint = opt.tint || [[0.93, 0.9, 0.84], [0.86, 0.84, 0.8], [0.9, 0.82, 0.72], [0.8, 0.86, 0.88], [0.92, 0.88, 0.76], [0.94, 0.93, 0.9], [0.88, 0.78, 0.7]][R() * 7 | 0];
  mb.lay(PL.CONC).col(tint[0] * 0.92, tint[1] * 0.92, tint[2] * 0.92, 1); mb.box(0, H / 2 - 1, -d / 2, w / 2, H / 2 + 1, d / 2, 5, 1 | 2 | 32);
  // 一樓：營業中的店面或鐵捲門
  for (let k = 0; k < bays; k++) { const x0 = -w / 2 + k * bw, open = shop && R() < (kt ? 0.8 : 0.55); mb.col(tint[0], tint[1], tint[2], 1);
    if (open) { const uv = cellUV(kt ? R() * 4 | 0 : [0, 3, 0, 2][R() * 4 | 0], 2, 2); mb.col(1, 1, 1, 1).lay(PL.SHOPO); mb.q4([x0, 0, 0], [x0 + bw, 0, 0], [x0 + bw, fh, 0], [x0, fh, 0], uv[0] + 0.004, uv[1] + 0.004, uv[2] - 0.004, uv[3] - 0.004); }
    else { mb.lay(shop ? PL.SHOP : PL.FACADE); mb.q4([x0, 0, 0], [x0 + bw, 0, 0], [x0 + bw, fh, 0], [x0, fh, 0]); } }
  mb.lay(PL.CONC).col(tint[0], tint[1], tint[2], 1); mb.q4([-w / 2, -2, 0], [w / 2, -2, 0], [w / 2, 0, 0], [-w / 2, 0, 0], 0, 0, 1, 0.3);
  const balc = floors > 1 && R() < 0.42;
  if (floors > 1) { mb.lay(balc ? PL.FACADE2 : PL.FACADE); mb.q4([-w / 2, fh, 0], [w / 2, fh, 0], [w / 2, H, 0], [-w / 2, H, 0], 0, 0, bays, floors - 1); }
  mb.lay(PL.CONC).col(0.7, 0.7, 0.68, 1); mb.q4([-w / 2, H, 0], [w / 2, H, 0], [w / 2, H, -d], [-w / 2, H, -d], 0, 0, 2, 2);
  mb.lay(-1).col(tint[0] * 0.85, tint[1] * 0.85, tint[2] * 0.85, 1); mb.box(0, H + 0.4, -0.1, w / 2, 0.4, 0.1); for (const sx of [-1, 1]) mb.box(sx * (w / 2 - 0.1), H + 0.4, -d / 2, 0.1, 0.4, d / 2); mb.box(0, fh + 0.05, 0.6, w / 2, 0.08, 0.6);
  if (balc) for (let f = 1; f < floors; f++) { const y = f * fh, g = R() < 0.5; mb.lay(-1).col(tint[0], tint[1], tint[2], 1); if (f > 1) mb.box(0, y + 0.02, 0.5, w / 2, 0.09, 0.52);
    if (g) { mb.col(0.7, 0.8, 0.84, 0.6); mb.box(0, y + 0.6, 0.98, w / 2 - 0.05, 0.42, 0.015); } else detail(mb, R, m => { m.lay(-1).col(0.93, 0.93, 0.92, 0.3); const n = Math.round(w / (m.lo ? 0.48 : 0.24)); for (let k = 0; k <= n; k++) m.box(-w / 2 + 0.05 + k * (w - 0.1) / n, y + 0.55, 0.98, m.lo ? 0.018 : 0.012, 0.45, 0.012); });
    mb.col(0.9, 0.9, 0.9, 0.3); mb.box(0, y + 1.04, 0.98, w / 2, 0.03, 0.035); for (const sx of [-1, 1]) mb.box(sx * (w / 2 - 0.05), y + 0.55, 0.5, 0.05, 0.5, 0.5);
    if (R() < 0.5) { for (let k = 0; k < 6; k++) { const c = SHIRTS[R() * SHIRTS.length | 0]; mb.col(c[0], c[1], c[2], 1); mb.box(-w * 0.3 + k * 0.42, y + 1.6, 0.62, 0.17, 0.34, 0.012); } } }
  // 頂樓：鐵皮加蓋、水塔
  const RC = [[0.2, 0.42, 0.62], [0.24, 0.5, 0.36], [0.62, 0.22, 0.18], [0.7, 0.7, 0.72]];
  if (R() < 0.62) { const c = RC[R() * 4 | 0], m0 = subM(mb, 0, 0, -d * 0.58); mb.lay(PL.CORR).col(c[0], c[1], c[2], 0.6); mb.box(0, H + 1.2, 0, w / 2 - 0.35, 1.2, d * 0.32, 2, 1 | 2 | 16 | 32); roofGable(mb, w - 0.7, d * 0.64, H + 2.4, 0.75, PL.CORR, 0.35); mb.m = m0; }
  mb.lay(PL.STEEL).col(0.85, 0.87, 0.9, 0.3); mb.cyl(w / 2 - 1, H + 0.7, -1.4, 0.55, 0.55, 1.3, 12, true, true); mb.lay(-1).col(0.5, 0.5, 0.5, 0.3); for (const [ox, oz] of [[-0.4, -0.4], [0.4, -0.4], [-0.4, 0.4], [0.4, 0.4]]) mb.box(w / 2 - 1 + ox, H + 0.35, -1.4 + oz, 0.03, 0.36, 0.03);
  if (floors > 1 && !balc) detail(mb, R, (m, r) => windowExtras(m, r, w, floors, fh, bays));
  // 騎樓下停放的機車、門口的路人（墾丁路線不放路人，只保留停放的機車）
  const people = !kt;
  if (shop) {
    const n = Math.floor((w - 0.6) / 0.78);
    for (let i = 0; i < n; i++) if (R() < 0.42) { const x = -w / 2 + 0.55 + i * 0.78 + (R() - 0.5) * 0.08, z = 1.9 + (R() - 0.5) * 0.15, ry = (R() - 0.5) * 0.25; detail(mb, R, (m, r) => scooter(m, r, x, z, ry)); }
    const np = R() < 0.55 ? 1 + (R() < 0.35 ? 1 : 0) : 0;
    for (let i = 0; i < np; i++) { const x = (R() - 0.5) * (w - 1), z = 2.6 + R() * 1.2, ry = (R() - 0.5) * 2.4; if (people) detail(mb, R, (m, r) => person(m, r, x, z, ry)); }
    // 帆布遮陽棚
    if (R() < 0.6) { const c = [[0.84, 0.2, 0.14], [0.12, 0.42, 0.66], [0.14, 0.5, 0.34], [0.95, 0.66, 0.16], [0.9, 0.45, 0.2]][R() * 5 | 0]; mb.lay(PL.CANVAS).col(c[0], c[1], c[2], 1); mb.q4([-w / 2 + 0.05, fh - 0.75, 2.1], [w / 2 - 0.05, fh - 0.75, 2.1], [w / 2 - 0.05, fh - 0.05, 1.15], [-w / 2 + 0.05, fh - 0.05, 1.15], 0, 0, w / 2.6, 1); mb.q4([-w / 2 + 0.05, fh - 1.0, 2.1], [w / 2 - 0.05, fh - 1.0, 2.1], [w / 2 - 0.05, fh - 0.75, 2.1], [-w / 2 + 0.05, fh - 0.75, 2.1], 0, 0, w / 2.6, 0.3); }
    // 橫式大招牌
    { const pick = R() * 16 | 0, uv = cellUV(ROUTE.key === 'r139' && (pick === 8 || pick === 9) ? pick - 7 : pick, 2, 8), sw = Math.min(w - 0.24, 6.2), sh = sw / 4.6; mb.lay(-1).col(0.25, 0.25, 0.26, 0.6); mb.box(0, fh + 0.15 + sh / 2, 1.12, sw / 2 + 0.05, sh / 2 + 0.05, 0.09); mb.lay(kt ? PL.KSIGN : PL.LSIGN).col(1, 1, 1, 1); mb.q4([-sw / 2, fh + 0.15, 1.22], [sw / 2, fh + 0.15, 1.22], [sw / 2, fh + 0.15 + sh, 1.22], [-sw / 2, fh + 0.15 + sh, 1.22], uv[0] + 0.002, uv[1] + 0.002, uv[2] - 0.002, uv[3] - 0.002); }
  } else if (R() < 0.35) { const x = (R() - 0.5) * (w - 2), z = 1.5 + R() * 1.5, ry = (R() - 0.5) * 3; if (people) detail(mb, R, (m, r) => person(m, r, x, z, ry, { farm: true })); }
  // 直式突出招牌（兩面，中間留厚度才不會互相穿透成反字）
  if (opt.sign !== false && R() < 0.75) { const uv = cellUV(R() * 16 | 0, 4, 4), sx = (R() < 0.5 ? -1 : 1) * (w / 2 - 0.2), du = (uv[2] - uv[0]) * 0.26, y0 = fh + 1.7, y1 = y0 + 3; mb.lay(-1).col(0.3, 0.3, 0.32, 0.6); mb.box(sx, (y0 + y1) / 2, 0.75, 0.055, 1.52, 0.5);
    mb.lay(PL.SHOPSIGN).col(1, 1, 1, 1); mb.q4([sx + 0.062, y0, 1.22], [sx + 0.062, y0, 0.28], [sx + 0.062, y1, 0.28], [sx + 0.062, y1, 1.22], uv[0] + du, uv[1] + 0.006, uv[2] - du, uv[3] - 0.006); mb.q4([sx - 0.062, y0, 0.28], [sx - 0.062, y0, 1.22], [sx - 0.062, y1, 1.22], [sx - 0.062, y1, 0.28], uv[0] + du, uv[1] + 0.006, uv[2] - du, uv[3] - 0.006); }
}
function shed(mb, R, w, d, h) {
  const c = [[0.72, 0.74, 0.74], [0.3, 0.46, 0.6], [0.36, 0.5, 0.38], [0.74, 0.68, 0.56]][R() * 4 | 0];
  mb.lay(PL.CORR).col(c[0], c[1], c[2], 0.6); mb.box(0, h / 2 - 1, -d / 2, w / 2, h / 2 + 1, d / 2, 2, 1 | 2 | 16 | 32);
  mb.col(c[0] * 0.8, c[1] * 0.8, c[2] * 0.8, 0.6); { const m0 = subM(mb, 0, 0, -d / 2); roofGable(mb, w, d, h, 1.3, PL.CORR, 0.5); mb.m = m0; }
  mb.lay(PL.SHOP).col(0.9, 0.9, 0.9, 1); mb.q4([-w * 0.3, 0, 0.03], [w * 0.3, 0, 0.03], [w * 0.3, h * 0.82, 0.03], [-w * 0.3, h * 0.82, 0.03], 0.11, 0, 0.89, 0.77);
}
function temple(mb, w, d, plaque, big) {
  const H = big ? 5.6 : 4.4, nc = big ? 6 : 4;
  mb.lay(PL.STONE).col(0.9, 0.9, 0.88, 1); mb.box(0, -0.6, -d / 2, w / 2 + 2, 1.2, d / 2 + 2, 3); for (let k = 0; k < 3; k++) mb.box(0, 0.1 - k * 0.2 + 0.2, 2.3 + k * 0.35, 3, 0.2, 0.2, 3);
  mb.lay(PL.BRICK).col(1, 0.9, 0.86, 1); mb.box(0, 0.6 + H / 2, -d / 2 - 1, w / 2, H / 2, d / 2 - 1, 3);
  mb.lay(PL.DOOR).col(1, 1, 1, 0.6); for (const px of [-w * 0.28, 0, w * 0.28]) mb.q4([px - 1.3, 0.6, -1.98], [px + 1.3, 0.6, -1.98], [px + 1.3, 3.8, -1.98], [px - 1.3, 3.8, -1.98]);
  for (let k = 0; k < nc; k++) { const x = -w / 2 + 0.6 + k * (w - 1.2) / (nc - 1), mid = big && (k === 2 || k === 3); mb.lay(mid ? PL.STONE : -1).col(mid ? 0.92 : 0.72, mid ? 0.92 : 0.1, mid ? 0.9 : 0.07, mid ? 1 : 0.6); mb.cyl(x, 0.6, 0.6, mid ? 0.4 : 0.3, mid ? 0.4 : 0.27, H, 12, false); mb.lay(PL.STONE).col(0.86, 0.86, 0.84, 1); mb.cyl(x, 0.55, 0.6, 0.5, 0.42, 0.4, 10, true); }
  mb.lay(PL.FRIEZE).col(1, 1, 1, 1); mb.box(0, 0.6 + H + 0.35, -d / 2 + 0.4, w / 2 + 0.6, 0.4, d / 2 + 0.8, 4, 1 | 2 | 16 | 32);
  const m0 = subM(mb, 0, 0, -d / 2 + 0.4), y0 = 0.6 + H + 0.75;
  if (big) { // 三川殿：中間高、兩側低；後方是更高的正殿
    for (const sx of [-1, 1]) { const m1 = subM(mb, sx * w * 0.35, 0, 0); roofSwallow(mb, w * 0.34, d + 1.2, y0, 2.6, PL.TILE_O, 0.9, 0.9); mb.m = m1; }
    mb.lay(PL.FRIEZE).col(1, 1, 1, 1); mb.box(0, y0 + 0.9, 0, w * 0.2, 1.0, d * 0.42, 4, 1 | 2 | 16 | 32); roofSwallow(mb, w * 0.42, d + 1.4, y0 + 1.7, 2.9, PL.TILE_O, 1.2, 1.2);
    const m1 = subM(mb, 0, 0, -d - 2); mb.lay(PL.BRICK).col(1, 0.88, 0.84, 1); mb.box(0, 4.6, 0, w * 0.42, 4.6, d * 0.5, 3); mb.lay(PL.FRIEZE).col(1, 1, 1, 1); mb.box(0, 9.5, 0, w * 0.44, 0.5, d * 0.54, 4); roofSwallow(mb, w * 0.86, d * 1.1, 10, 2.4, PL.TILE_O, 1.4, 1.1); mb.lay(PL.FRIEZE).col(1, 1, 1, 1); mb.box(0, 12.6, 0, w * 0.27, 1.0, d * 0.32, 4); roofSwallow(mb, w * 0.56, d * 0.74, 13.5, 2.9, PL.TILE_O, 1.3, 1.3); mb.m = m1;
  } else roofSwallow(mb, w + 1.2, d + 2, y0, 2.6, PL.TILE_O, 1.2, 1);
  mb.m = m0;
  const uv = cellUV(plaque, 2, 2); mb.lay(PL.PLAQUE).col(1, 1, 1, 1); mb.q4([-1.9, 0.6 + H - 1.2, 0.95], [1.9, 0.6 + H - 1.2, 0.95], [1.9, 0.6 + H + 0.3, 0.98], [-1.9, 0.6 + H + 0.3, 0.98], uv[0] + 0.02, uv[1] + 0.14, uv[2] - 0.02, uv[3] - 0.14);
  mb.lay(PL.LIGHT).col(1, 0.9, 0.8, 0.1); for (let k = 0; k < nc - 1; k++) mb.ellipsoid(-w / 2 + 0.6 + (k + 0.5) * (w - 1.2) / (nc - 1), 0.6 + H - 0.9, 1.2, 0.34, 0.42, 0.34, 8, 5);
  mb.lay(-1).col(0.34, 0.26, 0.14, 0.3); mb.lathe(0, 0, 6.4, [[0.4, 0], [0.5, 0.3], [0.95, 0.7], [1.0, 1.3], [0.8, 1.5]], 12); mb.col(0.8, 0.8, 0.78, 1); for (const sx of [-1, 1]) { mb.box(sx * 4.6, 0.6, 3.4, 0.5, 0.6, 0.8); mb.ellipsoid(sx * 4.6, 1.7, 3.3, 0.42, 0.6, 0.6, 10, 7); mb.ellipsoid(sx * 4.6, 2.35, 3.7, 0.4, 0.4, 0.42, 10, 7); } // 香爐、石獅
}
function paifang(mb, span, plaque, banner) {
  const H = 7.2;
  for (const sx of [-1, 1]) { mb.lay(PL.STONE).col(0.9, 0.9, 0.88, 1); mb.box(sx * span / 2, 0.2, 0, 0.8, 1.2, 0.8, 2); mb.lay(-1).col(0.72, 0.1, 0.07, 0.6); mb.cyl(sx * span / 2, 1.2, 0, 0.5, 0.45, H - 1.2, 12, false);
    mb.col(0.72, 0.1, 0.07, 0.6); mb.cyl(sx * (span / 2 + 3.2), 0, 0, 0.36, 0.33, H, 10, false); }
  mb.lay(PL.FRIEZE).col(1, 1, 1, 1); mb.box(0, H + 0.5, 0, span / 2 + 4.2, 0.5, 0.4, 3); mb.box(0, H - 1.6, 0, span / 2 + 0.3, 0.3, 0.3, 3);
  mb.box(0, H + 1.6, 0, span / 2 + 0.2, 0.4, 0.3, 3); roofSwallow(mb, span + 1, 2.0, H + 2.1, 1.8, PL.TILE_O, 1.0, 1.2);
  for (const sx of [-1, 1]) { const m0 = subM(mb, sx * (span / 2 + 2.6), 0, 0); roofSwallow(mb, 3.6, 1.7, H + 1.1, 1.3, PL.TILE_O, 0.7, 0.9); mb.m = m0; }
  const uv = cellUV(plaque, 2, 2); mb.lay(PL.PLAQUE).col(1, 1, 1, 1);
  for (const k of [1, -1]) mb.q4([-2.2 * k, H + 1.05, 0.45 * k], [2.2 * k, H + 1.05, 0.45 * k], [2.2 * k, H + 2.4, 0.45 * k], [-2.2 * k, H + 2.4, 0.45 * k], uv[0] + 0.02, uv[1] + 0.14, uv[2] - 0.02, uv[3] - 0.14);
  if (banner >= 0) { mb.lay(PL.BANNER).col(1, 1, 1, 1); for (const k of [1, -1]) mb.q4([-span / 2 * k, H - 3.2, 0.36 * k], [span / 2 * k, H - 3.2, 0.36 * k], [span / 2 * k, H - 1.9, 0.36 * k], [-span / 2 * k, H - 1.9, 0.36 * k], 0, banner ? 0.12 : 0.62, 1, banner ? 0.38 : 0.88); }
}
function skyBridge(mb, len) { // 猴探井天空之橋：白色吊橋、微笑曲線橋面
  const N = 40;
  for (const sz of [-1, 1]) { mb.lay(-1).col(0.94, 0.94, 0.92, 0.6); for (const sx of [-1, 1]) mb.box(sx * 1.6, 6, sz * len / 2, 0.35, 16, 0.5); mb.box(0, 20, sz * len / 2, 2.2, 0.5, 0.6); mb.box(0, 13, sz * len / 2, 2.0, 0.3, 0.4); }
  for (let k = 0; k < N; k++) {
    const f0 = k / N, f1 = (k + 1) / N, z0 = (f0 - 0.5) * len, z1 = (f1 - 0.5) * len, y0 = -9 * 4 * f0 * (1 - f0) + 2, y1 = -9 * 4 * f1 * (1 - f1) + 2;
    mb.col(0.82, 0.83, 0.84, 0.6); mb.q4([-1.3, y0, z0], [1.3, y0, z0], [1.3, y1, z1], [-1.3, y1, z1]); mb.q4([1.3, y0 - 0.3, z0], [-1.3, y0 - 0.3, z0], [-1.3, y1 - 0.3, z1], [1.3, y1 - 0.3, z1]);
    const c0 = 20 - 14 * 4 * f0 * (1 - f0), c1 = 20 - 14 * 4 * f1 * (1 - f1);
    for (const sx of [-1, 1]) { mb.col(0.9, 0.9, 0.9, 0.3); mb.q4([sx * 1.6, c0, z0], [sx * 1.6, c1, z1], [sx * 1.6, c1 + 0.14, z1], [sx * 1.6, c0 + 0.14, z0]); mb.q4([sx * 1.45, y0 + 1.1, z0], [sx * 1.45, y1 + 1.1, z1], [sx * 1.45, y1 + 1.18, z1], [sx * 1.45, y0 + 1.18, z0]);
      if (k % 2 === 0) mb.q4([sx * 1.6, y0, z0 - 0.04], [sx * 1.6, y0, z0 + 0.04], [sx * 1.6, c0, z0 + 0.04], [sx * 1.6, c0, z0 - 0.04]); }
  }
}

// 建地規劃（在地形網格建立前呼叫：整地、清除植被）
// 每個明顯彎道入口前約 75 m 的警告牌位置（連續彎道只立一面）
function curveSigns() {
  const out = [], curves = []; for (let i = 40; i < TR.n - 30;) { if (Math.abs(TR.k[i]) > 0.0105) { let j = i; while (j < TR.n - 1 && Math.abs(TR.k[j]) > 0.006) j++; curves.push({ i0: i, i1: j, dir: Math.sign(TR.k[i]) }); i = j + 3; } else i++; }
  let lastS = -1e9;
  for (let q = 0; q < curves.length; q++) {
    const c = curves[q], s = c.i0 * DS - 75;
    if (s < 140 || s > S_FINISH - 40 || s - lastS < 95 || inJunction(s, 25) || (HAZ.bands || []).some(b => s > b.s0 - 45 && s < b.s1 + 25)) continue;
    let r = q; while (curves[r + 1] && (curves[r + 1].i0 - curves[r].i1) * DS < 110) r++;
    const chain = r > q; out.push({ s, chain, dir: c.dir }); lastS = chain ? curves[r].i1 * DS : s;
  }
  return out;
}
// 右側路邊的牌子前方 18 m 內不種樹，牌子才不會被葉子擋住
function signHidden(x, z) {
  const gi = gridIdx(x, z); if (gi < 0 || TG.D[gi] > 0 || TG.D[gi] < -14 || TG.S[gi] < 0) return false;
  const s = TG.S[gi]; for (const q of PROPS.signS) if (s > q - 18 && s < q + 3) return true; return false;
}
function planProps() {
  PROPS.signS = ROUTE.signs().map(g => g[0]).concat(curveSigns().map(w => w.s));
  const R = mulberry32(555), tr = {}; PROPS.plan = []; const P = PROPS.plan;
  const add = (type, s, d, o = {}) => { const t = trackAt(s, tr), x = t.x + t.nx * d, z = t.z + t.nz * d; const y = o.y !== undefined ? o.y : t.y - 0.25; const it = Object.assign({ type, s, d, x, z, y, r: 10 }, o);
    if (it.flat !== false) flattenPad(x, z, it.r, y); if (it.r > 0) markClear(x, z, it.r + 2, it.pave ? 3 : 1); P.push(it); return it; };
  for (const [a, b] of ROUTE.streets) for (let s = a; s < b;) { const w = 4.4 + (R() * 3 | 0) * 2.1; for (const sg of [-1, 1]) { if (ROUTE.streetSkip(s, sg)) continue; const hw = trackAt(s, tr).hw; add('house', s, sg * (hw + 7.5 + R() * 1.5), { w, dp: 9 + R() * 3, fl: 2 + (R() * 3 | 0), r: 5, flat: false, seed: R() * 1e6 | 0 }); } s += w + 0.4 + (R() < 0.15 ? 5 : 0); }
  ROUTE.plan(add, tr, R);
  for (let s = 300; s < S_FINISH - 350; s += 46) for (const sg of [-1, 1]) {
    if (zoneOf(s).nofarm) continue;
    const t = trackAt(s, tr), d = sg * (t.hw + 15 + R() * 8), x = t.x + t.nx * d, z = t.z + t.nz * d, gi = gridIdx(x, z);
    if (gi < 0 || TG.LU[gi] !== LU.TOWN || (TG.MASK[gi] & 1) || inJunction(s, 30) || Math.abs(TG.D[gi]) < t.hw + 9 || TG.H[gi] < ROUTE.seaMin) continue;
    add(R() < 0.45 ? 'shed' : 'farm', s, d, { r: 8, seed: R() * 1e6 | 0, w: 7 + R() * 4, dp: 8 + R() * 4 });
  }
}
function gantry(mb, span, banner) {
  const H = 6.6; mb.lay(-1).col(0.16, 0.17, 0.18, 0.6);
  for (const sx of [-1, 1]) { mb.box(sx * span / 2, H / 2, 0, 0.28, H / 2, 0.28); mb.box(sx * span / 2, 0.25, 0, 0.7, 0.25, 0.7); }
  mb.box(0, H + 0.1, 0, span / 2 + 0.28, 0.14, 0.3); mb.box(0, H - 1.9, 0, span / 2, 0.1, 0.22);
  mb.lay(PL.BANNER2).col(1, 1, 1, 1); for (const k of [1, -1]) mb.q4([-span / 2 * k, H - 1.8, 0.24 * k], [span / 2 * k, H - 1.8, 0.24 * k], [span / 2 * k, H, 0.24 * k], [-span / 2 * k, H, 0.24 * k], 0, banner ? 0.12 : 0.62, 1, banner ? 0.38 : 0.88);
}
const PROP_EXTRA = {
  peak(mb) { // 大尖石山：從牧場草原拔起的尖聳岩峰（砂岩、頁岩礫石），西側陡壁、東側稜線較長
    const H = 300, Rb = 560;
    const hX = (x, z) => {
      const xs = x + 35, a = Math.atan2(z, xs), r = Math.hypot(xs, z);
      const Rs = 205 * (1 + 0.75 * Math.max(0, Math.cos(a)) ** 2 + 0.12 * Math.sin(a * 3 + 1));
      const t = Math.max(0, 1 - r / Rs);
      let h = H * Math.pow(t, 1.45) * (1 + 0.1 * (ridged(x / 70, z / 70, 3, 301) - 0.5)) + H * 0.06 * Math.pow(t, 6) * Math.sin(a * 2.0 + 0.6);
      h += (9 * Math.sin(a * 13 + r * 0.04 + 2 * vnoise(a * 3, r / 60, 311)) + 7 * (fbm(x / 28, z / 28, 3, 313) - 0.5)) * t * (1 - t) * 4;
      h += 34 * Math.pow(Math.max(0, 1 - Math.hypot(x, z) / Rb), 2) - 28 * smooth(Rb * 0.72, Rb, Math.hypot(x, z));
      return h;
    };
    const NR = 46, NA = 132, base = mb.nv;
    for (let j = 0; j <= NR; j++) for (let i = 0; i < NA; i++) {
      const r = Rb * Math.pow(j / NR, 1.5) + 0.01, a = i / NA * TAU, x = Math.cos(a) * r, z = Math.sin(a) * r, y = hX(x, z), e = 2.5;
      const nx = hX(x - e, z) - hX(x + e, z), nz = hX(x, z - e) - hX(x, z + e), ny = 2 * e, l = Math.hypot(nx, ny, nz);
      const slope = Math.hypot(nx, nz) / ny, n1 = fbm(x / 40, z / 40, 3, 307), n2 = vnoise(x / 9, z / 9, 309);
      const rock = sat(smooth(0.75, 1.35, slope) * 0.85 + smooth(H * 0.55, H * 0.85, y) * 0.75 - (n1 - 0.5) * 1.3 - smooth(H * 0.45, 0, y) * 0.5);
      const shrub = sat(smooth(0.1, 0.4, slope) * (0.7 + n1) - rock * 0.5), pasture = 1 - smooth(18, 60, y);
      let cr = lerp(0.2, 0.13, shrub) , cg = lerp(0.3, 0.2, shrub), cb = lerp(0.12, 0.08, shrub);
      cr = lerp(cr, 0.3, pasture); cg = lerp(cg, 0.4, pasture); cb = lerp(cb, 0.15, pasture);
      const rg = 0.82 + 0.3 * n2; cr = lerp(cr, 0.46 * rg, rock); cg = lerp(cg, 0.43 * rg, rock); cb = lerp(cb, 0.37 * rg, rock);
      mb.lay(-1).col(cr, cg, cb, 1); mb.v(x, y, z, nx / l, ny / l, nz / l);
    }
    for (let j = 0; j < NR; j++) for (let i = 0; i < NA; i++) { const a = base + j * NA + i, b = base + j * NA + (i + 1) % NA; mb.quad(a, a + NA, b + NA, b); }
  },
  grandstand(mb) { // 賽車場看台
    const Ln = 45;
    for (let k = 0; k < 7; k++) { mb.lay(PL.CONC).col(0.8, 0.8, 0.78, 1); mb.box(0, 0.6 + k * 0.75, -3 - k * 1.3, Ln, 0.4 + k * 0.0, 0.65, 4); mb.lay(-1).col(k % 2 ? 0.1 : 0.8, k % 2 ? 0.35 : 0.12, k % 2 ? 0.7 : 0.1, 0.6); mb.box(0, 1.15 + k * 0.75, -3 - k * 1.3, Ln - 0.5, 0.14, 0.4); }
    mb.lay(PL.CONC).col(0.85, 0.85, 0.83, 1); mb.box(0, 3, -13.2, Ln, 4, 0.5, 5);
    mb.lay(PL.CORR).col(0.9, 0.9, 0.92, 0.6); mb.q4([-Ln, 9.5, -13.5], [Ln, 9.5, -13.5], [Ln, 8.2, -1], [-Ln, 8.2, -1], 0, 0, 30, 4); mb.q4([Ln, 9.5, -13.5], [-Ln, 9.5, -13.5], [-Ln, 8.2, -1], [Ln, 8.2, -1], 0, 0, 30, 4);
    mb.lay(-1).col(0.3, 0.3, 0.32, 0.3); for (let k = -4; k <= 4; k++) mb.box(k * 11, 4.6, -13.2, 0.18, 4.8, 0.18);
  },
  pitbox(mb) { // 維修區
    mb.lay(PL.SHOP).col(0.9, 0.9, 0.88, 1); mb.q4([-40, 0, 0], [40, 0, 0], [40, 4, 0], [-40, 4, 0], 0, 0, 14, 1);
    mb.lay(PL.CONC).col(0.86, 0.86, 0.84, 1); mb.box(0, 3.5, -5, 40, 4.5, 5, 5, 1 | 2 | 4 | 32); mb.lay(PL.GLASS).col(1, 1, 1, 0.6); mb.q4([-40, 4.6, 0.02], [40, 4.6, 0.02], [40, 7.6, 0.02], [-40, 7.6, 0.02], 0, 0, 20, 1);
  }
};
function buildProps() {
  PROPS.chunks = [];
  const nCh = Math.ceil(TR.n / PROPS.CH), mbs = [], tr = {}, zp = {};
  const dts = [], mbAt = s => { const k = clamp(Math.floor(s / DS / PROPS.CH), 0, nCh - 1), q = Math.max(0, Math.floor(s / DS / PROPS.DCH)), mb = mbs[k] || (mbs[k] = new MB(4096)); if (!dts[q]) { dts[q] = { hi: new MB(1024), lo: new MB(512) }; dts[q].lo.lo = true; } mb.dt = dts[q]; return mb; };
  const R = mulberry32(909);
  // 地標與建物
  for (const it of PROPS.plan) {
    const mb = mbAt(it.s), t = trackAt(it.s, tr), sg = it.d < 0 ? -1 : 1; let fx = -sg * t.nx, fz = -sg * t.nz;
    if (it.face === 'away') { fx = -fx; fz = -fz; }
    const Rr = mulberry32(it.seed || 1);
    if (PROP_EXTRA[it.type]) { if (it.along) { fx = t.tx; fz = t.tz; } mb.m = frameM(it.x, it.y, it.z, fx, fz); PROP_EXTRA[it.type](mb, it, Rr); mb.m = null; continue; }
    if (it.type === 'house') { const gy = groundY(it.x, it.z); mb.m = frameM(it.x + fx * it.dp * 0, Math.max(gy, t.y - 0.4) + 0.05, it.z, fx, fz); townhouse(mb, Rr, it.w, it.dp, it.fl); }
    else { mb.m = frameM(it.x, it.y + 0.1, it.z, fx, fz);
      if (it.type === 'temple') temple(mb, it.w, it.dp, it.plaque, it.big);
      else if (it.type === 'farm') townhouse(mb, Rr, it.w, it.dp, 1 + (Rr() * 2 | 0), { shop: false, sign: Rr() < 0.3 });
      else if (it.type === 'shed') shed(mb, Rr, it.w + 3, it.dp + 2, 4 + Rr() * 2);
      else if (it.type === 'center') { mb.lay(PL.GLASS).col(1, 1, 1, 0.6); mb.box(0, 2.6, -6, 11, 3.6, 6, 4, 1 | 2 | 16 | 32); mb.lay(PL.CONC).col(0.92, 0.92, 0.9, 1); mb.box(0, 6.4, -6, 12.5, 0.3, 7.5, 5); }
      else if (it.type === 'resto') { mb.lay(PL.CONC).col(0.97, 0.97, 0.95, 1); mb.box(0, 2.2, -5, 8, 3.2, 5, 5, 1 | 2 | 16 | 32); mb.lay(PL.GLASS).col(1, 1, 1, 0.6); mb.q4([-6, 0.3, 0.02], [6, 0.3, 0.02], [6, 3.6, 0.02], [-6, 3.6, 0.02], 0, 0, 4, 1); mb.col(0.2, 0.42, 0.78, 0.6); subM(mb, 0, 0, -5); roofGable(mb, 16, 10, 5.4, 1.6, PL.CORR, 0.8); mb.m = frameM(it.x, it.y + 0.1, it.z, fx, fz); mb.col(0.97, 0.97, 0.95, 1).lay(-1); mb.cyl(-10, -1, -3, 2.2, 2.2, 7.5, 14, false); mb.col(0.2, 0.42, 0.78, 0.6); mb.cyl(-10, 6.5, -3, 2.5, 0.1, 2.4, 14, false); }
      else if (it.type === 'sanheyuan') { // 紅磚三合院
        const brick = () => mb.lay(PL.BRICK).col(1, 0.94, 0.9, 1), roof = (w, d, h) => { mb.col(0.78, 0.56, 0.48, 1); roofGable(mb, w, d, 3.2, h, PL.TILE_O, 0.5, 0.6); };
        const win = (x, z, nx, w = 0.62) => { const t = (a, c) => nx ? [0.05, a, c] : [c, a, 0.05], y = 1.62; mb.lay(-1).col(0.87, 0.85, 0.78, 1); mb.box(x, y, z, ...t(0.66, w + 0.1)); mb.col(0.09, 0.11, 0.12, 0.25); mb.box(x + nx * 0.02, y, z + (nx ? 0 : 0.02), ...t(0.54, w)); // 木框、直櫺窗
          mb.col(0.3, 0.5, 0.45, 0.7); for (let k = -2; k <= 2; k++) { const o = k * w * 0.4; mb.box(x + (nx ? nx * 0.045 : o), y, z + (nx ? o : 0.045), ...(nx ? [0.04, 0.54, 0.028] : [0.028, 0.54, 0.04])); } };
        brick(); mb.box(0, 1.6, -12, 10, 1.65, 3, 2.6, 1 | 2 | 16 | 32); { const m0 = subM(mb, 0, 0, -12); roof(20, 6, 1.5); mb.m = m0; }
        mb.lay(PL.STONE).col(0.8, 0.79, 0.76, 1); mb.box(0, 0.22, -8.97, 10.02, 0.24, 0.05); mb.lay(-1).col(0.93, 0.91, 0.85, 1); mb.box(0, 3.02, -8.97, 10.02, 0.16, 0.05);
        for (const x of [-7.6, -5, 3.2, 5.4]) win(x + (x > 0 ? 1.8 : 0), -8.98, 0);
        mb.lay(PL.DOOR).col(1, 1, 1, 0.6); mb.q4([-1.1, 0, -8.9], [1.1, 0, -8.9], [1.1, 2.6, -8.9], [-1.1, 2.6, -8.9]); mb.lay(-1).col(0.72, 0.08, 0.06, 0.7); mb.box(0, 2.78, -8.9, 1.35, 0.17, 0.06); for (const x of [-1.24, 1.24]) mb.box(x, 1.3, -8.9, 0.09, 1.25, 0.05); // 門楣與春聯
        for (const sx of [-1, 1]) {
          const m0 = mb.m, m = M4.create(); M4.mul(m, m0, M4.translate(M4.create(), sx * 9.5, 0, -3)); M4.mul(m, m, M4.rotY(M4.create(), PI / 2)); mb.m = m; brick(); mb.box(0, 1.6, 0, 6, 1.65, 2.6, 2.6, 1 | 2 | 16 | 32); roof(12, 5.2, 1.3); mb.m = m0;
          const xi = sx * 6.88, xo = sx * 12.12; mb.lay(PL.STONE).col(0.8, 0.79, 0.76, 1); mb.box(xi, 0.22, -3, 0.05, 0.24, 6.02); mb.box(xo, 0.22, -3, 0.05, 0.24, 6.02); mb.box(sx * 9.5, 0.22, 3.02, 2.62, 0.24, 0.05);
          mb.lay(-1).col(0.93, 0.91, 0.85, 1); mb.box(xi, 3.02, -3, 0.05, 0.16, 6.02); mb.box(xo, 3.02, -3, 0.05, 0.16, 6.02); mb.box(sx * 9.5, 3.02, 3.02, 2.62, 0.16, 0.05);
          win(xi, -5.6, -sx); win(xi, 0.6, -sx); win(xo, -5.2, sx); win(xo, -0.8, sx); win(sx * 9.5, 3.03, 0, 0.7); mb.lay(-1).col(0.36, 0.2, 0.12, 0.8); mb.box(xi, 1.15, -2.5, 0.06, 1.15, 0.55);
        }
        // 前埕的矮磚牆，中間留門
        brick(); for (const sx of [-1, 1]) { mb.box(sx * 7.6, 0.42, 9, 4.6, 0.42, 0.13, 2.6); mb.lay(-1).col(0.9, 0.88, 0.82, 1); mb.box(sx * 7.6, 0.88, 9, 4.7, 0.05, 0.19); brick(); mb.box(sx * 2.9, 0.75, 9, 0.26, 0.75, 0.26, 2.6); }
      }
      else if (it.type === 'bridge') { mb.m = frameM(it.x, it.y, it.z, t.tx, t.tz); skyBridge(mb, 204); }
    }
    mb.m = null;
  }
  // 牌樓／賽事門架
  for (const g of ROUTE.gates) { const f = roadFrame(g.s, 0, 1); f.m[13] = f.t.y; const mb = mbAt(g.s); mb.m = f.m; if (g.plaque >= 0) paifang(mb, f.t.hw * 2 + 3.4, g.plaque, g.banner); else gantry(mb, f.t.hw * 2 + 3.4, g.banner); mb.m = null;
    // 門架兩側的觀眾（墾丁路線不放人）
    const Rs = mulberry32((g.s * 7 | 0) + 31);
    if (ROUTE.key !== 'kenting') for (const sg of [-1, 1]) for (let k = 0; k < 9; k++) {
      const s = g.s + (Rs() - 0.5) * 34, hw = trackAt(s, tr).hw, d = sg * (hw + BARRIER_OFF + 1.4 + Rs() * 3.2);
      if (s < 2 || s > S_END - 2 || inJunction(s, 4)) continue;
      const pf = roadFrame(s, d, 2); const gy = groundY(pf.x, pf.z); if (Math.abs(gy - pf.t.y) > 2.5) continue;
      pf.m[13] = gy; const pm = mbAt(s), ry = (Rs() - 0.5) * 1.2; pm.m = pf.m; detail(pm, Rs, (m, r) => person(m, r, 0, 0, ry)); pm.m = null;
    } }
  // 護欄、矮牆、緣石
  PROPS.rail = new Uint8Array(TR.n * 2);
  for (let side = 0; side < 2; side++) {
    const sg = side ? -1 : 1; let prev = null, prevType = 0;
    for (let i = 0; i < TR.n; i++) {
      const s = i * DS; trackAt(s, tr); const zid = zoneOf(s).id;
      const zz = zoneOf(s); let type = zz.rail ? zz.rail[side] : (zid === 'city' || zid === 'town' || zz.town) ? 3 : 1; if (ROUTE.bridge(s) > 0.3) type = 6;
      if (inJunction(s, 0.5) && JUNCTIONS.some(j => Math.abs(s - j.s) < j.w / 2 + 0.5 && j.sides.includes(sg))) type = 4;
      if (s < 20 || s > S_END - 4) type = 0;
      PROPS.rail[i * 2 + side] = type;
      const d = sg * (tr.hw + BARRIER_OFF), x = tr.x + tr.nx * d, z = tr.z + tr.nz * d, y = shoulderY(s, d, tr, x, z);
      const cur = { x, y, z, nx: -sg * tr.nx, nz: -sg * tr.nz };
      if (prev && type && type === prevType) {
        const mb = mbAt(s), a = prev, b = cur, len = Math.hypot(b.x - a.x, b.z - a.z);
        const strip = (o0, y0, o1, y1, ny) => { const i0 = mb.v(a.x + a.nx * o0, a.y + y0, a.z + a.nz * o0, a.nx, ny, a.nz, s * 0.3, y0), i1 = mb.v(b.x + b.nx * o0, b.y + y0, b.z + b.nz * o0, b.nx, ny, b.nz, (s + len) * 0.3, y0), i2 = mb.v(b.x + b.nx * o1, b.y + y1, b.z + b.nz * o1, b.nx, ny, b.nz, (s + len) * 0.3, y1), i3 = mb.v(a.x + a.nx * o1, a.y + y1, a.z + a.nz * o1, a.nx, ny, a.nz, s * 0.3, y1); if (sg > 0) mb.quad(i0, i1, i2, i3); else mb.quad(i1, i0, i3, i2); };
        if (type === 1) { mb.lay(PL.STEEL).col(0.8, 0.82, 0.84, 0.3); strip(0.02, 0.44, 0.07, 0.52, 0.5); strip(0.07, 0.52, 0.02, 0.6, -0.4); strip(0.02, 0.6, 0.07, 0.68, 0.5); strip(0.07, 0.68, 0.02, 0.76, -0.4); strip(-0.05, 0.76, -0.05, 0.44, 0);
          if (i % 2 === 0) { mb.lay(-1).col(0.62, 0.64, 0.66, 0.3); mb.box(b.x - b.nx * 0.1, b.y + 0.3, b.z - b.nz * 0.1, 0.06, 0.45, 0.06); if (i % 8 === 0) { mb.col(1, 0.75, 0.1, 0.1); mb.box(b.x + b.nx * 0.09, b.y + 0.6, b.z + b.nz * 0.09, 0.04, 0.04, 0.04); } } }
        else if (type === 2) { mb.lay(PL.CONC).col(0.78, 0.77, 0.74, 1); strip(0.12, 0, 0.0, 0.55, 0.2); strip(0.0, 0.55, -0.22, 0.55, 1); }
        else if (type === 3) { mb.lay(PL.CONC).col(0.8, 0.8, 0.78, 1); strip(0.0, -0.05, 0.0, 0.25, 0); strip(0.0, 0.25, -0.3, 0.25, 1); strip(-0.3, 0.25, -0.32, -0.3, 0); }
        else if (type === 5) { // 墾丁：咾咕石矮牆、白色壓頂
          mb.lay(PL.STONE).col(0.86, 0.82, 0.74, 1); strip(0.14, -0.15, 0.12, 0.44, 0.1); strip(-0.18, 0.44, -0.2, -0.7, 0); mb.lay(-1).col(0.93, 0.92, 0.89, 1); strip(0.18, 0.44, 0.18, 0.54, 0); strip(0.18, 0.54, -0.24, 0.54, 1); strip(-0.24, 0.54, -0.24, 0.44, 0);
          if (i % 4 === 0) { mb.lay(PL.STONE).col(0.82, 0.78, 0.7, 1); mb.m = frameM(b.x, b.y, b.z, tr.tx, tr.tz); mb.box(0, 0.28, 0, 0.25, 0.42, 0.25, 2); mb.lay(-1).col(0.94, 0.93, 0.9, 1); mb.box(0, 0.74, 0, 0.29, 0.05, 0.29); mb.m = null; } }
        else if (type === 6) { // 橋：混凝土護欄座＋三道白色鋼管
          mb.lay(PL.CONC).col(0.93, 0.93, 0.92, 1); strip(0.16, 0, 0.08, 0.5, 0.15); strip(0.08, 0.5, -0.22, 0.5, 1); strip(-0.22, 0.5, -0.24, -0.1, 0); mb.lay(-1).col(0.95, 0.96, 0.97, 0.3); for (const y of [0.72, 0.94, 1.18]) { strip(0.0, y - 0.035, 0.0, y + 0.035, 0.3); strip(0.0, y + 0.035, -0.07, y + 0.035, 1); strip(-0.07, y + 0.035, -0.07, y - 0.035, 0); } mb.box(b.x - b.nx * 0.05, b.y + 0.84, b.z - b.nz * 0.05, 0.04, 0.36, 0.04); }
        else if (type === 7) { // 賽車場：雙層鋼板護欄，彎道前加輪胎牆
          let c = 0; for (let q = -8; q <= 8; q += 2) c = Math.max(c, Math.abs(TR.k[clamp(i + q, 0, TR.n - 1)])); const ty = c > 0.0085;
          if (ty) { mb.lay(PL.TYRE).col(1, 1, 1, 1); strip(0.02, -0.05, 0.02, 0.95, 0.05); mb.lay(-1).col(0.06, 0.06, 0.065, 1); strip(0.02, 0.95, -0.55, 0.95, 1); }
          mb.lay(PL.STEEL).col(0.86, 0.88, 0.9, 0.3); for (const y of [0.28, 0.66]) { const o = ty ? -0.62 : 0; strip(o, y, o + 0.06, y + 0.08, 0.5); strip(o + 0.06, y + 0.08, o, y + 0.16, -0.4); strip(o, y + 0.16, o + 0.06, y + 0.24, 0.5); strip(o + 0.06, y + 0.24, o, y + 0.32, -0.4); strip(o - 0.05, y + 0.32, o - 0.05, y, 0); }
          if (i % 2 === 0) { mb.lay(-1).col(0.6, 0.62, 0.64, 0.3); mb.box(b.x - b.nx * (ty ? 0.72 : 0.1), b.y + 0.42, b.z - b.nz * (ty ? 0.72 : 0.1), 0.05, 0.62, 0.05); } }
        else if (type === 8) { // 龍磐：低矮仿木欄杆，不擋海景
          mb.lay(PL.WOOD).col(0.95, 0.9, 0.84, 1); for (const y of [0.34, 0.66]) { strip(0.05, y - 0.055, 0.05, y + 0.055, 0.2); strip(0.05, y + 0.055, -0.05, y + 0.055, 1); strip(-0.05, y + 0.055, -0.05, y - 0.055, 0); }
          if (i % 2 === 0) { mb.cyl(b.x, b.y - 0.4, b.z, 0.095, 0.085, 1.28, 7, true); } }
        else if (type === 4 && i % 1 === 0) { const red = (i % 2 === 0); mb.lay(-1).col(red ? 0.85 : 0.95, red ? 0.12 : 0.95, red ? 0.1 : 0.93, 0.6); strip(0.25, 0, 0.1, 0.8, 0.3); strip(0.1, 0.8, -0.1, 0.8, 1); strip(-0.1, 0.8, -0.25, 0, 0.3); }
      }
      prev = cur; prevType = type;
    }
  }
  buildFurniture(mbAt);
  // 急彎導標
  for (let i = 60; i < TR.n - 30; i += 6) { const k = TR.k[i]; if (Math.abs(k) < 0.0165) continue; const s = i * DS, sg = k > 0 ? -1 : 1, mb = mbAt(s); if (inJunction(s, 12)) continue;
    signPost(mb, s, sg * (TR.hw[i] + BARRIER_OFF + 0.7), PL.CHEV, [0, 0, 1, 1], 0.6, 0.75, 1.0, k > 0); }
  // 里程牌、速限、警告、指示
  for (let k = 1; k <= ROUTE.kmMax; k++) { const s = sOfRealK(k); if (inJunction(s, 12)) continue; const uv = [(k % 20 % 4) / 4, 1 - (Math.floor(k % 20 / 4) + 1) * 102 / 512, (k % 20 % 4 + 1) / 4, 1 - Math.floor(k % 20 / 4) * 102 / 512]; signPost(mbAt(s), s, -(trackAt(s, tr).hw + BARRIER_OFF + 0.9), k < 20 ? PL.KM0 : PL.KM1, uv, 0.62, 0.5, 1.1); }
  const SG = ROUTE.signs();
  for (const g of SG) signPost(mbAt(g[0]), g[0], -(trackAt(g[0], tr).hw + BARRIER_OFF + 1.6), g[1], g[2], g[3], g[4], g[4] > 1.2 ? 2.4 : 1.9);
  // 彎道警告：每個明顯彎道入口前約 75 m，右側路邊；連續彎道只立一面「連續彎路」
  for (const w of curveSigns()) signPost(mbAt(w.s), w.s, -(trackAt(w.s, tr).hw + BARRIER_OFF + 1.3), w.chain ? PL.WARN : PL.WARN3, w.chain || w.dir > 0 ? [0, 0.26, 0.5, 0.74] : [0.5, 0.26, 1, 0.74], 1.05, 1.05);
  // 測速照相桿
  if (ROUTE.key === 'r139') { const sc = 5460, f = roadFrame(sc, -(trackAt(sc, tr).hw + BARRIER_OFF + 1), 1); f.m[13] = groundY(f.x, f.z); const mb = mbAt(sc); mb.m = f.m; mb.lay(-1).col(0.55, 0.57, 0.58, 0.3); mb.cyl(0, -0.3, 0, 0.09, 0.07, 5.2, 8, true); mb.col(0.9, 0.9, 0.9, 0.6); mb.box(0, 4.9, 0.25, 0.25, 0.2, 0.3); mb.m = null; }
  // 電線桿
  for (let i = 40; i < TR.n - 20; i += 22) { const s = i * DS, zid = zoneOf(s).id; if (!(zoneOf(s).poles || ['plateau', 'tea', 'town', 'city', 'pine', 'tunnel', 'hengshan'].includes(zid)) || inJunction(s, 14) || ROUTE.bridge(s) > 0.1) continue;
    const f = roadFrame(s, TR.hw[i] + BARRIER_OFF + 1.9, 0); const gi = gridIdx(f.x, f.z); if (gi >= 0 && (TG.MASK[gi] & 2)) continue; f.m[13] = groundY(f.x, f.z); const mb = mbAt(s); mb.m = f.m;
    mb.lay(PL.CONC).col(0.72, 0.71, 0.69, 1); mb.cyl(0, -0.5, 0, 0.17, 0.11, 9.5, 8, true); mb.lay(-1).col(0.4, 0.4, 0.4, 0.3); mb.box(0, 8.4, 0, 0.9, 0.05, 0.05); mb.box(0, 7.6, 0, 0.6, 0.04, 0.04);
    if (i % 88 === 40) { mb.col(0.5, 0.52, 0.54, 0.3); mb.cyl(0.35, 6.2, 0, 0.26, 0.26, 0.8, 8, true, true); } mb.m = null; }
  const A = [new Arena(), new Arena(), new Arena()]; // 主體、近看細節、遠看細節各合成一個大緩衝區
  for (let k = 0; k < nCh; k++) { if (!mbs[k] || !mbs[k].nv) continue; PROPS.chunks.push(mbs[k].pack(A[0])); mbs[k] = null; }
  PROPS.detail = []; dts.forEach((D, k) => { if (D && D.hi.nv) PROPS.detail.push({ hi: D.hi.pack(A[1]), lo: D.lo.pack(A[2]) }); dts[k] = null; });
  PROPS.mesh = A.map(a => a.build());
}
const _pv = [[], [], []];
// 畫一段索引 [a, b)
const drawPart = (m, a, b) => { if (b > a) { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, b - a, m.itype, a * (m.itype === gl.UNSIGNED_INT ? 4 : 2)); } };
// 畫出 _pv 裡各段的第 a～b 類三角形（類別見 MB._sort）
function drawPv(a, b) { for (const k of [1, 2, 0]) if (_pv[k].length) { for (let g = a; g <= b; g++) for (const c of _pv[k]) runAdd(c.g[g * 2], c.g[g * 2 + 1]); runDraw(PROPS.mesh[k]); } }
function drawProps(phase) {
  if (phase !== 0) return;
  useProg(PROGS.static); bindTex(0, TEX.prop, gl.TEXTURE_2D_ARRAY);
  const cp = CAM.pos, D = REN.q.detail, seen = c => sphereInFrustum(CAM.planes, c.cx, c.cy, c.cz, c.r), dist = c => Math.hypot(c.cx - cp[0], c.cz - cp[2]) - c.r; for (const l of _pv) l.length = 0;
  for (const { hi, lo } of PROPS.detail) { const d = dist(hi); if (d > D[1] || !seen(hi)) continue; if (d < D[0]) _pv[1].push(hi); else if (lo) _pv[2].push(lo); }
  for (const c of PROPS.chunks) if (dist(c) < 1600 && seen(c)) _pv[0].push(c);
  gl.enable(gl.CULL_FACE); drawPv(0, 1); gl.disable(gl.CULL_FACE); drawPv(2, 3); gl.enable(gl.CULL_FACE);
}
const propsTurn = (ci, part, n) => part === (ci & 1 ? 6 : 0) % n; // 建物、護欄、障礙物的影子在哪一份畫
function drawPropsShadow(ci, part, n) {
  if (!propsTurn(ci, part, n)) return;
  useProg(PROGS.sh_static); gl.disable(gl.CULL_FACE); for (const l of _pv) l.length = 0;
  for (const c of PROPS.chunks) if (shadowSees(ci, c.cx, c.cy, c.cz, c.r)) _pv[0].push(c);
  if (!(ci & 1)) for (const { lo } of PROPS.detail) if (lo && shadowSees(ci, lo.cx, lo.cy, lo.cz, lo.r)) _pv[2].push(lo);
  drawPv(1, 2); gl.enable(gl.CULL_FACE);
}
