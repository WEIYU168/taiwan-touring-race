# CLAUDE.md — 台灣房車賽（給 Claude Code）

在專案根目錄執行 Claude Code。先讀完本檔與下方的專案指引再改程式。

## 常用指令
- 建置：`node build.js` → 產出 `public/index.html`（單一自含檔，直接用瀏覽器開即可玩），並同步複製到 `docs/index.html`（GitHub Pages 從 main 的 /docs 發佈：https://weiyu168.github.io/taiwan-touring-race/ ；改完要重新 build 並 push 才會更新）
- 單機玩：雙擊 `public/index.html`
- 多人連線：`node server.js`（或 `start.sh`／`啟動伺服器.bat`），瀏覽器開 http://localhost:8139
- 無頭測試（選用）：`tools/headless-test.mjs` 需要本機有 Chrome 與 `npm i -D playwright`；用法見檔頭。遊戲內除錯 API 掛在 `window.G`（sim、place、begin、hit、loadRoute、GAME…）。

## Cloudflare 部署（線上對戰）
- `wrangler.jsonc` + `worker/index.js`：Worker 提供 `public/` 靜態檔。對戰架構（人數上限 96 人 = 12 房 × 8 人）：`GET /api/match` → `Lobby`（單一 Durable Object，只做配對：把人塞進最滿但未滿的房間）；`/ws?room=XXXX` → `Room`（每個房號各一個 Durable Object，最多 8 人，轉送車輛狀態）。`q=1` 的自動配對房間會向 Lobby 回報人數／階段；湊滿 8 人 8 秒後自動出發（`begin('r139','day')`），房主可提前出發；開賽後不再配對。協定與 `server.js` 相同，前端 `netConnect()` 房號留空＝自動配對，本機 server.js 沒有 `/api/match` 時退回開新房。GitHub Pages 版（docs/）只能單機玩，線上對戰要用 Cloudflare 的網址。
- 人數上限 96（剛好 12 組 × 8 人）：`Lobby` 記錄所有房間（含已開賽的）的人數，`/api/match`（自動配對）與 `/admit`（手動輸入房號的 `/ws`）在總人數 ≥ `MAX_PLAYERS`(96) 時拒絕；不會把人湊滿 96——例如 29 人 → 8、8、8、5 四組，最後一組由電腦補 3 台。`/api/stats` 可看目前人數。所有房間都要回報（`Room.report`），殭屍房間 40 分鐘沒回報會被清掉。
- 電腦補位（每場湊足 8 台）：房主開賽時伺服器在 `load` 帶 `bots = 8 − 真人數`。補位車 `c.bot = true`、`netId` 為負數（−1…）；**房主的電腦用 `stepAI` 模擬**（`c.ai`），並在 `netTick` 以 `{t:'b', b:[[id,s,d,v,r,st,brake,k,bk]…]}` 送出，伺服器只轉送房主、racing 階段、最多 7 台；其他人把它們當遠端車（`c.remote`，`netApply`）。房主離線時，新房主在 `room` 訊息裡接手（remote→ai）。結果榜只列真人。
- 用量提醒：Durable Object 的 WebSocket 訊息 20 則算 1 次請求；每位玩家每秒約送 15 則，免費方案每天 10 萬次請求，約夠 96 人同時比賽 20 分鐘，超過需升級 Workers Paid。
- 在 Cloudflare 後台用 Workers Builds 連 GitHub 儲存庫 `WEIYU168/taiwan-touring-race`（main 分支），每次 push 自動部署。部署指令 `npx wrangler deploy`，不需要建置指令（`public/index.html` 已提交）。
- 改完程式要先 `node build.js` 再 commit，否則 `public/` 不會更新。

## 工作規則
- 改 `src/` 底下的檔案，不要直接改 `public/index.html`（會被建置覆蓋）。
- 每次修改後跑 `node build.js` 確認沒有錯誤，再開瀏覽器實測。
- push 到 main 會直接更新兩個線上版本（GitHub Pages、Cloudflare），別人也在玩，先問過使用者再 push。
- 要做新景點路線時，可使用 `.claude/skills/scenic-racing-game` 這個技能。
- `AGENTS.md` 是本檔「給程式助理的專案指引」以下的複本，改了這裡要一起更新那一份。

---

# 給程式助理（Codex 等）的專案指引

## 概觀

- 單頁 WebGL2 遊戲，**零相依**。不要加入 npm 套件、打包工具或外部素材；所有網格、貼圖、音效、配樂都在執行時由程式生成。
- `src/js/*.js` 依檔名順序串接成同一個作用域（一個 IIFE），所以各檔的頂層 `const`/`let`/`function` 互相可見。**不要用 import/export**；新增檔案時用數字前綴決定順序（`99_main.js` 必須最後）。
- 改完一律 `node build.js`，產物是 `public/index.html`（單一自含檔）。`src/index.html` 內不可出現字串 `</script`（除了結尾標籤）。
- 介面文字為繁體中文。
- 操控方式（鍵盤方向鍵／WASD、觸控左半邊滑動＋右側踏板）與賽道小圖維持現狀：兩者都曾改版，使用者試過後要求改回。

## 座標與單位

