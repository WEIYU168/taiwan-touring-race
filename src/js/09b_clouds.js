// ───────────────────────── 雲海（高山路線） ─────────────────────────
// 雲海是鋪在山腰的一層網格：頂面用雜訊隆起成一朵朵的雲，逐像素讀取腳下的地面高度（CLOUD.tex），碰到山坡的地方散成薄霧。
const CLOUD = { mesh: null, tex: null, map: [0, 0, 1, 1] };
function buildClouds() {
  const C = ROUTE.cloud; CLOUD.mesh = null; if (!C) return;
  if (!PROGS.cloud) mkProg('cloud', CLOUD_VS, CLOUD_FS);
  // 地面高度圖：相對雲頂的高度
  const F = GEO.cur.far, t = 64, x0 = F.x0 + F.c * 2, z0 = F.z0 + F.c * 2, W = (F.nx - 5) * F.c, D = (F.nz - 5) * F.c, tx = Math.ceil(W / t), tz = Math.ceil(D / t), h = new Float32Array(tx * tz);
  for (let j = 0; j < tz; j++) for (let i = 0; i < tx; i++) h[j * tx + i] = clamp(demAt(x0 + (i + 0.5) * t, z0 + (j + 0.5) * t) - C.y, -400, 200);
  const T = CLOUD.tex || (CLOUD.tex = gl.createTexture());
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, T); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, tx, tz, 0, gl.RED, gl.FLOAT, h);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  CLOUD.map = [x0, z0, 1 / (tx * t), 1 / (tz * t)];
  // 網格：山體高過雲頂的地方不鋪；外圍用大格子一路鋪到天邊
  const c = REN.touch ? 136 : 92, nx = Math.floor(W / c) + 1, nz = Math.floor(D / c) + 1, id = new Int32Array(nx * nz).fill(-1), P = [], I = [];
  const at = (gx, gz) => { const i = clamp(Math.floor(gx * c / t), 0, tx - 1), j = clamp(Math.floor(gz * c / t), 0, tz - 1); return h[j * tx + i]; };
  const v = (gx, gz) => { const o = gz * nx + gx; if (id[o] < 0) { id[o] = P.length / 3; const e = Math.min(gx, gz, nx - 1 - gx, nz - 1 - gz) * c; P.push(x0 + gx * c, z0 + gz * c, smooth(0, 1500, e)); } return id[o]; };
  for (let gz = 0; gz < nz - 1; gz++) for (let gx = 0; gx < nx - 1; gx++) {
    let low = 1e9; for (let j = -1; j < 3; j++) for (let i = -1; i < 3; i++) low = Math.min(low, at(gx + i, gz + j)); if (low > C.amp + 25) continue;
    const a = v(gx, gz), b = v(gx, gz + 1), d = v(gx + 1, gz + 1), e = v(gx + 1, gz); I.push(a, b, d, a, d, e);
  }
  const X1 = x0 + (nx - 1) * c, Z1 = z0 + (nz - 1) * c, xs = [x0 - 45000, x0 - 14000, x0 - 4000, x0 + 60, X1 - 60, X1 + 4000, X1 + 14000, X1 + 45000], zs = [z0 - 45000, z0 - 14000, z0 - 4000, z0 + 60, Z1 - 60, Z1 + 4000, Z1 + 14000, Z1 + 45000], b0 = P.length / 3;
  for (const z of zs) for (const x of xs) P.push(x, z, -1);
  for (let j = 0; j < 7; j++) for (let i = 0; i < 7; i++) { if (i === 3 && j === 3) continue; const a = b0 + j * 8 + i; I.push(a, a + 8, a + 9, a, a + 9, a + 1); }
  const M = tileMesh(new Uint32Array(I), 2400, i => [P[i * 3], C.y, P[i * 3 + 1]], C.amp * 1.5);
  CLOUD.mesh = mkVAO([{ loc: 0, data: new Float32Array(P), size: 3 }], M.idx); CLOUD.mesh.tiles = M.tiles;
}
// 雲頂的起伏：大片的高低，加上一朵朵圓頂、谷底收尖的雲
const CLOUD_H = `
uniform vec4 uC; // 雲頂高度、起伏、時間
float puff(float n){ return 1. - abs(n*2. - 1.)*1.25; }
float hBig(vec2 p){ vec2 q = p + uC.z*vec2(3.1, 1.3); return (textureLod(uNoise, q/9100., 1.).r - .5)*1.5 + puff(textureLod(uNoise, q/4300. + .37, 2.).r)*.62; }
float hMid(vec2 p){ vec2 q = p + uC.z*vec2(2.2, 2.4); return puff(textureLod(uNoise, q/3100. + .71, 1.).g)*.34; }`;
const CLOUD_VS = GLSL_HEAD + 'uniform sampler2D uNoise;' + CLOUD_H + `
layout(location=0) in vec3 aPos; out vec3 vW; out float vH;
void main(){ float h = 0.; if(aPos.z > 0.) h = (hBig(aPos.xy) + hMid(aPos.xy))*aPos.z;
  vH = h; vW = vec3(aPos.x, uC.x + h*uC.y - (aPos.z < 0. ? 3. : 0.), aPos.y); gl_Position = uViewProj * vec4(vW, 1.); }`;
