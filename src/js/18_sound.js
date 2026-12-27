// ───────────────────────── 音效（Web Audio 即時合成，沒有外部音檔） ─────────────────────────
// 訊號路徑：引擎、風聲、輪胎、煞車、碰撞 → master → 壓縮 → out → 喇叭；背景音樂（19_music.js）自己一條接到 out，不會跟著引擎聲忽大忽小
const AUDIO = { ctx: null, on: false,
  init() { if (this.ctx) return; try { const C = window.AudioContext || window.webkitAudioContext; const x = this.ctx = new C();
      const gain = (v, to) => { const g = x.createGain(); g.gain.value = v; g.connect(to); return g; };
      const filt = (type, f, q, to) => { const b = x.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
      const loop = (b, to, at = 0) => { const s = x.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(0, at); return s; };
      { // 最後一關：平常不動聲音，太大聲時柔和壓平，不會破音
        const ws = x.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const v = i / 256 - 2, a = Math.abs(v); cv[i] = Math.sign(v) * (a < 0.7 ? a : 0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29)); } ws.curve = cv; ws.connect(x.destination); this.out = gain(0.5, ws); }
      const comp = x.createDynamicsCompressor(); comp.connect(this.out); const master = this.master = gain(0.5, comp);
      const nb = x.createBuffer(1, x.sampleRate * 2, x.sampleRate); { const d = nb.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * 0.98 + w * 0.02; d[i] = w * 0.5 + l * 6; } }
      // 引擎
      this.eg = gain(0, master); this.ef = filt('lowpass', 900, 1.2, this.eg); const sh = x.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const t = i / 128 - 1; cv[i] = Math.tanh(t * 2.6); } sh.curve = cv; sh.connect(this.ef);
      this.o = [['sawtooth', 1, 0.5], ['square', 0.5, 0.42], ['sawtooth', 1.5, 0.18], ['triangle', 2, 0.2]].map(([ty, mul, gn]) => { const o = x.createOscillator(); o.type = ty; o.connect(gain(gn, sh)); o.start(); return { o, mul }; });
      // 輪胎：胎面刮過路面的「沙——」（tg，側滑和煞車共用）、側滑時橡膠的叫聲（tyG）。素材見下面的 FRIC
      const [scrub, squeal, disc] = ['scrub', 'squeal', 'disc'].map(k => FRIC.buf(x, k)); this.tg = gain(0, master); this.tf = filt('lowpass', 2600, 0.5, this.tg); this.tS = loop(scrub, this.tf);
      this.tyG = gain(0, master); this.tyS = loop(squeal, this.tyG);
      // 煞車：剛踩下去輪胎短短的「吱」（bkG）、煞車皮夾碟盤、跟著車輪變慢的「嗡——」（pdG）、快停住時很輕的「嘰」（stG）
      this.bkG = gain(0, master); this.bkS = loop(squeal, this.bkG, 1.9); this.pdG = gain(0, master); this.pdS = loop(disc, filt('highpass', 150, 0.6, this.pdG));
      this.stG = gain(0, master); this.stS = loop(squeal, filt('bandpass', 2300, 2, this.stG), 0.8); this.stS.playbackRate.value = 2.4;
      // 收油時排氣管的「啪、啪」
      { const b = this.pop = x.createBuffer(1, x.sampleRate * 0.09 | 0, x.sampleRate), d = b.getChannelData(0), sr = x.sampleRate, k = 1 - Math.exp(-TAU * 1300 / sr); let l = 0, l2 = 0; for (let i = 0; i < d.length; i++) { const t = i / sr; l += (Math.random() * 2 - 1 - l) * k; l2 += (l - l2) * k; d[i] = Math.tanh((l2 * 7 * Math.exp(-t * 62) + Math.sin(TAU * 92 * t) * Math.exp(-t * 44)) * 1.6) * Math.min(1, t * 700) * Math.min(1, (0.09 - t) * 80); } }
      // 風聲、碰撞
      this.wg = gain(0, master); this.wf = filt('lowpass', 500, 1, this.wg); loop(nb, this.wf);
      this.hg = gain(0, master); loop(nb, filt('lowpass', 700, 1, this.hg));
      this.on = true; } catch (e) { this.on = false; } },
  // 瀏覽器規定要等玩家點過畫面或按過鍵才能出聲；暫停、切到別的分頁時整個停住（不出聲也不耗電），回來再接著播
  wake(tap) { if (!this.ctx) { if (!tap || !MUSIC.on) return; this.init(); } const x = this.ctx; if (!x || x.state === 'running' || x.state === 'closed' || GAME.paused || document.hidden) return; try { const q = x.resume(); if (q && q.catch) q.catch(() => { }); } catch (e) { } },
  sleep() { const x = this.ctx; if (x && x.state === 'running') try { const q = x.suspend(); if (q && q.catch) q.catch(() => { }); } catch (e) { } },
  update(c, thr) { if (!this.on) return; const x = this.ctx, t = x.currentTime, v = Math.abs(c.v), f = c.rpm / 60 * 2, to = (p, val, tc) => { if (Math.abs(val - p.was) <= Math.abs(p.was) * 0.002) return; p.was = val; p.setTargetAtTime(val, t, tc); }; // 沒變就不重設，省處理器
    const act = (GAME.state === 'racing' || GAME.state === 'count' || GAME.state === 'finish') && !GAME.paused, ev = CAR_MODELS[c.model || 0].phys.ev;
    for (const o of this.o) to(o.o.frequency, f * o.mul, 0.03);
    to(this.ef.frequency, 500 + c.rpm * 0.22 + thr * 2200, 0.05);
    to(this.eg.gain, act && !(c.broken && c.v < 1) ? (0.1 + thr * 0.16) * (ev ? 0.3 : 1) : 0, 0.06);
    // 側滑：主要是胎面的磨擦聲，滑得多才帶出橡膠的叫聲
    const sl = act ? sat(c.slip) * (c.offroad ? 0.2 : 1) * smooth(3, 10, v) : 0, bd = c.bd || 0, hot = this.hot = smooth(0.18, 0.85, sl);
    to(this.tyG.gain, hot * (0.2 + 0.08 * bd), 0.08); to(this.tyS.playbackRate, 0.84 + 0.1 * sl + 0.003 * clamp(v - 10, 0, 40), 0.12);
    // 踩煞車：剛咬住的那一下最明顯，接著只剩胎面磨擦和碟盤聲，隨車速變慢、變低、變小
    const lock = act ? c.lock || 0 : 0, brk = act && c.brakeLight && !c.ai ? INP.brk : 0, first = Math.exp(-(c.bt || 0) * 5);
    // 剛咬住先叫一聲，接著輪胎在抓地極限上不規則地一咬一放；吱聲和磨擦聲一起起伏，聽起來才是同一條輪胎
    const up = lock > (this.lk || 0), spd = 0.45 + 0.55 * smooth(5, 36, v), rnd = Math.random;
    if (lock > 0.3 && !((this.lk || 0) > 0.3)) { this.gu = true; this.gt = t + 0.2 + 0.14 * rnd(); this.gp = 1; } else if (t > (this.gt || 0)) { this.gu = !this.gu; this.gt = t + (this.gu ? 0.05 + 0.12 * rnd() : 0.05 + 0.24 * rnd()); this.gp = 0.94 + 0.12 * rnd(); }
    const grip = this.gu ? 1 : 0; this.lk = lock;
    to(this.tg.gain, Math.min(0.3, sl * 0.15 + lock * spd * (0.12 + 0.05 * grip)), up ? 0.02 : 0.05); to(this.tS.playbackRate, 0.72 + 0.011 * v, 0.1); to(this.tf.frequency, 1200 + 42 * v + 700 * first * lock, 0.06);
    to(this.bkG.gain, lock * spd * (0.25 + 0.12 * first) * (0.1 + 0.9 * grip), up ? 0.015 : 0.03); to(this.bkS.playbackRate, (0.98 + 0.004 * v + 0.08 * first) * (this.gp || 1), 0.03);
    to(this.pdG.gain, brk * smooth(1, 9, v) * (0.04 + 0.055 * smooth(5, 38, v)), 0.06); to(this.pdS.playbackRate, clamp(v / 30, 0.15, 1.6), 0.05);
    to(this.stG.gain, brk * smooth(6, 2.5, v) * smooth(0.3, 1, v) * 0.08, 0.06); to(this.stS.playbackRate, 2.1 + 0.1 * v, 0.05);
    // 高轉速收油、踩煞車退檔：排氣管回火
    this.cd = Math.max(0, (this.cd || 0) - 1 / 60);
    if (act && !c.ai && !ev && !c.broken && thr < 0.2 && this.pt > 0.5 && c.rpm > 4300 && this.cd <= 0) { this.cd = 0.8; for (let i = 0, n = brk ? 5 : 3, q = t + 0.05; i < n; i++, q += 0.04 + Math.random() * 0.12) this.shot(this.pop, q, 0.75 + Math.random() * 0.6, (brk ? 0.55 : 1) * (0.25 + Math.random() * 0.35)); }
    this.pt = thr;
    to(this.wg.gain, act ? Math.min(0.32, v / 70 * 0.3 + (c.offroad ? 0.15 : 0)) : 0, 0.1); to(this.wf.frequency, 300 + v * 22, 0.1);
    to(this.master.gain, GAME.muted ? 0 : 0.5, 0.05); },
  shot(b, at, rate, vol) { const x = this.ctx, s = x.createBufferSource(), g = x.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(this.master); s.start(at); },
  hit(a) { if (!this.on) return; const t = this.ctx.currentTime; this.hg.gain.cancelScheduledValues(t); this.hg.gain.setValueAtTime(a * 0.9, t); this.hg.gain.exponentialRampToValueAtTime(0.001, t + 0.25); },
  beep(f, d) { if (!this.on) return; const x = this.ctx, o = x.createOscillator(), g = x.createGain(); o.frequency.value = f; o.type = 'square'; g.gain.value = 0.12; g.gain.exponentialRampToValueAtTime(0.001, x.currentTime + d); o.connect(g); g.connect(this.master); o.start(); o.stop(x.currentTime + d); }
};
// 輪胎與煞車的聲音素材：照摩擦的物理算出來，不是用樂器音疊的（舊版用固定音高疊泛音，聽起來像電子琴）。只算一次，之後循環播放，只調音量和快慢。
//   scrub  胎面刮過瀝青：無數大小不一的小顆粒撞擊，經過胎體共振，是主要的「沙——」
//   squeal 橡膠塊「黏住—滑開」的自激振動：荷重夠大才會叫，所以時有時無、音高會飄
//   disc   煞車皮夾住有溝槽的碟盤，以車速 30 m/s 為準；播放速度跟著車輪轉速，車子慢下來就越轉越慢、越低沉
const FRIC = (() => {
  const R = Math.random, SRC = ['scrub', 'squeal', 'disc'], made = {}; let nz = null;
  // 共振：把 e 通過一組帶通 [頻率, Q, 音量] 加到 d 上；lp 先磨掉太尖的高頻
  const body = (sr, d, e, lp, B) => {
    const k = 1 - Math.exp(-TAU * lp / sr), n = d.length; let l = 0; for (let i = 0; i < n; i++) e[i] = l += (e[i] - l) * k;
    for (const [f, q, g] of B) { const w = TAU * f / sr, a = Math.sin(w) / (2 * q), m = 1 / (1 + a), b = a * m * g, c = 2 * Math.cos(w) * m, h = (1 - a) * m; let y1 = 0, y2 = 0, x1 = 0, x2 = 0; for (let i = 0; i < n; i++) { const v = e[i], y = b * (v - x2) + c * y1 - h * y2; x2 = x1; x1 = v; y2 = y1; y1 = y; d[i] += y; } }
  };
  // 加一點地面與護欄的短反射，才不會乾得像貼在耳邊
  const echo = (d, e, k, g) => { const n = d.length, b = new Float32Array(k); let j = 0, l = 0; for (let i = 0; i < n; i++) { const o = b[j]; b[j] = d[i] + o * 0.4; if (++j === k) j = 0; l += (o - l) * 0.45; e[i] += l * g; } };
  // 頭尾交疊淡接，可以無縫循環；響度統一，尖峰柔和壓平
  const done = (sr, cf, ch, wet) => {
    const n = ch[0].length - cf, E = ch.map((d, c) => { const e = Float32Array.from(d); for (const [t, g] of [[0.0035, 0.5], [0.0143 + c * 0.0019, 0.36], [0.0332 - c * 0.0016, 0.3], [0.0479, 0.2]]) echo(d, e, t * sr | 0, g * wet); return e; }); let q = 0;
    for (const e of E) { for (let i = 0; i < cf; i++) { const a = i / cf * PI / 2; e[i] = e[i] * Math.sin(a) + e[n + i] * Math.cos(a); } for (let i = 0; i < n; i++) q += e[i] * e[i]; }
    q = 0.2 / Math.sqrt(q / n / ch.length); return { sr, ch: E.map(e => { const r = e.subarray(0, n); for (let i = 0; i < n; i++) { const v = Math.max(-3, Math.min(3, r[i] * q)), w = v * v; r[i] = v * (27 + w) / (27 + 9 * w) * 0.85; } return r; }) };
  };
  const make = {
    scrub() { // 左右兩側輪胎各自的顆粒、胎體抖動（每秒幾十次）、防鎖死的一咬一放（每秒十次左右，有深有淺）
      const sr = 16000, cf = 3600, n = 3.3 * sr + cf | 0, e = new Float32Array(n), ch = [0.93, 1.08].map(m => {
        const d = new Float32Array(n); let L = 0.8, Lt = 0.8, pf = R(), pa = R(), fa = 11 / sr, ff = 70 / sr, da = 0, dt = 0.4, z = R() * 65536 | 0;
        for (let i = 0; i < n; i++) {
          if (!(i & 255)) { if (R() < 0.23) Lt = 0.35 + 0.9 * R(); if (R() < 0.06) dt = R() < 0.35 ? 0 : 0.8 * R(); if (R() < 0.2) fa = (8 + 6 * R()) / sr; ff = (58 + 34 * R()) * m / sr; }
          L += (Lt - L) * 0.0014; da += (dt - da) * 0.0006; if ((pf += ff) >= 1) pf -= 1; if ((pa += fa) >= 1) pa -= 1;
          const g = nz[z++ & 65535], t = pf < 0.5 ? 1 - 2 * pf : 2 * pf - 1, c = (pa < 0.5 ? 0.5 - pa : pa - 0.5) * 6 - 0.6;
          e[i] = ((i * 7 & 15) < 2 && g > 0.2 ? nz[z * 3 & 65535] * g * 9 : g * 0.4) * L * (0.4 + 0.8 * t) * (1 - da * (c < 0 ? 0 : c > 1 ? 1 : c));
        }
        body(sr, d, e, 2300, [[290, 1, 0.5], [640 * m, 2.4, 1], [1120 * m, 2.8, 1], [2050 * m, 1.6, 0.6]]); return d;
      });
      for (let i = 0; i < n; i++) { const l = ch[0][i], r = ch[1][i]; ch[0][i] = l + r * 0.3; ch[1][i] = r + l * 0.3; } // 左輪偏左、右輪偏右
      return done(sr, cf, ch, 0.6);
    },
    squeal() { // 三條輪胎、各兩塊橡膠，被車子拖著走；摩擦係數隨滑動速度下降，荷重一大就自己振起來
      const sr = 22050, cf = 4400, n = 3.4 * sr + cf | 0, d = new Float32Array(n), e = new Float32Array(n), T = new Float32Array(1026), h = 1 / sr; for (let i = 0; i < 1026; i++) { const v = i / 256 - 1; T[i] = Math.tanh(v / 0.09) * (1 + 1.3 * Math.exp(-Math.abs(v) / 0.5)); } // 摩擦曲線
      for (const f0 of [742, 874, 985]) {
        const wa = TAU * f0 * 0.985, wb = TAU * f0 * 1.017; let xa = 0, ya = 0, xb = 0, yb = 0, na = 0, nb = 0, L = 0.6, Lt = 0.6, W = 1, Wt = 1, z = R() * 65536 | 0;
        for (let i = 0; i < n; i++) {
          if (!(i & 255)) { if (R() < 0.085) Lt = R() < 0.45 ? 0 : 0.5 + R(); if (R() < 0.13) Wt = 1 + 0.1 * (R() * 2 - 1); }
          L += (Lt - L) * 0.00065; W += (Wt - W) * 0.001; na += (nz[z++ & 65535] - na) * 0.085; nb += (nz[z++ & 65535] - nb) * 0.085;
          const w1 = wa * W, w2 = wb * W, l1 = L + 1.5 * na, l2 = L + 1.5 * nb, P1 = l1 > 0 ? 0.7 * w1 * l1 : 0, P2 = l2 > 0 ? 0.7 * w2 * l2 : 0, m = 0.015 * (xa * w1 + xb * w2);
          // 位移 x、速度 y；v 是和路面的相對滑動速度。摩擦曲線在 v≈0 很陡，分母那一項讓它一步就穩定，不必切更細
          let v = ya > 2 ? 0 : ya < -2 ? 1024 : 512 - 256 * ya, j = v | 0, g = T[j + 1] - T[j]; const a1 = w1 * (m - 1.03 * xa * w1 - 0.06 * ya) + P1 * (T[j] + g * (v - j)); ya += h * a1 / (1 + (g > 0 ? h * P1 * g * 256 : 0)); xa += h * ya;
          v = yb > 2 ? 0 : yb < -2 ? 1024 : 512 - 256 * yb; j = v | 0; g = T[j + 1] - T[j]; const a2 = w2 * (m - 1.03 * xb * w2 - 0.06 * yb) + P2 * (T[j] + g * (v - j)); yb += h * a2 / (1 + (g > 0 ? h * P2 * g * 256 : 0)); xb += h * yb;
          e[i] += a1 / w1 + a2 / w2;
        }
      }
      for (let i = n - 1; i > 0; i--) e[i] -= e[i - 1] * 0.94; // 泛音提亮一點，聽起來是橡膠，不是吹口哨
      body(sr, d, e, 4200, [[900, 0.7, 0.55], [2100, 0.8, 1]]); return done(sr, cf, [d], 0.6);
    },
    disc() { // 每圈 10 道溝，盤面厚薄略有不同，所以會隨車輪「嗡、嗡」地慢下來
      const sr = 16000, cf = 3200, n = 2.5 * sr + cf | 0, d = new Float32Array(n), e = new Float32Array(n), S = Float32Array.from({ length: 1024 }, (_, i) => { const p = i / 1024, s = p * 10 % 1; return (1 + 0.26 * Math.sin(TAU * p) + 0.1 * Math.sin(TAU * p * 2 + 1)) * (s < 0.24 ? 0.35 + 0.65 * Math.abs(s - 0.12) / 0.12 : 1); }); let p = 0, L = 1, Lt = 1, z = R() * 65536 | 0;
      for (let i = 0; i < n; i++) { if (!(i & 255) && R() < 0.09) Lt = 0.7 + 0.6 * R(); L += (Lt - L) * 0.0006; if ((p += 14.5 * 1024 / sr) >= 1024) p -= 1024; e[i] = nz[z++ & 65535] * L * S[p | 0]; }
      body(sr, d, e, 1500, [[190, 1, 0.8], [520, 0.9, 0.9], [1500, 0.8, 1]]); return done(sr, cf, [d], 0.35);
    }
  };
  const get = k => { if (!nz) nz = Float32Array.from({ length: 65536 }, () => R() + R() + R() - 1.5); return made[k] || (made[k] = make[k]()); };
  return {
    // 選單一出現就分三次先算好（main 呼叫），按下出發不用等；還沒算完就出發的話，buf() 會當場補算
    warm() { const k = SRC.find(k => !made[k]); if (k) { get(k); setTimeout(FRIC.warm, 250); } },
    buf(x, k) { const m = get(k), b = x.createBuffer(m.ch.length, m.ch[0].length, m.sr); m.ch.forEach((d, c) => b.getChannelData(c).set(d)); return b; }
  };
})();