公尺；+X 東、+Z 南、+Y 上。賽道方向角 θ=0 朝南，θ 增加＝左轉。賽道參數 `s` 是沿中心線的距離，`d` 是橫向偏移（正＝左）。`trackAt(s)`、`trackProject(x,z,hint)` 在 `03_track.js`。

## 檔案

| 檔案 | 內容 |
|---|---|
| `01_math.js` | 數學、雜訊、mat4、視錐 |
| `02_gl.js` | WebGL 輔助、共用 GLSL（`GLSL_HEAD` 的 Frame UBO、`GLSL_LIGHT` 的陰影／霧／光照）、`MB` 靜態網格建構器、`Arena` 併批、路線資源追蹤 `RES`／`freeWorld()` |
| `03_track.js` | 由真實路形建立賽道 `buildTrack()`、土地利用索引 `LU`、里程換算 `realK`、賽車線與速度剖面 `TR.rl`／`TR.rv` |
| `04_terrain.js` | 地形高度 `terrainHraw`（真實高程＋小起伏＋路旁整平）、土地利用 `landUseAt`、地形網格與著色器（細地形、30 m 中景、遠景三層） |
| `05_textures.js` | Canvas 生成的貼圖：地表、葉片、建物／標誌（`PL` 圖層索引）、路面噴字 |
| `06_road.js` | 路面與路肩網格、標線著色器、貼花 |
| `07_sky.js` | 大氣散射 LUT、雲、遠山、時段 `TOD` |
| `08_render.js` | 畫質等級 `QUALITY`、陰影層級、HDR 後製（單一合成步驟）、`startPrograms()`、`renderFrame()` |
| `09_geo.js` | **自動產生，勿手改**：四條路線的真實路形、高程、海岸線、沙灘、森林與碎石坡、景點座標（產生方式見 `tools/geo/README.md`） |
| `09_geo_lib.js` | 解壓與取樣：`geoLoad(key)`、`demAt(x,z)`、`beachAt(x,z)`、`poiSD(名稱)` → `[s, d]` |
| `09_water.js` | 水面：海、潟湖、魚塭（水深漸層、浪、岸邊浪花、陽光反射） |
| `09b_clouds.js` | 雲海（路線有 `cloud` 欄位才有）：鋪在山腰的網格，碰到山坡散成薄霧 |
| `10_veg.js` | 樹種 `SPECIES`、遠景貼片烘焙、植被配置 `placeVegetation()` |
| `10b_alpine.js` | 高山路線專用的葉片、路牌、岩壁貼圖與樹種（冷杉、鐵杉、圓柏、杜鵑、箭竹），第一次選到時才製作 |
| `11_props.js` | 建物、街道、護欄、標誌、橋；兩種細節層級 `detail()` |
| `11b_landmarks.js` | `PROP_EXTRA` 各路線專屬地標（大佛、燈塔、船帆石、核三廠、斜張橋塔、碼頭…）、路燈、攤販、`sdfMesh()` 平滑曲面 |
| `11c_hehuan.js` | 合歡山路線的地標（武嶺觀景台、松雪樓、停車場、岩壁、步道口、立石）、配置 `planHehuan()`、路牌 `hehuanSigns()` |
| `12_car.js` | 車款 `CAR_MODELS`、車漆與零件著色器 `CAR_FS(part)`、毀損變形 `CAR_DEFORM`、塗裝 `LIVERIES`、車牌、拋錨車主 `drawDriver` |
| `12b_carmesh.js` | 車身曲面 `carSurface()`、車室、外觀套件（燈組、水箱罩、尾翼、排氣）、輪圈、駕駛艙 `buildCarCabin()`；材質編號 `CM` |
| `13_game.js` | 車輛物理 `stepPlayer`、對手 `stepAI`、鏡頭、HUD、賽事流程 |
| `14_routes.js` | **四條路線的全部設定 `ROUTES`** 與 `applyRoute()` |
| `15_net.js` | 線上對戰用戶端（協定寫在檔頭） |
| `17_events.js` | 路上事件：修復愛心、防撞緩衝車（撞到翻兩圈）、油罐車漏油（壓到打轉）、對手閃避 `aiAvoid`、起霧強度 `fogAt` |
| `16_fx.js` | 碰撞毀損登錄 `registerHit`、煙霧／塵土／輪胎白煙粒子、胎痕 `SKID`、拋錨流程 `breakDown`／`stepBreakdown` |
| `18_sound.js` | 音效 `AUDIO`：引擎、輪胎、煞車、排氣回火、風聲、碰撞；`FRIC` 照摩擦的物理算出輪胎與煞車的聲音素材 |
| `19_music.js` | 背景音樂：四首曲子的譜 `SONGS`、合成器 `songRender()`、播放控制 `MUSIC` |
| `99_main.js` | 啟動、`loadRoute()`、UI 與輸入綁定、主迴圈、流暢度管理 `paceFrame()` |
| `server.js` | 靜態檔案 + WebSocket 中繼（手寫訊框，無相依） |

## 常見修改

