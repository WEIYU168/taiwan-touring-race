// ───────────────────────── 植被：樹木、草叢、茶園、鳳梨田 ─────────────────────────
const VEG = { sv: [], chunks: [], CHS: 30, bill: null, impTex: null, cover: {}, stats: {} };
const VEG_VS = (defs) => GLSL_HEAD + defs + 'uniform sampler2D uNoise;' + GLSL_ALP + `
layout(location=0) in vec3 aPos; layout(location=1) in vec3 aNrm; layout(location=2) in vec3 aUV; layout(location=3) in vec4 aCol;
layout(location=5) in vec4 iA; layout(location=6) in vec4 iB;
uniform vec4 uFade; // x near, y far (距離縮放), z wind scale
uniform vec4 uGrass; // 地被：x 乾枯度、y 啟用（與地表著色同一套色塊）、w 箭竹叢（iB.z、w 改放坡面的法線）
out vec3 vW; out vec3 vN; out vec3 vUV; out vec4 vCol; out float vFade;
void main(){
  float c = cos(iB.x), s = sin(iB.x);
  vec3 p = aPos * iA.w; p.y += aPos.z * iA.w * iB.w * step(uGrass.w, .5);
  vec3 base = iA.xyz;
  float dist = distance(base, uCam.xyz);
  float k = 1. - smoothstep(uFade.x, uFade.y, dist);
  p *= mix(.0, 1., k);
  vec3 w = vec3(c*p.x + s*p.z, p.y, -s*p.x + c*p.z) + base;
  vec3 n = vec3(c*aNrm.x + s*aNrm.z, aNrm.y, -s*aNrm.x + c*aNrm.z);
  float sw = aCol.a * uAmbSky.w * uFade.z, t = uCam.w, ph = dot(base.xz, vec2(.13,.11));
  vec2 wind = vec2(sin(t*1.25 + ph + w.y*.31), cos(t*1.07 + ph*1.3 + w.x*.23)) * .07;
  wind += vec2(sin(t*3.9 + w.x*2.1 + w.y*1.7), sin(t*3.4 + w.z*1.9 + w.y)) * .018;
  w.xz += wind * sw * (.4 + p.y*.16);
  vW = w; vN = n; vUV = aUV; vCol = aCol; vCol.rgb *= mix(vec3(.86,.9,.86), vec3(1.1,1.07,1.02), iB.y); vFade = iB.z;
  if(uGrass.w > .5){ vN = normalize(vec3(iB.z, 1., iB.w) + n*.22); vFade = 1.; vCol.rgb = aCol.rgb*sqrt(alpGrass(base.xz, 0.)*2.9)*mix(.9, 1.1, iB.y); }
  else if(uGrass.y > .5){ float dry = clamp(uGrass.x + (textureLod(uNoise, base.xz/330., 0.).r - .5)*.9 + (textureLod(uNoise, base.xz/61., 0.).b - .5)*.5, 0., 1.); vCol.rgb *= sqrt(mix(vec3(.64,.71,.68), vec3(1.16,.89,.96), dry)*1.5); }
  gl_Position = uViewProj * vec4(w, 1.);
}`;
const VEG_FS = (defs) => GLSL_HEAD + defs + GLSL_LIGHT + `
uniform sampler2DArray uTex0;
in vec3 vW; in vec3 vN; in vec3 vUV; in vec4 vCol; in float vFade; uniform float uPre; uniform vec4 uFade;
out vec4 oCol;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
void main(){
  vec4 t = texture(uTex0, vUV);
  float opaque = max(step(11.5, vUV.z)*step(vUV.z, 14.5), step(21.5, vUV.z)*step(vUV.z, 22.5));
  float a = max(t.a, opaque);
  vec2 dx = dFdx(vUV.xy)*256., dy = dFdy(vUV.xy)*256.; float lod = .5*log2(max(dot(dx,dx), dot(dy,dy)) + 1e-6);
  float thr = mix(.46, .2, clamp(lod*.3, 0., 1.));
#ifdef SHADOW
  if(a < thr) discard; oCol = vec4(0.);
#else
#ifdef BAKE
  if(a < thr) discard;
#else
  if(uFade.w > .5){ vec3 g = cross(dFdx(vW), dFdy(vW)), v = uCam.xyz - vW; if(opaque < .5 && abs(dot(g, v)) < .13*length(g)*length(v)) a = 0.; if(a < thr) discard; } // 高山針葉樹的枝條卡片：正好側對鏡頭時不畫，才不會變成一條細線
  if(uPre > .5){ if(a < thr || vFade < .99 && ign(gl_FragCoord.xy) > vFade) discard; if(uPre < 1.5){ oCol = vec4(0.); return; } } // uPre：1 只留深度、0 深度已畫好只上色、2 一次畫完
#endif
  vec3 base = t.rgb * vCol.rgb*vCol.rgb*1.7;
  base = mix(vec3(dot(base, vec3(.3,.58,.12)))*vec3(1.05,1.,.84), base, mix(.7, .78, opaque)); // 葉色彩度收斂
#ifdef BAKE
  oCol = vec4(base, 1.);
#else
  vec3 n = normalize(vN); vec3 V = normalize(uCam.xyz - vW);
  float ndl = dot(n, uSun.xyz);
  float wrap = max((ndl + .42)/1.42, 0.);
  float sh = mix(mix(.2, 0., opaque), 1., shadowAt(vW, n*.6)); // 葉層透光：樹蔭內仍有部分日光
  float back = pow(max(dot(-V, uSun.xyz), 0.), 4.) * (1.-opaque);
  vec3 lit = base * (uSunCol.rgb * wrap * sh + ambientL(n) * mix(.8, 1.05, wrap));
  lit += base * vec3(1.15, 1.15, .5) * back * .38 * uSunCol.rgb * sh;
  oCol = vec4(fogged(lit, vW), 1.);
#endif
#endif
}`;
const BILL_VS = GLSL_HEAD + `
layout(location=0) in vec2 aPos; layout(location=5) in vec4 iA; layout(location=6) in vec4 iB;
out vec3 vW; out vec2 vQ; out vec3 vR; out vec3 vT; out vec4 vB;
void main(){
  vec3 base = iA.xyz; vec3 toC = uCam.xyz - base; toC.y = 0.; toC = normalize(toC + vec3(1e-4,0.,0.));
  vec3 r = vec3(toC.z, 0., -toC.x);
  vec3 w = base + r*aPos.x*iA.w*.5 + vec3(0., aPos.y*iA.w, 0.);
  vW = w; vQ = vec2(aPos.x*.5+.5, aPos.y); vR = r; vT = toC; vB = iB;
  gl_Position = uViewProj * vec4(w, 1.);
}`;
const BILL_FS = GLSL_HEAD + GLSL_LIGHT + `
uniform sampler2DArray uTex0;
in vec3 vW; in vec2 vQ; in vec3 vR; in vec3 vT; in vec4 vB; out vec4 oCol;
float ign(vec2 p){ return fract(52.9829189*fract(dot(p, vec2(.06711056,.00583715)))); }
void main(){
  vec4 t = texture(uTex0, vec3(vQ, vB.x));
  if(t.a < .38 || vB.z < .99 && ign(gl_FragCoord.xy) > vB.z) discard;
  vec3 base = t.rgb/max(t.a, .3) * mix(vec3(.86,.9,.86), vec3(1.1,1.07,1.02), vB.y);
  vec3 n = normalize(vR*(vQ.x-.5)*1.7 + vec3(0.,1.,0.)*(vQ.y-.4)*1.5 + vT*.5);
  float wrap = max((dot(n, uSun.xyz) + .42)/1.42, 0.);
  float sh = mix(.16, 1., shadowAt(vW, n*.6));
  vec3 V = normalize(uCam.xyz - vW);
  float back = pow(max(dot(-V, uSun.xyz), 0.), 4.);
  vec3 lit = base * (uSunCol.rgb * wrap * sh + ambientL(n) * mix(.72, 1., wrap)) + base * vec3(1.15,1.15,.5) * back * .28 * uSunCol.rgb * sh;
  oCol = vec4(fogged(lit, vW), 1.);
}`;

