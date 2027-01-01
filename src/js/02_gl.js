// ───────────────────────── WebGL2 helpers ─────────────────────────
let gl = null;
const CAPS = { floatRT: false, halfRT: false, aniso: null, maxAniso: 1, floatLinear: false };
const RES = { on: false, list: [] };
function freeWorld() { gl.bindVertexArray(null); for (const r of RES.list) { if (r[0]) gl.deleteVertexArray(r[1]); else gl.deleteBuffer(r[1]); } RES.list = []; }
const TEXU = { noise: 5, sky: 6, sh0: 7, sh1: 8 };

const GLERR = { msg: '' }; // 瀏覽器說明建立失敗的原因（開不起來時顯示給人看）
function initGL(canvas) {
  canvas.addEventListener('webglcontextcreationerror', e => { GLERR.msg = e.statusMessage || GLERR.msg; });
  const a = { antialias: false, alpha: false, depth: false, stencil: false, preserveDrawingBuffer: false };
  // 指定要高效能顯示卡而建立失敗時，不指定再試一次
  gl = canvas.getContext('webgl2', { ...a, powerPreference: 'high-performance' }) || canvas.getContext('webgl2', a);
  if (!gl) return false;
  CAPS.floatRT = !!gl.getExtension('EXT_color_buffer_float');
  CAPS.halfRT = !!gl.getExtension('EXT_color_buffer_half_float') || CAPS.floatRT;
  CAPS.floatLinear = !!gl.getExtension('OES_texture_float_linear');
  CAPS.aniso = gl.getExtension('EXT_texture_filter_anisotropic');
  if (CAPS.aniso) CAPS.maxAniso = Math.min(8, gl.getParameter(CAPS.aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT));
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  // 路線資源追蹤：切換路線時釋放
  const cb = gl.createBuffer.bind(gl), cv = gl.createVertexArray.bind(gl);
  gl.createBuffer = () => { const b = cb(); if (RES.on) RES.list.push([0, b]); return b; };
  gl.createVertexArray = () => { const v = cv(); if (RES.on) RES.list.push([1, v]); return v; };
  return true;
}

