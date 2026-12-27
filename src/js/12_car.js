// ───────────────────────── 房車模型、材質、毀損與車主 ─────────────────────────
// 曲面與零件的建構在 12b_carmesh.js；這裡是車款資料、著色器、繪製。
const CARGEO = { L: 4.56, zf: 2.28, wb: 2.7, zw: 1.36, track: 0.80, wr: 0.33 };
// 毀損變形：uDent[i] = (局部座標 xyz, 強度)；uDmg = (全毀程度, 撞擊次數/10, 是否變形, 拋錨)
const CAR_DEFORM = `
uniform vec4 uDent[10]; uniform vec4 uDmg; uniform sampler2D uNoise;
float dentW;
vec3 deformCar(vec3 p){
  dentW = 0.;
  if(uDmg.z < .5) return p;
  vec3 q = p;
  vec3 inward = normalize(vec3(p.x, (p.y - .62)*.55, p.z*.42) + vec3(1e-4));
  for(int i = 0; i < 10; i++){
    vec4 d = uDent[i];
    if(d.w > 0.){
      vec3 e = (p - d.xyz)*vec3(1., 1.25, .8);
      float w = exp(-dot(e, e)/(.09 + d.w*.07));
      float cr = texture(uNoise, vec2(p.z*1.9 + p.y*1.3, p.x*1.7 + p.y) + d.xz*.37).r;
      q -= inward * w * d.w * (.075 + .09*cr);
      dentW += w*d.w;
    }
  }
  float wr = uDmg.x;
  if(wr > 0.){
    float n1 = texture(uNoise, p.xz*.9 + p.y*.7).g - .5;
    q += inward * n1 * .05 * wr;
    q.y += wr*.08*smoothstep(1.05, 1.45, p.z)*smoothstep(.6, .75, p.y)*sin((p.z - 1.)*7.)*(.6 + .4*sign(p.x));
    q.y -= wr*.12*smoothstep(1.85, 2.2, p.z)*smoothstep(.55, .25, p.y)*(p.x > 0. ? 1. : .35);
    q.y -= wr*.08*smoothstep(-1.85, -2.2, p.z)*smoothstep(.6, .3, p.y)*(p.x < 0. ? 1. : .3);
    q.y -= wr*.06*smoothstep(1.1, 1.3, p.y)*smoothstep(.9, .2, abs(p.z + .3));
    q.y -= wr*.16*smoothstep(1.15, 1.28, p.y)*smoothstep(-1.95, -2.1, p.z)*clamp(p.x/.85*.5 + .5, 0., 1.);
  }
  return q;
}`;
// 零件與半透明層可一次畫多份（四個車輪、全部車底陰影）：uMulti＝uInst 的起點＋1，0 表示用 uModel
const CAR_VS = part => GLSL_HEAD + (part ? `
uniform mat4 uInst[8]; uniform int uMulti; out vec2 vI;
#define MODEL (uMulti > 0 ? uInst[max(gl_InstanceID + uMulti - 1, 0)] : uModel)
` : '\n#define MODEL uModel\n') + CAR_DEFORM + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aUV; layout(location=3) in vec4 aCol; layout(location=4) in vec4 aExt;
uniform mat4 uModel;
out vec3 vW; out vec3 vN; out vec3 vO; out vec3 vON; out vec3 vUV; out vec4 vCol; out vec4 vExt; out float vDent;
void main(){ vec3 p = deformCar(aPos); mat4 M = MODEL; vec4 w = vec4((M * vec4(p, 1.)).xyz, 1.); vW = w.xyz; vN = mat3(M) * aNrm; vO = aPos; vON = aNrm; vUV = aUV; vCol = aCol; vExt = aExt; vDent = dentW; gl_Position = uViewProj * w;${part ? ' vI = vec2(M[0].w, M[1].w);' : ''} }`;
// 模式 uP.x：0 車身、1 車輪、2 零件／內裝／車主、4 愛心、5 車窗玻璃、6 燈殼外罩、7 旋轉模糊的輪面、8 車底接地陰影
// 依用途拆成三個較小的著色器（PART 0 車身、1 零件／車輪／內裝／車主／愛心、2 半透明層），可同時編譯，開機快很多
const CAR_FS = part => GLSL_HEAD + GLSL_LIGHT + '#define PART ' + part + `
in vec3 vW; in vec3 vN; in vec3 vO; in vec3 vON; in vec3 vUV; in vec4 vCol; in vec4 vExt; in float vDent; ${part ? 'in vec2 vI; ' : ''}out vec4 oCol;
uniform mat4 uModel;
uniform vec3 uBody, uAccent; uniform vec4 uP;   // 模式、內裝旗標、煞車、速度
uniform float uInside; uniform vec4 uDmg; uniform sampler2D uTex0, uTex1;
uniform vec4 uCab, uCab2, uCarOpt;              // (cabF, roofF, roofR, cabR)、(B 柱, C 柱, 掀背, 尾燈段數)、(純電車頭, 鍍鉻, 玻璃車頂, 塗裝樣式)
uniform vec4 uGeo;                              // 車身輪廓總長、軸距半長、車側底緣、細節（2 近、1 中、0 遠）
uniform vec4 uQ[14]; uniform float uQr[7];      // 開口：0 水箱罩、1 下進氣、2 側進氣、3 頭燈、4 排氣、5／6 尾燈
uniform vec4 uTs[6]; uniform vec3 uNum;         // 尾燈燈條（四個數＝線段）、車號兩位數、車牌編號
#define GR(f) (length(vec2(dFdx(f), dFdy(f))) + 1e-7)
#define AA(f) clamp((f)/GR(f) + .5, 0., 1.)
#define LN(f, w) lnf(f, GR(f), w)
float mpp;
#define CN(p, f) textureLod(uNoise, p, max(log2(mpp*256.*f), 0.))
float lnf(float f, float g, float w){ float wp = w/mpp; return clamp(.5*wp + .5 - abs(f)/g, 0., 1.) * min(1., wp*1.3); }
float bx(float d){ return clamp(.5 - d/mpp, 0., 1.); }
float sdBox(vec2 p, vec2 h){ vec2 d = abs(p) - h; return length(max(d, 0.)) + min(max(d.x, d.y), 0.); }
float sdSeg(vec2 p, vec2 a, vec2 b){ vec2 q = p - a, e = b - a; return length(q - e*clamp(dot(q, e)/max(dot(e, e), 1e-6), 0., 1.)); }
float qd(int i, vec2 p){
  vec2 v[4]; v[0] = uQ[i*2].xy; v[1] = uQ[i*2].zw; v[2] = uQ[i*2+1].xy; v[3] = uQ[i*2+1].zw;
  float d = dot(p - v[0], p - v[0]), s = 1.;
  for(int k = 0, j = 3; k < 4; j = k, k++){
    vec2 e = v[j] - v[k], w = p - v[k], b = w - e*clamp(dot(w, e)/dot(e, e), 0., 1.); d = min(d, dot(b, b));
    bvec3 c = bvec3(p.y >= v[k].y, p.y < v[j].y, e.x*w.y > e.y*w.x); if(all(c) || all(not(c))) s = -s;
  }
  return s*sqrt(d) - uQr[i];
}
vec4 dcal(vec2 uv, vec4 cell){ vec2 q = clamp(uv, 0., 1.); float in1 = step(abs(uv.x - .5), .5)*step(abs(uv.y - .5), .5); return textureLod(uTex1, cell.xy + q*cell.zw, max(log2(mpp*640.), 0.)) * in1; }
vec4 spon(float i){ return vec4(mod(i, 2.)*.5, .4375 + floor(i*.5)*.0625, .5, .0625); }
float digits(vec2 uv){ // uv 0..1：兩位數
  float k = step(.5, uv.x), n = k > .5 ? uNum.y : uNum.x; vec2 q = vec2(uv.x*2. - k, uv.y); return dcal(q, vec4(n*.1, 0., .1, .15625)).a;
}
float num3(vec2 uv, float v){ float x = uv.x*3., k = floor(x); v = floor(v + .5); if(x < 0. || k > 2. || (k < 1. && v < 100.) || (k < 2. && v < 10.)) return 0.; float f = fract(x); return step(.09, f)*step(f, .97)*dcal(vec2(f, uv.y), vec4(mod(floor(v/pow(10., 2. - k)), 10.)*.1, 0., .1, .15625)).a; }
// 塗裝樣式：0 後段斜切色塊、1 下緣弧線、2 中央雙條紋、3 腰線細條
vec3 scheme(vec3 p, float sideS, bool cab, float qx, vec3 base){
  float acc = 0., pin = 0., top = 1. - sideS, x1 = p.x, ax = abs(p.x), st = uCarOpt.w, lo = cab ? 0. : 1.;
  if(st < .5){ float dg = p.z + (p.y - .5)*.62; acc = sideS*max(bx(dg + 1.02), max(bx(abs(dg + .9) - .035), bx(abs(dg + .795) - .014))); acc = max(acc, top*max(bx(abs(x1 - .27) - .085), bx(abs(x1 - .4) - .014))); }
  else if(st < 1.5){ float yl = .33 + .15*smoothstep(1.9, -2.3, p.z) + .018*sin(p.z*2.3), dl = p.y - yl; acc = bx(dl)*lo; pin = bx(abs(dl - .026) - .0055)*lo; acc = max(acc, top*bx(ax - (.05 + .2*smoothstep(uCab.x, 2.2, p.z)))*step(uCab.x - .1, p.z)); }
  else if(st < 2.5){ acc = max(top*bx(abs(ax - .15) - .085), sideS*bx(abs(p.y - .285) - .03)*lo); }
  else { float yl = .66 + .055*smoothstep(1.8, -2.2, p.z); acc = sideS*max(bx(abs(p.y - yl) - .011), bx(abs(p.y - yl + .032) - .0045))*lo; }
  return mix(mix(base, uAccent, acc), vec3(.8), pin);
}
// 環境反射：天空、雲、樹林剪影、路面
vec3 envAt(vec3 R, float rough){
  vec3 up = skyAt(normalize(vec3(R.x, max(R.y, .015), R.z)));
  float cl = smoothstep(.46, .74, texture(uNoise, R.xz/(max(R.y, 0.) + .32)*.085 + uCam.w*.0004).r) * smoothstep(.03, .3, R.y) * (1. - rough);
  up = mix(up, up*.55 + uSunCol.rgb*.085 + uAmbSky.rgb*.3, cl*.6);
  float az = atan(R.x, R.z);
  float hz = .035 + .09*texture(uNoise, vec2(az*.9 + vW.x*.004, .37 + vW.z*.004)).r + .05*texture(uNoise, vec2(az*3.1, .71)).g;
  float band = smoothstep(hz + .012 + rough*.3, hz - .004 - rough*.1, R.y);
  vec3 tree = mix(uAmbGnd.rgb*.55, skyAt(vec3(R.x, .03, R.z))*.35, .35) + uSunCol.rgb*.02;
  up = mix(up, tree, band*.85);
  up = mix(up, vec3(.03,.06,.025)*(uAmbSky.rgb + uSunCol.rgb*.1)*3., uAmbGnd.w * smoothstep(-.1, .5, R.y) * (.6 + .4*texture(uNoise, R.xz*1.3 + vW.xz*.02).r));
  vec3 road = uSunCol.rgb*max(uSun.y, 0.)*.05 + uAmbSky.rgb*.055;
  return mix(road, up, smoothstep(-.05 - rough*.6, .015 + rough*.4, R.y));
}
// 車窗範圍：x＝玻璃、y＝黑色窗框、z＝擋風玻璃、w＝上緣遮陽帶
vec4 glassAt(){
  float hb = vExt.x, hp = vExt.y, qx = vExt.z, zs = vExt.w; vec4 r = vec4(0.);
  if(hp > 0.){
    float d = min(min(hb - .02, hp - .03), min(uCab.x - .2 - zs, zs - (uCab.w + .12 + hb*.4)));
    float pb = min(abs(zs - uCab2.x) - .036, abs(zs - uCab2.y) - .02);
    r.x = step(0., min(d, pb)); r.y = step(-.017, min(min(hb - .02, hp - .03), min(uCab.x - .05 - zs, zs - (uCab.w + .12 + hb*.4))));
  } else if(qx < 1.02){
    float dw = min(min((.915 - qx)*.6, zs - (uCab.y + .03 + .045*qx*qx)), (uCab.x - .035) - zs);
    float dr = min(min((.89 - qx)*.6, (uCab.z - .035 - .03*qx*qx) - zs), zs - (uCab.w + .075));
    float dg = uCarOpt.z > .5 ? min(min(min((.86 - qx)*.6, (uCab.y - .03) - zs), zs - (uCab.z + .05)), abs(zs - (uCab.y + uCab.z)*.5) - .03) : -1.;
    float m = max(max(dw, dr), dg); r.y = step(0., m); r.x = step(.024, m); r.z = step(0., dw);
    r.w = dw > 0. ? 1. - step(uCab.y + .165 + .045*qx*qx, zs) : 0.;
  }
  return r;
}
void main(){
  vec3 n = normalize(vN + vec3(0., 1e-6, 0.)); vec3 V = normalize(uCam.xyz - vW);
  bool back = !gl_FrontFacing; if(back) n = -n;
  vec3 base = uBody; float rough = .3, metal = 0., clear = 1., paint = 0., occ = 1., tr = 0.; vec3 ecol = vec3(0.);
  mpp = max(length(dFdx(vO)), length(dFdy(vO))) + 1e-6;
  float dmg = uDmg.y;
#if PART == 2
  if(uP.x > 7.5){ // 接地陰影：濃度與軸距半長放在矩陣最後一列
    float d = length(max(abs(vO.xz - vec2(0., .0)) - vec2(.6, vI.y + .45), 0.));
    float w = exp(-dot(vec2(abs(vO.x) - .8, abs(vO.z) - vI.y)*vec2(5.5, 3.4), vec2(abs(vO.x) - .8, abs(vO.z) - vI.y)*vec2(5.5, 3.4)));
    oCol = vec4(fogged(vec3(.004), vW), vI.x*clamp((1. - smoothstep(-.1, .55, d))*.62 + w*.4, 0., .86)); return;
  }
  if(uP.x > 6.5){ // 輪輻旋轉模糊
    float r = vUV.y, st = texture(uNoise, vec2(r*9., .5)).r; vec3 c = vCol.rgb*(uSunCol.rgb*max(dot(n, uSun.xyz), 0.)*shadowAt(vW, n)*.8 + ambientL(n))*(.6 + .7*st) + envAt(reflect(-V, n), .5)*vCol.rgb*.5;
    oCol = vec4(fogged(c, vW), uP.y*(r > .2 ? .92 : mix(.78, .5, smoothstep(.08, .18, r)))); return;
  }
  if(uP.x > 4.5){ // 車窗與燈殼：依反射率混合
    float T = .86; float crk = 0.;
    if(uP.x < 5.5){
      vec4 g = glassAt(); if(vUV.z < .5 || g.x < .5 || g.w > .5) discard;
      T = g.z > .5 ? .74 : vExt.y > 0. && vExt.w > uCab2.x ? .6 : .34;
      float dw = clamp(vDent, 0., 1.6), k = clamp(max(max(smoothstep(.25, .65, dw), step(.55, dmg)*g.z), uDmg.x), 0., 1.);
      if(k > .01){ float cn = CN(vO.xz*2.1 + vO.y*1.7, 2.7).r, cn2 = CN(vO.zy*3.3 + vO.x, 3.4).g; crk = clamp((1. - smoothstep(.0, .012, abs(cn - .5))) + (1. - smoothstep(.0, .01, abs(cn2 - .5))), 0., 1.)*k*.7 + k*uDmg.x*.22; }
    }
    float ndv = clamp(dot(n, V), 0., 1.), F = .04 + .96*pow(1. - ndv, 5.), sh = shadowAt(vW, n); vec3 H = normalize(uSun.xyz + V);
    vec3 c = envAt(reflect(-V, n), 0.)*F*mix(.7, 1., sh)*1.15 + uSunCol.rgb*sh*min(ggx(max(dot(n, H), 0.), .1)*F*.25, 6.);
    float dust = dmg*.25*smoothstep(1.2, .4, vO.y);
    float al = clamp(1. - T*(1. - F)*(1. - crk)*(1. - dust), .02, 1.);
    c += (vec3(.5,.52,.54)*crk + vec3(.3,.25,.19)*dust*.6)*(uSunCol.rgb*.25*sh + ambientL(n)) + vec3(.004,.006,.006)*(1. - T);
    oCol = vec4(fogged(c/al, vW), al); return;
  }
#else
#if PART == 0
  {
    vec3 p = vO; float ax = abs(p.x), a = vUV.x, v = vUV.y, b = uGeo.x - a, zw = uGeo.y; bool cab = vUV.z > .5;
    float wd = length(vec2(abs(p.z) - zw, p.y - .33));
    if(!cab && v < .995 && ax > .45 && wd < .376) discard;
    vec4 g = cab ? glassAt() : vec4(0.);
    float slot = 0., hl = 0., dt = 1.;
    if(!cab && v < .999){
      if(a < 1.7){ vec2 q = vec2(a, p.y); float d = min(min(qd(0, q), qd(1, q)), qd(2, q)), dh = qd(3, q); if(uGeo.w > .5){ if(min(d, dh) < 0.) discard; } else { slot = step(d, 0.); hl = step(dh, 0.); } }
      else if(b < 1.7){ vec2 q = vec2(b, p.y); float d = qd(4, q); if(uGeo.w > .5){ if(d < 0.) discard; } else slot = step(d, 0.); dt = min(qd(5, q), qd(6, q)); }
    }
    float glass = g.x*(1. - g.w);
    if(glass > .5 && (uInside > .5 || uGeo.w > 1.5)) discard;
    if(back){ vec3 c = cab ? vec3(.07,.07,.075)*(ambientL(n)*.42 + uSunCol.rgb*.014) : vec3(.006); oCol = vec4(fogged(c, vW), 1.); return; }
    vec3 on = normalize(vON); float up = smoothstep(.5, .7, on.y), sideS = smoothstep(.5, .72, abs(on.x))*(1. - up), sg = sign(p.x), st = uCarOpt.w;
    if(cab) sideS = max(sideS, step(0., vExt.y)); else if(p.z < 0.) sideS = (1. - up)*bx(.93 - b); else sideS = (1. - up)*bx(1.02 - a);
    if(!cab && v < .97) sideS = p.z < 0. ? bx(.93 - b) : bx(1.02 - a);
    float body = 1. - max(g.y, 0.), top = 1. - sideS;
    // ── 塗裝
    base = scheme(p, sideS, cab, vExt.z, base);
    paint = 1.;
    // ── 貼紙：車門號碼牌、贊助字樣、車頂車號、前擋遮陽帶
    float lumB = dot(base, vec3(.3,.55,.15)); vec3 ink = lumB > .22 ? vec3(.012) : vec3(.82);
    if(uGeo.w > .5){
      if(sideS > .5 && !cab){
        vec2 q = vec2((.37 - p.z)*sg, p.y - .5); float pn = bx(sdBox(q, vec2(.2, .125)) - .02);
        base = mix(base, vec3(.86), pn); base = mix(base, uAccent*.9, bx(sdBox(q - vec2(0., .128), vec2(.2, .012)) - .004)*pn);
        base = mix(base, vec3(.01), digits(vec2(q.x/.36 + .5, .5 - (q.y + .012)/.225))*pn);
        vec2 r1 = vec2((-.5 - p.z)*sg/.62 + .5, .5 - (p.y - .57)/.0775), r2 = vec2((-.5 - p.z)*sg/.5 + .5, .5 - (p.y - .475)/.0625), r3 = vec2((0. - p.z)*sg/.66 + .5, .5 - (p.y - .285)/.0825);
        float dk = max(max(dcal(r1, spon(uNum.z)).a, dcal(r2, spon(mod(uNum.z + 5., 14.))).a), dcal(r3, spon(mod(uNum.z + 9., 14.))).a);
        base = mix(base, ink, dk);
      }
      if(sideS < .5 && cab && vExt.z < 1.){ // 車頂大車號：從後方看為正
        float zc = uCab.y - .26; vec2 q = vec2(-p.x/.42 + .5, .5 - (p.z - zc)/.34); if(uCarOpt.z < .5){ float pn = bx(sdBox(vec2(p.x, p.z - zc), vec2(.23, .165)) - .03); base = mix(base, vec3(.86), pn*step(vExt.z, .9)); base = mix(base, vec3(.01), digits(q)*pn); }
      }
      if(top > .5 && !cab && p.z > 1.){ vec2 q = vec2(p.x/.62 + .5, .5 + (p.z - (uCab.x + .52))/.0775); base = mix(base, ink, dcal(q, spon(mod(uNum.z + 3., 14.))).a); }
    }
    // ── 面板縫：引擎蓋、行李箱、車門、保險桿、油箱蓋
    float sd = sideS*(cab ? 0. : 1.)*step(v, .985), lo = cab ? 0. : 1.;
    float zr = max(-zw + .33, -zw + sqrt(max(0., .2116 - (p.y - .33)*(p.y - .33))));
    float hatch = uCab2.z, s0 = 0., w0 = .0052;
    float fF = p.z - (zw - .49 + .03*smoothstep(.5, .28, p.y)), fB = p.z - uCab2.x + (p.y - .6)*.04, fR = p.z - zr, fS = p.y - (uGeo.z + .095);
    float inD = step(fS, 0.) ; 
    s0 = max(s0, LN(fF, w0)*sd*(1. - inD)); s0 = max(s0, LN(fB, w0)*sd*(1. - inD)); s0 = max(s0, LN(fR, w0)*sd*(1. - inD));
    s0 = max(s0, LN(fS, w0)*sd*step(zr, p.z)*step(p.z, zw - .46));
    float fH = v - 1.06, fN = v - 1.105; s0 = max(s0, LN(fH, w0)*lo*step(uCab.x - .06, p.z)*step(1.18, a)); s0 = max(s0, LN(fN, w0)*lo*step(a, 1.18));
    float fJ = a - 1.18; s0 = max(s0, LN(fJ, w0)*lo*step(1.06, v)*step(v, 1.105));
    float fT = v - 1.07, tz = step(p.z, uCab.w + .03); s0 = max(s0, LN(fT, w0)*lo*tz*step(b, 9.)*step(.62, b));
    float bT = b - mix(.62, .7, hatch), yB = p.y - .6; s0 = max(s0, LN(bT, w0)*lo*step(.6, p.y)*step(b, 1.5)*step(v, 1.07)); s0 = max(s0, LN(yB, w0)*lo*step(b, zw > 0. ? 1.19 : 0.)*step(b, 1.5));
    float fA = a - (1.13 + (p.y - .62)*.12); s0 = max(s0, LN(fA, w0)*lo*step(a, 1.5)*step(.6, p.y)*step(v, 1.));
    vec2 fc = vec2(p.z + zw + .02, p.y - .82); float fu = sdBox(fc, vec2(.055, .045)) - .02; s0 = max(s0, LN(fu, w0)*sd*step(p.x, -.4));
    float fG = vExt.z - .955; s0 = max(s0, (cab ? 1. : 0.)*LN(fG, .009)*step(vExt.y, 0.)*step(uCab.w + .1, vExt.w)*step(vExt.w, uCab.x - .12)*.7);
    s0 = max(s0, (cab ? 1. : 0.)*uCab2.z*LN((vExt.w - uCab.z + .02), .008)*step(vExt.y, 0.));
    base *= 1. - s0*.86*body; paint *= 1. - s0; clear *= 1. - s0*.8;
    // ── 黑色飾板：車側下緣、後保桿下段、前下緣
    float dk = max(sideS*bx(p.y - (uGeo.z + .055)), max(bx(p.y - .155)*step(a, 1.7), bx(p.y - mix(.352, uGeo.z + .1, smoothstep(.72, .84, b)))*step(b, 1.7)))*lo;
    if(uCab2.w > 9.5) dk = max(dk, bx(wd - .425)*sideS*lo); // 跨界護弧
    base = mix(base, vec3(.014), dk); rough = mix(rough, .6, dk); clear *= 1. - dk*.75; paint *= 1. - dk;
    // 窗框黑色飾條（豪華款為鍍鉻）、擋風玻璃上緣字樣
    if(g.y > .5){
      base = vec3(.009); rough = .25; paint = 0.;
      if(vExt.y > 0. && uCarOpt.y > .5 && vExt.x < .02){ base = vec3(.72); metal = 1.; rough = .12; }
      if(g.w > .5){ base = st < .5 || st > 2.5 ? uAccent*.9 : vec3(.012); float l2 = dot(base, vec3(.3,.55,.15)); vec2 q = vec2(p.x/.78 + .5, (vExt.w - (uCab.y + .052 + .045*vExt.z*vExt.z))/.1); base = mix(base, l2 > .2 ? vec3(.012) : vec3(.86), dcal(q, vec4(0., .15625, .5, .09375)).a); }
    }
    if(glass > .5){ base = vec3(.006,.008,.01); rough = .1; paint = 0.; tr = 1.; }
    // ── 遠景細節：開口與燈組直接上色
    float broke = max(step(.8, uDmg.x), smoothstep(.3, .7, vDent));
    if(slot > .5){ base = vec3(.006); rough = .8; clear = 0.; paint = 0.; }
    if(hl > .5){ base = vec3(.25,.27,.3); rough = .1; paint = 0.; ecol += vec3(1.,.97,.9)*(.6 + 4.5*uMisc.y)*(1. - broke); }
    // ── 尾燈：燻黑燈殼內有立體燈條；煞車加亮，拋錨閃黃燈
    float tl = AA(-dt);
    if(tl > .01){
      vec3 Vo = transpose(mat3(uModel))*V; vec3 tB = normalize(cross(vec3(0.,1.,0.), on)); if(tB.x*sg < 0.) tB = -tB; vec3 tY = cross(on, tB); if(tY.y < 0.) tY = -tY;
      vec2 q = vec2(b, p.y) - vec2(dot(Vo, tB), dot(Vo, tY))/max(dot(Vo, on), .3)*.018; if(p.x*sg < 0.) q.x = -q.x;
      float d = 9.; int ns = int(uCab2.w + .5); if(ns > 9) ns -= 10; for(int k = 0; k < 6; k++){ if(k >= ns) break; d = min(d, sdSeg(q, uTs[k].xy, uTs[k].zw)); }
      float tube = 1. - smoothstep(.0055, .0055 + max(.003, mpp), d), halo = exp(-d*38.), hz = uDmg.w*step(.5, fract(uCam.w*1.4));
      float rib = .5 + .5*smoothstep(.1, .5, abs(fract(q.x*62.) - .5));
      vec3 lens = vec3(.11,.004,.006)*(.35 + .65*rib); vec3 em = vec3(1.,.035,.02)*(tube*(1.15 + 2.2*uMisc.y + 7.5*uP.z) + halo*(.07 + .3*uMisc.y + 1.5*uP.z));
      em = mix(em, vec3(1.,.42,.02)*(tube*7. + halo*1.5), hz);
      base = mix(base, lens, tl); paint *= 1. - tl; rough = mix(rough, .15, tl); metal *= 1. - tl; ecol += em*tl*(1. - broke*.75);
      float rim = bx(abs(dt + .003) - .0025); base = mix(base, vec3(.008), rim);
    }
    // ── 毀損：刮痕、脫漆、灰塵、玻璃裂痕
    float dw = clamp(vDent, 0., 1.6), wr = uDmg.x, bd = 1. - glass;
    if(dw + wr + dmg > .004){ // 完好的車不必算刮痕與灰塵
    float zone = smoothstep(.12, .55, dw) + wr*.5*smoothstep(.55, .75, CN(p.xz*.3 + p.y*.4, .5).b);
    float sn = CN(vec2(p.z*.55 + p.x*.3, p.y*7.5), 7.5).a, sn2 = CN(vec2(p.z*.9 - p.x*.2, p.y*12.), 12.).g; float fa = clamp(mpp*7.5*9., 0., .3), fb = clamp(mpp*12.*9., 0., .3);
    float lines = clamp((1. - smoothstep(.0, .03 + fa*1.5, abs(sn - .5))) + (1. - smoothstep(.0, .025 + fb*1.5, abs(sn2 - .5)))*.7, 0., 1.); lines = mix(lines, .18, smoothstep(.04, .14, max(fa, fb)));
    float scr = clamp(zone, 0., 1.)*lines*bd; base = mix(base, vec3(.62,.62,.6), scr*.8); metal = max(metal, scr*.7); rough = mix(rough, .35, scr); paint *= 1. - scr;
    float core = smoothstep(.55, 1.05, dw)*smoothstep(.42, .58, CN(p.zy*1.3 + p.x, 1.6).r)*bd; base = mix(base, vec3(.16,.16,.15), core*.9); rough = mix(rough, .8, core); clear *= 1. - core; paint *= 1. - core;
    base *= 1. - smoothstep(.3, 1.3, dw)*.22*bd;
    float dust = dmg*smoothstep(.75, .15, p.y)*(.45 + .55*CN(p.xz*2.3 + p.y, 2.5).g)*bd; base = mix(base, vec3(.3,.25,.19), dust*.6); clear *= 1. - dust*.6; paint *= 1. - dust*.7;
    if(glass > .5){ float crk = clamp(max(max(smoothstep(.25, .65, dw), step(.55, dmg)*g.z), wr), 0., 1.), cn = CN(p.xz*2.1 + p.y*1.7, 2.7).r, cn2 = CN(p.zy*3.3 + p.x, 3.4).g; float cl = clamp((1. - smoothstep(.0, .012, abs(cn - .5))) + (1. - smoothstep(.0, .01, abs(cn2 - .5))), 0., 1.); base = mix(base, vec3(.55,.58,.6), cl*crk*.75 + crk*wr*.18); }
    }
    float fw = clamp(dw*1.6 + wr*.5, 0., .85); vec3 fn = cross(dFdx(vW), dFdy(vW));
    if(fw > .02){ fn = normalize(fn); if(dot(fn, n) < 0.) fn = -fn; n = normalize(mix(n, fn, fw)); }
    // 接地遮蔽：越靠近路面、越朝下越暗
    occ = mix(.42, 1., smoothstep(.06, .62, p.y + on.y*.25)) * mix(.55, 1., smoothstep(.376, .45, wd));
  }
#else
  if(uP.x < 2.5){
    int m = vUV.z > .5 ? int(vUV.z + .5) : 0; bool cabin = uP.y > .5;
    if(m == 0){ // 以頂點色 alpha 區分：霧面、亮面、金屬、賽車服、車色
      base = pow(vCol.rgb, vec3(2.2)); rough = vCol.a > .8 ? .75 : .3; clear = vCol.a > .8 ? 0. : 1.;
      if(vCol.a < .15){ base = uBody; paint = 1.; } else if(vCol.a < .25){ base = uBody*.8; rough = .85; clear = 0.; } else if(vCol.a < .35){ metal = .9; rough = .2; clear = 0.; }
    } else {
      base = vCol.rgb;
      if(m == 1){ // 蜂巢網
        vec2 g = vUV.xy/vec2(.0235, .0205); vec2 r = vec2(1., 1.732), h = r*.5; vec2 aa = mod(g, r) - h, bb = mod(g - h, r) - h; vec2 gv = dot(aa, aa) < dot(bb, bb) ? aa : bb; float e = max(abs(gv.x), abs(gv.x)*.5 + abs(gv.y)*.866), w = max(fwidth(g.x)*1.4, .02);
        float hx = smoothstep(.41 - w, .41 + w, e); base = mix(vec3(.0015), vec3(.03), mix(hx, .28, smoothstep(.35, .9, w))); rough = .35; clear = hx*.6; }
      else if(m == 2){ float k = max(dot(n, V), 0.); base = mix(vec3(.12,.14,.17), vec3(.015,.02,.03), smoothstep(.55, .95, k)); rough = .06; ecol = vec3(1.,.95,.86)*(.05 + .22*smoothstep(.75, .6, k)*smoothstep(.35, .5, k) + pow(k, 1.5)*9.*uMisc.y)*(1. - step(.8, uDmg.x)); }
      else if(m == 3){ base = vec3(.6); ecol = vec3(.93,.97,1.)*(2.1 + 1.6*uMisc.y)*vCol.r*(1. - step(.8, uDmg.x)); clear = .3; }
      else if(m == 4){ base = vec3(.2,.005,.006); ecol = vec3(1.,.03,.02)*(.12 + 1.2*uMisc.y + 5.*uP.z); rough = .15; }
      else if(m == 5){ base = vec3(.5,.16,.01); ecol = vec3(1.,.42,.03)*(.12 + uDmg.w*step(.5, fract(uCam.w*1.4))*7.); rough = .15; }
      else if(m == 6){ vec2 g = (abs(vON.y) > .6 ? vO.xz : abs(vON.x) > .6 ? vO.zy : vO.xy)/.0105; vec2 c = floor(g); float tw = step(.5, fract((c.x + c.y*1.)*.25 + .01)); float f = smoothstep(.9, .3, fwidth(g.x)); base = vec3(mix(.017, mix(.008, .034, tw), f)); rough = .32; }
      else if(m == 7){ metal = 1.; rough = .11; clear = 0.; }
      else if(m == 8){ base = uAccent; paint = .6; }
      else if(m == 9){ vec4 t = texture(uTex1, vUV.xy); if(t.a < .5) discard; if(vUV.y > .9){ base = t.rgb; } else { base = vec3(.72); metal = 1.; rough = .16; clear = 0.; } }
      else if(m == 10){ // 輪胎：胎面溝紋、胎壁字樣
        float r = vUV.y, ang = vUV.x; base = vec3(.0165); rough = .8; clear = 0.; float slow = 1. - clamp(abs(uP.w)*.09, 0., 1.);
        if(r > .325){ float gx = abs(vO.x), gv = step(abs(gx - .028), .005) + step(abs(gx - .07), .005); float tk = step(.06, gx)*step(.86, fract(ang*46. + gx*3.)); base *= 1. - .75*clamp(gv + tk*slow, 0., 1.); }
        else if(r > .24){ vec2 q = vec2(fract(ang*3.)*1.35 - .17, (.301 - r)/.03); base += vec3(.34)*dcal(q, spon(0.)).a*slow*step(0., vO.x) + vec3(.02)*step(abs(r - .262), .0016); }
        base = mix(base, vec3(.12,.1,.08), dmg*.35); }
      else if(m == 11){ metal = .92; rough = vCol.r < .2 ? .3 : .24; clear = vCol.r < .2 ? .8 : .25; base = mix(base, vec3(.2,.17,.13), dmg*.4); }
      else if(m == 12){ float r = vUV.y, ang = vUV.x*6.2831853; float hole = 0.; for(int k = 0; k < 3; k++){ float rr = .104 + float(k)*.024, s = floor((ang + float(k)*.18)/.5236 + .5)*.5236 - float(k)*.18; hole = max(hole, 1. - smoothstep(.0045, .0065, length(vec2(r*cos(ang - s) - rr, r*sin(ang - s))))); }
        base = vec3(.42,.41,.4)*(.8 + .3*texture(uNoise, vec2(r*14., .3)).r)*(1. - hole*.92); metal = .85*(1. - hole); rough = .34; clear = 0.; ecol = vec3(1.,.18,.02)*uP.z*smoothstep(35., 60., uP.w)*.35*(1. - hole); }
      else if(m == 13){ base = dot(uAccent, vec3(1.)) < .15 || dot(uAccent, vec3(.333)) > .6 ? vec3(.55,.012,.012) : uAccent; rough = .35; }
      else if(m == 14){ metal = .8; rough = .4; clear = 0.; float r = vUV.y; base *= mix(.35, 1., smoothstep(.02, .22, abs(fract(vUV.x*5.) - .5))) * step(r, .3); }
      else if(m == 15){ vec2 c = vec2(mod(uNum.z, 2.), floor(mod(uNum.z, 8.)/2.)); base = texture(uTex0, (c + vUV.xy)/vec2(2., 4.)).rgb*.85; rough = .4; clear = .35; base = mix(base, vec3(.3,.25,.19), dmg*.4); ecol = vec3(.5)*base*uMisc.y*.8; }
      else if(m == 16){ vec2 q = vUV.xy; vec3 c = vec3(.012,.016,.022);
        if(q.y < 1.5){ // 數位儀表：轉速燈條、時速、檔位
          float gr = floor(uP.z*.5), rp = uP.z - 2.*gr, bar = step(.06, q.y)*step(q.y, .19)*step(abs(q.x - .5), .47)*step(abs(fract(q.x*20.) - .5), .36);
          c += (q.x > .84 ? vec3(1.,.07,.05) : q.x > .68 ? vec3(1.,.7,.05) : vec3(.18,.85,.45))*bar*(q.x < rp ? 1.1 : .07);
          c += vec3(.93,.97,1.)*num3(vec2((q.x - .34)/.46, 1. - (q.y - .26)/.46), uP.w)*1.2 + vec3(1.,.78,.16)*dcal(vec2((q.x - .1)/.15, 1. - (q.y - .29)/.4), vec4(gr*.1, 0., .1, .15625)).a*1.2;
          c += vec3(.35,.4,.45)*bx(abs(sdBox(q - vec2(.175, .49), vec2(.075, .2)) - .02) - .004) + vec3(.2,.6,.9)*step(abs(q.x - .9), .035)*step(abs(q.y - .5), .215)*step(abs(fract(q.y*14.) - .5), .33)*(q.y < .6 ? .8 : .12);
        }
        else { q.y -= 2.; float road = abs(q.x - .5 - .16*sin(q.y*5.)); c += vec3(.02,.05,.09) + vec3(.3,.75,1.)*(1. - smoothstep(.03, .05, road)) + vec3(1.,.4,.1)*(1. - smoothstep(.05, .07, length(q - vec2(.5 + .16*sin(1.7), .34)))); } base = vec3(.01); ecol = c*(.55 + .35*uMisc.y); rough = .12; clear = .5; }
      else if(m == 21){ metal = 1.; rough = .1; clear = 0.; if(uInside > .5){ // 後照鏡：依車尾方向映出天空、路面與標線
        vec3 fw = uModel[2].xyz, lf = uModel[0].xyz, D = normalize(-fw + lf*(.5 - vUV.x)*.8 + vec3(0.,1.,0.)*(vUV.y - .56)*.3); vec3 c = envAt(D, 0.);
        if(D.y < -.002){ float t = 1.35/-D.y, X = dot(D, lf)*t + (uInside - 1.)*100. - 20., w = t*t*.0009 + .02, L = uSunCol.rgb.g*max(uSun.y, 0.)*.32 + .5*uAmbSky.g, ln = max(clamp(.5 - (abs(abs(X) - .14) - .06)/w, 0., 1.), 0.); vec3 rd = mix(vec3(.075), vec3(.075,.1,.03), smoothstep(5.6, 6.2, abs(X))); rd = mix(rd, vec3(.62,.42,.04), ln*min(1., .3/w)); rd = mix(rd, vec3(.6), clamp(.5 - (abs(abs(X) - 5.) - .07)/w, 0., 1.)*min(1., .3/w)); c = mix(rd*L, c, smoothstep(60., 300., t)); }
        base = vec3(0.); metal = 0.; ecol = c*.8; } }
      else if(m == 17){ base *= .75 + .5*texture(uNoise, vO.xz*7. + vO.y*5.).r; rough = .95; clear = 0.; }
      else if(m == 20){ base = scheme(vO, 1., false, 0., uBody); paint = 1.; }
      else if(m == 19){ float k = pow(1. - clamp(dot(n, V), 0., 1.), 1.5); base = vec3(.01); metal = .55; base = mix(vec3(.5,.18,.03), vec3(.08,.2,.6), k)*.8; rough = .1; }
    }
    if(!cabin) base = mix(base, vec3(.3,.25,.19), dmg*.3*smoothstep(.6, .15, vO.y)*(m == 10 || m == 11 ? 0. : 1.));
    if(cabin) occ = .5; else if(uP.x > 1.5) occ = mix(.45, 1., smoothstep(.04, .5, vO.y + vON.y*.2)); else occ = .62;
  } else { // 修復愛心：寶石紅、邊緣發光
    float fr = pow(1. - min(abs(dot(n, V)), 1.), 2.); base = vec3(.75,.02,.07); rough = .12; ecol = vec3(1.,.1,.2)*(.55 + 2.6*fr) + vec3(1.,.6,.7)*.25;
  }
#endif
  // ── 光照：底漆（漫反射＋金屬漆片）、清漆層、環境反射
  vec3 nc = n; bool inC = PART == 1 && uP.x > 1.5 && uP.x < 2.5 && uP.y > .5;
  if(paint > .01){
    float fd = clamp(1. - mpp*210., 0., 1.); vec3 fl = texture(uNoise, vO.xz*21. + vO.y*13.).rgb - .5; n = normalize(n + fl*.11*fd*paint*(1. - dmg)); base *= mix(1., .74 + .4*max(dot(nc, V), 0.), paint);
  }
  float sh = inC ? .3 : shadowAt(vW, nc), ndv = clamp(dot(nc, V), 0., 1.), ndl = max(dot(n, uSun.xyz), 0.), ndc = max(dot(nc, uSun.xyz), 0.);
  vec3 H = normalize(uSun.xyz + V), sun = uSunCol.rgb*sh, R = reflect(-V, nc);
  vec3 dn = fwidth(nc); float vr = min(dot(dn, dn)*.35, .12), r1 = max(rough, .09), re = sqrt(sqrt(r1*r1*r1*r1 + vr)), rc = sqrt(sqrt(.00021 + vr));
  float f5 = pow(1. - ndv, 5.), Fc = (.04 + .96*f5)*clear; vec3 f0 = mix(vec3(.04), base, metal), F1 = f0 + (max(vec3(1. - re), f0) - f0)*f5;
  vec3 E = envAt(R, metal > .5 ? re : 0.)*mix(.62, 1., sh)*mix(.45, 1., occ); if(inC) E *= .25;
  vec3 dif = base*(1. - metal*.92)*(sun*ndl + ambientL(n)*occ);
  vec3 spec = sun*ndl*min(ggx(max(dot(n, H), 0.), re)*.25, metal > .5 ? 1.6 : 9.)*F1 + E*F1*metal;
  if(paint > .01){ spec += (sun*ndl*ggx(max(dot(n, H), 0.), .5)*.32 + envAt(normalize(R + n), 1.)*.07*occ)*(base*1.25 + .004)*paint; }
  vec3 lit = (dif + spec)*(1. - Fc) + E*Fc*(tr > .5 ? 1.2 : 1.) + sun*ndc*min(ggx(max(dot(nc, H), 0.), rc)*Fc*.25, 7.);
  oCol = vec4(fogged(lit + ecol, vW), 1.);
#endif
}`;
const CAR_SH_VS = GLSL_HEAD + CAR_DEFORM + `layout(location=0) in vec3 aPos; uniform mat4 uModel; void main(){ gl_Position = uViewProj * uModel * vec4(deformCar(aPos), 1.); }`;
const CARM = {};
const PLATES = ['RCA-0139', 'KTG-2026', 'DPB-0812', 'BGS-7701', 'TWN-5168', 'CHH-0907', 'NTO-3388', 'PTG-6060'];
const CAR_NUMS = [39, 26, 17, 88, 7, 52, 63, 95];

// ── 原創車款（外型、性能各不相同；非任何真實車廠車型）
// cabF 擋風玻璃底、roofF 車頂前緣、roofR 車頂後緣、cabR 後窗底（車身局部 z，公尺）
// dsg＝外形：zw 軸距半長、zf／zr 前後懸、roof 側視車頂線 [z, y]；gr/lw/ik/hl/ex/tl＝開口與燈組 [沿輪廓距離, 高度] 四角點
const Q4 = (r, ...q) => ({ q, r });
const CAR_MODELS = [
  { name: '稜線 GT', en: 'RIDGE GT', type: '賽道版四門房車', layout: '前置後驅・2.0 渦輪',
    desc: '本作的招牌賽車：鵝頸式 GT 尾翼、碳纖維前下巴與導流翼片、蜂巢水箱罩。各項表現平均，適合第一次上路。',
    cabF: 0.86, roofF: 0.1, roofR: -0.78, cabR: -1.6, bpil: -0.3, cpil: 99, wing: 'gt', opt: [0, 0, 0, 0], stats: [4, 4, 4, 3], phys: { pow: 1, grip: 1, drag: 1, stab: 1, trac: 0.8 },
    dsg: { wid: 1.012, flare: 0.045, sill: 0.14, nose: 0.05, dome: 0.018, vent: 1, whl: 0, rail: 0.6,
      roof: [[0.93, 0.918], [0.83, 0.972], [0.48, 1.152], [0.12, 1.312], [-0.1, 1.362], [-0.42, 1.38], [-0.78, 1.352], [-1.08, 1.266], [-1.38, 1.118], [-1.58, 1.018], [-1.68, 0.972]],
      gr: Q4(0.022, [-0.33, 0.462], [0.33, 0.462], [0.41, 0.572], [-0.41, 0.572]), grT: 'hex', lw: Q4(0.02, [-0.44, 0.2], [0.44, 0.2], [0.38, 0.352], [-0.38, 0.352]), ik: Q4(0.016, [0.62, 0.218], [0.95, 0.238], [0.92, 0.45], [0.68, 0.41]),
      hl: Q4(0.008, [0.5, 0.612], [0.98, 0.622], [1.09, 0.706], [0.55, 0.668]), proj: [[0.665, 0.643, 0.023], [0.815, 0.654, 0.024]], drl: [{ p: [[0.535, 0.622], [0.75, 0.62], [0.97, 0.626], [1.055, 0.69]], w: 0.01 }], ind: [[0.6, 0.676], [0.8, 0.684], [1.0, 0.7]],
      tl: Q4(0.01, [0.4, 0.795], [0.97, 0.805], [1.03, 0.888], [0.42, 0.872]), ts: [[0.44, 0.858, 0.99, 0.873], [0.43, 0.812, 0.93, 0.82], [0.99, 0.873, 0.93, 0.82]],
      ex: Q4(0.02, [0.34, 0.262], [0.56, 0.262], [0.56, 0.33], [0.36, 0.33]), pipes: [[0.4, 0.034], [0.5, 0.034]], bdF: 0.69 } },
  { name: '颯 S4', en: 'SA S4', type: '四門跑車', layout: '前置四驅・3.0 雙渦輪',
    desc: '低矮的溜背車頂一路延伸到車尾，搭配鴨尾擾流與四出排氣。直線最快，但高速入彎需要提早煞車。',
    cabF: 0.84, roofF: 0.06, roofR: -0.56, cabR: -1.86, bpil: -0.26, cpil: 99, wing: 'duck', opt: [0, 0, 0, 3], stats: [5, 4, 5, 3], phys: { pow: 1.2, grip: 0.98, drag: 0.84, stab: 0.95, trac: 0.97 },
    dsg: { wid: 1.035, zw: 1.42, zf: 2.33, zr: 2.33, flare: 0.05, sill: 0.13, nose: 0.09, lip: 0.055, whl: 1, rail: 0.585, top: [[-2.2, 0.93], [-1.8, 0.968], [-1.36, 0.972], [-0.8, 0.945], [0, 0.926], [0.6, 0.914], [0.9, 0.896], [1.2, 0.858], [1.5, 0.81], [1.8, 0.754], [2, 0.716], [2.15, 0.69]], deck: [[-2.17, 0.955], [-2, 0.978], [-1.8, 0.985], [-1.5, 0.985], [0.6, 0.93], [0.9, 0.918], [1.1, 0.898], [1.4, 0.862], [1.7, 0.816], [1.95, 0.764], [2.1, 0.716]],
      roof: [[0.92, 0.894], [0.8, 0.95], [0.46, 1.1], [0.1, 1.236], [-0.12, 1.282], [-0.42, 1.3], [-0.78, 1.274], [-1.18, 1.19], [-1.56, 1.084], [-1.84, 0.996], [-1.94, 0.955]],
      gr: Q4(0.018, [-0.5, 0.3], [0.5, 0.3], [0.43, 0.43], [-0.43, 0.43]), grT: 'hex', lw: Q4(0.01, [-0.5, 0.186], [0.5, 0.186], [0.48, 0.236], [-0.48, 0.236]), ik: Q4(0.016, [0.72, 0.232], [0.97, 0.25], [0.95, 0.5], [0.78, 0.47]),
      hl: Q4(0.006, [0.46, 0.612], [1.0, 0.632], [1.1, 0.68], [0.5, 0.646]), proj: [[0.64, 0.629, 0.013], [0.745, 0.633, 0.013], [0.85, 0.64, 0.013], [0.955, 0.648, 0.013]], drl: [{ p: [[0.49, 0.642], [0.7, 0.652], [0.95, 0.668], [1.08, 0.678]], w: 0.008 }, { p: [[0.9, 0.62], [0.95, 0.56], [0.965, 0.52]], w: 0.008, o: 0.024 }], ind: null,
      tl: Q4(0.007, [0.0, 0.832], [0.96, 0.822], [1.03, 0.872], [0.0, 0.862]), ts: [[0, 0.847, 0.7, 0.847], [0.7, 0.847, 1.0, 0.862], [0.7, 0.847, 0.95, 0.832]],
      ex: Q4(0.022, [0.42, 0.268], [0.66, 0.268], [0.66, 0.338], [0.42, 0.338]), pipes: [[0.485, 0.036], [0.595, 0.036]], bdF: 0.6, bdR: 0.75, nmY: 0.765, pr: 0.52, pf: 0.36 } },
  { name: '行雲 L8', en: 'XINGYUN L8', type: '豪華旗艦房車', layout: '前置後驅・4.0 V8',
    desc: '長軸距、高車頂、鍍鉻直瀑式水箱罩。車身最重最穩，過彎不容易甩尾，適合長途山路。',
    cabF: 0.93, roofF: 0.18, roofR: -0.98, cabR: -1.76, bpil: -0.34, cpil: 99, wing: 'lip', opt: [0, 1, 0, 3], stats: [4, 3, 4, 5], phys: { pow: 1.1, grip: 0.95, drag: 1.0, stab: 1.4, trac: 0.76 },
    dsg: { wid: 1.03, zw: 1.5, zf: 2.4, zr: 2.46, flare: 0.022, sill: 0.16, nose: -0.03, tail: -0.02, lip: 0.02, whl: 2, rail: 0.615, dome: 0.022, top: [[-2.2, 0.985], [-1.8, 1.012], [-1.36, 1.012], [-0.8, 0.994], [0, 0.98], [0.6, 0.972], [0.9, 0.958], [1.2, 0.928], [1.5, 0.89], [1.8, 0.842], [2, 0.802], [2.15, 0.77]], deck: [[-2.17, 1.0], [-2, 1.022], [-1.8, 1.028], [-1.5, 1.026], [0.6, 0.985], [0.9, 0.982], [1.1, 0.966], [1.4, 0.936], [1.7, 0.896], [1.95, 0.846], [2.1, 0.798]], crease: [[-2.2, 0.84], [-1.5, 0.812], [0, 0.785], [1, 0.768], [1.7, 0.73], [2.1, 0.69]],
      front: [[-0.42, 0.175], [-0.06, 0.155], [-0.012, 0.165], [0, 0.2], [-0.006, 0.28], [-0.008, 0.37], [-0.002, 0.47], [-0.004, 0.57], [-0.014, 0.65], [-0.036, 0.715], [-0.085, 0.768], [-0.17, 0.798]],
      roof: [[1.0, 0.955], [0.9, 1.01], [0.56, 1.196], [0.2, 1.362], [-0.04, 1.426], [-0.42, 1.452], [-0.92, 1.434], [-1.24, 1.352], [-1.54, 1.176], [-1.74, 1.05], [-1.84, 1.0]],
      gr: Q4(0.03, [-0.27, 0.36], [0.27, 0.36], [0.315, 0.665], [-0.315, 0.665]), grT: 'bars', grF: 'chrome', lw: Q4(0.012, [-0.6, 0.205], [0.6, 0.205], [0.56, 0.275], [-0.56, 0.275]), ik: null,
      hl: Q4(0.014, [0.46, 0.582], [1.02, 0.6], [1.12, 0.7], [0.45, 0.682]), proj: [[0.6, 0.636, 0.03], [0.77, 0.642, 0.03]], drl: [{ p: [[0.47, 0.592], [0.47, 0.676], [0.75, 0.692], [1.06, 0.698]], w: 0.012 }], ind: [[0.6, 0.592], [0.95, 0.603]],
      tl: Q4(0.012, [0.52, 0.73], [0.98, 0.735], [1.04, 0.905], [0.5, 0.9]), ts: [[0.555, 0.75, 0.555, 0.882], [0.64, 0.75, 0.64, 0.884], [0.725, 0.752, 0.725, 0.886], [0.81, 0.754, 0.81, 0.888], [0.895, 0.756, 0.9, 0.89]],
      ex: Q4(0.018, [0.46, 0.262], [0.68, 0.262], [0.68, 0.33], [0.46, 0.33]), pipes: [[0.57, 0.04]], exF: 'chrome', bdF: 0.735, bdR: 0.875, nmY: 0.868, nmX: -0.3, pr: 0.7, pf: 0.42 } },
  { name: '疾風 R', en: 'JIFENG R', type: '性能掀背鋼砲', layout: '前置前驅・2.0 渦輪',
    desc: '車身短、掀背車尾陡直，車頂尾翼壓住後輪。極速較低，但轉向最靈活，最適合連續彎道。',
    cabF: 0.92, roofF: 0.2, roofR: -1.32, cabR: -1.76, bpil: -0.3, cpil: 99, wing: 'roof', opt: [0, 0, 0, 1], stats: [3, 5, 3, 3], phys: { pow: 0.9, grip: 1.08, drag: 1.28, stab: 0.9, trac: 0.86 },
    dsg: { wid: 1.0, zw: 1.3, zf: 2.12, zr: 1.96, flare: 0.05, sill: 0.145, nose: 0.02, tail: 0.02, whl: 3, rail: 0.61, wingC: 1, dome: 0.016, top: [[-2.2, 0.95], [-1.8, 0.985], [-1.36, 0.985], [-0.8, 0.975], [0, 0.962], [0.6, 0.952], [0.9, 0.938], [1.2, 0.908], [1.5, 0.868], [1.8, 0.814], [2, 0.77], [2.15, 0.735]], deck: [[-2.17, 0.972], [-2, 0.99], [-1.8, 0.995], [-1.5, 0.996], [0.6, 0.965], [0.9, 0.96], [1.1, 0.944], [1.4, 0.912], [1.7, 0.868], [1.95, 0.812], [2.1, 0.762]],
      roof: [[0.99, 0.93], [0.88, 0.99], [0.55, 1.19], [0.2, 1.36], [-0.04, 1.418], [-0.4, 1.436], [-0.92, 1.42], [-1.32, 1.378], [-1.47, 1.31], [-1.62, 1.165], [-1.75, 1.03], [-1.83, 0.97]],
      gr: Q4(0.012, [-0.4, 0.572], [0.4, 0.572], [0.42, 0.63], [-0.42, 0.63]), grT: 'slats', lw: Q4(0.024, [-0.4, 0.21], [0.4, 0.21], [0.5, 0.42], [-0.5, 0.42]), ik: Q4(0.018, [0.66, 0.225], [0.96, 0.245], [0.93, 0.47], [0.72, 0.42]),
      hl: Q4(0.012, [0.5, 0.585], [0.96, 0.598], [1.07, 0.708], [0.52, 0.668]), proj: [[0.655, 0.63, 0.029], [0.83, 0.645, 0.029]], drl: [{ p: [[0.53, 0.66], [0.75, 0.674], [1.04, 0.7]], w: 0.011 }, { p: [[0.53, 0.66], [0.52, 0.6]], w: 0.011 }], ind: [[0.6, 0.594], [0.92, 0.606]],
      tl: Q4(0.012, [0.46, 0.76], [0.98, 0.77], [1.03, 0.89], [0.5, 0.88]), ts: [[0.5, 0.782, 0.96, 0.79], [0.96, 0.79, 0.995, 0.872], [0.995, 0.872, 0.62, 0.864], [0.62, 0.864, 0.62, 0.826]],
      ex: Q4(0.02, [-0.15, 0.282], [0.15, 0.282], [0.15, 0.352], [-0.15, 0.352]), exC: 1, pipes: [[0.065, 0.038], [-0.065, 0.038]], bdF: 0.7, bdR: 0.8, nmY: 0.79, pr: 0.68 } },
  { name: '旅人 T', en: 'LUREN T', type: '性能旅行車', layout: '前置四驅・2.5 渦輪',
    desc: '長車頂一路延伸到車尾，多了一扇 D 柱側窗。四驅加上較長軸距，各種路面都很穩定。',
    cabF: 0.88, roofF: 0.14, roofR: -1.74, cabR: -2.1, bpil: -0.3, cpil: -1.22, wing: 'roof', opt: [0, 0, 0, 2], stats: [4, 4, 4, 4], phys: { pow: 1.04, grip: 1, drag: 1.08, stab: 1.15, trac: 0.95 },
    dsg: { wid: 1.01, zw: 1.41, zf: 2.3, zr: 2.34, flare: 0.036, sill: 0.165, nose: 0.02, tail: 0.0, clad: 1, whl: 4, rail: 0.612, top: [[-2.2, 0.96], [-1.8, 0.992], [-1.36, 0.99], [-0.8, 0.976], [0, 0.962], [0.6, 0.952], [0.9, 0.936], [1.2, 0.902], [1.5, 0.86], [1.8, 0.806], [2, 0.766], [2.15, 0.735]], deck: [[-2.17, 0.978], [-2, 0.996], [-1.8, 1.002], [-1.5, 1.0], [0.6, 0.966], [0.9, 0.958], [1.1, 0.94], [1.4, 0.906], [1.7, 0.862], [1.95, 0.808], [2.1, 0.76]],
      roof: [[0.95, 0.936], [0.85, 0.99], [0.5, 1.182], [0.14, 1.352], [-0.1, 1.41], [-0.46, 1.432], [-1.05, 1.43], [-1.55, 1.408], [-1.74, 1.386], [-1.87, 1.312], [-1.99, 1.155], [-2.09, 1.03], [-2.18, 0.97]],
      gr: Q4(0.016, [-0.4, 0.462], [0.4, 0.462], [0.44, 0.61], [-0.44, 0.61]), grT: 'slats', lw: Q4(0.014, [-0.54, 0.215], [0.54, 0.215], [0.5, 0.325], [-0.5, 0.325]), ik: Q4(0.014, [0.72, 0.26], [0.96, 0.275], [0.94, 0.42], [0.76, 0.4]),
      hl: Q4(0.01, [0.52, 0.6], [1.0, 0.615], [1.1, 0.7], [0.54, 0.672]), proj: [[0.68, 0.638, 0.027], [0.85, 0.65, 0.027]], drl: [{ p: [[0.545, 0.612], [0.6, 0.662], [0.655, 0.612]], w: 0.01 }, { p: [[0.76, 0.682], [1.07, 0.698]], w: 0.01 }], ind: [[0.76, 0.612], [0.97, 0.624]],
      tl: Q4(0.01, [0.56, 0.7], [0.98, 0.708], [1.03, 0.93], [0.6, 0.925]), ts: [[0.6, 0.722, 0.95, 0.73], [0.6, 0.722, 0.635, 0.905], [0.635, 0.905, 0.995, 0.912], [0.95, 0.73, 0.995, 0.912]],
      ex: Q4(0.02, [0.44, 0.268], [0.66, 0.268], [0.66, 0.336], [0.44, 0.336]), pipes: [[0.5, 0.034], [0.6, 0.034]], bdF: 0.7, bdR: 0.84, nmY: 0.8, nmX: -0.3, pr: 0.69 } },
  { name: '電馳 E', en: 'DIANCHI E', type: '純電房車', layout: '雙馬達四驅・純電',
    desc: '封閉式車頭、全景玻璃車頂、沒有排氣管。電動馬達起步扭力最強，出彎加速特別快，引擎聲也最安靜。',
    cabF: 1.0, roofF: 0.05, roofR: -0.72, cabR: -1.96, bpil: -0.32, cpil: 99, wing: 'lip', opt: [1, 0, 1, 1], stats: [5, 4, 4, 4], phys: { pow: 1.08, grip: 1.01, drag: 0.93, stab: 1.2, ev: 1, trac: 1.02 },
    dsg: { wid: 1.02, zw: 1.47, zf: 2.3, zr: 2.34, flare: 0.034, sill: 0.15, nose: 0.1, lip: 0.035, whl: 5, rail: 0.595, dome: 0.008,
      front: [[-0.42, 0.165], [-0.075, 0.135], [-0.014, 0.146], [0, 0.185], [-0.006, 0.27], [-0.004, 0.36], [0, 0.45], [-0.004, 0.53], [-0.018, 0.6], [-0.048, 0.66], [-0.1, 0.71], [-0.18, 0.744]],
      roof: [[1.08, 0.914], [0.95, 0.974], [0.52, 1.166], [0.06, 1.328], [-0.18, 1.378], [-0.5, 1.39], [-0.88, 1.354], [-1.26, 1.26], [-1.62, 1.136], [-1.92, 1.02], [-2.04, 0.968]],
      gr: null, lw: Q4(0.014, [-0.62, 0.195], [0.62, 0.195], [0.56, 0.29], [-0.56, 0.29]), ik: Q4(0.012, [0.84, 0.25], [0.98, 0.262], [0.97, 0.46], [0.87, 0.44]),
      hl: Q4(0.006, [0.5, 0.622], [1.02, 0.642], [1.1, 0.682], [0.52, 0.656]), proj: [[0.66, 0.64, 0.013], [0.76, 0.645, 0.013], [0.86, 0.651, 0.013]], drl: [{ p: [[0.52, 0.651], [0.8, 0.665], [1.07, 0.68]], w: 0.008 }], ind: null, bar: [0.475, 0.64],
      tl: Q4(0.006, [0.0, 0.818], [0.98, 0.812], [1.05, 0.862], [0.0, 0.856]), ts: [[0, 0.837, 0.72, 0.837], [0.72, 0.837, 1.02, 0.85]],
      ex: null, pipes: [], bdF: 0.56, bdR: 0.75, nmY: 0.765, pr: 0.52, pf: 0.4 } }
];
const STAT_NAMES = ['動力', '操控', '極速', '穩定'];
const SPONSORS = ['RIDGE TIRE', '海風機油 SEABREEZE', '八卦山茶 BAGUA TEA', '島嶼電台 ISLAND FM', '曙光煞車 DAWN BRAKES', '落山風 DOWNSLOPE', '鳳梨田 PINEAPPLE LAB', '139 RIDGE LINE', '大鵬灣 DAPENG BAY', '恆春半島 HENGCHUN', '好天氣 GOOD WEATHER', '稜線機械 RIDGE WORKS', '檳榔林 PALM GROVE', '台灣房車賽 TTR'];
function buildPlateTex() {
  const c = mkCanvas(512, 256), x = c.getContext('2d');
  PLATES.forEach((s, i) => {
    const ox = (i % 2) * 256, oy = (i / 2 | 0) * 64;
    x.fillStyle = '#f4f4ef'; x.fillRect(ox, oy, 256, 64);
    x.strokeStyle = '#111'; x.lineWidth = 4; x.beginPath(); x.roundRect(ox + 4, oy + 4, 248, 56, 7); x.stroke();
    x.fillStyle = '#7a7a76'; x.beginPath(); x.arc(ox + 16, oy + 32, 3.5, 0, TAU); x.arc(ox + 240, oy + 32, 3.5, 0, TAU); x.fill();
    x.font = '800 44px "Saira Condensed","Arial Narrow",Arial,sans-serif'; x.fillStyle = '#111'; x.textAlign = 'center'; x.textBaseline = 'middle';
    x.fillText(s, ox + 128, oy + 35, 210);
  });
  TEX.plate = texFromCanvas(c, { wrap: gl.CLAMP_TO_EDGE });
}
// 塗裝貼紙圖集：車號、賽事字樣、車款名稱、贊助字樣（皆為虛構）、徽飾
function buildLiveryTex() {
  const c = mkCanvas(1024, 1024), x = c.getContext('2d'), CJK = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
  x.fillStyle = '#fff'; x.textAlign = 'center'; x.textBaseline = 'middle';
  x.font = 'italic 900 168px "Saira Condensed","Arial Narrow",Arial,sans-serif'; for (let i = 0; i < 10; i++) x.fillText(String(i), 102.4 * i + 49, 90, 88);
  x.font = '900 76px ' + CJK; x.fillText('台灣房車賽', 256, 210, 490); x.font = 'italic 900 62px "Saira Condensed","Arial Narrow",Arial,sans-serif'; x.fillText('TAIWAN TOURING', 768, 210, 490);
  CAR_MODELS.forEach((m, i) => { x.font = 'italic 800 50px "Saira Condensed","Arial Narrow",Arial,sans-serif'; const s = m.en, X = (i % 2) * 512 + 256, Y = 256 + (i / 2 | 0) * 64 + 34; const w = [...s].map(ch => x.measureText(ch).width + 9), tot = w.reduce((a, b) => a + b, 0); let px = X - tot / 2; x.textAlign = 'left'; [...s].forEach((ch, k) => { x.fillText(ch, px, Y); px += w[k]; }); x.textAlign = 'center'; });
  SPONSORS.forEach((s, i) => { x.font = '900 46px "Saira Condensed","Arial Narrow",' + CJK; x.fillText(s, (i % 2) * 512 + 256, 448 + (i / 2 | 0) * 64 + 34, 480); });
  // 徽飾：山稜與日出
  x.save(); x.translate(48, 976); x.beginPath(); x.arc(0, 0, 48, 0, TAU); x.clip(); x.fillStyle = '#0c1a16'; x.fillRect(-48, -48, 96, 96); x.fillStyle = '#e8b23a'; x.beginPath(); x.arc(8, -8, 14, 0, TAU); x.fill(); x.fillStyle = '#e9eee9'; x.beginPath(); x.moveTo(-48, 20); x.lineTo(-20, -12); x.lineTo(-4, 8); x.lineTo(14, -4); x.lineTo(48, 24); x.lineTo(48, 30); x.lineTo(14, 6); x.lineTo(-3, 18); x.lineTo(-20, 0); x.lineTo(-48, 30); x.closePath(); x.fill(); x.fillStyle = '#c8232c'; x.fillRect(-48, 34, 96, 5); x.restore();
  TEX.livery = texFromCanvas(c, { wrap: gl.CLAMP_TO_EDGE });
}
function buildCarMeshes() {
  buildPlateTex(); buildLiveryTex(); CARM.wheelLow = buildCarWheel(0, 1);
  const far = Q4(0, [90, 90], [90.1, 90], [90.1, 90.1], [90, 90.1]);
  CARM.models = CAR_MODELS.map(sp => {
    const S = carSurface(sp), C = carCabin(S), D = sp.dsg, K = buildCarKit(S, C), mid = buildCarBody(S, C, 2), low = buildCarBody(S, C, 1), q = new Float32Array(56), qr = new Float32Array(7), ts = new Float32Array(24);
    [D.gr, D.lw, D.ik, D.hl, D.ex, D.tl, D.tl2].forEach((Q, i) => { Q = Q || far; qr[i] = Q.r; Q.q.forEach((p, k) => { q[i * 8 + k * 2] = p[0]; q[i * 8 + k * 2 + 1] = p[1]; }); }); D.ts.forEach((t, i) => ts.set(t, i * 4));
    return { sp, A: S.A, zw: S.zw, sill: D.sill || 0.15, q, qr, ts, nts: D.ts.length + (D.clad ? 10 : 0), hatch: sp.wing === 'roof' ? 1 : 0, cab: (C.top - 0.075 - 0.26) / 1.05, body: buildCarBody(S, C, 0), mid, low, sh: carShadowMesh(mid, K.wing, S.zw, D.wid || 1), shLow: carShadowMesh(low, K.wing, S.zw, D.wid || 1), kit: K.kit, glass: K.glass, wheel: buildCarWheel(D.whl, 0) };
  });
  CARM.cabinD = buildCarCabin(true); CARM.cabin = buildCarCabin(false);
  { const mb = new MB(16); mb.lay(-1).col(0, 0, 0, 1); mb.q4([-1.25, 0.03, 2.55], [1.25, 0.03, 2.55], [1.25, 0.03, -2.55], [-1.25, 0.03, -2.55]); CARM.blob = mb.build(); }
  { const mb = new MB(2048), seg = 36; // 方向盤（XY 平面）：平底、碳纖維輻條、換檔燈
    const R = a => { const y = Math.sin(a) * 0.17; return [Math.cos(a) * 0.17, Math.max(y, -0.142)]; };
    for (let s = 0; s < seg; s++) { const a = s / seg * TAU, b = (s + 1) / seg * TAU, P = R(a), Q = R(b), ring = (p, t) => { const l = Math.hypot(p[0], p[1]), nx = p[0] / l, ny = p[1] / l, r = 0.016; return { p: [p[0] + nx * Math.cos(t) * r, p[1] + ny * Math.cos(t) * r, Math.sin(t) * r * 1.15], n: [nx * Math.cos(t), ny * Math.cos(t), Math.sin(t)] }; };
      for (let k = 0; k < 8; k++) { const t = k / 8 * TAU, u = (k + 1) / 8 * TAU, A = ring(P, t), B = ring(Q, t), C2 = ring(Q, u), D2 = ring(P, u); mb.lay(CM.CLOTH).col(0.03, 0.03, 0.032, 1); if (s === (seg >> 2) || s === (seg >> 2) - 1) mb.lay(CM.ACCENT).col(1, 1, 1, 1); facet(mb, [A.p, B.p, C2.p, D2.p], [A.n, B.n, C2.n, D2.n]); } }
    mb.lay(CM.CARBON).col(0.04, 0.04, 0.045, 1); mb.box(0, 0.005, 0.006, 0.155, 0.02, 0.006); mb.box(0, -0.07, 0.006, 0.022, 0.072, 0.006); mb.lay(-1).col(0.13, 0.13, 0.14, 0.6); mb.box(0, 0, -0.004, 0.06, 0.05, 0.014);
    for (const [px, py, r, g, b] of [[0.075, 0.012, 0.9, 0.2, 0.15], [-0.075, 0.012, 0.3, 0.75, 0.35], [0.095, -0.006, 0.9, 0.7, 0.2], [-0.095, -0.006, 0.4, 0.6, 0.95]]) { mb.lay(-1).col(r, g, b, 0.6); mb.box(px, py, -0.004, 0.007, 0.007, 0.006); }
    for (const f of [1, -1]) { // 戴手套的雙手（十點十分位置）與賽車服袖口
      const a = 0.42, hx = f * Math.cos(a) * 0.17, hy = Math.sin(a) * 0.17, T = M4.mul(M4.create(), M4.translate(M4.create(), hx, hy, 0), M4.rotZ(M4.create(), f * (a - 0.1))), G = [0.045, 0.045, 0.05, 1]; mb.m = T;
      mb.lay(-1).col(...G); mb.ellipsoid(f * 0.022, -0.006, -0.022, 0.026, 0.047, 0.021, 14, 9); for (let k = 0; k < 4; k++) { mb.ellipsoid(f * 0.012, 0.028 - k * 0.0215, 0.014, 0.026, 0.0105, 0.014, 9, 6); mb.ellipsoid(f * -0.006, 0.028 - k * 0.0215, 0.018, 0.016, 0.0098, 0.011, 8, 5); } mb.ellipsoid(f * -0.004, 0.035, -0.02, 0.012, 0.03, 0.012, 9, 7);
      mb.lay(CM.ACCENT).col(1, 1, 1, 1); mb.ellipsoid(f * 0.026, 0.0, -0.0375, 0.013, 0.026, 0.007, 10, 6);
      mb.lay(-1).col(...G); mb.ellipsoid(f * 0.04, -0.05, -0.05, 0.03, 0.034, 0.036, 12, 8); mb.lay(-1).col(1, 1, 1, 0.2); mb.ellipsoid(f * 0.062, -0.1, -0.105, 0.037, 0.062, 0.066, 12, 9); mb.ellipsoid(f * 0.085, -0.17, -0.18, 0.046, 0.085, 0.085, 12, 9); mb.m = null; }
    CARM.steer = mb.build(); }
  buildDriverMeshes();
}
// 車主：分段人形，關節在原點，肢段沿 -Y 延伸
function buildDriverMeshes() {
  const D = CARM.drv = {}, mk = f => { const mb = new MB(512); f(mb); return mb.build(); };
  const SUIT = [1, 1, 1, 0.2], SKIN = [0.78, 0.56, 0.43, 1], HAIR = [0.06, 0.05, 0.045, 1], BLACK = [0.03, 0.03, 0.03, 1], WHITE = [0.9, 0.9, 0.88, 1];
  const C = (mb, c) => mb.col(c[0], c[1], c[2], c[3]);
  const LIP = [0.62, 0.36, 0.32, 1], BROW = [0.05, 0.04, 0.035, 1], SOLE = [0.85, 0.85, 0.82, 1], DARK = [0.07, 0.07, 0.08, 0.6];
  D.pelvis = mk(mb => { C(mb, SUIT); mb.ellipsoid(0, 0, 0, 0.17, 0.115, 0.118, 18, 10); C(mb, BLACK); mb.cyl(0, 0.05, 0, 0.168, 0.168, 0.045, 20, false); C(mb, [0.6, 0.6, 0.62, 0.3]); mb.box(0, 0.072, 0.168, 0.03, 0.02, 0.006); });
  D.torso = mk(mb => { C(mb, SUIT); mb.ellipsoid(0, 0.25, 0, 0.19, 0.29, 0.125, 20, 12); mb.ellipsoid(0, 0.44, 0, 0.21, 0.085, 0.125, 18, 8);
    // 胸前白色飾條、側邊深色拼接、拉鍊
    C(mb, WHITE); mb.box(0.075, 0.3, 0.118, 0.022, 0.2, 0.01); mb.box(-0.075, 0.3, 0.118, 0.022, 0.2, 0.01);
    C(mb, DARK); for (const sx of [-1, 1]) mb.ellipsoid(sx * 0.17, 0.24, 0, 0.03, 0.22, 0.1, 8, 8);
    C(mb, [0.5, 0.5, 0.52, 0.3]); mb.box(0, 0.28, 0.124, 0.006, 0.2, 0.005);
    // 立領
    C(mb, BLACK); mb.cyl(0, 0.49, 0, 0.075, 0.068, 0.07, 16, false); C(mb, SUIT); mb.cyl(0, 0.47, 0, 0.082, 0.078, 0.03, 16, false); });
  D.head = mk(mb => { C(mb, SKIN); mb.cyl(0, 0, 0, 0.05, 0.048, 0.07, 14, false);
    mb.ellipsoid(0, 0.14, 0.01, 0.09, 0.115, 0.1, 22, 16);
    mb.ellipsoid(0, 0.08, 0.04, 0.072, 0.05, 0.07, 14, 8);                     // 下顎
    mb.ellipsoid(0, 0.125, 0.104, 0.017, 0.03, 0.022, 8, 6); mb.ellipsoid(0, 0.105, 0.11, 0.022, 0.012, 0.014, 8, 4); // 鼻樑、鼻頭
    for (const sx of [-1, 1]) { mb.ellipsoid(sx * 0.09, 0.135, 0, 0.014, 0.027, 0.02, 8, 6); mb.ellipsoid(sx * 0.05, 0.11, 0.075, 0.025, 0.018, 0.02, 8, 4);
      C(mb, WHITE); mb.ellipsoid(sx * 0.036, 0.155, 0.088, 0.016, 0.009, 0.008, 8, 4); C(mb, BLACK); mb.ellipsoid(sx * 0.036, 0.155, 0.094, 0.008, 0.008, 0.004, 6, 4);
      C(mb, BROW); mb.ellipsoid(sx * 0.038, 0.176, 0.091, 0.022, 0.0055, 0.006, 6, 3); C(mb, SKIN); }
    C(mb, LIP); mb.ellipsoid(0, 0.078, 0.095, 0.024, 0.007, 0.008, 8, 4);
    C(mb, HAIR); mb.ellipsoid(0, 0.19, -0.01, 0.097, 0.078, 0.106, 18, 10); mb.ellipsoid(0, 0.14, -0.045, 0.094, 0.095, 0.075, 16, 8);
    for (const sx of [-1, 1]) mb.ellipsoid(sx * 0.082, 0.16, 0.02, 0.018, 0.05, 0.05, 8, 5); });
  D.uarm = mk(mb => { C(mb, SUIT); mb.ellipsoid(0, -0.01, 0, 0.068, 0.06, 0.068, 12, 6); mb.ellipsoid(0, -0.14, 0, 0.058, 0.17, 0.058, 14, 9); C(mb, WHITE); mb.cyl(0, -0.2, 0, 0.056, 0.054, 0.025, 12, false); });
  D.farm = mk(mb => { C(mb, SUIT); mb.ellipsoid(0, -0.12, 0, 0.048, 0.15, 0.048, 14, 9); C(mb, BLACK); mb.cyl(0, -0.27, 0, 0.042, 0.045, 0.04, 12, false);
    // 手套：掌、四指、拇指
    mb.ellipsoid(0, -0.3, 0.0, 0.045, 0.05, 0.022, 10, 6);
    for (let f = 0; f < 4; f++) mb.ellipsoid(-0.027 + f * 0.018, -0.355, 0.002, 0.0085, 0.03, 0.009, 6, 4);
    mb.ellipsoid(0.042, -0.29, 0.014, 0.011, 0.028, 0.011, 6, 4); });
  D.thigh = mk(mb => { C(mb, SUIT); mb.ellipsoid(0, -0.22, 0, 0.085, 0.26, 0.09, 14, 9); C(mb, DARK); mb.ellipsoid(0, -0.44, 0.03, 0.06, 0.05, 0.06, 10, 5); });
  D.shin = mk(mb => { C(mb, SUIT); mb.ellipsoid(0, -0.2, 0, 0.065, 0.24, 0.068, 14, 9);
    // 賽車鞋：鞋身、鞋底
    C(mb, BLACK); mb.ellipsoid(0, -0.42, 0.05, 0.055, 0.05, 0.125, 14, 8); mb.cyl(0, -0.42, 0, 0.055, 0.06, 0.06, 12, false);
    C(mb, SOLE); mb.box(0, -0.462, 0.05, 0.05, 0.008, 0.12); });
}
const LIVERIES = [
  { name: '稜線紅', body: [0.4, 0.008, 0.012], accent: [0.86, 0.86, 0.84] }, { name: '茶園綠', body: [0.008, 0.115, 0.05], accent: [0.85, 0.6, 0.05] },
  { name: '晨霧白', body: [0.74, 0.74, 0.72], accent: [0.02, 0.09, 0.42] }, { name: '柏油黑', body: [0.011, 0.011, 0.014], accent: [0.85, 0.22, 0.01] },
  { name: '標線黃', body: [0.76, 0.42, 0.006], accent: [0.015, 0.015, 0.016] }, { name: '海峽藍', body: [0.006, 0.06, 0.34], accent: [0.85, 0.85, 0.86] },
  { name: '紅土橙', body: [0.66, 0.11, 0.006], accent: [0.015, 0.015, 0.016] }, { name: '銀灰', body: [0.27, 0.28, 0.3], accent: [0.62, 0.02, 0.025] }
];
const _cm = M4.create(), _wm = M4.create(), _t1 = M4.create(), _t2 = M4.create();
function carMatrix(c, out) {
  const cy = Math.cos(c.yaw), sy = Math.sin(c.yaw), cp = Math.cos(c.pitch), sp = Math.sin(c.pitch), cr = Math.cos(c.roll), sr = Math.sin(c.roll);
  const fx = sy * cp, fy = sp, fz = cy * cp;         // forward
  const lx = cy, ly = 0, lz = -sy;                   // left
  const ux = fy * lz - fz * ly, uy = fz * lx - fx * lz, uz = fx * ly - fy * lx; // up = f × l
  const rx = lx * cr + ux * sr, ry = ly * cr + uy * sr, rz = lz * cr + uz * sr;
  const vx = ux * cr - lx * sr, vy = uy * cr - ly * sr, vz = uz * cr - lz * sr;
  return M4.fromBasis(out, rx, ry, rz, vx, vy, vz, fx, fy, fz, c.x, c.y + (c.heave || 0), c.z);
}
// 毀損參數
const DMG_MAX = 15;
const _noDent = new Float32Array(40);
function wreckOf(c) { const k = c.dmg || 0; return k >= DMG_MAX ? 1 : k >= DMG_MAX - 1 ? 0.85 : k >= DMG_MAX - 4 ? (k - (DMG_MAX - 5)) * 0.08 : 0; }
function setDamageUniforms(c, P) {
  const w = wreckOf(c), on = w > 0 || !!c.dents; if (on) gl.uniform4fv(P.u('uDent[0]'), c.dents || _noDent);
  gl.uniform4f(P.u('uDmg'), w, (c.dmg || 0) / DMG_MAX, on ? 1 : 0, c.broken ? 1 : 0);
}
// 細節等級：3＝十公尺內、2＝可看進車內的近車、1＝中距離（不透明玻璃、簡化車身）、0＝遠車
const carNear = () => REN.q === QUALITY.high ? 27 : REN.q === QUALITY.med ? 21 : REN.q === QUALITY.low ? 12 : 0;
function carLod(c) { const d = c.ld = Math.hypot(c.x - CAM.pos[0], c.y - CAM.pos[1], c.z - CAM.pos[2]) * CAM.fov / 1.05, n = carNear(); return d < n ? (d < 10 ? 3 : 2) : d < n * 0.8 + 22 ? 1 : 0; }
const drawM = m => { gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, m.itype, 0); };
function setCarUniforms(c, P, M, lod, inside) {
  const sp = M.sp, o = sp.opt;
  gl.uniform4f(P.u('uCab'), sp.cabF, sp.roofF, sp.roofR, sp.cabR); gl.uniform4f(P.u('uCab2'), sp.bpil, sp.cpil, M.hatch, M.nts); gl.uniform4f(P.u('uCarOpt'), o[0], o[1], o[2], o[3]);
  gl.uniform4f(P.u('uGeo'), M.A, M.zw, M.sill, Math.min(2, lod)); gl.uniform4fv(P.u('uQ[0]'), M.q); gl.uniform1fv(P.u('uQr[0]'), M.qr); gl.uniform4fv(P.u('uTs[0]'), M.ts);
  const i = (c.idx || 0) % 8, k = CAR_NUMS[i]; gl.uniform3f(P.u('uNum'), k / 10 | 0, k % 10, i); gl.uniform3fv(P.u('uBody'), c.liv.body); gl.uniform3fv(P.u('uAccent'), c.liv.accent); gl.uniform1f(P.u('uInside'), inside ? 1 + clamp((c.d || 0) + 20, 0, 40) / 100 : 0);
}
const drawN = (m, n) => { gl.bindVertexArray(m.vao); gl.drawElementsInstanced(gl.TRIANGLES, m.count, m.itype, 0, n); };
// 四個車輪的矩陣送進 uInst：0～3 不轉（碟盤、卡鉗），4～7 會轉（胎、輪圈）
const _wi = new Float32Array(128), _whub = M4.create();
function sendWheels(c, M, P) {
  const wr = wreckOf(c);
  for (let w = 0; w < 4; w++) {
    const front = w < 2, sx = (w & 1) ? -1 : 1;
    const wx = sx * CARGEO.track * (M.sp.dsg.wid || 1), wz = front ? M.zw : -M.zw;
    M4.translate(_t1, wx, CARGEO.wr - (c.heave || 0) * 0.6 - (c.bp || 0) * wz - (c.br || 0) * wx, wz); M4.mul(_wm, _cm, _t1); // 扣掉車身的俯仰、側傾，輪胎貼著路面
    { const st = c.sv === undefined ? c.steer : c.sv; if (front && st) M4.mul(_wm, _wm, M4.rotY(_t2, st)); }
    if (wr > 0.5 && w === 0) M4.mul(_wm, _wm, M4.rotZ(_t2, 0.24 * wr)); // 全毀時左前輪外傾、右後輪內傾
    if (wr > 0.5 && w === 3) M4.mul(_wm, _wm, M4.rotZ(_t2, 0.12 * wr));
    if (sx < 0) M4.mul(_wm, _wm, M4.rotY(_t2, PI));
    M4.mul(_whub, _wm, M4.rotX(_t2, (c.spin || 0) * sx)); _wi.set(_wm, w * 16); _wi.set(_whub, 64 + w * 16);
  }
  gl.uniformMatrix4fv(P.u('uInst[0]'), false, _wi);
}
// 畫一串車。車身和零件是兩個著色器，所以先畫完全部車身、再畫全部零件，只切換一次
function drawCarList(L, inside) {
  const start = (c, P, mode) => { const M = CARM.models[c.model || 0]; carMatrix(c, _cm); setCarUniforms(c, P, M, c.lod, inside); gl.uniform4f(P.u('uP'), mode, 0, c.brakeLight || 0, c.v || 0); gl.uniformMatrix4fv(P.u('uModel'), false, _cm); setDamageUniforms(c, P); return M; };
  let P = useProg(PROGS.car); if (inside) { bindTex(0, TEX.plate); bindTex(1, TEX.livery); }
  for (const c of L) { c.lod = inside ? 3 : carLod(c); const M = start(c, P, 0); drawM(c.lod > 2 ? M.body : c.lod > 1 ? M.mid : M.low); }
  P = useProg(PROGS.carkit);
  for (const c of L) {
    const lod = c.lod, M = start(c, P, 2), W = lod > 1 && c.ld < carNear() * 0.65 ? M.wheel : CARM.wheelLow;
    drawPart(M.kit, lod > 0 ? 0 : M.kit.wing0, M.kit.count); // 遠車只畫尾翼
    if (lod > 1) { // 內裝（可從車窗看到；車內視角共用，只差沒有車手）
      gl.uniform4f(P.u('uDmg'), 0, 0, 0, 0); if (inside) gl.uniform4f(P.u('uP'), 2, 1, sat((c.rpm - 1000) / 6400) * 0.999 + 2 * (c.gear || 1), Math.abs(c.v || 0) * 3.6); else gl.uniform4f(P.u('uP'), 2, 1, 0, 0);
      if (!inside) { M4.translate(_t1, 0, 0.26 * (1 - M.cab), 0); _t1[5] = M.cab; M4.mul(_t1, _cm, _t1); gl.uniformMatrix4fv(P.u('uModel'), false, _t1); }
      drawM(inside ? CARM.cabin : CARM.cabinD);
      if (inside) { M4.mul(_t1, _cm, M4.translate(_t2, 0.36, 0.888, 0.372)); M4.mul(_t1, _t1, M4.rotX(_t2, -0.35)); M4.mul(_t1, _t1, M4.rotZ(_t2, -0.8 * Math.tanh(((c.sv === undefined ? c.steer : c.sv) || 0) * 3)) /* 轉到約 45 度為止：再多，手臂會抬到鏡頭前擋住路 */); gl.uniformMatrix4fv(P.u('uModel'), false, _t1); drawM(CARM.steer); return; }
    }
    gl.uniform4f(P.u('uDmg'), 0, (c.dmg || 0) / DMG_MAX, 0, 0); gl.uniform4f(P.u('uP'), 1, 0, c.brakeLight || 0, c.v || 0);
    sendWheels(c, M, P); const m = P.u('uMulti'); if (W.hub) { gl.uniform1i(m, 1); drawN(W.hub, 4); } gl.uniform1i(m, 5); drawN(W.spin, 4); gl.uniform1i(m, 0);
  }
}
// 半透明層：接地陰影（全部一次畫）→ 輪圈旋轉模糊 → 車窗與燈殼（由遠到近）
const _gl = [];
function drawCarsGlass() {
  _gl.length = 0;
  for (const c of GAME.cars) { if (c === GAME.player && REN.cockpitOn) continue; if (!c.lod || !sphereInFrustum(CAM.planes, c.x, c.y + 0.7, c.z, 3.4)) continue; c.camD = (c.x - CAM.pos[0]) ** 2 + (c.z - CAM.pos[2]) ** 2; _gl.push(c); }
  if (!_gl.length) return; _gl.sort((a, b) => b.camD - a.camD);
  const P = useProg(PROGS.carglass), mu = P.u('uMulti'); bindTex(0, TEX.plate); bindTex(1, TEX.livery); gl.uniform4f(P.u('uDmg'), 0, 0, 0, 0);
  let n = 0; for (const c of _gl) { const lift = Math.abs(c.roll || 0) + (c.air ? 1 : 0); if (lift >= 0.35 || n > 7) continue; carMatrix(c, _cm); _wi.set(_cm, n * 16); _wi[n * 16 + 3] = 1 - lift * 2.5; _wi[n * 16 + 7] = CARM.models[c.model || 0].zw; n++; }
  if (n) { gl.uniformMatrix4fv(P.u('uInst[0]'), false, _wi); gl.uniform4f(P.u('uP'), 8, 0, 0, 0); gl.uniform1i(mu, 1); gl.enable(gl.POLYGON_OFFSET_FILL); gl.polygonOffset(-3, -6); drawN(CARM.blob, n); gl.disable(gl.POLYGON_OFFSET_FILL); gl.uniform1i(mu, 0); }
  gl.enable(gl.CULL_FACE);
  for (const c of _gl) {
    if (c.lod < 2) continue;
    const M = CARM.models[c.model || 0], bl = smooth(9, 24, Math.abs(c.v || 0)), B = c.lod > 2 ? M.body : M.mid; carMatrix(c, _cm); setCarUniforms(c, P, M, c.lod, false); gl.uniformMatrix4fv(P.u('uModel'), false, _cm); setDamageUniforms(c, P);
    if (bl > 0.02 && c.ld < carNear() * 0.65) { gl.uniform4f(P.u('uP'), 7, bl, 0, c.v); sendWheels(c, M, P); gl.uniform1i(mu, 1); drawN(M.wheel.blur, 4); gl.uniform1i(mu, 0); }
    gl.uniform4f(P.u('uP'), 6, 0, 0, 0); drawM(M.glass);
    gl.uniform4f(P.u('uP'), 5, 0, 0, 0); drawPart(B, B.cab0, B.count);
  }
  gl.disable(gl.CULL_FACE);
}
// 拋錨後站在車旁、雙手一攤的車主
const _dr = M4.create(), _dj = M4.create(), _dk = M4.create(), _dl = M4.create(), _dt = M4.create(), _dtr = {};
function driverRoot(c, out) {
  const t = trackAt(c.s, _dtr), lx = Math.cos(c.yaw), lz = -Math.sin(c.yaw), fx = Math.sin(c.yaw), fz = Math.cos(c.yaw);
  // 站在靠路中央的一側
  let side = Math.sign(lx * (-c.d * t.nx) + lz * (-c.d * t.nz)) || 1; if (Math.abs(c.d) < 0.8) side = 1;
  const px = c.x + lx * side * 1.85 + fx * 0.5, pz = c.z + lz * side * 1.85 + fz * 0.5, py = groundY(px, pz);
  // 面向外側並略朝車頭
  let hx = lx * side * 0.75 + fx * 0.6, hz = lz * side * 0.75 + fz * 0.6; const hl = Math.hypot(hx, hz); hx /= hl; hz /= hl;
  return M4.fromBasis(out, hz, 0, -hx, 0, 1, 0, hx, 0, hz, px, py, pz);
}
function drawDriver(c, P, shadow) {
  const D = CARM.drv, t = c.brokenT || 0;
  const part = (m, M) => { gl.uniformMatrix4fv(P.u('uModel'), false, M); gl.bindVertexArray(m.vao); gl.drawElements(gl.TRIANGLES, m.count, m.itype, 0); };
  gl.uniform4f(P.u('uDmg'), 0, 0, 0, 0); if (!shadow) { gl.uniform4f(P.u('uP'), 2, 0, 0, 0); gl.uniform3fv(P.u('uBody'), c.liv.body); }
  driverRoot(c, _dr);
  const shrug = 0.5 + 0.5 * Math.sin(t * 2.3 - 1.2), f = shrug * shrug * (3 - 2 * shrug);
  const shakeE = Math.max(0, Math.sin(t * 0.7 + 0.8)), look = smooth(0.2, 0.9, Math.sin(t * 0.45 + 2.0));
  // 雙腿
  for (const sx of [-1, 1]) {
    M4.mul(_dj, _dr, M4.translate(_dt, sx * 0.1, 0.93, 0)); M4.mul(_dj, _dj, M4.rotZ(_dt, sx * 0.06));
    part(D.thigh, _dj);
    M4.mul(_dk, _dj, M4.translate(_dt, 0, -0.46, 0)); M4.mul(_dk, _dk, M4.rotZ(_dt, -sx * 0.05));
    part(D.shin, _dk);
  }
  M4.mul(_dj, _dr, M4.translate(_dt, 0, 0.95, 0)); part(D.pelvis, _dj);
  // 軀幹：吸氣聳肩時略後仰
  M4.mul(_dj, _dj, M4.rotX(_dt, -0.05 - 0.04 * f));
  part(D.torso, _dj);
  // 頭：側傾、搖頭、不時回頭看車
  M4.mul(_dk, _dj, M4.translate(_dt, 0, 0.53 + 0.02 * f, 0));
  M4.mul(_dk, _dk, M4.rotY(_dt, -look * 0.9 + 0.28 * Math.sin(t * 6.5) * shakeE));
  M4.mul(_dk, _dk, M4.rotZ(_dt, 0.16 * Math.sin(t * 0.9) + 0.1 * f)); M4.mul(_dk, _dk, M4.rotX(_dt, 0.12 * f - 0.05));
  part(D.head, _dk);
  // 雙臂：上臂外張、手肘彎曲、前臂往外上攤開、掌心朝上
  for (const sx of [-1, 1]) {
    M4.mul(_dk, _dj, M4.translate(_dt, sx * 0.2, 0.45 + 0.05 * f, 0));
    M4.mul(_dk, _dk, M4.rotZ(_dt, sx * (0.38 + 0.18 * f))); M4.mul(_dk, _dk, M4.rotX(_dt, -0.22));
    part(D.uarm, _dk);
    M4.mul(_dl, _dk, M4.translate(_dt, 0, -0.29, 0));
    M4.mul(_dl, _dl, M4.rotX(_dt, -1.45 - 0.25 * f)); M4.mul(_dl, _dl, M4.rotZ(_dt, sx * (0.45 + 0.55 * f))); M4.mul(_dl, _dl, M4.rotY(_dt, sx * (0.9 + 0.3 * f)));
    part(D.farm, _dl);
  }
}
