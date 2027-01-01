import fs from 'fs'; const [,, dir, out] = process.argv; const o = {};
for (const k of ['kenting', 'r139', 'dapeng', 'hehuan']) o[k] = JSON.parse(fs.readFileSync(dir + '/geo_' + k + '.json', 'utf8'));
const body = Object.entries(o).map(([k, j]) => '  ' + k + ': ' + JSON.stringify(j)).join(',\n');
fs.writeFileSync(out, `// ───────────────────────── 真實地理資料（自動產生，勿手改；來源與做法見 tools/geo/README.md） ─────────────────────────
// 路形、海岸線、沙灘、魚塭：© OpenStreetMap contributors（ODbL）；高程：Terrain Tiles（Mapzen／AWS Open Data，含 SRTM 等）
// px,pz：路線控制點（每 10 m）；y：路面高程；h：細格網高度；fh：遠景高度；b：沙灘範圍；w：樹林範圍；r：碎石坡範圍；alt0：遊戲高度 0 的海拔；poi：真實景點換算到遊戲座標
const GEO_SRC = {
${body}
};
`);
