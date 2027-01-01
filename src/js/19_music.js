// ───────────────────────── 背景音樂 ─────────────────────────
// 全部用程式作曲、合成，沒有外部音檔。四條路線各一首，選到哪條就在背景執行緒（Worker）一段一段算好，主程式只負責把算好的段落接起來播，比賽時幾乎不花效能。
// 譜的寫法：一小節 16 格。數字／字母＝音階第幾音（1 主音、8 高八度、a＝10、b＝11…；S＝升高的第 7 音），「-」延長、「.」休止。
//   ch 每小節和弦｜ld 主旋律｜ls 主旋律音色｜bs 低音（o 根音、O 高八度、f 五度）｜gt 電吉他（x 悶音、X 開放）｜st 和弦短音｜ar 分散和弦｜pd 和弦鋪底
//   k 大鼓 s 小鼓 h 閉合鈸 o 開鈸 w 木魚（數字＝力度）｜fill 最後一小節過門｜rise 結尾往上衝的風聲
const SONGS = {
  // 139 稜線：山道快節奏電子舞曲（E 小調）
  r139: { bpm: 154, root: 64, scale: [0, 2, 3, 5, 7, 8, 10], order: ['riff', 'verse', 'pre', 'cho', 'cho2', 'riff', 'brk', 'cho', 'cho2'],
    dr: { k: '9...9...9...9...', s: '....9.......9...', h: '4.3.4.3.4.3.4.3.', o: '..7...7...7...7.' },
    sec: {
      intro: { ch: 'Em B', k: '9...9...9...9... 9...9...9.9.9999', s: '................ 3.4.5.6.77889999', h: '4343434343434343', o: '................', bs: 'o.o.o.o.o.o.o.o.', ar: 0.7, rise: 2 },
      riff: { ch: 'C D Bm Em C D Em B', ld: 'a..9..8.a..9..8. b..a..9.b..a..9. 9..8..7.9..8..7. 8..7..5.8.9.a.c. c..a..8.c..b..a. b..9..7.b..c..d. e..c..a.e..d..c. c-------5.7.9.b.', ls: 'brass', bs: '..oO..oO..oO..oO', gt: 'X--X--X-X--X--X-', pd: 0.5, crash: 1 },
      verse: { ch: 'Em Em C D Em Em C B', ld: '5-----5-4-3----- 3-4---3-1------- ..1-3-4---3-1--- 2-----3-2------- 5-----5-7-5----- 5-4---3-5------- ..6-5-4---3-4--- 5---------------', ls: 'soft', bs: 'o.oOo.oOo.oOo.oO', gt: 'x.x.x.x.x.x.x.x.', ar: 0.5 },
      pre: { ch: 'Am Bm C D Am Bm C B', ld: '4---4-5-6---5-4- 5---5-6-7---6-5- 6---6-7-8---7-6- 7---7-8-9------- a---9-8-9---8-6- 9---8-7-8---7-5- 8---8---a---a--- b---b---c-------', ls: 'soft', bs: '..o...o...o...o.', gt: 'X---------------', pd: 0.8, ar: 0.6, fill: 1, rise: 2 },
      cho: { ch: 'C D Bm Em C D G G', ld: 'a-----9-8---5--- 9-----a-b------- b---9---7---9--- 8-----------5-7- 8---8-9-a---9-8- 9---9-a-b---a-9- c-----------a-b- c-------e---c---', ls: 'brass', bs: 'o.oOo.oOo.oOo.oO', gt: 'X-----X---X-----', pd: 1, ar: 0.5, h: '5343534353435343', crash: 1 },
      cho2: { ch: 'C D Bm Em Am B Em Em', ld: 'd-----c-a---8--- b-----a-9---7--- 9---7---9---b--- c-----------c-b- a---8---a---d--- c---9---S---9--- 8--------------- ........5.7.8.9.', ls: 'brass', bs: 'o.oOo.oOo.oOo.oO', gt: 'X-----X---X-----', pd: 1, ar: 0.5, h: '5343534353435343', fill: 1 },
      brk: { ch: 'C D Em G C D B B', ld: '................ ................ ................ ................ a-------9------- b-------a------- 9-------S------- b---------------', ls: 'soft', k: '9............... 9............... 9............... 9............... 9.......9....... 9.......9....... 9...9...9...9... 9.9.9.9.99999999', s: '................ ................ ................ ................ ................ ................ ....5.......5... 5.5.6.6.77778899', h: '..3...3...3...3.', o: '................', bs: 'o---------------', ar: 1, pd: 1, rise: 3 } } },
  // 墾丁台 26：海邊兜風（D 大調）
  kenting: { bpm: 128, root: 62, scale: [0, 2, 4, 5, 7, 9, 11], order: ['riff', 'verse', 'pre', 'cho', 'riff', 'brk', 'cho', 'cho2'],
    dr: { k: '9...9...9...9...', s: '....8.......8...', h: '3142314231423142', o: '..5...5...5...5.', w: '..6..6....6..6..' },
    sec: {
      intro: { ch: 'G A', k: '9...9...9...9... 9...9...9.9.9.9.', s: '................ ........5.6.7788', h: '4242424242424242', o: '................', bs: 'o.......o.......', st: 'x..x..x...x..x..', rise: 2 },
      riff: { ch: 'D A Bm G D A G A', ld: '5..5..8...6.5.3. 5..5..9...6.5.2. 6..6..a...9.8.6. 8..6..5.6.8----- a..a..9...8.9.5. 9..9..8...7.8.5. 8..8..6.5.6.8.9. a..9..8.9-------', ls: 'pluck', bs: 'o..o..o...o.o.O.', st: 'x..x..x...x..x..', pd: 0.5, crash: 1 },
      verse: { ch: 'Bm G D A Bm G Em A', ld: '6---5-6-8------- ......6-5-3----- 3---2-3-5------- ......3-2------- 6---5-6-8---9--- 8---6-5-6------- 4---5-6---5-4--- 5-------9-------', ls: 'soft', bs: '..o...o...o..oO.', ar: 0.8, pd: 0.4 },
      pre: { ch: 'Em F#m G A', ld: '4-4-4-5-6---5-4- 5-5-5-6-7---6-5- 6-6-6-7-8---7-6- 7---8---9-------', ls: 'soft', bs: 'o.o.o.o.o.o.o.o.', st: '....x.......x...', pd: 1, fill: 1, rise: 2 },
      cho: { ch: 'D A Bm G D A G A', ld: '5-8---9-a-----9- 9---8-7-5------- 6-8---9-a-----b- a---9-8-6------- 5-8---9-a-----c- c---b-a-9-----8- 8---9-a-b---a-9- 9-------7---9---', ls: 'brass', bs: 'o..o..o.o..o..O.', st: 'x..x..x...x..x..', pd: 1, ar: 0.5, crash: 1 },
      cho2: { ch: 'Bm G D A Bm G A A', ld: 'a---9-8-9---8-6- 8---6-5-6------- 5-8---9-a-----9- 9---8-7-9------- a---9-8-9---a-b- d-----c-b---a--- 9---9-a-9---7--- 9---------------', ls: 'brass', bs: 'o..o..o.o..o..O.', st: 'x..x..x...x..x..', pd: 1, ar: 0.5, fill: 1 },
      brk: { ch: 'G A F#m Bm G A', ld: '..6-5-6-8------- ..9-8-7-9------- ..a-9-8-6------- ..8-6-5-6------- 8-------b------- 9-------c-------', ls: 'soft', k: '9............... 9............... 9............... 9............... 9...9...9...9... 9...9...9.9.9999', s: '................ ................ ................ ................ ....4.......4... 4.4.5.5.66667788', h: '..3...3...3...3.', o: '................', bs: 'o---------------', ar: 1, pd: 1, rise: 2 } } },
  // 合歡山台 14 甲：高山公路，明亮開闊（A 大調）
  hehuan: { bpm: 148, root: 57, scale: [0, 2, 4, 5, 7, 9, 11], order: ['riff', 'verse', 'pre', 'cho', 'cho2', 'riff', 'brk', 'cho', 'cho2'],
    dr: { k: '9...9...9...9...', s: '....9.......9..3', h: '4.3.4.3.4.3.4.3.', o: '..6...6...6...6.' },
    sec: {
      intro: { ch: 'D E', k: '9...9...9...9... 9...9...9.9.9999', s: '................ 3.4.5.6.77889999', h: '4242424242424242', o: '................', bs: 'o.o.o.o.o.o.o.o.', ar: 0.9, pd: 0.6, rise: 2 },
      riff: { ch: 'F#m D A E F#m D Bm E', ld: 'd..c..d.a...9.a. d..c..d.f...e.d. c..a..c.8...9.a. 9..7..9.b...a.9. d..c..d.a...c.d. f..e..d.b...a.b. b..a..9.b...d.b. c-------9.a.b.c.', ls: 'brass', bs: 'o.ooO.ooo.ooO.oo', gt: 'X---x.x.X---x.x.', pd: 0.5, crash: 1 },
      verse: { ch: 'F#m F#m D E F#m F#m D E', ld: '6-----8-9------- ..a-9-8---6----- 6---8---9---8--- 9-----------7--- 6-----8-a------- ..b-a-9---8----- 8---6---8---a--- 9---------------', ls: 'soft', bs: 'o.oOo.oOo.oOo.oO', gt: 'x...x...x...x...', ar: 0.7 },
      pre: { ch: 'Bm C#m D E Bm C#m D E', ld: '9---9-a-b---a-9- a---a-b-c---b-a- b---b-c-d---c-b- c-------e------- 9---9-a-b---a-9- a---a-b-c---b-a- b---d---f---d--- e-------c---e---', ls: 'soft', bs: '..o...o...o...o.', gt: 'X---------------', pd: 0.9, ar: 0.6, fill: 1, rise: 2 },
      cho: { ch: 'D E F#m A D E A A', ld: 'f-----e-d---a--- c-----b-a---9--- a-----8-a---c--- c---------a-c-d- f-----e-d---f--- e---c---b---c--- a-------c---a--- a-----------c-e-', ls: 'brass', bs: 'o.oOo.oOo.oOo.oO', gt: 'X-----X---X-----', pd: 1, ar: 0.6, h: '5343534353435343', crash: 1 },
      cho2: { ch: 'D E F#m C#m D E A A', ld: 'f-----e-d---a--- c-----b-a---9--- a-----8-a---d--- e---c---e---g--- f-----e-d---b--- c---b---9---e--- f--------------- ........5.8.9.a.', ls: 'brass', bs: 'o.oOo.oOo.oOo.oO', gt: 'X-----X---X-----', pd: 1, ar: 0.6, h: '5343534353435343', fill: 1 },
      brk: { ch: 'D E F#m A D E F#m E', ld: '................ ................ ................ ................ 8-------a------- 9-------c------- a-------d------- c---------------', ls: 'soft', k: '9............... 9............... 9............... 9............... 9.......9....... 9.......9....... 9...9...9...9... 9.9.9.9.99999999', s: '................ ................ ................ ................ ................ ................ ....5.......5... 5.5.6.6.77778899', h: '..3...3...3...3.', o: '................', bs: 'o---------------', ar: 1, pd: 1, rise: 3 } } },
  // 大鵬灣賽車場：電子搖滾（D 小調）
  dapeng: { bpm: 142, root: 62, scale: [0, 2, 3, 5, 7, 8, 10], order: ['riff', 'riff', 'verse', 'cho', 'riff', 'brk', 'cho', 'cho2'],
    dr: { k: '9..7......9..7..', s: '....9..3....9..3', h: '6.4.6.4.6.4.6.4.', o: '................' },
    sec: {
      intro: { ch: 'Dm A', k: '9...9...9...9... 9...9...99999999', s: '................ 4.4.5.5.66778899', h: '4.4.4.4.4.4.4.4.', bs: 'oooooooooooooooo', gt: 'x.x.x.x.x.x.x.x.', rise: 2 },
      riff: { ch: 'Dm Dm Bb C Dm Dm Gm A', ld: '1.18.17.18.1a.17 1.18.17.16.15.17 6.68.6a.68.67.6a 7.79.7b.79.78.79 1.18.17.18.1a.17 1.18.1a.1c.1a.19 4.46.48.4b.4a.48 5.59.5S.59.5c.59', ls: 'edge', bs: 'o.oo.oo.oo.oo.oo', gt: 'x.xX-xX-xX-xX-xX', crash: 1 },
      verse: { ch: 'Dm Dm Bb C Dm Dm Bb A', ld: '................ ..5-4-3---4-5--- 3------------... ..4-3-2---3-4--- 5------------... ..7-6-5---6-7--- 6-----5-3---5--- 5---------------', ls: 'soft', bs: 'ooOoooOoooOoooOo', gt: 'x...x...x...x...', ar: 0.7 },
      cho: { ch: 'Bb C Dm F Gm A Dm C', ld: 'c---b-a---8-a--- b-----a-9------- 8---9-a---c----- c-----b-a------- d---c-b---d----- c---9---S---9--- 8-----7-5------- 4-5-7---9-----7-', ls: 'brass', bs: 'ooOoooOoooOoooOo', gt: 'X-----X---X-----', pd: 1, k: '9...9...9...9...', o: '..6...6...6...6.', crash: 1 },
      cho2: { ch: 'Bb C Dm F Gm A Dm Dm', ld: 'c---b-a---c-d--- e-----d-c---b--- a---9-8---a----- c-----a-c------- d---c-b---d-f--- c-----9-S---9--- 8-----------7-9- 8---------------', ls: 'brass', bs: 'ooOoooOoooOoooOo', gt: 'X-----X---X-----', pd: 1, k: '9...9...9...9...', o: '..6...6...6...6.', fill: 1 },
      brk: { ch: 'Dm Bb F C Dm Bb Gm A', ld: '................ ................ ................ ................ 8-------a------- 8-------6------- 6-------8------- S-------9-------', ls: 'soft', k: '9............... 9............... 9............... 9............... 9.......9....... 9.......9....... 9...9...9...9... 9.9.9.9.99999999', s: '................ ................ ................ ................ ................ ................ ....5.......5... 5.5.6.6.77778899', h: '..3...3...3...3.', bs: 'o---------------', ar: 1, pd: 1, rise: 3 } } }
};
const SONG_TAIL = 1.7; // 每段最後多算幾秒殘響，和下一段的開頭疊在一起