// 5、6 號屬性（每棵樹的位置、大小、方向、色調）從目前綁定的緩衝區第 o 個位元組開始讀
const vegAt = o => { gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, o); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 32, o + 16); };
// ── 網格產生器
class VB {
  constructor() { this.p = []; this.n = []; this.t = []; this.c = []; this.i = []; }
  v(x, y, z, nx, ny, nz, u, v, layer, r, g, b, sw) { this.p.push(x, y, z); this.n.push(nx, ny, nz); this.t.push(u, v, layer); this.c.push(sat(r) * 255, sat(g) * 255, sat(b) * 255, sat(sw) * 255); return this.p.length / 3 - 1; }
  quad(a, b, c, d) { this.i.push(a, b, c, a, c, d); }
  build() {
    const m = mkVAO([{ loc: 0, data: new Float32Array(this.p), size: 3 }, { loc: 1, data: new Float32Array(this.n), size: 3 }, { loc: 2, data: new Float32Array(this.t), size: 3 },
    { loc: 3, data: new Uint8Array(this.c), size: 4, type: gl.UNSIGNED_BYTE, norm: true }], new Uint16Array(this.i));
    gl.bindVertexArray(m.vao); for (const a of [5, 6]) { gl.enableVertexAttribArray(a); gl.vertexAttribDivisor(a, 1); } gl.bindVertexArray(null); // 每棵樹的位置由 vegAt 指定
    let R = 0, H = 0; for (let k = 0; k < this.p.length; k += 3) { R = Math.max(R, Math.hypot(this.p[k], this.p[k + 2])); H = Math.max(H, this.p[k + 1]); }
    m.R = Math.max(R, H / 2) * 1.03; m.H = H; m.C = R; // C：樹冠半徑
    return m;
  }
}
function vbCard(vb, cx, cy, cz, nx, ny, nz, ox, oy, oz, size, layer, r, g, b, sw, R, aspect = 1) {
  // U,V 張成卡片；(ox,oy,oz) 為樹冠球面法線
  let ux = nz, uy = 0, uz = -nx; let l = Math.hypot(ux, uz);
  if (l < 0.05) { ux = 1; uz = 0; l = 1; } ux /= l; uz /= l;
  const vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
  const rot = R() * TAU, cr = Math.cos(rot), sr = Math.sin(rot);
  const ax = ux * cr + vx * sr, ay = uy * cr + vy * sr, az = uz * cr + vz * sr, bx = -ux * sr + vx * cr, by = -uy * sr + vy * cr, bz = -uz * sr + vz * cr;
  const h = size / 2, hb = h * aspect, id = [];
  const C = [[-1, -1, 0, 0], [1, -1, 1, 0], [1, 1, 1, 1], [-1, 1, 0, 1]];
  for (const q of C) {
    const px = cx + ax * q[0] * h + bx * q[1] * hb, py = cy + ay * q[0] * h + by * q[1] * hb, pz = cz + az * q[0] * h + bz * q[1] * hb;
    let mx = ox + (ax * q[0] + bx * q[1]) * 0.3 + nx * 0.15, my = oy + (ay * q[0] + by * q[1]) * 0.3 + ny * 0.15, mz = oz + (az * q[0] + bz * q[1]) * 0.3 + nz * 0.15; const ml = Math.hypot(mx, my, mz) || 1;
    id.push(vb.v(px, py, pz, mx / ml, my / ml, mz / ml, q[2], q[3], layer, r, g, b, sw));
  }
  vb.quad(id[0], id[1], id[2], id[3]);
}
function vbTube(vb, pts, sides, layer, r, g, b, vscale = 0.5) {
  // pts: [x,y,z,radius]
  const rings = [];
  let vacc = 0;
  for (let k = 0; k < pts.length; k++) {
    const p = pts[k]; if (k) vacc += Math.hypot(p[0] - pts[k - 1][0], p[1] - pts[k - 1][1], p[2] - pts[k - 1][2]);
    const ring = [];
    for (let a = 0; a <= sides; a++) { const an = a / sides * TAU, c = Math.cos(an), s = Math.sin(an); ring.push(vb.v(p[0] + c * p[3], p[1], p[2] + s * p[3], c, 0.15, s, a / sides * 2, vacc * vscale, layer, r, g, b, k / (pts.length - 1) * 0.25)); }
    rings.push(ring);
  }
  for (let k = 0; k < rings.length - 1; k++) for (let a = 0; a < sides; a++) vb.quad(rings[k][a], rings[k + 1][a], rings[k + 1][a + 1], rings[k][a + 1]);
}
const rUnit = R => { const u = R() * 2 - 1, a = R() * TAU, s = Math.sqrt(1 - u * u); return [Math.cos(a) * s, u, Math.sin(a) * s]; };
function vbBlob(vb, R, c, rad, n, cs, layer, tint, crownC, crownR, lodK) {
  n = Math.max(3, Math.round(n * lodK.n)); cs *= lodK.s;
  for (let k = 0; k < n; k++) {
    const d = rUnit(R); if (d[1] < -0.35) d[1] *= 0.35;
    const f = 0.5 + 0.5 * Math.sqrt(R());
    const px = c[0] + d[0] * rad[0] * f, py = c[1] + d[1] * rad[1] * f, pz = c[2] + d[2] * rad[2] * f;
    let ox = px - crownC[0], oy = py - crownC[1], oz = pz - crownC[2]; const ol = Math.hypot(ox, oy, oz) || 1; ox /= ol; oy /= ol; oz /= ol;
    const q = rUnit(R); let nx = ox * 0.55 + q[0] * 0.85, ny = oy * 0.55 + q[1] * 0.85, nz = oz * 0.55 + q[2] * 0.85; const nl = Math.hypot(nx, ny, nz) || 1; nx /= nl; ny /= nl; nz /= nl;
    const rf = sat(ol / crownR), hf = sat((py - (crownC[1] - crownR)) / (2 * crownR));
    const ao = (0.64 + 0.36 * Math.pow(rf, 1.4)) * (0.8 + 0.2 * hf), tv = 0.88 + 0.24 * R();
    vbCard(vb, px, py, pz, nx, ny, nz, ox, oy, oz, cs * (0.8 + R() * 0.45), layer, tint[0] * ao * tv, tint[1] * ao * tv, tint[2] * ao * tv, 0.35 + 0.65 * rf, R);
  }
}
// 垂掛的葉片（不旋轉，枝條往下垂）
function vbHang(vb, x, y, z, w, h, layer, tint, ao, R, ox, oy, oz) {
  const a = R() * TAU, c = Math.cos(a), s = Math.sin(a), l = Math.hypot(ox, oy, oz) || 1, nx = ox / l, ny = oy / l, nz = oz / l, q = k => [tint[0] * ao * k, tint[1] * ao * k, tint[2] * ao * k], t = q(1), b = q(0.86);
  const i0 = vb.v(x - c * w / 2, y - h * 0.62, z - s * w / 2, nx, ny, nz, 0, 0, layer, b[0], b[1], b[2], 1), i1 = vb.v(x + c * w / 2, y - h * 0.62, z + s * w / 2, nx, ny, nz, 1, 0, layer, b[0], b[1], b[2], 1), i2 = vb.v(x + c * w / 2, y + h * 0.38, z + s * w / 2, nx, ny, nz, 1, 1, layer, t[0], t[1], t[2], 0.4), i3 = vb.v(x - c * w / 2, y + h * 0.38, z - s * w / 2, nx, ny, nz, 0, 1, layer, t[0], t[1], t[2], 0.4);
  vb.quad(i0, i1, i2, i3);
}
// 弧形葉：由 (x,y,z) 朝方位 a、仰角 e0 伸出，受重力往下彎；halves=2 為左右兩片（V 形斷面）
function vbFrond(vb, x, y, z, a, e0, bend, len, w, droop, seg, layer, tint, halves) {
  const c = Math.cos(a), s = Math.sin(a), st = len / seg; let r = 0, h = 0; const P = [[0, 0, e0]];
  for (let k = 0; k < seg; k++) { const e = e0 - bend * (k + 0.5) / seg; r += Math.cos(e) * st; h += Math.sin(e) * st; P.push([r, h, e0 - bend * (k + 1) / seg]); }
  for (const sd of halves === 2 ? [-1, 1] : [0]) {
    const ids = [];
    P.forEach((p, k) => {
      const f = k / seg, px = x + c * p[0], py = y + p[1], pz = z + s * p[0], tv = 0.8 + 0.24 * f, nx = -c * Math.sin(p[2]) * 0.5, nz = -s * Math.sin(p[2]) * 0.5;
      if (halves === 2) {
        const dr = droop + f * 0.25, ow = w * Math.cos(dr), oy = -w * Math.sin(dr);
        ids.push(vb.v(px, py, pz, nx - s * sd * 0.25, 1, nz + c * sd * 0.25, f, 0.01, layer, tint[0] * tv, tint[1] * tv, tint[2] * tv, 0.15 + f * 0.6), vb.v(px - s * sd * ow, py + oy, pz + c * sd * ow, nx - s * sd * 0.6, 0.8, nz + c * sd * 0.6, f, 0.99, layer, tint[0] * tv * 1.06, tint[1] * tv * 1.06, tint[2] * tv * 1.06, 0.3 + f * 0.7));
      } else {
        const ww = w * (f < 0.75 ? 1 - f * 0.25 : (1 - f) * 3.2 + 0.02);
        ids.push(vb.v(px - s * ww / 2, py, pz + c * ww / 2, nx - s * 0.35, 0.9, nz + c * 0.35, f, 0.02, layer, tint[0] * tv, tint[1] * tv, tint[2] * tv, f * 0.5), vb.v(px + s * ww / 2, py, pz - c * ww / 2, nx + s * 0.35, 0.9, nz - c * 0.35, f, 0.98, layer, tint[0] * tv, tint[1] * tv, tint[2] * tv, f * 0.5));
      }
    });
    for (let k = 0; k < seg; k++) vb.quad(ids[k * 2], ids[k * 2 + 2], ids[k * 2 + 3], ids[k * 2 + 1]);
  }
}
// 樹種
const SPECIES = {
  acacia: (R, L) => { const vb = new VB(), h = 9.5 + R() * 2.5, lean = (R() - 0.5) * 1.6;
    const tr = [[0, -0.6, 0, 0.26], [lean * 0.15, 1.6, 0.05, 0.2], [lean * 0.45, 3.4, -0.1, 0.16], [lean * 0.7, 5.0, 0, 0.11]];
    vbTube(vb, tr, L.sides, LEAF.BARK, 0.62, 0.56, 0.5);
    const cc = [lean * 0.8, h * 0.68, 0], cr = h * 0.42;
    for (let b = 0; b < 5; b++) { const a = b / 5 * TAU + R(), rr = 1.6 + R() * 1.3, c = [cc[0] + Math.cos(a) * rr, h * (0.56 + R() * 0.22), cc[2] + Math.sin(a) * rr];
      vbTube(vb, [[tr[3][0], tr[3][1] - 0.6, 0, 0.08], [c[0] * 0.8 + tr[3][0] * 0.2, c[1] - 0.6, c[2] * 0.8, 0.04]], 3, LEAF.BARK, 0.6, 0.55, 0.5);
      vbBlob(vb, R, c, [2.5 + R() * 0.8, 1.6 + R() * 0.6, 2.5 + R() * 0.8], 24, 2.3, LEAF.ACACIA, [0.74, 0.78, 0.66], cc, cr, L); }
    return vb; },
  broad: (R, L) => { const vb = new VB(), h = 8.5 + R() * 3;
    const tr = [[0, -0.6, 0, 0.36], [0.1, 1.2, 0, 0.28], [0.05, 2.6, 0.1, 0.22], [0, 3.8, 0, 0.14]];
    vbTube(vb, tr, L.sides, LEAF.BARK, 0.7, 0.66, 0.62);
    const cc = [0, h * 0.62, 0], cr = h * 0.48;
    for (let b = 0; b < 6; b++) { const a = b / 6 * TAU + R(), rr = b < 5 ? 2.2 + R() * 1.4 : 0, c = [Math.cos(a) * rr, h * (b < 5 ? 0.5 + R() * 0.2 : 0.8), Math.sin(a) * rr];
      if (b < 5) vbTube(vb, [[0, 3.0, 0, 0.1], [c[0] * 0.75, c[1] - 0.5, c[2] * 0.75, 0.05]], 3, LEAF.BARK, 0.66, 0.62, 0.58);
      vbBlob(vb, R, c, [2.8 + R() * 0.8, 1.9 + R() * 0.5, 2.8 + R() * 0.8], 22, 2.5, LEAF.BROAD, [0.76, 0.8, 0.7], cc, cr, L); }
    return vb; },
  terminalia: (R, L) => { const vb = new VB(), h = 11.5 + R() * 2;
    vbTube(vb, [[0, -0.6, 0, 0.2], [0, h * 0.4, 0, 0.14], [0, h * 0.75, 0, 0.08], [0, h * 0.97, 0, 0.03]], L.sides, LEAF.BARK, 0.72, 0.7, 0.66);
    const tiers = 5, cc = [0, h * 0.62, 0];
    for (let t = 0; t < tiers; t++) { const y = h * (0.36 + t * 0.145), rad = (5.0 - t * 0.78) * (0.9 + R() * 0.2), n = Math.max(4, Math.round((26 - t * 3.5) * L.n));
      for (let k = 0; k < n; k++) { const a = R() * TAU, rr = rad * (0.25 + 0.75 * Math.sqrt(R())), px = Math.cos(a) * rr, pz = Math.sin(a) * rr, py = y + (R() - 0.5) * 0.5 - rr * 0.05;
        const q = rUnit(R); let nx = q[0] * 0.3, ny = 1, nz = q[2] * 0.3; const nl = Math.hypot(nx, ny, nz);
        let ox = px * 0.25, oy = 1.1, oz = pz * 0.25; const ol = Math.hypot(ox, oy, oz); const rf = rr / rad, ao = (0.55 + 0.45 * rf) * (0.72 + 0.07 * t), tv = 0.88 + 0.24 * R();
        vbCard(vb, px, py, pz, nx / nl, ny / nl, nz / nl, ox / ol, oy / ol, oz / ol, 2.5 * L.s * (0.8 + R() * 0.4), LEAF.TERM, 0.82 * ao * tv, 0.86 * ao * tv, 0.7 * ao * tv, 0.4 + 0.6 * rf, R); }
      for (let b = 0; b < (L.sides > 4 ? 5 : 0); b++) { const a = b / 5 * TAU + t; vbTube(vb, [[0, y - 0.3, 0, 0.05], [Math.cos(a) * rad * 0.8, y, Math.sin(a) * rad * 0.8, 0.02]], 3, LEAF.BARK, 0.7, 0.68, 0.64); } }
    return vb; },
  lychee: (R, L) => { const vb = new VB(), h = 4.6 + R() * 1.2;
    vbTube(vb, [[0, -0.5, 0, 0.2], [0.05, 0.8, 0, 0.17], [0, 1.6, 0, 0.12]], L.sides, LEAF.BARK, 0.6, 0.56, 0.52);
    const cc = [0, h * 0.52, 0], cr = h * 0.56;
    vbBlob(vb, R, [0, h * 0.56, 0], [3.1, h * 0.44, 3.1], 64, 2.2, LEAF.LYCHEE, [0.74, 0.78, 0.7], cc, cr, L);
    return vb; },
  betel: (R, L) => { const vb = new VB(), h = 11 + R() * 3, lx = (R() - 0.5) * 0.5;
    vbTube(vb, [[0, -0.5, 0, 0.11], [lx * 0.3, h * 0.35, 0, 0.085], [lx * 0.7, h * 0.7, 0, 0.075], [lx, h, 0, 0.07]], Math.max(4, L.sides - 1), LEAF.RING, 0.74, 0.76, 0.7, 0.9);
    vbTube(vb, [[lx, h, 0, 0.09], [lx, h + 0.8, 0, 0.06]], 4, LEAF.RING, 0.5, 0.72, 0.36, 0.9);
    const nf = L.n < 0.6 ? 6 : 9;
    for (let f = 0; f < nf; f++) { const a = f / nf * TAU + R() * 0.4, c = Math.cos(a), s = Math.sin(a), up = 0.9 - (f % 3) * 0.32, len = 2.5 + R() * 0.5, w = 1.25;
      const p0 = [lx, h + 0.75, 0], p1 = [lx + c * len * 0.5, h + 0.75 + up * len * 0.42, s * len * 0.5], p2 = [lx + c * len, h + 0.75 + up * len * 0.42 - len * 0.38, s * len];
      const sx = -s * w * 0.5, sz = c * w * 0.5, tv = 0.85 + R() * 0.3;
      const ids = []; [p0, p1, p2].forEach((p, k) => { const ao = 0.75 + k * 0.12; ids.push(vb.v(p[0] - sx, p[1], p[2] - sz, c * 0.3, 0.9, s * 0.3, k / 2, 0.08, LEAF.PALM, 0.8 * ao * tv, 0.84 * ao * tv, 0.72 * ao * tv, k * 0.5), vb.v(p[0] + sx, p[1], p[2] + sz, c * 0.3, 0.9, s * 0.3, k / 2, 0.92, LEAF.PALM, 0.8 * ao * tv, 0.84 * ao * tv, 0.72 * ao * tv, k * 0.5)); });
      vb.quad(ids[0], ids[2], ids[3], ids[1]); vb.quad(ids[2], ids[4], ids[5], ids[3]); }
    return vb; },
  bamboo: (R, L) => { const vb = new VB(), n = Math.round(15 * (0.45 + 0.55 * L.n)), cc = [0, 6.5, 0];
    for (let k = 0; k < n; k++) { const a = R() * TAU, r0 = R() * 0.9, h = 8 + R() * 4.5, bend = 1.6 + R() * 2.6, c = Math.cos(a), s = Math.sin(a);
      const pts = []; for (let j = 0; j <= 4; j++) { const f = j / 4; pts.push([c * (r0 + bend * f * f), -0.4 + (h + 0.4) * (f - 0.12 * f * f), s * (r0 + bend * f * f), 0.055 * (1 - f * 0.75)]); }
      vbTube(vb, pts, 3, LEAF.RING, 0.62, 0.74, 0.34, 0.9);
      const cards = Math.max(2, Math.round(7 * L.n));
      for (let j = 0; j < cards; j++) { const f = 0.5 + R() * 0.5, i0 = Math.min(3, Math.floor(f * 4)), t = f * 4 - i0, p = [lerp(pts[i0][0], pts[i0 + 1][0], t), lerp(pts[i0][1], pts[i0 + 1][1], t), lerp(pts[i0][2], pts[i0 + 1][2], t)];
        const q = rUnit(R), o = [p[0] * 0.3, 0.8, p[2] * 0.3], ol = Math.hypot(o[0], o[1], o[2]), ao = 0.6 + 0.4 * f, tv = 0.86 + R() * 0.28;
        vbCard(vb, p[0] + q[0] * 0.5, p[1] + q[1] * 0.4, p[2] + q[2] * 0.5, q[0], Math.abs(q[1]) * 0.6 + 0.2, q[2], o[0] / ol, o[1] / ol, o[2] / ol, 2.3 * L.s, LEAF.BAMBOO, 0.8 * ao * tv, 0.84 * ao * tv, 0.66 * ao * tv, 0.5 + 0.5 * f, R); } }
    return vb; },
  cypress: (R, L) => { const vb = new VB(), h = 11 + R() * 4.5, rad = 2.1 + R() * 0.6;
    vbTube(vb, [[0, -0.6, 0, 0.3], [0, 1.2, 0, 0.2], [0, h * 0.6, 0, 0.1], [0, h, 0, 0.02]], L.sides, LEAF.BARK, 0.66, 0.56, 0.5);
    const n = Math.round(96 * L.n);
    for (let k = 0; k < n; k++) { const f = Math.pow(R(), 0.8), y = 2.0 + f * (h - 2.2), rr = rad * (1 - f * 0.9) * (0.35 + 0.65 * Math.sqrt(R())), a = R() * TAU, px = Math.cos(a) * rr, pz = Math.sin(a) * rr;
      const q = rUnit(R); let ox = Math.cos(a), oy = 0.45, oz = Math.sin(a); const ol = Math.hypot(ox, oy, oz);
      const rf = rr / (rad * (1 - f * 0.9) + 0.01), ao = 0.5 + 0.5 * rf, tv = 0.82 + R() * 0.36;
      vbCard(vb, px, y, pz, ox / ol * 0.5 + q[0] * 0.7, 0.3 + q[1] * 0.5, oz / ol * 0.5 + q[2] * 0.7, ox / ol, oy / ol, oz / ol, 1.9 * L.s * (1 - f * 0.4), LEAF.CYPRESS, 0.84 * ao * tv, 0.8 * ao * tv, 0.76 * ao * tv, 0.3 + 0.5 * f, R); }
    return vb; },
  shrub: (R, L) => { const vb = new VB(), h = 1.4 + R() * 1.1; const fl = R() < 0.22;
    vbBlob(vb, R, [0, h * 0.55, 0], [1.3 + R() * 0.5, h * 0.55, 1.3 + R() * 0.5], 16, 1.3, fl ? LEAF.FLOWER : LEAF.SHRUB, [0.78, 0.8, 0.72], [0, h * 0.4, 0], h * 0.9, L);
    return vb; },
  banana: (R, L) => { const vb = new VB(), h = 2.6 + R() * 0.9;
    vbTube(vb, [[0, -0.3, 0, 0.17], [0, h * 0.6, 0, 0.13], [0, h, 0, 0.08]], Math.max(4, L.sides - 1), LEAF.RING, 0.56, 0.7, 0.36, 0.3);
    const nf = L.n < 0.6 ? 5 : 8;
    for (let f = 0; f < nf; f++) { const a = f / nf * TAU + R() * 0.5, c = Math.cos(a), s = Math.sin(a), up = 0.5 + R() * 0.7, len = 2.3 + R() * 0.6, w = 0.75, tv = 0.86 + R() * 0.28;
      const P = [[0, h - 0.1, 0], [c * len * 0.5, h + up * len * 0.5, s * len * 0.5], [c * len, h + up * len * 0.5 - len * 0.32, s * len]];
      const ids = []; P.forEach((p, k) => { const ao = 0.72 + k * 0.14; ids.push(vb.v(p[0] + s * w * 0.5, p[1], p[2] - c * w * 0.5, c * 0.2, 0.95, s * 0.2, k / 2, 0.18, LEAF.BANANA, 0.82 * ao * tv, 0.85 * ao * tv, 0.74 * ao * tv, k * 0.5), vb.v(p[0] - s * w * 0.5, p[1], p[2] + c * w * 0.5, c * 0.2, 0.95, s * 0.2, k / 2, 0.82, LEAF.BANANA, 0.82 * ao * tv, 0.85 * ao * tv, 0.74 * ao * tv, k * 0.5)); });
      vb.quad(ids[0], ids[2], ids[3], ids[1]); vb.quad(ids[2], ids[4], ids[5], ids[3]); }
    return vb; },
  coconut: (R, L) => { const vb = new VB(), h = 8.5 + R() * 5, lx = (R() - 0.35) * 3.6, lod = L.n < 0.6;
    const pts = []; for (let j = 0; j <= 6; j++) { const f = j / 6; pts.push([lx * Math.pow(f, 1.7), -0.5 + (h + 0.5) * f, 0, j === 0 ? 0.3 : 0.185 - 0.075 * f]); }
    vbTube(vb, pts, lod ? 4 : 7, LEAF.RING, 0.66, 0.63, 0.57, 0.9);
    const nf = lod ? 13 : 24;
    for (let f = 0; f < nf; f++) { const q = f / (nf - 1), a = f * 2.39996 + R() * 0.3, e0 = lerp(1.32, -0.62, Math.pow(q, 0.85)) + (R() - 0.5) * 0.16, tv = lerp(0.86, 0.72, q) * (0.92 + R() * 0.16);
      vbFrond(vb, lx, h + 0.02 - q * 0.22, 0, a, e0, lerp(1.35, 0.95, q), (3.7 + R() * 0.8) * lerp(0.82, 1, sat(q * 3)), 0.66, 0.42 + q * 0.4, lod ? 3 : 6, LEAF.FROND, [0.8 * tv, 0.82 * tv, 0.76 * tv], 2); }
    if (!lod) for (let k = 0; k < 7; k++) { const a = R() * TAU; vbCard(vb, lx + Math.cos(a) * 0.3, h - 0.32 - R() * 0.2, Math.sin(a) * 0.3, Math.cos(a), 0.1, Math.sin(a), Math.cos(a), 0.3, Math.sin(a), 0.34, LEAF.RING, 0.52, 0.5, 0.26, 0, R); }
    return vb; },
  pandanus: (R, L) => { const vb = new VB(), lod = L.n < 0.6, n = lod ? 4 : 6;
    for (let b = 0; b < n; b++) { const a = b / n * TAU + R(), rr = b ? 0.7 + R() * 1.1 : 0, x = Math.cos(a) * rr, z = Math.sin(a) * rr, y = 0.7 + R() * 1.5 + (b ? 0 : 0.8);
      vbTube(vb, [[x * 0.15, -0.3, z * 0.15, 0.1], [x * 0.6, y * 0.55, z * 0.6, 0.08], [x, y, z, 0.07]], 3, LEAF.BARK, 0.64, 0.6, 0.54);
      if (!lod) for (let k = 0; k < 3; k++) { const pa = R() * TAU; vbTube(vb, [[x * 0.45, y * 0.5, z * 0.45, 0.035], [x * 0.45 + Math.cos(pa) * 0.55, -0.2, z * 0.45 + Math.sin(pa) * 0.55, 0.03]], 3, LEAF.BARK, 0.62, 0.56, 0.48); }
      const nl = lod ? 11 : 26; for (let k = 0; k < nl; k++) { const q = k / nl, tv = 0.7 + 0.24 * (1 - q) + R() * 0.12; vbFrond(vb, x, y - q * 0.2, z, k * 2.39996, lerp(1.25, -0.25, q) + (R() - 0.5) * 0.2, 1.1 + R() * 0.7, 1.05 + R() * 0.5, 0.115 * L.s, 0, lod ? 2 : 4, LEAF.SWORD, [0.8 * tv, 0.82 * tv, 0.76 * tv], 1); } }
    return vb; },
  sisal: (R, L) => { const vb = new VB(), lod = L.n < 0.6, nl = lod ? 14 : 34; // 瓊麻
    for (let k = 0; k < nl; k++) { const q = k / nl, tv = 0.74 + R() * 0.2; vbFrond(vb, 0, 0.12, 0, k * 2.39996, lerp(1.42, 0.12, q), 0.18 + R() * 0.2, 1.15 + R() * 0.35, 0.13 * L.s, 0, lod ? 2 : 3, LEAF.SWORD, [0.82 * tv, 0.86 * tv, 0.88 * tv], 1); }
    if (R() < 0.45) { const h = 4 + R() * 2; vbTube(vb, [[0, 0, 0, 0.07], [0, h * 0.6, 0, 0.05], [0.05, h, 0, 0.02]], 4, LEAF.RING, 0.7, 0.72, 0.5); for (let k = 0; k < (lod ? 5 : 12); k++) { const f = 0.55 + k / 12 * 0.43, a = k * 2.4, r = (1.02 - f) * 1.9 + 0.15; vbCard(vb, Math.cos(a) * r, h * f, Math.sin(a) * r, 0, 1, 0, 0, 1, 0, 0.5, LEAF.SCRUB, 0.78, 0.76, 0.6, 0.5, R); } }
    return vb; },
  casuarina: (R, L) => { const vb = new VB(), h = 10 + R() * 5, lean = (R() - 0.3) * 1.2, n = Math.round(150 * L.n);
    vbTube(vb, [[0, -0.6, 0, 0.24], [lean * 0.2, h * 0.3, 0, 0.17], [lean * 0.6, h * 0.68, 0, 0.1], [lean, h, 0, 0.02]], L.sides, LEAF.BARK, 0.66, 0.6, 0.54);
    for (let b = 0; b < (L.sides > 4 ? 9 : 0); b++) { const a = b * 2.4, f = 0.28 + b * 0.07, r = (1 - f) * 2.6 + 0.4; vbTube(vb, [[lean * f, h * f, 0, 0.05], [lean * f + Math.cos(a) * r, h * f + r * 0.62, Math.sin(a) * r, 0.015]], 3, LEAF.BARK, 0.62, 0.57, 0.5); }
    for (let k = 0; k < n * 1.35; k++) { const f = 0.22 + 0.78 * Math.pow(R(), 0.8), R0 = (0.3 + 2.4 * Math.sin(Math.min(1, (1.04 - f) * 1.5) * PI / 2)) * (0.72 + 0.56 * vnoise(f * 7, k % 5, 77)), a = R() * TAU, rr = R0 * Math.sqrt(R()), x = lean * f + Math.cos(a) * rr, z = Math.sin(a) * rr, y = h * f + rr * 0.42, rf = rr / (R0 + 0.01), tv = (0.6 + 0.32 * rf) * (0.86 + 0.14 * f) * (0.86 + R() * 0.28), ox = Math.cos(a) * (0.3 + rf), oz = Math.sin(a) * (0.3 + rf);
      if (k % 5 < 3) vbHang(vb, x, y, z, 1.15 * L.s, 1.35 * L.s, LEAF.NEEDLE, [0.8, 0.82, 0.8], tv, R, ox, 0.45 + f * 0.3, oz);
      else vbCard(vb, x, y + 0.2, z, ox, 0.35 + R() * 0.5, oz, ox, 0.6, oz, 1.35 * L.s, LEAF.NEEDLE, 0.8 * tv, 0.82 * tv, 0.8 * tv, 0.5 + 0.5 * rf, R); }
    return vb; },
  hibiscus: (R, L) => { const vb = new VB(), h = 4.6 + R() * 1.6; // 黃槿：低矮寬展的圓蓋形樹冠
    for (let t = 0; t < 3; t++) { const a = t * 2.1 + R(), r = 1.1 + R() * 0.7; vbTube(vb, [[Math.cos(a) * 0.12, -0.5, Math.sin(a) * 0.12, 0.17], [Math.cos(a) * r * 0.45, h * 0.24, Math.sin(a) * r * 0.45, 0.13], [Math.cos(a) * r, h * 0.55, Math.sin(a) * r, 0.07]], L.sides, LEAF.BARK, 0.68, 0.64, 0.58); }
    const cc = [0, h * 0.5, 0], cr = h * 0.62;
    for (let b = 0; b < 7; b++) { const a = b / 6 * TAU + R(), rr = b < 6 ? 1.7 + R() * 0.8 : 0; vbBlob(vb, R, [Math.cos(a) * rr, h * (b < 6 ? 0.46 + R() * 0.12 : 0.72), Math.sin(a) * rr], [1.75, 1.35, 1.75], 26, 1.6, LEAF.HIBIS, [0.82, 0.84, 0.78], cc, cr, L); }
    return vb; },
  leucaena: (R, L) => { const vb = new VB(), h = 4.6 + R() * 1.8, n = 5; // 銀合歡：細瘦多幹、稀疏羽葉
    for (let t = 0; t < n; t++) { const a = t / n * TAU + R(), r = 0.7 + R() * 1.1, x = Math.cos(a) * r, z = Math.sin(a) * r, hh = h * (0.7 + R() * 0.35);
      vbTube(vb, [[x * 0.1, -0.4, z * 0.1, 0.05], [x * 0.5, hh * 0.5, z * 0.5, 0.04], [x, hh * 0.92, z, 0.015]], 3, LEAF.BARK, 0.7, 0.66, 0.58);
      vbBlob(vb, R, [x, hh * 0.78, z], [1.25, hh * 0.24, 1.25], 17, 1.6, LEAF.FEATHER, [0.82, 0.84, 0.78], [0, h * 0.55, 0], h * 0.6, L); }
    return vb; },
  scrub: (R, L) => { const vb = new VB(), h = 0.95 + R() * 0.75, w = 1.7 + R() * 0.7; // 草海桐：貼地成團的灌叢
    vbBlob(vb, R, [0, h * 0.42, 0], [w, h * 0.62, w], 36, 1.0, LEAF.SCRUB, [0.64, 0.68, 0.62], [0, -h * 0.4, 0], w * 1.05, L);
    return vb; },
  rock: (R, L) => { const vb = new VB(), N = L.n < 0.6 ? 7 : 12, M = L.n < 0.6 ? 5 : 8, sx = 0.8 + R() * 0.8, sy = 0.55 + R() * 0.6, sz = 0.8 + R() * 0.8, sd = R() * 90 | 0, id = [];
    const rad = (u, v) => 0.72 + 0.62 * vnoise(Math.cos(u) * Math.sin(v) * 1.7 + 9 + sd, Math.sin(u) * Math.sin(v) * 1.7 + Math.cos(v) * 2.3, sd) + 0.16 * vnoise(Math.cos(u) * 5 + sd, v * 4 + Math.sin(u) * 5, sd + 1);
    const pt = (u, v) => { const r = rad(u, v); return [Math.cos(u) * Math.sin(v) * r * sx, Math.cos(v) * r * sy + 0.12, Math.sin(u) * Math.sin(v) * r * sz]; };
    for (let j = 0; j <= M; j++) for (let i = 0; i <= N; i++) { const u = (i % N) / N * TAU, v = 0.02 + j / M * 1.95, p = pt(u, v), a = pt(u + 0.05, v), b = pt(u, v + 0.05); let nx = (a[1] - p[1]) * (b[2] - p[2]) - (a[2] - p[2]) * (b[1] - p[1]), ny = (a[2] - p[2]) * (b[0] - p[0]) - (a[0] - p[0]) * (b[2] - p[2]), nz = (a[0] - p[0]) * (b[1] - p[1]) - (a[1] - p[1]) * (b[0] - p[0]); const l = Math.hypot(nx, ny, nz) || 1, f = nx * p[0] + nz * p[2] + ny * p[1] < 0 ? -1 : 1, ao = 0.62 + 0.3 * sat(p[1] / sy);
      id.push(vb.v(p[0], p[1], p[2], f * nx / l, f * ny / l, f * nz / l, i / N * 2, j / M, LEAF.STONE, 0.86 * ao, 0.86 * ao, 0.84 * ao, 0)); }
    for (let j = 0; j < M; j++) for (let i = 0; i < N; i++) { const a = j * (N + 1) + i; vb.quad(id[a], id[a + N + 1], id[a + N + 2], id[a + 1]); }
    return vb; }
};
const SP_ID = {};
// 交叉的幾片直立卡片：草叢之類的地被
function vbCross(layer, w, h, nq, tint, nrmUp) {
  const vb = new VB();
  for (let q = 0; q < nq; q++) { const a = q / nq * PI, c = Math.cos(a), s = Math.sin(a);
    const i0 = vb.v(-c * w / 2, 0, -s * w / 2, -s * 0.25, nrmUp, c * 0.25, 0, 0, layer, tint[0] * 0.75, tint[1] * 0.75, tint[2] * 0.75, 0), i1 = vb.v(c * w / 2, 0, s * w / 2, -s * 0.25, nrmUp, c * 0.25, 1, 0, layer, tint[0] * 0.75, tint[1] * 0.75, tint[2] * 0.75, 0),
      i2 = vb.v(c * w / 2, h, s * w / 2, -s * 0.25, nrmUp, c * 0.25, 1, 1, layer, tint[0], tint[1], tint[2], 1), i3 = vb.v(-c * w / 2, h, -s * w / 2, -s * 0.25, nrmUp, c * 0.25, 0, 1, layer, tint[0], tint[1], tint[2], 1);
    vb.quad(i0, i1, i2, i3); }
  return vb.build();
}
function addSpecies(list, seed) {
  const L0 = { n: 1, s: 1, sides: 6 }, L1 = { n: 0.36, s: 1.5, sides: 4 }, LS = { n: 0.22, s: 1.35, sides: 3 }, LC = { n: 0.36, s: 1.45, sides: 3 }; // LS：投影用。葉片疊 4～5 層影子就是實的，疊再多只是重複塗同一塊
  for (const name in list) {
    SP_ID[name] = [];
    const nv = (name === 'shrub' || name === 'banana' || name === 'sisal') ? 2 : 3;
    for (let v = 0; v < nv; v++) {
      seed += 7;
      const a = list[name](mulberry32(seed), L0).build(), b = list[name](mulberry32(seed), L1).build(), c = list[name](mulberry32(seed), name === 'casuarina' ? LC : LS).build(); // 木麻黃枝葉本來就稀，影子不能再減
      SP_ID[name].push(VEG.sv.length);
      VEG.sv.push({ name, lod0: a, lod1: b, lodS: c, R: a.R, layer: VEG.sv.length, n0: 0, n1: 0, d0: new Float32Array(256 * 8), d1: new Float32Array(1024 * 8), noBill: ['shrub', 'scrub', 'rock', 'sisal', 'slate'].includes(name) });
    }
  }
}
// 遠景貼片（impostor）烘焙：每個樹種從正面拍一張
function bakeImpostors() {
  const S = 256, n = VEG.sv.length;
  const tex = gl.createTexture(); if (VEG.impTex) gl.deleteTexture(VEG.impTex); gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.SRGB8_ALPHA8, S, S, n);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE); gl.texParameteri(gl.TEXTURE_2D_ARRAY, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  const fb = gl.createFramebuffer(), rb = gl.createRenderbuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb); gl.bindRenderbuffer(gl.RENDERBUFFER, rb); gl.renderbufferStorage(gl.RENDERBUFFER, gl.DEPTH_COMPONENT24, S, S);
  gl.framebufferRenderbuffer(gl.FRAMEBUFFER, gl.DEPTH_ATTACHMENT, gl.RENDERBUFFER, rb);
  const P = useProg(PROGS.veg_bake); bindTex(0, TEX.leaf, gl.TEXTURE_2D_ARRAY);
  gl.uniform4f(P.u('uFade'), 1e8, 2e8, 0, 0); gl.uniform4f(P.u('uGrass'), 0, 0, 0, 0);
  gl.viewport(0, 0, S, S); gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LESS); gl.depthMask(true); gl.disable(gl.CULL_FACE); gl.disable(gl.BLEND);
  const vp = M4.create(), d = REN.uboData, one = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, one); gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 0, 1, 0, 0.5, 1, 0]), gl.STATIC_DRAW);
  for (let k = 0; k < n; k++) {
    const sv = VEG.sv[k], R = sv.R;
    gl.framebufferTextureLayer(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, tex, 0, k);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    M4.ortho(vp, -R, R, 0, 2 * R, -2 * R, 2 * R);
    d.fill(0); d.set(vp, 0); gl.bindBuffer(gl.UNIFORM_BUFFER, REN.ubo); gl.bufferSubData(gl.UNIFORM_BUFFER, 0, d);
    gl.bindVertexArray(sv.lod0.vao); vegAt(0);
    gl.drawElementsInstanced(gl.TRIANGLES, sv.lod0.count, gl.UNSIGNED_SHORT, 0, 1);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null); gl.deleteFramebuffer(fb); gl.deleteRenderbuffer(rb); gl.deleteBuffer(one);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, tex); gl.generateMipmap(gl.TEXTURE_2D_ARRAY);
  VEG.impTex = tex;
}
function buildVegMeshes() {
  addSpecies(SPECIES, 100); bakeImpostors();
  // billboard quad
  const bq = mkVAO([{ loc: 0, data: new Float32Array([-1, 0, 1, 0, 1, 1, -1, 1]), size: 2 }], new Uint16Array([0, 1, 2, 0, 2, 3]));
  bq.instBuf = gl.createBuffer(); gl.bindVertexArray(bq.vao); gl.bindBuffer(gl.ARRAY_BUFFER, bq.instBuf);
  gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(5, 1);
  gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(6, 1); gl.bindVertexArray(null);
  VEG.bill = bq; VEG.billData = new Float32Array(16384 * 8); VEG.billN = 0;
  // 地被網格
  VEG.cover.grass = { mesh: vbCross(LEAF.GRASS, 0.86, 0.4, 3, [0.62, 0.64, 0.58], 1), fade: 'grass', tint: 1 };
  VEG.cover.turf = { mesh: vbCross(LEAF.TURF, 1.25, 0.34, 3, [0.6, 0.62, 0.58], 1), fade: 'grass', tint: 1 };
  VEG.cover.silver = { mesh: vbCross(LEAF.SILVER, 1.8, 2.0, 3, [0.7, 0.72, 0.66], 0.9), fade: 'grass2' };
  VEG.cover.pine = { mesh: vbCross(LEAF.PINE, 1.25, 0.82, 3, [0.8, 0.82, 0.78], 1), fade: 'crop' };
  { const vb = new VB(), R = mulberry32(77), prof = [[-0.56, 0], [-0.6, 0.36], [-0.5, 0.64], [-0.24, 0.8], [0.02, 0.83], [0.27, 0.79], [0.52, 0.62], [0.6, 0.34], [0.56, 0]], n = prof.length, NS = 6, Lh = 3.02;
    for (let e = 0; e <= NS; e++) for (let k = 0; k < n; k++) { const p = prof[k], a = prof[Math.max(0, k - 1)], b = prof[Math.min(n - 1, k + 1)]; let nx = (b[1] - a[1]), ny = -(b[0] - a[0]); const l = Math.hypot(nx, ny) || 1; nx = -nx / l; ny = Math.abs(ny / l) + 0.15;
      const mid = e > 0 && e < NS && k > 0 && k < n - 1, j = mid ? 0.86 + R() * 0.26 : 0.97, nz = mid ? (R() - 0.5) * 0.7 : 0, sh = 0.42 + 0.58 * sat(p[1] / 0.8), up = smooth(0.6, 0.83, p[1]) * (0.8 + R() * 0.4);
      vb.v(p[0] * j, p[1] * j, lerp(-Lh, Lh, e / NS) + (mid ? (R() - 0.5) * 0.3 : 0), nx + (mid ? (R() - 0.5) * 0.5 : 0), ny, nz, 0.03 + k / (n - 1) * 0.94, e % 2 ? 0.97 : 0.03, LEAF.TEA, sh * (0.56 + 0.13 * up), sh * (0.55 + 0.08 * up), sh * (0.55 - 0.04 * up), 0); }
    for (let e = 0; e < NS; e++) for (let k = 0; k < n - 1; k++) { const a = e * n + k; vb.quad(a, a + n, a + n + 1, a + 1); }
    for (let q = 0; q < 9; q++) { const x = (R() - 0.5) * 0.95, z = (R() - 0.5) * 5.7, a = R() * TAU, y = 0.84 - Math.abs(x) * 0.42, w = 0.3 + R() * 0.16, h = 0.2 + R() * 0.12, c = Math.cos(a) * w, d = Math.sin(a) * w;
      for (const g of [1, -1]) { const c0 = vb.v(x - c * g, y - h * 0.7, z - d * g, 0, 1, 0, 0.05, 0.1, LEAF.SHRUB, 0.6, 0.66, 0.5, 0), c1 = vb.v(x + c * g, y - h * 0.7, z + d * g, 0, 1, 0, 0.95, 0.1, LEAF.SHRUB, 0.6, 0.66, 0.5, 0), c2 = vb.v(x + c * g, y + h, z + d * g, 0, 1, 0, 0.95, 0.95, LEAF.SHRUB, 0.8, 0.84, 0.56, 0.3), c3 = vb.v(x - c * g, y + h, z - d * g, 0, 1, 0, 0.05, 0.95, LEAF.SHRUB, 0.8, 0.84, 0.56, 0.3); vb.quad(c0, c1, c2, c3); } }
    VEG.cover.tea = { mesh: vb.build(), fade: 'crop' }; }
}