const GLSL_HEAD = `#version 300 es
precision highp float;
precision highp int;
precision highp sampler2DShadow;
precision highp sampler2DArray;
layout(std140) uniform Frame {
  mat4 uViewProj;
  mat4 uShadowM0;
  mat4 uShadowM1;
  vec4 uCam;      // xyz camera, w time
  vec4 uSun;      // xyz direction to sun, w shadow enable
  vec4 uSunCol;   // rgb sun radiance, w exposure
  vec4 uAmbSky;   // rgb, w wind
  vec4 uAmbGnd;   // rgb, w canopy ambient darkening
  vec4 uFog;      // x density, y falloff, z base height, w haze density
  vec4 uFogCol;   // rgb tint, w unused
  vec4 uShadowP;  // x texel0, y texel1, z radius0, w radius1
  vec4 uMisc;     // y 夜間亮燈程度，其餘未用
};
`;
const GLSL_LIGHT = `
uniform sampler2D uSkyLUT;
uniform sampler2DShadow uSh0;
uniform sampler2DShadow uSh1;
uniform sampler2D uNoise;
vec2 skyUV(vec3 d){ return vec2(atan(d.x, d.z)*0.15915494+0.5, sqrt(clamp(d.y,0.,1.))*0.96+0.02); }
vec3 skyAt(vec3 d){ return textureLod(uSkyLUT, skyUV(d), 0.).rgb; }
vec3 fogColor(vec3 dir){
  vec3 hd = normalize(vec3(dir.x, 0.03 + max(dir.y,0.)*0.6, dir.z));
  vec3 c = skyAt(hd) * uFogCol.rgb; float l = dot(c, vec3(.3,.5,.2));
  return mix(c, vec3(l*1.08 + .02)*vec3(.97,1.,1.03), uFogCol.w);
}
// 場景畫布用 R11G11B10F（每點 4 位元組，比 RGBA16F 省一半記憶體頻寬）；寫入前加上和它的階距一樣小的抖動，平滑的天空與霧才不會出現色階
vec3 dith(vec3 c){ return c*(1. + (fract(52.9829189*fract(dot(gl_FragCoord.xy, vec2(.06711056,.00583715)))) - .5)*vec3(.0156,.0156,.0312)); }
vec3 fogged(vec3 col, vec3 wp){
  vec3 v = wp - uCam.xyz; float d = length(v); vec3 dir = v/max(d,1e-3);
  float k = uFog.y; float t = k*dir.y*d;
  float integ = abs(t) > 1e-3 ? (1.-exp(-t))/t : 1.0 - 0.5*t;
  float od = uFog.x * exp(min(-k*(uCam.y-uFog.z), 3.0)) * d * integ + uFog.w * d;
  float f = 1.0 - exp(-od);
  return dith(mix(col, fogColor(dir), f));
}
// 陰影取樣一律用 textureLod：不需要微分，編譯器才能真的跳過不走的分支（texture() 會被提到分支外，每次都全部取樣）
float pcf9(sampler2DShadow s, vec3 c, float ts){
  float r = 0.;
  for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++) r += textureLod(s, vec3(c.xy + vec2(float(x),float(y))*ts*1.1, c.z), 0.);
  return r/9.;
}
float pcf4(sampler2DShadow s, vec3 c, float ts){
  float r = textureLod(s, vec3(c.xy + vec2(-.5,-.5)*ts, c.z), 0.) + textureLod(s, vec3(c.xy + vec2(.5,-.5)*ts, c.z), 0.)
          + textureLod(s, vec3(c.xy + vec2(-.5,.5)*ts, c.z), 0.) + textureLod(s, vec3(c.xy + vec2(.5,.5)*ts, c.z), 0.);
  return r*.25;
}
float shadowAt(vec3 wp, vec3 n){
  if(uSun.w < .5) return 1.;
  vec3 q0 = (uShadowM0 * vec4(wp + n*0.05, 1.)).xyz; vec2 e0 = min(q0.xy, 1.-q0.xy);
  float in0 = q0.z < 1. && q0.z > 0. ? smoothstep(0.0, 0.06, min(e0.x, e0.y)) : 0., s = 1.;
  if(in0 < 1.){ // 近景陰影範圍之外才查遠景那一張
    vec3 q1 = (uShadowM1 * vec4(wp + n*0.35, 1.)).xyz; vec2 e1 = min(q1.xy, 1.-q1.xy);
    float in1 = q1.z < 1. && q1.z > 0. ? smoothstep(0.0, 0.08, min(e1.x, e1.y)) : 0.;
    if(in1 > 0.) s = mix(1., pcf4(uSh1, vec3(q1.xy, q1.z - 0.0012), uShadowP.y), in1);
  }
  if(in0 > 0.) s = mix(s, pcf9(uSh0, vec3(q0.xy, q0.z - 0.0005), uShadowP.x), in0);
  return s;
}
vec3 ambientL(vec3 n){
  float h = n.y*0.5+0.5;
  vec3 a = mix(uAmbGnd.rgb, uAmbSky.rgb, h);
  // 朝太陽方位的一側天空較亮；朝下的面接收地面反彈的暖色日光
  vec3 sh = normalize(vec3(uSun.x, 0., uSun.z) + vec3(1e-4));
  float sk = max(uSun.y, 0.);
  a += uSunCol.rgb * (0.03*max(dot(n, sh), 0.)*(0.4 + 0.6*h) + 0.045*sk*(1.-h)*vec3(1., .9, .75));
  return a;
}
// 菲涅耳五次方（先夾範圍：點積略大於 1 時 pow 會變成 NaN，畫面出現黑點）
float fres5(float c){ c = 1. - clamp(c, 0., 1.); float q = c*c; return q*q*c; }
float ggx(float ndh, float rough){ float a = rough*rough; float a2 = a*a; float d = ndh*ndh*(a2-1.)+1.; return a2/(3.14159*d*d); }
`;

