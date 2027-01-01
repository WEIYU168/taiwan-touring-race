// ───────────────────────── 真實地理：解碼與取樣 ─────────────────────────
// 內嵌資料是「預測殘差 → deflate → base64」。inflateRaw 是精簡的同步解壓（瀏覽器內建的 DecompressionStream 是非同步且舊機型沒有）。
function inflateRaw(src) {
  let p = 0, bit = 0, nb = 0, out = new Uint8Array(1 << 18), n = 0;
  const bits = k => { while (nb < k) { bit |= src[p++] << nb; nb += 8; } const v = bit & ((1 << k) - 1); bit >>>= k; nb -= k; return v; };
  const room = k => { if (n + k > out.length) { const o = new Uint8Array(Math.max(out.length * 2, n + k)); o.set(out); out = o; } };
  const tree = len => { // 正規霍夫曼：count／symbol 表
    const count = new Uint16Array(16), offs = new Uint16Array(16), sym = new Uint16Array(len.length);
    for (const l of len) count[l]++; count[0] = 0; for (let i = 1; i < 16; i++) offs[i] = offs[i - 1] + count[i - 1];
    for (let i = 0; i < len.length; i++) if (len[i]) sym[offs[len[i]]++] = i; return { count, sym };
  };
  const decode = t => { let code = 0, first = 0, idx = 0; for (let l = 1; l < 16; l++) { code |= bits(1); const c = t.count[l]; if (code - c < first) return t.sym[idx + code - first]; idx += c; first = (first + c) << 1; code <<= 1; } throw new Error('inflate'); };
  const LB = [3, 4, 5, 6, 7, 8, 9, 10, 11, 13, 15, 17, 19, 23, 27, 31, 35, 43, 51, 59, 67, 83, 99, 115, 131, 163, 195, 227, 258], LX = [0, 0, 0, 0, 0, 0, 0, 0, 1, 1, 1, 1, 2, 2, 2, 2, 3, 3, 3, 3, 4, 4, 4, 4, 5, 5, 5, 5, 0];
  const DB = [1, 2, 3, 4, 5, 7, 9, 13, 17, 25, 33, 49, 65, 97, 129, 193, 257, 385, 513, 769, 1025, 1537, 2049, 3073, 4097, 6145, 8193, 12289, 16385, 24577], DX = [0, 0, 0, 0, 1, 1, 2, 2, 3, 3, 4, 4, 5, 5, 6, 6, 7, 7, 8, 8, 9, 9, 10, 10, 11, 11, 12, 12, 13, 13];
  let last = 0;
  while (!last) {
    last = bits(1); const type = bits(2);
    if (type === 0) { bit = 0; nb = 0; const l = src[p] | src[p + 1] << 8; p += 4; room(l); out.set(src.subarray(p, p + l), n); n += l; p += l; continue; }
    let lt, dt;
    if (type === 1) { const l = new Uint8Array(288); l.fill(8, 0, 144); l.fill(9, 144, 256); l.fill(7, 256, 280); l.fill(8, 280, 288); lt = tree(l); dt = tree(new Uint8Array(30).fill(5)); }
    else {
      const hl = bits(5) + 257, hd = bits(5) + 1, hc = bits(4) + 4, cl = new Uint8Array(19), O = [16, 17, 18, 0, 8, 7, 9, 6, 10, 5, 11, 4, 12, 3, 13, 2, 14, 1, 15];
      for (let i = 0; i < hc; i++) cl[O[i]] = bits(3);
      const ct = tree(cl), L = new Uint8Array(hl + hd);
      for (let i = 0; i < hl + hd;) { const s = decode(ct); if (s < 16) L[i++] = s; else { const v = s === 16 ? L[i - 1] : 0; let r = s === 16 ? 3 + bits(2) : s === 17 ? 3 + bits(3) : 11 + bits(7); while (r--) L[i++] = v; } }
      lt = tree(L.subarray(0, hl)); dt = tree(L.subarray(hl));
    }
    for (;;) {
      const s = decode(lt); if (s === 256) break;
      if (s < 256) { room(1); out[n++] = s; continue; }
      const len = LB[s - 257] + bits(LX[s - 257]), d = decode(dt), dist = DB[d] + bits(DX[d]); room(len);
      for (let i = 0; i < len; i++, n++) out[n] = out[n - dist];
    }
  }
  return out.subarray(0, n);
}
function geoArr(str, nx, nz, q) {
  const bs = atob(str), u = new Uint8Array(bs.length); for (let i = 0; i < u.length; i++) u[i] = bs.charCodeAt(i);
  const r = inflateRaw(u), N = nx * nz, o = new Int32Array(N), f = new Float32Array(N);
  for (let k = 0; k < N; k++) {
    const z = r[k] | r[N + k] << 8, d = z & 1 ? -(z + 1) / 2 : z / 2, x = k % nx;
    o[k] = d + (k < nx ? (x ? o[k - 1] : 0) : x ? o[k - 1] + o[k - nx] - o[k - nx - 1] : o[k - nx]);
    f[k] = o[k] * q;
  }
  return f;
}
const GEO = { cur: null, cache: {} };
function geoLoad(key) {
  if (!GEO.cache[key]) {
    const g = GEO_SRC[key], F = (a, h) => ({ x0: a[0], z0: a[1], c: a[2], nx: a[3], nz: a[4], h }), mask = s => s ? F(g.g, geoArr(s, g.g[3], g.g[4], 1 / 15)) : null;
    GEO.cache[key] = { key, vs: g.vs, poi: g.poi, bridge: g.bridge || 0, len: g.len, px: geoArr(g.px, g.np, 1, 0.01).map(v => v + g.p0[0]), pz: geoArr(g.pz, g.np, 1, 0.01).map(v => v + g.p0[1]), y: geoArr(g.y, g.ny, 1, 0.05),
      f: F(g.g, geoArr(g.h, g.g[3], g.g[4], g.q)), far: F(g.f, geoArr(g.fh, g.f[3], g.f[4], 2)), b: mask(g.b), w: mask(g.w), r: mask(g.r), alt0: g.alt0 || 0 };
  }
  return GEO.cur = GEO.cache[key];
}
// 均勻三次 B 樣條取樣（C2 連續，地形沒有折面）
const bsW = (w, o, u) => { const v = 1 - u; w[o] = v * v * v / 6; w[o + 1] = (3 * u * u * u - 6 * u * u + 4) / 6; w[o + 2] = (-3 * u * u * u + 3 * u * u + 3 * u + 1) / 6; w[o + 3] = u * u * u / 6; };
function gridSpline(G, x, z) {
  const w = G.w || (G.w = new Float64Array(8)); // 權重記在格網上：逐列掃描時 z 不變，不必重算
  if (x !== G.lx) { const f = clamp((x - G.x0) / G.c, 1, G.nx - 2.001); G.lx = x; G.ix = f | 0; bsW(w, 0, f - G.ix); }
  if (z !== G.lz) { const f = clamp((z - G.z0) / G.c, 1, G.nz - 2.001); G.lz = z; G.iz = f | 0; bsW(w, 4, f - G.iz); }
  const H = G.h, w0 = w[0], w1 = w[1], w2 = w[2], w3 = w[3]; let s = 0, o = (G.iz - 1) * G.nx + G.ix - 1;
  for (let j = 4; j < 8; j++, o += G.nx) s += w[j] * (w0 * H[o] + w1 * H[o + 1] + w2 * H[o + 2] + w3 * H[o + 3]);
  return s;
}
// 真實地勢高度（公尺，遊戲尺度）；細格網之外接遠景格網
function demAt(x, z) {
  const G = GEO.cur.f, e = Math.min(x - G.x0, G.x0 + (G.nx - 1) * G.c - x, z - G.z0, G.z0 + (G.nz - 1) * G.c - z) / G.c, t = smooth(2, 8, e);
  let h = t > 0 ? gridSpline(G, x, z) : 0; if (t < 1) h = lerp(gridSpline(GEO.cur.far, x, z), h, t);
  return ROUTE.demFix ? ROUTE.demFix(x, z, h) : h;
}
const maskAt = (B, x, z) => { if (!B) return 0; const e = Math.min(x - B.x0, B.x0 + (B.nx - 1) * B.c - x, z - B.z0, B.z0 + (B.nz - 1) * B.c - z); return e < B.c * 3 ? 0 : gridSpline(B, x, z); };
const beachAt = (x, z) => maskAt(GEO.cur.b, x, z);
// 高山路線的地表：w 森林（地圖有畫的照地圖，其餘依海拔，冷杉林線以下才有森林）、r 碎石坡與岩壁
const _al = { w: 0, r: 0 };
function alpineAt(x, z, h) {
  const G = GEO.cur, big = fbm(x / 260, z / 260, 3, 71) - 0.5, fine = fbm(x / 38, z / 38, 2, 73) - 0.5;
  const byAlt = 1 - smooth(-35, 35, h + G.alt0 - ROUTE.alpine.tree - big * 460 - fine * 70);
  _al.w = Math.max(byAlt, smooth(0.38, 0.62, maskAt(G.w, x, z) + fine * 0.5)); _al.r = smooth(0.35, 0.6, maskAt(G.r, x, z) + (big + fine) * 0.35);
  return _al;
}
// 真實路形：控制點 → B 樣條 → 等距取樣
function geoTrack() {
  const G = GEO.cur, n0 = G.px.length, X = [], Z = [], ax = i => i < 0 ? 2 * G.px[0] - G.px[1] : i >= n0 ? 2 * G.px[n0 - 1] - G.px[n0 - 2] : G.px[i], az = i => i < 0 ? 2 * G.pz[0] - G.pz[1] : i >= n0 ? 2 * G.pz[n0 - 1] - G.pz[n0 - 2] : G.pz[i];
  for (let i = 0; i < n0 - 1; i++) for (let j = 0; j < 10; j++) { const u = j / 10, a = (1 - u) ** 3 / 6, b = (3 * u ** 3 - 6 * u * u + 4) / 6, c = (-3 * u ** 3 + 3 * u * u + 3 * u + 1) / 6, d = u ** 3 / 6; X.push(a * ax(i - 1) + b * ax(i) + c * ax(i + 1) + d * ax(i + 2)); Z.push(a * az(i - 1) + b * az(i) + c * az(i + 1) + d * az(i + 2)); }
  const L = Math.min(S_END, G.len - 4), n = Math.floor(L / DS) + 1, A = () => new Float32Array(n);
  TR.n = n; TR.len = (n - 1) * DS;
  for (const k of ['x', 'y', 'z', 'th', 'k', 'bank', 'hw', 'tx', 'tz', 'nx', 'nz', 'grade']) TR[k] = A();
  let acc = 0, i = 0;
  for (let q = 1; q < X.length && i < n; q++) { const dl = Math.hypot(X[q] - X[q - 1], Z[q] - Z[q - 1]); while (i < n && i * DS <= acc + dl) { const t = dl ? (i * DS - acc) / dl : 0; TR.x[i] = lerp(X[q - 1], X[q], t); TR.z[i] = lerp(Z[q - 1], Z[q], t); i++; } acc += dl; }
  for (; i < n; i++) { TR.x[i] = 2 * TR.x[i - 1] - TR.x[i - 2]; TR.z[i] = 2 * TR.z[i - 1] - TR.z[i - 2]; }
  let prev = 0; const th = new Float32Array(n);
  for (let q = 0; q < n; q++) { const a = Math.max(0, q - 1), b = Math.min(n - 1, q + 1); let t = Math.atan2(TR.x[b] - TR.x[a], TR.z[b] - TR.z[a]); if (q) { while (t - prev > PI) t -= TAU; while (t - prev < -PI) t += TAU; } th[q] = prev = t; }
  const k = new Float32Array(n); for (let q = 1; q < n - 1; q++) k[q] = (th[q + 1] - th[q - 1]) / (2 * DS); k[0] = k[1]; k[n - 1] = k[n - 2];
  TR.th.set(th); TR.k.set(boxSmooth(k, 4, 2));
  const ys = new Float32Array(n), Y = G.y, ny = Y.length;
  for (let q = 0; q < n; q++) { const f = q * DS / 10, a = Math.min(ny - 2, f | 0); ys[q] = lerp(Y[a], Y[a + 1], sat(f - a)); }
  TR.y.set(boxSmooth(ys, 9, 2));
  TR.minX = TR.minZ = 1e9; TR.maxX = TR.maxZ = -1e9;
  for (let q = 0; q < n; q++) { TR.minX = Math.min(TR.minX, TR.x[q]); TR.maxX = Math.max(TR.maxX, TR.x[q]); TR.minZ = Math.min(TR.minZ, TR.z[q]); TR.maxZ = Math.max(TR.maxZ, TR.z[q]); }
  return n;
}
// 景點的真實位置（遊戲座標）投影到賽道：[s, d]
function poiSD(name) { const p = GEO.cur.poi[name], r = trackProject(p[0], p[1], -1, {}); return [r.s, r.d]; }