// ── 配置
const TREE_MIX = {
  city: [['broad', 1]], park: [['broad', 0.42], ['acacia', 0.36], ['bamboo', 0.08], ['banana', 0.06], ['shrub', 0.08]],
  ridgeN: [['acacia', 0.58], ['broad', 0.27], ['bamboo', 0.05], ['shrub', 0.1]], tunnel: [['broad', 0.5], ['acacia', 0.3], ['banana', 0.1], ['shrub', 0.1]],
  mixed: [['acacia', 0.6], ['broad', 0.25], ['bamboo', 0.05], ['shrub', 0.1]], pine: [['acacia', 0.5], ['broad', 0.32], ['banana', 0.08], ['shrub', 0.1]],
  twist: [['acacia', 0.46], ['broad', 0.34], ['bamboo', 0.1], ['banana', 0.03], ['shrub', 0.07]], plateau: [['broad', 0.5], ['acacia', 0.3], ['betel', 0.1], ['shrub', 0.1]],
  hengshan: [['acacia', 0.5], ['broad', 0.35], ['shrub', 0.15]], descent: [['acacia', 0.45], ['broad', 0.35], ['bamboo', 0.12], ['shrub', 0.08]],
  tea: [['broad', 0.5], ['betel', 0.3], ['acacia', 0.2]], town: [['broad', 1]]
};
function pickSpecies(mix, r) { let a = 0; for (const m of mix) { a += m[1]; if (r < a) return m[0]; } return mix[0][0]; }