const PROGS = {};
// 著色器先全部送出編譯與連結（瀏覽器會在背景平行處理），第一次使用時才檢查結果；逐一等待會讓開機多花好幾秒
function mkProg(name, vs, fs) {
  const p = gl.createProgram();
  const sh = [[gl.VERTEX_SHADER, vs], [gl.FRAGMENT_SHADER, fs]].map(([type, src]) => {
    const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s); gl.attachShader(p, s); return [s, src];
  });
  gl.linkProgram(p);
  const P = { p, name, locs: {}, sh };
  P.u = n => (n in P.locs) ? P.locs[n] : (P.locs[n] = gl.getUniformLocation(p, n));
  return PROGS[name] = P;
}
function checkProg(P) {
  const { p, name, sh } = P; P.sh = null;
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) {
    let log = gl.getProgramInfoLog(p) || '';
    for (const [s, src] of sh) if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) { log = gl.getShaderInfoLog(s) || log; console.error('SHADER ERROR [' + name + ']\n' + log + '\n' + src.split('\n').map((l, i) => (i + 1) + ': ' + l).join('\n').slice(0, 6000)); }
    throw new Error('shader ' + name + ': ' + log);
  }
  for (const [s] of sh) gl.deleteShader(s);
  const bi = gl.getUniformBlockIndex(p, 'Frame');
  if (bi !== gl.INVALID_INDEX && bi !== -1) gl.uniformBlockBinding(p, bi, 0);
  gl.useProgram(p);
  const fixed = { uNoise: TEXU.noise, uSkyLUT: TEXU.sky, uSh0: TEXU.sh0, uSh1: TEXU.sh1, uTex0: 0, uTex1: 1, uTex2: 2, uTex3: 3 };
  for (const k in fixed) { const l = P.u(k); if (l) gl.uniform1i(l, fixed[k]); }
}
// 等剩下的著色器編完（不卡住畫面，載入條仍會動）
async function progsReady() {
  const ex = gl.getExtension('KHR_parallel_shader_compile');
  for (const k in PROGS) { const P = PROGS[k]; while (ex && P.sh && !gl.getProgramParameter(P.p, ex.COMPLETION_STATUS_KHR)) await new Promise(r => setTimeout(r, 12)); if (P.sh) checkProg(P); }
}
function useProg(P) { if (P.sh) checkProg(P); gl.useProgram(P.p); return P; }

// generic VAO: attribs = [{loc,data,size,type?,norm?,div?,int?}], idx
// 各項頂點資料交錯排進同一個緩衝區。分成 3～6 份的話，顯示驅動程式每幀要登記的資料區多好幾倍，光登記就很耗處理器
function interleave(attribs) {
  let w = 0; const lay = attribs.map(a => { const type = a.type || gl.FLOAT, n = type === gl.FLOAT ? a.size : 1, L = { loc: a.loc, size: a.size, type, norm: !!a.norm, at: w, n }; w += n; return L; }); // 以 4 位元組為單位；位元組型的屬性一律 4 個一組
  const nv = Math.floor(attribs[0].data.length / attribs[0].size), out = new Uint32Array(nv * w);
  attribs.forEach((a, k) => { const n = lay[k].n, src = new Uint32Array(a.data.buffer, a.data.byteOffset, nv * n), end = nv * n; let p = lay[k].at;
    if (n === 3) for (let q = 0; q < end; q += 3, p += w) { out[p] = src[q]; out[p + 1] = src[q + 1]; out[p + 2] = src[q + 2]; } else if (n === 1) for (let q = 0; q < end; q++, p += w) out[p] = src[q];
    else for (let q = 0; q < end; q += n, p += w) for (let e = 0; e < n; e++) out[p + e] = src[q + e]; });
  return { data: out, nv, stride: w * 4, lay };
}
function bindLayout(I) { for (const L of I.lay) { gl.enableVertexAttribArray(L.loc); gl.vertexAttribPointer(L.loc, L.size, L.type, L.norm, I.stride, L.at * 4); } }
function mkVAO(attribs, idx) {
  const I = interleave(attribs), vao = gl.createVertexArray(), vb = gl.createBuffer();
  gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, I.data, gl.STATIC_DRAW); bindLayout(I);
  let ib = null, itype = gl.UNSIGNED_SHORT, count = 0;
  if (idx) {
    ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);
    itype = idx instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT; count = idx.length;
  }
  gl.bindVertexArray(null); I.data = null;
  return { vao, vb, I, ib, itype, count };
}
// 併批：同一種格式的許多靜態模型放進同一個大緩衝區。畫的時候不必切換資料來源，相鄰的部分還會自動接成一次畫完。
// add 的 groups 把索引分成幾類，同一類的排在一起；part.g ＝ 各類的 [起點, 數量, 起點, 數量…]
class Arena {
  constructor() { this.parts = []; this.nv = 0; this.ni = 0; }
  add(attribs, groups) {
    const p = { I: interleave(attribs), groups, base: this.nv, g: [], count: 0 };
    for (const q of groups) p.count += q.length; this.nv += p.I.nv; this.ni += p.count; this.parts.push(p); return p;
  }
  build() {
    if (!this.nv) return null;
    const I = this.parts[0].I, big = this.nv > 65535, idx = big ? new Uint32Array(this.ni) : new Uint16Array(this.ni), vao = gl.createVertexArray(), vb = gl.createBuffer(), ib = gl.createBuffer();
    gl.bindVertexArray(vao); gl.bindBuffer(gl.ARRAY_BUFFER, vb); gl.bufferData(gl.ARRAY_BUFFER, this.nv * I.stride, gl.STATIC_DRAW); bindLayout(I);
    for (const p of this.parts) gl.bufferSubData(gl.ARRAY_BUFFER, p.base * I.stride, p.I.data);
    let o = 0; for (let k = 0; k < this.parts[0].groups.length; k++) for (const p of this.parts) { const q = p.groups[k], b = p.base, n = q.length; p.g.push(o, n); for (let e = 0; e < n; e++) idx[o++] = q[e] + b; }
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW); gl.bindVertexArray(null);
    for (const p of this.parts) p.I = p.groups = null; I.data = null;
    return { vao, vb, I, ib, itype: big ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, count: o };
  }
}
// 收集要畫的索引範圍（首尾相接的自動合併），再一次送出
const _run = [];
function runAdd(o, n) { const k = _run.length; if (!n) return; if (k && _run[k - 2] + _run[k - 1] === o) _run[k - 1] += n; else _run.push(o, n); }
function runDraw(m) {
  if (!_run.length) return;
  const z = m.itype === gl.UNSIGNED_INT ? 4 : 2; gl.bindVertexArray(m.vao);
  for (let k = 0; k < _run.length; k += 2) { gl.drawElements(gl.TRIANGLES, _run[k + 1], m.itype, _run[k] * z); REN.stats.tris += _run[k + 1] / 3; }
  _run.length = 0;
}

