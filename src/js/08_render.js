// ───────────────────────── 繪製管線 ─────────────────────────
const QUALITY = {
  min: { aniso: 1, detail: [9, 50], name: '省電', scale: 0.5, sh0: 1024, sh1: 0, treeNear: 28, treeMid: 72, treeFar: 250, grass: 1, cov: 0.3, crop: 110, terr: 1400, bloom: false },
  low: { aniso: 2, detail: [15, 90], name: '流暢', scale: 0.62, sh0: 1024, sh1: 0, treeNear: 42, treeMid: 105, treeFar: 380, grass: 55, cov: 0.45, crop: 140, terr: 1800, rays: true },
  med: { aniso: 4, detail: [22, 130], name: '標準', scale: 0.82, sh0: 2048, sh1: 1024, treeNear: 60, treeMid: 150, treeFar: 600, grass: 85, cov: 0.7, crop: 200, terr: 2600, ao: true, rays: true },
  high: { aniso: 4, detail: [28, 170], name: '精緻', scale: 1.0, sh0: 2048, sh1: 2048, treeNear: 80, treeMid: 190, treeFar: 820, grass: 120, cov: 1, crop: 240, terr: 3400, ao: true, rays: true }
};
const REN = { q: QUALITY.med, qkey: 'med', w: 0, h: 0, vw: 0, vh: 0, scale: 1, maxPx: 2560 * 1440, frame: 0, ubo: null, uboData: new Float32Array(84), sh: [], shM: [0, 1, 2, 3].map(M4.create), shVP: [0, 1, 2, 3].map(M4.create), shC: [0, 1, 2, 3].map(() => [0, 0, 0, 1]), shK: 0, last: [0, 0, 0, 0, 0], bloom: [], lightsOn: 0, motion: 0, stats: { draws: 0, tris: 0 } };
const SCENE = { shadow: [], moving: [], opaque: [], blend: [], cockpit: [] }; // shadow：不會動的影子、moving：車影
const CAM = { pos: [0, 0, 0], view: M4.create(), proj: M4.create(), vp: M4.create(), r: [1, 0, 0], u: [0, 1, 0], f: [0, 0, 1], fov: 60 * DEG, near: 0.4, far: 32000, tanX: 1, tanY: 1, planes: new Float32Array(24), time: 0 };

