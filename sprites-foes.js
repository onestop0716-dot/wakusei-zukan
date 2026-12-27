/* 惑星図鑑 — 敵とアイテムの絵
 *
 * sprites.js の PlanetSprites に、8 つの惑星の敵（'foe'）とアイテム（'item'）を登録します。
 * どれも架空の生きもの・拾いものです。画像は使わず、毎コマ <canvas> に描きます。
 *
 *   敵      箱 [-58,-58,116,116]。真上から見た姿。o.rot（度。0 が上向き）、o.alert（0〜1。追跡中）、o.moving（0〜1）
 *   アイテム 箱 [-37,-39,74,74]。ふわふわ浮く。o.icon が真なら、浮き沈みと影なし
 *
 * 動かない部分は util.cache() で 1 回だけ描き、足・はさみ・尾・光だけを毎コマ動かします。
 */
(function () {
  'use strict';
  const S = window.PlanetSprites;
  if (!S) return;
  const U = S.util, TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos;
  const OUT = 'rgba(16,19,28,0.88)';
  const FB = [-58, -58, 116, 116], IB = [-37, -39, 74, 74];
  const Q = 3;                                             // とっておく絵の細かさ（3 倍）
  const P = (d) => new Path2D(d);
  const frac = (v) => v - Math.floor(v);
  const mix = (a, b, k) => a + (b - a) * k;

  // ---------------------------------------------------------------- 道具
  function lin(g, x0, y0, x1, y1, st) { const q = g.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i < st.length; i += 2) q.addColorStop(st[i], st[i + 1]); return q; }
  // 光の中心 (fx, fy) から、(cx, cy) を中心とした半径 r の円へ
  function rad(g, fx, fy, cx, cy, r, st) { const q = g.createRadialGradient(fx, fy, 0, cx, cy, r); for (let i = 0; i < st.length; i += 2) q.addColorStop(st[i], st[i + 1]); return q; }
  // ふちどり（外側だけ）→ 塗り
  function solid(g, p, fill, lw) {
    if (lw !== 0) { g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = OUT; g.lineWidth = (lw || 1.1) * 2; g.stroke(p); }
    g.fillStyle = fill; g.fill(p);
  }
  function inside(g, p, fn) { g.save(); g.clip(p); fn(g); g.restore(); }
  function line(g, p, col, w, a) { g.save(); if (a !== undefined) g.globalAlpha *= a; g.lineJoin = 'round'; g.lineCap = 'round'; g.strokeStyle = col; g.lineWidth = w; g.stroke(p); g.restore(); }
  function ell(g, x, y, rx, ry, rot) { g.beginPath(); g.ellipse(x, y, rx, ry, rot || 0, 0, TAU); }
  function rgbOf(hex) { const n = parseInt(hex.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
  function blend(a, b, k) { const p = rgbOf(a), q = rgbOf(b); return 'rgb(' + Math.round(mix(p[0], q[0], k)) + ',' + Math.round(mix(p[1], q[1], k)) + ',' + Math.round(mix(p[2], q[2], k)) + ')'; }

  // ぼんやりした丸（光・影）。色ごとに 1 回だけ作る
  const dots = {};
  function dot(rgb, flat) {
    const key = rgb + (flat ? 'f' : '');
    if (dots[key]) return dots[key];
    const c = document.createElement('canvas'); c.width = c.height = 64;
    const g = c.getContext('2d'), q = g.createRadialGradient(32, 32, 0, 32, 32, 32);
    if (flat) { q.addColorStop(0, 'rgba(' + rgb + ',1)'); q.addColorStop(0.45, 'rgba(' + rgb + ',0.78)'); q.addColorStop(0.78, 'rgba(' + rgb + ',0.25)'); q.addColorStop(1, 'rgba(' + rgb + ',0)'); }
    else { q.addColorStop(0, 'rgba(' + rgb + ',1)'); q.addColorStop(0.3, 'rgba(' + rgb + ',0.55)'); q.addColorStop(0.65, 'rgba(' + rgb + ',0.14)'); q.addColorStop(1, 'rgba(' + rgb + ',0)'); }
    g.fillStyle = q; g.fillRect(0, 0, 64, 64);
    return (dots[key] = c);
  }
  function blob(ctx, rgb, x, y, rx, ry, a, add) {
    if (!(a > 0.004)) return;
    const ga = ctx.globalAlpha;
    ctx.globalAlpha = ga * Math.min(1, a);
    if (add) ctx.globalCompositeOperation = 'lighter';
    ctx.drawImage(dot(rgb), x - rx, y - ry, rx * 2, ry * 2);
    if (add) ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = ga;
  }
  /* 地面の影。だ円を重ねて、ふちをやわらかく見せる
   * （ぼかし画像の拡大や放射グラデーションより、ずっと軽い）。n = 重ねる枚数 */
  const SHK = [1, 0.88, 0.75, 0.6, 0.43];
  function shade(ctx, x, y, rx, ry, a, n) {
    if (!(a > 0.004) || !(rx > 0.5) || !(ry > 0.5)) return;
    const ga = ctx.globalAlpha, m = n || 4;
    ctx.fillStyle = '#05070C'; ctx.globalAlpha = ga * Math.min(1, a) * 1.15 / m;
    for (let i = 5 - m; i < 5; i++) { ctx.beginPath(); ctx.ellipse(x, y, rx * SHK[i] / SHK[5 - m], ry * SHK[i] / SHK[5 - m], 0, 0, TAU); ctx.fill(); }
    ctx.globalAlpha = ga;
  }
  /* 追跡中の絵：とっておいた絵に、赤いふち光を焼きこんだ版をもう 1 枚つくる。
   * 平常の絵 → 赤い版 を alert で入れかえる（とちゅうだけ 2 枚重ね） */
  function hot(key, box, draw) {
    return U.cache(key + '-hot', [box[0] - 4, box[1] - 4, box[2] + 8, box[3] + 8], (g) => {
      const base = U.cache(key, box, draw, Q).canvas;
      g.save(); g.shadowColor = '#FF4426'; g.shadowBlur = 1.5 * Q;
      for (let i = 0; i < 4; i++) g.drawImage(base, box[0], box[1], box[2], box[3]);
      g.restore();
    }, Q);
  }
  function blitHot(ctx, key, box, draw, al) {
    if (!(al > 0.97)) U.blit(ctx, U.cache(key, box, draw, Q));
    if (al > 0.03) { const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, al); U.blit(ctx, hot(key, box, draw)); ctx.globalAlpha = ga; }
  }
  // ふちのやわらかい影（小さいもの・空をとぶもの用。なめらかな雲の上でも段が見えない）
  function soft(ctx, x, y, rx, ry, a) { blob(ctx, '5,7,12', x, y, rx, ry, a, false); }
  // 追跡中の赤いふち光。体の絵より先に描くと、輪かくの外にだけ赤が見える
  function rim(ctx, path, al, w) {
    if (!(al > 0.02)) return;
    const ga = ctx.globalAlpha;
    ctx.lineJoin = 'round'; ctx.strokeStyle = '#FF4426'; ctx.globalAlpha = ga * 0.9 * al; ctx.lineWidth = w || 4.8; ctx.stroke(path);
    ctx.globalAlpha = ga;
  }
  // 十字のきらめき
  function glint(ctx, x, y, r, a, rgb) {
    if (!(a > 0.01) || !(r > 0.2)) return;
    const ga = ctx.globalAlpha;
    ctx.globalCompositeOperation = 'lighter';
    ctx.globalAlpha = ga * Math.min(1, a);
    ctx.fillStyle = 'rgb(' + (rgb || '255,255,255') + ')';
    const k = r * 0.16;
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x + k, y - k, x + r, y); ctx.quadraticCurveTo(x + k, y + k, x, y + r);
    ctx.quadraticCurveTo(x - k, y + k, x - r, y); ctx.quadraticCurveTo(x - k, y - k, x, y - r); ctx.fill();
    ctx.drawImage(dot(rgb || '255,255,255'), x - r * 0.9, y - r * 0.9, r * 1.8, r * 1.8);
    ctx.globalCompositeOperation = 'source-over';
    ctx.globalAlpha = ga;
  }
  // 敵の共通の下ごしらえ。lx, ly は「画面の左上（光のくる方）」を、体の向きに合わせた向き
  function pre(o) {
    const a = (o.rot || 0) * Math.PI / 180;
    return { t: o.t || 0, al: U.clamp(o.alert || 0, 0, 1), mv: o.moving === undefined ? 1 : U.clamp(o.moving, 0, 1), a, seed: o.seed || 0, icon: !!o.icon,
      lx: -0.7071 * (cos(a) + sin(a)), ly: 0.7071 * (sin(a) - cos(a)) };
  }
  /* 節のある足をまとめて描く。list = [股x, 股y, ひざx, ひざy, 足先x, 足先y] の並び。先へいくほど細い。
   * ふちどりは「ひと回り太い形を先に塗る」。線でなぞる（stroke）より軽い */
  function limbPath(list, w0, w1, w2, grow) {
    const p = new Path2D();
    for (let i = 0; i < list.length; i++) {
      const q = list[i];
      for (let k = 0; k < 2; k++) {
        const ax = q[k * 2], ay = q[k * 2 + 1], bx = q[k * 2 + 2], by = q[k * 2 + 3], wa = (k ? w1 : w0) / 2 + grow, wb = (k ? w2 : w1 * 0.9) / 2 + grow;
        const dx = bx - ax, dy = by - ay, L = Math.hypot(dx, dy) || 1, ux = dx / L, uy = dy / L, e = k ? grow : w1 * 0.3 + grow;
        p.moveTo(ax - uy * wa, ay + ux * wa); p.lineTo(bx - uy * wb + ux * e, by + ux * wb + uy * e); p.lineTo(bx + uy * wb + ux * e, by - ux * wb + uy * e); p.lineTo(ax + uy * wa, ay - ux * wa); p.closePath();
      }
    }
    return p;
  }
  function limbs(ctx, list, w0, w1, w2, col, hi, lx, ly) {
    ctx.fillStyle = OUT; ctx.fill(limbPath(list, w0, w1, w2, 1.1));
    ctx.fillStyle = col; ctx.fill(limbPath(list, w0, w1, w2, 0));
    // 光の当たる側に細いてり
    ctx.beginPath();
    for (let i = 0; i < list.length; i++) {
      const q = list[i], dx = q[4] - q[0], dy = q[5] - q[1], L = Math.hypot(dx, dy) || 1, sg = (-dy * lx + dx * ly) >= 0 ? 1 : -1, ox = -dy / L * sg * w1 * 0.22, oy = dx / L * sg * w1 * 0.22;
      ctx.moveTo(q[0] + ox + (q[2] - q[0]) * 0.25, q[1] + oy + (q[3] - q[1]) * 0.25); ctx.lineTo(q[2] + ox, q[3] + oy); ctx.lineTo(q[2] + ox + (q[4] - q[2]) * 0.7, q[3] + oy + (q[5] - q[3]) * 0.7);
    }
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt'; ctx.strokeStyle = hi; ctx.lineWidth = Math.max(0.7, w1 * 0.24); ctx.stroke();
  }
  // 歩く足。股 (hx, hy)、ふつうの足先 (fx, fy)、歩はば、足の順番 ph、曲げる向き bend
  function walk(hx, hy, fx, fy, stride, ph, bend) {
    const c = cos(ph), lift = Math.max(0, sin(ph));
    const tx = fx + (hx - fx) * 0.1 * lift, ty = fy + stride * c;
    const dx = tx - hx, dy = ty - hy, L = Math.hypot(dx, dy) || 1, b = bend * (1 + 0.25 * lift);
    return [hx, hy, (hx + tx) / 2 - dy / L * b, (hy + ty) / 2 + dx / L * b, tx, ty];
  }
  // 岩や殻のつぶつぶ
  function speck(g, n, seed, x0, y0, w, h, cols, rmin, rmax, a) {
    for (let i = 0; i < n; i++) {
      const r = mix(rmin, rmax, U.rand(seed + i * 3));
      g.globalAlpha = a * (0.4 + 0.6 * U.rand(seed + i * 3 + 1));
      g.fillStyle = cols[i % cols.length];
      ell(g, x0 + U.rand(seed + i * 3 + 2) * w, y0 + U.rand(seed + i * 7 + 5) * h, r, r * (0.6 + 0.4 * U.rand(seed + i)), U.rand(seed - i) * 3); g.fill();
    }
    g.globalAlpha = 1;
  }
  const foe = (planet, fn) => S.register('foe', planet, fn);

  // はさみ（水星のカニ・火星のサソリで共通の形。色だけちがう）。上向き、手首は (0, 6)
  const CLAW_BOX = [-13, -25, 22, 35];
  const CLAW_PALM = P('M-6.5,6 C-9.5,1 -9,-6 -4.5,-9 C0,-11 7,-7 7,0 C7,5 3,8 -1,8 C-3.5,8 -5.5,7.5 -6.5,6 Z');
  const CLAW_FIX = P('M-8,-4 C-11.5,-11 -10,-19 -4.5,-23 C-5.5,-17.5 -4.5,-13 -1.5,-9.5 C-3.5,-7 -6,-5 -8,-4 Z');
  const CLAW_MOVE = P('M6.5,-4 C9,-10 7.5,-17.5 1.5,-22 C2,-17 1,-13 -1,-10 C1.5,-8.5 4.5,-6 6.5,-4 Z');
  const CLAW_SHINE = P('M6.2,-6.4 C7.4,-11 6.4,-15.6 3.4,-18.8 C4.6,-14.6 4.6,-10.4 3.4,-7.2 Z');
  // pal = [先, 中, 根もと, 明るい面, 影, 動く指の色, 動く指のてり]
  function clawPalm(pal) {
    return (g) => {
      solid(g, CLAW_FIX, lin(g, 0, -23, 0, -4, [0, pal[0], 0.35, pal[1], 1, pal[2]]), 1.1);
      inside(g, CLAW_FIX, () => { line(g, P('M-9.5,-8 C-11,-14 -9,-19 -5.5,-21.5'), 'rgba(255,240,220,0.6)', 1); line(g, P('M-4.6,-19 L-3.6,-17 M-4.2,-15.5 L-3,-13.8 M-3.4,-12.4 L-2,-11'), 'rgba(255,245,225,0.85)', 0.7); });
      solid(g, CLAW_PALM, rad(g, -3, -5, 0, 0, 12, [0, pal[3], 0.5, pal[1], 1, pal[4]]), 1.1);
      inside(g, CLAW_PALM, () => {
        speck(g, 18, 5, -9, -10, 18, 18, ['rgba(255,235,205,0.55)', 'rgba(0,0,0,0.5)'], 0.3, 0.8, 0.6);
        g.fillStyle = lin(g, 0, 0, 0, 9, [0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.5)']); g.fillRect(-10, -10, 20, 20);
        line(g, P('M-7.5,0 C-7.5,-5 -4,-8 0,-8.5'), 'rgba(255,240,215,0.6)', 1);
        ell(g, -3.2, -3.6, 2.6, 1.5, -0.7); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fill();
        // 指のつけ根のくぼみ
        ell(g, 3.6, -5.6, 2.2, 1.6, 0.5); g.fillStyle = 'rgba(0,0,0,0.4)'; g.fill();
      });
    };
  }
  // はさみを手首の位置に描く。side = ±1（左は左右を返す）、open = 開きぐあい（ラジアン）
  function drawClaw(ctx, key, pal, x, y, ang, side, open, sc) {
    ctx.save();
    ctx.translate(x, y); ctx.scale(side * sc, sc); ctx.rotate(ang); ctx.translate(0, -6);
    ctx.save(); ctx.translate(4, -7); ctx.rotate(open); ctx.translate(-4, 7);
    ctx.save(); ctx.translate(3.6, -12.6); ctx.scale(1.34, 1.13); ctx.translate(-3.6, 12.6); ctx.fillStyle = OUT; ctx.fill(CLAW_MOVE); ctx.restore();
    ctx.fillStyle = pal[5]; ctx.fill(CLAW_MOVE); ctx.fillStyle = pal[6]; ctx.fill(CLAW_SHINE);
    ctx.restore();
    U.blit(ctx, U.cache(key, CLAW_BOX, clawPalm(pal), Q));
    ctx.restore();
  }

  // ================================================================ 水星：マグマガニ
  const CRAB_BOX = [-31, -23, 62, 52];
  const CRAB_SHELL = P('M-27,5 C-28,-3 -25,-9 -20,-12.5 L-21.5,-17 L-15.5,-14.6 C-13,-15.6 -11,-16 -9,-16 L-6.5,-20 L-3.5,-16.5 L0,-17.2 L3.5,-16.5 L6.5,-20 L9,-16 C11,-16 13,-15.6 15.5,-14.6 L21.5,-17 L20,-12.5 C25,-9 28,-3 27,5 C26,16 15,25 0,25 C-15,25 -26,16 -27,5 Z');
  const CRAB_CRACKS = P('M-21,2 L-13,-4 L-7,3 L0,-5 L7,3 L14,-4 L21,3 M-15,13 L-7,9 L0,15 L8,10 L15,14 M-9,-10 L-3,-13 L3,-9 L9,-12 M0,-5 L-1,3 L2,9 L0,15 M-13,-4 L-15,4 L-11,10 M14,-4 L16,4 L12,9 M-21,2 L-24,7 M21,3 L24,8 M0,15 L0,21 M-13,-4 L-16,-9 M14,-4 L17,-9');
  const CRAB_PAL = ['#FFC46A', '#A85A3A', '#3A211A', '#C8866A', '#2A1712', '#8A4A30', '#FFB060'];
  const EMBER = [[-13, -4], [7, 3], [0, 15], [14, -4], [-7, 9], [0, -5]];
  function crabShell(g) {
    solid(g, CRAB_SHELL, rad(g, -6, -8, 0, 4, 34, [0, '#9A7260', 0.35, '#5E4338', 0.75, '#2E1F1A', 1, '#140D0B']), 1.3);
    inside(g, CRAB_SHELL, () => {
      // 冷えた溶岩の板。板ごとに少しずつ明るさがちがう
      [[-21, 2, -13, -4, -16, -9, -24, -6, 0.1], [-13, -4, -7, 3, -11, 10, -15, 4, -0.12], [0, -5, 7, 3, 2, 9, -1, 3, 0.09], [7, 3, 14, -4, 16, 4, 12, 9, -0.1], [-9, -10, -3, -13, 0, -5, -7, 3, 0.07], [-7, 9, 0, 15, 0, 21, -12, 20, -0.14], [8, 10, 15, 14, 12, 22, 0, 21, -0.16]].forEach((q) => { g.fillStyle = q[8] > 0 ? 'rgba(255,220,190,' + q[8] + ')' : 'rgba(0,0,0,' + -q[8] + ')'; g.fill(poly8(q)); });
      speck(g, 130, 11, -28, -20, 56, 46, ['#B08A74', '#120B09', '#C8A48C', '#0C0706'], 0.25, 1.05, 0.55);
      g.save(); g.translate(-0.8, -0.8); line(g, CRAB_CRACKS, 'rgba(225,170,135,0.36)', 4.8); g.restore();
      g.save(); g.translate(0.7, 0.7); line(g, CRAB_CRACKS, 'rgba(0,0,0,0.55)', 4.8); g.restore();
      line(g, CRAB_CRACKS, 'rgba(10,4,2,0.95)', 3.1);
      g.fillStyle = lin(g, 0, 6, 0, 26, [0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.6)']); g.fillRect(-30, -22, 60, 50);
      // 中のマグマの光
      g.save(); g.shadowColor = '#FF4A0A'; g.shadowBlur = 5 * Q; line(g, CRAB_CRACKS, '#FF6A1A', 2.1); g.restore();
      line(g, CRAB_CRACKS, '#FFC860', 1.05); line(g, CRAB_CRACKS, '#FFF8E0', 0.42);
      line(g, P('M-25.5,3 C-26.4,-3 -23.6,-8.6 -19,-11.6 M-14.6,-13.6 C-12.6,-14.4 -11,-14.8 -9,-14.8 L-6.5,-18.4 L-3.6,-15.2 L0,-15.9'), 'rgba(255,230,200,0.6)', 1.1);
      line(g, P('M25.5,6 C24,16 14,23.5 0,23.6'), 'rgba(255,120,50,0.4)', 1.4);
      ell(g, -12, -9, 6, 2.6, -0.5); g.fillStyle = 'rgba(255,240,225,0.22)'; g.fill();
    });
    // 甲らのこぶ
    [[-19, -5, 2.3], [19, -5, 2.3], [-9, -0.5, 1.6], [9, -0.5, 1.6], [-19, 9, 1.9], [19, 9, 1.9], [-4, 20.5, 1.5], [5, 20.5, 1.5], [0, -11.5, 1.4], [-24, 1, 1.3], [24, 1, 1.3]].forEach((q) => {
      ell(g, q[0], q[1], q[2] + 0.5, q[2] + 0.5); g.fillStyle = 'rgba(0,0,0,0.6)'; g.fill();
      ell(g, q[0], q[1], q[2], q[2]); g.fillStyle = rad(g, q[0] - q[2] * 0.4, q[1] - q[2] * 0.4, q[0], q[1], q[2], [0, '#D0AA94', 0.6, '#6A4C40', 1, '#1E1411']); g.fill();
    });
  }
  function poly8(q) { const p = new Path2D(); p.moveTo(q[0], q[1]); p.lineTo(q[2], q[3]); p.lineTo(q[4], q[5]); p.lineTo(q[6], q[7]); p.closePath(); return p; }
  const C_HIP = [-7, -1, 5, 11], C_FX = [38, 44, 43, 36], C_FY = [-22, -4, 14, 30];
  foe('mercury', (ctx, o) => {
    const v = pre(o), t = v.t, al = v.al, pulse = 0.5 + 0.5 * sin(t * 2.2 + v.seed);
    if (!v.icon) shade(ctx, 5, 9, 44, 37, 0.42, 3);
    ctx.rotate(v.a);
    // 足（左右 4 本ずつ。となりどうしが交互に動く）
    const T = t * (7 + 7 * al) * (0.25 + 0.75 * v.mv), legs = [];
    for (let s = -1; s <= 1; s += 2) for (let k = 0; k < 4; k++) legs.push(walk(s * (22 - k * 0.6), C_HIP[k], s * C_FX[k], C_FY[k], 4.6, T + (k % 2 ? Math.PI : 0) + (s > 0 ? Math.PI : 0), s > 0 ? -6.5 : 6.5));
    // うで
    const snap = al * 2 * sin(t * 9);
    for (let s = -1; s <= 1; s += 2) {
      const sway = sin(t * 1.7 + s) * 1.1;
      legs.push([s * 19, -9, s * (31 + 3 * al), -17 - 2 * al + sway, s * (26 - 3 * al) + s * snap * 0.4, -26 - 3 * al + sway * 1.4]);
    }
    limbs(ctx, legs, 5.4, 4, 1.3, '#4E362D', 'rgba(190,146,118,0.75)', v.lx, v.ly);
    for (let i = 8; i < 10; i++) { const q = legs[i], s = i === 8 ? -1 : 1; drawClaw(ctx, 'crab-claw', CRAB_PAL, q[4], q[5], -0.26 - 0.14 * al, s, 0.2 + 0.16 * sin(t * 1.9 + s * 0.8) + al * (0.5 + 0.34 * sin(t * 10 + s)), 1.06 + 0.2 * al); }
    rim(ctx, CRAB_SHELL, al);
    U.blit(ctx, U.cache('crab-shell', CRAB_BOX, crabShell, Q));
    // 目（柄の先）。左右をまとめて描く
    const hot = al > 0.5, eyy = -23.5 - al * 1.5, e1 = eyy + sin(t * 2.6 - 1) * 0.8, e2 = eyy + sin(t * 2.6 + 1) * 0.8;
    ctx.lineCap = 'butt'; ctx.beginPath(); ctx.moveTo(-6.5, -16.5); ctx.lineTo(-9.5, e1); ctx.moveTo(6.5, -16.5); ctx.lineTo(9.5, e2);
    ctx.strokeStyle = '#2A1A16'; ctx.lineWidth = 2.6; ctx.stroke();
    if (al > 0.02) { blob(ctx, '255,70,30', -9.5, e1, 9, 9, al, true); blob(ctx, '255,70,30', 9.5, e2, 9, 9, al, true); }
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(-9.5, e1, 4.1, 0, TAU); ctx.arc(9.5, e2, 4.1, 0, TAU); ctx.fill();
    ctx.fillStyle = hot ? '#FFD23A' : '#FFE88A'; ctx.beginPath(); ctx.arc(-9.5, e1, 3.1, 0, TAU); ctx.arc(9.5, e2, 3.1, 0, TAU); ctx.fill();
    ctx.fillStyle = hot ? '#7A0E00' : '#1A1210'; ctx.beginPath(); ctx.ellipse(-9.5, e1, 0.9 + 0.5 * (1 - al), 2.1, 0, 0, TAU); ctx.ellipse(9.5, e2, 0.9 + 0.5 * (1 - al), 2.1, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#FFFBE0'; ctx.beginPath(); ctx.arc(-9.5 + v.lx * 1.2, e1 + v.ly * 1.2, 0.95, 0, TAU); ctx.arc(9.5 + v.lx * 1.2, e2 + v.ly * 1.2, 0.95, 0, TAU); ctx.fill();
    // ひびの中の光が脈うつ。火の粉がこぼれる
    const gl = 0.3 + 0.45 * pulse + 0.5 * al;
    blob(ctx, '255,120,30', -11, 1, 15, 14, gl, true); blob(ctx, '255,120,30', 11, 3, 15, 14, gl, true);
    for (let i = 0; i < 3; i++) {
      const ph = frac(t * (0.45 + 0.5 * al) + i * 0.33 + v.seed * 0.13), e = EMBER[(i + Math.floor(t * (0.45 + 0.5 * al) + i * 0.33)) % 6], L = Math.hypot(e[0], e[1]) || 1;
      blob(ctx, '255,200,90', e[0] + e[0] / L * ph * 16, e[1] + e[1] / L * ph * 16 - ph * 4, 3 - ph, 3 - ph, sin(ph * Math.PI) * 0.95, true);
    }
  });

  // ================================================================ 金星：サンムシ（酸をためたイモムシ）
  const WORM_SEG = [-18, -13, 36, 26], WORM_HEAD = [-14, -18, 28, 30];
  function wormSeg(dark) {
    return (g) => {
      const p = new Path2D(); p.ellipse(0, 0, 15, 11.2, 0, 0, TAU);
      // 毛
      g.lineCap = 'round'; g.strokeStyle = '#1E2C08'; g.lineWidth = 0.8;
      for (let s = -1; s <= 1; s += 2) for (let j = 0; j < 5; j++) { g.beginPath(); g.moveTo(s * 13.5, -6 + j * 3); g.lineTo(s * (17.4 - Math.abs(j - 2) * 0.7), -7.2 + j * 3.4); g.stroke(); }
      solid(g, p, rad(g, -3.5, -5.5, 0, 0, 16.5, [0, dark ? '#D8EA6A' : '#F4FA9A', 0.42, dark ? '#86A82C' : '#AACB3A', 0.82, dark ? '#3A5210' : '#4A6A14', 1, '#1C2A06']), 1.2);
      inside(g, p, () => {
        // 節のしわと、うしろ側（下）の影
        line(g, P('M-14,-6.5 C-6,-11 6,-11 14,-6.5'), 'rgba(255,255,215,0.6)', 1.1);
        g.fillStyle = lin(g, 0, 3, 0, 11.5, [0, 'rgba(0,0,0,0)', 1, 'rgba(10,20,0,0.55)']); g.fillRect(-15, 3, 30, 9);
        speck(g, 22, dark ? 3 : 9, -14, -10, 28, 20, ['rgba(40,60,10,0.6)', 'rgba(250,255,190,0.55)'], 0.25, 0.7, 0.7);
        // 背中のかたい板（六角）と、とげ
        const pl = P('M-6.6,-1.6 L-3.4,-5 L3.4,-5 L6.6,-1.6 L4,5 L-4,5 Z');
        g.fillStyle = 'rgba(14,26,2,0.75)'; g.save(); g.translate(0.5, 0.7); g.fill(pl); g.restore();
        g.fillStyle = rad(g, -2, -3.5, 0, 0, 8, [0, dark ? '#8AA636' : '#A0BE3E', 0.7, dark ? '#4A6418' : '#5E7E1E', 1, '#2A3C0C']); g.fill(pl);
        line(g, P('M-5.6,-1.8 L-3,-4.2 L3,-4.2'), 'rgba(240,255,170,0.7)', 0.7);
        const sp = P('M-1.7,0.4 L0,-3.2 L1.7,0.4 L0,3.4 Z'); g.fillStyle = '#16240A'; g.save(); g.translate(0.4, 0.5); g.fill(sp); g.restore(); g.fillStyle = '#F2EDC8'; g.fill(sp); g.fillStyle = '#B8AE78'; g.fill(P('M0,-3.2 L1.7,0.4 L0,3.4 Z'));
      });
      // 酸のふくろ（左右）。中から光る
      for (let s = -1; s <= 1; s += 2) {
        const x = s * 10.3;
        g.save(); g.shadowColor = '#E6FF3A'; g.shadowBlur = 2.6 * Q; ell(g, x, 0.6, 3.3, 4.1); g.fillStyle = OUT; g.fill(); g.restore();
        ell(g, x, 0.6, 2.8, 3.6); g.fillStyle = rad(g, x - 0.9, -0.8, x, 0.6, 3.8, [0, '#FFFFE0', 0.45, '#F2F84A', 1, '#8CAC10']); g.fill();
        ell(g, x - 0.9, -1, 0.8, 1.1); g.fillStyle = 'rgba(255,255,255,0.95)'; g.fill();
      }
    };
  }
  function wormHead(g) {
    const p = P('M-11.5,1 C-12,-6.5 -7.4,-11.5 0,-11.5 C7.4,-11.5 12,-6.5 11.5,1 C11,7.4 6.4,10.4 0,10.4 C-6.4,10.4 -11,7.4 -11.5,1 Z');
    // つの
    for (let s = -1; s <= 1; s += 2) {
      const h = P('M' + s * 5 + ',-9.5 C' + s * 7 + ',-13 ' + s * 10.8 + ',-14.4 ' + s * 12 + ',-17.4 C' + s * 12.6 + ',-13 ' + s * 11 + ',-10 ' + s * 8.8 + ',-7.8 Z');
      solid(g, h, lin(g, 0, -17, 0, -8, [0, '#FFF7DA', 1, '#BFA868']), 1);
    }
    solid(g, p, rad(g, -3.4, -6, 0, 0, 14, [0, '#C0D852', 0.45, '#72902A', 0.85, '#34480E', 1, '#1C2A06']), 1.2);
    inside(g, p, () => {
      line(g, P('M-10,-3 C-8.6,-8.6 -3.4,-10.4 0,-10.4'), 'rgba(250,255,200,0.7)', 1);
      g.fillStyle = lin(g, 0, 2, 0, 10.4, [0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.5)']); g.fillRect(-12, -12, 24, 23);
      // ひたいの板
      const pl = P('M-4.6,-1 L-2.6,-4 L2.6,-4 L4.6,-1 L2.4,6 L-2.4,6 Z'); g.fillStyle = 'rgba(20,34,4,0.6)'; g.fill(pl); line(g, P('M-3.8,-1.2 L-2.2,-3.4 L2.2,-3.4'), 'rgba(230,250,160,0.6)', 0.6);
      speck(g, 14, 31, -10, -10, 20, 18, ['rgba(30,50,6,0.6)'], 0.25, 0.6, 0.7);
    });
    for (let s = -1; s <= 1; s += 2) {
      ell(g, s * 6.4, -4, 4.2, 4.2); g.fillStyle = OUT; g.fill();
      ell(g, s * 6.4, -4, 3.5, 3.5); g.fillStyle = rad(g, s * 6.4 - 1, -5.2, s * 6.4, -4, 3.7, [0, '#FFFBD0', 0.5, '#FFE046', 1, '#C08A10']); g.fill();
      ell(g, s * 6.4, -4.6, 1.4, 1.9); g.fillStyle = '#10131C'; g.fill();
      ell(g, s * 6.4 - 0.9, -5.6, 0.7, 0.7); g.fillStyle = '#FFFFFF'; g.fill();
    }
  }
  const MAND = P('M-1.8,0.6 C4.6,-2.6 5.4,-10 -0.6,-14.6 C1.4,-10 0.8,-6 -3.4,-3 Z');
    const WS = [0.86, 0.96, 1, 0.97, 0.9, 0.78, 0.62];
  /* 体は、まっすぐな姿を 1 枚にとっておき、6 つの輪切りを横にずらして くねらせる
   * （節を 1 つずつ回して描くより軽い）。rimCol があれば、追跡中の赤いふち光つき */
  const WB = [-20, -38, 40, 86], WN = 6, WY0 = -37, WH = 84;
  function wormBody(rimCol) {
    return (g) => {
      const segA = U.cache('worm-a', WORM_SEG, wormSeg(false), Q), segB = U.cache('worm-b', WORM_SEG, wormSeg(true), Q);
      if (rimCol) { g.save(); g.shadowColor = rimCol; g.shadowBlur = 2.5 * Q; g.strokeStyle = rimCol; g.lineWidth = 4.5; g.beginPath(); for (let i = 0; i < 7; i++) { g.moveTo(15 * WS[i], -22 + i * 10.4); g.ellipse(0, -22 + i * 10.4, 15 * WS[i], 11.2 * WS[i], 0, 0, TAU); } g.stroke(); g.restore(); }
      for (let i = 6; i >= 0; i--) {
        const sc = WS[i], y = -22 + i * 10.4;
        // みじかい足
        for (let sd = -1; sd <= 1; sd += 2) { ell(g, sd * 14.6 * sc, y + 3.4, 2.9 * sc, 2.9 * sc); g.fillStyle = OUT; g.fill(); ell(g, sd * 14.6 * sc, y + 3.4, 2 * sc, 2 * sc); g.fillStyle = rad(g, sd * 14.6 * sc - 0.6, y + 2.8, sd * 14.6 * sc, y + 3.4, 2 * sc, [0, '#6E8A22', 1, '#26360A']); g.fill(); }
        g.save(); g.translate(0, y); g.scale(sc, sc); U.blit(g, i % 2 ? segB : segA); g.restore();
      }
    };
  }
  const wx = new Float32Array(7), wy = new Float32Array(7);
  foe('venus', (ctx, o) => {
    const v = pre(o), t = v.t, al = v.al;
    const ph = t * (4.6 + 4.4 * al) * (0.3 + 0.7 * v.mv), A = 5.2 + 2.3 * al;
    const X = (y) => { const k = U.clamp((y + 22) / 62.4, -0.2, 1.15); return A * (0.3 + 0.7 * k) * sin(ph - k * 5.1); };
    for (let i = 0; i < 7; i++) { wy[i] = -22 + i * 10.4; wx[i] = X(wy[i]); }
    const hx = X(-34), hy = -34;
    ctx.rotate(v.a);
    if (!v.icon) { const ca = cos(v.a), sa = sin(v.a); shade(ctx, 5 * ca + 7 * sa, -5 * sa + 7 * ca + 6, 21, 46, 0.4, 3); }
    // 体（輪切りを、なめらかにつながるよう かたむけて並べる）
    const body = U.cache('worm-body', WB, wormBody(null), Q), sh = WH / WN, grow = 1 + 0.04 * al * sin(t * 14);
    for (let pass = 0; pass < 2; pass++) {
      if (pass && !(al > 0.03)) break;
      const img = pass ? U.cache('worm-body-hot', WB, wormBody('#FF3A22'), Q).canvas : body.canvas;
      if (pass) ctx.globalAlpha = al; else if (al > 0.97) continue;
      for (let k = 0; k < WN; k++) {
        const y0 = WY0 + k * sh, y1 = y0 + sh, x0 = X(y0), x1 = X(y1), sl = (x1 - x0) / sh;
        ctx.save(); ctx.transform(grow, 0, sl, 1, x0 - sl * y0, 0);
        ctx.drawImage(img, 0, (y0 - WB[1]) * Q, WB[2] * Q, sh * Q, WB[0], y0, WB[2], sh + 0.3);
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    }
    // 酸の光が、頭から尾へ流れる
    const hotc = al > 0.5 ? '255,200,60' : '236,255,90';
    for (let k = 0; k < 2; k++) { const u = frac(t * (0.55 + 0.5 * al) + k * 0.5) * 7, i = Math.min(6, Math.floor(u)), a2 = sin((u - i) * Math.PI) * (0.6 + 0.4 * al); blob(ctx, hotc, wx[i] - 10.3 * WS[i], wy[i], 8, 9, a2, true); blob(ctx, hotc, wx[i] + 10.3 * WS[i], wy[i], 8, 9, a2, true); }
    // 頭と、あご
    ctx.save(); ctx.translate(hx, hy); ctx.rotate(-(hx - wx[0]) / 14); ctx.scale(1.08, 1.08);
    const open = 0.1 + 0.1 * sin(t * 3) + al * (0.5 + 0.25 * sin(t * 13));
    for (let sd = -1; sd <= 1; sd += 2) {
      ctx.save(); ctx.translate(sd * 2.2, -10.4); ctx.scale(-sd * 0.8, 0.8); ctx.rotate(-0.25 - open);
      ctx.save(); ctx.translate(1, -7); ctx.scale(1.4, 1.14); ctx.translate(-1, 7); ctx.fillStyle = OUT; ctx.fill(MAND); ctx.restore();
      ctx.fillStyle = al > 0.5 ? '#FFD9A0' : '#EDE3B8'; ctx.fill(MAND);
      ctx.restore();
    }
    U.blit(ctx, U.cache('worm-head', WORM_HEAD, wormHead, Q));
    if (al > 0.02) { blob(ctx, '255,60,30', -6.4, -4.2, 8, 8, 0.9 * al, true); blob(ctx, '255,60,30', 6.4, -4.2, 8, 8, 0.9 * al, true); }
    ctx.restore();
    // とびちる酸のしずく
    const n = 3 + Math.round(2 * al);
    for (let i = 0; i < n; i++) {
      const p2 = frac(t * (0.7 + 0.5 * al) + i * 0.23 + v.seed * 0.11), j = (i * 2) % 7, sd = i % 2 ? 1 : -1;
      const x = wx[j] + sd * (12 * WS[j] + p2 * 15), y = wy[j] + p2 * p2 * 5 - p2 * 3, r = 2.2 * (1 - p2 * 0.6);
      ctx.fillStyle = OUT; ctx.beginPath(); ctx.arc(x, y, r + 0.7, 0, TAU); ctx.fill(); ctx.fillStyle = '#E4F65A'; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill();
    }
  });

  // ================================================================ 地球：ヨロイムシ（うるし塗りのよろいを着た甲虫）
  const ELY = P('M0,-10 C-9,-13.5 -21,-9 -22.5,5 C-23.5,19 -14,33 -2,35.5 C-1,35.8 0,35 0,34 Z');
  const ELY_BOX = [-25, -15, 27, 53];
  function beetleEly(g) {
    solid(g, ELY, lin(g, -22, -10, 2, 34, [0, '#FFE2B0', 0.14, '#E8683A', 0.46, '#A8241E', 0.8, '#5A0E1C', 1, '#2A1040']), 1.3);
    inside(g, ELY, () => {
      // 玉虫色のてり
      g.fillStyle = rad(g, -18, 26, -18, 26, 20, [0, 'rgba(150,90,255,0.6)', 1, 'rgba(150,90,255,0)']); g.fillRect(-27, -17, 30, 56);
      g.fillStyle = rad(g, -6, -8, -6, -8, 16, [0, 'rgba(255,170,90,0.45)', 1, 'rgba(255,170,90,0)']); g.fillRect(-27, -17, 30, 56);
      g.fillStyle = rad(g, -20, 6, -20, 6, 12, [0, 'rgba(255,220,120,0.4)', 1, 'rgba(255,220,120,0)']); g.fillRect(-27, -17, 30, 56);
      g.fillStyle = rad(g, -4, 30, -4, 30, 10, [0, 'rgba(60,220,200,0.35)', 1, 'rgba(60,220,200,0)']); g.fillRect(-27, -17, 30, 56);
      // すじと点の列
      for (let r = 0; r < 4; r++) {
        const p = P('M' + (-3 - r * 4.6) + ',-8 C' + (-5.5 - r * 5.6) + ',6 ' + (-5 - r * 4.6) + ',22 ' + (-1.5 - r * 2.2) + ',' + (33 - r * 1.5));
        line(g, p, 'rgba(40,0,10,0.5)', 0.9); g.save(); g.translate(-0.6, -0.3); line(g, p, 'rgba(255,215,170,0.45)', 0.5); g.restore();
        g.fillStyle = 'rgba(40,0,10,0.55)';
        for (let j = 0; j < 9; j++) { const k = j / 8, x = -5.2 - r * 4.6 - sin(k * Math.PI) * (2.2 + r * 0.9) + r * 2.3 * k * k, y = -6 + k * (36 - r * 2.5); ell(g, x, y, 0.55, 0.7); g.fill(); }
      }
      // 金のふち取り
      line(g, P('M-1,-9.5 C-9,-12.6 -20,-8.6 -21.5,5 C-22.4,18 -13.6,31.8 -2,34.4'), 'rgba(255,214,110,0.85)', 1.1);
      // つや（縦に長い光）
      g.save(); g.translate(-13.5, 6); g.rotate(0.1); g.scale(1, 5); g.fillStyle = rad(g, 0, 0, 0, 0, 3.4, [0, 'rgba(255,255,255,0.8)', 0.5, 'rgba(255,255,255,0.24)', 1, 'rgba(255,255,255,0)']); g.beginPath(); g.arc(0, 0, 3.4, 0, TAU); g.fill(); g.restore();
      ell(g, -9, -5.5, 3.6, 1.6, -0.5); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();
      g.fillStyle = lin(g, -4, 0, 0.5, 0, [0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.45)']); g.fillRect(-4, -12, 5, 50);
    });
  }
  const PRON = P('M-17.5,-10.5 C-19,-17 -15,-23 -9,-24.4 C-5,-25.4 5,-25.4 9,-24.4 C15,-23 19,-17 17.5,-10.5 C11,-8 -11,-8 -17.5,-10.5 Z');
  const BHEAD = P('M-8,-24 C-9,-31 -5,-34 0,-34 C5,-34 9,-31 8,-24 C4,-22.5 -4,-22.5 -8,-24 Z');
  const HORN = P('M-2.3,-32 C-2.5,-40 -1.6,-45 -4.8,-50.5 C-2.2,-49.6 -0.7,-47.6 0,-45.6 C0.7,-47.6 2.2,-49.6 4.8,-50.5 C1.6,-45 2.5,-40 2.3,-32 Z');
  const BB_BODY = [-20, -52, 40, 46];
  function beetleBody(g) {
    solid(g, HORN, lin(g, -3, -50, 3, -32, [0, '#B08650', 0.5, '#4E3420', 1, '#1A110B']), 1.1);
    inside(g, HORN, () => line(g, P('M-1.4,-33 C-1.6,-40 -0.9,-44.5 -3.4,-49'), 'rgba(255,230,180,0.7)', 0.7));
    solid(g, BHEAD, rad(g, -2, -31, 0, -28, 10, [0, '#7A5A40', 0.6, '#3A281C', 1, '#120C08']), 1.2);
    for (let s = -1; s <= 1; s += 2) {
      ell(g, s * 7.4, -27.6, 2.9, 3.1); g.fillStyle = OUT; g.fill();
      ell(g, s * 7.4, -27.6, 2.2, 2.4); g.fillStyle = rad(g, s * 7.4 - 0.8, -28.6, s * 7.4, -27.6, 2.6, [0, '#FF9A8A', 0.5, '#C02A22', 1, '#5A0C0A']); g.fill();
      ell(g, s * 7.4 - 0.7, -28.5, 0.6, 0.6); g.fillStyle = '#FFFFFF'; g.fill();
    }
    solid(g, PRON, rad(g, -5, -21, 0, -15, 21, [0, '#FFC890', 0.3, '#C8402A', 0.75, '#6A121C', 1, '#2A0A14']), 1.3);
    inside(g, PRON, () => {
      line(g, P('M-16.4,-11.6 C-17.6,-17 -14,-22 -9,-23.2 C-5,-24.2 0,-24.2 0,-24.2'), 'rgba(255,225,160,0.85)', 1);
      line(g, P('M0,-24 L0,-9'), 'rgba(40,0,10,0.5)', 0.8);
      ell(g, -6, -19, 5, 2, -0.35); g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
      g.fillStyle = lin(g, 0, -13, 0, -8, [0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.55)']); g.fillRect(-19, -14, 38, 8);
      speck(g, 26, 4, -16, -23, 32, 13, ['rgba(40,0,10,0.6)'], 0.3, 0.55, 0.7);
      // 金の家紋のような印
      const m = P('M0,-20 L2.4,-16.6 L0,-13.2 L-2.4,-16.6 Z'); g.fillStyle = 'rgba(40,0,10,0.6)'; g.save(); g.translate(0.4, 0.5); g.fill(m); g.restore(); g.fillStyle = '#FFD86A'; g.fill(m);
      line(g, P('M17,-11.4 C12,-9.6 -12,-9.6 -17,-11.4'), 'rgba(255,214,110,0.7)', 0.9);
    });
  }
  const BA_BOX = [-17, -9, 34, 44];
  function beetleAbd(g) {
    const p = new Path2D(); p.ellipse(0, 13, 15.5, 21, 0, 0, TAU);
    solid(g, p, rad(g, -3, 4, 0, 13, 22, [0, '#F0A44A', 0.6, '#B8621E', 1, '#5A2A0A']), 1.1);
    inside(g, p, () => { for (let j = 0; j < 6; j++) line(g, P('M-16,' + (0 + j * 5.6) + ' C-6,' + (3 + j * 5.6) + ' 6,' + (3 + j * 5.6) + ' 16,' + (0 + j * 5.6)), 'rgba(60,24,4,0.6)', 1.2); });
  }
  const WING = P('M0,-8 C12,-14 34,-8 40,6 C34,17 13,16 0,-3 Z');
  const BH = [[11, -15, 27, -31, -5], [16, 2, 35, 3, -5], [14, 16, 30, 40, 5]];
  const BC_BOX = [-25, -52, 50, 90];
  // 羽を閉じた全身（ふだんはこれ 1 枚ですませる）
  function beetleClosed(g) {
    const ely = U.cache('btl-ely', ELY_BOX, beetleEly, Q);
    for (let sd = -1; sd <= 1; sd += 2) { g.save(); g.scale(-sd, 1); g.translate(0, -10); g.rotate(0.02); g.translate(0, 10); U.blit(g, ely); g.restore(); }
    U.blit(g, U.cache('btl-body', BB_BODY, beetleBody, Q));
  }
  foe('earth', (ctx, o) => {
    const v = pre(o), t = v.t, al = v.al;
    if (!v.icon) shade(ctx, 5, 8, 35, 42, 0.42, 3);
    ctx.rotate(v.a);
    if (al > 0.5) ctx.translate(U.rand(Math.floor(t * 40)) - 0.5, U.rand(Math.floor(t * 40) + 9) - 0.5);
    const T = t * (8 + 7 * al) * (0.25 + 0.75 * v.mv), legs = [];
    for (let sd = -1; sd <= 1; sd += 2) for (let k = 0; k < 3; k++) { const q = BH[k]; legs.push(walk(sd * q[0], q[1], sd * q[2], q[3], 4.6, T + ((k + (sd > 0 ? 1 : 0)) % 2 ? Math.PI : 0), sd * q[4])); }
    limbs(ctx, legs, 5, 3.4, 1.2, '#2B1F16', 'rgba(190,150,104,0.8)', v.lx, v.ly);
    // 足先のかぎ・しょっかく（細い線は 1 回でまとめて描く）
    ctx.beginPath();
    for (const q of legs) { const dx = q[4] - q[2], dy = q[5] - q[3], L = Math.hypot(dx, dy) || 1; ctx.moveTo(q[4] + dx / L * 3 - dy / L * 1.7, q[5] + dy / L * 3 + dx / L * 1.7); ctx.lineTo(q[4], q[5]); ctx.lineTo(q[4] + dx / L * 3 + dy / L * 1.7, q[5] + dy / L * 3 - dx / L * 1.7); }
    let ax = 0, ay = 0, bx = 0, by = 0;
    for (let sd = -1; sd <= 1; sd += 2) {
      const sw = sin(t * 2.3 + sd * 1.3) * 2.5 + al * 3, ex = sd * (15 + sw * 0.4), ey = -42 + sw;
      ctx.moveTo(sd * 3.6, -33); ctx.quadraticCurveTo(sd * 8, -42, ex, ey);
      if (sd < 0) { ax = ex; ay = ey; } else { bx = ex; by = ey; }
    }
    ctx.lineCap = 'round'; ctx.lineJoin = 'miter'; ctx.strokeStyle = '#1C140E'; ctx.lineWidth = 1.7; ctx.stroke();
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.ellipse(ax, ay, 3.1, 2.1, -0.6, 0, TAU); ctx.ellipse(bx, by, 3.1, 2.1, 0.6, 0, TAU); ctx.fill();
    ctx.fillStyle = '#D0A26A'; ctx.beginPath(); ctx.ellipse(ax, ay, 2.1, 1.2, -0.6, 0, TAU); ctx.ellipse(bx, by, 2.1, 1.2, 0.6, 0, TAU); ctx.fill();
    if (!(al > 0.03)) U.blit(ctx, U.cache('btl-closed', BC_BOX, beetleClosed, Q));
    else {
      U.blit(ctx, U.cache('btl-abd', BA_BOX, beetleAbd, Q));
      // ふるえる うすい羽
      const fl = Math.floor(t * 30);
      ctx.fillStyle = '#FFE8B8';
      for (let sd = -1; sd <= 1; sd += 2) { ctx.save(); ctx.translate(sd * 5, -8); ctx.scale(sd, 1); ctx.rotate(0.55 + (U.rand(fl * 3 + (sd > 0 ? 7 : 0)) - 0.5) * 0.9); ctx.globalAlpha = 0.34 * al; ctx.fill(WING); ctx.restore(); }
      const op = al * (0.6 + 0.05 * sin(t * 30));
      for (let sd = -1; sd <= 1; sd += 2) { ctx.save(); ctx.scale(-sd, 1); ctx.translate(0, -10); ctx.rotate(op); ctx.translate(0, 10); blitHot(ctx, 'btl-ely', ELY_BOX, beetleEly, al); ctx.restore(); }
      blitHot(ctx, 'btl-body', BB_BODY, beetleBody, al);
    }
    blob(ctx, '255,50,30', -7.4, -27.6, 8, 8, 0.2 + 0.8 * al, true); blob(ctx, '255,50,30', 7.4, -27.6, 8, 8, 0.2 + 0.8 * al, true);
  });

  // ================================================================ 火星：スナサソリ（黒い甲らに、こはく色の足と毒ばり）
  const SCP_PAL = ['#FFF0B8', '#F0B24A', '#9A5A16', '#FFD98A', '#7A440E', '#E0A03C', '#FFF0B8'];
  const TW = [14, 15, 15, 14, 12.6, 10.6, 8.4];
  const PROS = P('M-12,-9 C-13,-17 -9,-24 0,-24.5 C9,-24 13,-17 12,-9 C7,-6.5 -7,-6.5 -12,-9 Z');
  const SCP_BOX = [-17, -27, 34, 58];
  function scorpBody(g) {
    for (let i = 6; i >= 0; i--) {
      const y = -7 + i * 5.2, w = TW[i], p = P('M' + -w + ',' + y + ' C' + -w + ',' + (y - 4.4) + ' ' + w + ',' + (y - 4.4) + ' ' + w + ',' + y + ' C' + w + ',' + (y + 5.2) + ' ' + -w + ',' + (y + 5.2) + ' ' + -w + ',' + y + ' Z');
      solid(g, p, lin(g, 0, y - 3.6, 0, y + 4.2, [0, '#8A6A8E', 0.28, '#4A2C3A', 0.75, '#28121C', 1, '#12060C']), 1.2);
      inside(g, p, () => {
        g.fillStyle = lin(g, -w, 0, w, 0, [0, 'rgba(0,0,0,0.6)', 0.25, 'rgba(0,0,0,0)', 0.75, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.6)']); g.fillRect(-w, y - 5, w * 2, 11);
        line(g, P('M' + (-w + 2.5) + ',' + (y - 1.6) + ' C' + (-w * 0.4) + ',' + (y - 3.6) + ' ' + (w * 0.4) + ',' + (y - 3.6) + ' ' + (w - 2.5) + ',' + (y - 1.6)), 'rgba(235,215,255,0.6)', 0.8);
        // 節のうしろのふちは、こはく色
        line(g, P('M' + (-w + 1) + ',' + (y + 2.4) + ' C' + (-w * 0.4) + ',' + (y + 4.6) + ' ' + (w * 0.4) + ',' + (y + 4.6) + ' ' + (w - 1) + ',' + (y + 2.4)), 'rgba(240,170,70,0.7)', 0.7);
        speck(g, 10, 20 + i, -w, y - 3, w * 2, 6, ['rgba(0,0,0,0.5)', 'rgba(230,210,255,0.4)'], 0.25, 0.6, 0.7);
      });
    }
    solid(g, PROS, rad(g, -3.4, -20, 0, -15, 15, [0, '#A888AC', 0.35, '#5A3648', 0.8, '#2A141E', 1, '#12060C']), 1.3);
    inside(g, PROS, () => {
      line(g, P('M-10.6,-11 C-11.4,-17 -8,-22.6 0,-23'), 'rgba(240,225,255,0.7)', 1);
      line(g, P('M0,-23 L0,-9 M-6,-20 C-4,-16 -4,-12 -6.5,-9 M6,-20 C4,-16 4,-12 6.5,-9'), 'rgba(0,0,0,0.5)', 0.8);
      line(g, P('M-0.6,-22 L-0.6,-10'), 'rgba(220,200,240,0.3)', 0.5);
      ell(g, -4.4, -19, 3.4, 1.6, -0.6); g.fillStyle = 'rgba(255,255,255,0.4)'; g.fill();
      speck(g, 30, 8, -12, -24, 24, 16, ['rgba(0,0,0,0.5)', 'rgba(235,220,255,0.4)'], 0.25, 0.6, 0.7);
      g.fillStyle = lin(g, 0, -12, 0, -6, [0, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.5)']); g.fillRect(-13, -12, 26, 6);
      line(g, P('M11,-9.4 C7,-7.6 -7,-7.6 -11,-9.4'), 'rgba(240,170,70,0.8)', 0.8);
    });
    for (let s = -1; s <= 1; s += 2) {
      ell(g, s * 2.3, -17, 1.6, 1.6); g.fillStyle = '#050308'; g.fill(); ell(g, s * 2.3 - 0.4, -17.4, 0.5, 0.5); g.fillStyle = '#FFFFFF'; g.fill();
      ell(g, s * 8.6, -20.2, 2, 2); g.fillStyle = OUT; g.fill(); ell(g, s * 8.6, -20.2, 1.4, 1.4); g.fillStyle = '#FFE27A'; g.fill();
    }
  }
  const SCP_RIM = P('M-12,-9 C-13,-17 -9,-24 0,-24.5 C9,-24 13,-17 12,-9 L15,0 L14.6,12 L8.4,28 L-8.4,28 L-14.6,12 L-15,0 Z');
  const SH = [-14, -9, -4, 1], SFX = [30, 36, 35, 27], SFY = [-27, -9, 10, 29];
  const UPX = [0.4, 2.6, 6.2, 7.4, 5.6, 2], UPY = [29.5, 35.5, 31.5, 22.5, 13.5, 5], UPS = [1.05, 1.16, 1.28, 1.38, 1.42, 1.4];
  const UPA = UPX.map((x, i) => i === 0 ? 1.2 : Math.atan2(UPY[Math.min(5, i + 1)] - UPY[i - 1], UPX[Math.min(5, i + 1)] - UPX[i - 1]) + (i === 5 ? -0.35 : 0));
  const tpx = new Float32Array(7), tpy = new Float32Array(7), tpa = new Float32Array(7), tps = new Float32Array(7);
  foe('mars', (ctx, o) => {
    const v = pre(o), t = v.t, al = v.al;
    if (!v.icon) shade(ctx, 5, 8, 38, 42, 0.4, 3);
    ctx.rotate(v.a);
    const T = t * (9 + 8 * al) * (0.25 + 0.75 * v.mv), legs = [];
    for (let s = -1; s <= 1; s += 2) for (let k = 0; k < 4; k++) legs.push(walk(s * 11, SH[k], s * SFX[k], SFY[k], 4.4, T + (k % 2 ? Math.PI : 0) + (s > 0 ? Math.PI : 0), (k < 2 ? -1 : 1) * s * 5.5));
    for (let s = -1; s <= 1; s += 2) {
      const sway = sin(t * 1.5 + s * 1.1) * 1.2;
      legs.push([s * 8, -21, s * (24 + 4 * al), -25 - 1 * al + sway, s * (19 + 4 * al), -33 - 2 * al + sway * 1.3]);
    }
    limbs(ctx, legs, 4.4, 3.2, 1, '#D8983C', 'rgba(255,236,170,0.8)', v.lx, v.ly);
    for (let i = 8; i < 10; i++) { const q = legs[i], s = i === 8 ? -1 : 1; drawClaw(ctx, 'scp-claw', SCP_PAL, q[4], q[5], -0.2 - 0.22 * al, s, 0.2 + 0.12 * sin(t * 1.3 + s) + al * (0.55 + 0.3 * sin(t * 9 + s)), 0.9 + 0.14 * al); }
    rim(ctx, SCP_RIM, al);
    U.blit(ctx, U.cache('scp-body', SCP_BOX, scorpBody, Q));
    /* 尾（5 つの節と毒ばり）。ふだんは横へ巻き、追うときは背中の上へふり上げて前をねらう。
     * 真上から見るので、高く上がった節ほど大きく・背中の上に重なって見える */
    const c = 0.6 + 0.05 * sin(t * 1.6 + v.seed), k2 = U.ease ? U.ease(al) : al, wob = al * sin(t * 11) * 0.8;
    let x = 0, y = 25, th = Math.PI / 2;
    for (let i = 0; i < 6; i++) {
      th = Math.PI / 2 - c * (i + 0.45); const l = i < 5 ? 8.4 - i * 0.35 : 7;
      const cx2 = x + cos(th) * l / 2, cy2 = y + sin(th) * l / 2; x += cos(th) * l; y += sin(th) * l;
      // 背中の上へふり上げた形（うしろへ出て、立ち上がり、体の上を前へ）
      const ax = UPX[i] + sin(i * 0.9 + t * 2.2) * 0.7 * (i / 5) + wob * (i / 5);
      let aa = UPA[i]; while (aa - th > Math.PI) aa -= TAU; while (th - aa > Math.PI) aa += TAU;
      tpx[i] = mix(cx2, ax, k2); tpy[i] = mix(cy2, UPY[i], k2); tpa[i] = mix(th, aa, k2); tps[i] = (1 - i * 0.045) * mix(1, UPS[i], k2);
    }
    if (al > 0.05) { ctx.globalAlpha = 0.3 * al; ctx.fillStyle = '#05070C'; ctx.beginPath(); for (let i = 2; i < 6; i++) { ctx.moveTo(tpx[i] + 9, tpy[i] + 4); ctx.ellipse(tpx[i] + 3, tpy[i] + 4, 6, 5, 0, 0, TAU); } ctx.fill(); ctx.globalAlpha = 1; }
    const segO = new Path2D(), seg = new Path2D(), band = new Path2D();
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const sc = tps[i], ca = cos(tpa[i]), sa = sin(tpa[i]), px = tpx[i], py = tpy[i];
      for (let pass = 0; pass < 2; pass++) {
        const hl = 4.9 * sc + (pass ? 0 : 1.1), hw = 3.9 * sc + (pass ? 0 : 1.1), tg = pass ? seg : segO;
        tg.moveTo(px + ca * -hl - sa * -hw * 0.8, py + sa * -hl + ca * -hw * 0.8); tg.lineTo(px + ca * -hl * 0.4 - sa * -hw, py + sa * -hl * 0.4 + ca * -hw); tg.lineTo(px + ca * hl * 0.5 - sa * -hw, py + sa * hl * 0.5 + ca * -hw); tg.lineTo(px + ca * hl - sa * -hw * 0.7, py + sa * hl + ca * -hw * 0.7);
        tg.lineTo(px + ca * hl - sa * hw * 0.7, py + sa * hl + ca * hw * 0.7); tg.lineTo(px + ca * hl * 0.5 - sa * hw, py + sa * hl * 0.5 + ca * hw); tg.lineTo(px + ca * -hl * 0.4 - sa * hw, py + sa * -hl * 0.4 + ca * hw); tg.lineTo(px + ca * -hl - sa * hw * 0.8, py + sa * -hl + ca * hw * 0.8); tg.closePath();
      }
      const hl = 4.9 * sc, hw = 3.9 * sc, sg = (-sa * v.lx + ca * v.ly) >= 0 ? 1 : -1;
      band.moveTo(px + ca * hl * 0.62 + sa * hw, py + sa * hl * 0.62 - ca * hw); band.lineTo(px + ca * hl + sa * hw * 0.7, py + sa * hl - ca * hw * 0.7); band.lineTo(px + ca * hl - sa * hw * 0.7, py + sa * hl + ca * hw * 0.7); band.lineTo(px + ca * hl * 0.62 - sa * hw, py + sa * hl * 0.62 + ca * hw); band.closePath();
      // 光の当たる側のてり（細い線）
      ctx.moveTo(px + ca * -hl * 0.6 - sa * sg * hw * 0.5, py + sa * -hl * 0.6 + ca * sg * hw * 0.5); ctx.lineTo(px + ca * hl * 0.5 - sa * sg * hw * 0.5, py + sa * hl * 0.5 + ca * sg * hw * 0.5);
    }
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(255,244,190,0.9)'; ctx.lineWidth = 1.5;
    ctx.fillStyle = OUT; ctx.fill(segO); ctx.fillStyle = '#E2A440'; ctx.fill(seg); ctx.fillStyle = '#9A5A16'; ctx.fill(band); ctx.stroke();
    // 毒ぶくろと、はり
    const sx = tpx[5], sy = tpy[5], sa2 = tpa[5], ss = tps[5] * (1 + 0.1 * al);
    ctx.save(); ctx.translate(sx, sy); ctx.rotate(sa2); ctx.scale(ss, -ss);
    ctx.fillStyle = OUT; ctx.beginPath(); ctx.moveTo(2.6, -3.2); ctx.quadraticCurveTo(10.6, -6.4, 15, 0.4); ctx.quadraticCurveTo(8.6, 0.8, 4, 3.6); ctx.closePath(); ctx.ellipse(0, 0, 6.7, 5.7, 0, 0, TAU); ctx.fill();
    ctx.fillStyle = '#4A1A08'; ctx.beginPath(); ctx.moveTo(3.6, -1.8); ctx.quadraticCurveTo(10, -4.6, 13.4, -0.2); ctx.quadraticCurveTo(8.4, -0.6, 4.4, 2.2); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#F4BE58'; ctx.beginPath(); ctx.ellipse(0, 0, 5.6, 4.6, 0, 0, TAU); ctx.fill();
    ctx.restore();
    const tx = sx + cos(sa2) * 13.2 * ss, ty = sy + sin(sa2) * 13.2 * ss, vp = 0.5 + 0.5 * sin(t * 3.4);
    blob(ctx, '190,255,80', tx, ty, 6 + 5 * al, 6 + 5 * al, 0.5 + 0.35 * vp + 0.3 * al, true);
    ctx.fillStyle = '#E4FA5A'; ctx.beginPath(); ctx.arc(tx, ty, 1.1 + 0.4 * vp, 0, TAU); ctx.fill();
    if (al > 0.3) { const dp = frac(t * 1.6); ctx.globalAlpha = (1 - dp) * al; ctx.beginPath(); ctx.arc(tx + cos(sa2) * dp * 9, ty + sin(sa2) * dp * 9, 1.3 * (1 - dp * 0.5), 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    // 目の光
    blob(ctx, al > 0.5 ? '255,70,30' : '255,220,110', -8.6, -20.2, 6, 6, 0.3 + 0.7 * al, true); blob(ctx, al > 0.5 ? '255,70,30' : '255,220,110', 8.6, -20.2, 6, 6, 0.3 + 0.7 * al, true);
  });

  // いなずま。seedN が変わるたびに形が変わる
  function bolt(ctx, x0, y0, x1, y1, seedN, jag, w, col, a) {
    if (!(a > 0.02)) return;
    const dx = x1 - x0, dy = y1 - y0, L = Math.hypot(dx, dy) || 1, nx = -dy / L, ny = dx / L;
    ctx.beginPath(); ctx.moveTo(x0, y0);
    for (let i = 1; i < 5; i++) { const k = i / 5, j = (U.rand(seedN + i * 7) - 0.5) * 2 * jag; ctx.lineTo(x0 + dx * k + nx * j, y0 + dy * k + ny * j); }
    ctx.lineTo(x1, y1);
    const ga = ctx.globalAlpha;
    ctx.lineJoin = 'miter'; ctx.lineCap = 'round';
    ctx.globalAlpha = ga * a * 0.45; ctx.strokeStyle = col; ctx.lineWidth = w * 3.6; ctx.stroke();
    ctx.globalAlpha = ga * a; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = w; ctx.stroke();
    ctx.globalAlpha = ga;
  }
  // 空をとぶ敵の影は、体の下ではなく、はなれた右下に落とす
  function skyShadow(ctx, a, x, y, rx, ry, alpha) { shade(ctx, x, y, rx, ry, alpha, 5); }

  // ================================================================ 木星：カミナリエイ（雲の上をとぶ）
  const RAY_WBOX = [-57, -30, 59, 58];
  const RAY_WING = P('M1,-27 C-10,-28 -22,-23 -34,-13 C-44,-5 -50,1 -55,8 C-45,7.5 -35,10 -27,15 C-19,20 -10,24 1,25 Z');
  const RAY_ZIG = P('M-8,-12 L-17,-4 L-14,0 L-26,3 L-23,7 L-38,6 M-9,6 L-15,10 L-13,13 L-21,15');
  function rayWing(g) {
    solid(g, RAY_WING, lin(g, -55, 0, 0, 0, [0, '#150F42', 0.3, '#262C80', 0.7, '#3C48B8', 1, '#4C56C8']), 1.3);
    inside(g, RAY_WING, () => {
      // マンタのような、うすい色の大きなもよう
      g.fillStyle = 'rgba(150,170,255,0.2)'; g.fill(P('M0,-20 C-10,-21 -20,-16 -30,-8 C-22,-8 -14,-4 -10,4 C-6,-2 -2,-6 0,-8 Z'));
      g.fillStyle = 'rgba(10,8,50,0.3)'; g.fill(P('M-30,-8 C-40,-2 -48,4 -55,8 C-46,7 -38,8 -32,11 C-34,4 -33,-2 -30,-8 Z'));
      // ひれのすじ
      for (let i = 0; i < 18; i++) { const k = i / 17; line(g, P('M0,' + (-20 + k * 40) + ' Q' + (-20 - k * 6) + ',' + (-16 + k * 34) + ' ' + (-52 + k * 44) + ',' + (4 + k * 18)), 'rgba(160,180,255,0.17)', 0.5); }
      g.fillStyle = lin(g, 0, -28, 0, 26, [0, 'rgba(180,200,255,0.5)', 0.25, 'rgba(120,140,255,0)', 0.7, 'rgba(0,0,0,0)', 1, 'rgba(4,6,30,0.62)']); g.fillRect(-57, -31, 59, 60);
      // 白いはん点
      for (let i = 0; i < 30; i++) { const x = -6 - U.rand(i * 5 + 1) * 42, y = -18 + U.rand(i * 5 + 2) * 34, r = 0.5 + U.rand(i * 5 + 3) * 1.1; ell(g, x, y, r, r); g.fillStyle = 'rgba(210,225,255,' + (0.35 + 0.45 * U.rand(i * 5 + 4)) + ')'; g.fill(); }
      // 前のふちの明るい帯・うしろのふちのうすい膜
      line(g, P('M0,-25.6 C-10,-26.6 -22,-21.6 -33.4,-12 C-43,-4.4 -49,1.4 -53,6.6'), 'rgba(225,232,255,0.8)', 1.2);
      line(g, P('M-52,7.2 C-45,7.2 -35,9.6 -27.4,14.2 C-19,19.2 -10,23 0,24'), 'rgba(140,235,255,0.6)', 1.6);
      // 発電するもよう（いなずま形）
      line(g, RAY_ZIG, 'rgba(8,10,40,0.75)', 3.4);
      g.save(); g.shadowColor = '#3ADCFF'; g.shadowBlur = 4 * Q; line(g, RAY_ZIG, '#52E0FF', 1.9); g.restore();
      line(g, RAY_ZIG, '#E8FCFF', 0.8);
    });
  }
  const RAY_BBOX = [-15, -40, 32, 70];
  const RAY_BODY = P('M0,-31 C-3.5,-31 -5,-33.5 -6.4,-38.5 C-9.6,-37 -11.4,-32 -11,-26 C-12.6,-17 -12,-4 -9,8 C-7,16 -3.4,23 0,27 C3.4,23 7,16 9,8 C12,-4 12.6,-17 11,-26 C11.4,-32 9.6,-37 6.4,-38.5 C5,-33.5 3.5,-31 0,-31 Z');
  function rayBody(g) {
    // 体がつばさに落とす影
    g.save(); g.shadowColor = 'rgba(2,4,24,0.75)'; g.shadowBlur = 4 * Q; g.shadowOffsetX = 1.6 * Q; g.shadowOffsetY = 2.4 * Q; g.fillStyle = '#1A1E5A'; g.fill(RAY_BODY); g.restore();
    solid(g, RAY_BODY, rad(g, -4, -16, 0, -6, 34, [0, '#98A6FF', 0.3, '#4C58CC', 0.7, '#242C7E', 1, '#0E1238']), 1.3);
    inside(g, RAY_BODY, () => {
      line(g, P('M-9.4,-25 C-10.6,-16 -10,-4 -7.4,7'), 'rgba(230,236,255,0.65)', 1.1);
      line(g, P('M0,-22 L0,24'), 'rgba(6,8,40,0.5)', 1.6); line(g, P('M-0.8,-22 L-0.8,22'), 'rgba(190,205,255,0.4)', 0.6);
      // 頭のもよう
      g.fillStyle = 'rgba(210,225,255,0.3)'; g.fill(P('M0,-27 C-5,-25 -7,-20 -6,-14 C-3,-16 3,-16 6,-14 C7,-20 5,-25 0,-27 Z'));
      ell(g, -4, -22, 3.4, 1.6, -0.5); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill();
      g.fillStyle = lin(g, 0, 6, 0, 27, [0, 'rgba(0,0,0,0)', 1, 'rgba(2,4,24,0.6)']); g.fillRect(-13, 6, 26, 22);
      // えら
      for (let s = -1; s <= 1; s += 2) for (let j = 0; j < 4; j++) line(g, P('M' + s * 4 + ',' + (-9 + j * 3.2) + ' L' + s * 8 + ',' + (-10.4 + j * 3.2)), 'rgba(6,8,40,0.55)', 0.8);
      // 頭びれの内側
      for (let s = -1; s <= 1; s += 2) line(g, P('M' + s * 6.4 + ',-37 C' + s * 8.6 + ',-35 ' + s * 9.6 + ',-31 ' + s * 9.4 + ',-28'), 'rgba(190,205,255,0.5)', 0.8);
    });
    for (let s = -1; s <= 1; s += 2) {
      ell(g, s * 10.6, -24.5, 3.1, 3.5, s * 0.2); g.fillStyle = OUT; g.fill();
      ell(g, s * 10.6, -24.5, 2.4, 2.8, s * 0.2); g.fillStyle = rad(g, s * 10.6 - 0.8, -25.6, s * 10.6, -24.5, 3, [0, '#FFFFFF', 0.4, '#FFE66A', 1, '#C07A10']); g.fill();
      ell(g, s * 10.6, -24.9, 0.8, 1.9); g.fillStyle = '#10131C'; g.fill();
    }
  }
  const RAY_DOTS = (() => { const p = new Path2D(); for (const y of [-17, -9, -1, 7, 15]) { p.moveTo(0.85, y); p.arc(0, y, 0.85, 0, TAU); } return p; })();
  foe('jupiter', (ctx, o) => {
    const v = pre(o), t = v.t, al = v.al;
    const T = t * (3.2 + 3.6 * al) * (0.45 + 0.55 * v.mv), fl = sin(T), sx = 0.94 + 0.06 * fl, bobY = sin(T - 1) * 1.2;
    if (!v.icon) skyShadow(ctx, v.a, 13, 20, 46 * sx, 27, 0.26);
    ctx.rotate(v.a);
    ctx.translate(0, bobY);
    // 尾（むちのようにしなる）
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    let tx = 0, ty = 22;
    ctx.beginPath(); ctx.moveTo(0, 22);
    for (let i = 1; i <= 8; i++) { const k = i / 8; tx = sin(T * 1.2 - k * 3.4) * 6.5 * k; ty = 22 + k * 32; ctx.lineTo(tx, ty); }
    ctx.strokeStyle = OUT; ctx.lineWidth = 4.2; ctx.stroke(); ctx.strokeStyle = '#2E389C'; ctx.lineWidth = 2.2; ctx.stroke();
    ctx.strokeStyle = 'rgba(160,230,255,0.85)'; ctx.lineWidth = 0.7; ctx.stroke();
    // つばさ：はばを縮め、先を上下にかたむけて、はばたきに見せる
    const wing = U.cache('ray-wing', RAY_WBOX, rayWing, Q), sh = 0.13 * sin(T - 0.6);
    for (let s = -1; s <= 1; s += 2) { ctx.save(); ctx.scale(-s, 1); ctx.transform(sx, sh, 0, 1, 0, 0); rim(ctx, RAY_WING, al); U.blit(ctx, wing); ctx.restore(); }
    U.blit(ctx, U.cache('ray-body', RAY_BBOX, rayBody, Q));
    // 背中の発光点（光が前からうしろへ流れる）
    const hot = al > 0.5;
    ctx.fillStyle = '#F4FEFF'; ctx.fill(RAY_DOTS);
    const u = frac(t * (1.1 + al));
    blob(ctx, hot ? '255,120,90' : '120,235,255', 0, -17 + u * 32, 6, 6, 0.9, true); blob(ctx, hot ? '255,120,90' : '120,235,255', 0, -17 + frac(u + 0.5) * 32, 6, 6, 0.9, true);
    if (al > 0.02) { blob(ctx, '255,60,30', -10.6, -24.5, 8, 8, al, true); blob(ctx, '255,60,30', 10.6, -24.5, 8, 8, al, true); }
    // つばさのもようが明滅し、ときどき放電する
    const pulse = 0.5 + 0.5 * sin(t * 5 + v.seed);
    blob(ctx, '90,220,255', -22 * sx, 2 - 22 * sh, 15, 11, 0.25 + 0.4 * pulse + 0.3 * al, true); blob(ctx, '90,220,255', 22 * sx, 2 - 22 * sh, 15, 11, 0.25 + 0.4 * (1 - pulse) + 0.3 * al, true);
    blob(ctx, '120,235,255', tx, ty, 6 + 3 * al, 6 + 3 * al, 0.6 + 0.3 * sin(t * 9), true);
    const fr = Math.floor(t * 16), nb = 2 + Math.round(2 * al), bc = hot ? '#FF9A7A' : '#5ADCFF';
    for (let i = 0; i < nb; i++) {
      const sd = fr * 13 + i * 101 + v.seed * 7;
      if (U.rand(sd) > 0.42 + 0.4 * al) continue;
      const side = U.rand(sd + 1) < 0.5 ? -1 : 1, k = U.rand(sd + 2);
      if (i === 0) bolt(ctx, tx, ty, tx + (U.rand(sd + 3) - 0.5) * 22, ty - 6 - U.rand(sd + 4) * 12, sd, 3.5, 0.8, bc, 0.9);
      else bolt(ctx, side * (14 + k * 34) * sx, -14 + k * 16, side * (10 + U.rand(sd + 5) * 40) * sx, 4 + U.rand(sd + 6) * 16, sd, 4, 0.8 + 0.3 * al, bc, 0.75 + 0.25 * al);
    }
  });

  // ================================================================ 土星：コオリトゲ（顔のある氷の玉。体は回らない）
  const BALL_BOX = [-26, -26, 52, 52];
  const BALL = (() => { const p = new Path2D(); p.arc(0, 0, 24, 0, TAU); return p; })();
  function iceBall(g) {
    solid(g, BALL, rad(g, -8, -10, 0, 0, 25, [0, '#FFFFFF', 0.18, '#DDF6FF', 0.5, '#86CDF2', 0.82, '#3A86D2', 1, '#1C4C9C']), 1.4);
    inside(g, BALL, () => {
      // 氷の中のひび割れ面
      const F = [[-20, -8, -6, -16, -9, 2, 0.18], [4, -20, 18, -10, 6, -4, 0.13], [-16, 6, -4, 4, -8, 20, 0.15], [8, 2, 22, 4, 12, 18, 0.14], [-4, -4, 8, -6, 4, 8, 0.1], [-22, 10, -14, 2, -12, 14, 0.1]];
      for (const f of F) { g.beginPath(); g.moveTo(f[0], f[1]); g.lineTo(f[2], f[3]); g.lineTo(f[4], f[5]); g.closePath(); g.fillStyle = 'rgba(255,255,255,' + f[6] + ')'; g.fill(); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.4; g.stroke(); }
      line(g, P('M-22,4 L-12,8 L-10,18 M14,-18 L10,-8 L18,-2 M-2,22 L2,14 L12,16 M-18,-12 L-10,-8'), 'rgba(20,70,150,0.32)', 0.6);
      // 中からの光と、下からの照り返し
      g.fillStyle = rad(g, 4, 6, 4, 6, 15, [0, 'rgba(190,250,255,0.5)', 1, 'rgba(190,250,255,0)']); g.fillRect(-24, -24, 48, 48);
      line(g, P('M-14,17 C-6,22.6 8,22.4 17,14'), 'rgba(200,245,255,0.75)', 1.4);
      line(g, P('M-21.6,-6 C-19,-15 -12,-20.6 -3,-22.4'), 'rgba(255,255,255,0.9)', 1.3);
      // つや
      ell(g, -9.5, -11.5, 6.6, 3.8, -0.7); g.fillStyle = 'rgba(255,255,255,0.92)'; g.fill();
      ell(g, -15.5, -2.5, 1.6, 2.6, 0.2); g.fillStyle = 'rgba(255,255,255,0.7)'; g.fill();
      speck(g, 26, 3, -22, -22, 44, 44, ['rgba(255,255,255,0.9)'], 0.25, 0.7, 0.8);
    });
  }
  foe('saturn', (ctx, o) => {
    const v = pre(o), t = v.t, al = v.al, d = o.rot || 0;
    const lean = (Math.abs(d) <= 13 ? d : 12 * sin(v.a)) * Math.PI / 180;   // 体は回さず、進む方へかたむくだけ
    const hop = Math.abs(sin(t * (3 + 2.4 * al))) * (1.2 + 2 * v.mv), shk = al * (U.rand(Math.floor(t * 34)) - 0.5) * 1.6;
    if (!v.icon) shade(ctx, 5 + hop * 0.6, 9 + hop * 1.4, 39 - hop, 35 - hop, 0.42 - hop * 0.02, 5);
    ctx.translate(shk, -hop);
    /* とげ：氷の結晶。2 つの輪が逆向きにゆっくり回り、追うときはのびて、ふるえる。
     * 1 本ずつ画像を回すより、三角形をまとめて塗るほうが軽い（ふちどりも、ひと回り大きな三角形の塗り） */
    const spin = t * (0.35 + 1.5 * v.mv * (0.4 + 0.6 * al)) + v.seed;
    const all = new Path2D(), lit = new Path2D(), drk = new Path2D();
    for (let i = 0; i < 14; i++) {
      const ring = i & 1, a = spin * (ring ? 1 : -0.6) + i * TAU / 14;
      const len = (ring ? 21 : 13) * (1 + 0.1 * sin(t * 3.2 + i * 1.9)) * (1 + al * (0.36 + 0.1 * sin(t * 22 + i * 2.4))), w = ring ? 5.4 : 4.4;
      const cx = sin(a), cy = -cos(a), px = cos(a), py = sin(a);
      const tx = cx * (21.5 + len), ty = cy * (21.5 + len), mx = cx * 19, my = cy * 19;
      const ax = cx * 20 + px * w, ay = cy * 20 + py * w, bx = cx * 20 - px * w, by = cy * 20 - py * w;
      all.moveTo(tx + cx * 2.6, ty + cy * 2.6); all.lineTo(ax + px * 1.3, ay + py * 1.3); all.lineTo(bx - px * 1.3, by - py * 1.3); all.closePath();
      const aLit = (px * -0.7071 + py * -0.7071) > 0, L = aLit ? lit : drk, D = aLit ? drk : lit;
      L.moveTo(tx, ty); L.lineTo(ax, ay); L.lineTo(mx, my); L.closePath();
      D.moveTo(tx, ty); D.lineTo(bx, by); D.lineTo(mx, my); D.closePath();
    }
    ctx.fillStyle = OUT; ctx.fill(all); ctx.fillStyle = '#DDF5FF'; ctx.fill(lit); ctx.fillStyle = '#4490DA'; ctx.fill(drk);
    rim(ctx, BALL, al, 4.4);
    ctx.rotate(lean);
    U.blit(ctx, U.cache('ice-ball', BALL_BOX, iceBall, Q));
    // 顔（おだやか → おこる）
    const blink = frac(t * 0.27 + v.seed * 0.37) > 0.955 ? 0.12 : 1, ey = -3.5, eo = 8.6;
    if (al > 0.02) { blob(ctx, '255,40,30', -eo, ey, 11, 11, al, true); blob(ctx, '255,40,30', eo, ey, 11, 11, al, true); }
    ctx.fillStyle = '#10131C'; ctx.beginPath();
    for (let s = -1; s <= 1; s += 2) { ctx.moveTo(s * eo + 4.5, ey); ctx.ellipse(s * eo, ey, 4.5, (5.3 - 1.1 * al) * blink + 0.3, 0, 0, TAU); }
    ctx.fill();
    if (blink > 0.5) {
      ctx.fillStyle = al > 0.4 ? blend('#2A4E9A', '#FF4030', al) : '#2A4E9A'; ctx.beginPath(); ctx.arc(-eo, ey + 0.4, 3.1, 0, TAU); ctx.arc(eo, ey + 0.4, 3.1, 0, TAU); ctx.fill();
      if (al > 0.4) { ctx.fillStyle = '#FFD64A'; ctx.beginPath(); ctx.arc(-eo, ey + 0.4, 1.2 * al, 0, TAU); ctx.arc(eo, ey + 0.4, 1.2 * al, 0, TAU); ctx.fill(); }
      ctx.fillStyle = '#FFFFFF'; ctx.beginPath();
      for (let s = -1; s <= 1; s += 2) { ctx.moveTo(s * eo - 1.5 + 1.5, ey - 1.9); ctx.arc(s * eo - 1.5, ey - 1.9, 1.5, 0, TAU); ctx.moveTo(s * eo + 1.4 + 0.7, ey + 1.6); ctx.arc(s * eo + 1.4, ey + 1.6, 0.7, 0, TAU); }
      ctx.fill();
    }
    // まゆ（おこると内側が下がり、目の上にかぶさる）と口
    ctx.strokeStyle = '#10131C'; ctx.lineCap = 'round'; ctx.lineWidth = 1.5 + 1.3 * al; ctx.beginPath();
    for (let s = -1; s <= 1; s += 2) { ctx.moveTo(s * eo + s * 5.2, ey - 7.6 - 1.6 * al); ctx.lineTo(s * eo - s * 4.4, ey - 7.2 + 4.2 * al); }
    if (al < 0.5) { ctx.moveTo(-4, 6.5); ctx.quadraticCurveTo(0, 6.5 + 3.4 * (1 - al * 2), 4, 6.5); }
    ctx.stroke();
    if (al < 0.6) { ctx.globalAlpha = 0.5 * (1 - al / 0.6); ctx.fillStyle = '#FF9FB4'; ctx.beginPath(); ctx.ellipse(-13.4, 4.2, 3.2, 1.9, 0, 0, TAU); ctx.ellipse(13.4, 4.2, 3.2, 1.9, 0, 0, TAU); ctx.fill(); ctx.globalAlpha = 1; }
    if (al >= 0.5) {
      const k = (al - 0.5) * 2, w = 6 + 2.4 * k, h = 2 + 3.6 * k, my = 8.4;
      ctx.fillStyle = '#10131C'; ctx.beginPath(); ctx.moveTo(-w, my - h * 0.4); ctx.quadraticCurveTo(0, my - h * 1.1, w, my - h * 0.4); ctx.quadraticCurveTo(w * 0.8, my + h, 0, my + h); ctx.quadraticCurveTo(-w * 0.8, my + h, -w, my - h * 0.4); ctx.fill();
      ctx.fillStyle = '#7A1420'; ctx.beginPath(); ctx.ellipse(0, my + h * 0.55, w * 0.5, h * 0.4, 0, 0, TAU); ctx.fill();
      ctx.fillStyle = '#F4FDFF'; ctx.beginPath();
      for (let i = -2; i <= 2; i++) { const x = i * w * 0.34, top = my - h * (0.95 - Math.abs(i) * 0.14); ctx.moveTo(x - w * 0.17, top); ctx.lineTo(x + w * 0.17, top); ctx.lineTo(x, top + h * 0.75); ctx.closePath(); }
      ctx.fill();
    }
    ctx.rotate(-lean);
    // まわりを回る環の氷つぶ（手前にあるものだけ）と、冷気
    const sh2 = new Path2D();
    for (let i = 0; i < 5; i++) {
      const a = t * (1.1 + 0.9 * al) + i * TAU / 5 + v.seed, x = cos(a) * 40, y = sin(a) * 11 + 3 + x * 0.16;
      if (sin(a) <= 0 && Math.hypot(x, y) < 26) continue;
      const r = 1 + 0.7 * U.rand(i + 3), ra = a * 2 + i;
      sh2.moveTo(x + cos(ra) * r * 1.5, y + sin(ra) * r * 1.5); sh2.lineTo(x + cos(ra + 1.9) * r, y + sin(ra + 1.9) * r); sh2.lineTo(x + cos(ra + 3.3) * r * 1.3, y + sin(ra + 3.3) * r * 1.3); sh2.lineTo(x + cos(ra + 4.9) * r, y + sin(ra + 4.9) * r); sh2.closePath();
    }
    ctx.lineJoin = 'miter'; ctx.strokeStyle = '#2C5EA8'; ctx.lineWidth = 1.2; ctx.stroke(sh2); ctx.fillStyle = '#F4FDFF'; ctx.fill(sh2);
    for (let i = 0; i < 2; i++) { const p2 = frac(t * 0.5 + i * 0.5 + v.seed * 0.1), a = i * 2.6 + v.seed + Math.floor(t * 0.5 + i * 0.5) * 2.1; blob(ctx, '225,248,255', cos(a) * (26 + p2 * 16), sin(a) * (26 + p2 * 16) + p2 * 5, 8 + p2 * 6, 6 + p2 * 4, 0.4 * sin(p2 * Math.PI)); }
    glint(ctx, -9.5, -12, 5 + 2 * sin(t * 2.4), 0.7 + 0.3 * sin(t * 2.4));
  });

  // ================================================================ 天王星：メタンウナギ（雲の中を泳ぐ）
  const EEL_HEAD = [-13, -18, 26, 31];
  function eelHead(g) {
    const p = P('M0,-16 C-5.6,-16 -9.8,-11 -10.2,-4 C-10.6,2 -9,8 -7.6,12 L7.6,12 C9,8 10.6,2 10.2,-4 C9.8,-11 5.6,-16 0,-16 Z');
    solid(g, p, rad(g, -3.4, -9, 0, -2, 17, [0, '#8EF0E4', 0.3, '#22A0A6', 0.72, '#0F5A72', 1, '#062A44']), 1.3);
    inside(g, p, () => {
      line(g, P('M-8.8,-5 C-8.4,-11 -4.8,-14.6 0,-14.8'), 'rgba(235,255,250,0.75)', 1);
      // 背中の暗い帯が、頭の上までつづく
      g.fillStyle = 'rgba(6,36,60,0.6)'; g.fill(P('M0,-13 C-3.4,-9.6 -4,-3 -3.4,12 L3.4,12 C4,-3 3.4,-9.6 0,-13 Z'));
      line(g, P('M-1.4,-11 C-3,-7 -3,0 -2.6,10'), 'rgba(140,240,230,0.35)', 0.6);
      ell(g, -4, -11, 2.8, 1.3, -0.6); g.fillStyle = 'rgba(255,255,255,0.65)'; g.fill();
      for (let s = -1; s <= 1; s += 2) { ell(g, s * 2.4, -14, 0.6, 0.9); g.fillStyle = '#04182A'; g.fill(); for (let j = 0; j < 3; j++) line(g, P('M' + s * 5.4 + ',' + (4 + j * 2.6) + ' L' + s * 9 + ',' + (3.2 + j * 2.6)), 'rgba(4,24,40,0.65)', 0.8); }
      // ほほの光る点
      for (let s = -1; s <= 1; s += 2) for (let j = 0; j < 2; j++) { ell(g, s * (5.6 + j * 1.6), 0.4 - j * 2.4, 0.75, 0.75); g.fillStyle = '#DFFFF8'; g.fill(); }
      g.fillStyle = lin(g, 0, 5, 0, 12, [0, 'rgba(0,0,0,0)', 1, 'rgba(4,20,36,0.5)']); g.fillRect(-11, 5, 22, 8);
    });
    for (let s = -1; s <= 1; s += 2) {
      ell(g, s * 7.8, -6, 3.4, 3.7); g.fillStyle = OUT; g.fill();
      ell(g, s * 7.8, -6, 2.7, 3); g.fillStyle = rad(g, s * 7.8 - 0.8, -7, s * 7.8, -6, 3.1, [0, '#FFFFFF', 0.4, '#FFE27A', 1, '#D08A1A']); g.fill();
      ell(g, s * 7.8, -6.4, 1, 2.1); g.fillStyle = '#10131C'; g.fill();
      ell(g, s * 7.8 - 0.9, -7.4, 0.6, 0.6); g.fillStyle = '#FFFFFF'; g.fill();
    }
  }
  const EEL_FIN = P('M0,0 C4,-3 11,-2.6 15.6,1.4 C13,3 13.4,5.4 12,7.4 C9.6,7.6 9,10 6.6,11.6 C4.6,10 2.6,10.6 1,8.6 C0,6 -0.6,2.6 0,0 Z');
  const EEL_TAIL = P('M0,-2 C-5,2 -6,8 -3.8,13 C-1.8,10.6 1.8,10.6 3.8,13 C6,8 5,2 0,-2 Z');
  const EN = 17, ex = new Float32Array(EN), ey = new Float32Array(EN), enx = new Float32Array(EN), eny = new Float32Array(EN), ew = new Float32Array(EN);
  // 背骨 (ex, ey) から法線方向に k(i) だけずらした点をなめらかにつなぐ
  function eelSide(p, k0, k1, i0, i1, grow, first) {
    const st = i1 >= i0 ? 1 : -1;
    for (let i = i0; i !== i1 + st; i += st) {
      const k = k0 * ew[i] + k1 * (grow ? grow[i] : 0), x = ex[i] + enx[i] * k, y = ey[i] + eny[i] * k;
      if (i === i0) { if (first) p.moveTo(x, y); else p.lineTo(x, y); continue; }
      const j = i - st, kj = k0 * ew[j] + k1 * (grow ? grow[j] : 0), xj = ex[j] + enx[j] * kj, yj = ey[j] + eny[j] * kj;
      p.quadraticCurveTo(xj, yj, (xj + x) / 2, (yj + y) / 2);
      if (i === i1) p.lineTo(x, y);
    }
  }
  const efl = new Float32Array(EN), efr = new Float32Array(EN), efo = new Float32Array(EN), efp = new Float32Array(EN);
  foe('uranus', (ctx, o) => {
    const v = pre(o), t = v.t, al = v.al;
    const ph = t * (4.2 + 4 * al) * (0.4 + 0.6 * v.mv), A = 11 + 2 * al;
    for (let i = 0; i < EN; i++) { const s = i / (EN - 1); ex[i] = A * (0.12 + 0.88 * s) * sin(ph - s * 4.7); ey[i] = -30 + s * 80; ew[i] = 7.6 * Math.pow(1 - s, 0.7) + 0.9 + (s < 0.2 ? 1.1 * (1 - s / 0.2) : 0); }
    for (let i = 0; i < EN; i++) {
      const a = Math.max(0, i - 1), b = Math.min(EN - 1, i + 1), dx = ex[b] - ex[a], dy = ey[b] - ey[a], L = Math.hypot(dx, dy) || 1; enx[i] = -dy / L; eny[i] = dx / L;
      const s = i / (EN - 1), f = (3.4 + 2.4 * al) * Math.pow(sin(Math.PI * Math.min(1, s * 1.04)), 0.5);
      efl[i] = f * (1 + 0.24 * sin(ph * 2 - i * 0.95)); efr[i] = f * (1 + 0.24 * sin(ph * 2 - i * 0.95 + 2.2));
    }
    ctx.rotate(v.a);
    if (!v.icon) {
      // 影（空の敵なので、はなれた右下に）
      const ca = cos(v.a), sa = sin(v.a), ox = 12 * ca + 17 * sa, oy = -12 * sa + 17 * ca;
      for (let i = 2; i < EN; i += 6) soft(ctx, ex[i] + ox, ey[i] + oy, ew[i] * 2 + 11, ew[i] * 2 + 11, 0.32);
    }
    const hot = al > 0.5, finCol = hot ? '#FF8CCB' : '#8CF0E2';
    // 尾びれ・胸びれ（ふちどりは、ひと回り大きく塗って作る）
    const L = EN - 1, ta = Math.atan2(ey[L] - ey[L - 2], ex[L] - ex[L - 2]) - Math.PI / 2;
    ctx.save(); ctx.translate(ex[L], ey[L]); ctx.rotate(ta);
    ctx.save(); ctx.translate(0, 5.5); ctx.scale(1.24, 1.16); ctx.translate(0, -5.5); ctx.fillStyle = OUT; ctx.fill(EEL_TAIL); ctx.restore();
    ctx.fillStyle = finCol; ctx.fill(EEL_TAIL); ctx.restore();
    const fa = 0.15 + 0.3 * sin(ph * 1.4) + 0.3 * al;
    for (let s = -1; s <= 1; s += 2) {
      ctx.save(); ctx.translate(ex[3] + enx[3] * ew[3] * 0.7 * s, ey[3] + eny[3] * ew[3] * 0.7 * s); ctx.scale(s, 1); ctx.rotate(fa);
      ctx.save(); ctx.translate(7.6, 4.6); ctx.scale(1.16, 1.2); ctx.translate(-7.6, -4.6); ctx.fillStyle = OUT; ctx.fill(EEL_FIN); ctx.restore();
      ctx.fillStyle = hot ? '#FFA6D8' : '#5FDCD0'; ctx.fill(EEL_FIN);
      ctx.restore();
    }
    // ひらひらのひれ（左右）。全体のふちどりも、ひと回り大きなひれの形で
    for (let i = 0; i < EN; i++) { efo[i] = efl[i] + 1.2; efp[i] = efr[i] + 1.2; }
    const edgeP = new Path2D(); eelSide(edgeP, 1, 1, 2, EN - 1, efo, true); eelSide(edgeP, -1, -1, EN - 1, 2, efp, false); edgeP.closePath();
    if (al > 0.02) rim(ctx, edgeP, al, 3.6);
    ctx.fillStyle = OUT; ctx.fill(edgeP);
    const frill = new Path2D(); eelSide(frill, 1, 1, 2, EN - 1, efl, true); eelSide(frill, -1, -1, EN - 1, 2, efr, false); frill.closePath();
    ctx.fillStyle = finCol; ctx.fill(frill);
    // 体：わき腹（明るい青緑）→ 背中の暗い帯 → 光の当たる側のてり
    const body = new Path2D(); eelSide(body, 1, 0, 0, EN - 1, null, true); eelSide(body, -1, 0, EN - 1, 0, null, false); body.closePath();
    ctx.fillStyle = '#1C96A0'; ctx.fill(body);
    const back = new Path2D(); eelSide(back, 0.5, 0, 0, EN - 1, null, true); eelSide(back, -0.5, 0, EN - 1, 0, null, false); back.closePath();
    ctx.fillStyle = '#0A4A66'; ctx.fill(back);
    const sg = v.lx >= 0 ? 1 : -1, hi = new Path2D(); eelSide(hi, 0.88 * sg, 0, 1, EN - 3, null, true); eelSide(hi, 0.64 * sg, 0, EN - 3, 1, null, false); hi.closePath();
    ctx.fillStyle = 'rgba(200,255,246,0.62)'; ctx.fill(hi);
    // ひれのすじ・背中のしま（細い線は 1 回でまとめて）
    ctx.beginPath();
    for (let i = 3; i < EN - 1; i++) {
      const bxl = ex[i] + enx[i] * ew[i], byl = ey[i] + eny[i] * ew[i], bxr = ex[i] - enx[i] * ew[i], byr = ey[i] - eny[i] * ew[i];
      ctx.moveTo(bxl, byl); ctx.lineTo(bxl + enx[i] * efl[i] * 0.86 + 0.6, byl + eny[i] * efl[i] * 0.86 + 1.6); ctx.moveTo(bxr, byr); ctx.lineTo(bxr - enx[i] * efr[i] * 0.86 - 0.6, byr - eny[i] * efr[i] * 0.86 + 1.6);
      ctx.moveTo(ex[i] - enx[i] * ew[i] * 0.5, ey[i] - eny[i] * ew[i] * 0.5 - 0.4); ctx.quadraticCurveTo(ex[i], ey[i] + 2.4, ex[i] + enx[i] * ew[i] * 0.5, ey[i] + eny[i] * ew[i] * 0.5 - 0.4);
    }
    ctx.lineJoin = 'miter'; ctx.lineCap = 'butt'; ctx.strokeStyle = hot ? 'rgba(120,30,90,0.55)' : 'rgba(10,80,100,0.6)'; ctx.lineWidth = 0.7; ctx.stroke();
    // 光る点の列（ひし形）
    ctx.beginPath();
    for (let i = 3; i < EN - 1; i++) {
      const r = Math.max(0.7, ew[i] * 0.19);
      for (let s = -1; s <= 1; s += 2) { const x = ex[i] + enx[i] * ew[i] * 0.74 * s, y = ey[i] + eny[i] * ew[i] * 0.74 * s - 2.2; ctx.moveTo(x, y - r); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r); ctx.lineTo(x - r, y); ctx.closePath(); }
    }
    ctx.fillStyle = hot ? '#FFE0F0' : '#E6FFFA'; ctx.fill();
    // 光の波が頭から尾へ流れる
    const hc = hot ? '255,90,150' : '150,255,236';
    for (let k = 0; k < 3; k++) { const u = frac(t * (0.7 + 0.6 * al) + k / 3) * (EN - 5) + 3, i = Math.floor(u), f = u - i, x = mix(ex[i], ex[i + 1], f), y = mix(ey[i], ey[i + 1], f), w = mix(ew[i], ew[i + 1], f); blob(ctx, hc, x, y, w * 2.3 + 2, w * 2.3 + 2, 0.75, true); }
    // 頭と、ひげ
    ctx.save(); ctx.translate(ex[0], ey[0] + 2); ctx.rotate(Math.atan2(ex[0] - ex[3], ey[3] - ey[0]));
    const wv1 = sin(t * 3 - 1) * 2, wv2 = sin(t * 3 + 1) * 2, wy2 = -16.4 - al * 4;
    ctx.beginPath(); ctx.moveTo(-4, -14); ctx.quadraticCurveTo(-8 - wv1, -21, -11.6 - wv1 * 1.4, wy2); ctx.moveTo(4, -14); ctx.quadraticCurveTo(8 + wv2, -21, 11.6 + wv2 * 1.4, wy2);
    ctx.lineCap = 'round'; ctx.strokeStyle = '#0A3E54'; ctx.lineWidth = 1.5; ctx.stroke();
    U.blit(ctx, U.cache('eel-head', EEL_HEAD, eelHead, Q));
    blob(ctx, hc, -11.6 - wv1 * 1.4, wy2, 4.5, 4.5, 0.9, true); blob(ctx, hc, 11.6 + wv2 * 1.4, wy2, 4.5, 4.5, 0.9, true);
    if (al > 0.02) { blob(ctx, '255,50,30', -7.8, -6, 8, 8, al, true); blob(ctx, '255,50,30', 7.8, -6, 8, 8, al, true); }
    ctx.restore();
    if (al > 0.4) { const fr = Math.floor(t * 15); for (let i = 0; i < 2; i++) { const j = 4 + Math.floor(U.rand(fr * 3 + i) * 9), s = i ? 1 : -1; if (U.rand(fr + i * 9) < 0.6) bolt(ctx, ex[j] + enx[j] * ew[j] * s, ey[j] + eny[j] * ew[j] * s, ex[j] + enx[j] * (ew[j] + 12) * s, ey[j] + eny[j] * (ew[j] + 12) * s + (U.rand(fr + i) - 0.5) * 12, fr * 7 + i, 3, 0.7, '#FF7ABE', al); } }
  });

  // ================================================================ 海王星：アラシドリ（嵐にのる鳥）
  const BW_BOX = [-58, -24, 62, 50];
  function feather(g, x, y, len, wid, ang, c0, c1, tip, sharp) {
    g.save(); g.translate(x, y); g.rotate(ang);
    const e = sharp ? 0.02 : 0.2;
    const p = P('M0,0 C' + wid * 0.9 + ',' + len * 0.2 + ' ' + wid + ',' + len * 0.7 + ' ' + wid * e + ',' + len + ' C' + -wid * 0.9 + ',' + len * 0.78 + ' ' + -wid * 0.9 + ',' + len * 0.25 + ' 0,0 Z');
    g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = 1.2; g.stroke(p);
    g.fillStyle = lin(g, 0, 0, 0, len, [0, c0, 0.6, c1, 1, tip || c1]); g.fill(p);
    g.save(); g.clip(p); g.fillStyle = lin(g, -wid, 0, wid, 0, [0, 'rgba(255,255,255,0.26)', 0.45, 'rgba(255,255,255,0)', 1, 'rgba(0,0,20,0.34)']); g.fillRect(-wid, 0, wid * 2, len);
    g.strokeStyle = 'rgba(0,0,30,0.17)'; g.lineWidth = 0.35; for (let j = 1; j < 8; j++) { const yy = len * j / 8; g.beginPath(); g.moveTo(0, yy - 2); g.lineTo(wid, yy + 1.4); g.moveTo(0, yy - 2); g.lineTo(-wid, yy + 1.4); g.stroke(); }
    g.restore();
    g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 0.45; g.beginPath(); g.moveTo(0, 1); g.lineTo(wid * 0.1, len * 0.93); g.stroke();
    g.restore();
  }
  function birdWing(g) {
    // 初列風切（先の 9 枚。外へひらいて、すき間ができる）：濃い紺、根もとは明るい
    for (let i = 8; i >= 0; i--) { const k = i / 8; feather(g, -35 - k * 12, -12.5 + k * 3.4, 19 + 13 * sin(k * 2.4) - k * 2, 3.1 - k * 0.5, 0.26 + k * 1.1, '#7C9AD0', '#1E2A5C', '#080C28', true); }
    // 次列風切（うしろへ。先は白い帯）
    for (let i = 8; i >= 0; i--) { const k = i / 8; feather(g, -4 - k * 28, -9 - k * 3.6, 15 + k * 8, 3.5, -0.04 + k * 0.24, '#9CBCE8', '#3A5898', '#F0F8FF'); }
    // 雨おおい 3 列（体に近いほど白い）
    for (let i = 10; i >= 0; i--) { const k = i / 10; feather(g, -3 - k * 42, -11 - k * 3.4 + k * k * 6.4, 12 - k * 2, 2.9, 0.04 + k * 0.56, '#D4E6FA', '#6E94CC'); }
    for (let i = 11; i >= 0; i--) { const k = i / 11; feather(g, -2.6 - k * 45, -13 - k * 3.8 + k * k * 8, 7.6 - k, 2.5, 0.06 + k * 0.66, '#F4FAFF', '#A8C8EE'); }
    // 前のふち（うでの骨のふくらみ）。ひじを前に張った M 字
    const le = P('M2,-15.4 C-6,-19 -15,-22.4 -21,-21.4 C-27,-20.4 -32,-17.4 -37,-17 C-44,-16.4 -51,-11 -55.6,-5 C-49,-11.4 -43,-12.6 -37,-13.2 C-32,-13.6 -27,-16.6 -21,-17.4 C-15,-18.2 -6,-14 2,-10.6 Z');
    solid(g, le, lin(g, 0, -22, 0, -10, [0, '#FFFFFF', 0.5, '#D6E8FC', 1, '#7FA2D6']), 1.1);
    line(g, P('M0,-15.4 C-6,-18.6 -15,-21.6 -21,-20.6 C-27,-19.6 -32,-16.6 -37,-16.2 C-43.6,-15.6 -50,-10.6 -54,-6'), 'rgba(120,235,255,0.95)', 0.8);
    // 嵐のしるし（翼の上のいなずま形の白いもよう）
    line(g, P('M-8,-12 L-14,-9 L-12,-7.4 L-20,-5'), 'rgba(20,40,100,0.5)', 1.8); line(g, P('M-8,-12 L-14,-9 L-12,-7.4 L-20,-5'), '#E8FBFF', 0.8);
  }
  const BB_BOX = [-13, -34, 26, 58];
  function birdBody(g) {
    // 胴
    const b = P('M0,-16 C-8,-15 -11,-7 -10.6,2 C-10.2,11 -6,18 0,21 C6,18 10.2,11 10.6,2 C11,-7 8,-15 0,-16 Z');
    g.save(); g.shadowColor = 'rgba(0,4,30,0.7)'; g.shadowBlur = 3 * Q; g.shadowOffsetX = 1.2 * Q; g.shadowOffsetY = 2 * Q; g.fillStyle = '#6E8CC0'; g.fill(b); g.restore();
    solid(g, b, rad(g, -3.4, -8, 0, 2, 20, [0, '#F4FAFF', 0.3, '#B4CCEC', 0.75, '#6484BC', 1, '#34508C']), 1.3);
    inside(g, b, () => {
      g.strokeStyle = 'rgba(240,248,255,0.6)'; g.lineWidth = 0.55;
      for (let r = 0; r < 7; r++) for (let c = -2; c <= 2; c++) { const x = c * 4.4 + (r % 2 ? 2.2 : 0), y = -11 + r * 4.6; g.beginPath(); g.arc(x, y, 2.5, 0.15 * Math.PI, 0.85 * Math.PI); g.stroke(); }
      // 背中の濃い帯
      g.fillStyle = 'rgba(24,40,96,0.55)'; g.fill(P('M0,-16 C-4.6,-8 -5,4 0,20 C5,4 4.6,-8 0,-16 Z'));
      line(g, P('M-9.4,-2 C-9.6,-9 -6.4,-14 -1,-15'), 'rgba(255,255,255,0.85)', 1);
    });
    // かんむり羽（うしろへ流れる 3 本）
    for (const q of [[-0.34, 9], [0, 11], [0.34, 9]]) feather(g, 0, -21, q[1], 1.5, q[0], '#DCEBFA', '#3A5898', '#14204A', true);
    // 頭
    const h = P('M0,-30 C-6.6,-30 -8.6,-24.6 -7.6,-19.6 C-6.4,-15 -3,-13.4 0,-13.4 C3,-13.4 6.4,-15 7.6,-19.6 C8.6,-24.6 6.6,-30 0,-30 Z');
    solid(g, h, rad(g, -2.6, -25, 0, -21, 10, [0, '#FFFFFF', 0.5, '#E0EEFC', 1, '#8EACDA']), 1.3);
    inside(g, h, () => {
      // 目のまわりの黒い帯
      g.fillStyle = '#14204A'; g.fill(P('M-9,-25.6 C-5,-27.6 -2.4,-25 -1.4,-22 C-4,-20.4 -7,-19.6 -9,-20.6 Z')); g.fill(P('M9,-25.6 C5,-27.6 2.4,-25 1.4,-22 C4,-20.4 7,-19.6 9,-20.6 Z'));
      ell(g, -3.2, -27.4, 2.2, 1.1, -0.5); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
    });
    for (let s = -1; s <= 1; s += 2) {
      ell(g, s * 5, -23.4, 2.3, 2.3); g.fillStyle = rad(g, s * 5 - 0.6, -24.2, s * 5, -23.4, 2.5, [0, '#FFF6C0', 0.5, '#FFC23A', 1, '#B06A0A']); g.fill();
      ell(g, s * 5, -23.6, 1, 1.1); g.fillStyle = '#10131C'; g.fill(); ell(g, s * 5 - 0.6, -24.2, 0.45, 0.45); g.fillStyle = '#FFFFFF'; g.fill();
    }
  }
  const BEAK = P('M-3,-28.4 C-2.6,-32.6 -1.2,-35.8 0,-38 C1.2,-35.8 2.6,-32.6 3,-28.4 C1.6,-27.4 -1.6,-27.4 -3,-28.4 Z');
  const BEAK_HI = P('M-1.4,-29 C-1.2,-32 -0.6,-34.6 0,-36.4');
  const BT_BOX = [-15, 12, 30, 31];
  function birdTail(g) { for (const i of [-3, 3, -2, 2, -1, 1, 0]) feather(g, i * 0.9, 15, 25 - Math.abs(i) * 2.2, 3.3, -i * 0.2, '#9FBEE8', '#33508C', '#0E1638'); }
  foe('neptune', (ctx, o) => {
    const v = pre(o), t = v.t, al = v.al;
    const T = t * (5.2 + 5 * al) * (0.5 + 0.5 * v.mv), f = sin(T), spread = 0.8 + 0.2 * f, sweep = (0.1 - 0.12 * f) + 0.08 * al, lift = f * 1.4;
    if (!v.icon) skyShadow(ctx, v.a, 17, 25, 46 * spread, 21, 0.26);
    ctx.rotate(v.a);
    ctx.translate(0, -lift * 0.6);
    // 翼の先のうずと、風のすじ
    ctx.lineCap = 'round'; ctx.strokeStyle = '#E8FBFF';
    const tipx = 5 + 50 * spread, tipy = -6 + 26 * (1 - spread);
    for (let j = 0; j < 2; j++) {
      const p2 = frac(t * (1.3 + al) + j / 2), y = tipy + 6 + p2 * 32, r = 2.4 + p2 * 6.5, a0 = t * 9 + j * 2.1;
      ctx.globalAlpha = (1 - p2) * (0.4 + 0.4 * v.mv); ctx.lineWidth = 1.2 - p2 * 0.5;
      ctx.beginPath();
      ctx.arc(-tipx, y, r, -a0, -a0 + 4.1); ctx.moveTo(-tipx + r * 0.45 * cos(-a0 + 2), y + r * 0.45 * sin(-a0 + 2)); ctx.arc(-tipx, y, r * 0.45, -a0 + 2, -a0 + 5.4);
      ctx.moveTo(tipx + r * cos(a0), y + r * sin(a0)); ctx.arc(tipx, y, r, a0, a0 - 4.1, true); ctx.moveTo(tipx + r * 0.45 * cos(a0 - 2), y + r * 0.45 * sin(a0 - 2)); ctx.arc(tipx, y, r * 0.45, a0 - 2, a0 - 5.4, true);
      ctx.stroke();
    }
    ctx.globalAlpha = 0.3 * (0.3 + 0.7 * v.mv); ctx.lineWidth = 0.9; ctx.beginPath();
    for (let i = 0; i < 4; i++) { const p2 = frac(t * 1.7 + i * 0.27), x = (i - 1.5) * 9; ctx.moveTo(x, 34 + p2 * 16); ctx.lineTo(x, 34 + p2 * 16 + 9 * sin(p2 * Math.PI)); }
    ctx.stroke(); ctx.globalAlpha = 1;
    // 尾（追うときは大きく広げる）
    ctx.save(); ctx.translate(0, 15); ctx.scale(1 + 0.32 * al + 0.05 * f, 1); ctx.translate(0, -15); blitHot(ctx, 'bird-tail', BT_BOX, birdTail, al); ctx.restore();
    // つばさ
    for (let s = -1; s <= 1; s += 2) { ctx.save(); ctx.scale(-s, 1); ctx.translate(-3, -12); ctx.rotate(-sweep); ctx.scale(spread, 1 + 0.05 * f); ctx.translate(3, 12); blitHot(ctx, 'bird-wing', BW_BOX, birdWing, al); ctx.restore(); }
    // 頭と胴・くちばし
    blitHot(ctx, 'bird-body', BB_BOX, birdBody, al);
    const open = al * (0.5 + 0.5 * sin(t * 12)) * 0.9;
    ctx.save(); ctx.translate(0, -28.4); ctx.scale(1 + open * 0.35, 1 + open * 0.08); ctx.translate(0, 28.4);
    ctx.lineJoin = 'round'; ctx.strokeStyle = OUT; ctx.lineWidth = 2.2; ctx.stroke(BEAK); ctx.fillStyle = '#F6B62E'; ctx.fill(BEAK);
    ctx.strokeStyle = '#FFF2B8'; ctx.lineWidth = 0.8; ctx.stroke(BEAK_HI);
    if (open > 0.1) { ctx.strokeStyle = '#5A1408'; ctx.lineWidth = 0.9 + open; ctx.beginPath(); ctx.moveTo(0, -37); ctx.lineTo(0, -28.6); ctx.stroke(); }
    ctx.restore();
    if (al > 0.02) {
      blob(ctx, '255,40,30', -5, -23.4, 8, 8, al, true); blob(ctx, '255,40,30', 5, -23.4, 8, 8, al, true);
      if (al > 0.5) { ctx.fillStyle = '#FF3A2A'; ctx.beginPath(); ctx.arc(-5, -23.4, 1.9, 0, TAU); ctx.arc(5, -23.4, 1.9, 0, TAU); ctx.fill(); ctx.fillStyle = '#FFE9A0'; ctx.beginPath(); ctx.arc(-5, -23.4, 0.7, 0, TAU); ctx.arc(5, -23.4, 0.7, 0, TAU); ctx.fill(); }
      // さけび声の波と、翼の前のふちの小さないなずま
      const sp = frac(t * 2.4); ctx.globalAlpha = (1 - sp) * al * 0.8; ctx.strokeStyle = '#FFFFFF'; ctx.lineWidth = 1.1; ctx.beginPath(); ctx.arc(0, -36, 4 + sp * 10, -2.3, -0.84); ctx.moveTo(cos(-2.2) * (8 + sp * 10), -36 + sin(-2.2) * (8 + sp * 10)); ctx.arc(0, -36, 8 + sp * 10, -2.2, -0.94); ctx.stroke(); ctx.globalAlpha = 1;
      if (al > 0.35) { const fr = Math.floor(t * 15); for (let s = -1; s <= 1; s += 2) if (U.rand(fr * 3 + (s > 0 ? 5 : 0)) < 0.6) { const k = U.rand(fr + (s > 0 ? 8 : 2)); bolt(ctx, s * (14 + k * 26) * spread, -18, s * (20 + k * 30) * spread, -22 - U.rand(fr + 4) * 9, fr * 9 + s, 1.8, 0.7, '#78E6FF', al); } }
    }
  });

  // ================================================================ アイテム
  function poly(pts) { const p = new Path2D(); p.moveTo(pts[0], pts[1]); for (let i = 2; i < pts.length; i += 2) p.lineTo(pts[i], pts[i + 1]); p.closePath(); return p; }
  function union(list) { const p = new Path2D(); for (const q of list) p.addPath(q); return p; }
  // 結晶の 1 面。上から下へ色を変えて、すきとおった感じに
  function fac(g, pts, c0, c1) {
    let y0 = 1e9, y1 = -1e9; for (let i = 1; i < pts.length; i += 2) { y0 = Math.min(y0, pts[i]); y1 = Math.max(y1, pts[i]); }
    const p = poly(pts), f = lin(g, 0, y0, 0, y1, [0, c0, 1, c1]);
    g.fillStyle = f; g.fill(p); g.strokeStyle = f; g.lineWidth = 0.35; g.lineJoin = 'round'; g.stroke(p);
  }
  function edge(g, x0, y0, x1, y1, col, w) { g.strokeStyle = col; g.lineWidth = w || 0.7; g.lineCap = 'round'; g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1); g.stroke(); }
  /* def = { rgb: まわりの光の色, sil: 輪かく（光のすじを切りぬく）, box: 絵のおさまる箱, draw(g): 動かない絵, glints: [[x, y, r], …],
   *         under(ctx, t, seed, icon) / over(ctx, t, seed, icon): 絵の下・上に毎コマ描くもの } */
  function item(planet, def) {
    const box = def.box || IB;
    // とっておく絵には、まわりのほのかな光もいっしょに焼きこむ
    const art = (g) => { g.save(); g.shadowColor = 'rgba(' + def.rgb + ',0.95)'; g.shadowBlur = 4.5 * Q; g.fillStyle = 'rgba(' + def.rgb + ',0.6)'; g.fill(def.sil); g.restore(); def.draw(g); };
    S.register('item', planet, (ctx, o) => {
      const t = o.t || 0, seed = o.seed || 0, icon = !!o.icon;
      const bob = icon ? 0 : sin(t * 2.2 + seed * 1.7) * 3.4;
      // 影は、下がるほど小さく濃く
      if (!icon) { const k = (bob + 3.4) / 6.8; soft(ctx, 2, 29, 29 - 8 * k, 10.5 - 3 * k, 0.5 + 0.36 * k); }
      ctx.translate(0, icon ? 0 : bob - 3);
      if (def.under) def.under(ctx, t, seed, icon);
      U.blit(ctx, U.cache('item-' + planet, box, art, Q));
      // ゆっくり横切る光のすじ
      const sp = frac(t * 0.28 + seed * 0.37);
      if (sp < 0.26) {
        const k = sp / 0.26;
        ctx.save(); ctx.clip(def.sil); ctx.rotate(-0.46);
        blob(ctx, '255,255,255', -44 + k * 88, 0, 8, 46, 0.55 * sin(k * Math.PI), true);
        ctx.restore();
      }
      if (def.over) def.over(ctx, t, seed, icon);
      // ときどき、きらり
      const G = def.glints;
      for (let i = 0; i < G.length; i++) {
        const ph = frac(t * 0.42 + U.rand(seed * 13 + i * 7 + 1) + i * 0.31);
        if (ph < 0.22) { const a = sin(ph / 0.22 * Math.PI); glint(ctx, G[i][0], G[i][1], G[i][2] * (0.5 + 0.5 * a), a, G[i][3]); }
      }
    });
  }
  // ただよう もや（冷気・湯気）
  function mist(ctx, t, seed, rgb, n, dir, y0, a) {
    for (let i = 0; i < n; i++) {
      const p = frac(t * 0.33 + i / n + U.rand(seed + i * 5) * 0.5), x = (U.rand(seed * 3 + i * 11) - 0.5) * 40 + sin(t * 1.1 + i * 2) * 3;
      blob(ctx, rgb, x, y0 + dir * p * 16, 7 + p * 6, 4.5 + p * 4, a * sin(p * Math.PI));
    }
  }

  // ---------------------------------------------------------------- 水星：氷のかけら（永久影のクレーターの底の水の氷）
  (() => {
    const A = [-3, -28], B = [10, -18], C = [16, 2], D = [10, 21], E = [-5, 25], F = [-17, 16], G = [-20, -3], H = [-12, -19], R1 = [-2, -8], R2 = [1, 9];
    const main = poly([].concat(A, B, C, D, E, F, G, H));
    const s1 = [-27, 10, -21, 3, -15, 12, -17, 23, -25, 22], s2 = [15, 8, 22, 2, 27, 12, 24, 23, 15, 22], s3 = [3, 15, 9, 13, 12, 24, 4, 26];
    const sil = union([main, poly(s1), poly(s2), poly(s3)]);
    item('mercury', {
      rgb: '140,215,255', sil, box: [-35, -36, 70, 70], glints: [[-3, -27, 7], [-11, -15, 4.5], [21, 4, 4.5], [5, -2, 3.6]],
      draw(g) {
        g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(sil);
        // うしろの小さなかけら
        fac(g, [-27, 10, -21, 3, -19, 14, -25, 22], '#DDF6FF', '#7CC4F0'); fac(g, [-21, 3, -15, 12, -17, 23, -25, 22, -19, 14], '#8CCBF4', '#2F74C8');
        fac(g, [15, 8, 22, 2, 21, 13, 15, 22], '#C6ECFF', '#5AA6E6'); fac(g, [22, 2, 27, 12, 24, 23, 15, 22, 21, 13], '#5E9EE4', '#1E4E9E');
        // 大きなかけら（左上が明るく、右下が深い青）
        fac(g, [].concat(A, H, R1), '#FFFFFF', '#CFF0FF');
        fac(g, [].concat(A, R1, B), '#EAF9FF', '#9AD6F8');
        fac(g, [].concat(H, G, R1), '#D4F1FF', '#8FD0F6');
        fac(g, [].concat(G, F, R2, R1), '#A8DDF9', '#4E9EE2');
        fac(g, [].concat(R1, R2, C, B), '#7DC2F2', '#2E74CC');
        fac(g, [].concat(R2, F, E, D), '#5FAAE8', '#1E57AE');
        fac(g, [].concat(R2, D, C), '#3C82D6', '#163E8E');
        fac(g, s3, '#F2FBFF', '#7EC0F0');
        inside(g, main, () => {
          // 中のひび・気泡・すきとおった光
          g.fillStyle = rad(g, -4, 8, -4, 8, 15, [0, 'rgba(190,250,255,0.6)', 1, 'rgba(190,250,255,0)']); g.fillRect(-22, -30, 42, 58);
          line(g, P('M-14,-2 L-7,3 L-9,12 M-7,3 L-1,1 M6,-10 L4,-2 L9,4 M-3,14 L3,18'), 'rgba(255,255,255,0.6)', 0.5);
          line(g, P('M-12,-12 L-6,-6 M8,10 L5,16'), 'rgba(20,70,150,0.35)', 0.5);
          for (let i = 0; i < 9; i++) { const x = -14 + U.rand(i * 3 + 40) * 24, y = -12 + U.rand(i * 3 + 41) * 30, r = 0.5 + U.rand(i * 3 + 42) * 0.9; ell(g, x, y, r, r); g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 0.35; g.stroke(); ell(g, x - r * 0.3, y - r * 0.3, r * 0.3, r * 0.3); g.fillStyle = '#FFFFFF'; g.fill(); }
          // 面のうつりこみ
          g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill(poly([-10, -15, -6, -17, -12, -2, -15, -3])); g.fillStyle = 'rgba(255,255,255,0.28)'; g.fill(poly([2, -14, 6, -15, 9, -2, 6, -1]));
        });
        // りょう線のハイライト
        edge(g, A[0], A[1], R1[0], R1[1], 'rgba(255,255,255,0.95)', 0.9); edge(g, R1[0], R1[1], R2[0], R2[1], 'rgba(255,255,255,0.8)', 0.8); edge(g, H[0], H[1], R1[0], R1[1], 'rgba(255,255,255,0.7)', 0.6);
        edge(g, R1[0], R1[1], B[0], B[1], 'rgba(255,255,255,0.55)', 0.6); edge(g, R2[0], R2[1], F[0], F[1], 'rgba(255,255,255,0.45)', 0.6); edge(g, R2[0], R2[1], D[0], D[1], 'rgba(200,240,255,0.4)', 0.6); edge(g, R2[0], R2[1], C[0], C[1], 'rgba(200,240,255,0.35)', 0.6);
        edge(g, A[0] - 0.4, A[1] + 0.8, H[0] + 0.6, H[1] + 0.4, 'rgba(255,255,255,0.9)', 0.8); edge(g, H[0] + 0.7, H[1] + 0.6, G[0] + 0.8, G[1], 'rgba(255,255,255,0.75)', 0.7);
        // 霜と、底についたクレーターの砂
        speck(g, 30, 7, -21, -28, 40, 30, ['rgba(255,255,255,0.95)'], 0.2, 0.55, 0.9);
        speck(g, 26, 9, -24, 15, 50, 10, ['#5A5660', '#8A8690', '#3A3840'], 0.4, 1.1, 0.95);
      },
      under(ctx, t, seed) { mist(ctx, t, seed, '215,242,255', 2, 1, 14, 0.34); }
    });
  })();

  // ---------------------------------------------------------------- 金星：玄武岩のかけら（気泡のあとが穴になった溶岩）
  (() => {
    const sil = P('M-21,-8 C-23,-18 -11,-26 2,-24 C9,-25 16,-21 20,-15 C25,-9 25,2 23,8 C20,18 12,22 5,23 C-6,26 -19,21 -23,10 C-24,3 -22,-3 -21,-8 Z');
    const V = [[-10, -12, 4.2, 3.2], [3, -15, 3, 2.4], [12, -8, 3.8, 3], [-14, 1, 3, 3.6], [-3, -3, 5, 4], [9, 3, 3, 2.6], [17, 4, 2.4, 3], [-9, 11, 4, 3], [3, 12, 3.4, 2.8], [12, 14, 2.6, 2], [-17, 10, 1.8, 2], [-2, 19, 2.4, 1.7], [18, -3, 1.6, 1.4], [-5, -19, 2, 1.4], [-17, -8, 1.8, 2.2], [6, -5, 1.5, 1.3]];
    const HOT = [0, 4, 7, 2];
    item('venus', {
      rgb: '255,150,70', sil, box: [-31, -32, 62, 62], glints: [[-13, -19, 4.6], [14, -15, 4], [-1, 6, 3.2]],
      draw(g) {
        solid(g, sil, rad(g, -9, -13, 0, 0, 30, [0, '#9A98A2', 0.35, '#5E5C68', 0.75, '#33313C', 1, '#17161E']), 1.3);
        inside(g, sil, () => {
          // 割れた面
          g.fillStyle = 'rgba(255,255,255,0.1)'; g.fill(poly([-21, -8, -6, -24, 4, -8, -8, 2])); g.fillStyle = 'rgba(0,0,0,0.22)'; g.fill(poly([4, -8, 24, -4, 22, 12, 6, 23, -2, 8])); g.fillStyle = 'rgba(0,0,0,0.3)'; g.fill(poly([-23, 8, -8, 2, -2, 8, 6, 23, -14, 24]));
          line(g, P('M-6,-24 L4,-8 L-8,2 M4,-8 L24,-4 M-8,2 L-2,8 L6,23 M-8,2 L-23,8'), 'rgba(255,255,255,0.14)', 0.6);
          speck(g, 120, 5, -24, -26, 50, 52, ['#B4B2BC', '#0E0D14', '#8A8892', '#16151C'], 0.2, 0.75, 0.6);
          // 上に積もったイオウの粉
          speck(g, 46, 17, -18, -25, 36, 14, ['#F2D45A', '#E8B63A', '#FFF0A0'], 0.25, 0.8, 0.8);
          // 気泡の穴：左上の内かべは影、右下の内かべに光が当たる
          for (const q of V) {
            ell(g, q[0], q[1], q[2] + 0.7, q[3] + 0.7); g.fillStyle = 'rgba(190,188,200,0.5)'; g.fill();
            ell(g, q[0], q[1], q[2], q[3]); g.fillStyle = rad(g, q[0] - q[2] * 0.5, q[1] - q[3] * 0.5, q[0], q[1], q[2] * 1.25, [0, '#020204', 0.55, '#121118', 1, '#4E4A54']); g.fill();
            g.save(); g.clip(); ell(g, q[0] + q[2] * 0.5, q[1] + q[3] * 0.55, q[2] * 0.8, q[3] * 0.7); g.fillStyle = 'rgba(160,150,150,0.3)'; g.fill(); g.restore();
          }
          // 緑のカンラン石のつぶ
          for (const q of [[-15, -4, 0.3], [7, -11, 1.2], [0, 6, 2.2], [15, 10, 0.8], [-8, 18, 1.7]]) { g.save(); g.translate(q[0], q[1]); g.rotate(q[2]); g.fillStyle = '#16331A'; g.fill(poly([-1.9, 0, 0, -1.6, 1.9, 0, 0, 1.6])); g.fillStyle = '#8EDC5A'; g.fill(poly([-1.3, 0, 0, -1.1, 1.3, 0, 0, 1.1])); g.fillStyle = '#E8FFC0'; g.fill(poly([-1.1, 0, 0, -0.9, 0, 0])); g.restore(); }
          g.fillStyle = lin(g, -24, -26, 24, 24, [0, 'rgba(255,240,220,0.22)', 0.4, 'rgba(0,0,0,0)', 1, 'rgba(0,0,0,0.5)']); g.fillRect(-25, -27, 52, 54);
          line(g, P('M-20,-8 C-21.6,-17 -10.4,-24.6 2,-22.6 C8,-23.4 14,-20.4 18,-15.6'), 'rgba(255,245,230,0.5)', 1);
          line(g, P('M22,9 C19,17.6 11.6,20.8 5,21.8 C-4,24 -14,21 -19.6,14'), 'rgba(255,130,50,0.4)', 1.2);
        });
      },
      over(ctx, t, seed) {
        // 深い穴の底は、まだ赤く光っている
        for (let i = 0; i < HOT.length; i++) { const q = V[HOT[i]], b = 0.5 + 0.5 * sin(t * 1.9 + i * 1.7 + seed); blob(ctx, '255,110,30', q[0], q[1], q[2] * 2.1, q[3] * 2.1, 0.5 + 0.45 * b, true); blob(ctx, '255,220,130', q[0], q[1], q[2] * 0.8, q[3] * 0.8, 0.35 + 0.5 * b, true); }
        for (let i = 0; i < 2; i++) { const p = frac(t * 0.5 + i * 0.5 + seed * 0.3), q = V[HOT[i * 2]]; blob(ctx, '255,180,80', q[0] + sin(p * 7 + i) * 2, q[1] - p * 16, 2 - p, 2 - p, sin(p * Math.PI) * 0.9, true); }
      }
    });
  })();

  // ---------------------------------------------------------------- 地球：アンモナイトの化石
  (() => {
    const CX = 2, CY = 2, GROW = Math.log(2.25) / TAU, TURNS = 3.15, TE = TURNS * TAU, R0 = 25.5 / Math.exp(GROW * TE), A0 = -0.35;
    const rr = (th) => R0 * Math.exp(GROW * th);
    const px = (th, r) => CX + cos(th + A0) * r, py = (th, r) => CY + sin(th + A0) * r;
    const sil = new Path2D();
    for (let i = 0; i <= 80; i++) { const th = TE - TAU + i / 80 * TAU, r = rr(th); if (!i) sil.moveTo(px(th, r), py(th, r)); else sil.lineTo(px(th, r), py(th, r)); }
    sil.closePath();
    item('earth', {
      rgb: '255,214,140', sil, box: [-32, -32, 66, 66], glints: [[-13, -13, 5.4], [17, 6, 4], [2, 2, 3.4]],
      draw(g) {
        g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(sil);
        g.fillStyle = '#5A3218'; g.fill(sil);
        // うずまきを、肋（ろく）ごとの小さな面で作る。巻きの中央が明るく、ふちが暗い＝管のふくらみ
        const N = 132, T0 = 0.35 * TAU;
        for (let i = 0; i < N; i++) {
          const a = T0 + (TE - T0) * i / N, b = T0 + (TE - T0) * (i + 1) / N + 0.012;
          const ra = rr(a), rb = rr(b), ia = a > TAU ? rr(a - TAU) : 0, ib = b > TAU ? rr(b - TAU) : 0;
          g.beginPath(); g.moveTo(px(a, ia), py(a, ia)); g.lineTo(px(a, ra), py(a, ra)); g.lineTo(px(b, rb), py(b, rb)); g.lineTo(px(b, ib), py(b, ib)); g.closePath();
          const q = g.createRadialGradient(CX, CY, ia, CX, CY, ra), rib = i % 3 === 0;
          q.addColorStop(0, '#4A2610'); q.addColorStop(0.16, rib ? '#9A5E2C' : '#B87A3C'); q.addColorStop(0.5, rib ? '#E0B070' : '#F8DEA6'); q.addColorStop(0.84, rib ? '#8A5226' : '#B07238'); q.addColorStop(1, '#3E200E');
          g.fillStyle = q; g.fill();
        }
        inside(g, sil, () => {
          // 肋のすじ（S 字にしなる）
          for (let i = 0; i < 44; i++) {
            const a = T0 + (TE - T0) * i / 44, ra = rr(a), ia = a > TAU ? rr(a - TAU) : 0, m = (ra + ia) / 2;
            const p = P('M' + px(a, ia) + ',' + py(a, ia) + ' Q' + px(a + 0.1, m) + ',' + py(a + 0.1, m) + ' ' + px(a - 0.03, ra) + ',' + py(a - 0.03, ra));
            line(g, p, 'rgba(60,26,6,0.55)', Math.max(0.4, ra * 0.045)); g.save(); g.translate(-0.4, -0.4); line(g, p, 'rgba(255,240,210,0.4)', Math.max(0.25, ra * 0.02)); g.restore();
          }
          // 巻きのさかい目（深いみぞ）
          const su = new Path2D(); for (let i = 0; i <= 120; i++) { const th = T0 + (TE - TAU - T0) * i / 120, r = rr(th); if (!i) su.moveTo(px(th, r), py(th, r)); else su.lineTo(px(th, r), py(th, r)); }
          line(g, su, 'rgba(30,12,2,0.85)', 1.3); g.save(); g.translate(0.5, 0.6); line(g, su, 'rgba(255,235,200,0.35)', 0.5); g.restore();
          ell(g, CX, CY, 2.3, 2.3); g.fillStyle = rad(g, CX - 0.6, CY - 0.6, CX, CY, 2.4, [0, '#5A3216', 1, '#160A02']); g.fill();
          // 全体の光と影
          g.fillStyle = lin(g, -24, -24, 26, 26, [0, 'rgba(255,250,235,0.42)', 0.42, 'rgba(255,255,255,0)', 1, 'rgba(20,6,0,0.55)']); g.fillRect(-37, -39, 74, 74);
          g.fillStyle = rad(g, -12, -13, -12, -13, 11, [0, 'rgba(255,255,255,0.6)', 1, 'rgba(255,255,255,0)']); g.fillRect(-37, -39, 74, 74);
          speck(g, 40, 3, -25, -25, 52, 52, ['rgba(40,16,2,0.5)', 'rgba(255,245,220,0.5)'], 0.2, 0.6, 0.6);
          g.lineWidth = 1.4; g.strokeStyle = 'rgba(255,220,160,0.32)'; g.stroke(sil);
        });
        // 殻口（いちばん外の切り口）
        const ra = rr(TE), ia = rr(TE - TAU); edge(g, px(TE, ia), py(TE, ia), px(TE, ra), py(TE, ra), OUT, 2.4); edge(g, px(TE, ia + 1), py(TE, ia + 1), px(TE, ra - 1), py(TE, ra - 1), '#FFE9BE', 0.9);
      },
      over(ctx, t, seed) {
        // 真珠層の虹色が、殻の中をゆっくりめぐる
        const a = t * 0.8 + seed;
        blob(ctx, '70,255,190', CX + cos(a) * 12, CY + sin(a) * 12, 10, 10, 0.42, true);
        blob(ctx, '255,90,180', CX + cos(a + 2.1) * 13, CY + sin(a + 2.1) * 13, 10, 10, 0.4, true);
        blob(ctx, '110,150,255', CX + cos(a + 4.2) * 12, CY + sin(a + 4.2) * 12, 10, 10, 0.4, true);
      }
    });
  })();

  // ---------------------------------------------------------------- 火星：ブルーベリー（土の中のヘマタイトの小さな球）
  (() => {
    const top = P('M-26,-3 C-25,-13 -11,-18 4,-17 C18,-16 27,-10 26,0 C25,8 13,13 -2,13 C-16,13 -27,7 -26,-3 Z');
    const side = P('M-26,-3 C-27,7 -16,13 -2,13 C13,13 25,8 26,0 C27,5 26,9 24,12 C20,20 8,24.6 -3,24.6 C-15,24.6 -24,19 -25.6,10 C-26.4,6 -26.4,1 -26,-3 Z');
    const sil = union([top, side]);
    const B = [[-15, -6, 4.6, 0], [-4, -10, 5.4, 0], [8, -8, 4.2, 1], [17, -2, 5, 0], [-9, 3, 5.8, 0], [3, 2, 4.8, 1], [12, 7, 4, 0], [-18, 4, 3.2, 1], [-2, 9, 3, 0]];
    item('mars', {
      rgb: '150,190,255', sil, box: [-34, -26, 68, 58], glints: [[-6, -13, 5], [15.5, -4.5, 4.4], [-11, 0.5, 4.4], [1.6, -0.2, 3.4]],
      draw(g) {
        g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(sil);
        // 土のかたまり：横の面
        g.fillStyle = lin(g, 0, 0, 0, 25, [0, '#A8421E', 0.5, '#7A2A12', 1, '#3E1208']); g.fill(side);
        inside(g, side, () => {
          for (let i = 0; i < 4; i++) line(g, P('M-27,' + (6 + i * 4.4) + ' C-14,' + (15 + i * 4) + ' 12,' + (15.6 + i * 4) + ' 27,' + (4 + i * 4.4)), 'rgba(40,10,2,0.35)', 0.8);
          speck(g, 60, 21, -27, -2, 54, 27, ['#E08A52', '#2A0C04', '#C86A3A'], 0.3, 1.1, 0.7);
          g.fillStyle = lin(g, -27, 0, 27, 0, [0, 'rgba(255,200,150,0.25)', 0.4, 'rgba(0,0,0,0)', 1, 'rgba(20,4,0,0.5)']); g.fillRect(-27, -4, 54, 30);
        });
        // 上の面
        g.fillStyle = rad(g, -8, -9, 0, -2, 28, [0, '#F0A068', 0.5, '#D06A3A', 1, '#9A3E1C']); g.fill(top);
        inside(g, top, () => {
          speck(g, 150, 31, -27, -18, 54, 32, ['#F8C090', '#7A2A10', '#E88A52', '#5A1C08'], 0.2, 0.9, 0.7);
          line(g, P('M-20,-10 L-12,-6 L-13,0 M10,-14 L13,-9 L21,-8 M-4,5 L4,8 L6,12'), 'rgba(70,20,4,0.4)', 0.5);
          line(g, P('M-24.6,-4 C-23.6,-12 -11,-16.6 4,-15.6'), 'rgba(255,225,190,0.55)', 0.9);
        });
        line(g, P('M-26,-3 C-27,7 -16,13 -2,13 C13,13 25,8 26,0'), 'rgba(255,190,140,0.5)', 0.7);
        // 球（うしろから前へ）。金属のにぶい光。下側には土の赤い照り返し
        const order = B.slice().sort((a, b) => a[1] - b[1]);
        for (const q of order) {
          const x = q[0], y = q[1], r = q[2];
          ell(g, x + r * 0.35, y + r * 0.5, r * 1.15, r * 0.75); g.fillStyle = rad(g, x + r * 0.35, y + r * 0.5, x + r * 0.35, y + r * 0.5, r * 1.15, [0, 'rgba(30,6,0,0.7)', 1, 'rgba(30,6,0,0)']); g.fill();
          ell(g, x, y, r + 0.75, r + 0.75); g.fillStyle = OUT; g.fill();
          ell(g, x, y, r, r); g.fillStyle = rad(g, x - r * 0.38, y - r * 0.42, x, y, r * 1.05, [0, '#F2F7FF', 0.22, '#A9B9DA', 0.6, '#52608C', 0.88, '#262E50', 1, '#3A2A3A']); g.fill();
          g.save(); g.clip();
          g.fillStyle = rad(g, x + r * 0.2, y + r * 1.1, x + r * 0.2, y + r * 1.1, r * 0.9, [0, 'rgba(255,130,70,0.6)', 1, 'rgba(255,130,70,0)']); g.fillRect(x - r, y - r, r * 2, r * 2);
          speck(g, 5, x * 7 + 50, x - r, y - r, r * 2, r * 2, ['rgba(20,24,50,0.5)'], 0.2, 0.5, 0.8);
          g.restore();
          ell(g, x - r * 0.36, y - r * 0.42, r * 0.3, r * 0.2, -0.6); g.fillStyle = '#FFFFFF'; g.fill();
          if (q[3]) { g.save(); ell(g, x, y, r + 1, r + 1); g.clip(); g.fillStyle = '#C8683A'; g.beginPath(); g.ellipse(x - r * 0.1, y + r * 1.05, r * 1.25, r * 0.6, 0.12, 0, TAU); g.fill(); g.fillStyle = 'rgba(255,200,150,0.6)'; g.beginPath(); g.ellipse(x - r * 0.1, y + r * 0.56, r * 0.9, r * 0.12, 0.12, 0, TAU); g.fill(); g.restore(); }
        }
        // 小石
        for (const q of [[21, -9, 1.5], [-22, -3, 1.4], [8, 11, 1.2], [-13, 10, 1.3]]) { ell(g, q[0], q[1], q[2] + 0.5, q[2] * 0.8 + 0.5); g.fillStyle = OUT; g.fill(); ell(g, q[0], q[1], q[2], q[2] * 0.8); g.fillStyle = rad(g, q[0] - 0.5, q[1] - 0.5, q[0], q[1], q[2], [0, '#FFD0A0', 1, '#8A3A1A']); g.fill(); }
      },
      over(ctx, t, seed) { for (let i = 0; i < 3; i++) { const p = frac(t * 0.35 + i / 3 + seed * 0.2); blob(ctx, '255,170,110', -18 + i * 17 + sin(t + i) * 3, 20 - p * 10, 5 + p * 4, 3 + p * 2, 0.22 * sin(p * Math.PI)); } }
    });
  })();

  // ---------------------------------------------------------------- 木星：アンモニアの氷（雲をつくる結晶。八面体がいくつも くっついている）
  (() => {
    // [中心x, 中心y, 大きさ, かたむき]。うしろのものから順に
    const OC = [[-15, -13, 6, -0.4], [14.5, -16, 7.5, 0.4], [-16.5, 8, 13, -0.55], [17, 7, 13.5, 0.5], [0, -4, 21.5, -0.1], [-1.5, 15, 9.5, 0.12]];
    const pts = (q) => { const r = q[2], c = cos(q[3]), s2 = sin(q[3]), f = (x, y) => [q[0] + x * c - y * s2, q[1] + x * s2 + y * c]; return { T: f(0, -r), B: f(0, r * 0.96), L: f(-0.82 * r, -0.04 * r), R: f(0.82 * r, -0.04 * r), F: f(0.12 * r, 0.3 * r) }; };
    const GE = OC.map(pts);
    const sil = union(GE.map((q) => poly([].concat(q.T, q.R, q.B, q.L))));
    item('jupiter', {
      rgb: '255,226,170', sil, box: [-36, -34, 72, 68], glints: [[-2, -25, 6.4], [24, 4, 4.6], [-24, 4, 4.4], [2, 2, 5]],
      draw(g) {
        g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(sil);
        GE.forEach((q, n) => {
          const r = OC[n][2];
          // 4 つの面：左上が白く、右下はアンズ色から うす紫の影へ
          fac(g, [].concat(q.T, q.L, q.F), '#FFFFFF', '#FFF0D2');
          fac(g, [].concat(q.T, q.F, q.R), '#FFE9C4', '#F4B87E');
          fac(g, [].concat(q.L, q.B, q.F), '#F8CB96', '#D8907A');
          fac(g, [].concat(q.F, q.B, q.R), '#CC8C92', '#8C68A8');
          const all = poly([].concat(q.T, q.R, q.B, q.L));
          inside(g, all, () => {
            // 中で折れ返る光
            g.fillStyle = rad(g, q.F[0], q.F[1], q.F[0], q.F[1], r * 0.7, [0, 'rgba(255,255,255,0.75)', 1, 'rgba(255,255,255,0)']); g.fillRect(q.F[0] - r, q.F[1] - r, r * 2, r * 2);
            const m = (a, b, k) => [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k];
            g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill(poly([].concat(m(q.T, q.L, 0.3), m(q.T, q.L, 0.62), m(q.T, q.F, 0.5))));
            g.fillStyle = 'rgba(255,255,255,0.3)'; g.fill(poly([].concat(m(q.T, q.R, 0.4), m(q.T, q.R, 0.7), m(q.F, q.R, 0.5))));
            g.fillStyle = 'rgba(255,200,230,0.4)'; g.fill(poly([].concat(m(q.B, q.R, 0.3), m(q.B, q.R, 0.6), m(q.B, q.F, 0.5))));
            g.fillStyle = 'rgba(120,80,150,0.25)'; g.fill(poly([].concat(m(q.L, q.B, 0.5), m(q.L, q.B, 0.8), m(q.F, q.B, 0.6))));
            speck(g, Math.round(r), n * 17 + 3, OC[n][0] - r, OC[n][1] - r, r * 2, r * 2, ['rgba(255,255,255,0.95)'], 0.2, 0.55, 0.9);
          });
          edge(g, q.T[0], q.T[1], q.F[0], q.F[1], 'rgba(255,255,255,0.95)', 0.8); edge(g, q.L[0], q.L[1], q.F[0], q.F[1], 'rgba(255,255,255,0.8)', 0.6);
          edge(g, q.F[0], q.F[1], q.R[0], q.R[1], 'rgba(255,255,255,0.55)', 0.6); edge(g, q.F[0], q.F[1], q.B[0], q.B[1], 'rgba(255,240,225,0.45)', 0.6);
          edge(g, q.T[0] - 0.3, q.T[1] + 0.8, q.L[0] + 0.9, q.L[1] - 0.2, 'rgba(255,255,255,0.9)', 0.7);
        });
      },
      under(ctx, t, seed) { mist(ctx, t, seed, '255,240,210', 2, -1, -8, 0.34); },
      over(ctx, t, seed) { blob(ctx, '255,236,190', 2, 2, 12, 12, 0.3 + 0.25 * sin(t * 2.3 + seed), true); }
    });
  })();

  // ---------------------------------------------------------------- 土星：環の氷のかけら（割れた氷のかたまり。小さな環をしたがえている）
  (() => {
    const V = [[-19, -9], [-9, -22], [5, -23], [16, -15], [22, -1], [17, 13], [4, 21], [-10, 19], [-21, 7]], C1 = [-3, -8], C2 = [7, 3], C3 = [-7, 8];
    const sil = poly([].concat(...V));
    const RX = 31, RY = 8.5, TILT = -0.3;
    function ring(ctx, t, seed, front) {
      ctx.save(); ctx.translate(0, 1); ctx.rotate(TILT); ctx.lineCap = 'butt';
      const a0 = front ? 0.04 : Math.PI + 0.04, a1 = front ? Math.PI - 0.04 : TAU - 0.04;
      ctx.beginPath(); ctx.ellipse(0, 0, RX, RY, 0, a0, a1); ctx.strokeStyle = front ? 'rgba(250,238,210,0.7)' : 'rgba(230,214,180,0.55)'; ctx.lineWidth = front ? 2.6 : 2; ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = t * (0.9 + 0.15 * (i % 3)) + i * TAU / 7 + seed, k = i % 2 ? 0.86 : 1.06;
        if ((sin(a) > 0) !== front) continue;
        const x = cos(a) * RX * k, y = sin(a) * RY * k, r = (0.9 + 0.8 * U.rand(i + 2)) * (front ? 1.2 : 0.85);
        ctx.moveTo(x, y - r * 1.3); ctx.lineTo(x + r, y); ctx.lineTo(x, y + r * 1.1); ctx.lineTo(x - r, y); ctx.closePath();
      }
      ctx.lineJoin = 'miter'; ctx.strokeStyle = '#4A6498'; ctx.lineWidth = 1.1; ctx.stroke(); ctx.fillStyle = front ? '#FFFFFF' : '#C6DAEC'; ctx.fill();
      ctx.restore();
    }
    item('saturn', {
      rgb: '255,240,205', sil, box: [-30, -31, 60, 60], glints: [[-9, -21, 6], [16, -14, 4.4], [-3, -8, 4]],
      draw(g) {
        g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(sil);
        // 割れた面。上と左が白く、右下は青い影
        fac(g, [].concat(V[0], V[1], C1), '#FFFFFF', '#E6F0FA');
        fac(g, [].concat(V[1], V[2], C1), '#FFFFFF', '#F0F6FC');
        fac(g, [].concat(V[2], V[3], C2, C1), '#EEF5FC', '#BCD2EA');
        fac(g, [].concat(V[3], V[4], C2), '#C6DAF0', '#93B0D8');
        fac(g, [].concat(V[4], V[5], C2), '#9CB6DC', '#6C8CC0');
        fac(g, [].concat(V[5], V[6], C2), '#7E9CCC', '#5270A8');
        fac(g, [].concat(V[6], V[7], C3, C2), '#8CA8D4', '#4E6CA6');
        fac(g, [].concat(V[7], V[8], C3), '#A8C0E2', '#6E8EC0');
        fac(g, [].concat(V[8], V[0], C1, C3), '#E0ECF8', '#AEC6E4');
        fac(g, [].concat(C1, C2, C3), '#D4E4F4', '#A2BCDE');
        inside(g, sil, () => {
          // 環のちり（茶色の汚れ）は、上を向いた面にたまる
          for (const q of [[-9, -15, 9, 5], [8, -14, 8, 5], [-12, 0, 6, 5], [12, 6, 5, 4]]) { g.fillStyle = rad(g, q[0], q[1], q[0], q[1], q[2], [0, 'rgba(184,140,84,0.55)', 1, 'rgba(184,140,84,0)']); g.save(); g.translate(q[0], q[1]); g.scale(1, q[3] / q[2]); g.translate(-q[0], -q[1]); g.fillRect(q[0] - q[2], q[1] - q[2], q[2] * 2, q[2] * 2); g.restore(); }
          speck(g, 80, 23, -22, -24, 44, 46, ['rgba(150,108,60,0.75)', 'rgba(255,255,255,0.95)', 'rgba(60,90,150,0.5)'], 0.2, 0.75, 0.75);
          // 氷の中のひびと、すきとおった光
          line(g, P('M-14,-4 L-8,0 L-10,5 M10,-10 L8,-4 L13,0 M0,10 L4,14'), 'rgba(255,255,255,0.7)', 0.5);
          line(g, P('M-2,-16 L1,-12 M12,8 L9,12'), 'rgba(40,70,130,0.4)', 0.5);
          g.fillStyle = rad(g, 3, 9, 3, 9, 14, [0, 'rgba(200,240,255,0.5)', 1, 'rgba(200,240,255,0)']); g.fillRect(-23, -25, 46, 48);
        });
        // りょう線
        edge(g, V[1][0], V[1][1], C1[0], C1[1], 'rgba(255,255,255,0.95)', 0.8); edge(g, C1[0], C1[1], C2[0], C2[1], 'rgba(255,255,255,0.9)', 0.8); edge(g, C1[0], C1[1], C3[0], C3[1], 'rgba(255,255,255,0.8)', 0.7);
        edge(g, V[0][0], V[0][1], C1[0], C1[1], 'rgba(255,255,255,0.7)', 0.6); edge(g, V[2][0], V[2][1], C1[0], C1[1], 'rgba(255,255,255,0.6)', 0.6); edge(g, V[3][0], V[3][1], C2[0], C2[1], 'rgba(255,255,255,0.6)', 0.6);
        edge(g, C2[0], C2[1], C3[0], C3[1], 'rgba(255,255,255,0.55)', 0.6); edge(g, C2[0], C2[1], V[4][0], V[4][1], 'rgba(225,238,255,0.45)', 0.6); edge(g, C2[0], C2[1], V[5][0], V[5][1], 'rgba(225,238,255,0.4)', 0.6); edge(g, C2[0], C2[1], V[6][0], V[6][1], 'rgba(225,238,255,0.4)', 0.6); edge(g, C3[0], C3[1], V[7][0], V[7][1], 'rgba(225,238,255,0.4)', 0.6); edge(g, C3[0], C3[1], V[8][0], V[8][1], 'rgba(255,255,255,0.5)', 0.6);
        edge(g, V[0][0] + 0.8, V[0][1] + 0.2, V[1][0] + 0.4, V[1][1] + 0.9, 'rgba(255,255,255,0.95)', 0.9); edge(g, V[1][0] + 0.6, V[1][1] + 0.9, V[2][0] - 0.4, V[2][1] + 0.9, 'rgba(255,255,255,0.9)', 0.8);
        edge(g, V[5][0] - 0.8, V[5][1] - 0.4, V[6][0] - 0.2, V[6][1] - 0.9, 'rgba(255,226,170,0.55)', 0.9);
      },
      under(ctx, t, seed) { ring(ctx, t, seed, false); },
      over(ctx, t, seed) { ring(ctx, t, seed, true); }
    });
  })();

  // ---------------------------------------------------------------- 天王星：メタンの氷（青緑の六角柱）
  (() => {
    // [中心x, 上y, 下y, 半径, かたむき]
    const COL = [[1, -25, 19, 10.5, 0.05], [-14, -9, 21, 7.6, -0.2], [14.5, -4, 22, 7.2, 0.24], [-2, 9, 25, 5.4, -0.06]];
    const TOPS = ['#F2FFFC', '#B6F8EA'], PAL = [['#A4F6E4', '#3CCDB8'], ['#3FCCB8', '#128E92'], ['#15888E', '#0A4E66']];
    function geom(q) {
      const r = q[3], ry = r * 0.4, T = [], Bm = [], c = cos(q[4]), s = sin(q[4]), rot = (x, y) => [q[0] + x * c - (y - q[2]) * s, q[2] + x * s + (y - q[2]) * c];
      for (let i = 0; i < 6; i++) { const a = i * TAU / 6 + 0.3; T.push(rot(cos(a) * r, q[1] + sin(a) * ry)); Bm.push(rot(cos(a) * r * 1.06, q[2] + sin(a) * ry * 1.06)); }
      return { T, Bm };
    }
    const GE = COL.map(geom);
    const sil = union(GE.map((gq) => { const idx = [0, 1, 2, 3], pts = []; for (let i = 3; i <= 6; i++) pts.push(gq.T[i % 6][0], gq.T[i % 6][1]); for (const i of idx) pts.push(gq.Bm[i][0], gq.Bm[i][1]); return poly(pts); }));
    item('uranus', {
      rgb: '110,255,226', sil, box: [-31, -37, 62, 71], glints: [[-6, -27, 6], [-19, -11, 4.4], [19, -5, 4.2], [3, -3, 3.6]],
      draw(g) {
        g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(sil);
        GE.forEach((gq, n) => {
          const T = gq.T, Bm = gq.Bm, q = COL[n];
          // 見えている 3 つの側面（左：明るい、正面：中間、右：暗い）
          for (let f = 0; f < 3; f++) { const i = 2 - f, pal = PAL[f], pts = [T[i + 1][0], T[i + 1][1], T[i][0], T[i][1], Bm[i][0], Bm[i][1], Bm[i + 1][0], Bm[i + 1][1]]; fac(g, pts, pal[0], pal[1]); }
          const side = poly([T[3][0], T[3][1], T[2][0], T[2][1], T[1][0], T[1][1], T[0][0], T[0][1], Bm[0][0], Bm[0][1], Bm[1][0], Bm[1][1], Bm[2][0], Bm[2][1], Bm[3][0], Bm[3][1]]);
          inside(g, side, () => {
            // すきとおる光（下ほど明るい）・中のひび・面のうつりこみ
            g.fillStyle = lin(g, 0, q[1], 0, q[2], [0, 'rgba(255,255,255,0)', 0.55, 'rgba(190,255,240,0)', 1, 'rgba(190,255,240,0.5)']); g.fillRect(q[0] - 16, q[1] - 6, 32, q[2] - q[1] + 12);
            const h = q[2] - q[1];
            g.fillStyle = 'rgba(255,255,255,0.4)'; g.fill(poly([T[3][0] + 1.4, T[3][1] + 4, T[3][0] + 3, T[3][1] + 4.6, Bm[3][0] + 3.2, Bm[3][1] - h * 0.45, Bm[3][0] + 1.6, Bm[3][1] - h * 0.42]));
            edge(g, q[0] - 2, q[1] + h * 0.3, q[0] + 2, q[1] + h * 0.5, 'rgba(255,255,255,0.5)', 0.45); edge(g, q[0] + 2, q[1] + h * 0.5, q[0] - 1, q[1] + h * 0.66, 'rgba(255,255,255,0.4)', 0.45); edge(g, q[0] + 4, q[1] + h * 0.2, q[0] + 5.5, q[1] + h * 0.44, 'rgba(4,60,80,0.4)', 0.45);
            speck(g, 8, n * 9 + 2, q[0] - q[3], q[1], q[3] * 2, h, ['rgba(255,255,255,0.9)'], 0.2, 0.5, 0.8);
          });
          for (let i = 1; i <= 2; i++) edge(g, T[i][0], T[i][1], Bm[i][0], Bm[i][1], i === 2 ? 'rgba(255,255,255,0.85)' : 'rgba(210,255,246,0.5)', 0.7);
          // 上の六角の面
          const top = []; for (let i = 0; i < 6; i++) top.push(T[i][0], T[i][1]);
          fac(g, top, TOPS[0], TOPS[1]);
          const tp = poly(top); g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 0.7; g.stroke(tp);
          g.fillStyle = 'rgba(40,180,170,0.3)'; g.fill(poly([T[0][0], T[0][1], T[1][0], T[1][1], q[0], q[1], T[5][0], T[5][1]]));
          edge(g, T[3][0], T[3][1], T[0][0], T[0][1], 'rgba(255,255,255,0.55)', 0.4); edge(g, T[4][0], T[4][1], T[1][0], T[1][1], 'rgba(255,255,255,0.55)', 0.4); edge(g, T[5][0], T[5][1], T[2][0], T[2][1], 'rgba(255,255,255,0.55)', 0.4);
        });
        // 根もとの霜
        speck(g, 34, 41, -22, 17, 44, 9, ['#F2FFFC', '#9EF0E0', '#DFFFF8'], 0.5, 1.5, 0.95);
      },
      under(ctx, t, seed) { mist(ctx, t, seed, '200,255,244', 2, 1, 16, 0.34); },
      over(ctx, t, seed) { const b = 0.5 + 0.5 * sin(t * 1.8 + seed); blob(ctx, '120,255,230', 1, 10, 13, 15, 0.22 + 0.3 * b, true); blob(ctx, '120,255,230', -14, 13, 8, 9, 0.2 + 0.25 * (1 - b), true); blob(ctx, '120,255,230', 14, 14, 8, 9, 0.18 + 0.25 * b, true); }
    });
  })();

  // ---------------------------------------------------------------- 海王星：ダイヤモンドの粒（深い大気で炭素がつぶされてできる）
  (() => {
    const TY = -18, GY = -7, tp = (d) => [13.4 * cos(d * Math.PI / 180), TY + 3.6 * sin(d * Math.PI / 180)], gp = (d) => [25.5 * cos(d * Math.PI / 180), GY + 5.4 * sin(d * Math.PI / 180)];
    const CU = [0, 26];
    const out = []; for (const d of [180, 135, 90, 45, 0]) out.push(...gp(d));
    const outline = poly([].concat(gp(180), tp(202.5), tp(247.5), tp(292.5), tp(337.5), gp(0), CU));
    const table = poly([].concat(tp(22.5), tp(67.5), tp(112.5), tp(157.5), tp(202.5), tp(247.5), tp(292.5), tp(337.5)));
    // 面の中心（きらめかせる場所）
    const FL = [[-13, -11], [0, -9], [13, -11], [-9, 4], [8, 6], [0, -18], [-17, -4], [17, -2]];
    item('neptune', {
      rgb: '150,200,255', sil: outline, box: [-33, -31, 66, 65], glints: [[-13.4, -19.4, 8], [25, -7, 5.4], [0, -7.5, 5], [-8, 6, 4]],
      draw(g) {
        g.lineJoin = 'round'; g.strokeStyle = OUT; g.lineWidth = 2.6; g.stroke(outline);
        // パビリオン（下のとがった側）8 面。明暗を交互に強くつける
        const PV = [['#DDF4FF', '#5AA6F0'], ['#2A5ED0', '#16307A'], ['#9CD8FF', '#3A7EE0'], ['#FFFFFF', '#9CD8FF'], ['#16307A', '#2A5ED0'], ['#7CC0FF', '#234EB8'], ['#1E44A8', '#0E2260'], ['#5A9CF0', '#1A3A90']];
        for (let i = 0; i < 8; i++) { const a = gp(180 - i * 22.5), b = gp(180 - (i + 1) * 22.5); fac(g, [a[0], a[1], b[0], b[1], CU[0], CU[1]], PV[i][0], PV[i][1]); }
        // 中で折れ返った光（小さな三角）と、虹色の分散
        const tri = (x, y, s, r, col) => { g.save(); g.translate(x, y); g.rotate(r); g.fillStyle = col; g.fill(poly([0, -s, s * 0.7, s * 0.6, -s * 0.7, s * 0.6])); g.restore(); };
        tri(-7, 3, 3.4, 0.4, 'rgba(255,255,255,0.85)'); tri(6, 8, 3, 2.9, 'rgba(255,255,255,0.7)'); tri(-2, 13, 2.6, 0.1, 'rgba(160,220,255,0.8)'); tri(12, 0, 2.6, 0.9, 'rgba(255,255,255,0.6)'); tri(-14, -2, 2.4, 2.2, 'rgba(14,34,96,0.7)'); tri(2, 2, 2.8, 3.4, 'rgba(14,34,96,0.6)');
        tri(-3, 7, 2.2, 1.2, 'rgba(255,120,200,0.9)'); tri(8, 2, 2, 0.2, 'rgba(255,232,96,0.9)'); tri(-10, 8, 1.8, 2.6, 'rgba(110,255,236,0.9)'); tri(3, 15, 1.8, 0.7, 'rgba(190,130,255,0.9)'); tri(15, -3, 1.6, 2, 'rgba(255,150,90,0.85)');
        for (let i = 1; i < 8; i++) { const a = gp(180 - i * 22.5); edge(g, a[0], a[1], CU[0], CU[1], i % 2 ? 'rgba(255,255,255,0.22)' : 'rgba(255,255,255,0.5)', 0.45); }
        // クラウン（上の斜めの面）
        const CR = [['#FFFFFF', '#BFE6FF'], ['#7CBCF8', '#3E82E0'], ['#E6F6FF', '#8CCBFA'], ['#3E7EDC', '#1E48A8'], ['#B8E0FF', '#5A9EEC']];
        const ST = [['#9CD4FF', '#4E94EC'], ['#FFFFFF', '#D4EEFF'], ['#2C62C8', '#16388E'], ['#8EC8FC', '#3470D4']];
        for (let k = 0; k < 5; k++) { const G0 = gp(180 - k * 45), t0 = tp(180 - k * 45 + 22.5), t1 = tp(180 - k * 45 - 22.5); fac(g, [G0[0], G0[1], t0[0], t0[1], t1[0], t1[1]], CR[k][0], CR[k][1]); }
        for (let k = 0; k < 4; k++) { const G0 = gp(180 - k * 45), G1 = gp(180 - (k + 1) * 45), t = tp(180 - k * 45 - 22.5); fac(g, [G0[0], G0[1], G1[0], G1[1], t[0], t[1]], ST[k][0], ST[k][1]); }
        tri(-17, -9.5, 1.6, 0.6, 'rgba(255,130,200,0.85)'); tri(11, -9, 1.5, 2.4, 'rgba(255,236,110,0.85)'); tri(19, -8, 1.3, 1, 'rgba(120,255,240,0.85)');
        // ガードル（いちばん太いところの白いふち）
        const gd = new Path2D(); gd.moveTo(...gp(180)); for (let d = 157.5; d >= 0; d -= 22.5) gd.lineTo(...gp(d)); line(g, gd, 'rgba(255,255,255,0.95)', 0.9);
        // テーブル（上の平らな面）。空をうつし、奥の面がすけて見える
        g.fillStyle = lin(g, -13, TY - 4, 13, TY + 4, [0, '#FFFFFF', 0.45, '#CDEBFF', 1, '#6EB0F4']); g.fill(table);
        inside(g, table, () => { for (let i = 0; i < 4; i++) { const a = tp(i * 90 + 22.5), b = tp(i * 90 + 112.5); g.fillStyle = i % 2 ? 'rgba(40,90,200,0.3)' : 'rgba(255,255,255,0.5)'; g.fill(poly([a[0], a[1], b[0], b[1], 0, TY])); } g.fillStyle = 'rgba(255,140,210,0.4)'; g.fill(poly([-6, TY - 1, -1, TY - 2.4, -2, TY + 1])); g.fillStyle = 'rgba(120,255,240,0.4)'; g.fill(poly([4, TY + 0.4, 8, TY - 1, 6, TY + 2])); });
        g.strokeStyle = 'rgba(255,255,255,0.95)'; g.lineWidth = 0.7; g.stroke(table);
        edge(g, ...gp(180), ...tp(202.5), 'rgba(255,255,255,0.9)', 0.8);
      },
      under(ctx, t, seed, icon) {
        if (icon) return;
        // 地面に落ちる虹色の光
        const C = ['255,110,190', '255,226,96', '110,255,236', '170,130,255'];
        for (let i = 0; i < 4; i++) { const a = t * 0.7 + i * TAU / 4 + seed; blob(ctx, C[i], cos(a) * 15, 31 + sin(a) * 2.6, 7.5, 3.2, 0.42 + 0.22 * sin(t * 2 + i), true); }
      },
      over(ctx, t, seed) {
        // 面がつぎつぎに光る
        for (let i = 0; i < FL.length; i++) { const ph = frac(t * 0.8 + U.rand(seed * 5 + i * 3) + i * 0.37); if (ph < 0.3) blob(ctx, i % 3 === 0 ? '255,200,240' : i % 3 === 1 ? '200,255,250' : '255,255,255', FL[i][0], FL[i][1], 6, 6, sin(ph / 0.3 * Math.PI) * 0.85, true); }
      }
    });
  })();
})();