// 合成器。會被轉成文字放進 Worker 執行，所以裡面不能用到外面的任何東西。
// 是產生器函式：每算一小步就 yield 一次（沒有 Worker 可用時，主程式可以每幀只算一點點）；算完一段時 yield { id, L, R }
function* songRender(SR, song, tail) {
  const { PI, sin, exp, pow, tanh, min, max, tan, abs, round } = Math, TAU = PI * 2, freq = m => 440 * pow(2, (m - 69) / 12);
  let seed = 7; const rnd = () => ((seed = Math.imul(seed, 1664525) + 1013904223 | 0) >>> 0) / 4294967296, nz = () => rnd() * 2 - 1;
  // 鋸齒波表：每半個八度一張，高音少放幾個泛音，才不會有刺耳的雜訊
  const N = 2048, SIN = new Float32Array(N + 1), SAW = [], top = o => 20 * pow(2, (o + 1) / 2); for (let i = 0; i <= N; i++) SIN[i] = sin(TAU * i / N);
  { const a = new Float32Array(N + 1); let h = 1; for (let o = 21; o >= 0; o--) { const H = min(1000, SR * 0.45 / top(o)); for (; h <= H; h++) { const g = 0.64 / h; for (let i = 0; i < N; i++) a[i] += g * SIN[i * h & N - 1]; } a[N] = a[0]; SAW[o] = a.slice(); } }
  const sawOf = f => SAW[max(0, min(21, Math.ceil(2 * Math.log2(f / 20)) - 1))];
  yield;
  // 鼓：每種先算好一下，之後只要照拍子貼上去
  const smp = (sec, fn) => { const a = new Float32Array(sec * SR | 0); for (let i = 0; i < a.length; i++) a[i] = fn(i / SR, i) * min(1, (a.length - i) / 200); return a; };
  const bq = (f, q) => { const g = tan(PI * min(0.45, f / SR)), k = 1 / q, a1 = 1 / (1 + g * (g + k)), a2 = g * a1, a3 = g * a2; let c1 = 0, c2 = 0; return (x, hi) => { const v3 = x - c2, v1 = a1 * c1 + a2 * v3, v2 = c2 + a2 * c1 + a3 * v3; c1 = 2 * v1 - c1; c2 = 2 * v2 - c2; return hi === 2 ? v1 * k : hi ? x - k * v1 - v2 : v2; }; };
  const soft = (f, a) => { const k = 1 - exp(-TAU * f / SR); let y = 0; for (let i = 0; i < a.length; i++) a[i] = y += (a[i] - y) * k; return a; }; // 高頻修圓，小喇叭聽起來才不刺耳
  let p = 0; const KICK = smp(0.34, t => { p += (46 + 118 * exp(-t * 30) + 420 * exp(-t * 190)) / SR; return tanh(sin(TAU * p) * 1.7 * min(1, t * 900) * exp(-max(0, t - 0.03) * 10.5)) * 0.95 + nz() * exp(-t * 420) * 0.25; });
  const f1 = bq(1900, 0.8), f2 = bq(900, 0.7), f3 = bq(7600, 0.8), f4 = bq(6800, 0.8), f5 = bq(4200, 0.7), f6 = bq(5200, 1.2), f7 = bq(1300, 1.1);
  const SNARE = soft(8500, smp(0.3, t => (sin(TAU * 188 * t + 1.6 * exp(-t * 60)) * exp(-t * 30) * 0.65 + f2(f1(nz(), 2), 1) * exp(-t * 17) * 1.25) * min(1, t * 1500))), CLAP = soft(7500, smp(0.3, t => f7(nz(), 2) * 2.5 * (t < 0.011 ? exp(-t * 240) : t < 0.022 ? exp(-(t - 0.011) * 240) : exp(-(t - 0.022) * 24))));
  const met = t => { let s = 0; for (const f of [2050, 3080, 3690, 5230, 5410, 8010]) s += sin(TAU * f * t) > 0 ? 1 : -1; return s / 6; };
  const HAT = soft(9500, smp(0.06, t => f3(nz() * 0.8 + met(t) * 0.5, 1) * exp(-t * 85) * 1.35)), OPEN = soft(8500, smp(0.24, t => f4(nz() * 0.7 + met(t) * 0.6, 1) * exp(-t * 15) * min(1, t * 900) * 1.3)), CRASH = soft(6500, smp(2, t => f5(nz() + met(t * 1.13) * 0.35, 1) * (exp(-t * 2.6) * 0.75 + exp(-t * 14) * 0.45) * min(1, t * 400) * 1.2));
  yield;
  const SHAKE = smp(0.05, t => f6(nz(), 2) * 1.6 * min(1, t * 90) * exp(-t * 60)), WOOD = smp(0.09, t => (sin(TAU * 820 * t) + 0.5 * sin(TAU * 1240 * t)) * exp(-t * 75) * min(1, t * 1500)); let q = 0; const TOM = [150, 118, 88].map(f => { q = 0; return smp(0.36, t => { q += f * (1 + 0.9 * exp(-t * 22)) / SR; return tanh(sin(TAU * q) * 1.5) * exp(-t * 9) * min(1, t * 900) + nz() * exp(-t * 90) * 0.15; }); });
  // 音色：n 幾個微微走音的鋸齒波、det 走音（音分）、w 左右展開、cut 濾波頻率、env／ed 一開始多亮（八度）與變暗速度、a d s r 音量起伏、vib 抖音、oct 加一層高八度、rv／ec 殘響與回音量
  const TONE = {
    brass: { n: 5, det: 13, w: 0.75, cut: 3600, env: 1.4, ed: 0.11, q: 0.8, a: 0.005, d: 0.16, s: 0.66, r: 0.05, v: 0.27, vib: 9, oct: 0.32, rv: 0.2, ec: 0.24 },
    soft: { n: 3, det: 8, w: 0.45, cut: 2600, env: 0.9, ed: 0.18, q: 0.9, a: 0.012, d: 0.3, s: 0.74, r: 0.09, v: 0.3, vib: 13, oct: 0.12, rv: 0.3, ec: 0.3 },
    pluck: { n: 3, det: 7, w: 0.6, cut: 1300, env: 2.5, ed: 0.08, q: 1, a: 0.002, d: 0.2, s: 0.22, r: 0.1, v: 0.5, vib: 0, oct: 0.45, rv: 0.28, ec: 0.34 },
    edge: { n: 3, det: 10, w: 0.5, cut: 2200, env: 1.7, ed: 0.06, q: 1.5, a: 0.002, d: 0.1, s: 0.45, r: 0.03, v: 0.32, vib: 0, oct: 0.3, rv: 0.14, ec: 0.14 },
    arp: { n: 2, det: 6, w: 1, cut: 1100, env: 2.3, ed: 0.05, q: 1.3, a: 0.002, d: 0.09, s: 0.06, r: 0.05, v: 0.24, vib: 0, oct: 0, rv: 0.3, ec: 0.42 },
    pad: { n: 4, det: 17, w: 1, cut: 2100, env: 0, ed: 1, q: 0.7, a: 0.1, d: 1, s: 1, r: 0.16, v: 0.062, vib: 0, oct: 0, rv: 0.32, ec: 0 },
    stab: { n: 3, det: 9, w: 0.8, cut: 1700, env: 1.9, ed: 0.08, q: 0.8, a: 0.002, d: 0.13, s: 0.22, r: 0.06, v: 0.15, vib: 0, oct: 0, rv: 0.26, ec: 0.1 }
  };
  const spb = 60 / song.bpm, st = spb / 4, bar = spb * 4, big = Math.ceil((8 * bar + tail) * SR) + 8;
  const dL = new Float32Array(big), dR = new Float32Array(big), mL = new Float32Array(big), mR = new Float32Array(big), rs = new Float32Array(big), es = new Float32Array(big); // 鼓、音樂（會隨大鼓閃一下）、殘響與回音的送出量
  const ph = new Float64Array(8), inc = new Float64Array(8), gl = new Float64Array(8), gr = new Float64Array(8);
  const tone = (t, len, m, P, vel) => {
    const f = freq(m), T = sawOf(f * 1.02), n = P.n, i0 = round(t * SR), end = min(big - i0, round((len + P.r * 7) * SR)), key = pow(f / 440, 0.35), sv = P.s + (1 - P.s) * exp(-max(0, len - P.a) / P.d), nm = P.v * vel / Math.sqrt(n);
    for (let k = 0; k < n; k++) { const u = n > 1 ? k / (n - 1) * 2 - 1 : 0, pan = u * P.w * 0.9; ph[k] = rnd() * N; inc[k] = f * pow(2, u * P.det / 1200) * N / SR; gl[k] = nm * Math.sqrt(1 - pan); gr[k] = nm * Math.sqrt(1 + pan); }
    let amp = 0, da = 0, a1 = 0, a2 = 0, a3 = 0, l1 = 0, l2 = 0, r1 = 0, r2 = 0, vb = 1; const k0 = 1 / P.q;
    for (let i = 0; i < end; i++) {
      if (!(i & 31)) {
        const tt = i / SR, g = tan(PI * min(0.42, P.cut * key * pow(2, P.env * exp(-tt / P.ed)) / SR)); a1 = 1 / (1 + g * (g + k0)); a2 = g * a1; a3 = g * a2;
        const go = tt < P.a ? tt / P.a : tt < len ? P.s + (1 - P.s) * exp(-(tt - P.a) / P.d) : sv * exp(-(tt - len) / P.r); da = (go - amp) / 32;
        if (P.vib && tt > 0.22) vb = pow(2, P.vib / 1200 * min(1, (tt - 0.22) * 4) * sin(TAU * 5.6 * tt));
      }
      amp += da; let l = 0, r = 0;
      for (let k = 0; k < n; k++) { let x = ph[k]; const j = x | 0, s = T[j] + (T[j + 1] - T[j]) * (x - j); l += s * gl[k]; r += s * gr[k]; x += inc[k] * vb; ph[k] = x >= N ? x - N : x; }
      let v3 = l - l2, v1 = a1 * l1 + a2 * v3, v2 = l2 + a2 * l1 + a3 * v3; l1 = 2 * v1 - l1; l2 = 2 * v2 - l2; l = v2 * amp;
      v3 = r - r2; v1 = a1 * r1 + a2 * v3; v2 = r2 + a2 * r1 + a3 * v3; r1 = 2 * v1 - r1; r2 = 2 * v2 - r2; r = v2 * amp;
      const o = i0 + i, mo = l + r; mL[o] += l; mR[o] += r; rs[o] += mo * P.rv; es[o] += mo * P.ec;
    }
  };
  const bass = (t, len, m, vel) => { // 低音：鋸齒波＋下面墊一層正弦波，濾波一開一關有彈性
    const f = freq(m), T = sawOf(f), i0 = round(t * SR), end = min(big - i0, round((len + 0.09) * SR)), step = f * N / SR; let x = rnd() * N, y = 0, amp = 0, da = 0, a1 = 0, a2 = 0, a3 = 0, c1 = 0, c2 = 0, e1 = 0, e2 = 0; const k0 = 1 / 0.9;
    for (let i = 0; i < end; i++) {
      if (!(i & 31)) { const tt = i / SR, g = tan(PI * min(0.4, 560 * pow(2, 2.2 * exp(-tt / 0.08)) / SR)); a1 = 1 / (1 + g * (g + k0)); a2 = g * a1; a3 = g * a2; const go = tt < 0.003 ? tt / 0.003 : (0.6 + 0.4 * exp(-tt / 0.11)) * (tt < len ? 1 : exp(-(tt - len) / 0.014)); da = (go - amp) / 32; }
      amp += da; const j = x | 0, s = T[j] + (T[j + 1] - T[j]) * (x - j); x += step; if (x >= N) x -= N;
      let v3 = s - c2, v1 = a1 * c1 + a2 * v3, v2 = c2 + a2 * c1 + a3 * v3; c1 = 2 * v1 - c1; c2 = 2 * v2 - c2; v3 = v2 - e2; v1 = a1 * e1 + a2 * v3; v2 = e2 + a2 * e1 + a3 * v3; e1 = 2 * v1 - e1; e2 = 2 * v2 - e2;
      const z = tanh((v2 * 2.2 + SIN[y | 0] * 0.5) * 1.3) * amp * vel * 0.25; y += step; if (y >= N) y -= N; mL[i0 + i] += z; mR[i0 + i] += z;
    }
  };
  const guitar = (t, len, m, open, vel) => { // 電吉他強力和弦（根音＋五度＋八度）：左右各彈一次，破音後過音箱
    const i0 = round(t * SR), end = min(big - i0, round((len + 0.06) * SR)), lp = 1 - exp(-TAU * 7500 / SR), hp = 1 - exp(-TAU * 260 / SR);
    for (let c = 0; c < 2; c++) {
      const D = c ? mR : mL, fs = [0, 7, 12].map((d, k) => freq(m + d) * pow(2, (c ? 1 : -1) * (3 + k) / 1200)), T = fs.map(f => sawOf(f)), X = fs.map(() => rnd() * N), I = fs.map(f => f * N / SR), cab = bq(4300, 1.3), late = c ? round(0.006 * SR) : 0; let h = 0, y = 0;
      for (let i = 0; i < end; i++) {
        let s = 0; for (let k = 0; k < 3; k++) { const j = X[k] | 0; s += (T[k][j] + (T[k][j + 1] - T[k][j]) * (X[k] - j)) * (k ? 0.75 : 1); X[k] += I[k]; if (X[k] >= N) X[k] -= N; }
        const tt = i / SR, e = min(1, tt * 500) * (open ? 0.55 + 0.45 * exp(-tt * 5) : exp(-tt * 19)) * (tt < len ? 1 : exp(-(tt - len) * 90)); h += (s - h) * hp; s = cab(tanh((s - h) * (open ? 6 : 4.4)), 0); y += (s - y) * lp; const o = i0 + i + late; if (o < big) { D[o] += y * e * vel * 0.15; rs[o] += y * e * vel * 0.015; }
      }
    }
  };
  const hit = (b, t, v, pan, rv) => { const i0 = round(t * SR), n = min(b.length, big - i0), l = v * (1 - max(0, pan)), r = v * (1 + min(0, pan)), w = rv * v; for (let i = 0; i < n; i++) { const s = b[i]; dL[i0 + i] += s * l; dR[i0 + i] += s * r; rs[i0 + i] += s * w; } };
  const sweep = (t, len) => { // 進下一段之前往上衝的風聲
    const i0 = round(t * SR), n = min(big - i0, round(len * SR)); let c1 = 0, c2 = 0, a1 = 0, a2 = 0, a3 = 0; for (let i = 0; i < n; i++) { const u = i / n; if (!(i & 63)) { const g = tan(PI * min(0.4, 350 * pow(18, u) / SR)); a1 = 1 / (1 + g * (g + 0.5)); a2 = g * a1; a3 = g * a2; } const v3 = nz() - c2, v1 = a1 * c1 + a2 * v3, v2 = c2 + a2 * c1 + a3 * v3; c1 = 2 * v1 - c1; c2 = 2 * v2 - c2; const s = v1 * u * u * 0.16 * min(1, (n - i) / 600), w = sin(u * 9) * 0.5; dL[i0 + i] += s * (1 - w); dR[i0 + i] += s * (1 + w); rs[i0 + i] += s * 0.2; } };
  const PC = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }, up = (pc, lo) => lo + ((pc - lo) % 12 + 12) % 12;
  const chord = s => { let r = PC[s[0]], i = 1; if (s[i] === '#') { r++; i++; } else if (s[i] === 'b') { r--; i++; } r = (r + 12) % 12; return { bass: up(r, 31), gtr: up(r, 38), notes: [r, r + (s[i] === 'm' ? 3 : 4), r + 7].map(x => up(x, 57)).sort((a, b) => a - b) }; };
  const deg = c => { if (c === 'S') return song.root + 11; const d = parseInt(c, 18) - 1, L = song.scale.length; return song.root + 12 * Math.floor(d / L) + song.scale[(d % L + L) % L]; };
  const barOf = (s, b) => { if (!s) return ''; const a = s.split(' '); return a[b % a.length]; }, notes = (s, fn) => { for (let i = 0; i < s.length; i++) if (s[i] !== '.' && s[i] !== '-') { let j = i + 1; while (s[j] === '-') j++; fn(s[i], i * st, (j - i) * st, i); } };
  // 殘響：八條長短不一的延遲線互相回授
  const FD = [1117, 1361, 1557, 1733, 1949, 2203, 2437, 2711].map(d => new Float32Array(d * SR / 44100 | 0));
  let lead = 0;
  for (const id in song.sec) {
    const S = song.sec[id], ch = S.ch.split(' ').map(chord), bars = ch.length, len = bars * bar, n = Math.ceil((len + tail) * SR), todo = [], add = f => todo.push(f), D = k => S[k] === undefined ? song.dr[k] : S[k];
    dL.fill(0); dR.fill(0); mL.fill(0); mR.fill(0); rs.fill(0); es.fill(0); const kicks = [];
    for (let b = 0; b < bars; b++) {
      const t0 = b * bar, C = ch[b], P = TONE[S.ls], last = S.fill && b === bars - 1;
      notes(barOf(S.ld, b), (c, t, l, i) => { const m = deg(c), v = (i % 4 ? 0.9 : 1) * (S.ls === 'edge' && l <= st && (i + 1) % 3 ? 0.72 : 1); add(() => tone(t0 + t, l * 0.94, m, P, v)); if (P.oct) add(() => tone(t0 + t, l * 0.9, m + 12, P, v * P.oct)); });
      notes(barOf(S.bs, b), (c, t, l) => add(() => bass(t0 + t, l * 0.86, C.bass + (c === 'O' ? 12 : c === 'f' ? 7 : 0), c === 'O' ? 0.85 : 1)));
      notes(barOf(S.gt, b), (c, t, l) => add(() => guitar(t0 + t, l * 0.95, C.gtr, c === 'X', c === 'X' ? 0.85 : 1)));
      notes(barOf(S.st, b), (c, t, l) => { for (const m of C.notes) add(() => tone(t0 + t, st * 1.6, m, TONE.stab, 1)); });
      if (S.pd) for (const m of C.notes) add(() => tone(t0, bar * 0.98, m, TONE.pad, S.pd));
      if (S.ar) { const A = [0, 1, 2, 3, 4, 5, 4, 3, 2, 1, 2, 3, 4, 5, 3, 1]; for (let i = 0; i < 16; i++) { const k = A[i], m = C.notes[k % 3] + 12 * (k / 3 | 0); add(() => tone(t0 + i * st, st * 0.8, m, TONE.arp, S.ar * (i % 4 ? 0.8 : 1))); } }
      const each = (k, fn) => { const s = barOf(D(k), b); for (let i = 0; i < s.length; i++) if (s[i] > '0') fn(t0 + i * st, s[i] / 9, i); };
      each('k', (t, v) => { kicks.push(t); add(() => hit(KICK, t, v * v * 0.5, 0, 0)); });
      if (!last) each('s', (t, v) => add(() => { hit(SNARE, t, v * v * 0.62, 0, 0.12); hit(CLAP, t, v * v * 0.72, 0, 0.18); }));
      else for (let i = 0; i < 16; i++) { const v = 0.35 + 0.65 * i / 15; if (i < 8) add(() => hit(SNARE, t0 + i * st, v * v * 0.5, 0, 0.1)); else add(() => hit(TOM[i < 10 ? 0 : i < 13 ? 1 : 2], t0 + i * st, 0.5, i < 10 ? -0.4 : i < 13 ? 0.1 : 0.4, 0.12)); }
      each('h', (t, v, i) => add(() => hit(song.dr.w ? SHAKE : HAT, t, v * (song.dr.w ? 0.75 : 0.7), i & 2 ? 0.25 : 0.1, 0.02))); each('o', (t, v) => add(() => hit(OPEN, t, v * 0.42, -0.15, 0.04))); if (song.dr.w && !S.k) each('w', (t, v, i) => add(() => hit(WOOD, t, v * 0.2, i & 1 ? 0.5 : -0.5, 0.25)));
    }
    if (S.crash) add(() => hit(CRASH, 0, 0.42, 0.1, 0.12)); if (S.rise) add(() => sweep(len - S.rise * bar, S.rise * bar));
    for (const f of todo) { f(); yield; }
    // 大鼓一下，其他聲音跟著縮一下：舞曲的彈跳感
    const L = new Float32Array(n), R = new Float32Array(n), duck = S.k && !S.gt ? 0.3 : 0.42; kicks.sort((a, b) => a - b);
    for (const v of FD) v.fill(0); const ix = FD.map(() => 0), lp = new Float64Array(8), eb = [new Float32Array(st * 3 * SR | 0), new Float32Array(st * 3 * SR | 0)], damp = 1 - exp(-TAU * 5200 / SR), eg = 1 - exp(-TAU * 2600 / SR); let ei = 0, e0 = 0, e1 = 0, kd = 0, last = -9, hp0 = 0, hp1 = 0; const hk = 1 - exp(-TAU * 28 / SR);
    for (let i = 0; i < n; i++) {
      if (!(i & 15)) { const t = i / SR; while (kd < kicks.length && kicks[kd] <= t) last = kicks[kd++]; } const kt = i / SR - last, g = kt < 0.4 ? 1 - duck * exp(-kt * 11) * min(1, kt * 220 + 0.2) : 1;
      e0 += (eb[1][ei] - e0) * eg; e1 += (eb[0][ei] - e1) * eg; eb[0][ei] = es[i] + e0 * 0.42; eb[1][ei] = e1 * 0.9; const xl = e1, xr = e0 * 1.1; if (++ei >= eb[0].length) ei = 0;
      let sum = 0; const x = rs[i] + (xl + xr) * 0.18; let wl = 0, wr = 0; for (let k = 0; k < 8; k++) { const v = FD[k][ix[k]]; lp[k] += (v - lp[k]) * damp; sum += lp[k]; if (k & 1) wl += lp[k]; else wr += lp[k]; }
      sum *= 0.25; for (let k = 0; k < 8; k++) { FD[k][ix[k]] = x * (k & 2 ? -0.5 : 0.5) + (lp[k] - sum) * 0.8; if (++ix[k] >= FD[k].length) ix[k] = 0; }
      let l = dL[i] + (mL[i] + xl * 0.5 + wl * 0.34) * g, r = dR[i] + (mR[i] + xr * 0.5 + wr * 0.34) * g; hp0 += (l - hp0) * hk; hp1 += (r - hp1) * hk; L[i] = tanh((l - hp0) * 1.05) * 0.92; R[i] = tanh((r - hp1) * 1.05) * 0.92;
      if (!(i & 8191)) yield;
    }
    { const f = min(n, 0.25 * SR | 0); for (let i = 0; i < f; i++) { L[n - 1 - i] *= i / f; R[n - 1 - i] *= i / f; } }
    yield { id, bars, L, R };
  }
}

