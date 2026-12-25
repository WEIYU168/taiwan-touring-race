// ───────────────────────── 海面與潟湖 ─────────────────────────
// 水面是獨立的一層：逐像素讀取水深（SEA.tex），所以淺灘→深海的顏色、透明度、岸邊浪花都跟著真實海底地形走。
const SEA = { vao: null, tex: null, map: [0, 0, 1, 1] };
function buildSeaMap() {
  if (!ROUTE.water) return;
  const nx = TG.nx, nz = TG.nz, d = new Float32Array(nx * nz);
  for (let i = 0; i < d.length; i++) d[i] = clamp(TG.H[i], -60, 60);
  const t = SEA.tex || (SEA.tex = gl.createTexture());
  gl.activeTexture(gl.TEXTURE0); gl.bindTexture(gl.TEXTURE_2D, t); gl.pixelStorei(gl.UNPACK_ALIGNMENT, 4);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.R16F, nx, nz, 0, gl.RED, gl.FLOAT, d);
  for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
  SEA.map = [TG.x0 - TG.cell / 2, TG.z0 - TG.cell / 2, 1 / (nx * TG.cell), 1 / (nz * TG.cell)];
}
const SEA_VS = GLSL_HEAD + `
layout(location=0) in vec2 aPos; uniform vec4 uSea; out vec3 vW;
void main(){ vW = vec3(uCam.x + aPos.x, uSea.x, uCam.z + aPos.y); gl_Position = uViewProj * vec4(vW, 1.); }`;
const SEA_FS = GLSL_HEAD + GLSL_LIGHT + `
uniform sampler2D uTex0; uniform vec4 uMap, uDeep, uShal; uniform vec4 uSeaP; // 浪高, 白浪, 透明度, 礁岩斑塊
uniform vec3 uOpen; // 外海分界線（法線 x、z 與位移）：線外有浪花，線內是潟湖與魚塭的靜水
in vec3 vW; out vec4 oCol;
vec2 wv(vec2 p, float t, vec2 d, float s, float sp){ return texture(uNoise, p/s + d*t*sp).rg - .5; }
void main(){
  vec2 p = vW.xz; float t = uCam.w;
  vec2 uv = (p - uMap.xy)*uMap.zw; vec2 e = min(uv, 1. - uv); float in0 = smoothstep(0., .02, min(e.x, e.y));
  float h = texture(uTex0, clamp(uv, 0., 1.)).r, dep = mix(40., uSea_(h), in0);
  if(dep < -.12) discard;
  vec3 V = uCam.xyz - vW; float dist = length(V); V /= dist;
  // 風浪：三層不同方向與尺度的法線，遠處收斂成細碎反光
  vec2 pw = p + 34.*vec2(sin(p.y*.0037 + 1.3) + .55*sin(p.y*.0088 + p.x*.0021), sin(p.x*.0031 + 4.) + .55*sin(p.x*.0079 - p.y*.0026)); // 緩和的座標扭曲：看不出貼圖格紋
  float lk = smoothstep(90., 700., dist);
  vec2 g = wv(pw, t, vec2(.8,.6), 47., .020)*(1. - lk*.75) + wv(pw*mat2(.8,.6,-.6,.8), t, vec2(-.5,.85), 17., .045)*.8*(1. - lk) + wv(p, t, vec2(.2,-1.), 5.3, .11)*.55*(1. - lk);
  g += (wv(pw*mat2(.28,.96,-.96,.28), t, vec2(.3,.5), 223., .006)*.9 + wv(pw, t, vec2(-.4,.5), 531., .003)*.7)*lk; // 遠處改用長浪與風帶
  g += wv(p*mat2(.6,-.8,.8,.6), t, vec2(1.,.1), 1.9, .3)*.4*(1. - smoothstep(20., 160., dist));
  float ex = smoothstep(-40., 40., dot(p, uOpen.xy) - uOpen.z), amp = uSeaP.x*(.35 + .65*smoothstep(0., 3., dep))*mix(.6, 1., ex);
  vec3 n = normalize(vec3(g.x*amp, 1., g.y*amp)); n = normalize(mix(n, vec3(0.,1.,0.), smoothstep(30., 900., dist)*.62 + smoothstep(900., 5000., dist)*.2));
  float ndv = clamp(dot(n, V), 0., 1.), sig = mix(.07, .21, smoothstep(15., 800., dist)), F = .02 + .98*pow(1. - ndv, 5.*exp(-2.69*sig))/(1. + 22.7*pow(sig, 1.5)); // 波面粗糙度下的平均反射率
  // 水體顏色：依水深吸收，沙底→青綠→寶藍；海底礁岩呈深色斑塊
  float ld = max(dep, 0.)/max(.35, V.y*.8 + .2);
  vec3 T = exp(-ld*vec3(.62, .13, .085)*uSeaP.z);
  float rf = smoothstep(.5, .66, texture(uNoise, p/83.).r*.6 + texture(uNoise, p/23.).g*.4)*uSeaP.w;
  vec3 bot = mix(vec3(.62,.55,.42), vec3(.1,.1,.07), rf) * (.85 + .3*texture(uNoise, p/3.7 + g*.2).b);
  float dk = 1. - exp(-max(dep, 0.)/uShal.w);
  vec3 sca = mix(uShal.rgb, uDeep.rgb, dk); sca = mix(sca, uDeep.rgb*vec3(.85,.92,1.05), smoothstep(300., 4000., dist)*.6);
  sca *= mix(1., .8 + .45*texture(uNoise, pw/900.).b, smoothstep(2., 12., dep)); // 風帶明暗
  float sh = shadowAt(vW, vec3(0.,1.,0.));
  vec3 E = uSunCol.rgb*max(uSun.y, .05)*mix(.35, 1., sh) + uAmbSky.rgb;
  vec3 body = bot*T*E*.72 + sca*(1. - T)*E;
  body += uShal.rgb*vec3(.5,1.,.8)*uSunCol.rgb*sh*max(0., g.x*uSun.x + g.y*uSun.z + .12)*amp*.22*(1. - T.b)*.6; // 浪峰透光
  vec3 R = reflect(-V, n); R.y = abs(R.y) + .015; vec3 sky = skyAt(normalize(R));
  vec3 H = normalize(uSun.xyz + V); float rough = mix(.10, .24, smoothstep(40., 2500., dist));
  float gl = ggx(max(dot(n, H), 0.), rough) * (.02 + .98*fres5(dot(H, V))) * .25;
  // 近處細碎的陽光閃爍
  float sp = texture(uNoise, p/2.3 + vec2(t*.21, -t*.17)).r*texture(uNoise, p/1.3 - vec2(t*.13, t*.23)).g, sq = texture(uNoise, p*mat2(.8,.6,-.6,.8)/.62 + g*.35 + vec2(t*.31, t*.19)).r*texture(uNoise, p/.41 - vec2(t*.23, -t*.37)).g;
  sp = mix(smoothstep(.46, .62, sq)*.8, smoothstep(.42, .55, sp), smoothstep(18., 70., dist)); // 近處用更細的碎光，遠處用較大的
  gl += sp*pow(max(dot(reflect(-V, vec3(0.,1.,0.)), normalize(uSun.xyz*vec3(1.,.8,1.))), 0.), 14.)*.35*(1. - smoothstep(200., 1500., dist));
  vec3 c = mix(body, sky, F) + min(uSunCol.rgb*gl*sh, vec3(14.));
  // 岸邊碎浪：往岸上推進的浪線＋拍岸泡沫；外海疏落白浪
  float nz = texture(uNoise, p/9. + vec2(t*.02, 0.)).r, nz2 = texture(uNoise, p/2.7 - vec2(0., t*.05)).g, near = 1. - smoothstep(250., 1400., dist);
  float ph = dep*2.1/(uSeaP.y + .4) + t*.55 + (texture(uNoise, p/57.).g - .5)*5.;
  float crest = pow(max(0., sin(ph)), 9.) * smoothstep(2.6*uSeaP.y + .1, .35, dep) * smoothstep(-.05, .2, dep);
  float swash = smoothstep(.34 + .22*sin(t*.55 + nz*6.), .0, dep);
  float foam = clamp(crest*smoothstep(.28, .62, nz*.5 + nz2*.6)*1.35 + swash*smoothstep(.25, .7, nz2 + swash*.35), 0., 1.)*min(1., uSeaP.y*1.6);
  float cap = smoothstep(.71, .8, texture(uNoise, pw/31. + vec2(t*.013, t*.009)).r*.5 + texture(uNoise, p/6.1 + vec2(t*.05, t*.02)).g*.36 + texture(uNoise, pw/190.).a*.2) * smoothstep(3., 9., dep) * uSeaP.y * .75;
  foam = max(foam*mix(.55, 1., near), cap*near)*ex;
  c = mix(c, vec3(.82,.86,.88)*(uSunCol.rgb*max(uSun.y, .1)*.75*mix(.4, 1., sh) + uAmbSky.rgb), foam*.92);
  oCol = vec4(fogged(c, vW), max(smoothstep(-.12, .3, dep), foam));
}`.replace('uSea_(h)', '(uSeaLv - h)').replace('uniform vec4 uMap', 'uniform float uSeaLv; uniform vec4 uMap');
function initSea() {
  const seg = 72, rad = [0, 12, 30, 60, 110, 200, 360, 650, 1200, 2200, 4200, 8000, 15000, 30000], P = [0, 0], I = [];
  for (let r = 1; r < rad.length; r++) for (let k = 0; k < seg; k++) { const a = k / seg * TAU; P.push(Math.cos(a) * rad[r], Math.sin(a) * rad[r]); }
  for (let k = 0; k < seg; k++) I.push(0, 1 + (k + 1) % seg, 1 + k);
  for (let r = 0; r < rad.length - 2; r++) for (let k = 0; k < seg; k++) { const a = 1 + r * seg + k, b = 1 + r * seg + (k + 1) % seg; I.push(a, b, b + seg, a, b + seg, a + seg); }
  SEA.vao = mkVAO([{ loc: 0, data: new Float32Array(P), size: 2 }], new Uint16Array(I));
}
function drawSea() {
  const W = ROUTE.water; if (!W || !SEA.tex) return;
  const P = useProg(PROGS.sea); bindTex(0, SEA.tex);
  gl.uniform4f(P.u('uSea'), ROUTE.sea, 1, 0, 0); gl.uniform1f(P.u('uSeaLv'), ROUTE.sea);
  gl.uniform4fv(P.u('uMap'), SEA.map); gl.uniform4fv(P.u('uDeep'), W.deep); gl.uniform4fv(P.u('uShal'), W.shallow); gl.uniform4fv(P.u('uSeaP'), W.wave); gl.uniform3fv(P.u('uOpen'), W.open || [0, 0, -1e4]);
  gl.disable(gl.CULL_FACE); gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthFunc(gl.LEQUAL);
  gl.bindVertexArray(SEA.vao.vao); gl.drawElements(gl.TRIANGLES, SEA.vao.count, SEA.vao.itype, 0);
  gl.disable(gl.BLEND);
}
