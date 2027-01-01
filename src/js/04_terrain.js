// ───────────────────────── 地形：真實高程（09_geo）＋路廊整地 ─────────────────────────
const TG = { cell: 6, R: 440, chunk: 32 };
const _tz = {}, _tt = {};
function plainH(x, z) { return demAt(x, z); }
// 天然地表（未下挖），s,d 為最近路徑參數：路面高程 → 挖填邊坡 → 真實地勢＋小起伏
function terrainHraw(x, z, s, d) {
  const zp = zoneParams(s, _tz), tr = trackAt(s, _tt), ad = Math.abs(d), hw = tr.hw;
  const g0 = demAt(x, z), sea = ROUTE.water ? smooth(0.6, 7, g0) : 1;
  const g = g0 + ((fbm(x / 85, z / 85, 3, 11) - 0.5) * 4.4 * zp.und + (fbm(x / 24, z / 24, 2, 17) - 0.5) * 0.9 * zp.und) * sea * smooth(hw + 6, hw + 40, ad) * (1 - smooth(TG.R - 90, TG.R - 10, ad));
  const base = tr.y - 0.45 - tr.bank * clamp(d, -(hw + 3), hw + 3) * (1 - smooth(hw + 3, hw + 20, ad)), br = ROUTE.bridge(s);
  const h = lerp(base, g, smooth(hw + 3.5, hw + 13 + Math.min(44, Math.abs(g - base) * 1.55), ad));
  return br > 0 ? lerp(h, g0, br) : h;
}
function lowerAmt(ad, hw) { return 1.7 * (1 - smooth(hw + 9.5, hw + 17, ad)); }

// 路肩剖面高度（路面邊緣之外 0–17 m）
function shoulderY(s, d, tr, x, z) {
  const ad = Math.abs(d), sg = d < 0 ? -1 : 1, o = ad - tr.hw;
  const edgeY = tr.y - tr.bank * sg * tr.hw;
  if (ROUTE.bridge(s) > 0.5) return edgeY - 0.05;
  const verge = edgeY - 0.035 - 0.05 * Math.min(o, 2.4);
  const nat = terrainHraw(x, z, s, d) + 0.12;
  return lerp(verge, nat, smooth(2.0, 7.0, o));
}

// 不規則田區（jittered Voronoi）
const _patch = { h: 0, o: 0, e: 0 };
function patchAt(x, z) {
  const g = 118, cx = Math.floor(x / g), cz = Math.floor(z / g);
  let best = 1e18, sec = 1e18, bh = 0, bo = 0;
  for (let dz = -1; dz <= 1; dz++) for (let dx = -1; dx <= 1; dx++) {
    const ix = cx + dx, iz = cz + dz;
    const px = (ix + 0.15 + 0.7 * hash2(ix, iz, 101)) * g, pz = (iz + 0.15 + 0.7 * hash2(ix, iz, 102)) * g;
    const d = (x - px) * (x - px) + (z - pz) * (z - pz);
    if (d < best) { sec = best; best = d; bh = hash2(ix, iz, 103); bo = hash2(ix, iz, 104) > 0.5 ? 1 : 0; } else if (d < sec) sec = d;
  }
  _patch.h = bh; _patch.o = bo; _patch.e = Math.sqrt(sec) - Math.sqrt(best); // e: 距田埂距離
  return _patch;
}
function landUseAt(x, z, s, d, slope, h) {
  const zn = zoneOf(s), ad = Math.abs(d), ov = ROUTE.landOverride(s, d > 0, ad, x, z, h); if (ov >= 0) return ov;
  if (slope > 0.4) return zn.steep === undefined ? LU.FOREST : zn.steep;
  const p = patchAt(x, z);
  let acc = 0; const w = zn.w;
  for (let i = 0; i < w.length; i++) { acc += w[i]; if (p.h < acc) return i; }
  return LU.FOREST;
}