// ───────────────────────── static mesh builder ─────────────────────────
const ringTab = seg => RING_T[seg] || (RING_T[seg] = Float64Array.from({ length: seg * 2 + 2 }, (_, k) => (k & 1 ? Math.sin : Math.cos)((k >> 1) / seg * TAU))), RING_T = []; // 圓周各分段的 [cos, sin]：上萬個圓柱、橢球共用
class MB {
  constructor(cap = 2048) {
    this.cap = cap; this.icap = cap * 3;
    this.p = new Float32Array(cap * 3); this.n = new Float32Array(cap * 3); this.t = new Float32Array(cap * 3);
    this.c = new Uint8Array(cap * 4); this.i = new Uint32Array(this.icap);
    this.nv = 0; this.ni = 0;
    this.k = new Uint8Array(cap); this.g = 0;   // 每個三角形的分組：1＝封閉實體（背面看不到，可剔除）、2＝小零件（影子看不出來）
    this.cr = 255; this.cg = 255; this.cb = 255; this.ca = 255; this.layer = -1;
    this.m = null; this.tmp = [0, 0, 0];
  }
  _grow() {
    const cap = this.cap * 2;
    const g = (A, old, k) => { const a = new A(cap * k); a.set(old); return a; };
    this.p = g(Float32Array, this.p, 3); this.n = g(Float32Array, this.n, 3); this.t = g(Float32Array, this.t, 3); this.c = g(Uint8Array, this.c, 4);
    this.cap = cap;
  }
  _growI() { const a = new Uint32Array(this.icap * 2); a.set(this.i); this.i = a; this.icap *= 2; const k = new Uint8Array(this.icap / 3 + 1); k.set(this.k); this.k = k; }
  solid(small) { const m = this.m; return (m && m[0] * (m[5] * m[10] - m[6] * m[9]) - m[4] * (m[1] * m[10] - m[2] * m[9]) + m[8] * (m[1] * m[6] - m[2] * m[5]) < 0 ? 0 : 1) | (small ? 2 : 0); } // 鏡像過的座標正反面會對調，不剔除
  col(r, g, b, a = 1) { this.cr = sat(r) * 255 | 0; this.cg = sat(g) * 255 | 0; this.cb = sat(b) * 255 | 0; this.ca = sat(a) * 255 | 0; return this; }
  hex(h, a = 1) { return this.col((h >> 16 & 255) / 255, (h >> 8 & 255) / 255, (h & 255) / 255, a); }
  lay(l) { this.layer = l; return this; }
  v(x, y, z, nx, ny, nz, u = 0, v = 0) {
    if (this.nv >= this.cap) this._grow();
    const k = this.nv, m = this.m;
    if (m) {
      const px = m[0] * x + m[4] * y + m[8] * z + m[12], py = m[1] * x + m[5] * y + m[9] * z + m[13], pz = m[2] * x + m[6] * y + m[10] * z + m[14];
      const qx = m[0] * nx + m[4] * ny + m[8] * nz, qy = m[1] * nx + m[5] * ny + m[9] * nz, qz = m[2] * nx + m[6] * ny + m[10] * nz;
      const l = Math.sqrt(qx * qx + qy * qy + qz * qz) || 1;
      x = px; y = py; z = pz; nx = qx / l; ny = qy / l; nz = qz / l;
    }
    const { p, n, t, c } = this, i = k * 3, j = k * 4;
    p[i] = x; p[i + 1] = y; p[i + 2] = z; n[i] = nx; n[i + 1] = ny; n[i + 2] = nz; t[i] = u; t[i + 1] = v; t[i + 2] = this.layer;
    c[j] = this.cr; c[j + 1] = this.cg; c[j + 2] = this.cb; c[j + 3] = this.ca;
    return this.nv++;
  }
  tri(a, b, c) { if (this.ni + 3 > this.icap) this._growI(); this.k[this.ni / 3] = this.g; this.i[this.ni++] = a; this.i[this.ni++] = b; this.i[this.ni++] = c; }
  quad(a, b, c, d) { if (this.ni + 6 > this.icap) this._growI(); const i = this.i, t = this.ni / 3; this.k[t] = this.k[t + 1] = this.g; i[this.ni++] = a; i[this.ni++] = b; i[this.ni++] = c; i[this.ni++] = a; i[this.ni++] = c; i[this.ni++] = d; }
  // flat quad from 4 points (ccw seen from the normal side), uv rect
  q4(a, b, c, d, u0 = 0, v0 = 0, u1 = 1, v1 = 1) {
    const ux = b[0] - a[0], uy = b[1] - a[1], uz = b[2] - a[2], vx = d[0] - a[0], vy = d[1] - a[1], vz = d[2] - a[2];
    let nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; const l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1; nx /= l; ny /= l; nz /= l;
    const i0 = this.v(a[0], a[1], a[2], nx, ny, nz, u0, v0), i1 = this.v(b[0], b[1], b[2], nx, ny, nz, u1, v0),
      i2 = this.v(c[0], c[1], c[2], nx, ny, nz, u1, v1), i3 = this.v(d[0], d[1], d[2], nx, ny, nz, u0, v1);
    this.quad(i0, i1, i2, i3);
  }
  // axis-aligned box centred at (cx,cy,cz) with half sizes; uvm = metres per uv unit (0 → 0..1 per face)
  box(cx, cy, cz, hx, hy, hz, uvm = 0, faces = 63) {
    if (this.lo && (hx < 0.0085) + (hy < 0.0085) + (hz < 0.0085) > 1) return; // 簡化版不畫細鐵條
    const x0 = cx - hx, x1 = cx + hx, y0 = cy - hy, y1 = cy + hy, z0 = cz - hz, z1 = cz + hz;
    // 六面都有才能省略背面；缺了幾面的盒子會看到內側，要雙面畫（faces 加 64＝缺的那幾面確定看不到，例如貼牆的一面）
    this.g = this.solid(Math.max(hx, hy, hz) < 0.13 || (hx < 0.032) + (hy < 0.032) + (hz < 0.032) > 1) & ((faces & 63) === 63 || faces & 64 ? 3 : 2);
    const U = (w) => uvm ? w / uvm : 1;
    if (faces & 1) this.q4([x1, y0, z1], [x1, y0, z0], [x1, y1, z0], [x1, y1, z1], 0, 0, U(hz * 2), U(hy * 2)); // +X
    if (faces & 2) this.q4([x0, y0, z0], [x0, y0, z1], [x0, y1, z1], [x0, y1, z0], 0, 0, U(hz * 2), U(hy * 2)); // -X
    if (faces & 4) this.q4([x0, y1, z1], [x1, y1, z1], [x1, y1, z0], [x0, y1, z0], 0, 0, U(hx * 2), U(hz * 2)); // +Y
    if (faces & 8) this.q4([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], 0, 0, U(hx * 2), U(hz * 2)); // -Y
    if (faces & 16) this.q4([x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1], 0, 0, U(hx * 2), U(hy * 2)); // +Z
    if (faces & 32) this.q4([x1, y0, z0], [x0, y0, z0], [x0, y1, z0], [x1, y1, z0], 0, 0, U(hx * 2), U(hy * 2)); // -Z
    this.g = 0;
  }
  // 沿 Y 軸的圓柱、圓錐。有頂蓋就省略背面；離地、會從下面看到的要加底蓋（capBot）
  cyl(cx, y0, cz, r0, r1, h, seg = 10, capTop = true, capBot = false, vScale = 1) {
    if (this.lo) seg = Math.max(4, Math.ceil(seg * 0.5));
    this.g = capTop || r1 < 0.001 ? this.solid(Math.max(r0, r1) < 0.032 || Math.max(r0, r1, h) < 0.13) : 0;
    const base = this.nv, T = ringTab(seg), sl = (r0 - r1) / h, nl = Math.hypot(1, sl);
    for (let i = 0; i <= seg; i++) {
      const c = T[i * 2], s = T[i * 2 + 1];
      this.v(cx + c * r0, y0, cz + s * r0, c / nl, sl / nl, s / nl, i / seg * 2, 0);
      this.v(cx + c * r1, y0 + h, cz + s * r1, c / nl, sl / nl, s / nl, i / seg * 2, h * vScale);
    }
    for (let i = 0; i < seg; i++) { const a = base + i * 2; this.quad(a, a + 1, a + 3, a + 2); }
    if (capTop && r1 > 0.001) { const c0 = this.v(cx, y0 + h, cz, 0, 1, 0, .5, .5); const b = this.nv; for (let i = 0; i <= seg; i++) this.v(cx + T[i * 2] * r1, y0 + h, cz + T[i * 2 + 1] * r1, 0, 1, 0, .5, .5); for (let i = 0; i < seg; i++) this.tri(c0, b + i + 1, b + i); }
    if (capBot) { const c0 = this.v(cx, y0, cz, 0, -1, 0, .5, .5); const b = this.nv; for (let i = 0; i <= seg; i++) this.v(cx + T[i * 2] * r0, y0, cz + T[i * 2 + 1] * r0, 0, -1, 0, .5, .5); for (let i = 0; i < seg; i++) this.tri(c0, b + i, b + i + 1); }
    this.g = 0;
  }
  // surface of revolution around Y. profile = [[r,y],...] bottom→top
  lathe(cx, cy, cz, prof, seg = 16, sx = 1, sz = 1) {
    const base = this.nv, np = prof.length, T = ringTab(seg);
    for (let j = 0; j < np; j++) {
      const a = prof[Math.max(0, j - 1)], b = prof[Math.min(np - 1, j + 1)];
      let dr = b[0] - a[0], dy = b[1] - a[1]; const l = Math.hypot(dr, dy) || 1; const nr = dy / l, ny = -dr / l;
      for (let i = 0; i <= seg; i++) {
        const c = T[i * 2], s = T[i * 2 + 1];
        this.v(cx + c * prof[j][0] * sx, cy + prof[j][1], cz + s * prof[j][0] * sz, c * nr, ny, s * nr, i / seg, j / (np - 1));
      }
    }
    for (let j = 0; j < np - 1; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; this.quad(a, a + seg + 1, a + seg + 2, a + 1); }
  }
  ellipsoid(cx, cy, cz, rx, ry, rz, seg = 14, rings = 9) {
    if (this.lo) { if (Math.max(rx, ry, rz) < 0.045) return; seg = Math.max(5, Math.round(seg * 0.5)); rings = Math.max(3, Math.round(rings * 0.5)); }
    const base = this.nv, T = ringTab(seg);
    for (let j = 0; j <= rings; j++) {
      const ph = -PI / 2 + j / rings * PI, cp = Math.cos(ph), sp = Math.sin(ph);
      for (let i = 0; i <= seg; i++) {
        const c = T[i * 2], s = T[i * 2 + 1], nx = c * cp / rx, ny = sp / ry, nz = s * cp / rz, l = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1;
        this.v(cx + c * cp * rx, cy + sp * ry, cz + s * cp * rz, nx / l, ny / l, nz / l, i / seg, j / rings);
      }
    }
    this.g = this.solid(Math.max(rx, ry, rz) < 0.13);
    for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { const a = base + j * (seg + 1) + i; this.quad(a, a + seg + 1, a + seg + 2, a + 1); }
    this.g = 0;
  }
  append(o) { // append another MB (already transformed)
    const base = this.nv;
    while (this.nv + o.nv > this.cap) this._grow();
    while (this.ni + o.ni > this.icap) this._growI();
    this.p.set(o.p.subarray(0, o.nv * 3), this.nv * 3); this.n.set(o.n.subarray(0, o.nv * 3), this.nv * 3);
    this.t.set(o.t.subarray(0, o.nv * 3), this.nv * 3); this.c.set(o.c.subarray(0, o.nv * 4), this.nv * 4);
    for (let k = 0; k < o.ni; k++) this.i[this.ni + k] = o.i[k] + base;
    this.k.set(o.k.subarray(0, o.ni / 3), this.ni / 3);
    this.nv += o.nv; this.ni += o.ni;
  }
  bounds() {
    let x0 = 1e9, y0 = 1e9, z0 = 1e9, x1 = -1e9, y1 = -1e9, z1 = -1e9; const p = this.p;
    for (let k = 0; k < this.nv; k++) { const x = p[k * 3], y = p[k * 3 + 1], z = p[k * 3 + 2]; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; if (z < z0) z0 = z; if (z > z1) z1 = z; }
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, cz = (z0 + z1) / 2;
    return { cx, cy, cz, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 };
  }
  // 依分組重排三角形 →〔實體小零件｜實體｜雙面｜雙面小零件〕，畫面分「剔除背面」「雙面」兩段畫，陰影只畫中間兩段
  _sort() {
    const { i: I, k: K, ni } = this, src = new Uint32Array(ni), cut = [0], at = [0, 0, 0, 0]; let o = 0;
    for (let t = 0; t < ni; t += 3) at[K[t / 3]] += 3;
    for (const g of [3, 1, 0, 2]) { const n = at[g]; at[g] = o; o += n; cut.push(o); }
    for (let t = 0; t < ni; t += 3) { const g = K[t / 3], b = at[g]; src[b] = I[t]; src[b + 1] = I[t + 1]; src[b + 2] = I[t + 2]; at[g] = b + 3; }
    return { src, cut };
  }
  _attr(small) {
    const nv = this.nv, n = this.n; let q = null;
    if (small) { q = new Int8Array(nv * 4); for (let a = 0, b = 0; a < nv * 4; a += 4, b += 3) { q[a] = Math.round(n[b] * 127); q[a + 1] = Math.round(n[b + 1] * 127); q[a + 2] = Math.round(n[b + 2] * 127); } }
    return [{ loc: 0, data: this.p.subarray(0, nv * 3), size: 3 }, small ? { loc: 1, data: q, size: 4, type: gl.BYTE, norm: true } : { loc: 1, data: n.subarray(0, nv * 3), size: 3 },
      { loc: 2, data: this.t.subarray(0, nv * 3), size: 3 }, { loc: 3, data: this.c.subarray(0, nv * 4), size: 4, type: gl.UNSIGNED_BYTE, norm: true }];
  }
  // sorted：靜態場景用（分組排序、法線壓成位元組）
  build(sorted) {
    if (!this.nv) return null;
    const q = sorted ? this._sort() : null, src = q ? q.src : this.i.subarray(0, this.ni);
    const m = mkVAO(this._attr(sorted), this.nv < 65536 ? new Uint16Array(src) : new Uint32Array(src));
    Object.assign(m, this.bounds()); m.cut = q && q.cut;
    return m;
  }
  // 併入大緩衝區（Arena），分組同上
  pack(ar) {
    if (!this.nv) return null;
    const { src, cut } = this._sort(); return Object.assign(ar.add(this._attr(true), [0, 1, 2, 3].map(k => src.subarray(cut[k], cut[k + 1]))), this.bounds());
  }
}

