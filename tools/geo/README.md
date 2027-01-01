# 真實地形資料的產生方式

`src/js/09_geo.js` 是自動產生的檔案，內容是四條路線的真實路形、路面高程、地勢格網、海岸線、沙灘、森林與碎石坡範圍，以及景點位置。平常改遊戲不需要動它；只有要換路線、改比例或加路線時才要重跑這裡的程式。

## 資料來源與授權

| 內容 | 來源 | 授權／標示 |
|---|---|---|
| 道路、海岸線、沙灘、魚塭、森林與碎石坡、景點座標 | [OpenStreetMap](https://www.openstreetmap.org/copyright) | ODbL，須標示「© OpenStreetMap contributors」（遊戲選單最下方與 README 都有，請保留） |
| 高程與海底深度 | [Terrain Tiles](https://registry.opendata.aws/terrain-tiles/)（Mapzen，AWS Open Data） | SRTM、GMTED2010 由 U.S. Geological Survey 提供；ETOPO1 由 U.S. National Oceanic and Atmospheric Administration 提供 |

## 步驟

需要 Python 3（`numpy`、`Pillow`）與 Node.js。在一個暫存資料夾裡做，不要把下載的原始資料放進專案。

1. 把 `gen.py`、`paths.py`、`tiles.py`、`hehuan.py`、`mkgeo.mjs` 複製到暫存資料夾。
2. 用 Overpass API（`https://overpass-api.de/api/interpreter`）下載四個檔案，查詢如下：

   `kt.json`（墾丁）
   ```
   [out:json][timeout:90];(way["highway"]["ref"~"26"](21.88,120.72,22.02,120.90);way["natural"="coastline"](21.86,120.68,22.05,120.92);way["natural"="beach"](21.88,120.72,22.02,120.90);node["natural"="peak"](21.90,120.70,22.05,120.90);nwr["man_made"="lighthouse"](21.88,120.72,22.02,120.90);nwr["name"~"船帆石|風吹砂|龍磐|砂島|墾丁大街|南灣"](21.88,120.72,22.02,120.90););out geom;
   ```
   `r139.json`（八卦山 139）
   ```
   [out:json][timeout:90];(way["highway"]["ref"~"139"](23.78,120.52,24.12,120.72);nwr["name"~"受天宮|大佛|天空之橋|鳳山寺"](23.78,120.52,24.12,120.72););out geom;
   ```
   `dp.json`（大鵬灣）
   ```
   [out:json][timeout:90];(way["highway"~"primary|secondary|tertiary|unclassified|trunk|residential|raceway|service"](22.42,120.43,22.48,120.51);way["natural"~"coastline|water"](22.40,120.40,22.50,120.54);relation["natural"="water"](22.42,120.42,22.49,120.52););out geom;
   ```
   `hehuan.json`（合歡山 台14甲，約 2.7 MB）
   ```
   [out:json][timeout:90];(way["highway"]["ref"~"14甲"](23.99,121.10,24.22,121.36);way["highway"~"trunk|primary|secondary|tertiary|unclassified|service|track"](24.02,121.12,24.20,121.33);node["natural"="peak"](24.02,121.10,24.24,121.38);nwr["name"~"武嶺|昆陽|鳶峰|翠峰|松雪樓|滑雪山莊|小風口|大禹嶺|克難關|清境|青青草原|合歡|梅峰|石門山|小瑞士|霧社|霧社|紙箱王|國民賓館"](24.00,121.10,24.22,121.36);way["natural"~"wood|grassland|scrub|bare_rock|scree|heath"](24.03,121.12,24.20,121.33);way["landuse"](24.03,121.12,24.20,121.33);way["building"](24.10,121.20,24.20,121.33););out geom tags;
   ```
3. `python tiles.py`：下載高程圖磚到 `t/`。
4. `python gen.py kenting`、`python gen.py r139`、`python gen.py dapeng`、`python gen.py hehuan`：各產生一個 `geo_*.json` 與預覽圖 `prev_*.png`，並印出每個景點對應的 `s`、`d`。
5. `node mkgeo.mjs . <專案>/src/js/09_geo.js`，再回專案執行 `node build.js`。

## gen.py 做了什麼

- `C[...]`：每條路線的原點、水平比例 `hs`、垂直比例 `vs`、最小彎道半徑 `minR`、格網大小 `cell`。目前墾丁 1／1.9（垂直 3／4）、139 1／3.35（垂直 1／2）、大鵬灣 1／1.5（垂直 1：1）、合歡山 1：1（垂直也是 1：1，高度先扣掉 2880 公尺）。
- 依指定的經過點在道路網上找最短路徑，等比例縮小，只在彎道半徑小於 `minR` 的地方平滑，起跑的 170 公尺拉直。
- 路面高程取自地形並限制坡度；大鵬灣的跨海大橋另外疊上拱起的橋面。
- 海岸線以「離岸距離」換算成岸邊坡度與水深；大鵬灣再挖出潟湖與魚塭、留下堤岸。
- 合歡山的經過點、髮夾彎放寬方式、森林與碎石坡範圍在 `hehuan.py`；真實髮夾彎的迴轉半徑只有 12～25 公尺，這裡放寬到約 40 公尺，上下兩層路隔開 80 公尺以上。
- 格網以「預測殘差 → deflate → base64」壓縮，由 `src/js/09_geo_lib.js` 解開。

改了比例或經過點之後，`14_routes.js` 裡寫死的 `s` 位置（分段、土地利用、地標、路牌）要跟著第 4 步印出的景點位置調整。