function buildTerrainData(progress) {
  const cell = TG.cell, pad = TG.R + 40;
  TG.x0 = Math.floor((TR.minX - pad) / cell) * cell; TG.z0 = Math.floor((TR.minZ - pad) / cell) * cell;
  TG.nx = Math.ceil((TR.maxX + pad - TG.x0) / cell / TG.chunk) * TG.chunk + 1;
  TG.nz = Math.ceil((TR.maxZ + pad - TG.z0) / cell / TG.chunk) * TG.chunk + 1;
  const nx = TG.nx, nz = TG.nz, N = nx * nz;
  const D2 = new Float32Array(N).fill(1e12), SI = new Int32Array(N).fill(-1);
  const Rc = Math.ceil(TG.R / cell);
  // 每個格點最近的取樣點：一個取樣點只可能是「離它比離前後兩點都近」那一窄條格點的答案，其他格點不必比（留一點餘裕，結果與全部比過相同）
  const ux = [0, 0], uz = [0, 0], uu = [0, 0];
  for (let i = 0; i < TR.n; i += 2) {
    const fx = (TR.x[i] - TG.x0) / cell, fz = (TR.z[i] - TG.z0) / cell, cz = Math.round(fz);
    for (let q = 0; q < 2; q++) { const j = q ? i + 2 : i - 2, ok = j >= 0 && j < TR.n; ux[q] = ok ? (TR.x[j] - TG.x0) / cell - fx : 0; uz[q] = ok ? (TR.z[j] - TG.z0) / cell - fz : 0; uu[q] = (ux[q] * ux[q] + uz[q] * uz[q] + 0.1) / 2; }
    const z0 = Math.max(0, cz - Rc), z1 = Math.min(nz - 1, cz + Rc);
    for (let gz = z0; gz <= z1; gz++) {
      const dz = (gz - fz) * cell, w = Math.sqrt(Math.max(0, TG.R * TG.R - dz * dz)) / cell;
      let xa = Math.max(0, Math.ceil(fx - w)), xb = Math.min(nx - 1, Math.floor(fx + w));
      for (let q = 0; q < 2; q++) { const r = uu[q] - (gz - fz) * uz[q], u = ux[q]; if (u > 0) xb = Math.min(xb, Math.floor(fx + r / u)); else if (u < 0) xa = Math.max(xa, Math.ceil(fx + r / u)); else if (r < 0) xb = -1; }
      for (let gx = xa, o = gz * nx + xa; gx <= xb; gx++, o++) { const dx = (gx - fx) * cell, d2 = dx * dx + dz * dz; if (d2 < D2[o]) { D2[o] = d2; SI[o] = i; } }
    }
  }
  TG.D = new Float32Array(N); TG.S = new Float32Array(N); TG.H = new Float32Array(N); TG.LU = new Uint8Array(N); TG.OR = new Uint8Array(N); TG.MASK = new Uint8Array(N);
  const pr = {};
  for (let gz = 0; gz < nz; gz++) for (let gx = 0; gx < nx; gx++) {
    const o = gz * nx + gx, x = TG.x0 + gx * cell, z = TG.z0 + gz * cell;
    if (SI[o] < 0) { TG.D[o] = 9999; TG.S[o] = -1; TG.H[o] = plainH(x, z); continue; }
    trackProject(x, z, SI[o] * DS, pr);
    TG.D[o] = pr.d; TG.S[o] = pr.s;
    TG.H[o] = terrainHraw(x, z, pr.s, pr.d);
  }
  // 抹平最近點切換造成的摺痕
  { const H = TG.H, B = new Float32Array(N);
    for (let pass = 0; pass < 2; pass++) {
      for (let gz = 1; gz < nz - 1; gz++) for (let gx = 1; gx < nx - 1; gx++) {
        const o = gz * nx + gx; const ad = Math.abs(TG.D[o]);
        if (ad > 9000) { B[o] = H[o]; continue; }
        const a = (H[o - 1] + H[o + 1] + H[o - nx] + H[o + nx]) * 0.2 + H[o] * 0.2;
        B[o] = lerp(H[o], a, smooth(26, 70, ad));
      }
      for (let gz = 1; gz < nz - 1; gz++) for (let gx = 1; gx < nx - 1; gx++) { const o = gz * nx + gx; H[o] = B[o]; }
    } }
  // 土地利用
  for (let gz = 0; gz < nz; gz++) for (let gx = 0; gx < nx; gx++) {
    const o = gz * nx + gx; if (TG.S[o] < 0) { TG.LU[o] = LU.FOREST; continue; }
    const x = TG.x0 + gx * cell, z = TG.z0 + gz * cell;
    const gxm = Math.max(0, gx - 1), gxp = Math.min(nx - 1, gx + 1), gzm = Math.max(0, gz - 1), gzp = Math.min(nz - 1, gz + 1);
    const sl = Math.hypot(TG.H[gz * nx + gxp] - TG.H[gz * nx + gxm], TG.H[gzp * nx + gx] - TG.H[gzm * nx + gx]) / (2 * cell);
    TG.LU[o] = landUseAt(x, z, TG.S[o], TG.D[o], sl, TG.H[o]); TG.OR[o] = _patch.o;
  }
}
function gridIdx(x, z) { const gx = Math.round((x - TG.x0) / TG.cell), gz = Math.round((z - TG.z0) / TG.cell); if (gx < 0 || gz < 0 || gx >= TG.nx || gz >= TG.nz) return -1; return gz * TG.nx + gx; }
function gridH(x, z) {
  const fx = clamp((x - TG.x0) / TG.cell, 0, TG.nx - 1.001), fz = clamp((z - TG.z0) / TG.cell, 0, TG.nz - 1.001);
  const ix = fx | 0, iz = fz | 0, tx = fx - ix, tz = fz - iz, o = iz * TG.nx + ix, H = TG.H;
  return lerp(lerp(H[o], H[o + 1], tx), lerp(H[o + TG.nx], H[o + TG.nx + 1], tx), tz);
}
const _gp = {}, _gt = {};
// 任意點的可見地表高度
function groundY(x, z) {
  const o = gridIdx(x, z);
  if (o < 0 || TG.S[o] < 0) return gridH(x, z);
  const ad = Math.abs(TG.D[o]);
  if (ad < 16) {
    trackProject(x, z, TG.S[o], _gp); const tr = trackAt(_gp.s, _gt); const a = Math.abs(_gp.d);
    if (a <= tr.hw) return tr.y - tr.bank * _gp.d;
    if (a < tr.hw + 7.5) return shoulderY(_gp.s, _gp.d, tr, x, z);
  }
  return gridH(x, z) + 0.1;
}
function markClear(x, z, r, v = 1) {
  const c = TG.cell, x0 = Math.floor((x - r - TG.x0) / c), x1 = Math.ceil((x + r - TG.x0) / c), z0 = Math.floor((z - r - TG.z0) / c), z1 = Math.ceil((z + r - TG.z0) / c);
  for (let gz = Math.max(0, z0); gz <= Math.min(TG.nz - 1, z1); gz++) for (let gx = Math.max(0, x0); gx <= Math.min(TG.nx - 1, x1); gx++) {
    const dx = TG.x0 + gx * c - x, dz = TG.z0 + gz * c - z; if (dx * dx + dz * dz <= (r + c * 0.6) * (r + c * 0.6)) TG.MASK[gz * TG.nx + gx] |= v;
  }
}
// 整平一塊基地（建物用）
function flattenPad(x, z, r, y) {
  const c = TG.cell, R = r + 14, x0 = Math.floor((x - R - TG.x0) / c), x1 = Math.ceil((x + R - TG.x0) / c), z0 = Math.floor((z - R - TG.z0) / c), z1 = Math.ceil((z + R - TG.z0) / c);
  for (let gz = Math.max(0, z0); gz <= Math.min(TG.nz - 1, z1); gz++) for (let gx = Math.max(0, x0); gx <= Math.min(TG.nx - 1, x1); gx++) {
    const o = gz * TG.nx + gx; const dx = TG.x0 + gx * c - x, dz = TG.z0 + gz * c - z, d = Math.hypot(dx, dz);
    const ad = Math.abs(TG.D[o]); const tr = trackAt(Math.max(0, TG.S[o]), _gt);
    const keep = smooth(tr.hw + 6, tr.hw + 16, ad); // 不動到路肩帶
    const t = (1 - smooth(r, R, d)) * keep;
    TG.H[o] = lerp(TG.H[o], y, t);
  }
}

