// ───────────────────────── 四條路線 ─────────────────────────
// 路形、海岸線、地勢都來自真實地圖（09_geo.js，等比例縮小；合歡山是 1：1）；這裡只放「沿線是什麼」：分段、土地利用、行道樹、地標、標誌。
// s 是縮小後沿路公尺；景點的真實位置用 poiSD('名稱') 取得 [s, d]。
let ROUTE = null;
const noBridge = () => 0, noOverride = () => -1;
const brown2 = i => cellUV(i, 2, 4);
const ROUTES = {
  // ── 縣道 139：八卦山大佛 → 松柏嶺受天宮（全長 32 km，1／3.35）
  r139: {
    key: 'r139', shield: '139', title: '139 稜線', sub: '八卦山大佛 → 松柏嶺受天宮', tag: '山稜・茶園',
    desc: '沿八卦台地稜線一路向南：大佛腳下出發，相思樹與小葉欖仁綠色隧道、紅土鳳梨田、常起霧的 19K–23K 連續彎、南投八卦茶園；左望中央山脈、右瞰彰化平原。',
    note: '路形與地勢取自真實地圖與高程資料，水平約 1／3.35、垂直約 1／2；彎道順序與實際縣道 139 相同。季節設定為 11 月：落羽松轉紅、芒草抽穗。',
    sections: [
      { s0: 0, s1: 1050, name: '八卦山大佛', sub: '彰化市・卦山路上山段', k0: 0, k1: 3.8 },
      { s0: 1050, s1: 2100, name: '稜線北段・銀行山', sub: '彰化市・東外環道口', k0: 3.8, k1: 7.0 },
      { s0: 2100, s1: 3600, name: '小葉欖仁綠色隧道', sub: '花壇鄉・芬園鄉', k0: 7.0, k1: 13.0 },
      { s0: 3600, s1: 5000, name: '相思林・鳳梨田', sub: '芬園鄉・員林市', k0: 13.0, k1: 19.0 },
      { s0: 5000, s1: 5860, name: '19K–23K 連續彎道', sub: '彰化／南投縣界・落羽松', k0: 19.0, k1: 23.0 },
      { s0: 5860, s1: 6860, name: '鳳山寺・八卦茶園', sub: '南投市・八卦路', k0: 23.0, k1: 28.0 },
      { s0: 6860, s1: 7760, name: '猴探井・橫山', sub: '八卦山脈最高點 443 m', k0: 28.0, k1: 31.0 },
      { s0: 7760, s1: 9480, name: '赤水・松柏嶺', sub: '名間鄉・受天宮', k0: 31.0, k1: 35.5 }],
    landmarks: [{ s: 90, name: '八卦山牌樓' }, { s: 105, name: '八卦山大佛' }, { s: 1700, name: '銀行山' }, { s: 2326, name: '台74甲 東外環道口' }, { s: 2700, name: '小葉欖仁綠色隧道' }, { s: 4881, name: '縣道148 路口' },
      { s: 5360, name: '落羽松森林' }, { s: 5916, name: '鳳山寺' }, { s: 6996, name: '猴探井天空之橋' }, { s: 7280, name: '橫山' }, { s: 8880, name: '赤水三叉路口' }, { s: 9480, name: '松柏嶺受天宮' }],
    zkeys: [{ s: 0, und: 0.3 }, { s: 300, und: 1 }, { s: 5000, und: 1.3 }, { s: 5900, und: 1 }, { s: 9400, und: 0.5 }, { s: 9790, und: 0.4 }],
    // [樹林, 茶園, 鳳梨, 果園, 草地, 檳榔, 竹林, 聚落, 落羽松, 菜園, 沙灘, 水塘, 海岸灌叢]
    zones: [
      { s0: -100, s1: 330, id: 'city', lamps: 30, lampSide: 1, w: [0.35, 0, 0, 0, 0.15, 0, 0, 0.5, 0, 0], row: { sp: 15, ty: 'banyan', p: 0.8 }, dens: 0.8 },
      { s0: 330, s1: 1050, id: 'park', w: [0.84, 0, 0, 0, 0.06, 0, 0.1, 0, 0, 0], row: { sp: 7, ty: 'mix', p: 0.85 }, dens: 1 },
      { s0: 1050, s1: 2250, id: 'ridgeN', w: [0.66, 0, 0, 0.06, 0.08, 0, 0.1, 0, 0, 0.1], row: { sp: 8, ty: 'acacia', p: 0.7 }, dens: 0.9 },
      { s0: 2420, s1: 3000, id: 'tunnel', w: [0.3, 0, 0.1, 0.2, 0.15, 0, 0, 0, 0, 0.25], row: { sp: 8, ty: 'terminalia', p: 1 }, dens: 0.8 },
      { s0: 3000, s1: 3600, id: 'mixed', w: [0.45, 0, 0.1, 0.15, 0.1, 0, 0.1, 0, 0, 0.1], row: { sp: 6.5, ty: 'acacia', p: 0.9 }, dens: 0.9 },
      { s0: 3600, s1: 5000, id: 'pine', w: [0.32, 0, 0.36, 0.2, 0, 0.03, 0.05, 0.04, 0, 0], row: { sp: 14, ty: 'mix', p: 0.4 }, dens: 0.85 },
      { s0: 5000, s1: 5860, id: 'twist', w: [0.86, 0, 0, 0, 0, 0, 0.14, 0, 0, 0], row: { sp: 6, ty: 'mix', p: 0.9 }, dens: 1.1 },
      { s0: 5860, s1: 6900, id: 'plateau', w: [0.1, 0.42, 0.25, 0.07, 0, 0.1, 0, 0.06, 0, 0], row: { sp: 22, ty: 'broad', p: 0.35 }, dens: 0.8 },
      { s0: 6900, s1: 7560, id: 'hengshan', w: [0.4, 0.1, 0.25, 0, 0.1, 0, 0, 0, 0, 0.15], row: { sp: 12, ty: 'mix', p: 0.45 }, dens: 0.85 },
      { s0: 7560, s1: 8060, id: 'descent', w: [0.88, 0, 0, 0, 0, 0, 0.12, 0, 0, 0], row: { sp: 6, ty: 'mix', p: 0.9 }, dens: 1.1 },
      { s0: 8060, s1: 9330, id: 'tea', w: [0.1, 0.6, 0.07, 0, 0, 0.15, 0, 0.08, 0, 0], row: { sp: 24, ty: 'broad', p: 0.35 }, dens: 0.8 },
      { s0: 9330, s1: 10000, id: 'town', lamps: 36, lampSide: 1, w: [0.05, 0.2, 0, 0, 0, 0, 0, 0.75, 0, 0], row: { sp: 18, ty: 'banyan', p: 0.5 }, dens: 0.5 }],
    junctions: [{ s: 2326, w: 15, len: 170, sides: [1, -1], name: '台74甲' }, { s: 4881, w: 9, len: 150, sides: [1, -1], name: '縣道148' }, { s: 8880, w: 9, len: 150, sides: [-1], name: '縣道150' }],
    fog: [5030, 5900], sStart: 90, sFinish: 9480, sEnd: 9780, kmMax: 35, attractS: 2560,
    hwFn(s) { let w = lerp(6.2, 5.0, smooth(180, 320, s)); w = lerp(w, 4.75, smooth(4980, 5080, s) * (1 - smooth(5820, 5920, s))); w = lerp(w, 4.75, smooth(7560, 7640, s) * (1 - smooth(8020, 8100, s))); return lerp(w, 5.8, smooth(9320, 9420, s)); },
    bridge: noBridge, sea: -999, seaMin: -999, water: null, soil: [1, 1, 1], plainPatch: 1, plainTop: 60, openLand: 0.35, dry: 0.25, limestone: 0, ponds: 0, mount: [0.55, 0, 0, 0], silver: 0.1, bare: [1.05, 1.9], sandTop: [0, 1],
    landOverride(s, left, ad) { if (s > 5270 && s < 5450 && left && ad < 110) return LU.CYPRESS; if (left && s > 40 && s < 190 && ad < 175) return LU.PASTURE; return -1; },
    rowSkip: (s, sd) => sd > 0 && s < 185, streets: [[150, 330], [9340, 9775]], streetSkip: (s, sg) => (sg > 0 && s < 200) || (sg < 0 && s > 9490 && s < 9680),
    plan(add, tr) {
      const [bs, bd] = poiSD('buddha'), y0 = trackAt(bs, tr).y;
      for (const q of [-62, -22, 22, 62]) add('plaza', bs + q, 50, { r: 27, pave: q === -62 ? 0 : 1, y: y0 + 0.4 }); add('buddha', bs, bd, { r: 26, pave: 1, y: y0 + 3.5 }); add('temple', bs + 48, bd - 12, { r: 15, pave: 1, w: 18, dp: 10, plaque: 3, big: 1, y: y0 + 1.5 });
      add('center', 1300, 26, { r: 14, pave: 1 }); add('temple', 5945, 36, { r: 17, pave: 1, w: 16, dp: 9, plaque: 2, big: 0 }); add('sanheyuan', 6300, -36, { r: 20, pave: 1 });
      const [ks, kd] = poiSD('sky'); add('bridge', ks, kd - 60, { r: 0, flat: false, y: trackAt(ks, tr).y - 5 }); add('resto', 7300, -27, { r: 12, pave: 1 });
      add('temple', 9580, -56, { r: 32, pave: 1, w: 28, dp: 15, plaque: 1, big: 1 });
    },
    signs: () => [[5030, PL.SPEED, [0, 0.26, 0.5, 0.74], 0.9, 0.9], [5000, PL.INFO, [0.5, 0, 1, 0.5], 1.5, 1.1], [5640, PL.INFO, [0, 0, 0.5, 0.5], 1.5, 1.1], [5480, PL.INFO, [0, 0.5, 0.5, 1], 2.0, 1.5], [7590, PL.WARN2, [0, 0.26, 0.5, 0.74], 1.0, 1.0], [7620, PL.SPEED, [0, 0.26, 0.5, 0.74], 0.9, 0.9],
      [2220, PL.DIR, [0.5, 0.5, 1, 1], 2.6, 2.0], [4790, PL.DIR, [0, 0, 0.5, 0.5], 2.6, 2.0], [8790, PL.DIR, [0.5, 0, 1, 0.5], 2.6, 2.0], [6050, PL.DIR, [0, 0.5, 0.5, 1], 2.6, 2.0],
      [260, PL.BROWN, cellUV(0, 2, 4), 2.6, 1.3], [1560, PL.BROWN, cellUV(1, 2, 4), 2.2, 1.1], [6820, PL.BROWN, cellUV(2, 2, 4), 2.6, 1.3], [7200, PL.BROWN, cellUV(3, 2, 4), 2.6, 1.3], [5890, PL.BROWN, cellUV(4, 2, 4), 2.2, 1.1], [9180, PL.BROWN, cellUV(5, 2, 4), 2.6, 1.3], [5240, PL.BROWN, cellUV(6, 2, 4), 2.6, 1.3], [6200, PL.BROWN, cellUV(7, 2, 4), 2.6, 1.3],
      [300, PL.SHIELD, [0, 0, 1, 1], 0.8, 0.8], [2380, PL.SHIELD, [0, 0, 1, 1], 0.8, 0.8], [6150, PL.SHIELD, [0, 0, 1, 1], 0.8, 0.8], [8960, PL.SHIELD, [0, 0, 1, 1], 0.8, 0.8]],
    gates: [{ s: 116, plaque: 0, banner: 0 }, { s: 9480, plaque: 1, banner: 1 }], decal40: [5060, 5330, 5640, 7640, 7900], zebras: [160, 9400], init() { }
  },
  // ── 墾丁 台26線：南灣 → 鵝鑾鼻 → 龍磐 → 風吹砂（全長 18 km，1／1.9）
  kenting: {
    key: 'kenting', shield: '台26', title: '墾丁 台26', sub: '南灣 → 鵝鑾鼻 → 龍磐 → 風吹砂', tag: '珊瑚礁海岸・草原',
    desc: '沿台26線貼著巴士海峽：南灣沙灘、大尖石山下的墾丁大街、船帆石、香蕉灣海岸林、鵝鑾鼻燈塔；過了最南端轉向太平洋，爬上龍磐崩崖草原，一路到風吹砂。全程海在右手邊。',
    note: '路形、海岸線、沙灘與山勢取自真實地圖與高程資料，水平約 1／1.9、垂直 3／4；彎道順序與實際台26線、佳鵝公路相同。龍磐草原受落山風吹襲，植被低矮。',
    sections: [
      { s0: 0, s1: 1250, name: '南灣', sub: '恆春鎮・沙灘與核三廠', k0: 0, k1: 2.4 },
      { s0: 1250, s1: 2140, name: '石牛溪・大灣', sub: '大尖石山就在前方', k0: 2.4, k1: 4.1 },
      { s0: 2140, s1: 2960, name: '墾丁大街', sub: '國家公園牌樓・小灣', k0: 4.1, k1: 5.6 },
      { s0: 2960, s1: 4500, name: '小灣・船帆石', sub: '珊瑚礁海岸', k0: 5.6, k1: 8.6 },
      { s0: 4500, s1: 6450, name: '香蕉灣・砂島', sub: '熱帶海岸林・貝殼砂', k0: 8.6, k1: 12.3 },
      { s0: 6450, s1: 7050, name: '鵝鑾鼻', sub: '台灣最南端燈塔', k0: 12.3, k1: 13.4 },
      { s0: 7050, s1: 8650, name: '龍磐公園', sub: '太平洋崩崖草原', k0: 13.4, k1: 16.4 },
      { s0: 8650, s1: 9050, name: '風吹砂', sub: '佳鵝公路・落山風', k0: 16.4, k1: 17.2 }],
    landmarks: [{ s: 90, name: '南灣' }, { s: 2387, name: '墾丁大街' }, { s: 2943, name: '小灣' }, { s: 4309, name: '船帆石' }, { s: 5628, name: '砂島' }, { s: 6740, name: '鵝鑾鼻燈塔' }, { s: 8350, name: '龍磐公園' }, { s: 9050, name: '風吹砂' }],
    zkeys: [{ s: 0, und: 0.5 }, { s: 2100, und: 0.3 }, { s: 2950, und: 0.3 }, { s: 3100, und: 0.9 }, { s: 6450, und: 0.6 }, { s: 7000, und: 1.1 }, { s: 8650, und: 1 }, { s: 9400, und: 0.8 }],
    zones: [
      { s0: -100, s1: 1250, id: 'nanwan', lamps: 40, lampSide: 1, rail: [1, 5], w: [0.44, 0, 0, 0, 0.16, 0, 0, 0.12, 0, 0, 0, 0, 0.28], row: { sp: 16, ty: [['coconut', 0.55], ['hibiscus', 0.3], ['casuarina', 0.15]], p: 0.6 }, dens: 0.8, mix: [['broad', 0.5], ['leucaena', 0.28], ['casuarina', 0.12], ['pandanus', 0.1]], palm: 'coconut', poles: 1, pasture: 'pandanus', pastureP: 0.03 },
      { s0: 1250, s1: 2140, id: 'shiniu', rail: [1, 5], w: [0.5, 0, 0, 0, 0.2, 0, 0, 0.05, 0, 0, 0, 0, 0.25], row: { sp: 13, ty: [['hibiscus', 0.4], ['casuarina', 0.3], ['pandanus', 0.3]], p: 0.5 }, dens: 0.85, mix: [['broad', 0.5], ['leucaena', 0.3], ['pandanus', 0.2]], palm: 'coconut', pasture: 'pandanus', pastureP: 0.03 },
      { s0: 2140, s1: 2960, id: 'kstreet', town: 1, stalls: 0.34, lamps: 28, w: [0.25, 0, 0, 0, 0.15, 0.05, 0, 0.55, 0, 0, 0, 0, 0], row: { sp: 17, ty: 'coconut', p: 0.75 }, dens: 0.7, mix: [['broad', 0.75], ['coconut', 0.25]], palm: 'coconut', poles: 1 },
      { s0: 2960, s1: 4500, id: 'coast', rail: [1, 5], w: [0.68, 0, 0, 0, 0.08, 0.02, 0, 0.02, 0, 0, 0, 0, 0.2], row: { sp: 12, ty: [['hibiscus', 0.4], ['casuarina', 0.25], ['pandanus', 0.25], ['coconut', 0.1]], p: 0.6 }, dens: 0.95, mix: [['broad', 0.62], ['leucaena', 0.26], ['pandanus', 0.12]], palm: 'coconut', pasture: 'pandanus', pastureP: 0.03 },
      { s0: 4500, s1: 6450, id: 'banana', rail: [1, 5], w: [0.9, 0, 0, 0, 0.02, 0, 0, 0, 0, 0, 0, 0, 0.08], row: { sp: 8, ty: [['broad', 0.6], ['hibiscus', 0.3], ['pandanus', 0.1]], p: 0.8 }, dens: 1.1, mix: [['broad', 0.84], ['pandanus', 0.1], ['hibiscus', 0.06]], pasture: 'pandanus', pastureP: 0.03 },
      { s0: 6450, s1: 7050, id: 'eluanbi', rail: [1, 8], w: [0.4, 0, 0, 0, 0.35, 0, 0, 0.1, 0, 0, 0, 0, 0.15], row: { sp: 14, ty: [['coconut', 0.35], ['pandanus', 0.4], ['hibiscus', 0.25]], p: 0.5 }, dens: 0.75, mix: [['broad', 0.5], ['pandanus', 0.35], ['casuarina', 0.15]], pasture: 'pandanus', pastureP: 0.02 },
      { s0: 7050, s1: 8650, id: 'longpan', dash: 1, rail: [8, 8], steep: 4, grassy: 1, w: [0.03, 0, 0, 0, 0.87, 0, 0, 0, 0, 0, 0, 0, 0.1], row: { sp: 60, ty: 'pandanus', p: 0.3 }, dens: 0.4, mix: [['pandanus', 0.65], ['shrub', 0.35]], pasture: 'pandanus', pastureP: 0.006, rocks: 1 },
      { s0: 8650, s1: 9700, id: 'fengchui', dash: 1, rail: [8, 8], steep: 4, grassy: 1, w: [0.05, 0, 0, 0, 0.75, 0, 0, 0, 0, 0, 0.06, 0, 0.14], row: { sp: 50, ty: 'pandanus', p: 0.3 }, dens: 0.4, mix: [['pandanus', 0.65], ['shrub', 0.35]], pasture: 'pandanus', pastureP: 0.01, rocks: 1 }],
    junctions: [{ s: 2387, w: 11, len: 150, sides: [1], name: '墾丁國家公園' }], sStart: 90, sFinish: 9050, sEnd: 9390, kmMax: 17, attractS: 4236,
    hwFn(s) { const w = lerp(6.2, 5.1, smooth(180, 320, s)); return lerp(w, 5.7, smooth(2080, 2160, s) * (1 - smooth(2900, 3000, s))); },
    bridge: noBridge, sea: 0, seaMin: 1.3, soil: [1.0, 1.75, 2.3], plainPatch: 0, plainTop: 30, openLand: 0.5, dry: 0.4, limestone: 1, ponds: 0, mount: [0, 0, 0, 0], reef: 1,
    water: { deep: [0.004, 0.045, 0.16, 1], shallow: [0.02, 0.3, 0.34, 6.5], wave: [0.42, 1, 1, 0.8] },
    sandAt: (x, z) => beachAt(x, z), silver: 0.015, bare: [0.62, 1.05], sandTop: [2.6, 4.4],
    demFix(x, z, h) { // 大尖石山：高程資料把尖頂抹平了，補回尖聳的岩峰
      const p = this._dj || (this._dj = GEO_SRC.kenting.poi.dajian); if (Math.abs(x - p[0]) > 190 || Math.abs(z - p[1]) > 190) return h;
      const r = Math.hypot(x - p[0], z - p[1]); if (r > 190) return h;
      const t = 1 - r / 190, a = Math.atan2(z - p[1], x - p[0]);
      return h + Math.pow(t, 2.1) * 74 * (1 + 0.16 * Math.sin(a * 3 + 1)) + Math.sin(a * 9 + r * 0.05) * 5 * t * (1 - t) * 4;
    },
    landOverride(s, left, ad, x, z, h) {
      if (h < 6 && beachAt(x, z) > 0.4) return LU.SAND;
      if (left) return s > 6600 && s < 6900 && ad < 70 ? LU.PASTURE : -1;
      if (s > 6500 && s < 6960 && h > 6) return ad < 210 ? LU.PASTURE : -1;                                    // 燈塔公園的大草坪
      if (s < 6500 && h < 5.5 && !(s > 2140 && s < 2900 && ad < 70)) return LU.SCRUB;                          // 近海：林投、草海桐灌叢
      if (s > 2990 && s < 6450 && ad < 26) return LU.SCRUB;                                                     // 看得到海的路段不種大樹
      return s < 2100 && ad < 40 ? LU.SCRUB : -1;
    },
    streets: [[2160, 2376], [2398, 2905]], streetSkip: (s, sg) => sg < 0 && s > 2700 && s < 2760,
    plan(add, tr) {
      const [ns, nd] = poiSD('npp'); add('npp', ns, nd - 16, { r: 0, flat: false, y: 9 });
      for (const [q, d] of [[-10, -300], [130, -285], [260, -262]]) { const t = trackAt(Math.max(0, q), tr), x = t.x + t.nx * d, z = t.z + t.nz * d; add('turbine', Math.max(0, q), d, { r: 0, flat: false, y: Math.max(1, demAt(x, z)) }); }
      add('parkgate', 2387, 34, { r: 0, flat: false }); add('hotel', 2935, 44, { r: 22, pave: 1, seed: 7 }); add('hotel', 3700, 62, { r: 22, pave: 1, seed: 12 });
      const [ss, sd] = poiSD('sail'); add('sailrock', ss, sd - 14, { r: 0, flat: false, y: -2 });
      const [ls, ld] = poiSD('light'); add('lighthouse', ls, ld + 34, { r: 36, y: 33 });
      // 南灣、小灣沙灘的遮陽傘
      const Ru = mulberry32(77); for (const [a, b] of [[96, 780], [2885, 3010]]) for (let s = a; s < b; s += 15) for (let q = 0; q < 2; q++) { const t = trackAt(s, tr), d = -(t.hw + 11 + Ru() * 58), x = t.x + t.nx * d, z = t.z + t.nz * d, gi = gridIdx(x, z); if (gi >= 0 && TG.LU[gi] === LU.SAND && TG.H[gi] > 0.9 && TG.H[gi] < 4) add('umbrellas', s, d, { r: 0, flat: false, y: TG.H[gi], n: 2 + (Ru() * 3 | 0), seed: Ru() * 1e6 | 0 }); }
      for (const [s, d, L, sail] of [[420, -235, 9, 2], [1500, -300, 11, 0], [3350, -190, 8, 0], [4650, -260, 10, 2], [5900, -240, 12, 0], [7900, -420, 12, 0]]) { const t = trackAt(s, tr), x = t.x + t.nx * d, z = t.z + t.nz * d; if (demAt(x, z) < -1.2) add('boat', s, d, { r: 0, flat: false, y: 0, L, sail, seed: s }); }
    },
    signs: () => [[60, PL.BROWN2, brown2(0), 2.2, 1.1], [2090, PL.BROWN2, brown2(1), 2.2, 1.1], [4180, PL.BROWN2, brown2(2), 2.2, 1.1], [6440, PL.BROWN2, brown2(3), 2.6, 1.3], [7950, PL.BROWN2, brown2(4), 2.2, 1.1], [8800, PL.BROWN2, brown2(5), 2.2, 1.1]],
    gates: [{ s: 116, plaque: -1, banner: 0 }, { s: 9050, plaque: -1, banner: 1 }], decal40: [], zebras: [2200, 2430, 2620, 2850], init() { }
  },
  // ── 大鵬灣：北岸 → 鵬灣跨海大橋 → 青洲 → 濱灣公園 → 國際賽車場（逆時針 12 km，1／1.5）
  dapeng: {
    key: 'dapeng', shield: '環灣', title: '大鵬灣 環灣', sub: '北岸 → 跨海大橋 → 國際賽車場', tag: '潟湖・賽車場',
    desc: '逆時針繞行台灣唯一的單口囊狀潟湖：北岸魚塭與紅樹林、越過出海口的鵬灣跨海大橋、青洲濱海的木麻黃、濱灣公園與東南濕地，最後衝進大鵬灣國際賽車場。',
    note: '環灣道路、潟湖、魚塭與賽車場的位置取自真實地圖，約 1／1.5 等比例縮小；全線近乎平坦，僅跨海大橋有起伏。',
    sections: [
      { s0: 0, s1: 1330, name: '北岸魚塭', sub: '東港鎮・大潭濕地', k0: 0, k1: 2 },
      { s0: 1330, s1: 2500, name: '鵬灣跨海大橋', sub: '潟湖唯一出海口', k0: 2, k1: 3.8 },
      { s0: 2500, s1: 3560, name: '青洲濱海', sub: '沙洲・木麻黃林', k0: 3.8, k1: 5.3 },
      { s0: 3560, s1: 4360, name: '濱灣公園', sub: '遊艇碼頭', k0: 5.3, k1: 6.5 },
      { s0: 4360, s1: 5700, name: '東南濕地', sub: '林邊鄉・紅樹林與魚塭', k0: 6.5, k1: 8.6 },
      { s0: 5700, s1: 6800, name: '東岸環灣大道', sub: '椰林與湖景', k0: 8.6, k1: 10.2 },
      { s0: 6800, s1: 7640, name: '大鵬灣國際賽車場', sub: '連續彎與大直線', k0: 10.2, k1: 11.5 }],
    landmarks: [{ s: 90, name: '北岸魚塭' }, { s: 2160, name: '鵬灣跨海大橋' }, { s: 2700, name: '青洲濱海' }, { s: 3800, name: '濱灣公園' }, { s: 7640, name: '大鵬灣國際賽車場' }],
    zkeys: [{ s: 0, und: 0.06 }, { s: 8000, und: 0.06 }],
    zones: [
      { s0: -100, s1: 1330, id: 'north', dash: 1, rail: [2, 1], w: [0.16, 0, 0, 0.18, 0.24, 0.12, 0, 0.18, 0, 0.12, 0, 0, 0], row: { sp: 14, ty: [['coconut', 0.6], ['casuarina', 0.25], ['hibiscus', 0.15]], p: 0.6 }, dens: 0.8, mix: [['broad', 0.6], ['leucaena', 0.25], ['coconut', 0.15]], palm: 'coconut', poles: 1, wet: 1, pasture: 'coconut', pastureP: 0.02 },
      { s0: 1330, s1: 1900, id: 'mouth', rail: [2, 2], w: [0.36, 0, 0, 0, 0.36, 0.05, 0, 0.2, 0, 0, 0.03, 0, 0], row: { sp: 10, ty: [['casuarina', 0.7], ['coconut', 0.3]], p: 0.7 }, dens: 0.8, mix: [['casuarina', 0.6], ['broad', 0.4]], palm: 'coconut', poles: 1, wet: 1, pasture: 'coconut', pastureP: 0.02 },
      { s0: 1900, s1: 2480, id: 'bridge', w: [0.5, 0, 0, 0, 0.5, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 40, ty: 'casuarina', p: 0.2 }, dens: 0.5, mix: [['casuarina', 0.7], ['pandanus', 0.3]], pasture: 'pandanus', pastureP: 0.02, wet: 1 },
      { s0: 2480, s1: 3560, id: 'qingzhou', dash: 1, rail: [2, 1], w: [0.6, 0, 0, 0, 0.28, 0.04, 0, 0.04, 0, 0, 0.04, 0, 0], row: { sp: 8, ty: 'casuarina', p: 0.75 }, dens: 0.9, mix: [['casuarina', 0.75], ['pandanus', 0.25]], palm: 'coconut', wet: 1, pasture: 'pandanus', pastureP: 0.03 },
      { s0: 3560, s1: 4360, id: 'marina', lamps: 30, rail: [3, 1], w: [0.2, 0, 0, 0, 0.55, 0.1, 0, 0.15, 0, 0, 0, 0, 0], row: { sp: 11, ty: 'coconut', p: 0.9 }, dens: 0.7, mix: [['broad', 0.6], ['coconut', 0.4]], palm: 'coconut', poles: 1, wet: 1, pasture: 'coconut', pastureP: 0.03 },
      { s0: 4360, s1: 5700, id: 'mangrove', dash: 1, rail: [2, 1], w: [0.3, 0, 0, 0.12, 0.26, 0.08, 0, 0.14, 0, 0.1, 0, 0, 0], row: { sp: 15, ty: [['casuarina', 0.4], ['coconut', 0.35], ['hibiscus', 0.25]], p: 0.55 }, dens: 0.9, mix: [['broad', 0.5], ['leucaena', 0.3], ['casuarina', 0.2]], palm: 'coconut', poles: 1, wet: 1, pasture: 'coconut', pastureP: 0.02 },
      { s0: 5700, s1: 6800, id: 'east', lamps: 36, lampSide: 1, rail: [3, 1], w: [0.22, 0, 0, 0.06, 0.5, 0.1, 0, 0.12, 0, 0, 0, 0, 0], row: { sp: 10, ty: 'coconut', p: 0.85 }, dens: 0.75, mix: [['broad', 0.55], ['coconut', 0.25], ['casuarina', 0.2]], palm: 'coconut', poles: 1, wet: 1, pasture: 'coconut', pastureP: 0.02 },
      { s0: 6800, s1: 8300, id: 'circuit', circuit: 1, rail: [7, 7], nofarm: 1, nograss: 1, w: [0.06, 0, 0, 0, 0.94, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 999, ty: 'coconut', p: 0 }, dens: 0.4, mix: [['broad', 0.6], ['casuarina', 0.4]], pasture: 'coconut', pastureP: 0.003 }],
    junctions: [], sStart: 90, sFinish: 7640, sEnd: 7990, kmMax: 11, attractS: 1700,
    hwFn(s) { const w = lerp(6.2, 5.1, smooth(180, 320, s)); return lerp(w, 6.8, smooth(6780, 6880, s)); },
    sea: 0, seaMin: 0.7, soil: [0.95, 1.8, 2.4], ponds: 0.3, plainPatch: 1, plainTop: 60, openLand: 0.3, dry: 0.2, limestone: 0, mount: [0, 0, 0, 0], reef: 0,
    water: { deep: [0.006, 0.05, 0.12, 1], shallow: [0.02, 0.17, 0.2, 3.2], wave: [0.32, 0.6, 1.5, 0.25], open: [-0.47, 0.88, 480] },
    sandAt: (x, z, s) => s > 1900 && s < 3700 ? 0.6 : 0.3, silver: 0.02, bare: [0.7, 1.2], sandTop: [0.75, 1.7],
    bridge(s) { return smooth(1905, 1960, s) * (1 - smooth(2400, 2455, s)); },
    landOverride(s, left, ad, x, z, h) { if (h < 0.9) return LU.PASTURE; if (s > 6780 && ad < 70) return LU.PASTURE; if (!left && s > 2450 && s < 3700 && ad > 150) return h < 1.5 ? LU.SAND : LU.FOREST; return -1; },
    streets: [], streetSkip: () => false,
    plan(add, tr) {
      const bs = GEO.cur.bridge; add('pylon', bs, 0, { r: 0, flat: false, along: 1, y: trackAt(bs, tr).y });
      add('clubhouse', 3800, 31, { r: 16, pave: 1 }); add('marina', 3801, 66, { r: 0, flat: false, y: 0 }); add('hotel', 3960, -44, { r: 20, pave: 1, seed: 5 });
      add('grandstand', 7600, 21, { r: 0, flat: false, y: trackAt(7600, tr).y - 0.3 }); add('pitbox', 7580, -23, { r: 0, flat: false, y: trackAt(7580, tr).y - 0.3 });
      for (const [s, d, L, sail] of [[2700, 190, 9, 2], [3050, 260, 10, 2], [3420, 170, 8, 2], [4150, 230, 10, 2], [4900, 260, 9, 2], [6050, 210, 9, 2], [6400, 300, 11, 0]]) { const t = trackAt(s, tr), x = t.x + t.nx * d, z = t.z + t.nz * d; if (demAt(x, z) < -0.4) add('boat', s, d, { r: 0, flat: false, y: 0, L, sail, seed: s }); }
      const Ra = mulberry32(31); for (let k = 0, n = 0; k < 900 && n < 70; k++) { const s = Ra() < 0.5 ? 120 + Ra() * 1500 : 4350 + Ra() * 1500, t = trackAt(s, tr), d = (Ra() < 0.5 ? -1 : 1) * (t.hw + 14 + Ra() * 100), x = t.x + t.nx * d, z = t.z + t.nz * d, gi = gridIdx(x, z); if (gi < 0 || TG.H[gi] > -0.5 || (Ra() < 0.75 && Math.abs(d) > 70)) continue; let open = 0; for (const [ox, oz] of [[70, 0], [-70, 0], [0, 70], [0, -70]]) { const g2 = gridIdx(x + ox, z + oz); if (g2 >= 0 && TG.H[g2] < -0.5) open++; } if (open > 2) continue; add('aerator', s, d, { r: 0, flat: false, y: 0 }); n++; }
    },
    signs: () => [[1500, PL.BROWN2, brown2(6), 2.6, 1.3], [6700, PL.BROWN2, brown2(7), 2.6, 1.3]],
    gates: [{ s: 116, plaque: -1, banner: 0 }, { s: 7640, plaque: -1, banner: 1 }], decal40: [], zebras: [3760], init() { }
  },
  // ── 台14甲 合歡山公路：昆陽 → 武嶺 → 小風口（全長 9.4 km，1／1）
  hehuan: {
    key: 'hehuan', shield: '台14甲', title: '合歡山 台14甲', sub: '昆陽 → 武嶺 → 小風口', tag: '高山公路・雲海',
    desc: '台灣最高的公路：從昆陽的連續髮夾彎一路爬升，穿過玉山箭竹草坡與冷杉林，登上海拔 3275 公尺的武嶺；翻過松雪樓、合歡尖山與克難關，再一路下坡到小風口。雲海在腳下，奇萊連峰就在對面。',
    note: '路形、山勢與森林範圍取自真實地圖與高程資料，水平與垂直都是 1：1；昆陽的髮夾彎稍微放寬，方便過彎。季節設定為 5、6 月：高山杜鵑花季。',
    sections: [
      { s0: 0, s1: 1760, name: '昆陽髮夾彎', sub: '連續之字上坡', k0: 27.2, k1: 29.04 },
      { s0: 1760, s1: 3100, name: '合歡主峰', sub: '主峰登山口・箭竹草坡', k0: 29.04, k1: 30.4 },
      { s0: 3100, s1: 3900, name: '武嶺', sub: '台灣公路最高點 3275 m', k0: 30.4, k1: 31.23 },
      { s0: 3900, s1: 5480, name: '松雪樓・合歡尖山', sub: '滑雪山莊・遊客中心', k0: 31.23, k1: 32.91 },
      { s0: 5480, s1: 6600, name: '石門山・克難關', sub: '稜線與岩壁隘口', k0: 32.91, k1: 34.06 },
      { s0: 6600, s1: 8300, name: '下坡髮夾彎', sub: '冷杉林・連續下坡', k0: 34.06, k1: 35.78 },
      { s0: 8300, s1: 8790, name: '小風口', sub: '合歡山管理站', k0: 35.78, k1: 36.28 }],
    landmarks: [{ s: 1704, name: '昆陽' }, { s: 3026, name: '合歡主峰登山口' }, { s: 3800, name: '武嶺' }, { s: 5104, name: '松雪樓' }, { s: 5562, name: '石門山' }, { s: 6471, name: '克難關' }, { s: 8689, name: '合歡山管理站' }, { s: 8790, name: '小風口' }],
    zkeys: [{ s: 0, und: 0.45 }, { s: 9200, und: 0.45 }],
    zones: [
      { s0: -100, s1: 1760, id: 'kunyang', w: [0.3, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 30, ty: 'fir', p: 0.25 }, dens: 1, mix: [['fir', 0.94], ['dead', 0.03], ['rhodoW', 0.03]], pasture: 'fir', pastureP: 0.01 },
      { s0: 1760, s1: 3100, id: 'zhufeng', dash: 1, w: [0.3, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 40, ty: 'fir', p: 0.2 }, dens: 1, mix: [['fir', 0.94], ['dead', 0.03], ['rhodoW', 0.03]], pasture: 'fir', pastureP: 0.006 },
      { s0: 3100, s1: 3950, id: 'wuling', w: [0.05, 0, 0, 0, 0.95, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 60, ty: 'fir', p: 0.1 }, dens: 0.8, mix: [['fir', 0.95], ['dead', 0.05]], pasture: 'fir', pastureP: 0.003 },
      { s0: 3950, s1: 5480, id: 'songxue', w: [0.3, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 30, ty: 'fir', p: 0.25 }, dens: 1, mix: [['fir', 0.94], ['dead', 0.03], ['rhodoW', 0.03]], pasture: 'fir', pastureP: 0.008 },
      { s0: 5480, s1: 6600, id: 'shimen', dash: 1, w: [0.1, 0, 0, 0, 0.9, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 50, ty: 'fir', p: 0.12 }, dens: 0.9, mix: [['fir', 0.92], ['dead', 0.05], ['rhodoW', 0.03]], pasture: 'fir', pastureP: 0.005 },
      { s0: 6600, s1: 8300, id: 'downhill', w: [0.3, 0, 0, 0, 0.7, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 26, ty: 'fir', p: 0.3 }, dens: 1, mix: [['fir', 0.82], ['hemlock', 0.13], ['dead', 0.03], ['rhodoW', 0.02]], pasture: 'fir', pastureP: 0.01 },
      { s0: 8300, s1: 9400, id: 'xiaofengkou', w: [0.6, 0, 0, 0, 0.4, 0, 0, 0, 0, 0, 0, 0, 0], row: { sp: 16, ty: 'fir', p: 0.45 }, dens: 1, mix: [['fir', 0.58], ['hemlock', 0.38], ['dead', 0.02], ['rhodoW', 0.02]], pasture: 'fir', pastureP: 0.02 }],
    junctions: [], sStart: 90, sFinish: 8790, sEnd: 9120, kmMin: 28, kmMax: 36, attractS: 3560,
    hwFn: s => lerp(6.2, 5.1, smooth(180, 320, s)),
    bridge: noBridge, sea: -999, seaMin: -999, water: null, soil: [1.15, 1.75, 2.1], plainPatch: 0, plainTop: 0, openLand: 1, dry: 0.3, limestone: 0, ponds: 0, mount: [0.4, 0.55, 0.3, 0], foot: [2.2, 0.006, -0.012], silver: 0, bare: [0.95, 1.4], sandTop: [0, 1],
    // 高山：tree 森林界線（公尺）；雲海頂面 y、起伏、外緣；霧氣沉在哪個高度、遠方霾的濃度
    alpine: { tree: 2925 }, cloud: { y: -235, amp: 92 }, air: [-235, 0.75],
    landOverride(s, left, ad, x, z, h) { const q = alpineAt(x, z, h); return q.r > 0.5 ? LU.ROCK : q.w > 0.5 ? LU.FOREST : LU.PASTURE; },
    streets: [], streetSkip: () => false,
    vista: [[1630, 1750, 34], [3670, 3800, -34], [5010, 5125, 30], [5040, 5130, -150], [8540, 8720, 30]],
    kerb: (s, sg) => HHPARK.some(p => Math.sign(p[2]) === sg && s > p[0] && s < p[1]),
    plan(add, tr) { planHehuan(add, tr); }, signs: () => hehuanSigns(),
    gates: [{ s: 116, plaque: -1, banner: 0 }, { s: 8790, plaque: -1, banner: 1 }], decal40: [], zebras: [], init() { }
  }
};
function applyRoute(key) {
  ROUTE = ROUTES[key]; geoLoad(key);
  SECTIONS = ROUTE.sections; LANDMARKS = ROUTE.landmarks; ZKEYS = ROUTE.zkeys; ZONES = ROUTE.zones; JUNCTIONS = ROUTE.junctions;
  S_START = ROUTE.sStart; S_FINISH = ROUTE.sFinish; S_END = ROUTE.sEnd;
}