- **新增路線**：先照 `tools/geo/README.md` 產生該路線的真實路形與高程（`GEO_SRC` 多一筆），再在 `14_routes.js` 的 `ROUTES` 加一筆（照 `kenting` 的欄位），並在 `src/index.html` 的 `#sRoute`、`server.js` 與 `worker/index.js` 的 `ROUTES` 白名單各加一項。`sections`／`zones`／`zkeys` 的 `s` 範圍要涵蓋到 `sEnd`；`zones[].w` 是土地利用權重，順序見 `LU`。
- **調手感**：一般抓地在 `13_game.js` 的 `stepPlayer`（`mu`、`pac`、穩定輔助 `GAME.aid`、轉向 `dmax`）；甩尾在 `DRIFT` 與 `driftStep`（見下方「甩尾過彎」）。
- **調畫質／效能**：`08_render.js` 的 `QUALITY`；自動調整邏輯在 `99_main.js` 的 `paceFrame()`（見下方「畫質與流暢度」）。
- **新增地標**：在 `PROP_EXTRA`（`11b_landmarks.js`）寫建構函式，於該路線的 `plan()` 用 `add(type, s, d, {...})` 放置；真實位置用 `poiSD('名稱')`。小東西包在 `detail(mb, R, fn)` 裡，會自動產生近、遠兩種細節。
- **多人同步**：用戶端每 66 ms 送出 `(s, d, v, 相對偏航)`，遠端車在 `stepRemote` 沿賽道外插再平滑。伺服器只做轉送，不驗證。

## 毀損規則（v1.9：上限改為 15 次，`DMG_MAX`；下列「第 9／10 次」「1–8 次」分別對應 DMG_MAX-1／DMG_MAX、前 DMG_MAX-2 次，引擎冒煙從 DMG_MAX-3 起）

- 撞護欄（法向速度 > 2.2 m/s）或撞車（側向 > 2.0、追撞 > 2.5 m/s）算一次，0.75 秒內不重複計。
- 第 1–8 次：只影響外觀（凹痕、刮痕、灰塵、玻璃裂痕），性能不變；第 7 次起引擎冒白煙。
- 第 9 次：接近全毀外觀、動力大幅下降（`stepPlayer` 內 `Fd` 乘以係數，極速約 70–80 km/h）。
- 第 10 次：拋錨（`c.broken`），冒濃煙、雙黃燈閃，約 1.5 秒後車主出現在車旁攤手，7.5 秒後顯示「拋錨退賽」。
- 對手車只會累積到 8 次（純外觀），不會拋錨。凹痕最多記 10 個，存在 `c.dents`（每個 4 個數：局部 x y z、強度）。
- 線上對戰會同步撞擊次數、凹痕與拋錨狀態（`s` 訊息的 `k`、`h`、`bk` 欄位）。

## 路上事件

- 位置在 `planHazards()` 依路線長度比例自動挑較直的路段：愛心三個地點（約 30%、62%、88%，每個地點兩顆），緩衝車約 46%，油罐車約 80%。要固定位置可直接改 `HAZ` 的 s／d。
- 愛心：經過時撞擊次數歸零、凹痕清除（拋錨後無法再吃）。
- 防撞緩衝車：碰到即 `launchCar`，飛起翻兩圈（`ROLL_DUR`），落地速度 10–20 km/h，並算一次撞擊。
- 油漬：壓到即 `startSpin`，打轉三圈前進（`SPIN_DUR`），結束速度 10–20 km/h，不算撞擊；撞到油罐車車身才算撞擊。
- 起霧：路線設定 `fog: [s0, s1]`（目前只有 139 的 19K–23K 連續彎），影響 `uFog.w` 與 `uFogCol.w`。
- 彎道警告：`curveSigns()` 依曲率自動在彎道前 75 m 立「左彎／右彎／連續彎路」標誌；擋到標誌的樹會被 `signHidden(x, z)` 排除。
- 測試：`G.GAME.autoTest = 0.95; G.GAME.testLane = d` 可讓車沿指定車道自動行駛。

## 測試

沒有自動化測試。瀏覽器 console 的 `window.G` 除錯介面**只在 localhost 或網址加 `#debug` 時才存在**（正式網站上不暴露，見 SECURITY.md）：`G.loadRoute('kenting')`、`G.begin()`、`G.sim(n)` 推進 n 個物理步、`G.GAME.autoTest = 0.93` 讓玩家車自動沿賽車線跑（驗證物理能跑完全程）、`G.place(G.GAME.player, s, d)` 傳送、`G.hit(G.GAME.player, dirX, dirZ, 速度)` 模擬一次撞擊。

- 改地形或路線後要檢查「地面有沒有蓋住路」：細地形、30 m 中景（`TERRAIN.mid`）、遠景三層都要比對路面高度。公路切進山壁的地方，中景曾高出路面 5 公尺，把 139 的 7.5–7.75 公里整段蓋掉（v2.2.3 修正，見 `buildBackTerrain()` 的 `under()`）。追車鏡頭在路上不一定看得出來（鑽到地面下時背面不畫），用 `window.__cam` 從上方看最清楚。
- 改共用程式後要確認其他路線的畫面沒變：新舊版各拍同樣的視角，每個視角都先設 `G.CAM.time = 50; G.REN.frame = 5000`、固定 `window.__cam`、把車子移到鏡頭後面，再用 `window.__manual = 1`、`window.__dt` 推進 10 張。這樣兩張圖應該**逐像素相同**；沒固定時間的話，樹葉、葉影和鏡頭震動會造成假的差異。
- 新增路旁建物後要檢查有沒有伸進車道：走訪 `MB` 的三角形，取樣點到最近中心線的距離不可小於路寬（牌樓、門架這類跨過路面的要高於 4.2 公尺）。髮夾彎的上下層很近，要和**每一段**路比，不能只比自己那一段。

