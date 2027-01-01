// ───────────────────────── 啟動與路線載入 ─────────────────────────
const tick = () => new Promise(r => setTimeout(r, 0));
let WORLD_READY = false;
const prog = async (p, s) => { $('barI').style.width = p + '%'; $('loadTxt').textContent = s; await tick(); await tick(); };
// 數字字型（儀表、車號、車牌）只有幾十 KB，載入時不擋畫面，還沒到之前先用系統字型。中文一律用系統內建字型：線上中文字型要多下載 1.6 MB，各系統內建的已經夠好
function loadNumFont() {
  const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = 'https://fonts.googleapis.com/css2?family=Saira+Condensed:wght@700;800&display=swap';
  l.onload = () => { document.fonts.load('800 40px "Saira Condensed"').catch(() => { }); }; document.head.append(l); // 先要 800：車號畫在貼圖上，畫的當下字型要到
}
async function loadRoute(key) {
  WORLD_READY = false; MUSIC.leave(key); document.body.classList.remove('ready', 'show-menu', 'hud-on', 'show-result', 'show-pause');
  GAME.cars = []; GAME.player = null; GAME.state = 'boot';
  if (ROUTES[key].alpine && !ALP.ready) { await prog(40, '採集高山植物'); alpineAssets(); }
  await prog(42, '測繪路線'); freeWorld(); RES.on = true;
  applyRoute(key);
  buildTrack(); planHazards(); buildTerrainData(); prepareJunctions(); planProps();
  await prog(56, '堆疊地形與海岸');
  buildTerrainMeshes(); buildRoad(); buildClouds();
  await prog(70, '種下沿線植被');
  placeVegetation();
  await prog(78, '豎立地標、護欄與標誌');
  buildProps(); buildHazards(); RES.on = false;
  await prog(96, '暖車');
  buildMinimap();
  document.querySelectorAll('.shield').forEach(e => { e.textContent = ROUTE.shield; e.style.fontSize = ROUTE.shield.length > 2 && !/^\d+$/.test(ROUTE.shield) ? '.62em' : ''; });
  $('rTitle').textContent = ROUTE.title; $('rSub').textContent = ROUTE.sub; $('rDesc').textContent = ROUTE.desc; $('rNote').textContent = ROUTE.note;
  $('route').innerHTML = SECTIONS.map(s => '<li><b>' + s.k0.toFixed(s.k0 % 1 ? 1 : 0) + '–' + s.k1.toFixed(s.k1 % 1 ? 1 : 0) + 'K</b><span>' + s.name + '</span></li>').join('');
  for (const o of $('sRoute').children) o.setAttribute('aria-pressed', o.dataset.v === key ? 'true' : 'false');
  for (const k in HUDC) delete HUDC[k];
  try { localStorage.setItem('r139_route', key); } catch (e) { }
  await progsReady(); // 第一次載入時等著色器編完
  CS.init = false; REN.forceFar = true; WORLD_READY = true;
  MUSIC.load(key); showMenu(); document.body.classList.add('ready');
}
// ───────── 流暢度管理 ─────────
// 目標每秒 60 張。每半秒看一次平均每張花的時間：
//   慢了 → 內部解析度小降一格（每次 5～10%，最低見 scaleMin）；順了幾秒 → 升回一格。畫布不重建，切換時看不出停頓。
//   降到最低仍持續慢：先確認降解析度到底有沒有用——換回原來的解析度量半秒，再降下來量半秒，和之前比（前後都量，場景變重變輕才不會誤判）。
//     有用 → 維持最低；還是低於 40 張（對戰中 30 張）持續幾秒，才降一級畫質（最低「標準」，低於 22 張才到「流暢」；「省電」只有玩家自己選才會用）。
//     沒用（螢幕或省電模式限制張數、或慢在處理器）→ 解析度還原，不白白犧牲畫質。
const TIERS = ['high', 'med', 'low'];
// 解析度下限：1080p 以下的畫面 75%；2K、4K 或高密度螢幕可以更低（最低 50%），實際像素仍不少於 1080p 的下限
const scaleMin = () => clamp(Math.round(15 * Math.sqrt(2.3e6 / (REN.w * REN.h || 1))) / 20, 0.5, 0.75);
const PACE = { t: 0, n: 0, mx: 0, cpu: 0, lt: 0, w: 0, was: false, skip: 60, big: 0, good: 0, wait: 4, up: 0, from: 0, base: 1 / 60, hold: 0, holdN: 10, low: 0, at: 0, probe: 0, a: 0, b: 0, sure: 0, keep: {}, fail: {} };
function paceReset(skip) { const P = PACE; P.t = P.n = P.mx = P.cpu = P.lt = P.w = P.good = P.from = P.low = P.at = P.probe = 0; P.was = false; P.skip = skip; }
function paceFrame(raw, busy) {
  const P = PACE;
  P.big = raw > 0.25 ? P.big + 1 : Math.max(0, P.big - 0.2);
  if (raw > 2 || raw > 0.25 && P.big < 5) { paceReset(20); return; } // 切換分頁、載入造成的停頓不算；接連好幾張都這麼慢，才是裝置真的跑不動
  if (P.big >= 5) P.skip = 0; else if (P.skip > 0) { P.skip--; return; }
  P.t += raw; P.n++; P.cpu += busy; if (raw > P.mx) P.mx = raw;
  if (P.t < 0.5 || P.n < 3) return;
  const avg = (P.t - P.mx) / (P.n - 1), cpu = P.cpu / P.n, now = performance.now() / 1000, s = REN.scale, lo = scaleMin(); // 扣掉最慢的一張：單次停頓不算
  P.t = P.n = P.mx = P.cpu = 0; P.w++; P.lt = P.w > 1 ? P.lt + (avg - P.lt) * 0.3 : avg;
  if (avg < P.base * 0.9) P.base = Math.max(1 / 60, avg);
  const B = P.base, late = avg > B * 1.07, slow = avg > B * 1.2 || late && P.was || P.w > 4 && P.lt > B * 1.04;
  const go = v => { REN.scale = v; P.lt = P.w = 0; P.was = false; };
  P.was = late;
  if (P.probe === 1) { P.b = avg; P.probe = 2; go(lo); return; } // 原來的解析度量完了，再降下來量一次
  const known = P.probe === 2, helped = P.b > (P.a + avg) * 0.525; P.probe = 0;
  if (known && helped) P.sure = now + 90;
  if (known && !helped) {
    go(P.from); P.from = 0; P.hold = now + (P.holdN = Math.min(160, P.holdN * 2)); P.base = clamp(avg, 1 / 60, 1 / 20);
    if (cpu > avg * 0.6 && avg > 1 / 30) tierDown(avg, s); // 慢在處理器：降一級畫質才有用（要畫的東西變少）
    return;
  }
  if (!slow) {
    P.low = P.at = 0; if (late) return;
    if (s >= P.from) P.from = 0; P.good += 0.5; if (P.up && now - P.up > 4) { P.up = 0; P.wait = 4; }
    if (s < 1 && P.good >= P.wait) { P.good = 0; P.up = now; go(Math.min(1, s + 0.05)); }
    return;
  }
  P.good = 0; if (P.up) { P.wait = Math.min(24, P.wait * 2); P.up = 0; } // 剛升上去就變慢：下次隔久一點再試
  if (now < P.hold) return;
  if (!P.from) P.from = s;
  if (s > lo + 0.001) { go(Math.max(lo, s - (avg > B * 1.45 ? 0.1 : 0.05))); return; }
  if (P.from - s > 0.12 && now > P.sure && avg < 1 / 25) { if (++P.at > 2) { P.at = 0; P.a = avg; P.probe = 1; go(P.from); } return; }
  if (REN.w * REN.h > 2.8e6 && avg > B * 1.2) { // 2K、4K：輸出整張大畫面本身就吃力 → 畫布改成 1080p 的大小（只換一次），場景的細緻度不變
    if (++P.at > 2) { REN.scale = Math.min(1, s * Math.sqrt(REN.w * REN.h / 2.08e6)); REN.maxPx = 2.08e6; paceReset(40); }
    return;
  }
  P.low = avg > (GAME.online ? 1 / 30 : 1 / 40) ? P.low + (avg > 1 / 28 ? 2 : 1) : 0;
  if (P.low > 6) tierDown(avg, lo); // 剛開賽、剛載入常會慢一兩秒：在最低解析度持續慢 2～3 秒才真的降級
}
function tierDown(avg, lo) {
  const P = PACE, i = TIERS.indexOf(REN.qkey), k = TIERS[i + 1]; if (i < 0 || i >= (avg > 1 / 22 ? 2 : 1)) return;
  P.keep[REN.qkey] = lo; P.fail[REN.qkey] = (P.fail[REN.qkey] || 0) + 1;
  setQuality(k); REN.scale = P.keep[k] || 1; setSeg('sQ', k); paceReset(40); toast('已自動調整畫質為「' + QUALITY[k].name + '」以維持流暢');
}
// 開不了 WebGL2：說明原因、給解決步驟，附上診斷資訊方便回報
function showNoGL() {
  const ua = navigator.userAgent, c1 = document.createElement('canvas'), g1 = c1.getContext('webgl') || c1.getContext('experimental-webgl');
  const dbg = g1 && g1.getExtension('WEBGL_debug_renderer_info'), card = g1 ? g1.getParameter(dbg ? dbg.UNMASKED_RENDERER_WEBGL : g1.RENDERER) : '';
  const inApp = /Line\/|FBAN|FBAV|FB_IAB|Instagram|MicroMessenger/i.test(ua), mobile = /Android|iPhone|iPad|Mobile/i.test(ua);
  const br = (ua.match(/(Edg|OPR|SamsungBrowser|Firefox|CriOS|Chrome)\/(\d+)/) || ua.match(/(Version)\/(\d+)[\d.]* .*Safari/) || ['', '未知', '']);
  const name = { Edg: 'Edge', OPR: 'Opera', CriOS: 'Chrome', Version: 'Safari' }[br[1]] || br[1];
  const os = /Windows NT 10/.test(ua) ? 'Windows 10/11' : /Windows/.test(ua) ? '舊版 Windows' : /Android/.test(ua) ? 'Android' : /iPhone|iPad/.test(ua) ? 'iOS' : /Mac/.test(ua) ? 'macOS' : /Linux/.test(ua) ? 'Linux' : '未知系統';
  const why = !window.WebGL2RenderingContext ? '瀏覽器版本太舊，還沒有遊戲需要的 3D 功能（WebGL2）。'
    : g1 ? '瀏覽器只開得了舊版 3D（WebGL1），多半是顯示卡或驅動程式太舊，或被瀏覽器停用。'
    : '瀏覽器的 3D 功能被關閉，或顯示卡啟動失敗。';
  const steps = [];
  if (inApp) steps.push('你現在是在 App 內建的瀏覽器裡：點右上角選單，改用 Chrome 或 Safari 開啟。');
  if (mobile) steps.push('更新手機的系統和瀏覽器，然後重新開機再試。', '換另一個瀏覽器開啟（Chrome 或 Safari）。');
  else steps.push('打開瀏覽器的「設定」，搜尋「圖形加速」或「硬體加速」，把它打開。', '把瀏覽器整個關掉再開（或重新開機），回到這個網頁。',
    '更新瀏覽器和顯示卡驅動程式（Windows：設定 → Windows Update）。', '還是不行就換 Chrome、Edge 或 Firefox 試試；遠端桌面、虛擬機和很舊的電腦可能無法遊玩。');
  if (!window.WebGL2RenderingContext) steps.splice(0, mobile ? 0 : 1, '先把瀏覽器更新到最新版（這一項最重要）。');
  const info = [name + ' ' + br[2], os, 'WebGL2 不可', 'WebGL1 ' + (g1 ? '可' : '不可'), card, GLERR.msg].filter(Boolean).join('｜').slice(0, 400);
  const el = (tag, text, parent) => { const e = document.createElement(tag); if (text) e.textContent = text; parent.appendChild(e); return e; };
  const box = $('load'); $('loadTxt').textContent = '這台裝置的瀏覽器開不了 3D 畫面'; $('bar').hidden = true;
  const help = el('div', '', box); help.id = 'noGL'; el('p', why, help);
  const ol = el('ol', '', help); for (const s of steps) el('li', s, ol);
  el('button', '重新整理再試一次', help).onclick = () => location.reload();
  el('small', '還是不行的話，把這個畫面拍照傳給開遊戲的人：' + info, help);
}
async function boot() {
  const canvas = $('gl');
  if (!initGL(canvas)) { showNoGL(); return; }
  loadNumFont(); startPrograms(); await prog(4, '調製天空與材質');
  initRender(); initSky(); buildNoiseTex(); buildGroundTex();
  await prog(14, '描繪枝葉與招牌');
  buildLeafTex(); buildPropTex(); buildDecalTex();
  await prog(27, '組裝房車與樹種');
  buildVegMeshes(); buildCarMeshes(); buildHeartMesh(); initFX();
  SCENE.opaque.push(drawCars, drawProps, drawHazards, drawVegMain); SCENE.shadow.push(drawPropsShadow, drawHazardsShadow, drawVegShadow); SCENE.moving.push(drawCarsShadow); SCENE.cockpit.push(drawCockpit); SCENE.blend.push(drawSkids, drawCarsGlass, drawFX);
  const touch = ('ontouchstart' in window) || navigator.maxTouchPoints > 0; REN.touch = touch; if (touch) document.body.classList.add('touch');
  let qk = touch ? 'med' : 'high', rk = 'kenting'; // 沒選過賽道時預設墾丁；畫質預設：電腦「精緻」、手機平板「標準」
  try { const s = localStorage.getItem('r139_q'); if (s && QUALITY[s]) qk = s; } catch (e) { } // 賽道每次開啟都從墾丁開始（沒選賽道的預設），不再沿用上次的選擇
  GAME.aid = 1; GAME.autoThr = touch; GAME.carModel = 0; GAME.steerSens = 1;
  try { const c = +localStorage.getItem('r139_car'); if (c >= 0 && c < CAR_MODELS.length) GAME.carModel = c; const st = localStorage.getItem('r139_steer'); if (st !== null && STEER[+st]) GAME.steerSens = +st; } catch (e) { }
  GAME.qPref = qk; setQuality(qk); setTimeOfDay('day'); resizeRender(canvas);
  setupUI(canvas, qk);
  await loadRoute(rk); setTimeout(FRIC.warm, 150);
  let last = performance.now(), lastState = '';
  function frame(t) {
    requestAnimationFrame(frame);
    if (!WORLD_READY) { last = t; return; }
    const t0 = performance.now();
    if (window.__manual && !window.__once) return; window.__once = false;
    const raw = (t - last) / 1000; let dt = Math.min(0.05, raw); last = t; if (window.__dt) dt = window.__dt;
    resizeRender(canvas);
    CAM.time += GAME.paused ? 0 : dt;
    stepGame(dt); updateGameCamera(dt);
    if (window.__cam) { const c = window.__cam; setCameraLook(c[0], c[1], c[2], c[3], c[4], c[5]); CAM.fov = 55 * DEG; REN.focus = [c[3], c[4], c[5]]; }
    updateHUD(dt);
    REN.stats.tris = 0; renderFrame(dt); updateNameTags(dt);
    if (GAME.state !== lastState) { // 開賽時回到玩家選的畫質（這台裝置已經兩次跑不動的除外）
      if (GAME.state === 'count' && REN.qkey !== GAME.qPref && !(PACE.fail[GAME.qPref] > 1)) { setQuality(GAME.qPref); setSeg('sQ', GAME.qPref); REN.scale = PACE.keep[GAME.qPref] || 1; }
      paceReset(40); lastState = GAME.state;
    }
    if (!window.__manual) paceFrame(raw, (performance.now() - t0) / 1000);
    window.READY = true;
  }
  requestAnimationFrame(frame);
  // 除錯介面（可傳送車子、改物理等）只在本機開發（localhost）或網址加 #debug 時開放，正式網站上不暴露
  if (/^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname) || location.hash === '#debug') window.G = { PACE, AUDIO, MUSIC, HAZ, launch: launchCar, spinOil: startSpin, hit: registerHit, FX, PROPS, sim: (n, dt) => { for (let i = 0; i < n; i++) stepGame(dt || 1 / 60); }, GAME, REN, CAM, TR, VEG, INP, SKY, begin: beginRace, place: placeOnTrack, tod: setTimeOfDay, quality: k => { setQuality(k); }, NET, netHandle, loadRoute, route: () => ROUTE, groundY };
}
// 車款介紹卡：pinned＝展示間停妥後顯示（滑鼠移開不會消失）
const CARD = { i: -1, pinned: false };
function showCarCard(i, pinned) {
  if (!pinned && CARD.pinned && CARD.i !== i && !$('carCard').hidden) { /* 預覽其他車款時暫時覆蓋 */ }
  const m = CAR_MODELS[i]; CARD.i = i; if (pinned) CARD.pinned = true;
  $('ccType').textContent = m.type; $('ccName').textContent = m.name; $('ccEn').textContent = m.en; $('ccLayout').textContent = m.layout; $('ccDesc').textContent = m.desc;
  $('ccStats').innerHTML = m.stats.map((v, k) => '<dt>' + STAT_NAMES[k] + '</dt><dd>' + '<i class="on"></i>'.repeat(v) + '<i></i>'.repeat(5 - v) + '</dd>').join('');
  $('ccGo').hidden = !document.body.classList.contains('show-menu');
  $('carCard').hidden = false;
}
function hideCarCard(force) {
  if (force) { CARD.pinned = false; $('carCard').hidden = true; return; }
  if (CARD.pinned && GAME.show && GAME.show.card) { showCarCard(GAME.show.model, true); return; }
  if (!CARD.pinned) $('carCard').hidden = true;
}
function setSeg(id, v) { for (const o of $(id).children) o.setAttribute('aria-pressed', o.dataset.v === String(v) ? 'true' : 'false'); }
function setupUI(canvas, qk) {
  const seg = (id, cb, init) => { const el = $(id); el.addEventListener('click', e => { const b = e.target.closest('button'); if (!b) return; setSeg(id, b.dataset.v); cb(b.dataset.v); }); if (init !== undefined) setSeg(id, init); };
  GAME.selMode = 'race';
  const routeFail = e => { console.error('ROUTE FAIL', e && e.stack || e); $('loadTxt').textContent = '路線載入失敗：' + (e && e.message || e); };
  seg('sRoute', v => {
    // 連線對戰：只有房主決定賽道；房主沒選就是墾丁
    if (GAME.selMode === 'online' && NET.room && NET.id !== NET.host) { setSeg('sRoute', ROUTE.key); toast('只有房主可以選擇賽道'); return; }
    NET.routeChosen = true; if (netOpen() && NET.room && NET.id === NET.host) netSend({ t: 'route', route: v });
    if (ROUTE && v === ROUTE.key) { netRender(); return; } loadRoute(v).then(() => netRender()).catch(routeFail);
  });
  seg('sMode', v => {
    GAME.selMode = v; document.body.classList.toggle('mp', v === 'online'); updateGoLabel();
    if (v === 'online' && !NET.routeChosen && ROUTE && ROUTE.key !== 'kenting') loadRoute('kenting').then(() => netRender()).catch(routeFail); // 房主沒選賽道 → 預設墾丁
    else netRender();
  });
  seg('sTod', v => { GAME.tod = v; setTimeOfDay(v); REN.forceFar = true; });
  seg('sDiff', v => { GAME.diff = +v; });
  seg('sAid', v => { GAME.aid = +v; }, 1);
  seg('sAuto', v => { GAME.autoThr = v === '1'; document.body.classList.toggle('autothr', GAME.autoThr); }, GAME.autoThr ? 1 : 0);
  document.body.classList.toggle('autothr', GAME.autoThr);
  seg('sQ', v => { GAME.qPref = v; setQuality(v); REN.scale = 1; REN.maxPx = 2560 * 1440; PACE.keep = {}; PACE.fail = {}; PACE.base = 1 / 60; paceReset(40); try { localStorage.setItem('r139_q', v); } catch (e) { } }, qk);
  const sl = $('sLiv'); LIVERIES.forEach((L, i) => { const b = document.createElement('button'); const c = v => 'rgb(' + v.map(x => Math.round(Math.pow(x, 1 / 2.2) * 255)).join(',') + ')'; b.style.background = c(L.body); b.innerHTML = '<i style="background:' + c(L.accent) + '"></i>'; b.dataset.v = i; b.title = L.name; b.setAttribute('aria-label', L.name); b.setAttribute('aria-pressed', i === 0 ? 'true' : 'false'); sl.appendChild(b); });
  // 車款按鈕與介紹卡
  const sc = $('sCar');
  CAR_MODELS.forEach((m, i) => { const b = document.createElement('button'); b.dataset.v = i; b.setAttribute('aria-pressed', i === GAME.carModel ? 'true' : 'false'); b.innerHTML = '<span></span><small></small>'; b.firstChild.textContent = m.name; b.lastChild.textContent = m.type; sc.appendChild(b);
    b.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse') showCarCard(i, false); });
    b.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') hideCarCard(false); });
    b.addEventListener('focus', () => showCarCard(i, false)); b.addEventListener('blur', () => hideCarCard(false)); });
  seg('sCar', v => { GAME.carModel = +v; try { localStorage.setItem('r139_car', v); } catch (e) { } if (GAME.state === 'menu') startShowroom(+v); else showCarCard(+v, true); });
  $('ccBack').onclick = () => { hideCarCard(true); document.body.classList.remove('showroom'); };
  $('ccX').onclick = () => { hideCarCard(true); document.body.classList.remove('showroom'); };
  $('ccGo').onclick = () => { const i = CARD.i; if (i !== GAME.carModel) { GAME.carModel = i; setSeg('sCar', i); try { localStorage.setItem('r139_car', i); } catch (e) { } } hideCarCard(true); goPressed(); };
  seg('sSteer', v => { GAME.steerSens = +v; try { localStorage.setItem('r139_steer', v); } catch (e) { } toast('方向盤：' + STEER[+v].name); }, GAME.steerSens);
  seg('sLiv', v => { GAME.livery = +v; if (GAME.player) GAME.player.liv = LIVERIES[+v]; });
  const rp = $('rpm'); for (let i = 0; i < 18; i++) rp.appendChild(document.createElement('i'));
  $('go').onclick = goPressed; $('bAgain').onclick = () => { if (GAME.online) showMenu(); else beginRace(); };
  $('mpJoin').onclick = () => netConnect(); try { $('mpName').value = localStorage.getItem('r139_name') || ''; } catch (e) { } $('bMenu1').onclick = showMenu; $('bMenu2').onclick = showMenu; $('bResume').onclick = togglePause;
  new ResizeObserver(() => { TAGS.W = 0; RANK.rh = 0; }).observe($('tags')); // 畫面大小變了，名牌與排名榜才重新量尺寸
  seg('sMusic', v => MUSIC.set(v === '1')); MUSIC.setup(); $('bMus').onclick = $('bMus2').onclick = () => MUSIC.set(!MUSIC.on);
  for (const ev of ['pointerdown', 'pointerup', 'touchend', 'click', 'keydown']) window.addEventListener(ev, () => AUDIO.wake(true), { capture: true, passive: true });
  $('h-top').addEventListener('click', e => { const b = e.target.closest('button'); if (b) b.blur(); }); // 焦點不留在按鈕上，空白鍵（手煞車）、Enter 才不會又按到它
  $('bCam').onclick = cycleCam; $('bReset').onclick = resetCar; $('bPause').onclick = togglePause;
  window.addEventListener('keydown', e => { if (e.target && e.target.tagName === 'INPUT') return; if (e.repeat) { if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); return; } INP.keys[e.code] = true;
    if (e.code === 'KeyC') cycleCam(); else if (e.code === 'KeyR') resetCar(); else if (e.code === 'KeyP' || e.code === 'Escape') togglePause(); else if (e.code === 'KeyM') { GAME.muted = !GAME.muted; toast(GAME.muted ? '靜音' : '聲音開啟'); } else if (e.code === 'KeyN') MUSIC.set(!MUSIC.on); else if (e.code === 'KeyH') { GAME.hud = !GAME.hud; }
    else if (e.code === 'Enter' && document.body.classList.contains('show-menu')) goPressed();
    if (e.code.startsWith('Arrow') || e.code === 'Space') e.preventDefault(); });
  window.addEventListener('keyup', e => { INP.keys[e.code] = false; });
  window.addEventListener('blur', () => { INP.keys = {}; INP.touch.g = INP.touch.b = 0; INP.touch.active = 0; });
  let px = 0, py = 0, pid = -1;
  canvas.addEventListener('pointerdown', e => { pid = e.pointerId; px = e.clientX; py = e.clientY; GAME.drag = true; try { canvas.setPointerCapture(pid); } catch (er) { } canvas.style.cursor = 'grabbing'; });
  canvas.addEventListener('pointermove', e => { if (!GAME.drag || e.pointerId !== pid) return; GAME.camYaw -= (e.clientX - px) * 0.006; GAME.camPitch = clamp(GAME.camPitch + (e.clientY - py) * 0.004, -0.5, 1.1); px = e.clientX; py = e.clientY; });
  const up = e => { if (e.pointerId === pid) { GAME.drag = false; canvas.style.cursor = 'grab'; } }; canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
  canvas.addEventListener('wheel', e => { GAME.camDist = clamp(GAME.camDist * (e.deltaY > 0 ? 1.1 : 0.9), 0.6, 2.4); e.preventDefault(); }, { passive: false });
  // 觸控：踏板
  const tb = (id, key) => { const b = $(id); const on = e => { INP.touch[key] = 1; e.preventDefault(); try { b.setPointerCapture(e.pointerId); } catch (er) { } }, off = e => { INP.touch[key] = 0; e.preventDefault(); }; b.addEventListener('pointerdown', on); b.addEventListener('pointerup', off); b.addEventListener('pointercancel', off); b.addEventListener('contextmenu', e => e.preventDefault()); };
  tb('tG', 'g'); tb('tB', 'b');
  // 觸控：左半邊類比轉向（按下處為中心，左右滑動）
  const sz = $('steer'), knob = $('knob'); let sid = -1, sx0 = 0;
  const setK = v => { knob.style.transform = 'translateX(' + (v * 70) + 'px)'; };
  sz.addEventListener('pointerdown', e => { sid = e.pointerId; sx0 = e.clientX; INP.touch.active = 1; INP.touch.sx = 0; knob.classList.add('on'); try { sz.setPointerCapture(sid); } catch (er) { } e.preventDefault(); });
  sz.addEventListener('pointermove', e => { if (e.pointerId !== sid) return; const v = clamp((e.clientX - sx0) / STEER[GAME.steerSens === undefined ? 1 : GAME.steerSens].px, -1, 1); INP.touch.sx = -Math.sign(v) * Math.pow(Math.abs(v), 1.25); setK(v); });
  const sup = e => { if (e.pointerId !== sid) return; sid = -1; INP.touch.active = 0; INP.touch.sx = 0; knob.classList.remove('on'); setK(0); };
  sz.addEventListener('pointerup', sup); sz.addEventListener('pointercancel', sup);
  document.addEventListener('contextmenu', e => { if (REN.touch) e.preventDefault(); });
  // 平板（尤其 iPad Safari 會忽略 viewport 的禁止縮放）：雙指捏合、連點兩下會把整個畫面放大而卡住 → 全部擋掉
  for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, e => e.preventDefault(), { passive: false });
  document.addEventListener('touchmove', e => { if (e.touches.length > 1 || (e.scale && e.scale !== 1)) e.preventDefault(); }, { passive: false });
  let lastTap = 0;
  document.addEventListener('touchend', e => { const n = Date.now(), t = e.target; if (n - lastTap < 400 && !(t && t.closest && t.closest('input,textarea,select'))) e.preventDefault(); lastTap = n; }, { passive: false });
  document.addEventListener('dblclick', e => e.preventDefault());
  // 萬一已經被放大（例如輸入欄位聚焦），縮放比例不是 1 時自動復原
  if (window.visualViewport) window.visualViewport.addEventListener('resize', () => { if (window.visualViewport.scale > 1.01) { const m = document.querySelector('meta[name=viewport]'); if (m) { m.setAttribute('content', 'width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no, viewport-fit=cover'); window.scrollTo(0, 0); } } });
  document.addEventListener('visibilitychange', () => { if (document.hidden) AUDIO.sleep(); else AUDIO.wake(); if (document.hidden && GAME.state === 'racing' && !GAME.paused && GAME.mode !== 'cruise') togglePause(); else if (!document.hidden && REN.touch && (GAME.state === 'racing' || GAME.state === 'count')) keepAwake(true); }); // 切回來時重新要求螢幕不休眠（切走時系統會自動放開）
  // 全螢幕：Android／iPad 用全螢幕 API（並嘗試鎖橫向）；iPhone 的 Safari 沒有這個功能，改顯示「加入主畫面」說明
  { const de = document.documentElement, rf = de.requestFullscreen || de.webkitRequestFullscreen, bf = $('bFull'), ios = /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    if (rf) { bf.hidden = false; bf.onclick = async () => { try { if (document.fullscreenElement || document.webkitFullscreenElement) (document.exitFullscreen || document.webkitExitFullscreen).call(document); else { await rf.call(de); try { await screen.orientation.lock('landscape'); } catch (e) { } } } catch (e) { } }; }
    if (ios && !(rf && !/iPhone/.test(navigator.userAgent))) $('fsTip').hidden = false; }
}
window.addEventListener('error', e => console.error('ERR', e.message, e.lineno));
boot().catch(e => { console.error('BOOT FAIL', e && e.stack || e); const l = $('loadTxt'); if (l) l.textContent = '載入失敗：' + (e && e.message || e); });