// ───────────────────────── 地形網格 ─────────────────────────
const TERRAIN = { chunks: [], mid: null, far: null };
// 回傳 [soil, tea, pine, cover, veg, paved, rock, orient, plain, inst, sand, reef]
function terrainAttrs(lu, orient, slope, ad, hw) {
  const a = terrainAttrs.o; a.fill(0);
  a[7] = orient;
  switch (lu) {
    case LU.FOREST: a[3] = 1; break;
    case LU.TEA: a[1] = 1; a[9] = ad < 78 ? 1 : 0; break;
    case LU.PINE: a[2] = 1; a[9] = ad < 46 ? 1 : 0; break;
    case LU.ORCHARD: a[3] = 0.45; a[0] = 0.15; break;
    case LU.PASTURE: break;
    case LU.BETEL: a[3] = 0.3; a[0] = 0.25; break;
    case LU.BAMBOO: a[3] = 0.9; break;
    case LU.TOWN: a[5] = 0.55 * (1 - smooth(0.05, 0.13, slope)); a[0] = 0.1; break; // 斜坡上不鋪水泥
    case LU.CYPRESS: a[3] = 0.5; a[0] = 0.2; break;
    case LU.VEG: a[4] = 1; break;
    case LU.SAND: a[10] = 1; break;
    case LU.POND: break;
    case LU.SCRUB: a[3] = 0.45; break;
    case LU.ROCK: a[6] = 1; break;
  }
  if (ad < hw + 9) { const k = 1 - smooth(hw + 4, hw + 9, ad); for (let i = 0; i < 7; i++) a[i] *= 1 - k; a[9] *= 1 - k; }
  a[6] = Math.max(a[6], smooth(ROUTE.bare[0], ROUTE.bare[1], slope));
  return a;
}
terrainAttrs.o = new Float32Array(12);
// 海岸：沙灘（真實沙灘範圍）或珊瑚礁岩
function shoreAttrs(a, x, z, h, s, d) {
  if (!ROUTE.water || h > 6) return a;
  const sd = ROUTE.sandAt(x, z, s, d), rf = ROUTE.reef * (1 - sd), n = fbm(x / 19, z / 19, 2, 51) - 0.5;
  const ks = sd * (1 - smooth(ROUTE.sandTop[0], ROUTE.sandTop[1], h + n * 2)), kr = rf * (1 - smooth(1.5, 3.1, h + n * 2.6));
  a[10] = Math.max(a[10], ks); a[11] = Math.max(a[11], kr);
  const k = 1 - Math.max(ks, kr); for (const i of [0, 1, 2, 3, 4, 9]) a[i] *= k;
  return a;
}
const sunkY = () => ROUTE.cloud ? ROUTE.cloud.y - 190 : -1e9; // 埋在雲海底下、完全看不到的地面不必畫
function gridMesh(x0, z0, cell, nx, nz, hAt, attr, skirt) { // 中景／遠景的規則網格
  const N = nx * nz, H = new Float32Array(N), Hr = new Float32Array(N), low = sunkY();
  for (let gz = 0; gz < nz; gz++) for (let gx = 0; gx < nx; gx++) { const o = gz * nx + gx, r = hAt(x0 + gx * cell, z0 + gz * cell); H[o] = r[0]; Hr[o] = r[0] - r[1]; }
  const P = new Float32Array(N * 3), Nn = new Int8Array(N * 4), M0 = new Uint8Array(N * 4), M1 = new Uint8Array(N * 4), M2 = new Uint8Array(N * 4);
  for (let gz = 0; gz < nz; gz++) for (let gx = 0; gx < nx; gx++) {
    const o = gz * nx + gx, x = x0 + gx * cell, z = z0 + gz * cell, edge = skirt && (gx === 0 || gz === 0 || gx === nx - 1 || gz === nz - 1);
    P[o * 3] = x; P[o * 3 + 1] = Hr[o] - (edge ? skirt : 0); P[o * 3 + 2] = z;
    const hl = H[gz * nx + Math.max(0, gx - 1)], hr = H[gz * nx + Math.min(nx - 1, gx + 1)], hu = H[Math.max(0, gz - 1) * nx + gx], hd = H[Math.min(nz - 1, gz + 1) * nx + gx];
    const l = Math.hypot(hl - hr, 2 * cell, hu - hd);
    Nn[o * 4] = (hl - hr) / l * 127; Nn[o * 4 + 1] = 2 * cell / l * 127; Nn[o * 4 + 2] = (hu - hd) / l * 127;
    if (H[o] < low) continue;
    const a = attr(x, z, H[o], Math.hypot(hl - hr, hu - hd) / (2 * cell));
    for (let j = 0; j < 4; j++) { M0[o * 4 + j] = sat(a[j]) * 255; M1[o * 4 + j] = sat(a[4 + j]) * 255; M2[o * 4 + j] = sat(a[8 + j]) * 255; }
  }
  const idx = new Uint32Array((nx - 1) * (nz - 1) * 6); let k = 0;
  for (let gz = 0; gz < nz - 1; gz++) for (let gx = 0; gx < nx - 1; gx++) { const a = gz * nx + gx; if (H[a] < low && H[a + 1] < low && H[a + nx] < low && H[a + nx + 1] < low) continue; idx[k++] = a; idx[k++] = a + nx; idx[k++] = a + nx + 1; idx[k++] = a; idx[k++] = a + nx + 1; idx[k++] = a + 1; }
  let A = [P, Nn, M0, M1, M2], I = idx, tiles = null;
  if (k < idx.length) { // 有省略的格子：只留用得到的頂點
    const at = new Int32Array(N).fill(-1); let n = 0; I = idx.slice(0, k); for (let i = 0; i < k; i++) { const o = I[i]; if (at[o] < 0) at[o] = n++; I[i] = at[o]; }
    A = A.map((a, j) => { const w = j ? 4 : 3, b = new a.constructor(n * w); for (let o = 0; o < N; o++) if (at[o] >= 0) for (let q = 0; q < w; q++) b[at[o] * w + q] = a[o * w + q]; return b; });
    const q = A[0], t = tileMesh(I, 1900, i => [q[i * 3], q[i * 3 + 1], q[i * 3 + 2]]); I = t.idx; tiles = t.tiles;
  }
  const m = mkVAO([{ loc: 0, data: A[0], size: 3 }, { loc: 1, data: A[1], size: 4, type: gl.BYTE, norm: true }, { loc: 3, data: A[2], size: 4, type: gl.UNSIGNED_BYTE, norm: true },
  { loc: 4, data: A[3], size: 4, type: gl.UNSIGNED_BYTE, norm: true }, { loc: 5, data: A[4], size: 4, type: gl.UNSIGNED_BYTE, norm: true }], I);
  if (tiles) m.tiles = tiles; return m;
}
// 把大片網格的三角形分成一塊一塊（邊長 T 公尺），畫的時候可以略過鏡頭外的；pos(i) 回傳頂點的 [x, y, z]
function tileMesh(I, T, pos, pad = 0) {
  const B = new Map(), out = new I.constructor(I.length), tiles = []; let o = 0;
  for (let k = 0; k < I.length; k += 3) { const p = pos(I[k]), key = Math.floor(p[0] / T) * 4096 + Math.floor(p[2] / T); let b = B.get(key); if (!b) B.set(key, b = []); b.push(k); }
  for (const b of B.values()) {
    const lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9], o0 = o;
    for (const k of b) for (let q = 0; q < 3; q++) { const v = out[o++] = I[k + q], p = pos(v); for (let a = 0; a < 3; a++) { lo[a] = Math.min(lo[a], p[a]); hi[a] = Math.max(hi[a], p[a]); } }
    tiles.push({ o: o0, n: o - o0, cx: (lo[0] + hi[0]) / 2, cy: (lo[1] + hi[1]) / 2, cz: (lo[2] + hi[2]) / 2, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2 + pad });
  }
  return { idx: out, tiles };
}
function drawTiles(m) { for (const t of m.tiles) if (sphereInFrustum(CAM.planes, t.cx, t.cy, t.cz, t.r)) runAdd(t.o, t.n); runDraw(m); }

