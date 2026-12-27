/* 惑星図鑑 — リアルタイム3D惑星レンダラー
 *
 * ページ内の <canvas class="g3d" data-planet="earth"> を見つけて、そこに惑星を描きます。
 * 外部ライブラリは使いません（素の WebGL）。WebGL が使えない環境では何もしないので、
 * その場合は下に置いた CSS の惑星がそのまま見えます。
 *
 * しくみ
 *   ・画面外に WebGL の canvas を1枚だけ持ち、1フレームに1回、必要な惑星をまとめて描く
 *     （1枚の中に区画を並べる）。
 *   ・描いた区画を、それぞれの <canvas class="g3d">（ふつうの 2D canvas）へ drawImage で写す。
 *     こうすると惑星の canvas は普通の要素としてスクロール・変形・アニメーションできる。
 *   ・球はポリゴンではなく、フラグメントシェーダーで1画素ずつ「球との交点」を計算して描く。
 *
 * canvas に書ける属性
 *   data-planet  mercury / venus / earth / mars / jupiter / saturn / uranus / neptune / sun（必須）
 *   data-tilt    自転軸を画面の中で時計回りにかたむける角度（度）。既定 0
 *   data-spin    1回転にかかる秒数。既定 60
 *   data-dir     "-1" で逆回転（金星）
 *   data-scale   惑星の直径 ÷ canvas の高さ。既定 0.8（太陽は 0.5）
 *   data-light   光の向き "x,y,z"（x 右・y 上・z 手前）。既定 "-0.55,0.45,0.70"
 *   data-incl    自転軸を手前にたおす角度（度）。既定は惑星ごと
 *   data-rings   "0" で環を描かない / "1" で必ず描く（既定：土星は描く、天王星は入りきるときだけ）
 *   data-drag    "1" でドラッグして回せる
 *   data-lon     はじめに正面へ向ける経度のずれ（度）。既定 0
 *
 * 描けたら canvas に g3d-ready、親要素に has-3d のクラスを付けます。
 * 同じ惑星の canvas が複数あるときは、同じ向き（同じ自転の進み）で描きます。
 *
 * window.Planets3D
 *   supported        WebGL で描けるか
 *   start() / stop() 描画の再開と停止（stop のあとは start を呼ぶまで止まったまま）
 *   refresh()        canvas を探し直す（ふつうは自動で見つけるので呼ばなくてよい）
 *   base, assets     画像の場所。assets に { 'eq-earth': 'data:...' } のように入れると、そちらを使う。
 *                    このファイルを読みこむ前に window.Planets3D = { assets: {...} } と書いておいてもよい
 *   adaptive         重いときに画素数を自動で下げるか（既定 true）
 */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const DEG = Math.PI / 180;
  const MAX_SIDE = 2048; // 1つの canvas の長辺の上限（画素）
  const ATLAS_W = 2048; // まとめ描き用 canvas の横幅の上限
  const ATLAS_H = 4096;

  // ---------------------------------------------------------------- 惑星ごとの設定
  // prog: シェーダーの種類 / tex: 色の地図 / aux: 高さの地図 / cloud: 雲の地図
  // incl: 軸を手前にたおす角度 / amb: 夜側の明るさ / wrap: 昼夜の境目のやわらかさ
  // limb: ふちの暗さ / atmo: 大気の色と強さ / halo: 外側のにじみ [幅, 強さ]
  const PLANETS = {
    mercury: { prog: 'BUMP', tex: 'eq-mercury', aux: 'eq-mercury-h', incl: 6, amb: 0.0035, wrap: 0.0, limb: 0.0, atmo: [0, 0, 0], atmoK: 0, halo: [0.01, 0], bump: 2.6 },
    venus: { prog: 'FLOW', tex: 'eq-venus', incl: 6, amb: 0.006, wrap: 0.24, limb: 0.22, atmo: [1.0, 0.9, 0.68], atmoK: 0.5, halo: [0.03, 0.55], flow: [0.005, 5.0, 26] },
    earth: { prog: 'BUMP EARTH', tex: 'eq-earth', aux: 'eq-earth-h', cloud: 'eq-earth-clouds', incl: 14, amb: 0.003, wrap: 0.09, limb: 0.0, atmo: [0.36, 0.62, 1.0], atmoK: 0.75, halo: [0.026, 0.85], bump: 1.1 },
    mars: { prog: 'BUMP', tex: 'eq-mars', aux: 'eq-mars-h', incl: 10, amb: 0.004, wrap: 0.03, limb: 0.0, atmo: [1.0, 0.7, 0.5], atmoK: 0.3, halo: [0.012, 0.32], bump: 1.5 },
    jupiter: { prog: 'FLOW', tex: 'eq-jupiter', incl: 5, amb: 0.005, wrap: 0.08, limb: 0.42, atmo: [1.0, 0.88, 0.72], atmoK: 0.18, halo: [0.01, 0.22], flow: [0.0035, 13.0, 18] },
    saturn: { prog: 'FLOW RINGS', tex: 'eq-saturn', incl: 18, amb: 0.005, wrap: 0.08, limb: 0.42, atmo: [1.0, 0.92, 0.72], atmoK: 0.14, halo: [0.008, 0.14], flow: [0.003, 11.0, 22], ring: 'saturn', rings: true },
    uranus: { prog: 'FLOW', progRings: 'FLOW RINGS', tex: 'eq-uranus', incl: 14, amb: 0.006, wrap: 0.14, limb: 0.36, atmo: [0.72, 0.95, 0.98], atmoK: 0.3, halo: [0.014, 0.4], flow: [0.002, 6.0, 30], ring: 'uranus', rings: 'fit' },
    neptune: { prog: 'FLOW', tex: 'eq-neptune', incl: 10, amb: 0.006, wrap: 0.1, limb: 0.4, atmo: [0.42, 0.6, 1.0], atmoK: 0.42, halo: [0.016, 0.5], flow: [0.0025, 9.0, 20] },
    sun: { prog: 'SUN', scale: 0.5 },
  };

  // ---------------------------------------------------------------- シェーダー
  const VERT = 'ATTR vec2 aPos;\nvoid main() { gl_Position = vec4(aPos, 0.0, 1.0); }\n';

  // 惑星（#define で BUMP / EARTH / FLOW / RINGS を切りかえる）
  const FRAG_PLANET = `
uniform vec2 uCenter;      // 惑星の中心（画素）
uniform float uR;          // 惑星の半径（画素）
uniform mat3 uRot;         // 視点の座標 → 惑星の座標（y が自転軸）
uniform vec3 uLight;       // 光の向き（視点の座標）
uniform vec3 uAxis;        // 自転軸（視点の座標）
uniform float uPhase;      // 自転の進み（経度のずれ、ラジアン）
uniform sampler2D uTex;
uniform sampler2D uAux;     // 高さの地図
uniform sampler2D uCloudTex; // 雲の地図
uniform sampler2D uRing;
uniform vec4 uLit;         // amb, wrap, limb, bump
uniform vec4 uAtmo;        // 大気の色, 強さ
uniform vec2 uHalo;        // にじみの幅, 強さ
uniform vec3 uFlow;        // 流れの大きさ, 緯度方向の細かさ, いまの進み（0..1 をくり返す）
uniform vec3 uRingR;       // 環の内側の半径, 外側の半径, 環を描くか(1/0)
uniform float uCloud;      // 雲のずれ（経度、0..1）

const float PI = 3.14159265;
const float GAMMA = 2.2;

vec3 toLin(vec3 c) { return pow(c, vec3(GAMMA)); }
vec3 toOut(vec3 c) { return pow(max(c, 0.0), vec3(1.0 / GAMMA)); }

// 前に置く色 a を、うしろの色 b に重ねる（どちらも乗算済みアルファ）
vec4 over(vec4 a, vec4 b) { return a + b * (1.0 - a.a); }

#ifdef RINGS
// 環の濃さと色（rho は惑星の半径を 1 とした中心からの距離）
vec4 ringAt(float rho, float fw) {
  float t = (rho - uRingR.x) / (uRingR.y - uRingR.x);
  if (t <= 0.0 || t >= 1.0) return vec4(0.0);
  float g = fw / (uRingR.y - uRingR.x);
  return TEXG(uRing, vec2(t, 0.5), vec2(g, 0.0), vec2(0.0));
}
#endif

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uR;
  float r = length(p);
  float px = 1.0 / uR;
  vec3 L = uLight;
  vec4 col = vec4(0.0);

  // ---------------- 外側のにじみ（大気の光）
  if (r > 1.0 - px && uHalo.y > 0.0) {
    vec2 d = p / max(r, 1e-4);
    float lit = clamp((dot(vec3(d, 0.0), L) + 0.35) / 1.35, 0.0, 1.0);
    float a = exp(-max(r - 1.0, 0.0) / uHalo.x) * uHalo.y * (0.12 + 0.88 * lit);
    a += exp(-max(r - 1.0, 0.0) / (uHalo.x * 4.5)) * uHalo.y * 0.16 * lit;
    col = vec4(uAtmo.rgb * a, a);
  }

  // ---------------- 惑星の本体
  float cov = clamp((1.0 - r) / px + 0.5, 0.0, 1.0);
  float zs = -1e3; // この画素での球の手前の面の奥行き（環の前後を決める）
  if (cov > 0.0) {
    float rc = min(r, 0.9995);
    vec2 q = p * (rc / max(r, 1e-5));
    float z = sqrt(1.0 - rc * rc);
    zs = z;
    vec3 N = vec3(q, z);
    vec3 P = uRot * N;

    // 経度・緯度と、1画素ぶん動いたときの変化（ミップマップ選び用。継ぎ目や極でも乱れない）
    float lon = atan(P.x, P.z);
    float sinLat = clamp(P.y, -1.0, 1.0);
    float cosLat = sqrt(max(1.0 - sinLat * sinLat, 1e-4));
    vec2 uv = vec2((lon + uPhase) / (2.0 * PI) + 0.5, 0.5 - asin(sinLat) / PI);
    float zc = max(z, 0.14);
    vec3 dPx = uRot * vec3(1.0, 0.0, -q.x / zc) * px;
    vec3 dPy = uRot * vec3(0.0, 1.0, -q.y / zc) * px;
    float eq = max(P.x * P.x + P.z * P.z, 0.03);
    float cl = max(cosLat, 0.17);
    vec2 gx = vec2((P.z * dPx.x - P.x * dPx.z) / eq / (2.0 * PI), -dPx.y / cl / PI);
    vec2 gy = vec2((P.z * dPy.x - P.x * dPy.z) / eq / (2.0 * PI), -dPy.y / cl / PI);

    // 惑星の表面にそった「東」と「北」
    vec3 E = normalize(vec3(P.z, 0.0, -P.x) + vec3(1e-5, 0.0, 0.0));
    vec3 Nn = cross(P, E);
    vec3 Lp = uRot * L;
    float geo = dot(N, L);

#ifdef FLOW
    // 帯ごとに少しずつちがう速さで流れる雲。2枚をずらして入れかえ続けるので、模様はくずれない
    float lat = asin(sinLat);
    float jet = sin(lat * uFlow.y) + 0.5 * sin(lat * uFlow.y * 2.3 + 1.3);
    float f = uFlow.x * jet;
    float ph = uFlow.z;
    float ph2 = fract(ph + 0.5);
    vec3 c0 = TEXG(uTex, uv - vec2(f * (ph - 0.5), 0.0), gx, gy).rgb;
    vec3 c1 = TEXG(uTex, uv - vec2(f * (ph2 - 0.5), 0.0), gx, gy).rgb;
    vec3 tex = mix(c1, c0, 1.0 - abs(2.0 * ph - 1.0));
#else
    vec3 tex = TEXG(uTex, uv, gx, gy).rgb;
#endif
    vec3 alb = toLin(tex);
    float lam = geo;

#ifdef EARTH
    // 海かどうかは色から決める（青が強いところ）
    float water = smoothstep(0.05, 0.15, tex.b - max(tex.r, tex.g));
#endif
#ifdef BUMP
    // 高さの地図から面のかたむきを出して、クレーターや山に影をつける
    float eu = max(1.0 / 2048.0, length(vec2(gx.x, gy.x)) * 0.75);
    float ev = max(1.0 / 1024.0, length(vec2(gx.y, gy.y)) * 0.75);
    float hE = TEXG(uAux, uv + vec2(eu, 0.0), gx, gy).r - TEXG(uAux, uv - vec2(eu, 0.0), gx, gy).r;
    float hN = TEXG(uAux, uv - vec2(0.0, ev), gx, gy).r - TEXG(uAux, uv + vec2(0.0, ev), gx, gy).r;
    float sE = hE / (2.0 * eu * 2.0 * PI * cl);
    float sN = hN / (2.0 * ev * PI);
#ifdef EARTH
    sE *= 1.0 - water; sN *= 1.0 - water;
#endif
    vec3 Nb = normalize(P - uLit.w * 0.02 * (sE * E + sN * Nn));
    lam = dot(Nb, Lp);
#endif

    float wrap = uLit.y;
#ifdef EARTH
    // 雲と、雲が地表に落とす影
    vec2 cuv = uv + vec2(uCloud, 0.0);
    float cloud = TEXG(uCloudTex, cuv, gx, gy).r;
    vec2 sh = 0.011 * vec2(dot(Lp, E) / (2.0 * PI * cl), -dot(Lp, Nn) / PI);
    float cloudSh = TEXG(uCloudTex, cuv + sh, gx, gy).r;
#endif

    float day = clamp((lam + wrap) / (1.0 + wrap), 0.0, 1.0);
    day *= smoothstep(-wrap - 0.02, 0.07, geo);
    float limb = mix(1.0, pow(z, 0.6), uLit.z);
    vec3 lin = alb * (uLit.x + day * limb);

#ifdef EARTH
    lin *= 1.0 - 0.5 * cloudSh * smoothstep(0.0, 0.25, geo);
    // 海の照り返し
    vec3 Hv = normalize(L + vec3(0.0, 0.0, 1.0));
    float nh = max(dot(N, Hv), 0.0);
    float spec = (pow(nh, 300.0) * 0.32 + pow(nh, 50.0) * 0.15 + pow(nh, 9.0) * 0.05) * water * (1.0 - cloud) * smoothstep(0.0, 0.2, geo);
    lin += vec3(1.0, 0.92, 0.78) * spec;
    // 雲は自分でも光を受ける。昼夜の境目では夕焼け色になる
    float cday = clamp((geo + 0.16) / 1.16, 0.0, 1.0);
    vec3 ccol = mix(vec3(1.0, 0.70, 0.52), vec3(0.97, 0.98, 1.0), smoothstep(-0.06, 0.16, geo));
    lin = mix(lin, ccol * cday * 0.96 + vec3(0.55, 0.68, 1.0) * uLit.x * 1.4, cloud * 0.94);
    // 昼の空気のかすみ
    lin = mix(lin, toLin(uAtmo.rgb) * (0.25 + 0.75 * cday), 0.10 * cday);
#endif

#ifdef RINGS
    // 環が惑星に落とす影
    if (uRingR.z > 0.5) {
      float la = dot(L, uAxis);
      float t = -dot(N, uAxis) / (abs(la) < 1e-3 ? 1e-3 : la);
      if (t > 0.0) {
        float rho = length(N + t * L);
        lin *= 1.0 - 0.82 * ringAt(rho, 0.012).a;
      }
    }
#endif

    // ふちの大気（光の当たっている側だけ光る）
    float fres = pow(1.0 - z, 3.0);
    float sun = clamp((geo + 0.3) / 1.3, 0.0, 1.0);
    vec3 outc = toOut(lin);
    outc = mix(outc, uAtmo.rgb * (0.2 + 0.8 * sun), clamp(fres * uAtmo.a * sun * 1.6, 0.0, 0.85));
    col = over(vec4(outc * cov, cov), col);
  }

#ifdef RINGS
  // ---------------- 環（視線と環の平面との交点）
  if (uRingR.z > 0.5) {
    float az = abs(uAxis.z) < 0.02 ? 0.02 : uAxis.z;
    float zq = -(p.x * uAxis.x + p.y * uAxis.y) / az;
    vec3 Q = vec3(p, zq);
    float rho = length(Q);
    vec2 dz = -uAxis.xy / az;
    float fw = length(vec2(Q.x + zq * dz.x, Q.y + zq * dz.y)) / max(rho, 1e-4) * px;
    vec4 rg = ringAt(rho, fw * 1.5);
    if (rg.a > 0.002) {
      float la = dot(L, uAxis);
      // 光の当たっている面を見ているか、裏から透かして見ているか
      float sameSide = step(0.0, la * uAxis.z);
      vec3 front = rg.rgb * (0.34 + 0.66 * pow(abs(la), 0.35));
      vec3 back = rg.rgb * 0.5 * (1.0 - 0.8 * rg.a) + rg.rgb * 0.05;
      vec3 rc3 = mix(back, front, sameSide);
      // 惑星の影
      float qL = dot(Q, L);
      float perp = sqrt(max(dot(Q, Q) - qL * qL, 0.0));
      float shadow = (1.0 - smoothstep(-0.02, 0.02, qL)) * (1.0 - smoothstep(0.955, 1.02, perp));
      rc3 *= 1.0 - 0.93 * shadow;
      vec4 ring = vec4(rc3 * rg.a, rg.a);
      // 球より手前なら上に、奥なら下に重ねる
      col = zq > zs ? over(ring, col) : over(col, ring);
    }
  }
#endif

  gl_FragColor = col;
}
`;

  // 太陽（地図を使わず、ノイズだけで描く）
  const FRAG_SUN = `
uniform vec2 uCenter;
uniform float uR;
uniform float uTime;
uniform float uExt;        // canvas の端までの距離（太陽の半径を 1 として）

float hash(vec3 p) { p = fract(p * 0.1031); p += dot(p, p.zyx + 31.32); return fract((p.x + p.y) * p.z); }
float vn(vec3 p) {
  vec3 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm(vec3 p) { float a = 0.5, s = 0.0; for (int i = 0; i < 4; i++) { s += a * vn(p); p = p * 2.03 + 17.3; a *= 0.5; } return s / 0.9375; }
float fbm2(vec3 p) { return (vn(p) + 0.5 * vn(p * 2.07 + 9.1)) / 1.5; }

void main() {
  vec2 p = (gl_FragCoord.xy - uCenter) / uR;
  float r = length(p);
  float px = 1.0 / uR;
  float t = uTime;
  vec2 dir = p / max(r, 1e-4);
  vec4 col = vec4(0.0);

  // ---------------- コロナ（放射状の光のすじ）と、ふちから立ちのぼるプロミネンス
  if (r > 0.97) {
    float d = max(r - 1.0, 0.0);
    float s1 = fbm2(vec3(dir * 1.4, t * 0.020));
    float s2 = vn(vec3(dir * 4.5 + 3.0, t * 0.035));
    float s3 = vn(vec3(dir * 10.0 + 7.0, t * 0.05));
    float streams = smoothstep(0.35, 0.85, s1) * 0.9 + s2 * s2 * s2 * 1.1 + pow(s3, 5.0) * 0.9;
    float glow = exp(-d * 13.0) + 0.55 * exp(-d * 4.5) + 0.20 * exp(-d * 2.0) + 0.42 * exp(-d * 1.6) * streams;
    float pm = smoothstep(0.62, 0.82, fbm2(vec3(dir * 3.4 + 5.0, t * 0.03)));
    float pn = vn(vec3(dir * 14.0, d * 22.0 - t * 0.3));
    float prom = pm * exp(-d / (0.05 + 0.07 * pn)) * (0.5 + 0.5 * pn);
    float fade = smoothstep(uExt * 0.99, uExt * 0.62, r); // canvas の端でちょうど消える
    float a = clamp(glow * fade, 0.0, 1.0);
    vec3 c = mix(vec3(1.0, 0.50, 0.15), vec3(1.0, 0.92, 0.70), exp(-d * 4.5));
    c = mix(c, vec3(1.0, 0.36, 0.14), clamp(prom * 0.9, 0.0, 0.85));
    a = clamp(a + prom * 0.8 * fade, 0.0, 1.0);
    col = vec4(c * a, a);
  }

  // ---------------- 表面（わきたつ粒状の模様と小さな黒点）
  float cov = clamp((1.0 - r) / px + 0.5, 0.0, 1.0);
  if (cov > 0.0) {
    float rc = min(r, 0.9995);
    vec2 q = p * (rc / max(r, 1e-5));
    float z = sqrt(1.0 - rc * rc);
    float a0 = t * 0.012;
    vec3 N = vec3(q, z);
    vec3 S = vec3(N.x * cos(a0) + N.z * sin(a0), N.y, -N.x * sin(a0) + N.z * cos(a0));
    float w = fbm2(S * 2.4 + vec3(0.0, t * 0.02, 0.0));
    float n = fbm(S * 4.2 + w * 1.8 + vec3(t * 0.03, 0.0, -t * 0.02));
    vec3 G = S * 19.0 + (w - 0.5) * 5.0 + vec3(0.0, t * 0.16, 0.0);
    float g = vn(G) * 0.6 + vn(G.zxy * 2.3 + 5.0) * 0.4;
    float gran = smoothstep(0.28, 0.72, g);
    float sn = fbm2(S * 5.5 + 40.0);
    float spot = smoothstep(0.235, 0.19, sn) * smoothstep(0.6, 0.3, abs(S.y));
    float pen = smoothstep(0.30, 0.22, sn) * smoothstep(0.6, 0.3, abs(S.y));
    float I = 0.62 + 0.66 * (n - 0.5) + 0.14 * (gran - 0.5);
    I *= (1.0 - 0.22 * pen) * (1.0 - 0.62 * spot);
    float mu = pow(z, 0.45);
    float T = I * (0.36 + 0.64 * mu);
    vec3 c = mix(vec3(0.80, 0.17, 0.02), vec3(1.0, 0.48, 0.09), smoothstep(0.10, 0.40, T));
    c = mix(c, vec3(1.0, 0.78, 0.34), smoothstep(0.36, 0.60, T));
    c = mix(c, vec3(1.0, 0.97, 0.84), smoothstep(0.58, 0.92, T));
    c *= 0.82 + 0.30 * T;
    col = vec4(c * cov, cov) + col * (1.0 - cov);
  }
  gl_FragColor = col;
}
`;

  // ---------------------------------------------------------------- 環の濃さと色の表（横1列の画像にする）
  const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  // 1次元のなめらかな乱数（環の細かいすじ用）
  const rnd1 = (i, seed) => { const v = Math.sin(i * 127.1 + seed * 311.7) * 43758.5453; return v - Math.floor(v); };
  const noise1 = (x, seed) => { const i = Math.floor(x), f = x - i, u = f * f * (3 - 2 * f); return rnd1(i, seed) * (1 - u) + rnd1(i + 1, seed) * u; };
  const grain = (r, seed) => 0.5 * noise1(r / 0.07, seed) + 0.28 * noise1(r / 0.028, seed + 1) + 0.15 * noise1(r / 0.012, seed + 2) + 0.07 * noise1(r / 0.005, seed + 3);
  const RINGS = {
    saturn: {
      range: [1.2, 2.3],
      at(r) {
        const seg = (a, b, v) => (r >= a && r < b ? v : 0);
        let d = seg(1.239, 1.526, 0.22) * (0.6 + 0.4 * smooth(1.239, 1.526, r)); // C環
        d += seg(1.526, 1.95, 0.92); // B環
        d += seg(2.025, 2.269, 0.72); // A環
        d += seg(1.95, 2.025, 0.1); // カッシーニの間隙
        d *= 1 - 0.85 * Math.exp(-(((r - 2.214) / 0.006) ** 2)); // エンケの間隙
        const g = grain(r, 3);
        d = Math.min(1, Math.max(0, d * (0.62 + 0.62 * g) * smooth(1.239, 1.262, r) * smooth(2.269, 2.252, r)));
        const t = smooth(1.24, 1.6, r), t2 = smooth(1.95, 2.05, r), k = 0.8 + 0.34 * grain(r, 9);
        const mix = (a, b, q) => a + (b - a) * q;
        return [mix(mix(132, 236, t), 204, t2) * k, mix(mix(116, 216, t), 190, t2) * k, mix(mix(96, 180, t), 166, t2) * k, d];
      },
    },
    uranus: {
      range: [1.55, 2.05],
      at(r) {
        let d = 0;
        for (const [c, w, v] of [[1.64, 0.007, 0.16], [1.665, 0.007, 0.16], [1.75, 0.008, 0.22], [1.786, 0.008, 0.22], [1.85, 0.009, 0.24], [1.9, 0.008, 0.22], [2.0, 0.016, 0.5]]) d += v * Math.exp(-(((r - c) / w) ** 2));
        return [168, 182, 192, Math.min(1, d)];
      },
    },
  };

  // ---------------------------------------------------------------- 状態
  let gl = null;
  let glCanvas = null;
  let isGL2 = false;
  let hasGrad = false; // ミップマップを勾配つきで引けるか
  let aniso = null;
  let lost = false;
  let running = false;
  let paused = false; // stop() で止めたか
  let rafId = 0;
  let quad = null;
  const programs = {}; // 種類 → { prog, loc }
  const textures = {}; // 名前 → { state: 'loading'|'ready'|'failed', img, tex, gray }
  const ringTex = {}; // 名前 → texture
  const uploads = []; // 読みこみ済みで、まだ GPU に送っていない画像
  const views = new WeakMap(); // canvas → { ctx, w, h, drag... }
  const spinState = {}; // 惑星 → { yaw, yawVel, pitch, auto }
  const found = document.getElementsByClassName('g3d'); // 生きた一覧（DOM が変わると自動で変わる）
  let lastTime = 0;
  let shrinkWait = 0;
  let slow = 0; // 遅いフレームが続いた数
  let grace = 0; // この数のフレームは速さを測らない（読みこみ直後など）
  let lastLoad = 0; // 前のフレームで描いた画素数
  const still = window.matchMedia ? window.matchMedia('(prefers-reduced-motion: reduce)') : { matches: false };

  const pre = window.Planets3D || {}; // 先に書いてある設定を引きつぐ
  const api = {
    supported: false,
    base: pre.base || 'assets/', // 画像のあるフォルダ
    assets: pre.assets || {}, // 名前 → URL の上書き（1ファイル版で data: URL を入れる用）
    adaptive: pre.adaptive !== undefined ? !!pre.adaptive : !navigator.webdriver, // 重いときに画素数を自動で下げる（自動テストのブラウザでは下げない）
    quality: 1, // いまの画素数の倍率（1 = 最高。adaptive が下げる）
    maxAniso: 4, // ななめから見た面（惑星のふち）をくっきりさせる度合い
    start,
    stop,
    refresh,
  };
  window.Planets3D = api;

  // ---------------------------------------------------------------- WebGL の準備
  function compile(type, src) {
    const s = gl.createShader(type);
    gl.shaderSource(s, src);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      const log = gl.getShaderInfoLog(s);
      gl.deleteShader(s);
      throw new Error('シェーダーを作れません: ' + log);
    }
    return s;
  }

  function program(kind) {
    if (programs[kind]) return programs[kind];
    const defs = kind.split(' ').filter(Boolean).map((d) => '#define ' + d + '\n').join('');
    let head, vhead;
    if (isGL2) {
      vhead = '#version 300 es\n#define ATTR in\n';
      head = '#version 300 es\nprecision highp float;\nprecision highp sampler2D;\n#define texture2D texture\n#define TEXG(s,uv,dx,dy) textureGrad(s,uv,dx,dy)\nout vec4 fragColor;\n#define gl_FragColor fragColor\n';
    } else {
      vhead = '#define ATTR attribute\n';
      head = (hasGrad ? '#extension GL_EXT_shader_texture_lod : enable\n' : '') + 'precision highp float;\n' + (hasGrad ? '#define TEXG(s,uv,dx,dy) texture2DGradEXT(s,uv,dx,dy)\n' : '#define TEXG(s,uv,dx,dy) texture2D(s,uv)\n');
    }
    const p = gl.createProgram();
    gl.attachShader(p, compile(gl.VERTEX_SHADER, vhead + VERT));
    gl.attachShader(p, compile(gl.FRAGMENT_SHADER, head + defs + (kind === 'SUN' ? FRAG_SUN : FRAG_PLANET)));
    gl.bindAttribLocation(p, 0, 'aPos');
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error('シェーダーをつなげません: ' + gl.getProgramInfoLog(p));
    const loc = {};
    const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
    for (let i = 0; i < n; i++) {
      const name = gl.getActiveUniform(p, i).name;
      loc[name] = gl.getUniformLocation(p, name);
    }
    return (programs[kind] = { prog: p, loc });
  }

  function setup() {
    glCanvas = document.createElement('canvas');
    glCanvas.width = 256;
    glCanvas.height = 256;
    const opts = { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, preserveDrawingBuffer: false, powerPreference: 'high-performance' };
    try {
      gl = glCanvas.getContext('webgl2', opts);
      isGL2 = !!gl;
      if (!gl) gl = glCanvas.getContext('webgl', opts) || glCanvas.getContext('experimental-webgl', opts);
    } catch (err) {
      gl = null;
    }
    if (!gl) return false;
    glCanvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      lost = true;
    });
    glCanvas.addEventListener('webglcontextrestored', () => {
      lost = false;
      try {
        init();
        for (const name in textures) if (textures[name].img && textures[name].state !== 'failed') { textures[name].state = 'loading'; uploads.push(name); }
        kick();
      } catch (err) {
        api.supported = false;
      }
    });
    api._glCanvas = glCanvas; // テスト用
    try {
      init();
      program('FLOW'); // ここで1つ作ってみて、だめなら使わない
    } catch (err) {
      if (window.console) console.warn('[planets3d]', err.message);
      return false;
    }
    return true;
  }

  function init() {
    for (const k in programs) delete programs[k];
    for (const k in ringTex) delete ringTex[k];
    hasGrad = isGL2 || !!gl.getExtension('EXT_shader_texture_lod');
    aniso = gl.getExtension('EXT_texture_filter_anisotropic') || gl.getExtension('WEBKIT_EXT_texture_filter_anisotropic');
    quad = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW); // 画面をおおう三角形1枚
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.BLEND);
    gl.enable(gl.SCISSOR_TEST);
    gl.clearColor(0, 0, 0, 0);
    gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
    gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  }

  function texParams(mips, repeat, plain) {
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, repeat ? gl.REPEAT : gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
    if (mips) {
      gl.generateMipmap(gl.TEXTURE_2D);
      if (aniso && !plain && api.maxAniso > 1) gl.texParameterf(gl.TEXTURE_2D, aniso.TEXTURE_MAX_ANISOTROPY_EXT, Math.max(1, Math.min(api.maxAniso, gl.getParameter(aniso.MAX_TEXTURE_MAX_ANISOTROPY_EXT))));
    }
  }

  function ringTexture(name) {
    if (ringTex[name]) return ringTex[name];
    const def = RINGS[name], n = hasGrad ? 1024 : 256, data = new Uint8Array(n * 4); // ミップマップが使えないときは、あらい表にしてちらつきをおさえる
    for (let i = 0; i < n; i++) {
      const c = def.at(def.range[0] + ((i + 0.5) / n) * (def.range[1] - def.range[0]));
      data[i * 4] = c[0]; data[i * 4 + 1] = c[1]; data[i * 4 + 2] = c[2]; data[i * 4 + 3] = c[3] * 255;
    }
    const tex = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, tex);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, n, 1, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
    texParams(hasGrad, false, true);
    return (ringTex[name] = tex);
  }

  // ---------------------------------------------------------------- 地図の読みこみ
  function want(name, gray) {
    let t = textures[name];
    if (t) return t;
    t = textures[name] = { state: 'loading', img: new Image(), tex: null, gray };
    t.img.decoding = 'async';
    t.img.onload = () => {
      const go = () => { uploads.push(name); kick(); };
      if (t.img.decode) t.img.decode().then(go, go);
      else go();
    };
    t.img.onerror = () => { t.state = 'failed'; };
    t.img.src = api.assets[name] || api.base + name + '.webp';
    return t;
  }

  // 1フレームに1枚だけ GPU に送る（まとめて送ると一瞬止まるため）
  function uploadOne() {
    const name = uploads.shift();
    if (!name) return;
    const t = textures[name];
    try {
      const pot = (v) => (v & (v - 1)) === 0;
      const mips = hasGrad && (isGL2 || (pot(t.img.naturalWidth) && pot(t.img.naturalHeight)));
      t.tex = gl.createTexture();
      gl.bindTexture(gl.TEXTURE_2D, t.tex);
      const fmt = t.gray ? gl.LUMINANCE : gl.RGB;
      gl.texImage2D(gl.TEXTURE_2D, 0, fmt, fmt, gl.UNSIGNED_BYTE, t.img);
      texParams(mips, isGL2 || mips || (pot(t.img.naturalWidth) && pot(t.img.naturalHeight)));
      t.state = 'ready';
    } catch (err) {
      t.state = 'failed'; // file:// から開いたときなど、画像を WebGL に渡せない場合
    }
  }

  // ---------------------------------------------------------------- ドラッグで回す
  function spinOf(id) {
    return spinState[id] || (spinState[id] = { yaw: 0, yawVel: 0, pitch: 0, auto: 1 });
  }

  function enableDrag(cv, view) {
    view.drag = true;
    cv.style.touchAction = 'pan-y';
    cv.style.cursor = 'grab';
    let last = null;
    cv.addEventListener('pointerdown', (e) => {
      if (last || (e.pointerType === 'mouse' && e.button !== 0)) return; // 2本目の指は無視する
      last = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now() };
      view.dragging = true;
      spinOf(cv.dataset.planet).yawVel = 0;
      cv.style.cursor = 'grabbing';
      try { cv.setPointerCapture(e.pointerId); } catch (err) {}
    });
    cv.addEventListener('pointermove', (e) => {
      if (!last || last.id !== e.pointerId) return;
      const s = spinOf(cv.dataset.planet);
      const rad = Math.max(view.radiusCss || 100, 20);
      const T = (parseFloat(cv.dataset.tilt) || 0) * DEG;
      const dx = e.clientX - last.x, dy = e.clientY - last.y;
      const now = performance.now(), dt = Math.max((now - last.t) / 1000, 0.004);
      const dYaw = (dx * Math.cos(T) + dy * Math.sin(T)) / rad; // 赤道にそった動き
      const dPitch = (-dx * Math.sin(T) + dy * Math.cos(T)) / rad; // 軸をたおす動き
      s.yaw -= dYaw;
      s.pitch = Math.max(-0.9, Math.min(0.9, s.pitch + dPitch * 0.6));
      s.yawVel = s.yawVel * 0.5 + (-dYaw / dt) * 0.5;
      last = { id: e.pointerId, x: e.clientX, y: e.clientY, t: now };
    });
    const end = (e) => {
      if (!last || last.id !== e.pointerId) return;
      last = null;
      view.dragging = false;
      const s = spinOf(cv.dataset.planet);
      s.yawVel = Math.max(-8, Math.min(8, s.yawVel));
      cv.style.cursor = 'grab';
    };
    cv.addEventListener('pointerup', end);
    cv.addEventListener('pointercancel', end);
  }

  function stepSpins(dt, held) {
    for (const id in spinState) {
      const s = spinState[id];
      if (held[id]) {
        s.auto = 0;
      } else {
        s.yaw += s.yawVel * dt;
        s.yawVel *= Math.exp(-dt / 0.9); // 手をはなしたあとの惰性
        s.auto += (1 - s.auto) * (1 - Math.exp(-dt / 1.2)); // 自転がゆっくりもどる
        s.pitch *= Math.exp(-dt / 2.2); // かたむきも元にもどる
      }
    }
  }

  // ---------------------------------------------------------------- 1フレーム
  let autoClock = {}; // 惑星 → 自転で進んだ角度（ドラッグ中は止める）

  function frame(now) {
    rafId = 0;
    if (!running) return;
    if (!found.length) { running = false; return; } // 惑星がなければ止まる（探索中など）
    rafId = requestAnimationFrame(frame);
    if (lost || document.hidden || gl.isContextLost()) return; // 失われた直後に描くと、惑星が消えてしまう
    const rawDt = now - lastTime;
    const dt = Math.min(0.1, Math.max(0, rawDt / 1000));
    lastTime = now;
    if (uploads.length) grace = 20;
    uploadOne();

    const dpr = Math.min(window.devicePixelRatio || 1, 2) * api.quality;
    const vw = window.innerWidth, vh = window.innerHeight;
    const jobs = [];
    const seen = {};
    const held = {}; // いま指でつかまれている惑星
    for (let i = 0; i < found.length; i++) {
      const cv = found[i];
      const id = cv.dataset.planet;
      const cfg = PLANETS[id];
      if (!cfg) continue;
      const rect = cv.getBoundingClientRect();
      if (rect.width < 2 || rect.height < 2) continue; // display:none など
      if (rect.bottom < -40 || rect.top > vh + 40 || rect.right < -40 || rect.left > vw + 40) continue; // 画面の外
      // 必要な地図がそろうまで待つ
      let ready = true;
      if (cfg.tex) { const t = want(cfg.tex, false); if (t.state !== 'ready') ready = false; }
      if (cfg.aux) { const t = want(cfg.aux, true); if (t.state !== 'ready') ready = false; }
      if (cfg.cloud) { const t = want(cfg.cloud, true); if (t.state !== 'ready') ready = false; }
      if (!ready) continue;

      let view = views.get(cv);
      if (!view) views.set(cv, (view = { ctx: cv.getContext('2d'), w: 0, h: 0, tw: 0, th: 0, stable: 0, drag: false }));
      if (!view.ctx) continue;
      if (!view.drag && cv.dataset.drag === '1') enableDrag(cv, view);
      if (view.dragging) held[id] = true;

      // 画素数：見た目の大きさ × 画面の細かさ（細かくしすぎない）。少しの変化では作り直さない
      let bw = rect.width * dpr, bh = rect.height * dpr;
      const k = Math.min(1, MAX_SIDE / Math.max(bw, bh));
      bw = Math.max(2, Math.round(bw * k));
      bh = Math.max(2, Math.round(bh * k));
      if (bw !== view.w || bh !== view.h) {
        // 大きさが変わったときだけ作り直す。拡大・縮小のアニメーション中は毎フレーム作り直さず、落ち着いてから合わせる
        const big = !view.w || Math.abs(bw - view.w) > view.w * 0.12 || Math.abs(bh - view.h) > view.h * 0.12;
        if (view.tw === bw && view.th === bh) view.stable++;
        else { view.tw = bw; view.th = bh; view.stable = 0; }
        if (big || view.stable >= 6) {
          view.w = cv.width = bw;
          view.h = cv.height = bh;
        }
      }
      const scale = parseFloat(cv.dataset.scale) || cfg.scale || 0.8;
      view.radiusCss = (scale * rect.height) / 2;
      if (!seen[id]) {
        seen[id] = true;
        const sp = spinOf(id);
        const period = parseFloat(cv.dataset.spin) || 60;
        const dirn = cv.dataset.dir === '-1' ? -1 : 1;
        if (!still.matches) autoClock[id] = (autoClock[id] || 0) - dirn * (TAU * dt / period) * sp.auto;
      }
      jobs.push({ cv, view, id, cfg, scale });
    }
    stepSpins(dt, held);
    if (!jobs.length) return;

    // ---- 重いとき（30fps を下回り続けるとき）は画素数を下げる。表示する惑星が変わったら元にもどして測り直す
    let load = 0;
    for (const j of jobs) load += j.view.w * j.view.h;
    const base = load / (api.quality * api.quality);
    if (Math.abs(base - lastLoad) > lastLoad * 0.3) { lastLoad = base; api.quality = 1; slow = 0; grace = 30; }
    if (grace > 0) grace--;
    else if (api.adaptive && rawDt < 250) {
      slow = rawDt > 30 ? slow + 1 : Math.max(0, slow - 2);
      if (slow > 24 && api.quality > 0.5) { api.quality = Math.max(0.5, api.quality * 0.8); slow = 0; grace = 20; }
    }

    // ---- まとめ描き用の区画わり（左から並べ、入らなければ次の段へ）
    let x = 0, y = 0, rowH = 0, usedW = 0;
    let batch = [];
    const flush = () => {
      if (!batch.length) return;
      draw(batch, Math.max(usedW, 2), Math.max(y + rowH, 2), now);
      batch = [];
      x = y = rowH = usedW = 0;
    };
    for (const j of jobs) {
      const w = j.view.w, h = j.view.h;
      if (x > 0 && x + w > ATLAS_W) { y += rowH; x = 0; rowH = 0; }
      if (y + h > ATLAS_H) { flush(); }
      j.x = x; j.y = y;
      x += w; rowH = Math.max(rowH, h); usedW = Math.max(usedW, x);
      batch.push(j);
    }
    flush();
  }

  function draw(batch, needW, needH, now) {
    // 画面外 canvas の大きさ。大きくするのはすぐ、小さくするのは少し待ってから
    const tw = Math.ceil(needW / 128) * 128, th = Math.ceil(needH / 128) * 128;
    if (tw > glCanvas.width || th > glCanvas.height) {
      glCanvas.width = Math.max(tw, glCanvas.width);
      glCanvas.height = Math.max(th, glCanvas.height);
      shrinkWait = 0;
    } else if (tw < glCanvas.width || th < glCanvas.height) {
      if (++shrinkWait > 90) { glCanvas.width = tw; glCanvas.height = th; shrinkWait = 0; }
    } else shrinkWait = 0;
    const GH = glCanvas.height;
    const secs = still.matches ? 40 : api._time != null ? api._time : now / 1000; // _time はテスト用（時刻を固定する）
    const time = secs % 3600; // シェーダーにわたす時刻は、けた落ちしないように小さく保つ

    gl.viewport(0, 0, glCanvas.width, GH);
    gl.scissor(0, 0, glCanvas.width, GH);
    gl.clear(gl.COLOR_BUFFER_BIT);

    for (const j of batch) {
      const { cv, view, id, cfg, scale } = j;
      const w = view.w, h = view.h;
      const gy = GH - j.y - h; // WebGL は下が原点
      const R = (scale * h) / 2;
      const cx = j.x + w / 2, cy = gy + h / 2;
      gl.viewport(j.x, gy, w, h);
      gl.scissor(j.x, gy, w, h);

      if (cfg.prog === 'SUN') {
        const pr = program('SUN');
        gl.useProgram(pr.prog);
        gl.uniform2f(pr.loc.uCenter, cx, cy);
        gl.uniform1f(pr.loc.uR, R);
        gl.uniform1f(pr.loc.uTime, time);
        gl.uniform1f(pr.loc.uExt, Math.min(w, h) / 2 / R);
        gl.drawArrays(gl.TRIANGLES, 0, 3);
        continue;
      }

      // 自転軸：手前に incl だけたおし、画面の中で時計回りに tilt だけ回す
      const sp = spinOf(id);
      const incl = ((cv.dataset.incl !== undefined ? parseFloat(cv.dataset.incl) : cfg.incl) || 0) * DEG + sp.pitch;
      const T = (parseFloat(cv.dataset.tilt) || 0) * DEG;
      const a = [Math.cos(incl) * Math.sin(T), Math.cos(incl) * Math.cos(T), Math.sin(incl)];
      let e2 = [-a[2] * a[0], -a[2] * a[1], 1 - a[2] * a[2]];
      const n2 = Math.hypot(e2[0], e2[1], e2[2]) || 1;
      e2 = [e2[0] / n2, e2[1] / n2, e2[2] / n2];
      const e1 = [a[1] * e2[2] - a[2] * e2[1], a[2] * e2[0] - a[0] * e2[2], a[0] * e2[1] - a[1] * e2[0]];

      // 光の向き
      let L = [-0.55, 0.45, 0.7];
      if (cv.dataset.light) {
        const v = cv.dataset.light.split(',').map(Number);
        if (v.length === 3 && v.every(isFinite) && Math.hypot(v[0], v[1], v[2]) > 1e-6) L = v;
      }
      const ln = Math.hypot(L[0], L[1], L[2]);
      L = [L[0] / ln, L[1] / ln, L[2] / ln];

      // 環を描くか（天王星は、canvas に入りきるときだけ）
      let rings = 0;
      if (cfg.ring) {
        const flag = cv.dataset.rings;
        if (flag === '1' || (flag !== '0' && cfg.rings === true)) rings = 1;
        else if (flag !== '0' && cfg.rings === 'fit') {
          const ro = RINGS[cfg.ring].range[1];
          const ex = ro * Math.sqrt(1 - a[0] * a[0]), ey = ro * Math.sqrt(1 - a[1] * a[1]);
          if (ex <= w / 2 / R && ey <= h / 2 / R) rings = 1;
        }
      }
      const kind = rings && cfg.progRings ? cfg.progRings : cfg.prog;
      const pr = program(kind);
      const u = pr.loc;
      gl.useProgram(pr.prog);
      gl.uniform2f(u.uCenter, cx, cy);
      gl.uniform1f(u.uR, R);
      gl.uniformMatrix3fv(u.uRot, false, [e1[0], a[0], e2[0], e1[1], a[1], e2[1], e1[2], a[2], e2[2]]);
      gl.uniform3f(u.uLight, L[0], L[1], L[2]);
      if (u.uAxis) gl.uniform3f(u.uAxis, a[0], a[1], a[2]);
      const phase = ((autoClock[id] || 0) + sp.yaw + (parseFloat(cv.dataset.lon) || 0) * DEG) % TAU;
      gl.uniform1f(u.uPhase, phase);
      gl.uniform4f(u.uLit, cfg.amb, cfg.wrap, cfg.limb, cfg.bump || 0);
      gl.uniform4f(u.uAtmo, cfg.atmo[0], cfg.atmo[1], cfg.atmo[2], cfg.atmoK);
      gl.uniform2f(u.uHalo, cfg.halo[0], cfg.halo[1]);
      if (u.uFlow && cfg.flow) gl.uniform3f(u.uFlow, still.matches ? 0 : cfg.flow[0], cfg.flow[1], (secs / cfg.flow[2]) % 1);
      if (u.uCloud) gl.uniform1f(u.uCloud, (secs / 420) % 1); // 雲は地表より少し速く動く
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, textures[cfg.tex].tex);
      gl.uniform1i(u.uTex, 0);
      if (cfg.aux && u.uAux) {
        gl.activeTexture(gl.TEXTURE1);
        gl.bindTexture(gl.TEXTURE_2D, textures[cfg.aux].tex);
        gl.uniform1i(u.uAux, 1);
      }
      if (cfg.cloud && u.uCloudTex) {
        gl.activeTexture(gl.TEXTURE3);
        gl.bindTexture(gl.TEXTURE_2D, textures[cfg.cloud].tex);
        gl.uniform1i(u.uCloudTex, 3);
      }
      if (u.uRing && cfg.ring) {
        const def = RINGS[cfg.ring];
        gl.activeTexture(gl.TEXTURE2);
        gl.bindTexture(gl.TEXTURE_2D, ringTexture(cfg.ring));
        gl.uniform1i(u.uRing, 2);
        gl.uniform3f(u.uRingR, def.range[0], def.range[1], rings);
      }
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    }

    // ---- それぞれの canvas へ写す
    if (gl.isContextLost()) return;
    for (const j of batch) {
      const { cv, view } = j;
      const ctx = view.ctx;
      ctx.globalCompositeOperation = 'copy';
      ctx.drawImage(glCanvas, j.x, j.y, view.w, view.h, 0, 0, view.w, view.h);
      if (!view.shown || view.parent !== cv.parentElement) {
        view.shown = true;
        view.parent = cv.parentElement;
        cv.classList.add('g3d-ready');
        if (view.parent) view.parent.classList.add('has-3d');
      }
    }
  }

  // ---------------------------------------------------------------- 開始と停止
  function kick() {
    if (!api.supported || running || paused || !found.length) return;
    running = true;
    lastTime = performance.now();
    rafId = requestAnimationFrame(frame);
  }
  function start() {
    paused = false;
    kick();
  }
  function stop() {
    paused = true;
    running = false;
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  }
  function refresh() {
    kick();
  }

  function boot() {
    api.supported = setup();
    if (!api.supported) return;
    // 惑星の canvas があとから現れたら、止まっていた描画を再開する
    if (window.MutationObserver) new MutationObserver(kick).observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener('visibilitychange', () => { lastTime = performance.now(); });
    kick();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
