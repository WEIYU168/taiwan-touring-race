// ───────────────────────── 音效（Web Audio 即時合成，沒有外部音檔） ─────────────────────────
// 訊號路徑：引擎、風聲、輪胎、煞車、碰撞 → master → 壓縮 → out → 喇叭；背景音樂（19_music.js）自己一條接到 out，不會跟著引擎聲忽大忽小
const AUDIO = { ctx: null, on: false,
  init() { if (this.ctx) return; try { const C = window.AudioContext || window.webkitAudioContext; const x = this.ctx = new C();
      const gain = (v, to) => { const g = x.createGain(); g.gain.value = v; g.connect(to); return g; };
      const filt = (type, f, q, to) => { const b = x.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; b.connect(to); return b; };
      const loop = (b, to) => { const s = x.createBufferSource(); s.buffer = b; s.loop = true; s.connect(to); s.start(); return s; };
      { // 最後一關：平常不動聲音，太大聲時柔和壓平，不會破音
        const ws = x.createWaveShaper(), cv = new Float32Array(1025); for (let i = 0; i < 1025; i++) { const v = i / 256 - 2, a = Math.abs(v); cv[i] = Math.sign(v) * (a < 0.7 ? a : 0.7 + 0.29 * Math.tanh((a - 0.7) / 0.29)); } ws.curve = cv; ws.connect(x.destination); this.out = gain(0.5, ws); }
      const comp = x.createDynamicsCompressor(); comp.connect(this.out); const master = this.master = gain(0.5, comp);
      const nb = x.createBuffer(1, x.sampleRate * 2, x.sampleRate); { const d = nb.getChannelData(0); let l = 0; for (let i = 0; i < d.length; i++) { const w = Math.random() * 2 - 1; l = l * 0.98 + w * 0.02; d[i] = w * 0.5 + l * 6; } }
      // 引擎
      this.eg = gain(0, master); this.ef = filt('lowpass', 900, 1.2, this.eg); const sh = x.createWaveShaper(), cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const t = i / 128 - 1; cv[i] = Math.tanh(t * 2.6); } sh.curve = cv; sh.connect(this.ef);
      this.o = [['sawtooth', 1, 0.5], ['square', 0.5, 0.42], ['sawtooth', 1.5, 0.18], ['triangle', 2, 0.2]].map(([ty, mul, gn]) => { const o = x.createOscillator(); o.type = ty; o.connect(gain(gn, sh)); o.start(); return { o, mul }; });
      // 輪胎：側滑時的尖叫（tyS）＋胎面摩擦的沙沙聲（tg）
      this.tyG = gain(0, master); this.tyS = loop(squealBuf(x, 2.9, [742, 905, 1086], { harm: 9, tilt: 0.85, rough: 0.05, drift: 0.045, lo: 0.25 }), filt('highpass', 520, 0.7, filt('peaking', 2300, 0.9, this.tyG)));
      this.tg = gain(0, master); this.tf = filt('bandpass', 1300, 2.2, this.tg); loop(nb, this.tf);
      // 煞車：輪胎咬住地面的「吱——」（bkS）、煞車皮夾碟盤的摩擦聲（pdG）、快停住時的「嘰」（stG）
      this.bkG = gain(0, master); this.bkS = loop(squealBuf(x, 2.3, [588, 701, 866], { harm: 8, tilt: 0.7, rough: 0.09, drift: 0.03, lo: 0.4, pulse: 11.5 }), filt('highpass', 420, 0.7, filt('peaking', 1900, 1, this.bkG)));
      this.pdG = gain(0, master); loop(nb, filt('bandpass', 3100, 0.8, this.pdG)); this.pdL = gain(0, master); loop(nb, filt('lowpass', 170, 0.8, this.pdL));
      this.stG = gain(0, master); this.stS = loop(this.bkS.buffer, filt('bandpass', 2300, 4, this.stG)); this.stS.playbackRate.value = 2.6;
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
    // 側滑：滑得越多越響、音調越高；煞車甩尾時最響
    const sl = act ? sat(c.slip) * (c.offroad ? 0.2 : 1) * smooth(3, 10, v) : 0, bd = c.bd || 0, hot = this.hot = smooth(0.18, 0.85, sl);
    to(this.tyG.gain, hot * (0.25 + 0.17 * bd), 0.05); to(this.tyS.playbackRate, 0.84 + 0.14 * sl + 0.0035 * clamp(v - 10, 0, 40), 0.09);
    to(this.tf.frequency, 860 + sl * 340 + v * 7, 0.12);
    // 踩煞車：剛踩下去那一下最高、最響，之後隨車速慢慢變低變小
    const lock = act ? c.lock || 0 : 0, brk = act && c.brakeLight && !c.ai ? INP.brk : 0, first = Math.exp(-(c.bt || 0) * 5);
    to(this.tg.gain, Math.min(0.24, sl * 0.18 + lock * 0.12), 0.07);
    to(this.bkG.gain, lock * 0.44 * (1 - 0.35 * hot), lock > (this.lk || 0) ? 0.012 : 0.06); this.lk = lock;
    to(this.bkS.playbackRate, 0.82 + 0.0062 * v + 0.15 * first, 0.04);
    to(this.pdG.gain, brk * smooth(2, 16, v) * 0.075, 0.035); to(this.pdL.gain, brk * smooth(5, 25, v) * 0.16, 0.05);
    to(this.stG.gain, brk * smooth(7, 3, v) * smooth(0.25, 1, v) * 0.17, 0.05); to(this.stS.playbackRate, 2.3 + 0.12 * v, 0.05);
    // 高轉速收油、踩煞車退檔：排氣管回火
    this.cd = Math.max(0, (this.cd || 0) - 1 / 60);
    if (act && !c.ai && !ev && !c.broken && thr < 0.2 && this.pt > 0.5 && c.rpm > 4300 && this.cd <= 0) { this.cd = 0.8; for (let i = 0, n = brk ? 6 : 3, q = t + 0.05; i < n; i++, q += 0.04 + Math.random() * 0.12) this.shot(this.pop, q, 0.75 + Math.random() * 0.6, 0.25 + Math.random() * 0.35); }
    this.pt = thr;
    to(this.wg.gain, act ? Math.min(0.32, v / 70 * 0.3 + (c.offroad ? 0.15 : 0)) : 0, 0.1); to(this.wf.frequency, 300 + v * 22, 0.1);
    to(this.master.gain, GAME.muted ? 0 : 0.5, 0.05); },
  shot(b, at, rate, vol) { const x = this.ctx, s = x.createBufferSource(), g = x.createGain(); s.buffer = b; s.playbackRate.value = rate; g.gain.value = vol; s.connect(g); g.connect(this.master); s.start(at); },
  hit(a) { if (!this.on) return; const t = this.ctx.currentTime; this.hg.gain.cancelScheduledValues(t); this.hg.gain.setValueAtTime(a * 0.9, t); this.hg.gain.exponentialRampToValueAtTime(0.001, t + 0.25); },
  beep(f, d) { if (!this.on) return; const x = this.ctx, o = x.createOscillator(), g = x.createGain(); o.frequency.value = f; o.type = 'square'; g.gain.value = 0.12; g.gain.exponentialRampToValueAtTime(0.001, x.currentTime + d); o.connect(g); g.connect(this.master); o.start(); o.stop(x.currentTime + d); }
};
// 橡膠「黏住—滑開」的振動：幾條輪胎各有基頻 f（帶 harm 個泛音，tilt 決定亮不亮），音高（drift 慢慢飄、rough 粗糙的抖動）和大小（最小 lo）不停變化。
// pulse：每秒幾次的斷續，像防鎖死煞車一咬一放。頭尾交疊淡接，可以無縫循環
function squealBuf(x, sec, f, o) {
  const N = 1024, sr = 24000, n = sec * sr | 0, cf = sr * 0.3 | 0, nz = squealBuf.nz || (squealBuf.nz = Float32Array.from({ length: 65536 }, () => Math.random() * 2 - 1)), d = new Float32Array(n + cf), tab = new Float32Array(N + 1), k1 = 8 / sr, k2 = 50 / sr, k3 = 900 / sr;
  for (let h = 1; h <= o.harm; h++) { const a = Math.pow(h, -o.tilt); for (let i = 0; i <= N; i++) tab[i] += a * Math.sin(TAU * (h * i / N + h * h * 0.27)); }
  for (const f0 of f) {
    let ph = Math.random(), w = 0, wt = 0, e = 0.6, et = 0.6, j = 0, pp = Math.random(), z = Math.random() * 65536 | 0;
    for (let i = 0; i < n + cf; i++) {
      if (!(i & 255)) { if (Math.random() < 0.09) wt = (Math.random() * 2 - 1) * o.drift; if (Math.random() < 0.16) et = o.lo + (1 - o.lo) * Math.random(); }
      w += (wt - w) * k1; e += (et - e) * k2; j += (nz[z++ & 65535] - j) * k3; ph += f0 * (1 + w + j * o.rough * 3) / sr; if (ph >= 1) ph -= 1;
      let a = e; if (o.pulse) { pp += o.pulse * (1 + w * 4) / sr; if (pp >= 1) pp -= 1; a *= 0.62 + 0.38 * Math.min(1, Math.abs(pp - 0.5) * 5); }
      const q = ph * N, k = q | 0; d[i] += (tab[k] + (tab[k + 1] - tab[k]) * (q - k)) * a;
    }
  }
  const b = x.createBuffer(1, n, sr), r = b.getChannelData(0); let mx = 0;
  for (let i = 0; i < n; i++) { let v = d[i]; if (i < cf) { const a = i / cf * PI / 2; v = v * Math.sin(a) + d[n + i] * Math.cos(a); } r[i] = v; if (Math.abs(v) > mx) mx = Math.abs(v); }
  for (let i = 0; i < n; i++) r[i] = Math.tanh(r[i] / mx * 2.2) * 0.8;
  return b;
}