function buildTerrainMeshes() {
  const cell = TG.cell, C = TG.chunk, nx = TG.nx, nz = TG.nz, V = C + 1;
  // 共享索引（含裙邊）
  const mkIdx = (st) => {
    const idx = []; const q = (a, b, c, d) => idx.push(a, b, c, a, c, d);
    for (let z = 0; z < C; z += st) for (let x = 0; x < C; x += st) { const a = z * V + x; q(a, a + st * V, a + st * V + st, a + st); }
    const S0 = V * V; // skirt verts: 4 edges × V
    for (let i = 0; i < C; i += st) {
      q(i, i + st, S0 + i + st, S0 + i);                                           // z=0 edge
      q(C * V + i + st, C * V + i, S0 + V + i, S0 + V + i + st);                    // z=C edge
      q((i + st) * V, i * V, S0 + 2 * V + i, S0 + 2 * V + i + st);                  // x=0 edge
      q(i * V + C, (i + st) * V + C, S0 + 3 * V + i + st, S0 + 3 * V + i);          // x=C edge
    }
    return new Uint16Array(idx);
  };
  // 每 GN 塊地形合成一組，共用同一份頂點緩衝區；索引（三種疏密 × GN 塊）所有組共用
  const nvert = V * V + 4 * V, GN = Math.floor(65535 / nvert), pat = [mkIdx(1), mkIdx(2), mkIdx(4)], ix = new Uint16Array(GN * (pat[0].length + pat[1].length + pat[2].length)); let io = 0;
  TERRAIN.lod = pat.map(p => { const o = io; for (let j = 0; j < GN; j++) for (let k = 0; k < p.length; k++) ix[io++] = p[k] + j * nvert; return { o, n: p.length }; });
  TERRAIN.ib = gl.createBuffer(); gl.bindVertexArray(null); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, TERRAIN.ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, ix, gl.STATIC_DRAW);
  TERRAIN.groups = []; let grp = [];
  const flush = () => {
    if (!grp.length) return;
    const vao = gl.createVertexArray(), vb = gl.createBuffer(), I = grp[0].I; gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, grp.length * nvert * I.stride, gl.STATIC_DRAW); bindLayout(I);
    grp.forEach((c, j) => { gl.bufferSubData(gl.ARRAY_BUFFER, j * nvert * I.stride, c.I.data); c.j = j; }); for (const c of grp) c.I = null;
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, TERRAIN.ib); gl.bindVertexArray(null); TERRAIN.groups.push({ vao, chunks: grp }); grp = [];
  };
  // render heights (下挖路肩帶)
  const HR = new Float32Array(nx * nz), low = sunkY();
  const tr = {};
  for (let o = 0; o < nx * nz; o++) {
    let h = TG.H[o];
    if (TG.S[o] >= 0) { const ad = Math.abs(TG.D[o]); if (ad < 30) { trackAt(TG.S[o], tr); h -= lowerAmt(ad, tr.hw); } }
    HR[o] = h;
  }
  TG.HR = HR;
  for (let cz = 0; cz < (nz - 1) / C; cz++) for (let cx = 0; cx < (nx - 1) / C; cx++) {
    let minD = 1e9;
    for (let z = 0; z <= C; z += 4) for (let x = 0; x <= C; x += 4) minD = Math.min(minD, Math.abs(TG.D[(cz * C + z) * nx + cx * C + x]));
    if (minD > TG.R - 8) continue;
    const P = new Float32Array(nvert * 3), Nn = new Int8Array(nvert * 4), M0 = new Uint8Array(nvert * 4), M1 = new Uint8Array(nvert * 4), M2 = new Uint8Array(nvert * 4);
    let y0 = 1e9, y1 = -1e9;
    for (let z = 0; z <= C; z++) for (let x = 0; x <= C; x++) {
      const gx = cx * C + x, gz = cz * C + z, o = gz * nx + gx, k = z * V + x, wx = TG.x0 + gx * cell, wz = TG.z0 + gz * cell;
      const h = HR[o];
      P[k * 3] = wx; P[k * 3 + 1] = h; P[k * 3 + 2] = wz;
      if (h < y0) y0 = h; if (h > y1) y1 = h;
      const hl = HR[gz * nx + Math.max(0, gx - 1)], hr = HR[gz * nx + Math.min(nx - 1, gx + 1)], hu = HR[Math.max(0, gz - 1) * nx + gx], hd = HR[Math.min(nz - 1, gz + 1) * nx + gx];
      let nxn = (hl - hr), nyn = 2 * cell, nzn = (hu - hd); const l = Math.sqrt(nxn * nxn + nyn * nyn + nzn * nzn);
      Nn[k * 4] = nxn / l * 127; Nn[k * 4 + 1] = nyn / l * 127; Nn[k * 4 + 2] = nzn / l * 127;
      const slope = Math.sqrt(nxn * nxn + nzn * nzn) / (2 * cell);
      const ad = Math.abs(TG.D[o]); let hw = 5; if (TG.S[o] >= 0 && ad < 40) hw = trackAt(TG.S[o], tr).hw;
      let a;
      if (TG.S[o] < 0) a = backAttrs(wx, wz, h, slope);
      else { a = terrainAttrs(TG.LU[o], TG.OR[o], slope, ad, hw); if (TG.MASK[o] & 2) { const k = 1 - smooth(0.06, 0.15, slope); if (k > 0) { for (let q = 0; q < 7; q++) a[q] *= 1 - k; a[9] *= 1 - k; a[5] = k; } } shoreAttrs(a, wx, wz, TG.H[o], TG.S[o], TG.D[o]); }
      for (let j = 0; j < 4; j++) { M0[k * 4 + j] = a[j] * 255; M1[k * 4 + j] = a[4 + j] * 255; M2[k * 4 + j] = a[8 + j] * 255; }
    }
    if (y1 < low) continue;
    // skirts
    const sk = (e, i, src) => {
      const k = V * V + e * V + i;
      P[k * 3] = P[src * 3]; P[k * 3 + 1] = P[src * 3 + 1] - 14; P[k * 3 + 2] = P[src * 3 + 2];
      for (let j = 0; j < 4; j++) { Nn[k * 4 + j] = Nn[src * 4 + j]; M0[k * 4 + j] = M0[src * 4 + j]; M1[k * 4 + j] = M1[src * 4 + j]; M2[k * 4 + j] = M2[src * 4 + j]; }
    };
    for (let i = 0; i <= C; i++) { sk(0, i, i); sk(1, i, C * V + i); sk(2, i, i * V); sk(3, i, i * V + C); }
    const m = { I: interleave([{ loc: 0, data: P, size: 3 }, { loc: 1, data: Nn, size: 4, type: gl.BYTE, norm: true }, { loc: 3, data: M0, size: 4, type: gl.UNSIGNED_BYTE, norm: true },
    { loc: 4, data: M1, size: 4, type: gl.UNSIGNED_BYTE, norm: true }, { loc: 5, data: M2, size: 4, type: gl.UNSIGNED_BYTE, norm: true }]) };
    m.cx = TG.x0 + (cx + 0.5) * C * cell; m.cz = TG.z0 + (cz + 0.5) * C * cell; m.cy = (y0 + y1) / 2;
    m.r = Math.hypot(C * cell * 0.71, (y1 - y0) / 2 + 12);
    grp.push(m); if (grp.length === GN) flush();
  }
  flush();
  buildBackTerrain();
  buildSeaMap();
}