## 已知限制

- 賽道是實際路線的等比例縮小版（墾丁 1／1.9、139 1／3.35、大鵬灣 1／1.5；合歡山是 1：1，沒有縮小）；太急的彎有放寬，路寬為遊戲需要而加寬。建物與樹木是依當地特徵生成，不是逐棟對照。
- 鵬灣跨海大橋固定不開啟（實際上會定時開橋）。
- 遠端玩家之間的碰撞只在本地端做推擠，不是權威式判定。

## v1.5.0 車款／方向盤／輕碰
- 車款：`src/js/12_car.js` 的 `CAR_MODELS`（6 款原創房車）。每款有車室位置（cabF/roofF/roofR/cabR）、`wing`、`opt`、造型細節 `dsg`（見「車輛外觀」）與 `phys`（pow 動力、grip 抓地、drag 風阻、stab 穩定、trac 驅動牽引上限、ev 電動）。新增車款＝在陣列加一筆，選單與展示間自動生成。
- 資安（v1.8，詳見 `SECURITY.md`）：`worker/index.js` 與 `server.js` 共用同一套防護——WebSocket／`/api/*` 同源檢查（`Origin`／`Sec-Fetch-Site`）、單則訊息 ≤ 4 KB、每條連線 50 則／秒（連發 90）、轉送前所有數值經 `num()`／`int()` 夾範圍、名稱用 `cleanName()`（以字元編碼過濾，檔案裡不要放不可見字元或 ` ` 之類——曾因此語法錯誤）、單一 IP ≤ 24 人與請求頻率桶（429）、連線 10 秒內沒加入房間就斷線。`Lobby` 的預約 `pend` 是 `{t, ip}`，`Room` 回報帶 `ips`。前端把收到的資料當不可信（`netApply`／`room`／`load` 都驗證）。`build.js` 會算內嵌腳本的 sha256 寫進 CSP（頁面 meta＋`public/_headers`）；**新增外部資源（字型、腳本、API）要同步改 `build.js` 的 CSP**，否則會被擋。本機 `server.js` 已修正 `GET /%` 會當機的問題。
- 手機／平板（v1.8）：viewport 已鎖縮放；`body{position:fixed}`＋`100dvh`（網址列伸縮不跳動）、`overscroll-behavior:none`、輸入欄位 16px（防 iPhone 自動放大）；觸控裝置選單有「全螢幕」按鈕（`#bFull`，iPhone 改顯示「加入主畫面」說明）；比賽中用 Screen Wake Lock 防螢幕休眠（`keepAwake()`）；直式窄螢幕把車況／時速（`#h-dash`）挪到按鈕下方、選單頂端顯示橫放提示。觸控操作：左半邊滑動轉向、右側踏板（預設自動油門）。
- 方向盤：`src/js/13_game.js` 的 `STEER`（靈敏／中等／穩重：rate 轉向速度、dmax 最大角、exp 輸入曲線、px 觸控拖曳距離）。設定存在 localStorage `r139_steer`。
- 車與車碰撞（`collideCars`，v1.5.2；v1.6 修改）：前後方向「直接撞」（橫向偏移 < 1.2 m）速度差 > 4.5 m/s 立刻計次；只擦到車角需速度差 > 9 m/s。側面擦碰（並排、超車）只推開，**要連續磨擦 2 秒才算一次**（見下一條）。
- 側邊擦撞（v1.6）：貼著護欄、或和對手車並排磨擦，要**連續 2 秒**（`SCRAPE_SEC`）才算一次撞擊，繼續磨擦每滿 2 秒再算一次；中途離開超過 0.35 秒就重新計時（`c.scrapeT`／`scrapeGap`、`p.carScrapeT`／`carScrapeGap`，0.35 秒內的空檔仍累計時間）。重撞護欄（法向速度 > 2.2 m/s）、正面追撞或被後車撞上仍然立刻算。
- 煞車（v1.6）：`stepPlayer` 的 `braking` 分支——煞車力要求約 2 g、由輪胎抓地上限決定實際減速（`BITE` 1.17）；煞車力依前後軸荷重分配並多偏向前輪 0.09（高速全力煞車車尾才不會甩）；煞車不受驅動牽引上限限制；煞車時橫向抓地保留前 0.22／後 0.55（`latFloorF`／`latFloorR`）。實測時速 100 公里煞車距離 33.9→25.6 m、144 公里 70→51.9 m；200 公里全力煞車偏航約 9°（舊版 10.7°）。
- 連線對戰顯示（v1.6）：`updateNameTags()`（99_main 每幀在 `renderFrame` 後呼叫）把對手車（含電腦車，附「電腦」小字）投影到螢幕上方顯示「名次＋姓名」，距離 > 170 m 隱藏；`updateRank()`（約 0.2 秒更新）畫左側即時排名榜，名次變動時列會滑動換位。完賽或到達終點者排前面，其餘依 `c.s`。只在 `GAME.online && GAME.mode==='race'` 顯示（`body.rank-on`）。
- 名牌排列（v2.2.1）：名牌高度和鏡頭差不多，車子前後重疊時會全部擠在同一條水平線上。`updateNameTags()` 由近到遠依序擺，近的留在原位，碰到的往上疊一層；讓開是立刻的，落下要先等 0.5 秒，遠近順序也有緩衝，才不會忽上忽下。會避開紅綠燈、路牌與左側排名榜。版面尺寸只在 `TAGS.W`、`RANK.rh` 被清成 0 時才量（`#tags` 的 `ResizeObserver`），**不要每幀讀 `offsetWidth` 之類**，會逼瀏覽器提前重排。`#tags` 必須排在所有 `.hud` 之前而且是 `z-index:0`，名牌的前後順序才不會蓋到儀表和成績視窗。
- 撞護欄計次時呼叫 `steerHint()` 提醒「輕點左右」（前 3 次每次，之後間隔 25 秒）。
- 預設時段改為「晴日」`day`（`GAME.tod`、`99_main.js` 的 `setTimeOfDay`、`#sTod` 按鈕、`server.js` 預設值）。
- 預設賽道（v1.7）：每次開啟都從**墾丁**開始（不再讀 localStorage 的上次路線）。連線對戰：房主沒選賽道＝墾丁——切到「線上對戰」時若這次還沒選過賽道（`NET.routeChosen`），會自動載入墾丁；房主選賽道會送 `{t:'route'}` 給伺服器，`Room.route`（預設 `'kenting'`）記住並通知全房（`room`／`route` 訊息帶 `route`），開賽與滿 8 人自動出發都用它；非房主按賽道按鈕會被擋（「只有房主可以選擇賽道」），開賽時才跟著房主載入。
- 八卦山 139 全長維持約 9.4 km（使用者要求比早期的 12 km 短）；改比例時不要讓它變長。
- 文字方向（v1.7）：路牌／建築／橫幅／路面噴字的貼圖組（`TEX.prop`、`TEX.decal`）上傳時要上下翻轉（`texArray(..., { flipV: true })`，用 `canvasPixels()`），因為模型 UV 都以「v=1 在畫布頂端」寫成；先前直接上傳畫布，所以牌樓匾額、路牌、橫幅、店招、路面「慢」「40」全是倒的，里程牌還取到錯的格子（2K 顯示成 18K）。新增使用 `TEX.prop`／`TEX.decal` 的 UV 時沿用「v=1 在上」。`TEX.ground`、`TEX.leaf`、車牌貼圖不翻轉。
- 墾丁路線不放路人（`ROUTE.key !== 'kenting'` 才放，包含街道和起終點觀眾），停放的機車保留。
- 方向盤手感（v1.5.1）：`STEER` 多了 `kb`（鍵盤輸入爬升速度）；鍵盤輸入在 `readInput` 內漸進爬升（高速更慢）並套 1.35 次方曲線；`stepPlayer` 的最低轉角隨車速遞減、反打回正倍率 1.6。
- 街景（v1.5.1）：`11_props.js` 的 `person()` 路人、`scooter()` 機車、`windowExtras()` 立體鐵窗與冷氣機。
- 展示間：選車後 `startShowroom(model)`，車開到定位停下後 `showCarCard()` 跳出介紹卡（#carCard）。