// ───────────────────────── textures & framebuffers ─────────────────────────
function texParams(target, o) {
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, o.wrap || gl.REPEAT);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, o.wrapT || o.wrap || gl.REPEAT);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, o.min || (o.mip === false ? gl.LINEAR : gl.LINEAR_MIPMAP_LINEAR));
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, o.mag || gl.LINEAR);
  if (CAPS.aniso && o.aniso !== false && o.mip !== false) gl.texParameterf(target, CAPS.aniso.TEXTURE_MAX_ANISOTROPY_EXT, o.aniso || CAPS.maxAniso);
}
function texFromCanvas(cv, o = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, o.srgb === false ? gl.RGBA8 : gl.SRGB8_ALPHA8, gl.RGBA, gl.UNSIGNED_BYTE, cv);
  texParams(gl.TEXTURE_2D, o);
  if (o.mip !== false) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
function texFromData(w, h, data, o = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texImage2D(gl.TEXTURE_2D, 0, o.srgb ? gl.SRGB8_ALPHA8 : gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  texParams(gl.TEXTURE_2D, o);
  if (o.mip !== false) gl.generateMipmap(gl.TEXTURE_2D);
  return t;
}
// layers: array of canvases or Uint8Array RGBA (all size×size)
function texArray(layers, w, h, o = {}) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, t);
  const levels = o.mip === false ? 1 : Math.floor(Math.log2(Math.max(w, h))) + 1;
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, levels, o.srgb === false ? gl.RGBA8 : gl.SRGB8_ALPHA8, w, h, layers.length + (o.extra || 0)); // extra：預留給之後才補上的圖層
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  // flipV：畫布直接上傳時畫布頂端是 v=0，但路牌／建築／路面噴字的模型貼圖座標都以「v=1 在上」寫成（見 canvasPixels），
  // 不翻轉的話所有中文字會上下顛倒，所以這幾組貼圖上傳前先把畫布上下翻成 v=1 在頂端。
  layers.forEach((L, i) => gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, i, w, h, 1, gl.RGBA, gl.UNSIGNED_BYTE, o.flipV && L instanceof HTMLCanvasElement ? canvasPixels(L) : L)); // 一張一張處理，不要全部的像素同時占著記憶體
  texParams(gl.TEXTURE_2D_ARRAY, o);
  if (o.mip !== false) gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  return t;
}
function bindTex(unit, tex, target) { gl.activeTexture(gl.TEXTURE0 + unit); gl.bindTexture(target || gl.TEXTURE_2D, tex); }