// 路廊以外（中景、遠景）的地表：依真實高程與坡度判斷平原、草原、森林
const _ba = new Float32Array(12);
function backAttrs(x, z, h, slope) {
  const a = _ba; a.fill(0);
  if (ROUTE.alpine) { const q = alpineAt(x, z, h); a[3] = q.w * (1 - q.r); a[6] = Math.max(q.r, smooth(0.95, 1.5, slope)); return a; }
  a[7] = patchAt(x, z).o;
  const flat = 1 - smooth(0.05, 0.14, slope), plain = ROUTE.plainPatch ? flat * (1 - smooth(ROUTE.plainTop * 0.7, ROUTE.plainTop, h)) : 0;
  const open = ROUTE.openLand * (1 - smooth(0.18, 0.42, slope)) * smooth(0.42, 0.56, fbm(x / 420, z / 420, 3, 61));
  a[8] = plain; a[3] = (1 - plain) * (1 - open); a[6] = smooth(0.75, 1.2, slope);
  return ROUTE.water ? shoreAttrs(a, x, z, h, -1, 0) : a;
}
function buildBackTerrain() {
  const nt = TR.n, R = TG.R, near = (x, z, far = R + 130) => { let b = 1e18; for (let i = 0; i < nt; i += 14) { const dx = x - TR.x[i], dz = z - TR.z[i], d = dx * dx + dz * dz; if (d < b) b = d; if (d > far * far) i += 14 * Math.floor((Math.sqrt(d) - far) / (14 * TR.seg)); } return Math.sqrt(b); }; // 超過 far 的不需要準確值：離得遠就一次跳過好幾點
  const c = 30, x0 = TG.x0, z0 = TG.z0, nx = Math.ceil((TG.nx - 1) * TG.cell / c) + 1, nz = Math.ceil((TG.nz - 1) * TG.cell / c) + 1;
  // 中景（30 m 一格）在路廊附近只是墊在細地形下面：每個點都要低過周圍一格內整過地的細地形，
  // 否則公路切進山壁的地方，粗網格會直接跨過路面，把路和車蓋進草坡裡
  // 高山：遠處的高程資料一格 128 公尺，補上山脊與沖蝕溝的細節，稜線才銳利；公路附近維持原始高程
  const crag = (x, z) => { if (!ROUTE.alpine) return 0; const t = smooth(R + 150, R + 600, near(x, z, R + 600)); return t > 0 ? (ridged(x / 640, z / 640, 4, 301) - 0.5) * 78 * t : 0; };
  const k = c / TG.cell, under = (x, z) => { const gx = Math.round((x - TG.x0) / TG.cell), gz = Math.round((z - TG.z0) / TG.cell); let m = 1e9; for (let j = Math.max(0, gz - k); j <= Math.min(TG.nz - 1, gz + k); j++) for (let i = Math.max(0, gx - k); i <= Math.min(TG.nx - 1, gx + k); i++) m = Math.min(m, TG.HR[j * TG.nx + i]); return m - 1.5; };
  TERRAIN.mid = gridMesh(x0, z0, c, nx, nz, (x, z) => { const h = demAt(x, z) + crag(x, z), d = near(x, z), low = 9 * (1 - smooth(R - 80, R + 130, d)); return [h, d < 140 ? Math.max(low, h - under(x, z)) : low]; }, backAttrs, 60);
  const F = GEO.cur.far, fc = F.c, x1 = x0 + (nx - 1) * c, z1 = z0 + (nz - 1) * c, fs = ROUTE.alpine && !REN.touch ? 2 : 1;
  TERRAIN.far = gridMesh(F.x0 + fc * 2, F.z0 + fc * 2, fc / fs, (F.nx - 5) * fs + 1, (F.nz - 5) * fs + 1, (x, z) => { const e = Math.min(x - x0, x1 - x, z - z0, z1 - z); return [demAt(x, z) + (e > 400 ? 0 : crag(x, z)), e > 0 ? 24 + 70 * smooth(fc, fc * 2.5, e) : 0]; }, backAttrs, 0);
}