function placeVegetation() {
  VEG.chunks = [];
  const CHS = VEG.CHS, R = mulberry32(20261116), tr = {}, zp = {};
  const nCh = Math.ceil((TR.n - 1) / CHS);
  for (let c = 0; c < nCh; c++) { const im = Math.min(TR.n - 1, c * CHS + CHS / 2 | 0); VEG.chunks.push({ trees: [], cover: { grass: [], turf: [], silver: [], pine: [], tea: [], bamboo: [], lily: [] }, cx: TR.x[im], cy: TR.y[im], cz: TR.z[im], r: 190 }); }
  const lattice = new Set();
  const addTree = (name, x, z, scale, s) => {
    if (signHidden(x, z)) return;
    const ids = SP_ID[name], sv = ids[(R() * ids.length) | 0];
    if (ROUTE.bridge(s) > 0.01) { const gi = gridIdx(x, z); if (gi < 0 || Math.abs(TG.D[gi]) < 20) return; } // 橋邊不種樹
    const ch = VEG.chunks[clamp(Math.floor(s / DS / CHS), 0, nCh - 1)];
    if (ROUTE.alpine) { // 冷杉的枝條從根部就長出來：靠路太近的往外移，枝條不伸過護欄
      const t = trackAt(TG.S[gridIdx(x, z)], ALP.t), d = (x - t.x) * t.nx + (z - t.z) * t.nz, k = t.hw + BARRIER_OFF + 0.25 + VEG.sv[sv].lod0.C * scale - Math.abs(d);
      if (k > 0) { x += t.nx * Math.sign(d) * k; z += t.nz * Math.sign(d) * k; }
    }
    ch.trees.push(x, groundY(x, z) - 0.05, z, scale, R() * TAU, R(), sv);
  };
  const okSpot = (x, z, s, minD) => {
    const gi = gridIdx(x, z); if (gi < 0 || TG.S[gi] < 0) return -1;
    if (TG.MASK[gi] & 1) return -1;
    if (TG.H[gi] < ROUTE.seaMin) return -1;
    if (Math.abs(TG.D[gi]) < minD) return -1;
    if (Math.abs(TG.S[gi] - s) > 46) return -1;
    return gi;
  };
  for (let i = 0; i < TR.n - 1; i += 3) {
    const s = i * DS; trackAt(s, tr); const zn = zoneOf(s), mix = zn.mix || TREE_MIX[zn.id]; zoneParams(s, zp);
    if (s > S_END - 6) break;
    const jn = inJunction(s, 9);
    for (let sd = -1; sd <= 1; sd += 2) {
      // 行道樹
      const rw = zn.row, every = Math.max(1, Math.round(rw.sp / (DS * 3)));
      if (!jn && (i / 3 | 0) % every === (sd > 0 ? 0 : (every >> 1)) && R() < rw.p && s > 70 && !(ROUTE.rowSkip && ROUTE.rowSkip(s, sd))) {
        const d = sd * (tr.hw + BARRIER_OFF + 1.7 + R() * (rw.ty === 'terminalia' ? 0.3 : 1.6)), x = tr.x + tr.nx * d, z = tr.z + tr.nz * d;
        if (okSpot(x, z, s, tr.hw + 2.5) >= 0) {
          const ty = Array.isArray(rw.ty) ? pickSpecies(rw.ty, R()) : rw.ty === 'mix' ? pickSpecies([['acacia', 0.5], ['broad', 0.4], ['bamboo', 0.1]], R()) : rw.ty === 'banyan' ? 'broad' : rw.ty;
          addTree(ty, x, z, rw.ty === 'terminalia' ? 1.05 + R() * 0.15 : 0.9 + R() * 0.35, s);
        }
      }
      // 區塊填充
      for (let dd = tr.hw + 6; dd < 150; dd += 6.5) {
        const ss = s + (R() - 0.5) * 6, d = sd * (dd + (R() - 0.5) * 6); const t2 = trackAt(clamp(ss, 0, TR.len), VEG._t || (VEG._t = {}));
        const x = t2.x + t2.nx * d, z = t2.z + t2.nz * d;
        const gi = okSpot(x, z, ss, t2.hw + 5.2); if (gi < 0) { R(); continue; }
        const lu = TG.LU[gi], fall = dd < 70 ? 1 : lerp(1, 0.4, (dd - 70) / 80);
        const r = R();
        if (lu === LU.FOREST) { if (r < 0.8 * zn.dens * fall) { const cl = vnoise(x / 38, z / 38, 91); const name = cl > 0.74 && (zn.id === 'twist' || zn.id === 'park' || zn.id === 'descent' || zn.id === 'ridgeN') ? 'bamboo' : pickSpecies(mix, R()); addTree(name, x, z, name === 'shrub' ? 1 : 0.8 + R() * 0.5, ss); } }
        else if (lu === LU.BAMBOO) { if (r < 0.62 * fall) addTree(R() < 0.8 ? 'bamboo' : 'broad', x, z, 0.85 + R() * 0.4, ss); }
        else if (lu === LU.ORCHARD || lu === LU.BETEL || lu === LU.CYPRESS) {
          const g = lu === LU.ORCHARD ? 7.2 : lu === LU.BETEL ? 4.2 : 4.6, lx = Math.round(x / g), lz = Math.round(z / g);
          for (let ox = -1; ox <= 1; ox++) for (let oz = -1; oz <= 1; oz++) {
            const key = (lx + ox) * 100003 + (lz + oz) + lu * 7e9; if (lattice.has(key)) continue;
            const jx = (lx + ox) * g + (hash2(lx + ox, lz + oz, 5) - 0.5) * (lu === LU.CYPRESS ? 2.2 : 0.7), jz = (lz + oz) * g + (hash2(lx + ox, lz + oz, 6) - 0.5) * (lu === LU.CYPRESS ? 2.2 : 0.7);
            const g2 = okSpot(jx, jz, ss, t2.hw + 5.5); if (g2 < 0 || TG.LU[g2] !== lu) continue;
            lattice.add(key);
            if (lu === LU.CYPRESS && hash2(lx + ox, lz + oz, 8) < 0.12) continue;
            addTree(lu === LU.ORCHARD ? 'lychee' : lu === LU.BETEL ? (zn.palm || 'betel') : 'cypress', jx, jz, 0.85 + hash2(lx + ox, lz + oz, 7) * 0.35, TG.S[g2]);
          }
        }
        else if (lu === LU.TEA || lu === LU.PINE || lu === LU.VEG) { if (r < 0.022) addTree(zn.id === 'tea' || zn.id === 'plateau' ? (R() < 0.7 ? 'betel' : 'broad') : 'broad', x, z, 0.9 + R() * 0.3, ss); }
        else if (lu === LU.PASTURE) { if (r < (zn.pastureP === undefined ? 0.05 : zn.pastureP)) addTree(zn.pasture || (R() < 0.7 ? 'broad' : 'acacia'), x, z, 0.9 + R() * 0.4, ss); else if (ROUTE.alpine) { const cl = vnoise(x / 30, z / 30, 95); if (cl > 0.56 && r < 0.06 + (cl - 0.56) * 1.5) { const q = R(); addTree(q < 0.16 ? 'slate' : q < 0.5 ? 'juniper' : q < 0.76 ? 'rhodoR' : 'rhodoW', x, z, 0.7 + R() * 0.6, ss); } } else if (zn.rocks) { const cl = vnoise(x / 34, z / 34, 95); if (cl > 0.6 && r < 0.05 + (cl - 0.6) * 1.1) { const q = R(); addTree(q < 0.3 ? 'rock' : q < 0.62 ? 'scrub' : q < 0.82 ? 'pandanus' : 'sisal', x, z, 0.55 + R() * 0.7, ss); } } }
        else if (lu === LU.SCRUB) { const cl = vnoise(x / 17, z / 17, 93); if (r < 0.62 * fall) addTree(cl > 0.62 ? 'pandanus' : cl < 0.16 ? 'hibiscus' : R() < 0.14 ? 'sisal' : 'scrub', x, z, 0.75 + R() * 0.5, ss); }
        else if (lu === LU.ROCK) { if (r < 0.3 * fall) addTree(R() < 0.85 ? 'slate' : 'juniper', x, z, 0.5 + R() * R() * 1.5, ss); }
        else if (lu === LU.TOWN) { if (r < 0.06) addTree(R() < 0.5 ? 'banana' : 'broad', x, z, 0.8 + R() * 0.3, ss); }
      }
    }
  }
  if (ROUTE.alpine) alpineForest(nCh);
  // 路緣草叢、芒草、灌叢
  for (let i = 30; i < TR.n - 10; i++) {
    const s = i * DS; trackAt(s, tr); const zn = zoneOf(s); if (zn.id === 'city' || zn.id === 'town' || zn.town || zn.nograss || ROUTE.bridge(s) > 0.2 || inJunction(s, 8)) continue;
    const ch = VEG.chunks[clamp(Math.floor(i / CHS), 0, nCh - 1)]; zoneParams(s, zp); if (ROUTE.alpine) alpineCover(ch, s, tr, R);
    for (let sd = -1; sd <= 1; sd += 2) {
      const gk = zn.grassy ? 'turf' : 'grass';
      for (let k = 0; k < (ROUTE.alpine ? 0 : 15); k++) { // 越靠近路面越密、越矮
        const e = R(), o = k < 4 ? 0.7 + R() * 0.8 : 1.6 + e * e * 9.5, d = sd * (tr.hw + o), ss = s + R() * DS, t2 = trackAt(ss, VEG._t);
        const x = t2.x + t2.nx * d, z = t2.z + t2.nz * d; const gi = gridIdx(x, z); if (gi < 0 || (TG.MASK[gi] & 1)) continue;
        if (k >= 4 && Math.abs(TG.D[gi]) < t2.hw + 0.8) continue;
        const lu = TG.LU[gi]; if (lu === LU.SAND || (o > 6 && (lu === LU.TEA || lu === LU.PINE))) continue;
        const y = o < 7 ? shoulderY(ss, d, t2, x, z) : gridH(x, z); if (y < ROUTE.sea + 1.1) continue;
        ch.cover[gk].push(x, y - 0.04, z, (k < 4 ? 0.42 : 0.62) + R() * 0.6, R() * TAU, R(), 1, 0);
      }
      if (R() < (ROUTE.silver)) { const o = 2.4 + R() * 6, d = sd * (tr.hw + o), x = tr.x + tr.nx * d, z = tr.z + tr.nz * d, gi = gridIdx(x, z); if (gi >= 0 && !(TG.MASK[gi] & 1) && Math.abs(TG.D[gi]) > tr.hw + 1.8) ch.cover.silver.push(x, shoulderY(s, d, tr, x, z) - 0.05, z, 0.7 + R() * 0.6, R() * TAU, R(), 1, 0); }
      if (R() < 0.07 && zn.w[0] > 0.15) { const o = 3.4 + R() * 5, d = sd * (tr.hw + o), x = tr.x + tr.nx * d, z = tr.z + tr.nz * d; if (okSpot(x, z, s, tr.hw + 3) >= 0) addTree(ROUTE.alpine ? pickSpecies([['rhodoR', 0.42], ['rhodoW', 0.33], ['juniper', 0.25]], R()) : ROUTE.water ? (R() < 0.75 ? 'scrub' : 'shrub') : R() < 0.25 ? 'banana' : 'shrub', x, z, 0.7 + R() * 0.5, s); }
    }
  }
  // 茶園與鳳梨田：以世界座標列距排列，與地表著色一致
  const c = TG.cell;
  for (let gz = 1; gz < TG.nz - 1; gz++) for (let gx = 1; gx < TG.nx - 1; gx++) {
    const o = gz * TG.nx + gx, lu = TG.LU[o]; if (lu !== LU.TEA && lu !== LU.PINE) continue;
    const ad = Math.abs(TG.D[o]); if (ad > (lu === LU.TEA ? 78 : 46) || TG.S[o] < 0 || (TG.MASK[o] & 3)) continue;
    const hw = trackAt(TG.S[o], tr).hw; if (ad < hw + 8.5) continue;
    const x = TG.x0 + gx * c, z = TG.z0 + gz * c, orr = TG.OR[o];
    const ch = VEG.chunks[clamp(Math.floor(TG.S[o] / DS / CHS), 0, nCh - 1)];
    const pitch = lu === LU.TEA ? 1.8 : 1.5, lo = (orr ? x : z) - c / 2, k0 = Math.ceil(lo / pitch - 0.5), k1 = Math.floor((lo + c) / pitch - 0.5 - 1e-6);
    for (let k = k0; k <= k1; k++) {
      const rc = (k + 0.5) * pitch;
      if (lu === LU.TEA) {
        const px = orr ? rc : x, pz = orr ? z : rc;
        const ya = gridH(orr ? px : px - 3, orr ? pz - 3 : pz), yb = gridH(orr ? px : px + 3, orr ? pz + 3 : pz);
        ch.cover.tea.push(px, (ya + yb) / 2 + 0.06, pz, 1, orr ? 0 : PI / 2, hash2(k, gx + gz, 3), 1, (yb - ya) / 6);
      } else {
        for (let m = 0; m < 5; m++) { const al = (orr ? z : x) - c / 2 + (m + 0.5) * 1.2 + (hash2(k, m + gx * 7 + gz * 13, 2) - 0.5) * 0.3, px = orr ? rc : al, pz = orr ? al : rc;
          ch.cover.pine.push(px, gridH(px, pz) + 0.05, pz, 0.8 + hash2(k, m + gx, 4) * 0.4, hash2(k, m + gz, 5) * TAU, hash2(m, k + gx, 6), 1, 0); }
      }
    }
  }
  // 封裝
  let nt = 0, ng = 0;
  for (const ch of VEG.chunks) {
    ch.trees = new Float32Array(ch.trees); nt += ch.trees.length / 7;
    let y0 = 1e9, y1 = -1e9, rr = 0; for (let k = 0; k < ch.trees.length; k += 7) { rr = Math.max(rr, Math.hypot(ch.trees[k] - ch.cx, ch.trees[k + 2] - ch.cz)); y0 = Math.min(y0, ch.trees[k + 1]); y1 = Math.max(y1, ch.trees[k + 1]); }
    ch.r = rr + 14; if (ch.trees.length) ch.cy = (y0 + y1) / 2 + 5; ch.r = Math.hypot(ch.r, (y1 - y0) / 2 + 10);
    for (const key in ch.cover) {
      const arr = ch.cover[key]; if (!arr.length) { ch.cover[key] = null; continue; }
      const data = new Float32Array(arr), mesh = VEG.cover[key].mesh;
      if (VEG.cover[key].tint) for (let a = data.length / 8 - 1; a > 0; a--) { const b = (R() * (a + 1)) | 0; for (let q = 0; q < 8; q++) { const t = data[a * 8 + q]; data[a * 8 + q] = data[b * 8 + q]; data[b * 8 + q] = t; } } ng += data.length / 8;
      const vao = gl.createVertexArray(); gl.bindVertexArray(vao);
      // 重用網格的頂點緩衝
      gl.bindBuffer(gl.ARRAY_BUFFER, mesh.vb); bindLayout(mesh.I);
      gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, mesh.ib);
      const ib = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, ib); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(5); gl.vertexAttribPointer(5, 4, gl.FLOAT, false, 32, 0); gl.vertexAttribDivisor(5, 1);
      gl.enableVertexAttribArray(6); gl.vertexAttribPointer(6, 4, gl.FLOAT, false, 32, 16); gl.vertexAttribDivisor(6, 1);
      gl.bindVertexArray(null);
      ch.cover[key] = { vao, n: data.length / 8, count: mesh.count };
    }
  }
  VEG.stats.trees = nt; VEG.stats.cover = ng;
}