function mkColorTex(w, h, hdr, linear = true, alpha = false, mono = false) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  if (mono) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, w, h, 0, gl.RED, gl.UNSIGNED_BYTE, null);
  else if (hdr && CAPS.floatRT && !alpha) gl.texImage2D(gl.TEXTURE_2D, 0, gl.R11F_G11F_B10F, w, h, 0, gl.RGB, gl.HALF_FLOAT, null);
  else if (hdr && CAPS.halfRT) gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA16F, w, h, 0, gl.RGBA, gl.HALF_FLOAT, null);
  else gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, linear ? gl.LINEAR : gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}
function mkFBO(w, h, o = {}) {
  const f = { w, h, fb: gl.createFramebuffer(), tex: null, depth: null };
  gl.bindFramebuffer(gl.FRAMEBUFFER, f.fb);
  f.tex = mkColorTex(w, h, o.hdr !== false, true, !!o.a, !!o.mono);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, f.tex, 0);
  if (o.depthTex) { // 可取樣的深度貼圖（SSAO、光束遮罩用）
    f.dtex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, f.dtex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, w, h, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
    for (const [k, v] of [[gl.TEXTURE_MIN_FILTER, gl.NEAREST], [gl.TEXTURE_MAG_FILTER, gl.NEAREST], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, f.dtex, 0);
  } else if (o.depth) {
    f.depth = gl.createRenderbuffer();
    gl.bindRenderbuffer(gl.RENDERBUFFER, f.depth);
    gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, w, h);
    gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, f.depth);
  }
  f.ok = gl.checkFramebufferStatus(gl.FRAMEBUFFER) === gl.FRAMEBUFFER_COMPLETE;
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return f;
}
function delFBO(f) {
  if (!f) return;
  gl.deleteFramebuffer(f.fb);
  if (f.tex) gl.deleteTexture(f.tex);
  if (f.dtex) gl.deleteTexture(f.dtex);
  if (f.depth) gl.deleteRenderbuffer(f.depth);
}
function mkShadowMap(size, sizeY = size) {
  const s = { size, sizeY, fb: gl.createFramebuffer(), tex: gl.createTexture() };
  gl.bindTexture(gl.TEXTURE_2D, s.tex);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.DEPTH_COMPONENT24, size, sizeY, 0, gl.DEPTH_COMPONENT, gl.UNSIGNED_INT, null);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_MODE, gl.COMPARE_REF_TO_TEXTURE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_COMPARE_FUNC, gl.LEQUAL);
  gl.bindFramebuffer(gl.FRAMEBUFFER, s.fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.TEXTURE_2D, s.tex, 0);
  gl.drawBuffers([gl.NONE]); gl.readBuffer(gl.NONE);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  return s;
}
// fullscreen triangle
let FSQ = null;
function drawFSQ() {
  if (!FSQ) FSQ = mkVAO([{ loc: 0, data: new Float32Array([-1, -1, 3, -1, -1, 3]), size: 2 }], null);
  gl.bindVertexArray(FSQ.vao); gl.drawArrays(gl.TRIANGLES, 0, 3);
}
const FSQ_VS = `#version 300 es
layout(location=0) in vec2 aPos; out vec2 vUV;
void main(){ vUV = aPos*0.5+0.5; gl_Position = vec4(aPos, 0., 1.); }`;