## 愛心兩顆／被追撞不減速
- planHazards：每個地點兩顆愛心，擺法 中+左／中+右／左+右（由位置決定，各玩家一致），d=±3.0，吃取半徑 s 2.6、d 1.6。
- collideCars：玩家被後車追撞（sg<0）時不減速，只有後車被推慢；撞擊仍會登記。

## v2.0 重製（2026-12）：真實路形、車輛外觀、甩尾

### 真實地理
- 路形、海岸線、沙灘、魚塭來自 OpenStreetMap，高程來自 Terrain Tiles；資料內嵌在 `09_geo.js`。**選單最下方與 README 的「© OpenStreetMap contributors」標示不可拿掉**（ODbL 授權要求）。
- `14_routes.js` 只描述「沿線是什麼」。`zones[]` 除了 `w`／`row`／`mix`，還有：`rail: [左, 右]` 護欄型式、`lamps` 路燈間距與 `lampSide`、`stalls` 攤販密度、`town`／`circuit`／`wet`／`grassy`／`steep`／`rocks`。
- 護欄型式：0 無、1 鋼板、2 混凝土矮牆、3 路緣石、4 路口紅白護欄、5 咾咕石矮牆（墾丁）、6 橋梁護欄、7 賽車場護欄與輪胎牆、8 仿木欄杆（龍磐）。
- 路線層級的外觀欄位：`water`（`deep`／`shallow` 顏色、`wave` 浪、`open` 外海界線——只有外海側有浪花，潟湖與魚塭平靜）、`silver` 芒草密度、`bare` 裸土坡度、`sandTop` 沙灘高度、`sandAt()`、`landOverride()`、`demFix()`（目前用來補回大尖石山的岩峰）、`fog`。
- 水要維持藍色系（使用者要求）；墾丁不放路人；預設墾丁、晴日。