// ── 繪製
function vegPush(sv, lod, x, y, z, sc, rot, tint, fade) {
  let d = lod ? sv.d1 : sv.d0, n = lod ? sv.n1 : sv.n0;
  if (n * 8 >= d.length) { const nd = new Float32Array(d.length * 2); nd.set(d); d = nd; if (lod) sv.d1 = d; else sv.d0 = d; }
  const o = n * 8; d[o] = x; d[o + 1] = y; d[o + 2] = z; d[o + 3] = sc; d[o + 4] = rot; d[o + 5] = tint; d[o + 6] = fade; d[o + 7] = 0;
  if (lod) sv.n1 = n + 1; else sv.n0 = n + 1;
}
const vegLod = (sv, lod, sh) => sh ? sv.lodS : lod ? sv.lod1 : sv.lod0;
// 所有樹種的位置合成一份、一次上傳（分三十幾次傳，樹林裡每幀多花 2 毫秒）；六個緩衝區輪流用，不必等上一次的畫完
const VI = { d: new Float32Array(16384), b: [], k: 0 };
function vegUpload() {
  let o = 0;
  for (const sv of VEG.sv) for (let lod = 0; lod < 2; lod++) {
    const n = (lod ? sv.n1 : sv.n0) * 8; if (!n) continue;
    if (o + n > VI.d.length) { const d = new Float32Array((o + n) * 2); d.set(VI.d); VI.d = d; }
    VI.d.set((lod ? sv.d1 : sv.d0).subarray(0, n), o); o += n;
  }
  const k = VI.k = (VI.k + 1) % 6; gl.bindBuffer(gl.ARRAY_BUFFER, VI.b[k] || (VI.b[k] = gl.createBuffer())); if (o) gl.bufferData(gl.ARRAY_BUFFER, VI.d.subarray(0, o), gl.DYNAMIC_DRAW);
}
// first：剛上傳完的第一趟，順便指定各樹種從哪裡讀；last：最後一趟，清掉清單
function vegDraw(first, last, sh) {
  let o = 0;
  for (const sv of VEG.sv) {
    for (let lod = 0; lod < 2; lod++) {
      const n = lod ? sv.n1 : sv.n0; if (!n) continue;
      const m = vegLod(sv, lod, sh); gl.bindVertexArray(m.vao); if (first) { vegAt(o); o += n * 32; }
      gl.drawElementsInstanced(gl.TRIANGLES, m.count, gl.UNSIGNED_SHORT, 0, n);
      REN.stats.tris += m.count / 3 * n;
    }
    if (last) { sv.n0 = 0; sv.n1 = 0; }
  }
}
let vegBn = 0;
function drawVegMain(phase) { if (phase) vegColor(); else vegDepth(); }
// 樹葉前後重疊很多層：地形之前先只畫深度（便宜），被樹遮住的地面、後面的葉片就都不必計算光影
function vegDepth() {
  const q = REN.q, pl = CAM.planes, cp = CAM.pos;
  const near2 = q.treeNear * q.treeNear, mid2 = q.treeMid * q.treeMid, far = q.treeFar, far2 = far * far;
  let bn = 0; const bd = VEG.billData;
  for (const ch of VEG.chunks) {
    const dc = Math.hypot(ch.cx - cp[0], ch.cz - cp[2]);
    if (dc - ch.r > far || !sphereInFrustum(pl, ch.cx, ch.cy, ch.cz, ch.r)) continue;
    const t = ch.trees;
    for (let k = 0; k < t.length; k += 7) {
      const x = t[k], y = t[k + 1], z = t[k + 2], dx = x - cp[0], dz = z - cp[2], dy = y - cp[1], d2 = dx * dx + dz * dz + dy * dy;
      if (d2 > far2) continue;
      const sv = VEG.sv[t[k + 6]];
      if (d2 < mid2 || sv.noBill) {
        if (sv.noBill && d2 > mid2 * 0.5) continue;
        const rr = sv.R * t[k + 3] * 1.3;
        if (!sphereInFrustum(pl, x, y + rr * 0.8, z, rr * 1.3)) continue;
        vegPush(sv, d2 < near2 ? 0 : 1, x, y, z, t[k + 3], t[k + 4], t[k + 5], 1);
      } else {
        if (d2 > 200000 && ((k / 7) & 1)) continue;
        if (bn >= 16384) continue;
        const o = bn * 8, dd = Math.sqrt(d2); bd[o] = x; bd[o + 1] = y; bd[o + 2] = z; bd[o + 3] = sv.R * 2 * t[k + 3]; bd[o + 4] = sv.layer; bd[o + 5] = t[k + 5]; bd[o + 6] = sat((far - dd) / 60); bd[o + 7] = 0; bn++;
      }
    }
  }
  vegBn = bn; const P = vegStart(); vegUpload();
  gl.uniform1f(P.u('uPre'), 1); gl.colorMask(false, false, false, false); vegDraw(true, false); gl.colorMask(true, true, true, true); gl.enable(gl.CULL_FACE);
}
function vegStart() { gl.disable(gl.CULL_FACE); const P = useProg(PROGS.veg); bindTex(0, TEX.leaf, gl.TEXTURE_2D_ARRAY); gl.uniform4f(P.u('uFade'), 1e8, 2e8, 1, ROUTE.alpine ? 1 : 0); gl.uniform4f(P.u('uGrass'), 0, 0, 0, 0); return P; }
// 第二趟：樹木只替最前面、真正看得到的那一片上色；接著是草叢、茶樹與遠景貼片
function vegColor() {
  const q = REN.q, pl = CAM.planes, cp = CAM.pos, bn = vegBn, bd = VEG.billData; let P = vegStart();
  gl.uniform1f(P.u('uPre'), 0); gl.depthMask(false); gl.depthFunc(gl.EQUAL); vegDraw(false, true);
  gl.uniform1f(P.u('uPre'), 2); gl.depthMask(true); gl.depthFunc(gl.LESS);
  // 地被
  const fades = { grass: [q.grass * 0.55, q.grass], grass2: [q.grass * 1.2, q.grass * 2], crop: [q.crop * 0.75, q.crop] };
  for (const key in VEG.cover) {
    const fd = fades[VEG.cover[key].fade]; if (fd[1] <= 2) continue; gl.uniform4f(P.u('uFade'), fd[0], fd[1], key === 'tea' ? 0 : 1, 0); gl.uniform4f(P.u('uGrass'), ROUTE.dry, VEG.cover[key].tint || 0, 0, key === 'bamboo' ? 1 : 0);
    if (key === 'tea') gl.enable(gl.CULL_FACE); else gl.disable(gl.CULL_FACE);
    for (const ch of VEG.chunks) {
      const cv = ch.cover[key]; if (!cv) continue;
      const dc = Math.hypot(ch.cx - cp[0], ch.cz - cp[2]); if (dc - 110 > fd[1] || !sphereInFrustum(pl, ch.cx, ch.cy, ch.cz, 115)) continue;
      const nn = VEG.cover[key].tint ? Math.ceil(cv.n * (q.cov || 1)) : cv.n; // 畫質較低時只畫前面一部分（配置時已打亂順序）
      gl.bindVertexArray(cv.vao); gl.drawElementsInstanced(gl.TRIANGLES, cv.count, gl.UNSIGNED_SHORT, 0, nn);
      REN.stats.tris += cv.count / 3 * nn;
    }
  }
  gl.disable(gl.CULL_FACE);
  if (bn) {
    P = useProg(PROGS.bill); bindTex(0, VEG.impTex, gl.TEXTURE_2D_ARRAY);
    gl.bindVertexArray(VEG.bill.vao); gl.bindBuffer(gl.ARRAY_BUFFER, VEG.bill.instBuf); gl.bufferData(gl.ARRAY_BUFFER, bd.subarray(0, bn * 8), gl.DYNAMIC_DRAW);
    gl.drawElementsInstanced(gl.TRIANGLES, 6, gl.UNSIGNED_SHORT, 0, bn);
  }
  gl.enable(gl.CULL_FACE);
  VEG.stats.bill = bn;
}
function drawVegShadow(ci, part, n) { // 樹種平均分給 n 份
  const far = ci & 1;
  for (const ch of VEG.chunks) {
    if (!shadowSees(ci, ch.cx, ch.cy, ch.cz, ch.r)) continue;
    const t = ch.trees;
    for (let k = 0; k < t.length; k += 7) {
      if (t[k + 6] % n !== part) continue;
      const sv = VEG.sv[t[k + 6]]; if (far && sv.noBill) continue;
      const rr = sv.R * t[k + 3]; if (!shadowSees(ci, t[k], t[k + 1] + rr, t[k + 2], rr * 1.25)) continue;
      vegPush(sv, 1, t[k], t[k + 1], t[k + 2], t[k + 3], t[k + 4], t[k + 5], 1);
    }
  }
  gl.disable(gl.CULL_FACE);
  const P = useProg(PROGS.veg_sh); bindTex(0, TEX.leaf, gl.TEXTURE_2D_ARRAY); gl.uniform4f(P.u('uGrass'), 0, 0, 0, 0);
  gl.uniform4f(P.u('uFade'), 1e8, 2e8, 1, 0);
  vegUpload(); vegDraw(true, true, true);
  if (!far && part === 1 % n) { // 近層：茶樹列也投影
    gl.uniform4f(P.u('uFade'), 1e8, 2e8, 0, 0);
    for (const ch of VEG.chunks) { const cv = ch.cover.tea; if (!cv || !shadowSees(ci, ch.cx, ch.cy, ch.cz, 110)) continue; gl.bindVertexArray(cv.vao); gl.drawElementsInstanced(gl.TRIANGLES, cv.count, gl.UNSIGNED_SHORT, 0, cv.n); }
  }
  gl.enable(gl.CULL_FACE);
}