const TERRAIN_VS = GLSL_HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec4 aNrm; layout(location=3) in vec4 aM0; layout(location=4) in vec4 aM1; layout(location=5) in vec4 aM2;
out vec3 vW; out vec3 vN; out vec4 vM0; out vec4 vM1; out vec4 vM2;
void main(){ vW = aPos; vN = aNrm.xyz; vM0 = aM0; vM1 = aM1; vM2 = aM2; gl_Position = uViewProj * vec4(aPos, 1.); }`;
// 箭竹草坡的顏色：大塊深淺不一的黃綠色，地表與路邊的竹叢共用（l：1 公尺見方的貼圖該用第幾層縮圖）
const GLSL_ALP = `
vec3 alpGrass(vec2 p, float l){ float w = textureLod(uNoise, p/1130., max(l - 10.1, 0.)).g*.4 + textureLod(uNoise, mat2(.8,.6,-.6,.8)*p/410., max(l - 8.7, 0.)).r*.34 + textureLod(uNoise, p/61., max(l - 5.9, 0.)).r*.26; return mix(vec3(.064,.086,.030), vec3(.148,.146,.056), smoothstep(.34, .66, w)); }`;
const TERRAIN_FS = GLSL_HEAD + GLSL_LIGHT + GLSL_ALP + `
uniform sampler2DArray uTex0;
uniform vec4 uSea; uniform vec3 uSoil; uniform vec4 uStyle;
vec3 grassTint(float dry){ return mix(vec3(.64,.71,.68), vec3(1.16,.89,.96), dry); }
// uStyle: 草地乾枯度, 高山（1＝箭竹草坡、冷杉林、板岩）, 平原魚塭比例, 岩石色（0 紅土 1 珊瑚石灰岩）
in vec3 vW; in vec3 vN; in vec4 vM0; in vec4 vM1; in vec4 vM2;
out vec4 oCol;
float hash21(vec2 p){ p = fract(p*vec2(123.34, 456.21)); p += dot(p, p+45.32); return fract(p.x*p.y); }
float rows(float c, float pitch, float duty, out float fw){
  float r = c/pitch; fw = fwidth(r);
  float m = 1. - smoothstep(duty*.5 - fw, duty*.5 + fw, abs(fract(r)-.5));
  return mix(m, duty, smoothstep(.35, .9, fw));
}
const mat2 ROT = mat2(.8, .6, -.6, .8);
vec3 desat(vec3 c, float k){ return mix(vec3(dot(c, vec3(.3,.58,.12)))*vec3(1.03,1.,.86), c, k); }
// 兩個尺度、兩個角度交疊，避免看出貼圖重複
vec3 gtex(float l, vec2 uv, float s, float k, float near){
  vec3 far = texture(uTex0, vec3(ROT*uv/(s*7.3), l)).rgb;
  if(near < .01) return far;
  vec3 a = texture(uTex0, vec3(uv/s, l)).rgb, b = texture(uTex0, vec3(ROT*uv/(s*1.37) + .31, l)).rgb;
  return mix(far, mix(a, b, k)*(.55 + .45*far/max(dot(far, vec3(.333)), .02)), near*.85);
}
// 只在部分地方出現的圖層改用自帶微分／指定層級的取樣：放在 if 裡才會真的被跳過（texture() 會被編譯器提到分支外，每點都全部取樣）
vec2 GX, GY; float nl;
#define NZ(p, S) textureLod(uNoise, (p)/S, nl - log2(S))
vec3 gtexG(float l, vec2 uv, float s, float k, float near){
  float f = 1./(s*7.3), q = 1./(s*1.37);
  vec3 far = textureGrad(uTex0, vec3(ROT*uv*f, l), ROT*GX*f, ROT*GY*f).rgb;
  if(near < .01) return far;
  vec3 a = textureGrad(uTex0, vec3(uv/s, l), GX/s, GY/s).rgb, b = textureGrad(uTex0, vec3(ROT*uv*q + .31, l), ROT*GX*q, ROT*GY*q).rgb;
  return mix(far, mix(a, b, k)*(.55 + .45*far/max(dot(far, vec3(.333)), .02)), near*.85);
}
void main(){
  vec3 n = normalize(vN);
  vec3 V = uCam.xyz - vW; float dist = length(V);
  vec2 uv = vW.xz; GX = dFdx(uv); GY = dFdy(uv); nl = .5*log2(max(dot(GX, GX), dot(GY, GY))*65536. + 1e-9);
  vec4 nzA = texture(uNoise, uv/330.), nzB = texture(uNoise, uv/61.), nzC = texture(uNoise, uv/13.);
  float near = 1. - smoothstep(35., 190., dist), dk = smoothstep(.35, .65, nzB.g);
  // 草地：濕潤處深綠、乾燥處枯黃，大尺度色塊加小尺度斑駁
  vec3 grass = gtex(0., uv, 4.1, dk, near);
  float dry = clamp(uStyle.x + (nzA.r - .5)*.9 + (nzB.b - .5)*.5, 0., 1.);
  grass = desat(grass, .7) * grassTint(dry) * mix(.8, 1.16, nzC.g);
  grass *= mix(1., .62 + .76*texture(uNoise, uv/7.7).r, .55); // 草叢間的明暗
  bool alp = uStyle.y > .5;
  if(alp) grass = mix(grass*vec3(.96,.9,.78), alpGrass(uv, nl)*mix(.74, 1.2, nzC.g), mix(.7, .93, smoothstep(120., 900., dist))); // 玉山箭竹：黃綠色的草坡，遠看像絨布
  vec3 soil = uSoil*.2; if(vM0.r + vM0.g + vM0.b + vM1.r + vM1.b > .004 || uStyle.w > .5) soil = gtexG(1., uv, 4.3, dk, near) * mix(.82, 1.12, nzB.r) * uSoil;
  vec3 col = grass;
  if(uStyle.w > .5){ // 龍磐：草原上零星露出的紅土與石灰岩
    float bare = smoothstep(.66, .78, nzB.r*.62 + nzC.b*.38) * (1. - vM0.a), lm = smoothstep(.7, .8, nzB.b*.5 + nzC.g*.5) * (1. - vM0.a);
    col = mix(col, desat(soil, .62)*vec3(.95,.86,.8), bare*.6); lm *= .75*smoothstep(8., 26., vW.y - uSea.x); if(lm > .004) col = mix(col, gtexG(7., uv, 5.7, dk, near)*1.25, lm);
  }
  float orient = step(.5, vM1.a), rc = mix(uv.y, uv.x, orient), inst = vM2.y * (1. - smoothstep(170., 230., dist)), fw;
  // 茶園
  if(vM0.g > .01){
    float h = rows(rc, 1.8, .6, fw);
    vec3 teaTop = mix(vec3(.05,.1,.022), vec3(.105,.165,.035), nzC.r) * mix(.85,1.15,nzB.b);
    vec3 far = mix(soil*.55, teaTop, h), nearG = mix(soil*.8, soil*.3, h*.8);
    col = mix(col, mix(far, nearG, inst), vM0.g);
  }
  // 鳳梨田
  if(vM0.b > .01){
    float h = rows(rc, 1.5, .55, fw);
    float dots = mix(.75 + .25*sin(mix(uv.x, uv.y, orient)*5.2), 1., smoothstep(.1,.4,fw));
    vec3 pine = mix(vec3(.1,.13,.085), vec3(.15,.18,.105), nzC.g);
    vec3 far = mix(soil, pine, h*dots*.92), nearG = mix(soil, soil*.55, h*.5);
    col = mix(col, mix(far, nearG, inst), vM0.b);
  }
  // 菜園／薑田
  if(vM1.r > .01){
    float h = rows(rc, 1.25, .5, fw);
    vec3 crop = mix(vec3(.07,.13,.03), vec3(.13,.18,.05), nzB.a);
    col = mix(col, mix(soil*.85, crop, h*step(.25, nzA.g + nzB.r*.3)), vM1.r);
  }
  col = mix(col, soil, vM0.r * (.6 + .4*nzB.g));
  // 森林：近看落葉林床與下層草本，遠看連綿樹冠
  float cover = vM0.a, farK = smoothstep(90., 230., dist);
  if(alp) cover = smoothstep(.36, .6, cover + (nzC.b*.55 + nzB.a*.45 - .5)*.75); // 林緣參差不齊，不會糊成一片
  if(cover > .01){
    vec3 litter = desat(gtexG(2., uv, 3.7, dk, near), .55) * vec3(.74,.76,.8) * mix(.75,1.1,nzB.r);
    vec3 under = mix(litter, grass*.8, smoothstep(.22, .6, nzB.b*.6 + nzC.r*.5));
    float c1 = NZ(uv, 21.).r, c2 = NZ(uv + normalize(uSun.xz + 1e-4)*2.6, 21.).r;
    float c3 = NZ(uv, 7.3).g, c4 = NZ(uv, 140.).b;
    float bump = clamp(.62 + (c1-c2)*2.6, .22, 1.2)*(.62 + .55*c3);
    vec3 can = mix(vec3(.018,.036,.012), vec3(.062,.088,.026), c1*.65 + c4*.35) * bump * mix(vec3(.9,1.,.85), vec3(1.2,1.08,.8), nzA.b) * 1.25;
    if(alp){ vec2 sd = normalize(uSun.xz + 1e-4)*3.5; float t1 = NZ(uv, 89.).b, t2 = NZ(uv + sd, 89.).b, t3 = NZ(ROT*uv, 47.).a; can = mix(vec3(.008,.017,.011), vec3(.032,.048,.025), clamp(.42 + (t1 - t2)*2.6 + (t3 - .5)*.5 + (c4 - .5)*.5, 0., 1.)); } // 針葉林：一棵棵尖尖的樹頂
    col = mix(col, mix(under, can, farK), cover);
  }
  // 鋪面／砂石地
  if(vM1.g > .01){ vec3 pave = gtexG(3., uv, 5.3, dk, near) * mix(.8,1.05,nzB.g); col = mix(col, pave*.8, vM1.g); }
  // 岩壁與裸露邊坡：岩層方向的條紋
  float rk = vM1.b; if(alp) rk = smoothstep(.4, .6, rk + (nzC.r*.5 + nzB.g*.5 - .5)*.8);
  if(rk > .01){
    float st = textureLod(uNoise, vec2((uv.x + uv.y)*.011, vW.y*.09 + nzB.r*.35), max(nl - 3., 0.)).r, cr = textureLod(uNoise, vec2((uv.x - uv.y)*.05, vW.y*.03), max(nl - 4., 0.)).g;
    vec3 lime = mix(vec3(.17,.15,.12), vec3(.42,.39,.32), st) * mix(.62, 1.1, cr);
    vec3 rock = mix(soil*mix(.75,1.3,st)*mix(.8,1.1,cr), lime, uStyle.w);
    if(alp){ rock = mix(vec3(.125,.12,.112), vec3(.31,.29,.255), st*.7 + cr*.3)*(.5 + 1.5*gtexG(7., uv, 5.7, dk, near).g)*mix(.72, 1.12, nzC.b); rock = mix(rock, grass, smoothstep(.56, .72, nzB.b*.5 + nzC.g*.5)*.8); } // 板岩碎石，零星長草
    col = mix(col, rock, alp ? rk : vM1.b * smoothstep(.2, .55, nzC.r*.5 + nzB.g*.4 + vM1.b*.45));
  }
  // 平原：稻田拼布、聚落
  if(vM2.x > .01){
    vec2 q = uv*mat2(.9659,-.2588,.2588,.9659), gs = vec2(86.,52.), cell = floor(q/gs), f = fract(q/gs);
    float h1 = hash21(cell), h2 = hash21(cell+7.3), fq = fwidth(q.x)/52.;
    vec3 pad = h1 < .5 ? mix(vec3(.075,.12,.03), vec3(.13,.17,.05), h2) : h1 < .72 ? mix(vec3(.2,.17,.075), vec3(.27,.22,.1), h2) : h1 < .84 ? mix(vec3(.13,.1,.07), vec3(.18,.14,.1), h2) : vec3(.05,.085,.03);
    if(hash21(cell+11.) < uStyle.z) pad = vec3(.03,.055,.065);
    float edge = smoothstep(.0,.035,f.x)*smoothstep(.0,.05,f.y);
    pad = mix(vec3(.13,.15,.09), pad, mix(1., edge, 1.-smoothstep(.02,.2,fq)));
    pad = mix(pad, vec3(.115,.135,.055), smoothstep(.25, 1.2, fq));
    float town = smoothstep(.58,.68, NZ(uv, 3900.).r*.72 + NZ(uv, 900.).g*.42);
    vec2 bc = floor(uv/19.); float bh = hash21(bc), bf = smoothstep(.3, 1.4, fwidth(uv.x)/19.);
    vec3 tcol = mix(mix(vec3(.2,.2,.2), vec3(.5,.48,.45), bh), vec3(.34,.12,.08), step(.86, hash21(bc+1.7)));
    tcol = mix(tcol, vec3(.06,.085,.035), step(.66, hash21(bc+3.)));
    pad = mix(pad, mix(tcol, vec3(.25,.25,.235), bf), town*.9);
    col = mix(col, pad, vM2.x);
  }
  // 海岸：沙灘與隆起珊瑚礁岩；貼近水面處潮濕變深
  float wet = uSea.y * (1. - smoothstep(.12, .95 + nzB.r*.5, vW.y - uSea.x));
  float ndlK = 1.;
  if(vM2.z > .01){
    vec3 sand = gtexG(6., uv, 3.1, dk, near) * mix(.9, 1.06, nzB.g);
    sand = mix(sand, grass*.9, smoothstep(.62, .8, nzB.r*.6 + nzC.g*.5) * smoothstep(1.8, 3.2, vW.y - uSea.x) * .7);
    col = mix(col, sand*(1. - .52*wet), smoothstep(.15, .6, vM2.z + (nzC.r - .5)*.35));
  }
  if(vM2.w > .01){
    vec3 reef = gtexG(7., uv, 5.7, dk, near) * mix(.7, 1.2, nzC.b);
    float green = smoothstep(.5, .72, nzB.g*.55 + nzC.r*.45) * smoothstep(1., 2.4, vW.y - uSea.x);
    reef = mix(reef, vec3(.055,.085,.03), green);
    float k = smoothstep(.15, .6, vM2.w + (nzC.r - .5)*.5);
    col = mix(col, reef*(1. - .55*wet), k);
    n = normalize(n + k*(NZ(uv, 3.3).rgb - .5).xzy*vec3(1.5,0.,1.5)*near);
  }
  if(alp && dist > 400.){ // 遠山：沖蝕溝與岩稜的細節
    float e = 16., st = smoothstep(.1, .5, 1. - n.y)*smoothstep(400., 1500., dist);
    #define GUL(p) (1. - abs(NZ(p, 1350.).g*2. - 1.) + .5 - abs(NZ(p, 1190.).b - .5))
    if(st > .01){ float r0 = GUL(uv); n = normalize(n + vec3(r0 - GUL(uv + vec2(e, 0.)), 0., r0 - GUL(uv + vec2(0., e)))*(1.9*st)); col *= mix(1., .62 + .42*r0, st*.75); }
  }
  // 小尺度起伏讓光影更細
  n = normalize(n + (texture(uNoise, uv/2.1).rgb - .5).xzy*vec3(.42,0.,.42)*near);
  float ndl = max(dot(n, uSun.xyz), 0.) * ndlK;
  float sh = shadowAt(vW, normalize(vN));
  float ao = mix(1., .6, cover*(1. - farK));
  vec3 lit = col * (uSunCol.rgb * ndl * sh + ambientL(n) * ao);
  if(alp) lit += col * uSunCol.rgb * max(uSun.y, 0.) * (.03 + .3*(1. - n.y)) * ao; // 對面向陽草坡與雲海的反光：背光的陡坡不會黑成一團
  // 草尖逆光透亮
  vec3 Vn = V/dist; float back = pow(max(dot(-Vn, uSun.xyz), 0.), 3.) * (1. - cover*.6)*(1. - max(vM2.z, max(vM2.w, max(vM1.g, vM1.b))));
  lit += grass * vec3(1.1,1.05,.55) * uSunCol.rgb * sh * back * .16;
  oCol = vec4(fogged(lit, vW), 1.);
}`;