### 合歡山 台14甲（v2.3）
- 路線設定多了幾個欄位，其他路線都沒有：`alpine: { tree }` 高山模式與森林界線（公尺）、`cloud: { y, amp }` 雲海頂面高度與起伏、`air: [y, k]` 霧氣沉在哪個高度、`vista: [[s0, s1, d]]` 地標前面不種樹的範圍（正＝左側）、`kerb(s, 側)` 停車場出入口改用黃色緣石。地形、植被、著色器裡的高山分支都由 `ROUTE.alpine`／`uStyle.y` 控制。
- 高度：`GEO.cur.alt0` 是遊戲高度 0 對應的海拔（2880 公尺），顯示海拔用 `realAlt(s)`。垂直 1：1，格網高度用 16 位元存，超出範圍會溢位，所以要先扣掉基準。
- 森林與碎石坡：`maskAt()` 讀 OpenStreetMap 的範圍，`alpineAt(x, z, h)` 再依海拔補上地圖沒標的部分。
- 高山的貼圖與樹種由 `alpineAssets()` 在第一次選到時才製作（桌機約 0.15 秒），不拖慢開場。貼圖陣列的空位由 `texArray(…, { extra: n })` 預留；新增圖層、樹種一律接在最後面，中間插入會讓其他路線的編號錯位。
- 其他路線的景物位置取決於亂數呼叫的次數與順序：共用的配置程式裡，**高山專用的 `R()` 只能放在高山分支內**。
- 冷杉的枝條從根部就長出來：`addTree()` 在高山路線會把靠路太近的樹往外移（樹冠半徑 `C`），枝條不伸過護欄。
- 岩壁 `rockwall` 沿道路逐點算法線、貼圖座標與明暗，岩層才會連續；立石與木牌用 `faceCar()` 往來車方向轉約 35 度，開車時才讀得到。
- 昆陽、克難關、小風口等地標的位置取自地圖（`poiSD()`）；建築外形參考照片簡化。路牌只寫查得到的真實地名，不要自己取名；里程由路線長度換算，和公路局的里程樁略有出入。
- 遠景與雲海的網格切成小塊（`tileMesh()`／`drawTiles()`），只畫看得見的部分；觸控裝置用較粗的網格。

### 車輛外觀
- 車身是 `carSurface()` 的連續曲面，再挖出燈組、水箱罩、進氣口、輪拱；每款造型全在 `dsg`：`wid` 寬、`zw` 軸距、`flare` 輪拱外擴、`roof`／`top`／`deck` 輪廓線、`gr`／`lw`／`ik` 水箱罩與進氣口、`hl`／`proj`／`drl`／`ind` 頭燈、`tl`／`ts` 尾燈、`ex`／`pipes` 排氣、`whl` 輪圈樣式、`rail` 車側腰線。
- `CAR_FS(part)` 編成三個程式：`car` 車身、`carkit` 零件／輪子／車室／車主、`carglass` 車窗／燈殼／輪圈動態模糊。車窗在透明階段由 `drawCarsGlass()` 畫，看得到車內。
- `carLod(c)` 依距離切換：3 十公尺內（車身約 2.7 萬面）、2 近車（1 萬面，看得進車內）、1 中距離（3 千面，不透明玻璃）、0 遠車。車內視角用 `buildCarCabin(false)`（數位儀表、後照鏡）。
- `drawCarList()` 先畫完全部車身、再畫全部零件，只切換一次著色器；四個輪子、全部車底陰影用 `uInst`／`uMulti` 一次畫多份；影子用 `carShadowMesh()` 合成的單一網格。愛心與拋錨車主也用 `carkit`，所以就算畫面裡沒有車，`drawCars()` 仍要綁好車牌、塗裝貼圖。

### 甩尾過彎
- 想法：行車路線仍由方向盤決定，車身另外帶一個「側滑角」，由臨界阻尼彈簧帶動，入彎滑出、彎中維持、出彎收正都是一條平滑曲線。全部在 `driftStep()`，狀態在車上：`drift` 強度、`dd` 方向、`dg`／`dgv` 目標側滑角與變化率、`dw` 接手比例。
- 觸發：前方 20 m 內彎度夠（`cornerAhead`）＋車速夠＋方向盤打得夠多；直線上閃車不會觸發。空白鍵手煞車可以主動甩。不踩煞車的目標側滑角約 7°–22°。
- 煞車甩尾（v2.2，使用者要求要明顯）：彎前（30 m 內）踩煞車＋打方向，`c.bd`（0–1）升起，車尾約 0.5 秒甩到 10° 以上、急彎 20°–35°；`c.bd` 在彎中慢慢退，所以放開煞車補油仍維持側滑，出彎才收正。反打方向是用來控制角度（`c.dh`），不會讓甩尾突然中斷。直線煞車完全不受影響。
- 甩尾時引擎與煞車的力量都算在「行進方向」上，不是車頭方向——車頭朝彎內，若沿車頭煞車會把車往外推，護欄撞擊會暴增。輔助開啟時 `DRIFT.guide` 讓路線貼著彎道。
- 可調參數 `DRIFT`：`spring` 側滑角反應快慢、`hold` 貼住目標的力道、`yaw` 偏航反應、`path` 過彎路線的緊度、`keep` 側滑時的速度損失（越小越保速）、`brake` 煞車甩尾多加的角度（弧度）、`kick` 煞車甩尾時的反應速度、`guide` 煞車甩尾時沿彎道走的輔助比例。改完要比對新舊版撞護欄次數，每條路線都要跑。
- 路緣輔助（`GAME.aid` 開啟時）：照目前走向 0.7 秒後會衝出路面，才輕輕往路內帶，最多 3.4 m/s²。
- `c.sv` 是畫面上前輪的角度（甩尾時反打），連線時送出的也是它；對手車的側滑 `c.sl` 只是外觀，不影響速度。
- 傳送、復位、翻車、打轉後要呼叫 `driftReset(c)`。
- `c.lock`（0–1，剛踩煞車最強，之後約 0.4）與 `c.bt`（煞車秒數）：煞車聲、四輪胎煙、煞車胎痕都看它；開在草地上為 0。
- 側滑時有輪胎白煙（`fxSpawn` 的 `dark` = 2，`c.puff` 越大越濃）與胎痕（`SKID`，四輪都會留，最多 5000 段，舊的淡出）。
- 車身俯仰、側傾另存 `c.bp`／`c.br`，`sendWheels` 會扣掉它們，輪胎才會貼著路面；煞車時車頭往下沉。