// 播放：把算好的段落一段接一段排進 Web Audio。開賽時從前奏（intro）開始，算準時間讓主題正好在綠燈亮起的那一刻出來；最後一段播完回到 order 第一段
const MUSIC = { on: true, vol: 0.42, key: '', sec: {}, live: [], bus: null, next: 0, pos: 1, sync: false, job: 0, w: null, gen: null,
  setup() { try { this.on = localStorage.getItem('r139_music') !== '0'; } catch (e) { } this.ui(); setInterval(() => { if (!WORLD_READY) this.tick(); }, 250); }, // 載入路線時主迴圈停著，用計時器接手排下一段
  ui() { const v = this.on; setSeg('sMusic', v ? 1 : 0); for (const id of ['bMus', 'bMus2']) { const b = $(id); b.setAttribute('aria-pressed', v ? 'true' : 'false'); b.title = '背景音樂：' + (v ? '開' : '關') + '（N）'; } $('bMus2').textContent = '背景音樂：' + (v ? '開' : '關'); },
  set(v) { if (v === this.on) return; this.on = v; try { localStorage.setItem('r139_music', v ? '1' : '0'); } catch (e) { } this.ui(); toast('背景音樂：' + (v ? '開' : '關')); if (v) { AUDIO.wake(true); if (ROUTE) this.load(ROUTE.key); } else this.cut(0.3); },
  halt() { this.job++; if (this.w) this.w.terminate(); this.w = this.gen = null; },
  load(key) { // 在背景算好這條路線的曲子（電腦約 3 秒，前奏不到半秒就好）；手機、平板用較低的取樣率，省記憶體和電
    if (!this.on || key === this.key || !SONGS[key]) return; this.halt(); this.cut(0.8); this.key = key; this.sec = {};
    const a = [REN.touch ? 32000 : 48000, SONGS[key], SONG_TAIL], job = this.job, slow = () => { if (job === this.job) { this.halt(); this.gen = songRender(...a); } };
    try { if (!this.url) this.url = URL.createObjectURL(new Blob([songRender.toString() + '\nonmessage=e=>{for(const r of songRender(...e.data))if(r)postMessage(r,[r.L.buffer,r.R.buffer]);postMessage(0)}'], { type: 'text/javascript' }));
      const w = this.w = new Worker(this.url); w.onmessage = e => { if (job !== this.job) return; if (e.data) this.sec[e.data.id] = e.data; else this.halt(); }; w.onerror = e => { e.preventDefault(); slow(); }; w.postMessage(a);
    } catch (e) { slow(); } },
  leave(key) { if (key === this.key) return; this.halt(); this.cut(1); this.key = ''; this.sec = {}; }, // 換路線：舊曲子淡出並釋放記憶體，新路線載入好再換新曲
  begin() { this.cut(0.6); this.sync = true; }, // 新的一場：從前奏開始
  cut(t) { const x = AUDIO.ctx; this.next = 0; this.pos = 1; this.sync = false; if (!x || !this.bus) return; const n = x.currentTime; this.bus.gain.setTargetAtTime(0, n, t / 4); for (const s of this.live) try { s.stop(n + t * 1.3); } catch (e) { } this.live = []; this.bus = null; },
  feed(r) { // 把算好的聲音搬進 AudioBuffer：每幀只搬一小塊，畫面才不會頓一下
    if (!r.buf) { r.buf = AUDIO.ctx.createBuffer(2, r.L.length, REN.touch ? 32000 : 48000); r.at = 0; return; }
    const a = r.at, b = r.at = Math.min(r.L.length, a + 65536); r.buf.getChannelData(0).set(r.L.subarray(a, b), a); r.buf.getChannelData(1).set(r.R.subarray(a, b), a); if (b === r.L.length) r.L = r.R = null; },
  play(id, at, off = 0) { const x = AUDIO.ctx, r = this.sec[id]; while (r.L) this.feed(r); // 還沒搬完就要播：一次搬完
    if (!this.bus) { this.bus = x.createGain(); this.bus.connect(this.lp); } const s = x.createBufferSource(); s.buffer = r.buf; s.connect(this.bus); s.start(at, off); s.onended = () => { const i = this.live.indexOf(s); if (i >= 0) this.live.splice(i, 1); }; this.live.push(s); return r.bars * 240 / SONGS[this.key].bpm; },
  tick() {
    if (this.gen && this.on) { const t = performance.now(); do { const r = this.gen.next(); if (r.done) this.gen = null; else if (r.value) this.sec[r.value.id] = r.value; } while (this.gen && performance.now() - t < 4); } // 沒有 Worker 可用：每幀算一點點
    const x = AUDIO.ctx; if (!AUDIO.on || !this.on || !this.key) return;
    for (const id in this.sec) if (this.sec[id].L) { this.feed(this.sec[id]); break; }
    if (!this.lp) { this.g = x.createGain(); this.g.gain.value = 0; this.g.connect(AUDIO.out); this.lp = x.createBiquadFilter(); this.lp.type = 'lowpass'; this.lp.Q.value = 0.5; this.lp.connect(this.g); }
    const now = x.currentTime, st = GAME.state, p = GAME.player, down = !!(p && p.broken && !p.ai), idle = st === 'menu' || st === 'boot';
    // 選單小聲一點、悶一點；比賽全開；輪胎尖叫時稍微讓開；拋錨時像隔著一道牆
    this.g.gain.setTargetAtTime(GAME.muted ? 0 : this.vol * (idle ? 0.45 : down ? 0.6 : st === 'finish' ? 0.75 : 1 - 0.2 * (AUDIO.hot || 0)), now, GAME.muted ? 0.03 : 0.15); this.lp.frequency.setTargetAtTime(down ? 420 : idle ? 5000 : 19000, now, 0.2);
    const song = SONGS[this.key], ord = song.order;
    if (this.sync) { // 前奏：還沒算好就等；晚了就從中間切進去，主題出來的時間不變
      if (!this.sec.intro) { if (st !== 'count') { this.sync = false; } return; } const len = this.sec.intro.bars * 240 / song.bpm, lead = st === 'count' ? GAME.count - 0.2 - len : 0; if (lead > 0.1) return;
      this.sync = false; if (-lead < len) { this.play('intro', now + Math.max(0, lead), Math.max(0, -lead)); this.next = now + lead + len; } this.pos = 1;
    }
    if (!this.next) this.next = now + 0.05;
    while (this.next < now + 6) { // 提早 6 秒排好，載入、切換場景時音樂才不會斷
      let id = ord[this.pos - 1]; if (!this.sec[id]) { if (this.next > now + 0.5) break; id = ord.find(k => this.sec[k]); if (!id) { this.next = 0; break; } }
      if (this.next < now) this.next = now + 0.03; this.next += this.play(id, this.next); this.pos = this.pos % ord.length + 1;
    }
  }
};
