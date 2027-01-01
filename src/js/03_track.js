// ───────────────────────── 賽道 ─────────────────────────
// 座標：+X 東、+Z 南、+Y 上。車頭方向 θ=0 朝南，θ 增加 = 左轉（朝東）。
// 路形與高程來自真實地圖（09_geo.js → geoTrack），沿線設定在 14_routes.js。
const DS = 2;
let S_START = 90, S_FINISH = 9000, S_END = 9300;
let SECTIONS = [], LANDMARKS = [], ZKEYS = [], ZONES = [];
// 土地利用代碼
const LU = { FOREST: 0, TEA: 1, PINE: 2, ORCHARD: 3, PASTURE: 4, BETEL: 5, BAMBOO: 6, TOWN: 7, CYPRESS: 8, VEG: 9, SAND: 10, POND: 11, SCRUB: 12, ROCK: 13 };
function zoneOf(s) { for (let i = 0; i < ZONES.length; i++) if (s < ZONES[i].s1) return ZONES[i]; return ZONES[ZONES.length - 1]; }

const TR = { n: 0 };

function boxSmooth(arr, r, passes = 1) {
  const n = arr.length; let a = arr, b = new Float32Array(n);
  for (let p = 0; p < passes; p++) {
    let acc = 0; const w = 2 * r + 1;
    for (let i = -r; i <= r; i++) acc += a[clamp(i, 0, n - 1)];
    for (let i = 0; i < n; i++) { b[i] = acc / w; acc += a[clamp(i + r + 1, 0, n - 1)] - a[clamp(i - r, 0, n - 1)]; }
    const t = a; a = b; b = (t === arr) ? new Float32Array(n) : t;
  }
  return a;
}

function buildTrack() {
  const n = geoTrack(), bank = new Float32Array(n), hw = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    TR.tx[i] = Math.sin(TR.th[i]); TR.tz[i] = Math.cos(TR.th[i]);
    TR.nx[i] = Math.cos(TR.th[i]); TR.nz[i] = -Math.sin(TR.th[i]);
    bank[i] = clamp(TR.k[i] * 2.6, -0.05, 0.05); hw[i] = ROUTE.hwFn(i * DS);
    TR.grade[i] = i > 0 ? (TR.y[i] - TR.y[i - 1]) / DS : 0;
  }
  TR.grade[0] = TR.grade[1];
  TR.bank = boxSmooth(bank, 6, 1); TR.hw = hw;
  TR.seg = 0; for (let i = 1; i < n; i++) TR.seg = Math.max(TR.seg, Math.hypot(TR.x[i] - TR.x[i - 1], TR.z[i] - TR.z[i - 1])); TR.seg += 0.01; // 最長的一段
  buildRacingLine();
}

// 內插取樣
function trackAt(s, o) {
  o = o || {};
  const f = clamp(s / DS, 0, TR.n - 1.001), i = f | 0, t = f - i, j = i + 1;
  o.i = i; o.s = s;
  o.x = lerp(TR.x[i], TR.x[j], t); o.y = lerp(TR.y[i], TR.y[j], t); o.z = lerp(TR.z[i], TR.z[j], t);
  o.th = TR.th[i] + (TR.th[j] - TR.th[i]) * t;
  o.tx = Math.sin(o.th); o.tz = Math.cos(o.th); o.nx = o.tz; o.nz = -o.tx;
  o.k = lerp(TR.k[i], TR.k[j], t); o.bank = lerp(TR.bank[i], TR.bank[j], t); o.hw = lerp(TR.hw[i], TR.hw[j], t);
  o.grade = lerp(TR.grade[i], TR.grade[j], t);
  o.rl = lerp(TR.rl[i], TR.rl[j], t); o.rv = lerp(TR.rv[i], TR.rv[j], t);
  return o;
}
// 世界座標 → (s, d)；hint 為上一次的 s（<0 代表全域搜尋）
function trackProject(x, z, hint, o) {
  o = o || {};
  let i0, i1, best = 1e18, bi = 0;
  if (hint >= 0) { const h = Math.min(TR.n - 1, Math.round(hint / DS)), dx = x - TR.x[h], dz = z - TR.z[h]; i0 = Math.max(0, h - 40); i1 = Math.min(TR.n - 2, h + 40); best = dx * dx + dz * dz; }
  else {
    i0 = 0; i1 = TR.n - 2;
    for (let i = 0; i < TR.n; i += 8) { const dx = x - TR.x[i], dz = z - TR.z[i], d = dx * dx + dz * dz; if (d < best) { best = d; bi = i; } }
    i0 = Math.max(0, bi - 10); i1 = Math.min(TR.n - 2, bi + 10);
  }
  let bt = 0; const lim = (Math.sqrt(best) + TR.seg) ** 2; best = 1e18; // 起點離這裡 √best：更遠超過一段的路段不可能最近，不必投影
  for (let i = i0; i <= i1; i++) {
    const ax = TR.x[i], az = TR.z[i], ex = x - ax, ez = z - az; if (ex * ex + ez * ez > lim) continue;
    const bx = TR.x[i + 1] - ax, bz = TR.z[i + 1] - az, t = sat((ex * bx + ez * bz) / (bx * bx + bz * bz));
    const px = ax + bx * t - x, pz = az + bz * t - z, d = px * px + pz * pz;
    if (d < best) { best = d; bi = i; bt = t; }
  }
  const th = TR.th[bi] + (TR.th[bi + 1] - TR.th[bi]) * bt;
  const cx = lerp(TR.x[bi], TR.x[bi + 1], bt), cz = lerp(TR.z[bi], TR.z[bi + 1], bt);
  o.s = (bi + bt) * DS;
  o.d = (x - cx) * Math.cos(th) + (z - cz) * (-Math.sin(th));
  o.th = th; o.dist = Math.sqrt(best);
  return o;
}
function realK(s) { for (const c of SECTIONS) if (s < c.s1) return lerp(c.k0, c.k1, sat((s - c.s0) / (c.s1 - c.s0))); return SECTIONS[SECTIONS.length - 1].k1; }
function sOfRealK(k) { for (const c of SECTIONS) if (k <= c.k1) return lerp(c.s0, c.s1, sat((k - c.k0) / (c.k1 - c.k0))); return S_FINISH; }
function sectionAt(s) { for (let i = 0; i < SECTIONS.length; i++) if (s < SECTIONS[i].s1) return i; return SECTIONS.length - 1; }
const _ra = {};
function realAlt(s) { return trackAt(s, _ra).y / GEO.cur.vs + GEO.cur.alt0; } // 實際海拔＝遊戲高度 ÷ 垂直比例（高山路線再加上起算的海拔）