### 鏡頭
- 追尾鏡頭在甩尾時跟著行進方向，不跟車頭；`CS.slide` 讓鏡頭稍微拉遠、升高、傾斜，視野略放大。車內視角的方向盤最多只轉約 45°，再多駕駛的手臂會擋住路。
- 環繞鏡頭（選單、結算、環景空拍、環景巡航）會被拉回路面上方，不會鑽進路邊樹叢。選單背景的車走右車道（`c.lane`），鏡頭在左側來回擺動（`CS.sway`），車子落在選單右邊的空白處；起點是各路線的 `attractS`，不要放在緩衝車（約全長 46%）的位置上。

### 聲音與背景音樂（v2.2，煞車聲 v2.2.2）
- 訊號路徑：音效 → `AUDIO.master` → 壓縮器 → `AUDIO.out`（柔和限幅）→ 喇叭；音樂自己一條（`MUSIC.bus` → `MUSIC.lp` → `MUSIC.g` → `AUDIO.out`），不經過音效的壓縮器，才不會跟著引擎聲忽大忽小。音樂音量 `MUSIC.vol`，比引擎小約 5 dB，選單再小一半；輪胎尖叫時稍微讓開，拋錨時變悶。
- 瀏覽器要玩家先點過或按過鍵才准出聲：`AUDIO.wake(true)` 掛在點擊與按鍵上，第一次才建立 `AudioContext`。暫停、切到別的分頁呼叫 `AUDIO.sleep()` 整個停住。
- 曲子是資料：`SONGS[路線]` 寫速度、調性、段落與每件樂器的譜（一小節 16 格，寫法見檔頭），`songRender()` 依譜合成。新增路線要加一首，沒有就只是沒音樂。前奏固定兩小節；`MUSIC.begin()` 在開賽時算好時間，讓主題在綠燈亮起的瞬間進來。
- `songRender` 會被轉成文字放進 Worker 執行，**裡面不能用到外面的變數**；CSP 因此多了 `worker-src blob:`。沒有 Worker 時改在主程式每幀算一點點。算好的聲音每幀只搬一小塊進 `AudioBuffer`（`feed()`），避免畫面停頓。電腦 48 kHz、觸控裝置 32 kHz，一首約 20–35 MB，換路線時釋放。
- 開關：選單 `#sMusic`、比賽中 `#bMus`、暫停卡 `#bMus2`、鍵盤 N，都走 `MUSIC.set()`，存在 localStorage `r139_music`，預設開。M 是全部靜音。
- 輪胎與煞車聲（v2.2.2）：素材由 `FRIC` 算一次——`scrub` 胎面刮過路面、`squeal` 橡膠「黏住—滑開」、`disc` 碟盤；選單出現後 `FRIC.warm()` 分三次先算好，按下出發不用等。真車煞車主要是沒有固定音高的磨擦聲，「吱」聲時有時無、音高會飄；**不要用固定音高疊泛音**，會變成電子琴。
- 煞車聲音量在 `AUDIO.update()`：剛咬住約 −29 dBA、持續約 −35、甩尾約 −29，對照油門全開的引擎 −24、收油後 −30～−33、配樂約 −20。使用者反映過煞車聲太大，持續踩煞車時不要比引擎大聲。
- 測聲音可以把 `window.AudioContext` 換成回傳 `OfflineAudioContext` 的函式，邊推進 `G.sim(1)` 邊算，存成 WAV 看音量與頻譜。