const CLOUD_FS = GLSL_HEAD + GLSL_LIGHT + CLOUD_H + `
uniform sampler2D uTex0; uniform vec4 uMap;
in vec3 vW; in float vH; out vec4 oCol;
float fine(vec2 p){ vec2 q = p + uC.z*vec2(1.6, 2.9); return puff(texture(uNoise, q/1270. + .13).g)*.16 + puff(texture(uNoise, q/610. + .53).b)*.085 + texture(uNoise, q/190.).a*.03; }
void main(){
  vec2 p = vW.xz; vec3 V = uCam.xyz - vW; float dist = length(V); V /= dist;
  float e = mix(26., 90., smoothstep(1500., 9000., dist)), K = uC.y*1.15/e;
  float h0 = hBig(p) + hMid(p) + fine(p);
  vec2 g = vec2(hBig(p + vec2(e,0.)) + hMid(p + vec2(e,0.)) + fine(p + vec2(e,0.)), hBig(p + vec2(0.,e)) + hMid(p + vec2(0.,e)) + fine(p + vec2(0.,e))) - h0;
  vec3 n = normalize(vec3(-g.x*K, 1., -g.y*K));
  vec3 L = normalize(vec3(uSun.x, max(uSun.y, .12)*.55, uSun.z)); // 光壓低一些，雲朵的明暗面才分明
  float ndl = dot(n, L), mu = dot(-V, uSun.xyz);
  float lit = smoothstep(-.15, .95, ndl), cre = smoothstep(.05, 1.25, h0); // cre：雲朵頂端亮、縫隙暗
  vec3 c = uSunCol.rgb*(.012 + .235*lit*mix(.45, 1.05, cre)) + uAmbSky.rgb*mix(.5, .85, cre)*vec3(.92, .98, 1.08);
  c += uSunCol.rgb*pow(max(mu, 0.), 6.)*.16*(1. - .5*cre); // 迎著太陽看，雲緣透亮
  vec2 uv = (p - uMap.xy)*uMap.zw, b = min(uv, 1. - uv); float a = 1.;
  if(min(b.x, b.y) > 0.){ float d = vW.y - uC.x - texture(uTex0, uv).r; d += (texture(uNoise, p/430. + uC.z*.004).r - .5)*70. + (texture(uNoise, p/97. + uC.z*.008).g - .5)*26.; a = smoothstep(-6., 52., d); }
  c = mix(c, fogColor(-V), smoothstep(14000., 30000., dist));
  oCol = vec4(fogged(c, vW), a);
}`;
function drawClouds() {
  const C = ROUTE.cloud, M = CLOUD.mesh; if (!C || !M) return;
  const P = useProg(PROGS.cloud); bindTex(0, CLOUD.tex);
  gl.uniform4f(P.u('uC'), C.y, C.amp, CAM.time, 0); gl.uniform4fv(P.u('uMap'), CLOUD.map);
  gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
  drawTiles(M);
  gl.disable(gl.BLEND);
}