const _zk = {};
function zoneParams(s, o) { // und：地表小起伏強度
  o = o || _zk;
  let j = 1; while (j < ZKEYS.length - 1 && ZKEYS[j].s < s) j++;
  const a = ZKEYS[j - 1], b = ZKEYS[j]; let t = sat((s - a.s) / (b.s - a.s)); t = t * t * (3 - 2 * t);
  o.und = lerp(a.und, b.und, t); return o;
}

// 最短／平滑賽車線與速度剖面
function buildRacingLine() {
  const n = TR.n;
  let d = new Float32Array(n);
  const lim = i => TR.hw[i] - 1.45;
  for (const step of [48, 24, 12, 6, 3, 1]) {
    const iters = step > 6 ? 40 : 70;
    for (let it = 0; it < iters; it++) {
      for (let i = 1; i < n - 1; i++) {
        const a = Math.max(0, i - step), b = Math.min(n - 1, i + step);
        const ax = TR.x[a] + TR.nx[a] * d[a], az = TR.z[a] + TR.nz[a] * d[a];
        const bx = TR.x[b] + TR.nx[b] * d[b], bz = TR.z[b] + TR.nz[b] * d[b];
        const f = (i - a) / (b - a);
        const mx = lerp(ax, bx, f), mz = lerp(az, bz, f);
        const t = (mx - TR.x[i]) * TR.nx[i] + (mz - TR.z[i]) * TR.nz[i];
        const L = lim(i);
        d[i] = lerp(d[i], clamp(t, -L, L), 0.6);
      }
    }
  }
  d = boxSmooth(d, 5, 2);
  // 起跑區回到中線
  for (let i = 0; i < n; i++) { const s = i * DS; d[i] *= smooth(120, 260, s); }
  TR.rl = d;
  // 線上曲率
  const px = new Float32Array(n), pz = new Float32Array(n);
  for (let i = 0; i < n; i++) { px[i] = TR.x[i] + TR.nx[i] * d[i]; pz[i] = TR.z[i] + TR.nz[i] * d[i]; }
  let kl = new Float32Array(n);
  const st = 4;
  for (let i = st; i < n - st; i++) {
    const ax = px[i] - px[i - st], az = pz[i] - pz[i - st], bx = px[i + st] - px[i], bz = pz[i + st] - pz[i];
    const cr = az * bx - ax * bz; // sign: left turn positive
    const la = Math.hypot(ax, az), lb = Math.hypot(bx, bz), lc = Math.hypot(px[i + st] - px[i - st], pz[i + st] - pz[i - st]);
    kl[i] = 2 * cr / (la * lb * lc + 1e-9);
  }
  kl = boxSmooth(kl, 3, 1);
  TR.kl = kl;
  const rv = new Float32Array(n);
  const aLat = 12.2, vTop = 68;
  for (let i = 0; i < n; i++) rv[i] = Math.min(vTop, Math.sqrt(aLat / Math.max(Math.abs(kl[i]), 1e-4)));
  for (let i = n - 2; i >= 0; i--) {
    const lat = rv[i + 1] * rv[i + 1] * Math.abs(kl[i + 1]);
    const ab = 10.5 * Math.sqrt(Math.max(0.15, 1 - (lat / 13.5) ** 2)) + 9.81 * TR.grade[i];
    rv[i] = Math.min(rv[i], Math.sqrt(rv[i + 1] * rv[i + 1] + 2 * ab * DS));
  }
  rv[0] = Math.min(rv[0], 5);
  for (let i = 0; i < n - 1; i++) {
    const v = Math.max(rv[i], 3);
    const aa = Math.min(7.2, 245000 / (1250 * v)) - 0.36 * v * v / 1250 - 9.81 * TR.grade[i];
    rv[i + 1] = Math.min(rv[i + 1], Math.sqrt(v * v + 2 * Math.max(0.3, aa) * DS));
  }
  TR.rv = rv;
}