### 畫質與流暢度（v2.1）
- 一幀的順序：陰影 → 車、建物、障礙物 → 樹木**只畫深度**（`vegDepth`）→ 地形、路 → 樹木上色（`vegColor`，只畫最前面那一片）、草叢、遠景貼片 → 海 → 天空 → 透明物 → AO（半解析度＋模糊）／光束 → 泛光 → **一次合成**（抗鋸齒＋AO＋光束與泛光＋色調）直接輸出螢幕。不用多重取樣（MSAA）：要多花三成以上時間，看起來和後製抗鋸齒幾乎一樣。
- 陰影：樹、房子、護欄的影子不會動，近處（`REN.sh[0]`）分 4 幀、遠處（`REN.sh[1]`）分 8 幀畫在備用的 `sh[2]`、`sh[3]`，畫完才交換（`renderFrame()` 裡的 `still`）；傳送、換鏡頭、換畫質時一次畫完（`REN.forceFar`）。觸控裝置沒有備用圖，近處每 4 幀、遠處每 8 幀一次畫完。車影每幀都畫：`carShadows()` 先用存下來的小塊底圖蓋掉上一幀的車影，再畫新的。
- `SCENE.shadow` 的函式收到 `(ci, part, n)`：`ci & 1` 是遠層，只畫 n 份中的第 part 份；在不在範圍內用 `shadowSees(ci, x, y, z, r)` 判斷。會動的東西放 `SCENE.moving`。不要整張複製陰影圖（內建顯示晶片要 2 毫秒以上）。樹木投影用較少葉片的 `lodS`。
- 內部解析度：畫布以完整大小建立一次（`REN.w/h`），`REN.scale` 只決定實際畫到多大範圍（`REN.vw/vh`），最後合成時放大。重建畫布會停頓約 0.1 秒，不要為了調解析度而重建。後製著色器取樣場景貼圖時要乘 `uK`。
- 預設電腦「精緻」、觸控裝置「標準」。`paceFrame()` 的目標是每秒 60 張：慢了就把 `REN.scale` 一格一格往下調（下限 `scaleMin()`：1080p 是 75%，2K、4K 最低 50%），順了再升回來。到下限仍然慢時，先換回原解析度量半秒、再降下來量半秒：沒差別（螢幕或省電模式限制張數、慢在處理器）就還原，不白白犧牲畫質；有差別而且持續低於 40 張（對戰中 30 張）約 3 秒，才降一級畫質（最低「標準」，低於 22 張才到「流暢」）。2K、4K 視窗另外會把畫布改成 1080p 大小一次（`REN.maxPx`）。開賽時回到玩家選的畫質。**「省電」只在玩家手動選時使用**（使用者要求）。
- 減少繪製次數：同一類的靜態模型放進同一個 `Arena` 大緩衝區，用 `runAdd()` 收集索引範圍、`runDraw()` 一次送出，相鄰的自動接成一次畫完。建物是 `PROPS.mesh`（主體、近看細節、遠看細節三份），路面是 `ROAD.mRoad`／`mSh`，地形是 `TERRAIN.groups`。`mkVAO()` 會把各項頂點資料交錯排成一個緩衝區；樹木的位置每幀合成一份上傳（`vegUpload()`）。
- 看不到的面不畫：`MB` 會記錄每個三角形是不是封閉實體，封閉的就剔除背面。`box()` 少給幾面會自動改成雙面；確定缺的那幾面看不到（例如貼牆的一面）才把 `faces` 加 64。離地、會從下面看到的 `cyl()` 要加底蓋（`capBot`）。車牌、貼花這類薄片要比底面高出 4～5 毫米以上，否則遠看會閃。
- 著色器裡放在 `if` 內的貼圖取樣要用 `textureLod` 或 `textureGrad`，不要用 `texture()`：Windows 上編譯器會把後者搬到 `if` 外面，等於沒省到。
- 25 個著色器程式在開機時由 `startPrograms()` 一次送出、平行編譯；`useProg()` 第一次用到才檢查錯誤，`progsReady()` 等全部編完才開始。新增程式也要放進 `startPrograms()`。
- 生成貼圖時要讀回像素的畫布用 `mkCanvas()`（已設 `willReadFrequently`）。
- 儀表文字約每秒換 20 次（`updateHUD()` 的 `HUDC.t`），進度條用 `scaleX`：每次改文字或寬度都要重排整頁。

### 開啟速度（v2.2.1）
- **中文一律用裝置內建字型**（`--txt`），只有數字字型 Saira Condensed 由 `loadNumFont()` 從網路載入，而且不擋畫面。不要再加線上中文字型：思源黑體要抓 30 個檔、1.7 MB，手機會慢好幾秒。
- 開機時的貼圖、網格、地形都是當場算的，慢的手機要十幾秒，所以熱點都寫成一次算一整列或查表：`eachPixel()`／`pixCanvas(S, rows, fn)`（rows 是 `[基頻, 層數, 種子]`，雜訊整列先算好）、`ringTab(seg)`（圓周的 cos／sin 表）、`gridSpline()`（權重快取在格網物件上）、`trackProject()`（離目前最近點太遠的路段直接跳過，靠 `buildTrack()` 算的 `TR.seg`；改路形的取樣間距時它要一起更新）。
- 修改這些函式時，**結果要和原本逐位元相同**：做法是攔截 `bufferData`、`texSubImage3D` 等上傳呼叫，比對新舊版每一份資料的雜湊。
- `build.js` 會去掉整行註解和行首縮排，所以跨行的反引號字串只能放著色器程式，不要放縮排或 `//` 開頭有意義的文字。
- 量速度要讓新舊版輪流跑同一段路來比：電腦會因溫度降頻，隔幾分鐘量的數字不能直接比。`window.__manual = 1` 時不會自動調整畫質。