const STATIC_VS = GLSL_HEAD + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aUV; layout(location=3) in vec4 aCol;
out vec3 vW; out vec3 vN; out vec3 vUV; out vec4 vCol;
void main(){ vW = aPos; vN = aNrm; vUV = aUV; vCol = aCol; gl_Position = uViewProj * vec4(aPos, 1.); }`;
const STATIC_FS = GLSL_HEAD + GLSL_LIGHT + `
uniform sampler2DArray uTex0;
in vec3 vW; in vec3 vN; in vec3 vUV; in vec4 vCol; out vec4 oCol;
void main(){
  vec3 base = pow(vCol.rgb, vec3(2.2));
  float m = vCol.a;
  float glass = 0.;
  if(vUV.z > -.5){ vec4 t = texture(uTex0, vUV); if(t.a < .45) discard; base *= t.rgb;
    float lum = dot(t.rgb, vec3(.3,.5,.2)); glass = (vUV.z > .5 && vUV.z < 2.5 || abs(vUV.z-11.) < .5) ? smoothstep(.16,.05,lum)*step(t.r, t.b) : 0.; }
  vec3 n = normalize(vN); if(!gl_FrontFacing) n = -n;
  vec3 V = normalize(uCam.xyz - vW);
  float ndl = max(dot(n, uSun.xyz), 0.);
  float sh = shadowAt(vW, n);
  // 風化：霧面材質加入雨水垂流痕與斑駁，並以雜訊擾動法線
  float nl = log2(length(fwidth(vW))*256. + 1e-6);
  if(m > .85 && vUV.z > -.5){
    float st = textureLod(uNoise, vec2(vW.x*.9 + vW.z*.9, vW.y*.035), max(nl - .5, 0.)).r, bl = textureLod(uNoise, vW.xz*.11 + vW.y*.07, max(nl - 3.2, 0.)).g;
    float hz = abs(n.y) < .5 ? 1. : 0.;
    base *= 1. - hz*.2*smoothstep(.45, .85, st) - .14*smoothstep(.35, .8, bl);
    n = normalize(n + (textureLod(uNoise, vW.xz*1.7 + vW.y*1.3, max(nl + .7, 0.)).rgb - .5)*.1);
  }
  ndl = max(dot(n, uSun.xyz), 0.);
  vec3 lit = base * (uSunCol.rgb * ndl * sh + ambientL(n));
  // 材質：a≥.9 霧面；.6 亮面漆；.3 金屬；.1 自發光
  float gloss = m < .2 ? 0. : m < .45 ? .75 : m < .75 ? .5 : .08;
  // 金屬表面的刷紋粗糙度變化
  if(m >= .2 && m < .45) gloss *= .75 + .4*textureLod(uNoise, vW.xz*.6 + vW.y*2.1, max(nl + .8, 0.)).b;
  gloss = max(gloss, glass);
  if(gloss > .01){
    vec3 H = normalize(uSun.xyz + V); float rough = mix(.85, .22, gloss);
    float F = .04 + .96*fres5(dot(n,V));
    lit += uSunCol.rgb * sh * ndl * ggx(max(dot(n,H),0.), rough) * mix(.04, .5, gloss) * .25;
    vec3 R = reflect(-V, n);
    lit = mix(lit, skyAt(normalize(vec3(R.x, abs(R.y)+.02, R.z))) * mix(.6, 1., sh), F * gloss * (m < .45 && m >= .2 ? .55 : .8) );
  }
  if(m < .2) lit = base * (2.2 + 4.*uMisc.y);
  // 黃昏晨曦時窗戶亮燈
  if(glass > .5 && uMisc.y > .3){ float on = step(.62, fract(sin(dot(floor(vUV.xy), vec2(12.9898,78.233)) + floor(vW.x*.13)) * 43758.5453)); lit += vec3(1.,.72,.38)*.9*on*uMisc.y; }
  oCol = vec4(fogged(lit, vW), 1.);
}`;
const DEPTH_FS = `#version 300 es
precision mediump float; void main(){}`;
const STATIC_SH_VS = GLSL_HEAD + `layout(location=0) in vec3 aPos; void main(){ gl_Position = uViewProj * vec4(aPos, 1.); }`;

const POST_DOWN_FS = `#version 300 es
precision highp float; in vec2 vUV; out vec4 oCol; uniform sampler2D uTex0; uniform vec2 uTexel, uK; uniform float uThr;
void main(){
  vec2 p = vUV*uK, m = uK - uTexel*.5, a = p - uTexel, b = min(p + uTexel, m); a = min(a, m);
  vec3 c = texture(uTex0, a).rgb + texture(uTex0, vec2(b.x, a.y)).rgb + texture(uTex0, vec2(a.x, b.y)).rgb + texture(uTex0, b).rgb;
  c *= .25;
  if(uThr > 0.){ c = clamp(c, vec3(0.), vec3(40.)); float l = max(c.r, max(c.g, c.b)); float k = max(l - uThr, 0.); k = k*k/(k + .6); c *= k/max(l, 1e-4); }
  oCol = vec4(c, 1.);
}`;
const POST_UP_FS = `#version 300 es
precision highp float; in vec2 vUV; out vec4 oCol; uniform sampler2D uTex0; uniform vec2 uTexel, uK; uniform float uW;
void main(){
  vec2 p = vUV*uK, m = uK - uTexel*.5, a = min(p - uTexel*.5, m), b = min(p + uTexel*.5, m);
  vec3 c = texture(uTex0, a).rgb + texture(uTex0, vec2(b.x, a.y)).rgb + texture(uTex0, vec2(a.x, b.y)).rgb + texture(uTex0, b).rgb;
  oCol = vec4(c*.25*uW, 1.);
}`;
// 遮蔽的雜點在半解析度就平均掉（4×4 個點），最後合成時每個像素只要取樣一次
const POST_AOB_FS = `#version 300 es
precision highp float; in vec2 vUV; out vec4 oCol; uniform sampler2D uTex0; uniform vec2 uTexel, uK;
void main(){
  vec2 p = vUV*uK, m = uK - uTexel*.5, a = min(p - uTexel*.5, m), b = min(p + uTexel*1.5, m);
  oCol = vec4((texture(uTex0, a).r + texture(uTex0, vec2(b.x, a.y)).r + texture(uTex0, vec2(a.x, b.y)).r + texture(uTex0, b).r)*.25);
}`;
// 螢幕空間環境光遮蔽（半解析度）。平面的 1/z 在螢幕上是線性的，所以由左右、上下鄰點的 1/z 直接求出表面法線
const POST_AO_FS = `#version 300 es
precision highp float; in vec2 vUV; out vec4 oCol;
uniform highp sampler2D uTex1; uniform vec4 uProj; uniform vec2 uTexel, uK;
float iz(vec2 uv){ return mix(uProj.z, uProj.w, textureLod(uTex1, uv*uK, 0.).r); } // 深度值換算成 1/z（uProj.zw＝1/近、1/遠）
void main(){
  float c = iz(vUV), z = 1./c;
  if(z > 140.){ oCol = vec4(1.); return; }
  vec2 e = uTexel, q = (vUV*2. - 1.)*uProj.xy;
  float r = iz(vUV + vec2(e.x, 0.)) - c, l = c - iz(vUV - vec2(e.x, 0.)), u = iz(vUV + vec2(0., e.y)) - c, d = c - iz(vUV - vec2(0., e.y));
  vec2 g = vec2(abs(r) < abs(l) ? r : l, abs(u) < abs(d) ? u : d)/(2.*e*uProj.xy);
  vec3 N = normalize(vec3(-g, c - dot(g, q))), P = vec3(q, -1.)*z;
  float R = .85, rs = min(R/(z*uProj.y)*.5, .09), bias = .012 + .0015*z;
  float ang = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453)*6.2831853, ao = 0.;
  for(int i = 0; i < 10; i++){
    float f = (float(i) + .5)/10., an = ang + float(i)*2.39996;
    vec2 uv = vUV + vec2(cos(an)*uProj.y/uProj.x, sin(an))*rs*sqrt(f);
    vec3 v = vec3((uv*2. - 1.)*uProj.xy, -1.)/iz(uv) - P; float vv = dot(v, v);
    ao += max(dot(v, N) - bias, 0.)/(vv + .02)*(1. - smoothstep(R*R*.6, R*R*2.2, vv));
  }
  ao = clamp(1. - ao/10.*R*.95, 0., 1.);
  oCol = vec4(vec3(mix(ao, 1., smoothstep(55., 140., z))), 1.);
}`;
// 太陽光束：從太陽在螢幕上的位置往外做放射狀取樣，只累積天空（深度＝1）的亮部
const POST_RAYS_FS = `#version 300 es
precision highp float; in vec2 vUV; out vec4 oCol;
uniform sampler2D uTex0; uniform highp sampler2D uTex1; uniform vec4 uSunP; uniform vec2 uK; uniform float uThr;
void main(){
  vec2 d = uSunP.xy - vUV; float L = length(d*vec2(uSunP.w, 1.));
  vec2 st = d/32.*.92;
  float j = fract(sin(dot(gl_FragCoord.xy, vec2(12.9898,78.233)))*43758.5453);
  vec2 uv = vUV + st*j; vec3 acc = vec3(0.); float dec = 1.;
  for(int i = 0; i < 32; i++){
    uv += st;
    vec2 cu = clamp(uv, vec2(.001), vec2(.998))*uK;
    acc += min(max(textureLod(uTex0, cu, 0.).rgb - uThr, vec3(0.)), vec3(6.))*step(.99999, textureLod(uTex1, cu, 0.).r)*dec; dec *= .965;
  }
  oCol = vec4(acc/32.*uSunP.z*exp(-L*1.6), 1.);
}`;
// 最後一道：邊緣平滑（FXAA，沿著邊緣往兩側搜尋端點，長而平緩的邊也能平滑）→ 遮蔽、光束、光暈 → 調色，直接畫到螢幕
const POST_COMP_FS = `#version 300 es
precision highp float; in vec2 vUV; out vec4 oCol;
uniform sampler2D uTex0; uniform sampler2D uTex1; uniform sampler2D uTex2; uniform vec4 uP; // exposure, motion, time, bloom
uniform vec2 uCenter, uTexel; uniform float uAO; uniform vec4 uK3; // 遮蔽強度；遮蔽貼圖半個點的位移 xy、光暈取樣上限 zw
uniform vec4 uK, uK2; uniform float uSharp;     // 場景貼圖實際用到的比例與取樣上限；遮蔽與光暈貼圖的比例；細節銳化
vec2 P0; float shp = 1.;
vec3 aces(vec3 x){ return clamp((x*(2.51*x+.03))/(x*(2.43*x+.59)+.14), 0., 1.); }
float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)))*43758.5453); }
float lq(vec2 uv){ float x = dot(textureLod(uTex0, min(uv, uK.zw), 0.).rgb, vec3(.2126,.7152,.0722))*uP.x; return sqrt(x*(2.51*x+.03)/(x*(2.43*x+.59)+.14)); } // 近似顯示亮度
#define L(o) lq(P0 + (o)*uTexel)
vec2 edgeUV(){
  float M = lq(P0), N = L(vec2(0., 1.)), S = L(vec2(0., -1.)), E = L(vec2(1., 0.)), W = L(vec2(-1., 0.));
  float mx = max(M, max(max(N, S), max(E, W))), mn = min(M, min(min(N, S), min(E, W))), rng = mx - mn;
  if(rng < max(.032, mx*.115)){ shp = clamp(1. + uSharp*(4.*M - N - S - E - W)/max(M, .06), .84, 1.19); shp *= shp; return P0; } // 不是邊緣：把細節稍微提清楚
  float NE = L(vec2(1., 1.)), NW = L(vec2(-1., 1.)), SE = L(vec2(1., -1.)), SW = L(vec2(-1., -1.));
  float eh = abs(NW + SW - 2.*W) + 2.*abs(N + S - 2.*M) + abs(NE + SE - 2.*E), ev = abs(NW + NE - 2.*N) + 2.*abs(W + E - 2.*M) + abs(SW + SE - 2.*S);
  bool hz = eh >= ev; float a = hz ? S : W, b = hz ? N : E, ga = abs(a - M), gb = abs(b - M), len = hz ? uTexel.y : uTexel.x;
  float sg = gb >= ga ? 1. : -1., lm = .5*(M + (gb >= ga ? b : a)), g = max(ga, gb)*.25;
  vec2 st = hz ? vec2(uTexel.x, 0.) : vec2(0., uTexel.y), p = P0 + (hz ? vec2(0., len*sg*.5) : vec2(len*sg*.5, 0.)), q1 = p, q2 = p; float e1 = 0., e2 = 0., k = 1.; bool d1 = false, d2 = false;
  for(int i = 0; i < 7; i++){
    if(!d1){ q1 -= st*k; e1 = lq(q1) - lm; d1 = abs(e1) >= g; }
    if(!d2){ q2 += st*k; e2 = lq(q2) - lm; d2 = abs(e2) >= g; }
    if(d1 && d2) break; k = i < 1 ? 1.5 : i < 4 ? 2. : 4.;
  }
  float t1 = hz ? P0.x - q1.x : P0.y - q1.y, t2 = hz ? q2.x - P0.x : q2.y - P0.y, o = 0.;
  if(((t1 < t2 ? e1 : e2) < 0.) != (M < lm)) o = .5 - min(t1, t2)/(t1 + t2);
  float sb = clamp(abs((2.*(N + S + E + W) + NE + NW + SE + SW)/12. - M)/rng, 0., 1.); sb = sb*sb*(3. - 2.*sb); o = max(o, sb*sb*.6)*sg*len; // 孤立的亮點與細線另外柔化
  return min(P0 + (hz ? vec2(0., o) : vec2(o, 0.)), uK.zw);
}
void main(){
  P0 = vUV*uK.xy; vec2 e = edgeUV(); vec3 c = textureLod(uTex0, e, 0.).rgb*shp;
  vec2 d = vUV - uCenter; float r2 = dot(d,d);
  if(uP.y > .002 && r2 > .16){
    vec2 st = d * uP.y * smoothstep(.16, .5, r2) * .012; // 只在畫面最外緣留一點速度感
    float j = hash(gl_FragCoord.xy + uP.z)*.5;
    vec3 acc = c; for(int i=1;i<6;i++){ acc += textureLod(uTex0, min((vUV - st*(float(i)+j))*uK.xy, uK.zw), 0.).rgb; } c = acc/6.;
  }
  if(uAO > 0.) c *= mix(1., textureLod(uTex2, vUV*uK2.xy - uK3.xy, 0.).r, uAO);
  c += textureLod(uTex1, min(vUV*uK2.zw, uK3.zw), 0.).rgb * uP.w; // 光暈＋光束
  c *= uP.x;
  vec2 q = vUV - .5; c *= 1. - dot(q,q)*.34;
  // 通道間先混一點亮度，高彩度的顏色在曲線肩部才不會變成螢光色
  c = mix(c, vec3(dot(c, vec3(.2126,.7152,.0722))), .07);
  c = aces(c);
  // 調色：只對亮度做 S 曲線（不增加彩度），暗部略冷、亮部略暖
  float l = dot(c, vec3(.2126,.7152,.0722));
  c *= mix(l, l*l*(3.-2.*l), .2)/max(l, 1e-4);
  c *= mix(vec3(.97, .995, 1.045), vec3(1.02, 1., .975), smoothstep(.08, .7, l));
  c = clamp(c, 0., 1.);
  c = pow(c, vec3(1./2.2));
  c += (hash(gl_FragCoord.xy*.7 + uP.z*3.1) - .5)*.012;
  oCol = vec4(c, 1.);
}`;

// 啟動時一次送出全部著色器，編譯最久的排前面；主執行緒同時去畫貼圖、建網格
function startPrograms() {
  mkProg('car', CAR_VS(0), CAR_FS(0)); mkProg('carkit', CAR_VS(1), CAR_FS(1)); mkProg('carglass', CAR_VS(2), CAR_FS(2)); mkProg('terrain', TERRAIN_VS, TERRAIN_FS); mkProg('static', STATIC_VS, STATIC_FS); mkProg('road', ROAD_VS, ROAD_FS);
  mkProg('sea', SEA_VS, SEA_FS); mkProg('sky', SKY_VS, SKY_FS); mkProg('veg', VEG_VS(''), VEG_FS('')); mkProg('bill', BILL_VS, BILL_FS); mkProg('pcomp', FSQ_VS, POST_COMP_FS);
  mkProg('pao', FSQ_VS, POST_AO_FS); mkProg('paob', FSQ_VS, POST_AOB_FS); mkProg('prays', FSQ_VS, POST_RAYS_FS); mkProg('skylut', FSQ_VS, SKYLUT_FS); mkProg('decal', DECAL_VS, DECAL_FS); mkProg('fx', FX_VS, FX_FS); mkProg('skid', SKID_VS, SKID_FS);
  mkProg('pdown', FSQ_VS, POST_DOWN_FS); mkProg('pup', FSQ_VS, POST_UP_FS); mkProg('sh_static', STATIC_SH_VS, DEPTH_FS); mkProg('sh_car', CAR_SH_VS, DEPTH_FS); mkProg('sh_copy', SHCOPY_VS, SHCOPY_FS);
  mkProg('veg_sh', VEG_VS('#define SHADOW\n'), VEG_FS('#define SHADOW\n')); mkProg('veg_bake', VEG_VS('#define BAKE\n'), VEG_FS('#define BAKE\n'));
}
// 陰影圖之間搬移小方塊
const SHCOPY_VS = `#version 300 es
layout(location=0) in vec2 aPos; uniform vec4 uR[8]; uniform vec4 uS; flat out ivec2 vO; // uR：來源、目的的左下角（像素）；uS：方塊邊長、目的圖寬高的倒數
void main(){ vec4 r = uR[gl_InstanceID]; vO = ivec2(r.xy - r.zw); gl_Position = vec4((r.zw + aPos*uS.x)*uS.yz*2. - 1., 0., 1.); }`;
const SHCOPY_FS = `#version 300 es
precision highp float; uniform highp sampler2D uTex0; flat in ivec2 vO; void main(){ gl_FragDepth = texelFetch(uTex0, ivec2(gl_FragCoord.xy) + vO, 0).r; }`;
function shadowCopy(from, to, w, rects, n) {
  gl.bindFramebuffer(gl.FRAMEBUFFER, to.fb); gl.viewport(0, 0, to.size, to.sizeY); if (!n) return;
  const P = useProg(PROGS.sh_copy); bindTex(0, from.tex); gl.bindSampler(0, REN.raw);
  gl.uniform4fv(P.u('uR[0]'), rects); gl.uniform4f(P.u('uS'), w, 1 / to.size, 1 / to.sizeY, 0);
  gl.depthFunc(gl.ALWAYS); gl.disable(gl.CULL_FACE); gl.disable(gl.POLYGON_OFFSET_FILL); gl.bindVertexArray(REN.quad.vao); gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, n);
  gl.bindSampler(0, null); gl.depthFunc(gl.LESS); gl.enable(gl.CULL_FACE); gl.enable(gl.POLYGON_OFFSET_FILL);
}
// 車影每一幀都要換位置：陰影圖剛換新時，先把每輛車附近（13.5 公尺見方，夠它跑四幀）的底圖存進圖集 shS（4×2 格）；之後每一幀先用底圖蓋掉上一幀的車影，再畫新的
const CSH = { n: 0, car: [], save: new Float32Array(32), back: new Float32Array(32) };
function carShadowPx(c, t, w) { // 車子 t 秒後的位置為中心、邊長 w 的方塊：左下角在第幾個像素
  const m = REN.shVP[0], n = REN.sh[0].size, x = c.x + Math.sin(c.yaw) * c.v * t, y = c.y + 0.7, z = c.z + Math.cos(c.yaw) * c.v * t;
  return [Math.round((m[0] * x + m[4] * y + m[8] * z + m[12] + 1) * n / 2 - w / 2), Math.round((m[1] * x + m[5] * y + m[9] * z + m[13] + 1) * n / 2 - w / 2)];
}
function carShadows(fresh, dt) {
  const A = REN.sh[0], n = A.size, W = n * 3 / 16, w = n / 8, S = CSH, r = S.save;
  if (fresh) {
    S.n = 0;
    for (const c of GAME.cars) { const [x, y] = carShadowPx(c, dt * 1.5, W); if (S.n > 7 || !(x > -W && y > -W && x < n && y < n)) continue; r.set([x, y, S.n % 4 * W, (S.n >> 2) * W], S.n * 4); S.car[S.n++] = c; }
    shadowCopy(A, REN.shS, W, r, S.n);
  } else shadowCopy(REN.shS, A, w, S.back, S.n);
  gl.bindFramebuffer(gl.FRAMEBUFFER, A.fb); gl.viewport(0, 0, n, n); uploadUBO(REN.shVP[0]);
  for (const fn of SCENE.moving) fn();
  for (let i = 0, o = 0; i < S.n; i++, o += 4) { const [x, y] = carShadowPx(S.car[i], 0, w), rx = clamp(x, r[o], r[o] + W - w), ry = clamp(y, r[o + 1], r[o + 1] + W - w); S.back.set([r[o + 2] + rx - r[o], r[o + 3] + ry - r[o + 1], rx, ry], o); }
}
function initRender() {
  REN.quad = mkVAO([{ loc: 0, data: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), size: 2 }], new Uint16Array([0, 1, 2, 0, 2, 3]));
  REN.raw = gl.createSampler(); gl.samplerParameteri(REN.raw, gl.TEXTURE_COMPARE_MODE, gl.NONE); gl.samplerParameteri(REN.raw, gl.TEXTURE_MIN_FILTER, gl.NEAREST); gl.samplerParameteri(REN.raw, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  REN.ubo = gl.createBuffer();
  gl.bindBuffer(gl.UNIFORM_BUFFER, REN.ubo);
  gl.bufferData(gl.UNIFORM_BUFFER, REN.uboData.byteLength, gl.DYNAMIC_DRAW);
  gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, REN.ubo);
  initSea();
}
function setQuality(key) {
  REN.qkey = key; REN.q = QUALITY[key];
  for (const m of new Set([...REN.sh, REN.shS])) if (m) { gl.deleteFramebuffer(m.fb); gl.deleteTexture(m.tex); }
  const pair = () => [mkShadowMap(REN.q.sh0), mkShadowMap(REN.q.sh1 || 16)], A = pair(); // 近、遠兩張在用，另外兩張是正在畫的下一張（觸控裝置不另外準備）
  REN.sh = [...A, ...(REN.touch ? A : pair())]; REN.shS = mkShadowMap(REN.q.sh0 * 3 / 4, REN.q.sh0 * 3 / 8);
  REN.forceFar = true; REN.shM[1].fill(0); REN.shM[3].fill(0); // 「流暢」「省電」沒有遠景陰影：矩陣歸零，著色器就不會去查舊的位置
  if (CAPS.aniso && TEX.ground) { gl.bindTexture(gl.TEXTURE_2D_ARRAY, TEX.ground); gl.texParameterf(gl.TEXTURE_2D_ARRAY, CAPS.aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.min(CAPS.maxAniso, REN.q.aniso)); }
  REN.w = 0; // 強制重建 FBO
}
// 內部解析度：各張畫布以完整大小建立一次，REN.scale 只決定實際畫到多大的範圍，最後一步再放大到整個螢幕。
// 所以流暢度管理可以隨時小幅調整，不必重建畫布（重建一次會停頓約 0.1 秒）
const fitFBO = (f, w, h) => { if (f) { f.vw = Math.max(1, w); f.vh = Math.max(1, h); f.kx = f.vw / f.w; f.ky = f.vh / f.h; } };
function resizeRender(canvas) {
  const dpr = Math.min(window.devicePixelRatio || 1, 2), sc = REN.q.scale * dpr;
  let w = Math.max(320, Math.round((canvas.clientWidth || 1280) * sc)), h = Math.max(180, Math.round((canvas.clientHeight || 720) * sc));
  const maxPix = REN.maxPx; if (w * h > maxPix) { const k = Math.sqrt(maxPix / (w * h)); w = Math.round(w * k); h = Math.round(h * k); }
  if (w !== REN.w || h !== REN.h) {
    REN.w = w; REN.h = h; REN.vw = 0; canvas.width = w; canvas.height = h;
    delFBO(REN.scene); delFBO(REN.ao); delFBO(REN.aob); delFBO(REN.rays); REN.bloom.forEach(delFBO); REN.bloom = []; REN.ao = REN.aob = REN.rays = null;
    const wantDT = REN.q.ao || REN.q.rays;
    REN.scene = mkFBO(w, h, { hdr: true, depth: true, depthTex: wantDT });
    if (wantDT && !REN.scene.ok) { delFBO(REN.scene); REN.scene = mkFBO(w, h, { hdr: true, depth: true }); }
    if (REN.scene.dtex) {
      if (REN.q.ao) { REN.ao = mkFBO(w >> 1, h >> 1, { mono: true }); REN.aob = mkFBO(w >> 1, h >> 1, { mono: true }); }
      if (REN.q.rays) REN.rays = mkFBO(w >> 2, h >> 2, { hdr: true });
    }
    let bw = w >> 2, bh = h >> 2; // 光暈從 1/4 解析度開始
    for (let i = 0; REN.q.bloom !== false && i < 4 && bw > 8 && bh > 8; i++) { REN.bloom.push(mkFBO(bw, bh, { hdr: true })); bw >>= 1; bh >>= 1; }
  }
  const k = REN.scale > 0.99 ? 1 : REN.scale, vw = Math.round(w * k), vh = Math.round(h * k);
  if (vw === REN.vw && vh === REN.vh) return;
  REN.vw = vw; REN.vh = vh;
  fitFBO(REN.scene, vw, vh); fitFBO(REN.ao, vw >> 1, vh >> 1); fitFBO(REN.aob, vw >> 1, vh >> 1); fitFBO(REN.rays, vw >> 2, vh >> 2); REN.bloom.forEach((b, i) => fitFBO(b, vw >> (2 + i), vh >> (2 + i)));
  for (const f of [REN.scene, REN.ao, REN.aob, REN.rays, ...REN.bloom]) if (f) { // 範圍外清乾淨，取樣到邊緣時才不會帶到先前的畫面
    const c = f === REN.ao || f === REN.aob ? 1 : 0; gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb); gl.clearColor(c, c, c, 1); gl.clear(gl.COLOR_BUFFER_BIT); }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}

function updateCamera(aspect) {
  const c = CAM;
  M4.perspective(c.proj, c.fov, aspect, c.near, c.far);
  M4.mul(c.vp, c.proj, c.view);
  c.r = [c.view[0], c.view[4], c.view[8]]; c.u = [c.view[1], c.view[5], c.view[9]]; c.f = [-c.view[2], -c.view[6], -c.view[10]];
  c.tanY = Math.tan(c.fov / 2); c.tanX = c.tanY * aspect;
  frustumPlanes(c.vp, c.planes);
}
function setCameraLook(px, py, pz, tx, ty, tz, roll = 0) {
  CAM.pos[0] = px; CAM.pos[1] = py; CAM.pos[2] = pz;
  let ux = 0, uy = 1, uz = 0;
  if (roll) { // 以視線為軸滾轉
    let fx = tx - px, fy = ty - py, fz = tz - pz; const l = Math.hypot(fx, fy, fz) || 1; fx /= l; fy /= l; fz /= l;
    let rx = fz * 1 - 0, rz = -fx; const rl = Math.hypot(rx, rz) || 1; rx = -fz / rl; rz = fx / rl; // right = f × up
    ux = Math.sin(roll) * rx; uy = Math.cos(roll); uz = Math.sin(roll) * rz;
  }
  M4.lookAt(CAM.view, px, py, pz, tx, ty, tz, ux, uy, uz);
}

const _lv = M4.create(), _lp = M4.create(), _bias = new Float32Array([0.5, 0, 0, 0, 0, 0.5, 0, 0, 0, 0, 0.5, 0, 0.5, 0.5, 0.5, 1]);
function setupCascade(i, cx, cy, cz, radius, depth) {
  const L = SKY.sun, size = REN.sh[i].size;
  M4.lookAt(_lv, cx + L[0] * depth, cy + L[1] * depth, cz + L[2] * depth, cx, cy, cz, 0, 1, 0);
  // texel snapping
  const rx = _lv[0], ry = _lv[4], rz = _lv[8], ux = _lv[1], uy = _lv[5], uz = _lv[9];
  const texel = 2 * radius / size;
  const sx = cx * rx + cy * ry + cz * rz, sy = cx * ux + cy * uy + cz * uz;
  const dx = Math.round(sx / texel) * texel - sx, dy = Math.round(sy / texel) * texel - sy;
  cx += rx * dx + ux * dy; cy += ry * dx + uy * dy; cz += rz * dx + uz * dy;
  M4.lookAt(_lv, cx + L[0] * depth, cy + L[1] * depth, cz + L[2] * depth, cx, cy, cz, 0, 1, 0);
  M4.ortho(_lp, -radius, radius, -radius, radius, 1, depth * 2);
  M4.mul(REN.shVP[i], _lp, _lv);
  M4.mul(REN.shM[i], _bias, REN.shVP[i]);
  REN.shC[i][0] = cx; REN.shC[i][1] = cy; REN.shC[i][2] = cz; REN.shC[i][3] = radius;
}
// 球（中心 x, y, z、半徑 r）會不會落在第 i 層陰影的範圍內：直接在光的視角裡判斷，太陽高低都準
function shadowSees(i, x, y, z, r) {
  const m = REN.shVP[i], k = 1 + r / REN.shC[i][3], a = m[0] * x + m[4] * y + m[8] * z + m[12], b = m[1] * x + m[5] * y + m[9] * z + m[13];
  return a < k && a > -k && b < k && b > -k;
}
function uploadUBO(vp) {
  const d = REN.uboData, t = SKY.tod;
  d.set(vp, 0); d.set(REN.shM[0], 16); d.set(REN.shM[1], 32);
  d[48] = CAM.pos[0]; d[49] = CAM.pos[1]; d[50] = CAM.pos[2]; d[51] = CAM.time;
  d[52] = SKY.sun[0]; d[53] = SKY.sun[1]; d[54] = SKY.sun[2]; d[55] = 1;
  d[56] = SKY.sunCol[0]; d[57] = SKY.sunCol[1]; d[58] = SKY.sunCol[2]; d[59] = t.exposure;
  d[60] = SKY.ambSky[0]; d[61] = SKY.ambSky[1]; d[62] = SKY.ambSky[2]; d[63] = 1;
  d[64] = SKY.ambGnd[0]; d[65] = SKY.ambGnd[1]; d[66] = SKY.ambGnd[2]; d[67] = REN.canopy || 0;
  const A = ROUTE && ROUTE.air; // 高山路線：霧氣沉在雲海那一層，山上空氣清透
  d[68] = t.fog[0]; d[69] = t.fog[1]; d[70] = A ? A[0] : t.fog[2]; d[71] = t.fog[3] * (A ? A[1] : 1) + (REN.fogBoost || 0) * 0.021;
  d[72] = 1; d[73] = 1; d[74] = 1; d[75] = (REN.fogBoost || 0) * 0.9;
  d[76] = 1 / REN.sh[0].size; d[77] = 1 / REN.sh[1].size; d[78] = REN.shC[0][3]; d[79] = REN.q.sh1 ? REN.shC[1][3] : 0;
  d[80] = 0; d[81] = REN.lightsOn; d[82] = 0; d[83] = 0;
  gl.bindBuffer(gl.UNIFORM_BUFFER, REN.ubo);
  gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
}
function bindCommonTex() {
  bindTex(TEXU.noise, TEX.noise); bindTex(TEXU.sky, SKY.lut);
}

function drawTerrainAndRoad() {
  const pl = CAM.planes, cp = CAM.pos;
  // 路面
  let P = useProg(PROGS.road);
  bindTex(0, TEX.ground, gl.TEXTURE_2D_ARRAY);
  gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  const vis = ROAD.chunks.filter(c => sphereInFrustum(pl, c.cx, c.cy, c.cz, c.r) && (c.d = Math.hypot(c.cx - cp[0], c.cz - cp[2])) < REN.q.terr + 400);
  for (const c of vis) runAdd(c.road.g[0], c.road.g[1]); runDraw(ROAD.mRoad);
  gl.disable(gl.CULL_FACE);
  if (ROAD.side) { gl.bindVertexArray(ROAD.side.vao); gl.drawElements(gl.TRIANGLES, ROAD.side.count, ROAD.side.itype, 0); }
  // 路肩 + 地形
  P = useProg(PROGS.terrain);
  bindTex(0, TEX.ground, gl.TEXTURE_2D_ARRAY);
  const W = ROUTE.water;
  gl.uniform4f(P.u('uSea'), ROUTE.sea, W ? 1 : 0, 0, 0);
  gl.uniform3fv(P.u('uSoil'), ROUTE.soil); gl.uniform4f(P.u('uStyle'), ROUTE.dry, ROUTE.alpine ? 1 : 0, ROUTE.ponds, ROUTE.limestone);
  gl.disable(gl.CULL_FACE);
  for (const c of vis) if (c.d < REN.q.terr) runAdd(c.sh.g[0], c.sh.g[1]); runDraw(ROAD.mSh);
  gl.enable(gl.CULL_FACE);
  for (const G of TERRAIN.groups) {
    let any = false; for (const c of G.chunks) { const d = Math.hypot(c.cx - cp[0], c.cz - cp[2]) - 136; c.l = d > REN.q.terr + 800 || !sphereInFrustum(pl, c.cx, c.cy, c.cz, c.r) ? -1 : d < 330 ? 0 : d < 900 ? 1 : 2; if (c.l >= 0) any = true; }
    if (!any) continue;
    TERRAIN.lod.forEach((L, l) => { for (const c of G.chunks) if (c.l === l) runAdd(L.o + c.j * L.n, L.n); }); runDraw({ vao: G.vao, itype: gl.UNSIGNED_SHORT });
  }
  for (const m of [TERRAIN.mid, TERRAIN.far]) if (m.tiles) drawTiles(m); else { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, m.itype, 0); }
}
function drawDecals() {
  if (!ROAD.decals) return;
  useProg(PROGS.decal); bindTex(0, TEX.decal, gl.TEXTURE_2D_ARRAY);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-2, -4);
  gl.bindVertexArray(ROAD.decals.vao); gl.drawElements(gl.TRIANGLES, ROAD.decals.count, ROAD.decals.itype, 0);
  gl.disable(gl.POLYGON_OFFSET_FILL);
}

function renderFrame(dt) {
  const q = REN.q; REN.frame++;
  const aspect = REN.w / REN.h;
  updateCamera(aspect);
  bindCommonTex();
  // ── 陰影
  const f = CAM.f, cp = CAM.pos, L = REN.last;
  const foc = REN.focus || [cp[0] + f[0] * 12, cp[1] + f[1] * 12, cp[2] + f[2] * 12];
  let mx = foc[0] - L[0], mz = foc[2] - L[1];
  const cut = REN.forceFar || mx * mx + mz * mz > 64 || f[0] * L[2] + f[1] * L[3] + f[2] * L[4] < 0.9; // 換場景、傳送、換鏡頭
  REN.last = [foc[0], foc[2], f[0], f[1], f[2]]; REN.forceFar = false; if (cut) mx = mz = REN.shK = 0;
  gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.BLEND);
  gl.colorMask(false, false, false, false);
  gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(1.6, 3.5);
  // 樹、房子、護欄的影子不會動：近處（36 公尺）分 4 幀、遠處（210 公尺）分 8 幀慢慢畫在備用的那一張，畫完才換上去，每一幀的負擔都一樣；畫面跳到別處時才一次畫完。
  // 觸控裝置的顯示晶片怕反覆切換畫布：一次畫完，近處每 4 幀、遠處每 8 幀一次
  const still = (i, part, n) => { // i：0 近、1 遠；畫 n 份中的第 part 份
    const b = i + 2, m = REN.sh[b], e = n > 1 ? 4.5 : 1.5; // e：先移到車子幾幀後的位置，等換上去時剛好對準
    if (!part) { if (i) setupCascade(b, cp[0] + f[0] * 150, foc[1], cp[2] + f[2] * 150, 210, 420); else setupCascade(b, foc[0] + mx * e + f[0] * 16, foc[1], foc[2] + mz * e + f[2] * 16, 36, 260); }
    gl.bindFramebuffer(gl.FRAMEBUFFER, m.fb); gl.viewport(0, 0, m.size, m.size); if (!part) gl.clear(gl.DEPTH_BUFFER_BIT);
    uploadUBO(REN.shVP[b]); for (const fn of SCENE.shadow) fn(b, part, n);
    if (part < n - 1) return false;
    for (const a of [REN.sh, REN.shVP, REN.shM, REN.shC]) { const t = a[i]; a[i] = a[b]; a[b] = t; }
    return true;
  };
  let fresh = false; const k = cut ? 0 : REN.shK++, all = cut || REN.touch;
  if (!all) fresh = still(0, k % 4, 4); else if (k % 4 === 0) fresh = still(0, 0, 1);
  if (q.sh1) { if (!all) still(1, k % 8, 8); else if (cut || k % 8 === 2) still(1, 0, 1); }
  carShadows(fresh, dt);
  bindTex(TEXU.sh0, REN.sh[0].tex); bindTex(TEXU.sh1, REN.sh[1].tex);
  gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.colorMask(true, true, true, true);
  // ── 主場景（HDR）
  const T = REN.scene;
  gl.bindFramebuffer(gl.FRAMEBUFFER, T.fb);
  gl.viewport(0, 0, T.vw, T.vh);
  gl.clearColor(0, 0, 0, 1); gl.clear(REN.touch ? gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT : gl.DEPTH_BUFFER_BIT); // 整個畫面一定會被天空、海、地面蓋滿；桌機的一般畫布不清顏色比較快
  uploadUBO(CAM.vp);
  gl.enable(gl.CULL_FACE); gl.cullFace(gl.BACK);
  for (const fn of SCENE.opaque) fn(0);
  drawTerrainAndRoad();
  for (const fn of SCENE.opaque) fn(1);
  drawSea(); drawClouds();
  gl.disable(gl.CULL_FACE);
  drawSky(CAM);
  gl.enable(gl.BLEND); gl.blendFuncSeparate(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA, gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.depthFunc(gl.LEQUAL);
  drawDecals();
  for (const fn of SCENE.blend) fn();
  gl.depthMask(true); gl.disable(gl.BLEND);
  // 車內視角：清深度後繪製座艙
  if (SCENE.cockpit.length && REN.cockpitOn) {
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.depthFunc(gl.LESS);
    for (const fn of SCENE.cockpit) fn();
  }
  if (REN.touch && !T.dtex) gl.invalidateFramebuffer(gl.FRAMEBUFFER, [gl.DEPTH_ATTACHMENT]); // 行動版顯示晶片不必把深度寫回記憶體
  // ── 後製
  gl.disable(gl.DEPTH_TEST); gl.disable(gl.CULL_FACE);
  const cockpit = SCENE.cockpit.length && REN.cockpitOn;
  // 環境光遮蔽
  let aoK = 0, raysK = 0;
  if (REN.ao && !cockpit) {
    let P = useProg(PROGS.pao);
    gl.bindFramebuffer(gl.FRAMEBUFFER, REN.ao.fb); gl.viewport(0, 0, REN.ao.vw, REN.ao.vh);
    bindTex(1, T.dtex); gl.uniform2f(P.u('uK'), T.kx, T.ky); gl.uniform4f(P.u('uProj'), CAM.tanX, CAM.tanY, 1 / CAM.near, 1 / CAM.far); gl.uniform2f(P.u('uTexel'), 1 / REN.ao.vw, 1 / REN.ao.vh);
    drawFSQ(); aoK = 0.75;
    P = useProg(PROGS.paob); gl.bindFramebuffer(gl.FRAMEBUFFER, REN.aob.fb);
    bindTex(0, REN.ao.tex); gl.uniform2f(P.u('uTexel'), 1 / REN.ao.w, 1 / REN.ao.h); gl.uniform2f(P.u('uK'), REN.ao.kx, REN.ao.ky); drawFSQ();
  }
  // 太陽光束
  if (REN.rays && REN.bloom.length && !cockpit) {
    const s = SKY.sun, k = 1e4, vp = CAM.vp, wx = CAM.pos[0] + s[0] * k, wy = CAM.pos[1] + s[1] * k, wz = CAM.pos[2] + s[2] * k;
    const cx = vp[0] * wx + vp[4] * wy + vp[8] * wz + vp[12], cy = vp[1] * wx + vp[5] * wy + vp[9] * wz + vp[13], cw = vp[3] * wx + vp[7] * wy + vp[11] * wz + vp[15];
    const facing = s[0] * CAM.f[0] + s[1] * CAM.f[1] + s[2] * CAM.f[2];
    if (cw > 0 && facing > 0.05 && s[1] > -0.02) {
      const ux = cx / cw * 0.5 + 0.5, uy = cy / cw * 0.5 + 0.5, edge = Math.max(Math.abs(ux - 0.5), Math.abs(uy - 0.5));
      raysK = smooth(0.05, 0.45, facing) * (1 - smooth(0.55, 1.1, edge)) * (0.45 + 0.55 * (1 - smooth(0.08, 0.55, s[1]))) * (1 - (REN.fogBoost || 0) * 0.6);
      if (raysK > 0.01) {
        const P = useProg(PROGS.prays);
        gl.bindFramebuffer(gl.FRAMEBUFFER, REN.rays.fb); gl.viewport(0, 0, REN.rays.vw, REN.rays.vh);
        bindTex(0, T.tex); bindTex(1, T.dtex); gl.uniform2f(P.u('uK'), T.kx, T.ky);
        gl.uniform4f(P.u('uSunP'), ux, uy, 1.6, aspect); gl.uniform1f(P.u('uThr'), 0.55 / SKY.tod.exposure);
        drawFSQ();
      } else raysK = 0;
    }
  }
  let src = T, P = useProg(PROGS.pdown);
  for (let i = 0; i < REN.bloom.length; i++) {
    const b = REN.bloom[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.vw, b.vh);
    bindTex(0, src.tex); gl.uniform2f(P.u('uTexel'), 1 / src.w, 1 / src.h); gl.uniform2f(P.u('uK'), src.kx, src.ky); gl.uniform1f(P.u('uThr'), i === 0 ? 1.15 / SKY.tod.exposure : 0);
    drawFSQ(); src = b;
  }
  P = useProg(PROGS.pup); gl.uniform1f(P.u('uW'), 1);
  gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE);
  for (let i = REN.bloom.length - 1; i > 0; i--) {
    const b = REN.bloom[i - 1], s = REN.bloom[i];
    gl.bindFramebuffer(gl.FRAMEBUFFER, b.fb); gl.viewport(0, 0, b.vw, b.vh);
    bindTex(0, s.tex); gl.uniform2f(P.u('uTexel'), 1 / s.w, 1 / s.h); gl.uniform2f(P.u('uK'), s.kx, s.ky);
    drawFSQ();
  }
  const bloomK = REN.bloom.length ? 0.2 / REN.bloom.length : 0;
  if (raysK) { // 光束和光暈同為 1/4 解析度，直接加在一起
    const s = REN.rays; bindTex(0, s.tex); gl.uniform2f(P.u('uTexel'), 1 / s.w, 1 / s.h); gl.uniform2f(P.u('uK'), s.kx, s.ky); gl.uniform1f(P.u('uW'), raysK / bloomK);
    gl.bindFramebuffer(gl.FRAMEBUFFER, REN.bloom[0].fb); gl.viewport(0, 0, REN.bloom[0].vw, REN.bloom[0].vh); drawFSQ();
  }
  gl.disable(gl.BLEND);
  P = useProg(PROGS.pcomp);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.viewport(0, 0, REN.w, REN.h);
  bindTex(0, T.tex); bindTex(1, REN.bloom.length ? REN.bloom[0].tex : T.tex);
  bindTex(2, aoK ? REN.aob.tex : T.tex);
  gl.uniform4f(P.u('uP'), SKY.tod.exposure, REN.motion, CAM.time % 100, bloomK);
  gl.uniform2f(P.u('uCenter'), 0.5, 0.52); gl.uniform2f(P.u('uTexel'), 1 / T.w, 1 / T.h);
  const A = REN.ao || T, B = REN.bloom[0] || T; gl.uniform4f(P.u('uK'), T.kx, T.ky, (T.vw - 0.5) / T.w, (T.vh - 0.5) / T.h); gl.uniform4f(P.u('uK2'), A.kx, A.ky, B.kx, B.ky); gl.uniform1f(P.u('uSharp'), 0.04 + Math.min(0.3, 1 - T.kx) * 0.6);
  gl.uniform1f(P.u('uAO'), aoK); gl.uniform4f(P.u('uK3'), 0.5 / A.w, 0.5 / A.h, B.kx - 0.5 / B.w, B.ky - 0.5 / B.h);
  drawFSQ();
  for (let u = 0; u <= 3; u++) bindTex(u, null); // 解除綁定，避免下一幀與場景 FBO 形成回饋迴圈
}
