/* 惑星図鑑 — 宇宙人と探査機の絵
 *
 * sprites.js の PlanetSprites に、8 人の宇宙人（'alien'）と 8 つの探査機（'wreck'）を登録します。
 * どれも <canvas> に毎コマ描くので、まばたきや呼吸、触手や布のゆれなどの動きがつきます。
 *
 *   宇宙人  fn(ctx, o)  o = { t 秒, seed, near 0〜1（主人公が近い）, happy 0〜1（おつかい完了）, icon,
 *                              dx, dy（主人公のいる向き -1〜1。なければ手前を見る） }
 *           箱は [-64, -72, 128, 128]。足もとは y = +44 のあたり。光は左上から
 *   探査機  fn(ctx, o)  o = { t 秒, seed, icon }
 *           箱は [-84, -84, 168, 168]
 *
 * 描き方：動かない部品（体・手・機体など）は、はじめて描くときに 1 回だけ、形をふくらませた高さから
 * 1 画素ずつ光を計算して立体に塗り（puff）、2.5 倍の細かさでとっておきます。毎コマの仕事は、
 * その絵を重ねることと、目・口・触手・光などの動く部分を描くことだけです。
 *
 * 宇宙人はすべて架空です。探査機は、実在のものは実物の形に寄せ、架空のものは架空と分かる形にしています。
 */
(function () {
  'use strict';

  const S = window.PlanetSprites;
  if (!S) return;
  const U = S.util;
  const TAU = Math.PI * 2, sin = Math.sin, cos = Math.cos, abs = Math.abs;
  const OUT = 'rgba(16,19,28,0.86)';
  const clamp = U.clamp, lerp = U.lerp;

  // ================================================================ 道具
  // 点をなめらかにつないだ、閉じた形
  function blob(ctx, p, k) {
    k = k === undefined ? 1 : k;
    const n = p.length;
    ctx.beginPath();
    ctx.moveTo(p[0][0], p[0][1]);
    for (let i = 0; i < n; i++) {
      const a = p[(i - 1 + n) % n], b = p[i], c = p[(i + 1) % n], d = p[(i + 2) % n];
      ctx.bezierCurveTo(b[0] + (c[0] - a[0]) / 6 * k, b[1] + (c[1] - a[1]) / 6 * k, c[0] - (d[0] - b[0]) / 6 * k, c[1] - (d[1] - b[1]) / 6 * k, c[0], c[1]);
    }
    ctx.closePath();
  }
  function poly(ctx, p, open) { ctx.beginPath(); ctx.moveTo(p[0][0], p[0][1]); for (let i = 1; i < p.length; i++) ctx.lineTo(p[i][0], p[i][1]); if (!open) ctx.closePath(); }
  function ell(ctx, x, y, rx, ry, rot) { ctx.beginPath(); ctx.ellipse(x, y, Math.max(0.01, rx), Math.max(0.01, ry), rot || 0, 0, TAU); }
  function rrect(ctx, x, y, w, h, r) { r = Math.min(r, w / 2, h / 2); ctx.beginPath(); ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r); ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r); ctx.arcTo(x, y, x + w, y, r); ctx.closePath(); }
  function line(ctx, w, col) { ctx.lineWidth = w; ctx.strokeStyle = col || OUT; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.stroke(); }
  function fill(ctx, col) { ctx.fillStyle = col; ctx.fill(); }
  function lin(ctx, x0, y0, x1, y1, stops) { const g = ctx.createLinearGradient(x0, y0, x1, y1); for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]); return g; }
  function rad(ctx, x0, y0, r0, x1, y1, r1, stops) { const g = ctx.createRadialGradient(x0, y0, r0, x1, y1, r1); for (let i = 0; i < stops.length; i += 2) g.addColorStop(stops[i], stops[i + 1]); return g; }

  // 動かない部分を 1 回だけ描いてとっておく（2.5 倍の細かさ）
  const SC = 2.5;
  function layer(ctx, key, box, draw) { U.blit(ctx, U.cache('friends:' + key, box, draw, SC)); }
  // 光の点（何度も使うので、色ごとに 1 枚だけ作る）。op を 'source-over' にすると、ふつうに重ねる
  function dot(ctx, rgb, x, y, r, a, ry, op) {
    const k = U.cache('friends:dot:' + rgb, [-16, -16, 32, 32], (g) => { g.beginPath(); g.arc(0, 0, 16, 0, TAU); g.fillStyle = rad(g, 0, 0, 0, 0, 0, 16, [0, 'rgba(' + rgb + ',1)', 0.35, 'rgba(' + rgb + ',0.5)', 1, 'rgba(' + rgb + ',0)']); g.fill(); }, 2);
    if (!(a > 0) || !(r > 0)) return;
    const ga = ctx.globalAlpha, co = ctx.globalCompositeOperation;
    ctx.globalAlpha = ga * Math.min(1, a); ctx.globalCompositeOperation = op || 'lighter';
    ctx.drawImage(k.canvas, x - r, y - (ry || r), r * 2, (ry || r) * 2);
    ctx.globalAlpha = ga; ctx.globalCompositeOperation = co;
  }

  // ---------------------------------------------------------------- 立体の塗り（1 回だけ計算して、とっておく絵の中で使う）
  // 形の内側をふくらませて高さを作り、左上からの光で 1 画素ずつ明るさを決める
  function boxBlur(src, W, H, r) {
    const tmp = new Float32Array(W * H), out = new Float32Array(W * H), k = 1 / (2 * r + 1);
    for (let y = 0; y < H; y++) {
      const o = y * W; let acc = 0;
      for (let x = 0; x <= r && x < W; x++) acc += src[o + x];
      for (let x = 0; x < W; x++) { tmp[o + x] = acc * k; const a = x + r + 1, b = x - r; if (a < W) acc += src[o + a]; if (b >= 0) acc -= src[o + b]; }
    }
    for (let x = 0; x < W; x++) {
      let acc = 0;
      for (let y = 0; y <= r && y < H; y++) acc += tmp[y * W + x];
      for (let y = 0; y < H; y++) { out[y * W + x] = acc * k; const a = y + r + 1, b = y - r; if (a < H) acc += tmp[a * W + x]; if (b >= 0) acc -= tmp[b * W + x]; }
    }
    return out;
  }
  function hash2(x, y) { let n = (x * 374761393 + y * 668265263) | 0; n = Math.imul(n ^ (n >>> 13), 1274126177); return ((n ^ (n >>> 16)) >>> 0) / 4294967296; }
  // paint(x) が色を塗る（透明でないところが形）。bump(x) は白で出っぱり、黒でへこみ
  // o = { round 丸みの半径, depth, amb, spec, gloss, rim, rimRgb, grain, bumpH }
  function puff(g, box, paint, o, bump) {
    o = o || {};
    const s = SC, W = Math.ceil(box[2] * s), H = Math.ceil(box[3] * s), n = W * H;
    const mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d', { willReadFrequently: true }); x.scale(s, s); x.translate(-box[0], -box[1]); return [c, x]; };
    const [c, x] = mk();
    paint(x);
    const img = x.getImageData(0, 0, W, H), d = img.data;
    let m = new Float32Array(n);
    for (let i = 0; i < n; i++) m[i] = d[i * 4 + 3] / 255;
    const R = Math.max(2, (o.round === undefined ? 12 : o.round) * s), q = Math.max(1, Math.round(R / 3));
    let b = boxBlur(boxBlur(boxBlur(m, W, H, q), W, H, q), W, H, q);
    const hgt = new Float32Array(n), dep = R * (o.depth === undefined ? 1.5 : o.depth);
    for (let i = 0; i < n; i++) hgt[i] = dep * sin(b[i] * Math.PI / 2);
    if (bump) {
      const [, y] = mk(); bump(y);
      const bd = y.getImageData(0, 0, W, H).data; let bh = new Float32Array(n);
      for (let i = 0; i < n; i++) bh[i] = (bd[i * 4] - 128) / 128 * (bd[i * 4 + 3] / 255);
      bh = boxBlur(bh, W, H, 1);
      const k = (o.bumpH === undefined ? 1.3 : o.bumpH) * s;
      for (let i = 0; i < n; i++) hgt[i] += bh[i] * k;
    }
    if (o.grain) {
      const cs = s * 1.4, k = o.grain * s;
      for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
        const fx = px / cs, fy = py / cs, ix = Math.floor(fx), iy = Math.floor(fy), ux = fx - ix, uy = fy - iy;
        const v = lerp(lerp(hash2(ix, iy), hash2(ix + 1, iy), ux), lerp(hash2(ix, iy + 1), hash2(ix + 1, iy + 1), ux), uy);
        hgt[py * W + px] += (v - 0.5) * k;
      }
    }
    const amb = o.amb === undefined ? 0.44 : o.amb, spec = o.spec === undefined ? 0.5 : o.spec, gloss = o.gloss || 34, rim = o.rim === undefined ? 0.55 : o.rim;
    const rc = (o.rimRgb || '170,214,255').split(',').map(Number);
    const Lx = -0.553, Ly = -0.622, Lz = 0.555, Hx = -0.314, Hy = -0.353, Hz = 0.882;
    for (let py = 0; py < H; py++) for (let px = 0; px < W; px++) {
      const i = py * W + px, j = i * 4;
      if (!d[j + 3]) continue;
      const hx = (hgt[px < W - 1 ? i + 1 : i] - hgt[px > 0 ? i - 1 : i]) * 0.5, hy = (hgt[py < H - 1 ? i + W : i] - hgt[py > 0 ? i - W : i]) * 0.5;
      const il = 1 / Math.sqrt(hx * hx + hy * hy + 1), nx = -hx * il, ny = -hy * il, nz = il;
      const lam = Math.max(0, nx * Lx + ny * Ly + nz * Lz), t = Math.min(1, lam / 0.555), k = amb + (1 - amb) * lam / 0.555;
      const sp = spec ? Math.pow(Math.max(0, nx * Hx + ny * Hy + nz * Hz), gloss) * spec * 255 : 0;
      const rm = rim ? Math.pow(Math.max(0, nx * 0.707 + ny * 0.707), 1.4) * (1 - nz) * rim * 2.2 : 0;
      d[j] = Math.min(255, d[j] * k * (0.93 + 0.07 * t) + sp + rc[0] * rm);
      d[j + 1] = Math.min(255, d[j + 1] * k * (0.97 + 0.03 * t) + sp + rc[1] * rm);
      d[j + 2] = Math.min(255, d[j + 2] * k * (1.12 - 0.12 * t) + sp + rc[2] * rm);
    }
    x.putImageData(img, 0, 0);
    g.drawImage(c, box[0], box[1], box[2], box[3]);
  }
  // 立体の部品。shape(ctx) がパス、b = [x, y, 幅, 高さ]、base が色
  // o は puff() と同じ。ほかに paint(x)（もよう）、bump(x)（でこぼこ）、inner(g)（光のあとに重ねる絵）、lw（ふちの太さ）
  function solid(g, shape, b, base, o) {
    o = o || {};
    const box = [b[0] - 4, b[1] - 4, b[2] + 8, b[3] + 8];
    puff(g, box, (x) => { shape(x); x.fillStyle = base; x.fill(); if (o.paint) { x.save(); shape(x); x.clip(); o.paint(x); x.restore(); } }, o, o.bump ? (x) => { x.save(); shape(x); x.clip(); o.bump(x); x.restore(); } : null);
    if (o.inner) { g.save(); shape(g); g.clip(); o.inner(g); g.restore(); }
    if (o.lw !== 0) { shape(g); line(g, o.lw || 2.2, o.out); }
  }
  function bb(p, pad) { let x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (const q of p) { x0 = Math.min(x0, q[0]); y0 = Math.min(y0, q[1]); x1 = Math.max(x1, q[0]); y1 = Math.max(y1, q[1]); } pad = pad || 0; return [x0 - pad, y0 - pad, x1 - x0 + pad * 2, y1 - y0 + pad * 2]; }
  function ebox(x, y, rx, ry) { const r = Math.max(rx, ry); return [x - r, y - r, r * 2, r * 2]; }
  // 丸い部品（手・足など）
  function ball(g, x, y, rx, ry, rot, base, o) { solid(g, (c) => ell(c, x, y, rx, ry, rot), ebox(x, y, rx, ry), base, Object.assign({ round: Math.min(rx, ry) * 0.9, depth: 1.3, lw: 2 }, o || {})); }
  // やわらかい影（黒い点を 1 枚だけ作って、のばして使う）
  function shad(ctx, x, y, rx, ry, a) {
    const k = U.cache('friends:shadow', [-32, -32, 64, 64], (g) => { g.beginPath(); g.arc(0, 0, 32, 0, TAU); g.fillStyle = rad(g, 0, 0, 0, 0, 0, 32, [0, 'rgba(4,6,20,1)', 0.55, 'rgba(4,6,20,0.6)', 1, 'rgba(4,6,20,0)']); g.fill(); }, 2);
    if (a <= 0 || rx <= 0 || ry <= 0) return;
    const ga = ctx.globalAlpha; ctx.globalAlpha = ga * Math.min(1, a); ctx.drawImage(k.canvas, x - rx, y - ry, rx * 2, ry * 2); ctx.globalAlpha = ga;
  }

  // とっておく絵の中で使う、小さな落ち影
  function shadGrad(g, x, y, rx, ry, a) { g.save(); g.translate(x, y); g.scale(1, ry / rx); g.beginPath(); g.arc(0, 0, rx, 0, TAU); g.fillStyle = rad(g, 0, 0, 0, 0, 0, rx, [0, 'rgba(4,6,20,' + a + ')', 0.6, 'rgba(4,6,20,' + a * 0.5 + ')', 1, 'rgba(4,6,20,0)']); g.fill(); g.restore(); }

  // まばたき（0 = 開いている、1 = 閉じている）。時刻と seed だけで決まる
  function blink(t, seed) {
    const P = 3.3, c = t / P + U.rand(seed * 7 + 3), k = Math.floor(c), ph = (c - k) * P;
    const st = 0.5 + U.rand(seed * 131 + k * 17 + 5) * (P - 1.2);
    let d = ph - st;
    if (d > 0.3 && U.rand(k * 29 + seed) > 0.72) d -= 0.3;      // ときどき 2 回つづけて
    return d < 0 || d > 0.2 ? 0 : sin(Math.PI * d / 0.2);
  }

  // 白目（動かないので、体の絵にいっしょに描きこんでおく）
  function eyeBase(g, x, y, r) {
    ell(g, x + r * 0.07, y + r * 0.12, r * 1.13, r * 1.13); fill(g, 'rgba(12,12,44,0.26)');
    ell(g, x, y, r, r); fill(g, rad(g, x - r * 0.25, y - r * 0.3, r * 0.1, x, y, r * 1.05, [0, '#FFFFFF', 0.68, '#F2F5FB', 1, '#B4BFD8']));
    g.save(); ell(g, x, y, r, r); g.clip(); g.fillStyle = lin(g, 0, y - r, 0, y + r * 0.2, [0, 'rgba(22,26,76,0.5)', 1, 'rgba(22,26,76,0)']); g.fillRect(x - r, y - r, r * 2, r * 1.2); g.restore();
    ell(g, x, y, r, r); line(g, Math.max(1.5, r * 0.15));
  }
  // ほおの赤み（これも体の絵に描きこむ）
  function blushG(g, x, y, r, a) { g.save(); g.translate(x, y); g.scale(1, 0.62); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = rad(g, 0, 0, 0, 0, 0, r, [0, 'rgba(255,112,146,' + (a || 0.62) + ')', 1, 'rgba(255,112,146,0)']); g.fill(); g.restore(); }
  // 目の動く部分（ひとみ・まぶた）。白目は eyeBase() で体の絵に描いてある
  // o = { iris, lx, ly（-1〜1 の視線）, blink, lid（まぶたの色）, smile（下まぶた 0〜1）, happy, ir（ひとみの大きさ） }
  function eye(ctx, x, y, r, o) {
    o = o || {};
    const iris = o.iris || '#2F4FA8', ir = r * (o.ir || 0.64), bl = clamp(o.blink || 0, 0, 1), hp = o.happy || 0, lid = o.lid || '#8088A0';
    const ball = U.cache('friends:eyeI:' + ir.toFixed(2) + iris, [-ir - 1, -ir - 1, ir * 2 + 2, ir * 2 + 2], (g) => {
      ell(g, 0, 0, ir, ir); fill(g, rad(g, 0, ir * 0.4, ir * 0.08, 0, 0, ir, [0, U.shade(iris, 0.62), 0.5, iris, 0.86, U.shade(iris, -0.5), 1, U.shade(iris, -0.8)]));
      g.beginPath();
      for (let i = 0; i < 14; i++) { const a = i / 14 * TAU + 0.26; g.moveTo(cos(a) * ir * 0.5, sin(a) * ir * 0.5); g.lineTo(cos(a) * ir * 0.88, sin(a) * ir * 0.88); }
      line(g, Math.max(0.5, r * 0.045), 'rgba(255,255,255,0.22)');
      ell(g, 0, 0, ir * 0.52, ir * 0.52); fill(g, '#080A14');
      ell(g, 0, ir * 0.1, ir * 0.52, ir * 0.52); line(g, ir * 0.07, 'rgba(255,255,255,0.12)');
      ell(g, -ir * 0.36, -ir * 0.4, ir * 0.3, ir * 0.3); fill(g, '#FFFFFF');
      ell(g, ir * 0.4, ir * 0.42, ir * 0.14, ir * 0.14); fill(g, 'rgba(255,255,255,0.85)');
    }, SC);
    const ix = (o.lx || 0) * (r - ir) * 0.95, iy = (o.ly || 0) * (r - ir * 0.8) * 0.95;
    ctx.translate(x + ix, y + iy); U.blit(ctx, ball);
    if (hp > 0.05) { ctx.beginPath(); star4p(ctx, ir * 0.34, -ir * 0.3, ir * 0.44 * hp); star4p(ctx, -ir * 0.3, ir * 0.42, ir * 0.24 * hp); fill(ctx, 'rgba(255,255,255,0.95)'); }
    ctx.translate(-ix, -iy);
    ctx.fillStyle = 'rgba(22,26,76,0.16)'; ctx.beginPath(); ctx.arc(0, 0, r, Math.PI * 1.08, Math.PI * 1.92); ctx.closePath(); ctx.fill();
    // まぶたは、目の円からはみ出さない形にして描く（切りぬきを使わない）
    if (bl > 0.02) {
      const ye = lerp(-r, r * 0.7, bl), yc = lerp(-r, r * 1.4, bl), xe = Math.sqrt(Math.max(0, r * r - ye * ye)), ph = Math.asin(ye / r);
      ctx.beginPath(); ctx.arc(0, 0, r, Math.PI - ph, TAU + ph); ctx.quadraticCurveTo(0, yc, -xe, ye); ctx.closePath(); fill(ctx, lid);
      ctx.beginPath(); ctx.moveTo(-xe, ye); ctx.quadraticCurveTo(0, yc, xe, ye); line(ctx, Math.max(1.2, r * 0.13));
    }
    const sm = clamp(o.smile || 0, 0, 1);
    if (sm > 0.02) {
      const ye = lerp(r, r * 0.86, sm), yc = lerp(r, r * 0.34, sm), xe = Math.sqrt(Math.max(0, r * r - ye * ye)), ph = Math.asin(ye / r);
      ctx.beginPath(); ctx.arc(0, 0, r, ph, Math.PI - ph); ctx.quadraticCurveTo(0, yc, xe, ye); ctx.closePath(); fill(ctx, lid);
      ctx.beginPath(); ctx.moveTo(-xe, ye); ctx.quadraticCurveTo(0, yc, xe, ye); line(ctx, Math.max(1, r * 0.1));
    }
    if (bl > 0.02 || sm > 0.02) { ell(ctx, 0, 0, r, r); line(ctx, Math.max(1.5, r * 0.15)); }
    ctx.translate(-x, -y);
  }
  function star4p(ctx, x, y, r) { ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r); }
  function star4(ctx, x, y, r, a) { if (!(r > 0.2)) return; ctx.beginPath(); star4p(ctx, x, y, r); fill(ctx, 'rgba(255,255,255,' + (a === undefined ? 1 : a) + ')'); }
  function blush(ctx, x, y, r, a) { dot(ctx, '255,112,146', x, y, r * 1.15, (a || 0.62) * 1.25, r * 0.72, 'source-over'); }
  // 口。open = 0 でほほえみ、1 で大きくあく
  function mouth(ctx, x, y, w, open, lw) {
    if (open < 0.12) { ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.quadraticCurveTo(x, y + w * 0.5, x + w / 2, y); line(ctx, lw || 2); return; }
    const h = w * 0.6 * open;
    ctx.beginPath(); ctx.moveTo(x - w / 2, y); ctx.quadraticCurveTo(x, y + h * 2.2, x + w / 2, y); ctx.quadraticCurveTo(x, y + h * 0.3, x - w / 2, y); ctx.closePath();
    fill(ctx, '#3A1322'); line(ctx, lw || 1.8);
    ell(ctx, x, y + h * 0.8, w * 0.2, h * 0.22); fill(ctx, '#FF8298');
  }
  // うねる触手。今のパスに 1 本ぶんの形を足す（色ごとにまとめて、tfill() で 1 回で塗る）
  // (x0, y0) から下へ len のびる。向きを変えたいときは、先に ctx を回す
  function tent(ctx, x0, y0, len, w0, t, ph, amp, o) {
    o = o || {};
    const n = 5, sp = o.sp || 1.7, wl = o.wl || 3.4, tp = o.taper === undefined ? 0.78 : o.taper, dr = o.drift || 0;
    const X = TX, Y = TY;
    for (let i = 0; i <= n; i++) { const k = i / n; X[i] = x0 + sin(t * sp - k * wl + ph) * amp * (0.12 + k) + dr * k * k; Y[i] = y0 + k * len; }
    for (let i = 0; i <= n; i++) {
      const a = Math.max(0, i - 1), b = Math.min(n, i + 1), dx = X[b] - X[a], dy = Y[b] - Y[a], L = Math.hypot(dx, dy) || 1, w = w0 / 2 * (1 - (i / n) * tp);
      LX[i] = X[i] - dy / L * w; LY[i] = Y[i] + dx / L * w; RX[i] = X[i] + dy / L * w; RY[i] = Y[i] - dx / L * w;
    }
    ctx.moveTo(LX[0], LY[0]);
    for (let i = 1; i < n; i++) ctx.quadraticCurveTo(LX[i], LY[i], (LX[i] + LX[i + 1]) / 2, (LY[i] + LY[i + 1]) / 2);
    ctx.quadraticCurveTo(LX[n], LY[n], X[n], Y[n] + w0 * 0.25); ctx.quadraticCurveTo(RX[n], RY[n], (RX[n] + RX[n - 1]) / 2, (RY[n] + RY[n - 1]) / 2);
    for (let i = n - 1; i >= 1; i--) ctx.quadraticCurveTo(RX[i], RY[i], (RX[i] + RX[i - 1]) / 2, (RY[i] + RY[i - 1]) / 2);
    ctx.lineTo(RX[0], RY[0]); ctx.closePath();
  }
  const TX = new Float32Array(8), TY = new Float32Array(8), LX = new Float32Array(8), LY = new Float32Array(8), RX = new Float32Array(8), RY = new Float32Array(8);
  function tfill(ctx, col, lw) { ctx.fillStyle = col; ctx.fill(); ctx.lineWidth = lw || 1.8; ctx.strokeStyle = OUT; ctx.lineJoin = 'bevel'; ctx.stroke(); }
  // 宇宙人に共通の動き
  function life(o) {
    const t = o.t || 0, seed = o.seed || 0, near = clamp(o.near || 0, 0, 1), happy = clamp(o.happy || 0, 0, 1);
    const ix = sin(t * 0.53 + seed * 1.7) * 0.55, iy = 0.1 + sin(t * 0.37 + seed) * 0.28;
    const px = o.dx === undefined ? 0 : clamp(o.dx, -1, 1), py = o.dy === undefined ? 0.75 : clamp(o.dy, -1, 1);
    return { t, seed, near, happy, bl: blink(t, seed), lx: lerp(ix, px, near), ly: lerp(iy, py, near), br: sin(t * 2.2 + seed * 2), hop: abs(sin(t * 5.2 + seed)) * happy, wave: sin(t * 9) * near };
  }
  // うれしいときに、まわりできらめく星
  function joy(ctx, a, x, y, r, rgb) {
    if (a.happy < 0.05) return;
    ctx.beginPath();
    for (let i = 0; i < 5; i++) {
      const k = (a.t * 0.55 + i / 5 + U.rand(a.seed * 3 + i) * 0.3) % 1, an = -2.6 + i * 0.52 + sin(i * 7.1) * 0.2, d = r * (0.72 + 0.34 * k), s = sin(Math.PI * k) * a.happy;
      star4p(ctx, x + cos(an) * d, y + sin(an) * d * 0.9, (3.5 + (i % 2) * 3.5) * s);
    }
    ctx.fillStyle = '#FFFFFF'; ctx.fill(); line(ctx, 0.7, 'rgba(' + rgb + ',0.9)');
  }
  // 足もとを軸にした呼吸（のびちぢみ）
  function breathe(ctx, a, footY, k) {
    k = k || 0.02;
    ctx.translate(0, footY); ctx.scale(1 + k * a.br - a.hop * 0.03, 1 - k * a.br + a.near * 0.03 + a.hop * 0.05); ctx.translate(0, -footY);
  }

  // ================================================================ 宇宙人
  // ---------------------------------------------------------------- 水星：モル（ヒカゲ族）。クレーターのある岩の体、頭には氷の結晶
  S.register('alien', 'mercury', function (ctx, o) {
    const a = life(o), t = a.t, ROCK = '#8F9BBD', DK = '#5F6A8C';
    const mat = { grain: 0.42, spec: 0.3, gloss: 14, rimRgb: '160,206,255' };
    if (!o.icon) shad(ctx, 11, 46, 54 - a.hop * 8, 13 - a.hop * 2, 0.62);
    ctx.translate(0, -a.hop * 8);
    breathe(ctx, a, 43);
    const pulse = 0.5 + 0.5 * sin(t * 2.4 + a.seed);
    const body = [[-42, 9], [-38, -15], [-20, -31], [0, -34], [20, -31], [38, -15], [42, 9], [36, 30], [15, 40], [-15, 40], [-36, 30]];
    layer(ctx, 'mol:body', [-66, -76, 132, 128], (g) => {
      // 岩のとげ（まん中の稜線で 2 つの面に見せる）
      const shard = (bx, by, tx, ty, w) => {
        const dx = tx - bx, dy = ty - by, L = Math.hypot(dx, dy), nx = -dy / L * w, ny = dx / L * w, P = [[bx + nx, by + ny], [tx, ty], [bx - nx, by - ny]];
        solid(g, (c) => poly(c, P), bb(P), DK, Object.assign({}, mat, { round: 3, depth: 0.9, bumpH: 4, lw: 2, bump(x) { poly(x, [[bx, by], [tx, ty]], true); line(x, w * 0.5, '#FFFFFF'); }, inner(c) { poly(c, [[bx, by], [tx, ty]], true); line(c, 0.8, 'rgba(230,240,255,0.5)'); } }));
      };
      shard(-27, -18, -44, -46, 10); shard(27, -18, 44, -46, 10); shard(-36, 2, -62, -9, 10); shard(36, 2, 62, -9, 10); shard(-35, 22, -57, 31, 8); shard(35, 22, 57, 31, 8);
      ball(g, -16, 41, 12.5, 6.8, 0, DK, mat); ball(g, 16, 41, 12.5, 6.8, 0, DK, mat);
      // 氷の結晶
      poly(g, [[0, -71], [-7.5, -60], [-6, -40], [0, -33], [0, -52]]); fill(g, lin(g, -7, -70, 0, -36, [0, '#FFFFFF', 0.45, '#D6F2FF', 1, '#8FCFF2']));
      poly(g, [[0, -71], [7.5, -60], [6, -40], [0, -33], [0, -52]]); fill(g, lin(g, 7, -70, 0, -36, [0, '#B4E2FF', 1, '#4E97D2']));
      poly(g, [[0, -71], [-7.5, -60], [0, -52], [7.5, -60]]); fill(g, 'rgba(255,255,255,0.55)');
      poly(g, [[-7.5, -60], [0, -52], [7.5, -60]], true); line(g, 0.9, 'rgba(255,255,255,0.85)');
      poly(g, [[0, -52], [0, -34]], true); line(g, 0.9, 'rgba(255,255,255,0.6)');
      poly(g, [[0, -71], [-7.5, -60], [-6, -40], [0, -33], [6, -40], [7.5, -60]]); line(g, 1.8);
      poly(g, [[-4, -58], [-3.2, -44]], true); line(g, 1.3, 'rgba(255,255,255,0.95)');
      // 体
      solid(g, (c) => blob(c, body), [-42, -34, 84, 75], ROCK, Object.assign({}, mat, {
        round: 27, depth: 1.25, rim: 0.8, bumpH: 1.6,
        paint(x) {
          ell(x, 0, 24, 25, 16); fill(x, rad(x, 0, 22, 2, 0, 24, 25, [0, 'rgba(226,232,252,0.75)', 1, 'rgba(226,232,252,0)']));
          x.fillStyle = lin(x, 0, -34, 0, 40, [0, 'rgba(190,200,230,0.25)', 0.5, 'rgba(0,0,0,0)', 1, 'rgba(70,74,130,0.35)']); x.fillRect(-44, -36, 88, 80);
          for (let i = 0; i < 26; i++) { const px = -38 + U.rand(i * 3 + 1) * 76, py = -30 + U.rand(i * 5 + 2) * 66; ell(x, px, py, 1 + U.rand(i) * 2.2, 0.8 + U.rand(i + 9) * 1.4); fill(x, i % 2 ? 'rgba(255,255,255,0.14)' : 'rgba(40,46,90,0.16)'); }
        },
        bump(x) {
          // 岩の面
          poly(x, [[-42, -6], [-27, -29], [-8, -21], [-21, 2]]); fill(x, 'rgba(255,255,255,0.3)');
          poly(x, [[10, -33], [35, -20], [27, -2], [8, -15]]); fill(x, 'rgba(255,255,255,0.22)');
          poly(x, [[22, 8], [43, 4], [37, 30], [20, 35]]); fill(x, 'rgba(0,0,0,0.25)');
          // 小さなクレーター
          for (const q of [[-27, -17, 5.5], [29, 18, 6.5], [9, -26, 3.6], [-30, 26, 4], [34, -6, 3]]) { ell(x, q[0], q[1], q[2], q[2] * 0.85); fill(x, 'rgba(0,0,0,0.85)'); ell(x, q[0], q[1], q[2] * 1.15, q[2]); line(x, 1.5, 'rgba(255,255,255,0.8)'); }
          // ひび
          x.beginPath(); x.moveTo(-35, 16); x.lineTo(-28, 22); x.lineTo(-30, 30); x.moveTo(-28, 22); x.lineTo(-22, 24); x.moveTo(21, -27); x.lineTo(24, -19); x.lineTo(21, -14); x.moveTo(-6, -32); x.lineTo(-3, -25); x.lineTo(-7, -21);
          line(x, 1.3, '#000000');
        }
      }));
      eyeBase(g, -16, -6, 12.5); eyeBase(g, 16, -6, 12.5); blushG(g, -29, 9, 9); blushG(g, 29, 9, 9);
    });
    dot(ctx, '150,222,255', 0, -54, 24 + pulse * 6, 0.3 + 0.3 * pulse + a.happy * 0.3);
    const tw = ((t * 0.5 + a.seed * 0.37) % 1); star4(ctx, 3.5, -62 + tw * 16, 4.5 * sin(Math.PI * tw), 0.95);
    // 手（近づくと右手をふる）
    const hand = (key, sx) => layer(ctx, key, [-13, -8, 26, 36], (g) => {
      for (let i = -1; i <= 1; i++) { const cx = sx * 2 + i * 4.6; poly(g, [[cx - 2.4, 12], [cx, 20.5], [cx + 2.4, 12]]); fill(g, lin(g, 0, 12, 0, 20, [0, '#FFFFFF', 1, '#C9D4EC'])); line(g, 1.2); }
      ball(g, sx * 2, 5, 8.6, 10, -sx * 0.3, ROCK, Object.assign({}, mat, { rim: 0.8 }));
    });
    ctx.save(); ctx.translate(-41, 14); ctx.rotate(0.1 + sin(t * 1.9) * 0.06 + a.hop * 0.5); hand('mol:handL', -1); ctx.restore();
    ctx.save(); ctx.translate(41, 14); ctx.rotate(-a.near * 1.9 + a.wave * 0.32 - a.hop * 0.6 - 0.1 - sin(t * 1.9) * 0.06); hand('mol:handR', 1); ctx.restore();
    // 顔
    const lid = '#7F8BAE', sm = a.happy * 0.9, E = { iris: '#3F6FDC', lx: a.lx, ly: a.ly, blink: a.bl, lid, happy: a.happy, smile: sm };
    eye(ctx, -16, -6, 12.5, E); eye(ctx, 16, -6, 12.5, E);
    const open = Math.max(a.happy, a.near * 0.6);
    if (open < 0.12) { ctx.beginPath(); ctx.moveTo(-7, 9); ctx.quadraticCurveTo(-3.5, 14, 0, 9.5); ctx.quadraticCurveTo(3.5, 14, 7, 9); line(ctx, 2); } else mouth(ctx, 0, 9, 14, open);
    for (const sx of [-1, 1]) { poly(ctx, [[sx * 5.8, 10.6], [sx * 4.2, 15.6], [sx * 2.6, 11.4]]); fill(ctx, '#FFFFFF'); line(ctx, 1); }
    joy(ctx, a, 0, -4, 50, '190,230,255');
  });

  // ---------------------------------------------------------------- 金星：ボルカ（ネツ族）。とけた溶岩の体と、ひとつ目
  S.register('alien', 'venus', function (ctx, o) {
    const a = life(o), t = a.t, pulse = 0.5 + 0.5 * sin(t * 2.1 + a.seed), LAVA = '#F28A3A';
    const mat = { spec: 0.75, gloss: 46, rimRgb: '255,226,120', rim: 0.9, amb: 0.5 };
    if (!o.icon) shad(ctx, 10, 46, 46 - a.hop * 8, 11.5, 0.6);
    dot(ctx, '255,140,40', 0, 34, 58, 0.3 + pulse * 0.12);
    ctx.translate(0, -a.hop * 8);
    breathe(ctx, a, 43, 0.025);
    // 頭の炎
    const fl = (ph, h, w, x) => { const k = sin(t * 7 + ph) * 3, k2 = sin(t * 11 + ph * 2) * 2; ctx.beginPath(); ctx.moveTo(x - w, -43); ctx.bezierCurveTo(x - w * 1.3 + k2, -43 - h * 0.45, x - w * 0.2 + k, -43 - h * 0.6, x + k, -43 - h); ctx.bezierCurveTo(x + w * 0.5 + k, -43 - h * 0.6, x + w * 1.3 + k2, -43 - h * 0.4, x + w, -43); ctx.closePath(); };
    dot(ctx, '255,190,70', 0, -56, 26, 0.5 + pulse * 0.2);
    fl(0, 26 + pulse * 3, 8.5, 1); fill(ctx, lin(ctx, 0, -72, 0, -43, [0, '#FF5A1E', 0.5, '#FF9A2E', 1, '#FFC24A'])); line(ctx, 1.8);
    fl(2, 17, 5.6, 0.5); fill(ctx, lin(ctx, 0, -62, 0, -43, [0, '#FFE98A', 1, '#FFF8D0']));
    const arm = (key, sx) => layer(ctx, key, [-20, -8, 40, 28], (g) => solid(g, (c) => blob(c, [[0, -3], [sx * 13, 2], [sx * 15.5, 12], [sx * 6, 14.5], [-sx * 2, 6]]), [sx > 0 ? -2 : -15.5, -3, 17.5, 17.5], LAVA, Object.assign({}, mat, { round: 6, lw: 2, paint(x) { ell(x, sx * 11, 9, 6, 6); fill(x, 'rgba(120,36,14,0.6)'); } })));
    ctx.save(); ctx.translate(-33, 16); ctx.rotate(0.1 + sin(t * 2) * 0.07 + a.hop * 0.5); arm('volka:armL', -1); ctx.restore();
    ctx.save(); ctx.translate(33, 16); ctx.rotate(-a.near * 1.35 + a.wave * 0.3 - a.hop * 0.7 - sin(t * 2) * 0.07); arm('volka:armR', 1); ctx.restore();
    // 体（しずく形）。冷えて固まった黒い板のあいだから、溶岩が光る
    const body = [[0, -48], [15, -30], [30, -6], [36.5, 16], [28, 34], [10, 41], [-10, 41], [-28, 34], [-36.5, 16], [-30, -6], [-15, -30]];
    const plates = [[[-33, -1], [-24, -21], [-11, -33], [-14, -14], [-23, 4]], [[12, -35], [26, -16], [33, 5], [22, -3], [14, -18]], [[-36, 15], [-23, 12], [-18, 28], [-28, 36]], [[21, 12], [36, 15], [30, 35], [18, 30]], [[-9, 28], [9, 28], [12, 41], [-12, 41]], [[-5, -40], [5, -40], [8, -27], [-8, -27]]];
    const cracks = [[[-24, 6], [-17, 14], [-20, 30], [-12, 38]], [[22, 4], [16, 12], [19, 28], [12, 38]], [[-12, -32], [-15, -16], [-24, -6]], [[12, -34], [14, -20], [23, -8]], [[-17, 14], [-8, 26]], [[16, 12], [8, 26]], [[-8, 26], [8, 26]], [[-8, -27], [-15, -16]], [[8, -27], [14, -20]]];
    const crackPath = (c) => { c.beginPath(); for (const q of cracks) { c.moveTo(q[0][0], q[0][1]); for (let i = 1; i < q.length; i++) c.lineTo(q[i][0], q[i][1]); } };
    layer(ctx, 'volka:body', [-42, -54, 84, 106], (g) => {
      ball(g, -14, 41, 11.5, 6.4, 0, '#B8401A', mat); ball(g, 14, 41, 11.5, 6.4, 0, '#B8401A', mat);
      solid(g, (c) => blob(c, body), [-36.5, -48, 73, 89], LAVA, Object.assign({}, mat, {
        round: 24, depth: 1.3, bumpH: 2.2,
        paint(x) {
          x.fillStyle = rad(x, 0, 20, 4, 0, 12, 50, [0, '#FFE680', 0.4, '#FFAE40', 1, '#E8622A']); x.fillRect(-40, -50, 80, 96);
          for (const p of plates) { blob(x, p, 0.7); fill(x, 'rgba(84,30,18,0.82)'); blob(x, p, 0.7); line(x, 1.2, 'rgba(255,170,70,0.6)'); }
        },
        bump(x) { for (const p of plates) { blob(x, p, 0.7); fill(x, 'rgba(255,255,255,0.55)'); } crackPath(x); line(x, 2.2, 'rgba(0,0,0,0.9)'); },
        inner(c) { crackPath(c); line(c, 5, 'rgba(255,120,30,0.35)'); crackPath(c); line(c, 1.9, 'rgba(255,238,160,0.95)'); }
      }));
      eyeBase(g, 0, -6, 17.5);
    });
    // ひびの光が脈うつ
    const hot = U.cache('friends:volka:hot', [-42, -54, 84, 100], (g) => { blob(g, body); g.clip(); crackPath(g); line(g, 7, 'rgba(255,110,20,0.5)'); crackPath(g); line(g, 2.6, 'rgba(255,240,170,0.9)'); g.fillStyle = rad(g, 0, 24, 2, 0, 22, 30, [0, 'rgba(255,220,120,0.5)', 1, 'rgba(255,200,90,0)']); g.fillRect(-40, -10, 80, 56); g.globalCompositeOperation = 'destination-out'; ell(g, 0, -6, 19, 19); fill(g, '#000000'); }, SC);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = 0.12 + pulse * 0.4 + a.happy * 0.1; U.blit(ctx, hot); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
    // のぼっていく泡
    for (let i = 0; i < 5; i++) { const k = ((t * (0.22 + i * 0.05) + U.rand(i * 9 + a.seed)) % 1), x = -18 + U.rand(i * 4 + 1) * 36 + sin(t * 2 + i) * 2, y = 36 - k * 30, r = (1.4 + U.rand(i) * 2) * sin(Math.PI * k); ell(ctx, x, y, r, r); fill(ctx, 'rgba(255,248,200,0.8)'); }
    // ひとつ目
    eye(ctx, 0, -6, 17.5, { iris: '#D8342A', lx: a.lx, ly: a.ly, blink: a.bl, lid: '#C2521F', happy: a.happy, smile: a.happy * 0.8, ir: 0.6 });
    mouth(ctx, 0, 18.5, 14, Math.max(a.happy, a.near * 0.6));
    // 火の粉
    for (let i = 0; i < 5; i++) { const k = ((t * (0.3 + i * 0.07) + U.rand(i * 13 + a.seed * 3)) % 1), x = -28 + U.rand(i * 7 + 2) * 56 + sin(t * 1.5 + i * 2) * 5, y = -22 - k * 44, s = 3 * sin(Math.PI * k); dot(ctx, '255,200,90', x, y, s * 2.2, 0.95); }
    joy(ctx, a, 0, -4, 48, '255,220,140');
  });

  // ---------------------------------------------------------------- 地球：ピポ（観光客）。3 つの目、カメラと地図
  S.register('alien', 'earth', function (ctx, o) {
    const a = life(o), t = a.t, BODY = '#B58CF4', DK = '#8658D8';
    const mat = { spec: 0.8, gloss: 52, rimRgb: '255,196,255', rim: 0.85, amb: 0.5 };
    if (!o.icon) shad(ctx, 10, 46, 46 - a.hop * 8, 11.5, 0.55);
    ctx.translate(0, -a.hop * 9);
    breathe(ctx, a, 43);
    // 触角
    const tip = U.cache('friends:pipo:tip', [-8, -8, 16, 16], (g) => ball(g, 0, 0, 5.8, 5.8, 0, '#FFD44E', { spec: 0.9, gloss: 40, rimRgb: '255,255,210', lw: 1.8 }), SC);
    for (const s of [-1, 1]) {
      const sw = sin(t * 2.3 + s) * 3 + a.wave * 2 + a.hop * s * 3, bx = s * 11, tx = s * 21 + sw, ty = -63 + abs(sw) * 0.4;
      ctx.beginPath(); ctx.moveTo(bx, -36); ctx.quadraticCurveTo(bx + s * 2, -54, tx, ty); line(ctx, 5.6);
      ctx.beginPath(); ctx.moveTo(bx, -36); ctx.quadraticCurveTo(bx + s * 2, -54, tx, ty); line(ctx, 2.8, DK);
      ctx.beginPath(); ctx.moveTo(bx - 0.8, -36); ctx.quadraticCurveTo(bx + s * 2 - 0.8, -54, tx - 0.8, ty); line(ctx, 0.9, 'rgba(240,220,255,0.7)');
      dot(ctx, '255,226,110', tx, ty, 12, 0.4 + 0.25 * sin(t * 3 + s));
      ctx.translate(tx, ty); U.blit(ctx, tip); ctx.translate(-tx, -ty);
    }
    // 左手と地図
    ctx.save(); ctx.translate(-30, 10); ctx.rotate(0.25 + sin(t * 1.6) * 0.05);
    layer(ctx, 'pipo:armL', [-34, -8, 42, 42], (g) => {
      solid(g, (c) => blob(c, [[2, -4], [-12, 4], [-17, 14], [-9, 17], [3, 6]]), [-17, -4, 20, 21], BODY, Object.assign({}, mat, { round: 6, lw: 2 }));
      g.translate(-16, 16); g.rotate(-0.5);
      shadGrad(g, 1.5, 2, 12, 9, 0.35);
      const paper = (c) => poly(c, [[-11, -8], [-3.6, -6.6], [3.6, -8], [11, -6.6], [11, 7.4], [3.6, 6], [-3.6, 7.4], [-11, 6]]);
      paper(g); fill(g, lin(g, -11, 0, 11, 0, [0, '#FFFDF2', 0.33, '#EDE4C6', 0.34, '#FFFDF2', 0.66, '#EDE4C6', 0.67, '#FFFDF2', 1, '#E8DFC0']));
      g.save(); paper(g); g.clip();
      ell(g, -5, -1, 4.5, 3.4); fill(g, '#9AD6A0'); ell(g, 5, 2, 5, 3); fill(g, '#9AD6A0'); ell(g, 8, -5, 3, 2); fill(g, '#A8DCF0');
      g.setLineDash([1.6, 1.4]); g.beginPath(); g.moveTo(-8, 3); g.quadraticCurveTo(-2, -6, 2, 0); g.quadraticCurveTo(5, 4, 7.5, -2); line(g, 1.1, '#E2574C'); g.setLineDash([]);
      g.beginPath(); g.moveTo(6, -3.5); g.lineTo(9, -0.5); g.moveTo(9, -3.5); g.lineTo(6, -0.5); line(g, 1.1, '#C8362E');
      g.restore(); paper(g); line(g, 1.4);
    });
    ctx.restore();
    // 体
    const body = [[0, -41], [20, -36], [33, -16], [35.5, 10], [28, 31], [10, 40], [-10, 40], [-28, 31], [-35.5, 10], [-33, -16], [-20, -36]];
    layer(ctx, 'pipo:body', [-42, -46, 84, 98], (g) => {
      ball(g, -13, 41, 11.5, 6.4, 0, DK, mat); ball(g, 13, 41, 11.5, 6.4, 0, DK, mat);
      solid(g, (c) => blob(c, body), [-35.5, -41, 71, 81], BODY, Object.assign({}, mat, {
        round: 25, depth: 1.3,
        paint(x) {
          ell(x, 0, 25, 24, 18); fill(x, rad(x, 0, 21, 2, 0, 25, 24, [0, 'rgba(246,234,255,0.9)', 0.7, 'rgba(236,216,255,0.5)', 1, 'rgba(236,216,255,0)']));
          x.fillStyle = lin(x, 0, 0, 0, 40, [0, 'rgba(255,120,220,0)', 1, 'rgba(255,120,220,0.3)']); x.fillRect(-40, 0, 80, 44);
          for (let i = 0; i < 9; i++) { const px = -26 + U.rand(i * 3 + 4) * 52, py = -37 + U.rand(i * 7 + 1) * 12; ell(x, px, py, 2.6 - U.rand(i) * 1.2, 1.8); fill(x, 'rgba(110,60,200,0.4)'); }
        },
        inner(c) {
          // ストラップ
          for (const s of [-1, 1]) { c.beginPath(); c.moveTo(s * 25, -6); c.quadraticCurveTo(s * 15, 12, s * 9, 20); line(c, 4.4); c.beginPath(); c.moveTo(s * 25, -6); c.quadraticCurveTo(s * 15, 12, s * 9, 20); line(c, 2.4, '#F4C24A'); c.beginPath(); c.moveTo(s * 25 - 0.7, -6); c.quadraticCurveTo(s * 15 - 0.7, 12, s * 9 - 0.7, 20); line(c, 0.7, 'rgba(255,246,200,0.8)'); }
        }
      }));
      eyeBase(g, 0, -27, 9.5); eyeBase(g, -15.5, -12, 10.5); eyeBase(g, 15.5, -12, 10.5); blushG(g, -26, 2, 8); blushG(g, 26, 2, 8);
      // カメラ
      g.translate(0, 25);
      shadGrad(g, 2, 7, 16, 5, 0.4);
      solid(g, (c) => rrect(c, -6.5, -13, 10, 5, 1.2), [-6.5, -13, 10, 5], '#D0D5E0', { round: 1.5, spec: 0.8, lw: 1.5 });
      solid(g, (c) => rrect(c, -13.5, -9.5, 27, 18, 3.4), [-13.5, -9.5, 27, 18], '#2E3446', { round: 3, depth: 1.2, spec: 0.5, gloss: 24, lw: 1.9, grain: 0.3, paint(x) { x.fillStyle = '#D5DAE6'; x.fillRect(-14, -10, 28, 4.4); x.fillStyle = '#B84A3A'; x.fillRect(-13.5, -5.6, 27, 0.9); }, bump(x) { x.fillStyle = 'rgba(255,255,255,0.6)'; x.fillRect(-13, -9, 6, 17); } });
      solid(g, (c) => ell(c, 1.5, 0.6, 7.6, 7.6), [-6.1, -7, 15.2, 15.2], '#A2ABBE', { round: 3, depth: 1.5, spec: 0.9, gloss: 30, lw: 1.5, bump(x) { ell(x, 1.5, 0.6, 6.3, 6.3); line(x, 0.8, '#000000'); } });
      ell(g, 1.5, 0.6, 5.1, 5.1); fill(g, rad(g, 0.2, -0.8, 0.4, 1.5, 0.6, 5.1, [0, '#A8E8FF', 0.4, '#3A86E0', 0.8, '#162E78', 1, '#080E2C'])); line(g, 1.1);
      ell(g, 1.5, 0.6, 2.2, 2.2); fill(g, 'rgba(6,10,36,0.75)');
      ell(g, -0.4, -1.3, 1.6, 1.6); fill(g, 'rgba(255,255,255,0.95)'); ell(g, 3.4, 2.6, 0.8, 0.8); fill(g, 'rgba(255,255,255,0.7)');
      rrect(g, 6.6, -4.6, 5, 3, 0.8); fill(g, '#F4F6FA'); line(g, 0.9);
      ell(g, -9.6, -7.3, 1.3, 1.3); fill(g, '#FF5A4A'); line(g, 0.7);
    });
    const cy = 25;
    ctx.translate(0, cy);
    // ときどきフラッシュ
    const fk = ((t / 5.5 + U.rand(a.seed + 2)) % 1) * 5.5, fa = fk < 0.3 ? sin(Math.PI * fk / 0.3) : 0;
    if (fa > 0.01) { dot(ctx, '255,255,255', 9, -3, 30 * fa, fa); star4(ctx, 9, -3, 17 * fa, fa); }
    ctx.translate(0, -cy);
    // 右手（近づくと大きくふる）
    ctx.save(); ctx.translate(31, 6); ctx.rotate(-0.5 - a.near * 0.75 + a.wave * 0.38 - a.hop * 0.4 + sin(t * 1.8) * 0.05);
    layer(ctx, 'pipo:armR', [-8, -22, 42, 40], (g) => solid(g, (c) => blob(c, [[-3, 5], [10, -3], [24, -16], [29, -8], [14, 6], [2, 12]]), [-3, -16, 32, 28], BODY, Object.assign({}, mat, { round: 6, lw: 2 })));
    ctx.restore();
    // 顔：3 つの目
    const E = { iris: '#2FA46C', lx: a.lx, ly: a.ly, lid: '#A47BE6', happy: a.happy, smile: a.happy * 0.9 };
    E.blink = blink(t + 0.11, a.seed + 9); eye(ctx, 0, -27, 9.5, E);
    E.blink = a.bl; eye(ctx, -15.5, -12, 10.5, E); eye(ctx, 15.5, -12, 10.5, E);
    mouth(ctx, 0, 2.5, 15, 0.35 + Math.max(a.happy, a.near) * 0.65);
    joy(ctx, a, 0, -6, 50, '255,210,255');
  });

  // ---------------------------------------------------------------- 火星：ルード（サビ族）。さびた鉄の体、ゴーグル、赤いマフラー
  S.register('alien', 'mars', function (ctx, o) {
    const a = life(o), t = a.t, RUST = '#DB8A3E', floaty = sin(t * 1.5 + a.seed) * 0.5 + 0.5;
    const mat = { grain: 0.5, spec: 0.42, gloss: 18, rimRgb: '255,206,160', rim: 0.75 };
    if (!o.icon) shad(ctx, 10, 46, 50 - floaty * 5 - a.hop * 8, 12 - floaty, 0.62 - floaty * 0.1);
    ctx.translate(0, -floaty * 3.5 - a.hop * 10);          // 重力が小さいので、ふわりと浮きぎみ
    breathe(ctx, a, 43);
    // マフラーのはし（風になびく）
    const sc = (y0, ph, len, w) => {
      const P = [], Q = [];
      for (let i = 0; i <= 8; i++) { const k = i / 8, x = 22 + k * len, y = y0 + sin(t * 4.2 - k * 4 + ph) * (2 + k * 6) + k * 5, hw = w * (1 - k * 0.2) / 2; P.push([x, y - hw]); Q.push([x + 1, y + hw]); }
      const sh = () => { ctx.beginPath(); ctx.moveTo(P[0][0], P[0][1]); for (const p of P) ctx.lineTo(p[0], p[1]); ctx.lineTo(P[8][0] + 3, (P[8][1] + Q[8][1]) / 2); for (let i = 8; i >= 0; i--) ctx.lineTo(Q[i][0], Q[i][1]); ctx.closePath(); };
      sh(); fill(ctx, lin(ctx, 22, 0, 22 + len, 0, [0, '#8E1C1E', 0.4, '#D83A30', 1, '#F26A58'])); line(ctx, 1.8);
      ctx.beginPath(); for (let i = 1; i <= 7; i++) { const m = [(P[i][0] + Q[i][0]) / 2, (P[i][1] * 2.4 + Q[i][1]) / 3.4]; if (i === 1) ctx.moveTo(m[0], m[1]); else ctx.lineTo(m[0], m[1]); } line(ctx, 1.3, 'rgba(255,196,176,0.6)');
      ctx.beginPath(); for (let i = 2; i <= 8; i += 2) { ctx.moveTo(P[i][0], P[i][1] + 1); ctx.lineTo(Q[i][0], Q[i][1] - 1); } line(ctx, 0.8, 'rgba(90,10,14,0.4)');
    };
    sc(10, 1.2, 34, 9); sc(6, 0, 40, 10);
    const body = [[0, -36], [24, -31], [39.5, -10], [40.5, 14], [31, 33], [12, 40], [-12, 40], [-31, 33], [-40.5, 14], [-39.5, -10], [-24, -31]];
    layer(ctx, 'rood:body', [-48, -42, 96, 92], (g) => {
      for (const x of [-21, -7, 7, 21]) ball(g, x, 41.5, 7.8, 5.8, 0, '#B96226', Object.assign({}, mat, { lw: 1.9 }));
      solid(g, (c) => blob(c, body), [-40.5, -36, 81, 76], RUST, Object.assign({}, mat, {
        round: 27, depth: 1.25, bumpH: 1.8,
        paint(x) {
          for (let i = 0; i < 16; i++) { const px = -36 + U.rand(i * 3 + 7) * 72, py = -32 + U.rand(i * 11 + 3) * 66, r = 4 + U.rand(i * 5) * 8; ell(x, px, py, r, r * 0.8); fill(x, rad(x, px, py, 0, px, py, r, [0, i % 3 ? 'rgba(146,58,20,0.42)' : 'rgba(255,192,112,0.4)', 1, 'rgba(146,58,20,0)'])); }
          x.fillStyle = lin(x, 0, 6, 0, 40, [0, 'rgba(120,44,16,0)', 1, 'rgba(120,44,16,0.4)']); x.fillRect(-42, 6, 84, 36);
          // おなかの鉄板
          for (let i = 0; i < 3; i++) { const y = 17 + i * 8; rrect(x, -24 + i * 3, y, 48 - i * 6, 7, 3); fill(x, '#B56A30'); }
        },
        bump(x) {
          for (let i = 0; i < 3; i++) { const y = 17 + i * 8; rrect(x, -24 + i * 3, y, 48 - i * 6, 7, 3); fill(x, 'rgba(255,255,255,0.75)'); rrect(x, -24 + i * 3, y, 48 - i * 6, 7, 3); line(x, 1, '#000000'); for (const s of [-1, 1]) { ell(x, s * (19 - i * 3), y + 3.5, 1.5, 1.5); fill(x, '#FFFFFF'); } }
          // 板のつぎ目とリベット
          x.beginPath(); x.moveTo(-30, -24); x.quadraticCurveTo(-38, -4, -34, 14); x.moveTo(30, -24); x.quadraticCurveTo(38, -4, 34, 14); line(x, 1.2, '#000000');
          for (let i = 0; i < 5; i++) for (const s of [-1, 1]) { ell(x, s * (33.5 + sin(i * 0.8) * 2), -18 + i * 7, 1.3, 1.3); fill(x, '#FFFFFF'); }
          x.beginPath(); x.moveTo(-14, 30); x.lineTo(-8, 26); x.moveTo(16, -30); x.lineTo(22, -27); line(x, 0.9, '#000000');
        },
        inner(c) { for (let i = 0; i < 3; i++) { const y = 17 + i * 8; rrect(c, -24 + i * 3, y, 48 - i * 6, 7, 3); line(c, 1.1, 'rgba(60,24,10,0.75)'); } }
      }));
      eyeBase(g, -14.5, -7, 11.5); eyeBase(g, 14.5, -7, 11.5); blushG(g, -28, 4, 8, 0.5); blushG(g, 28, 4, 8, 0.5);
      // マフラー（首まわり）
      const col = [[-30.5, 8], [-12, 15], [12, 15], [30.5, 8], [29.5, 17], [12, 25.5], [-12, 25.5], [-29.5, 17]];
      shadGrad(g, 0, 25, 28, 5, 0.3);
      solid(g, (c) => blob(c, col, 0.8), bb(col), '#D93A30', { round: 5, depth: 1.4, spec: 0.2, gloss: 10, rimRgb: '255,180,160', lw: 2, bumpH: 1.1, grain: 0.35, paint(x) { x.fillStyle = lin(x, -30, 0, 30, 0, [0, '#C22C28', 0.5, '#E84A3C', 1, '#B82626']); x.fillRect(-32, 6, 64, 22); }, bump(x) { x.beginPath(); for (let i = -4; i <= 4; i++) { x.moveTo(i * 7 + 1, 9); x.lineTo(i * 7 - 2, 26); } line(x, 1.6, 'rgba(0,0,0,0.7)'); } });
      const knot = [[17, 10], [27.5, 9], [29.5, 19], [20, 21.5]];
      solid(g, (c) => blob(c, knot, 0.8), bb(knot), '#B92A26', { round: 4, spec: 0.2, lw: 1.8, grain: 0.35 });
      // ゴーグル
      g.beginPath(); g.moveTo(-38, -16.5); g.quadraticCurveTo(0, -30, 38, -16.5); line(g, 8.6);
      g.beginPath(); g.moveTo(-38, -16.5); g.quadraticCurveTo(0, -30, 38, -16.5); line(g, 5.6, '#6B4226');
      g.beginPath(); g.moveTo(-37, -18.2); g.quadraticCurveTo(0, -31.6, 37, -18.2); line(g, 1, 'rgba(255,220,180,0.5)');
      g.setLineDash([1.5, 2.5]); g.beginPath(); g.moveTo(-37, -15); g.quadraticCurveTo(0, -28.4, 37, -15); line(g, 0.8, 'rgba(40,20,8,0.7)'); g.setLineDash([]);
      rrect(g, -3.5, -29, 7, 5, 1.5); fill(g, '#8A6A2A'); line(g, 1.3);
      for (const s of [-1, 1]) {
        const gx = s * 12, gy = -26;
        solid(g, (c) => ell(c, gx, gy, 10.8, 8.9, s * 0.12), ebox(gx, gy, 10.8, 8.9), '#D0A040', { round: 3, depth: 1.6, spec: 0.9, gloss: 26, rimRgb: '255,240,190', lw: 1.9, bump(x) { for (let i = 0; i < 8; i++) { const an = i / 8 * TAU; ell(x, gx + cos(an) * 9.2, gy + sin(an) * 7.4, 0.8, 0.8); fill(x, '#FFFFFF'); } } });
        ell(g, gx, gy, 7.6, 6, s * 0.12); fill(g, lin(g, gx - 7, gy - 6, gx + 7, gy + 6, [0, '#DAF8FF', 0.4, '#5CBDE2', 1, '#18527E'])); line(g, 1.3);
        g.save(); ell(g, gx, gy, 7.6, 6, s * 0.12); g.clip();
        ell(g, gx + 2, gy + 5, 8, 4); fill(g, 'rgba(232,150,80,0.45)');           // 赤い大地の映りこみ
        poly(g, [[gx - 6, gy - 5], [gx - 0.5, gy - 5.6], [gx - 5, gy + 1]]); fill(g, 'rgba(255,255,255,0.7)');
        g.restore();
      }
    });
    // 手
    const hand = (key, sx) => layer(ctx, key, [-13, -8, 26, 30], (g) => ball(g, sx * 3, 6, 8.4, 10.2, -sx * 0.3, RUST, mat));
    ctx.save(); ctx.translate(-37, 12); ctx.rotate(0.15 + sin(t * 1.7) * 0.06 + a.hop * 0.5); hand('rood:handL', -1); ctx.restore();
    ctx.save(); ctx.translate(37, 12); ctx.rotate(-a.near * 1.75 + a.wave * 0.32 - a.hop * 0.6 - sin(t * 1.7) * 0.06); hand('rood:handR', 1); ctx.restore();
    // 顔
    const E = { iris: '#9A5220', lx: a.lx, ly: a.ly, blink: a.bl, lid: '#C87A34', happy: a.happy, smile: a.happy * 0.9 };
    eye(ctx, -14.5, -7, 11.5, E); eye(ctx, 14.5, -7, 11.5, E);
    // 銅線のひげ
    const mo = Math.max(a.happy, a.near * 0.6), wig = sin(t * 2.6) * 0.03 + a.hop * 0.05;
    if (mo > 0.12) mouth(ctx, 0, 9, 11, mo);
    ctx.save(); ctx.translate(0, 5); ctx.scale(1 + wig, 1 - wig * 1.6); ctx.translate(0, -5);
    layer(ctx, 'rood:stache', [-27, -4, 54, 20], (g) => {
      for (const s of [-1, 1]) {
        const P = [[0, 3], [s * 9, 1.5], [s * 19, 5], [s * 23.5, 0], [s * 21.5, 10.5], [s * 10, 12.5], [0, 9]];
        solid(g, (c) => blob(c, P, 0.9), bb(P), '#A0522A', { round: 4, depth: 1.5, spec: 0.7, gloss: 30, lw: 1.8, rimRgb: '255,200,150', bumpH: 1.2, bump(x) { x.beginPath(); for (let i = 1; i < 6; i++) { x.moveTo(s * i * 3.6, 2.5); x.quadraticCurveTo(s * (i * 3.6 + 3), 8, s * (i * 3.6 + 6), 10); } line(x, 1, '#000000'); } });
      }
      ball(g, 0, 2.5, 4.8, 3.8, 0, '#6E3415', { spec: 0.9, gloss: 26, lw: 1.5 });
    });
    ctx.restore();
    for (const s of [-1, 1]) {
      const gx = s * 12, gy = -26, gl = ((t * 0.35 + (s > 0 ? 0.08 : 0)) % 1) * 60 - 22;
      if (gl < 14) { ctx.save(); ell(ctx, gx, gy, 7.4, 5.8, s * 0.12); ctx.clip(); poly(ctx, [[gx + gl - 3, gy - 8], [gx + gl + 1, gy - 8], [gx + gl - 5, gy + 8], [gx + gl - 9, gy + 8]]); fill(ctx, 'rgba(255,255,255,0.6)'); ctx.restore(); }
    }
    joy(ctx, a, 0, -4, 52, '255,214,170');
  });

  // ---------------------------------------------------------------- ガス惑星の宇宙人は、雲の上にうかぶ
  const JELLY = { spec: 0.9, gloss: 58, rim: 1.1, amb: 0.56, depth: 1.25 };
  function r90(p) { return p.map((q) => [-q[1], q[0]]); }

  // ---------------------------------------------------------------- 木星：ジュピ（クラゲ族）。かさに木星のしま模様と赤い斑点
  S.register('alien', 'jupiter', function (ctx, o) {
    const a = life(o), t = a.t, bob = sin(t * 1.4 + a.seed) * 3.5, pu = sin(t * 2.4 + a.seed), TEAL = '#7FD8C4';
    if (!o.icon) shad(ctx, 13, 50, 36 - bob - a.hop * 6, 8.5 - bob * 0.3, 0.36 - bob * 0.02);
    ctx.translate(0, bob - a.hop * 9);
    // うしろの触手
    const amp = 4 + a.happy * 3;
    ctx.beginPath(); tent(ctx, -25, -4, 36, 9, t, 0.3, amp); tent(ctx, 25, -4, 34, 9, t, 2.1, amp); tent(ctx, 0, -2, 38, 8, t, 4.4, amp);
    // 手のかわりの触手（近づくとふる）
    ctx.save(); ctx.translate(-33, -7); ctx.rotate(0.5 + sin(t * 1.7) * 0.1); tent(ctx, 0, 0, 25, 9, t, 0.9, 2.5); ctx.restore();
    ctx.save(); ctx.translate(33, -7); ctx.rotate(-0.5 - a.near * 1.9 + a.wave * 0.3 - a.hop * 0.5); tent(ctx, 0, 0, 25, 9, t, 2.6, 2.5 + a.near * 2, { sp: 1.7 + a.near * 5 }); ctx.restore();
    tfill(ctx, '#62CDBD');
    // ひらひらした口のうで
    ctx.beginPath(); tent(ctx, -12, -2, 44, 13, t, 1.2, amp * 0.8, { taper: 0.5, sp: 1.3 }); tent(ctx, 12, -2, 42, 13, t, 3.3, amp * 0.8, { taper: 0.5, sp: 1.3 });
    tfill(ctx, '#F8EACC');
    // かさ
    ctx.save(); ctx.translate(0, -18); ctx.scale(1 + 0.03 * pu, 1 - 0.04 * pu + a.near * 0.02); ctx.translate(0, 18);
    const bell = [[0, -51], [22, -45], [36, -26], [39, -7], [31, 4], [20.5, -0.5], [10.5, 5], [0, 0.5], [-10.5, 5], [-20.5, -0.5], [-31, 4], [-39, -7], [-36, -26], [-22, -45]];
    layer(ctx, 'jupi:bell', [-46, -58, 92, 70], (g) => {
      solid(g, (c) => blob(c, bell), [-39, -51, 78, 56], TEAL, Object.assign({}, JELLY, {
        round: 25, rimRgb: '196,255,240',
        paint(x) {
          // 木星のしま（球に巻きついて見えるよう、弓なりに）
          const band = (y, w, col) => { x.beginPath(); x.moveTo(-44, y); x.quadraticCurveTo(0, y + 11, 44, y); line(x, w, col); };
          band(-45, 8, '#FBEBC4'); band(-36, 5.5, '#E2A468'); band(-28, 4, '#FBEBC4'); band(-19, 8, '#D8854E'); band(-9.5, 5, '#F6DDAE'); band(-2.5, 5, '#4FB8A8');
          x.beginPath(); for (let i = 0; i < 9; i++) { const bx = -38 + i * 9.5; x.moveTo(bx, -23 + Math.pow(1 - abs(bx) / 44, 0.5) * 5); x.quadraticCurveTo(bx + 3, -20.5 + i % 2 * 2, bx + 7, -16 + (1 - abs(bx + 7) / 44) * 5); } line(x, 1.1, 'rgba(250,232,200,0.75)');
          ell(x, 19, -17.5, 8.4, 5.4, 0.1); fill(x, '#F4D8B0'); ell(x, 19, -17.5, 6.6, 4, 0.1); fill(x, rad(x, 18, -18.5, 0.5, 19, -17.5, 6.6, [0, '#F0764E', 1, '#C8452E']));
          x.fillStyle = lin(x, 0, -8, 0, 6, [0, 'rgba(220,255,246,0)', 1, 'rgba(220,255,246,0.6)']); x.fillRect(-42, -8, 84, 16);
        },
        inner(c) { c.fillStyle = rad(c, 0, 0, 2, 0, -6, 34, [0, 'rgba(255,255,236,0.24)', 1, 'rgba(255,255,236,0)']); c.fillRect(-42, -50, 84, 60); }
      }));
      eyeBase(g, -13.5, -21, 11); eyeBase(g, 13.5, -21, 11); blushG(g, -26, -9, 8, 0.7); blushG(g, 26, -9, 8, 0.7);
    });
    const E = { iris: '#D86A2A', lx: a.lx, ly: a.ly, blink: a.bl, lid: '#69C4B2', happy: a.happy, smile: a.happy * 0.9 };
    eye(ctx, -13.5, -21, 11, E); eye(ctx, 13.5, -21, 11, E);
    mouth(ctx, 0, -8.5, 12, Math.max(a.happy, a.near * 0.7));
    // ふちの光
    for (let i = 0; i < 3; i++) { const k = 0.5 + 0.5 * sin(t * 2.6 - i * 1.6); dot(ctx, '200,255,236', -31 + i * 31, 3.5, 4.5 + k * 4, 0.35 + k * 0.6); }
    ctx.restore();
    joy(ctx, a, 0, -18, 50, '200,255,236');
  });

  // ---------------------------------------------------------------- 土星：ワッカ（ワ族）。ひとつ目で、体のまわりに金色の環
  S.register('alien', 'saturn', function (ctx, o) {
    const a = life(o), t = a.t, bob = sin(t * 1.25 + a.seed) * 3.5, pu = sin(t * 2.2 + a.seed), BODY = '#9FB2FF';
    if (!o.icon) shad(ctx, 13, 50, 38 - bob - a.hop * 6, 8.5 - bob * 0.3, 0.36 - bob * 0.02);
    ctx.translate(0, bob - a.hop * 9);
    const amp = 3.5 + a.happy * 3;
    ctx.beginPath(); tent(ctx, -20, 5, 32, 9.5, t, 0.3, amp); tent(ctx, 20, 5, 32, 9.5, t, 2.1, amp);
    // 手の触手（近づくとふる）
    ctx.save(); ctx.translate(32, -6); ctx.rotate(-0.75 - a.near * 1.7 + a.wave * 0.3 - a.hop * 0.5); tent(ctx, 0, 0, 27, 9, t, 2.6, 2.5 + a.near * 2, { sp: 1.7 + a.near * 5 }); ctx.restore();
    ctx.save(); ctx.translate(-32, -6); ctx.rotate(0.75 + sin(t * 1.6) * 0.1); tent(ctx, 0, 0, 27, 9, t, 0.9, 2.5); ctx.restore();
    tfill(ctx, '#7F92F4');
    ctx.beginPath(); tent(ctx, -7.5, 7, 38, 11, t, 1.2, amp, { taper: 0.6 }); tent(ctx, 7.5, 7, 36, 11, t, 3.3, amp, { taper: 0.6 });
    tfill(ctx, '#D2DAFF');
    // 環（うしろ半分 → 体 → 手前半分）
    const RX = 55, RY = 14.5, RC = -7, tilt = -0.2 + sin(t * 0.9 + a.seed) * 0.05 + a.wave * 0.03;
    const ringHalf = (g, a0, a1) => {
      const st = (w, col, r) => { g.beginPath(); g.ellipse(0, 0, RX * r, RY * r, 0, a0, a1); g.lineCap = 'butt'; g.lineWidth = w; g.strokeStyle = col; g.stroke(); };
      st(15.5, OUT, 0.875); st(4.4, '#C9A85A', 1.0); st(1.2, '#FFF2C4', 1.03); st(4.2, '#F2D68A', 0.9); st(1.1, '#5A4A2E', 0.845); st(4.6, '#E2BE72', 0.79); st(0.8, 'rgba(255,255,255,0.7)', 0.93); st(1.6, '#B8975A', 0.74);
    };
    const ice = (front) => { for (let i = 0; i < 4; i++) { const an = t * 0.55 + i * TAU / 4 + U.rand(i + 3) * 0.4; if ((sin(an) > 0) !== front) continue; const r = 0.78 + U.rand(i * 5 + 1) * 0.26, x = cos(an) * RX * r, y = sin(an) * RY * r, k = 0.5 + 0.5 * sin(t * 5 + i * 2.3); dot(ctx, '255,250,220', x, y, 3 + k * 3.5, 0.5 + k * 0.5); } };
    ctx.save(); ctx.translate(0, RC); ctx.rotate(tilt);
    layer(ctx, 'wakka:ringB', [-64, -22, 128, 26], (g) => ringHalf(g, Math.PI, TAU)); ice(false);
    ctx.restore();
    // 体
    ctx.save(); ctx.translate(0, -14); ctx.scale(1 + 0.025 * pu, 1 - 0.035 * pu + a.near * 0.02); ctx.translate(0, 14);
    const bell = [[0, -50], [20, -45], [33, -28], [35, -8], [30, 8], [20, 13], [10.5, 9.5], [0, 14], [-10.5, 9.5], [-20, 13], [-30, 8], [-35, -8], [-33, -28], [-20, -45]];
    layer(ctx, 'wakka:bell', [-42, -56, 84, 76], (g) => {
      solid(g, (c) => blob(c, bell), [-35, -50, 70, 64], BODY, Object.assign({}, JELLY, {
        round: 24, rimRgb: '220,226,255',
        paint(x) {
          x.fillStyle = lin(x, 0, -50, 0, 14, [0, '#B4C2FF', 0.55, '#98A8FF', 1, '#D8DEFF']); x.fillRect(-40, -52, 80, 70);
          for (let i = 0; i < 12; i++) { const px = -26 + U.rand(i * 3 + 2) * 52, py = -46 + U.rand(i * 7 + 5) * 16; ell(x, px, py, 2.4 - U.rand(i) * 1.2, 1.6); fill(x, 'rgba(255,255,255,0.4)'); }
          ell(x, 0, 12, 30, 7); fill(x, 'rgba(120,110,230,0.35)');
        },
        inner(c) { c.fillStyle = rad(c, 0, 2, 4, 0, -4, 38, [0, 'rgba(255,250,255,0.4)', 1, 'rgba(255,250,255,0)']); c.fillRect(-40, -50, 80, 66); ell(c, 0, -6.5, 40, 5.5, -0.2); fill(c, 'rgba(40,36,110,0.22)'); }
      }));
      eyeBase(g, 0, -25, 16.5);
    });
    eye(ctx, 0, -25, 16.5, { iris: '#E0A22E', lx: a.lx, ly: a.ly, blink: a.bl, lid: '#8C9EF2', happy: a.happy, smile: a.happy * 0.8, ir: 0.6 });
    ctx.restore();
    ctx.save(); ctx.translate(0, RC); ctx.rotate(tilt);
    layer(ctx, 'wakka:ringF', [-64, -4, 128, 26], (g) => ringHalf(g, 0, Math.PI)); ice(true);
    const gs = ((t * 0.3 + a.seed * 0.2) % 1) * Math.PI; star4(ctx, cos(gs) * RX * 0.92, sin(gs) * RY * 0.92, 5.5 * sin(gs), 0.9);
    ctx.restore();
    blush(ctx, -22, 3.5, 6.5, 0.6); blush(ctx, 22, 2, 6.5, 0.6);
    mouth(ctx, 0, 4.5 + pu * 0.3, 10, Math.max(a.happy, a.near * 0.7), 1.8);
    joy(ctx, a, 0, -16, 54, '255,240,190');
  });

  // ---------------------------------------------------------------- 天王星：テン（ヨコ族）。雲のまくらで横になって、うとうと
  S.register('alien', 'uranus', function (ctx, o) {
    const a = life(o), t = a.t, bob = sin(t * 0.9 + a.seed) * 2.5, wake = Math.max(a.near, a.happy), sleep = 1 - wake, br = sin(t * 1.3 + a.seed), PINK = '#FFB1C8';
    if (!o.icon) shad(ctx, 12, 52, 44 - bob, 8.5, 0.34);
    ctx.translate(0, bob - a.hop * 7);
    // 雲のまくら
    layer(ctx, 'ten:cloud', [-52, 8, 110, 42], (g) => {
      const cl = [[-44, 34], [-40, 22], [-26, 17], [-14, 22], [0, 14], [18, 12], [30, 19], [42, 18], [52, 28], [48, 39], [30, 44], [4, 45], [-24, 44]];
      solid(g, (c) => blob(c, cl), bb(cl), '#F4FBFF', { round: 11, depth: 1.5, spec: 0.2, gloss: 8, amb: 0.62, rim: 0.5, rimRgb: '170,240,240', lw: 2, paint(x) { x.fillStyle = lin(x, 0, 12, 0, 46, [0, 'rgba(255,255,255,0)', 1, 'rgba(150,214,226,0.75)']); x.fillRect(-50, 10, 110, 40); } });
    });
    // 横にのびる触手
    ctx.save(); ctx.rotate(Math.PI / 2);
    const amp = 2.5 + wake * 3, sp = 0.9 + wake * 1.2;
    ctx.beginPath(); tent(ctx, -28, 6, 42, 9, t, 0.3, amp, { sp, drift: 6 }); tent(ctx, 13, 6, 44, 9, t, 2.1, amp, { sp, drift: 8 });
    tfill(ctx, '#F58CB0');
    ctx.beginPath(); tent(ctx, -15, 8, 52, 12, t, 1.2, amp, { sp, taper: 0.6, drift: 9 }); tent(ctx, 0, 8, 54, 12, t, 3.3, amp, { sp, taper: 0.6, drift: 11 });
    tfill(ctx, '#FFDCE8');
    ctx.restore();
    // かさ（先が右）
    ctx.save(); ctx.translate(-8, -6); ctx.scale(1 + 0.035 * br * (0.5 + sleep * 0.5), 1 - 0.02 * br); ctx.translate(8, 6);
    const bell = r90([[0, -50], [20, -45], [33, -27], [36, -8], [29, 4], [19.5, 0], [10, 5], [0, 0.5], [-10, 5], [-19.5, 0], [-29, 4], [-36, -8], [-33, -27], [-20, -45]]).map((q) => [q[0] - 6, q[1] - 7]);
    layer(ctx, 'ten:bell', [-18, -50, 70, 86], (g) => {
      solid(g, (c) => blob(c, bell), bb(bell), PINK, Object.assign({}, JELLY, {
        round: 24, rimRgb: '255,226,240',
        paint(x) {
          x.fillStyle = lin(x, -12, 0, 44, 0, [0, '#FFE2EC', 0.3, '#FFB6CC', 1, '#FF9FBC']); x.fillRect(-16, -46, 64, 80);
          // 天王星の環のような、たての細いしま
          for (const q of [[30, 2.4, 'rgba(255,255,255,0.55)'], [35, 1.2, 'rgba(160,240,236,0.8)'], [38.5, 1, 'rgba(255,255,255,0.5)']]) { x.beginPath(); x.moveTo(q[0] - 4, -44); x.quadraticCurveTo(q[0] + 7, -7, q[0] - 4, 30); line(x, q[1], q[2]); }
          for (let i = 0; i < 8; i++) { const px = 30 + U.rand(i * 3 + 2) * 12, py = -30 + U.rand(i * 7 + 5) * 46; ell(x, px, py, 1.6, 2.3 - U.rand(i)); fill(x, 'rgba(255,255,255,0.45)'); }
        },
        inner(c) { c.fillStyle = rad(c, 0, -6, 4, 6, -6, 40, [0, 'rgba(255,250,252,0.4)', 1, 'rgba(255,250,252,0)']); c.fillRect(-16, -46, 64, 80); }
      }));
      eyeBase(g, 6, -11, 10); eyeBase(g, 28, -11, 10); blushG(g, -3, 1, 7.5, 0.75); blushG(g, 36, 1, 7.5, 0.75);
    });
    // 顔（ねむそうな目。近づくと目をさます）
    const lidv = Math.max(a.bl, 0.66 * sleep), E = { iris: '#22A8A2', lx: a.lx * wake, ly: lerp(0.5, a.ly, wake), blink: lidv, lid: '#F596B6', happy: a.happy, smile: a.happy * 0.9 };
    eye(ctx, 6, -11, 10, E); eye(ctx, 28, -11, 10, E);
    if (wake > 0.35) mouth(ctx, 17, 0.5, 11, wake);
    else { const m = 2.2 + br * 0.9; ell(ctx, 17, 2.5, m * 0.8, m); fill(ctx, '#5A1A34'); line(ctx, 1.4); }
    ctx.restore();
    // 手（ねているあいだは、たらしている。近づくとふる）
    if (wake > 0.08) { ctx.beginPath(); ctx.save(); ctx.translate(36, 8); ctx.rotate(-1.1 - a.near * 1.3 + a.wave * 0.3); tent(ctx, 0, 0, 22 * wake, 9, t, 2.6, 1 + a.near * 2.5, { sp: 1.2 + a.near * 5 }); ctx.restore(); tfill(ctx, PINK); }
    // ねいき
    if (sleep > 0.05) for (let i = 0; i < 3; i++) {
      const k = (t * 0.28 + i / 3) % 1, x = 34 + k * 16 + sin(k * 6 + i) * 3, y = -34 - k * 30, s = 3.2 + k * 4.2;
      ctx.globalAlpha = sin(Math.PI * k) * sleep;
      ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.lineTo(x + s, y + s); line(ctx, 3.6); 
      ctx.beginPath(); ctx.moveTo(x - s, y - s); ctx.lineTo(x + s, y - s); ctx.lineTo(x - s, y + s); ctx.lineTo(x + s, y + s); line(ctx, 1.7, '#FFFFFF');
      ctx.globalAlpha = 1;
    }
    joy(ctx, a, 10, -8, 50, '255,220,236');
  });

  // ---------------------------------------------------------------- 海王星：ネプ（カゼ族）。時速 2,000 km の風に、なびきながらふんばる
  S.register('alien', 'neptune', function (ctx, o) {
    const a = life(o), t = a.t, bob = sin(t * 1.6 + a.seed) * 2.5, gust = sin(t * 0.8 + a.seed) * 0.5 + 0.5, shake = sin(t * 23) * 0.6 * (0.4 + gust * 0.6), YEL = '#FFDF86';
    if (!o.icon) shad(ctx, 16, 51, 36 - bob, 8, 0.34);
    // 流れる風
    const wind = (n, y0, seed, al) => { ctx.beginPath(); for (let i = 0; i < n; i++) { const k = (t * (0.9 + U.rand(seed + i) * 0.6) + U.rand(seed + i * 7)) % 1, y = y0 + (U.rand(seed + i * 13) - 0.5) * 84, L = (18 + U.rand(seed + i * 3) * 20) * sin(Math.PI * k), x = -62 + k * 124 - L / 2; ctx.moveTo(x, y); ctx.quadraticCurveTo(x + L * 0.5, y - 2.5, x + L, y + 0.5); } line(ctx, 1.7, 'rgba(255,255,255,' + al + ')'); };
    ctx.translate(shake - gust * 2, bob - a.hop * 8);
    ctx.rotate(-0.16 - gust * 0.06);
    // 風下へなびく触手と、頭のふさ
    const sp = 6.5, amp = 3.2 + gust * 2;
    ctx.beginPath();
    ctx.save(); ctx.translate(8, 8); ctx.rotate(-Math.PI / 2 + 0.42); tent(ctx, -14, 0, 46, 9, t, 0.3, amp, { sp, wl: 4.4, drift: -6 }); tent(ctx, 15, 2, 42, 9, t, 2.1, amp, { sp, wl: 4.4, drift: -2 }); ctx.restore();
    ctx.save(); ctx.translate(2, -44); ctx.rotate(-Math.PI / 2 - 0.2); tent(ctx, 0, 0, 24, 7.5, t, 0.7, 2.2, { sp: 8, wl: 3.6 }); tent(ctx, 5, 2, 18, 6, t, 2.9, 2, { sp: 8, wl: 3.6 }); ctx.restore();
    tfill(ctx, '#F2B64C');
    ctx.beginPath();
    ctx.save(); ctx.translate(8, 8); ctx.rotate(-Math.PI / 2 + 0.42); tent(ctx, -3, 4, 54, 12, t, 1.2, amp, { sp, wl: 4.4, taper: 0.6, drift: -5 }); tent(ctx, 7, 6, 52, 12, t, 3.3, amp, { sp, wl: 4.4, taper: 0.6, drift: -3 }); ctx.restore();
    // 手（片手でふんばり、近づくともう片方をふる）
    ctx.save(); ctx.translate(-30, 0); ctx.rotate(1.25 + sin(t * 9) * 0.05); tent(ctx, 0, 0, 22, 9, t, 0.9, 1.2, { sp: 7 }); ctx.restore();
    ctx.save(); ctx.translate(29, 0); ctx.rotate(-1.3 - a.near * 1.2 + a.wave * 0.35 + gust * 0.15); tent(ctx, 0, 0, 25, 9, t, 2.6, 2.4, { sp: 8, wl: 3.8 }); ctx.restore();
    tfill(ctx, '#FFF0BE');
    // 体
    const body = [[-4, -47], [15, -42], [29, -25], [33, -3], [27, 15], [16, 22], [7, 18], [-3, 24], [-13, 18], [-23, 20], [-32, 6], [-35, -14], [-27, -35]];
    layer(ctx, 'nep:body', [-42, -54, 84, 86], (g) => {
      solid(g, (c) => blob(c, body), bb(body), YEL, Object.assign({}, JELLY, {
        round: 24, rimRgb: '255,246,200',
        paint(x) {
          x.fillStyle = lin(x, 0, -47, 0, 24, [0, '#FFE89A', 0.6, '#FFD470', 1, '#FFF4CC']); x.fillRect(-40, -50, 80, 78);
          // 風のすじ
          x.beginPath(); for (let i = 0; i < 5; i++) { const y = -40 + i * 13; x.moveTo(-36, y + 6); x.bezierCurveTo(-14, y - 5, 10, y + 9, 36, y); } line(x, 2.2, 'rgba(255,255,255,0.5)');
          ell(x, 20, -30, 6, 3.4, 0.5); fill(x, 'rgba(62,92,210,0.55)');            // 大暗斑のようなあざ
          ell(x, 21.5, -31.5, 2.4, 1, 0.5); fill(x, 'rgba(255,255,255,0.8)');
        },
        inner(c) { c.fillStyle = rad(c, 0, 4, 4, 0, -6, 40, [0, 'rgba(255,255,240,0.42)', 1, 'rgba(255,255,240,0)']); c.fillRect(-40, -50, 80, 78); }
      }));
      eyeBase(g, -2, -30, 9); eyeBase(g, -15.5, -13, 10.5); eyeBase(g, 9.5, -12, 10.5); blushG(g, -26, -1, 7.5, 0.6); blushG(g, 20, 1, 7.5, 0.6);
    });
    // 顔：3 つの目。風で細めている
    const sq = 0.2 + gust * 0.14, E = { iris: '#2C4FD2', lx: a.lx, ly: a.ly, lid: '#F5C968', happy: a.happy, smile: a.happy * 0.9 };
    E.blink = Math.max(blink(t + 0.13, a.seed + 9), sq * (1 - a.near)); eye(ctx, -2, -30, 9, E);
    E.blink = Math.max(a.bl, sq * (1 - a.near)); eye(ctx, -15.5, -13, 10.5, E); eye(ctx, 9.5, -12, 10.5, E);
    const mo = Math.max(a.happy, a.near * 0.7);
    if (mo > 0.12) mouth(ctx, -3, 2, 13, mo);
    else { ctx.beginPath(); ctx.moveTo(-9, 4); ctx.quadraticCurveTo(-6, 1, -3, 4); ctx.quadraticCurveTo(0, 7, 3, 4); line(ctx, 2); }   // ふんばる口
    ctx.rotate(0.16 + gust * 0.06);
    if (t) wind(7, -10, 41, 0.7);
    joy(ctx, a, 0, -14, 50, '255,244,190');
  });

  // ================================================================ 探査機
  const WB = [-84, -84, 168, 168];
  // 点を回して、ずらす
  function tf(ang, ox, oy) { const c = cos(ang), s = sin(ang); return (x, y) => [ox + x * c - y * s, oy + x * s + y * c]; }
  function rect4(m, x, y, w, h) { return [m(x, y), m(x + w, y), m(x + w, y + h), m(x, y + h)]; }
  // 角を丸めた多角形
  function rpoly(c, p, r) { const n = p.length; c.beginPath(); c.moveTo((p[n - 1][0] + p[0][0]) / 2, (p[n - 1][1] + p[0][1]) / 2); for (let i = 0; i < n; i++) { const q = p[(i + 1) % n]; c.arcTo(p[i][0], p[i][1], (p[i][0] + q[0]) / 2, (p[i][1] + q[1]) / 2, r); } c.closePath(); }
  // 金色の断熱フィルム（しわのあるホイル）
  const FOIL = { round: 3, depth: 1.2, spec: 1.1, gloss: 20, rim: 0.5, rimRgb: '255,236,170', bumpH: 2.4, amb: 0.42, lw: 1.6 };
  function crinkle(x, b, seed, n) {
    for (let i = 0; i < n; i++) {
      const cx = b[0] + U.rand(seed + i * 3) * b[2], cy = b[1] + U.rand(seed + i * 3 + 1) * b[3], r = 2.5 + U.rand(seed + i * 3 + 2) * 6, a0 = U.rand(seed + i * 7) * TAU;
      x.beginPath(); for (let k = 0; k < 3; k++) { const an = a0 + k * 2.1 + U.rand(seed + i * 11 + k) * 0.9; x.lineTo(cx + cos(an) * r, cy + sin(an) * r); } x.closePath();
      x.fillStyle = (i % 2 ? 'rgba(255,255,255,' : 'rgba(0,0,0,') + (0.25 + U.rand(seed + i) * 0.4) + ')'; x.fill();
    }
  }
  function foil(g, shape, b, seed, o) {
    solid(g, shape, b, (o && o.col) || '#DDA83C', Object.assign({}, FOIL, {
      paint(x) { for (let i = 0; i < 14; i++) { const px = b[0] + U.rand(seed + i * 5 + 40) * b[2], py = b[1] + U.rand(seed + i * 5 + 41) * b[3], r = 3 + U.rand(seed + i) * 7; ell(x, px, py, r, r * 0.7, U.rand(seed + i * 2) * 3); fill(x, i % 2 ? 'rgba(255,226,130,0.4)' : 'rgba(150,92,20,0.35)'); } },
      bump(x) { crinkle(x, b, seed, Math.max(10, Math.round(b[2] * b[3] / 28))); }
    }, o || {}));
  }
  // 太陽電池パネル。P = 4 つの角、nx × ny のセル
  function panel(g, P, nx, ny, o) {
    o = o || {};
    const at = (u, v) => [lerp(lerp(P[0][0], P[1][0], u), lerp(P[3][0], P[2][0], u), v), lerp(lerp(P[0][1], P[1][1], u), lerp(P[3][1], P[2][1], u), v)];
    const grid = (x) => { x.beginPath(); for (let i = 1; i < nx; i++) { const a = at(i / nx, 0), b = at(i / nx, 1); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } for (let j = 1; j < ny; j++) { const a = at(0, j / ny), b = at(1, j / ny); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } };
    solid(g, (c) => poly(c, P), bb(P), o.col || '#1C2C74', {
      round: 1.2, depth: 0.8, spec: 0.9, gloss: 26, rim: 0.3, amb: 0.5, bumpH: 0.9, lw: o.lw || 1.5,
      paint(x) {
        const a = at(0, 0), b = at(1, 1); x.fillStyle = lin(x, a[0], a[1], b[0], b[1], [0, o.c0 || '#3246A8', 0.5, o.col || '#1C2C74', 1, o.c1 || '#121A4C']); x.fillRect(-90, -90, 180, 180);
        for (let i = 0; i < nx; i++) for (let j = 0; j < ny; j++) { const k = U.rand(i * 17 + j * 5 + (o.seed || 0)); if (k > 0.62) { poly(x, [at(i / nx, j / ny), at((i + 1) / nx, j / ny), at((i + 1) / nx, (j + 1) / ny), at(i / nx, (j + 1) / ny)]); fill(x, k > 0.85 ? 'rgba(120,150,255,0.25)' : 'rgba(8,10,40,0.3)'); } }
        grid(x); line(x, 0.7, o.gridCol || 'rgba(190,206,255,0.7)');
        if (o.paint) o.paint(x, at);
      },
      bump(x) { grid(x); line(x, 0.9, '#000000'); if (o.bump) o.bump(x, at); },
      inner: o.inner
    });
  }
  // 棒・支柱
  function rod(g, a, b, w, col, hi) { poly(g, [a, b], true); line(g, w + 1.6); poly(g, [a, b], true); line(g, w, col); poly(g, [[a[0] - w * 0.2, a[1] - w * 0.2], [b[0] - w * 0.2, b[1] - w * 0.2]], true); line(g, Math.max(0.5, w * 0.3), hi || 'rgba(255,255,255,0.55)'); }
  // 皿形アンテナ（へこんだ面）
  function dishAnt(g, x, y, rx, ry, rot, o) {
    o = o || {};
    solid(g, (c) => ell(c, x, y, rx, ry, rot), ebox(x, y, rx, ry), o.col || '#EEF1F6', { round: Math.min(rx, ry) * 0.8, depth: -1.1, spec: 0.5, gloss: 18, rim: 0, amb: 0.52, lw: o.lw || 1.9, bumpH: 0.8,
      bump(c) { c.beginPath(); for (let i = 0; i < 12; i++) { const an = i / 12 * TAU; c.moveTo(x, y); c.lineTo(x + cos(an) * rx * 1.2, y + sin(an) * rx * 1.2); } line(c, 0.6, '#000000'); ell(c, x, y, rx * 0.55, ry * 0.55, rot); line(c, 0.6, '#000000'); },
      inner(c) { ell(c, x, y, rx * 0.93, ry * 0.93, rot); line(c, 1.1, 'rgba(255,255,255,0.75)'); if (o.inner) o.inner(c); } });
  }
  // 小さな光の明滅
  function led(ctx, x, y, rgb, t, period, r) { const k = (t % period) / period, on = k < 0.12 ? sin(Math.PI * k / 0.12) : 0; ell(ctx, x, y, 1.5, 1.5); fill(ctx, 'rgba(' + rgb + ',' + (0.35 + on * 0.65) + ')'); if (on > 0.02) dot(ctx, rgb, x, y, (r || 9) * (0.5 + on * 0.5), on); }
  // 表面をすべる光
  function glint(ctx, x, y, r, t, period, ph) { const k = ((t / period + (ph || 0)) % 1), s = k < 0.18 ? sin(Math.PI * k / 0.18) : 0; if (s > 0.02) { dot(ctx, '255,255,255', x, y, r * 1.6 * s, 0.7 * s); star4(ctx, x, y, r * s, 0.95); } }

  // ---------------------------------------------------------------- 火星：探査車オポチュニティ。砂をかぶって、しずかに止まっている
  S.register('wreck', 'mars', function (ctx, o) {
    const t = o.t || 0, seed = o.seed || 0;
    const m = tf(-0.5, 2, 2);
    layer(ctx, 'w:mars', WB, (g) => {
      // わだち（うしろへ 2 本）
      for (const sx of [-31, 31]) { g.beginPath(); for (let i = 0; i < 16; i++) { const a = m(sx + sin(i * 0.5) * 1.2, -34 - i * 6), b = m(sx + sin(i * 0.5) * 1.2, -37 - i * 6); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } g.lineCap = 'butt'; g.lineWidth = 9; g.strokeStyle = 'rgba(70,28,14,0.42)'; g.stroke(); g.lineWidth = 5.5; g.strokeStyle = 'rgba(36,12,6,0.42)'; g.stroke(); }
      // 地面の影
      for (const q of [[0, 4, 52, 40], [-20, 30, 30, 18], [28, -6, 34, 26]]) { const c = m(q[0], q[1]); shadGrad(g, c[0] + 9, c[1] + 11, q[2], q[3], 0.5); }
      // 車輪（左右 3 つずつ）とロッカー・ボギー
      const wheel = (cx, cy) => {
        const P = rect4(m, cx - 6, cy - 9, 12, 18);
        solid(g, (c) => rpoly(c, P, 3.4), bb(P), '#70747F', { round: 3.5, depth: 1.4, spec: 0.7, gloss: 20, lw: 1.8, bumpH: 1.6, bump(x) { x.beginPath(); for (let i = 0; i < 7; i++) { const a = m(cx - 7, cy - 8 + i * 2.8), b = m(cx, cy - 6.4 + i * 2.8), d = m(cx + 7, cy - 8 + i * 2.8); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(d[0], d[1]); } line(x, 1, '#000000'); }, inner(c) { c.fillStyle = 'rgba(196,110,62,0.42)'; c.fillRect(-90, -90, 180, 180); } });
        const d = m(cx - Math.sign(cx) * 2, cy + 9); shadGrad(g, d[0], d[1] + 1, 9, 4, 0.0);
        const s0 = m(cx - 5, cy + 10), s1 = m(cx + 5, cy + 10); g.beginPath(); g.moveTo(s0[0], s0[1]); g.quadraticCurveTo((s0[0] + s1[0]) / 2 + 2, (s0[1] + s1[1]) / 2 + 5, s1[0], s1[1]); fill(g, 'rgba(196,112,66,0.9)');   // 車輪にたまった砂
      };
      rod(g, m(-30, -26), m(-30, 28), 2.6, '#8E929C'); rod(g, m(30, -26), m(30, 28), 2.6, '#8E929C');
      rod(g, m(-30, 2), m(-12, 0), 2.6, '#8E929C'); rod(g, m(30, 2), m(12, 0), 2.6, '#8E929C');
      for (const sx of [-32, 32]) for (const cy of [-27, 3, 31]) wheel(sx, cy);
      // ロボットアーム（前にたたんである）
      rod(g, m(-6, 30), m(-10, 43), 2.4, '#B9BDC6'); rod(g, m(-10, 43), m(4, 47), 2.4, '#B9BDC6');
      const tu = m(6, 47); ball(g, tu[0], tu[1], 4.6, 4.6, 0, '#8A8E98', { spec: 0.8, lw: 1.5 }); ell(g, tu[0] + 0.5, tu[1] + 0.5, 1.8, 1.8); fill(g, '#22252E');
      // 本体（金色の断熱材でつつまれた箱）
      const boxP = rect4(m, -15, -20, 30, 48); foil(g, (c) => rpoly(c, boxP, 3), bb(boxP), 5);
      // 太陽電池の甲板（うしろへ広がるつばさの形）
      const deck = [[-13, 30], [13, 30], [17, 12], [25, 4], [51, -6], [50, -22], [22, -24], [15, -40], [-15, -40], [-22, -24], [-50, -22], [-51, -6], [-25, 4], [-17, 12]].map((q) => m(q[0], q[1]));
      solid(g, (c) => rpoly(c, deck, 2.5), bb(deck), '#C9A45E', { round: 1.5, depth: 0.9, spec: 0.5, lw: 2 });
      const cells = (x0, y0, x1, y1, x2, y2, x3, y3, nx, ny, sd) => panel(g, [m(x0, y0), m(x1, y1), m(x2, y2), m(x3, y3)], nx, ny, { seed: sd, col: '#231F5C', c0: '#3E3A96', c1: '#151238', gridCol: 'rgba(214,180,120,0.75)', lw: 1.2 });
      cells(-11, 10, 11, 10, 11, 28, -11, 28, 4, 3, 1); cells(-12, -38, 12, -38, 12, -25, -12, -25, 4, 2, 2);
      cells(-21, -22, -4, -22, -4, 8, -21, 2, 3, 5, 3); cells(4, -22, 21, -22, 21, 2, 4, 8, 3, 5, 4);
      cells(-48, -20, -24, -22, -24, 1, -48, -7.5, 4, 3, 5); cells(24, -22, 48, -20, 48, -7.5, 24, 1, 4, 3, 6);
      // つもった砂（風がふいて、すじになって残っている）
      g.save(); rpoly(g, deck, 2.5); g.clip();
      for (let i = 0; i < 26; i++) { const c = m(-50 + U.rand(i * 3 + 60) * 100, -40 + U.rand(i * 3 + 61) * 70), r = 5 + U.rand(i * 3 + 62) * 11; g.save(); g.translate(c[0], c[1]); g.rotate(-0.5 + 0.5); g.scale(1.9, 0.6); g.beginPath(); g.arc(0, 0, r, 0, TAU); g.fillStyle = rad(g, 0, 0, 0, 0, 0, r, [0, 'rgba(206,122,72,' + (0.3 + U.rand(i) * 0.35) + ')', 1, 'rgba(206,122,72,0)']); g.fill(); g.restore(); }
      g.restore();
      // 低利得アンテナ・高利得アンテナ
      rod(g, m(14, -30), m(17, -44), 1.5, '#D5D9E0'); const hg = m(-12, -30); dishAnt(g, hg[0], hg[1], 9.5, 8.6, 0.2, { col: '#C9A45E', lw: 1.6, inner(c) { ell(c, hg[0], hg[1], 2.2, 2.2); fill(c, '#3A3024'); } });
      // マストとカメラ（パンカム）
      const mb = m(0, 16), mt = [mb[0] - 5, mb[1] - 21];
      shadGrad(g, mb[0] + 12, mb[1] + 9, 13, 6, 0.4);
      ball(g, mb[0], mb[1], 4.2, 4.2, 0, '#C2C6CE', { spec: 0.8, lw: 1.5 });
      rod(g, mb, mt, 3.4, '#E4E7EC');
      const hd = [[mt[0] - 12, mt[1] - 4.5], [mt[0] + 12, mt[1] - 4.5], [mt[0] + 12, mt[1] + 4], [mt[0] - 12, mt[1] + 4]];
      solid(g, (c) => rpoly(c, hd, 2.6), bb(hd), '#F2F4F7', { round: 3, depth: 1.3, spec: 0.7, lw: 1.8, inner(c) { c.fillStyle = 'rgba(206,122,72,0.22)'; c.fillRect(-90, -90, 180, 180); } });
      for (const q of [[-8.4, 2.5], [8.4, 2.5], [-3, 1.5], [3, 1.5]]) { ell(g, mt[0] + q[0], mt[1], q[1], q[1]); fill(g, rad(g, mt[0] + q[0] - 0.6, mt[1] - 0.6, 0.2, mt[0] + q[0], mt[1], q[1], [0, '#7FB4E6', 0.5, '#1E2C58', 1, '#070A18'])); line(g, 0.9); }
    });
    const mb = m(0, 16);
    glint(ctx, mb[0] - 13.4, mb[1] - 21.6, 5, t, 7, U.rand(seed) * 0.8);
    // 砂ぼこりが、ときどき流れていく
    if (t) for (let i = 0; i < 3; i++) { const k = (t * 0.07 + i / 3 + U.rand(seed + i)) % 1, y = -40 + i * 38 + sin(k * 9 + i) * 5; dot(ctx, '236,170,120', -80 + k * 160, y, 20, 0.14 * sin(Math.PI * k), 7); }
  });

  // ---------------------------------------------------------------- 金星：ベネラ13号。歯車のような円盤と、着陸用の輪
  S.register('wreck', 'venus', function (ctx, o) {
    const t = o.t || 0, seed = o.seed || 0, K = 0.8;
    layer(ctx, 'w:venus', WB, (g) => {
      const TI = '#C9A27A', mat = { spec: 0.55, gloss: 16, rim: 0.4, rimRgb: '255,210,150', grain: 0.3 };
      // 岩の板と影
      for (const q of [[-46, 58, 13, 5, 0.2], [66, 30, 10, 4.5, -0.3], [-70, 10, 8, 4, -0.4]]) { const P = [[-1, -0.6], [0.2, -1], [1, -0.3], [0.8, 0.8], [-0.4, 1], [-1.1, 0.3]].map((v) => { const c = cos(q[4]), s = sin(q[4]); return [q[0] + (v[0] * c - v[1] * s) * q[2], q[1] + (v[0] * s + v[1] * c) * q[3]]; }); solid(g, (c) => poly(c, P), bb(P), '#7A4E2C', { round: 2, depth: 0.8, grain: 0.5, spec: 0.2, lw: 1.3, out: 'rgba(40,18,8,0.7)' }); }
      shadGrad(g, 9, 30, 62, 34, 0.62);
      // ばねのうで（土の固さをはかる装置）
      rod(g, [-30, 22], [-56, 34], 2.4, '#B9A086'); rod(g, [-56, 34], [-66, 50], 2.2, '#B9A086'); rod(g, [-36, 32], [-56, 34], 1.4, '#8C7458');
      ball(g, -66.5, 52, 4, 3.2, 0, '#8C7458', { spec: 0.6, lw: 1.5 });
      // 色見本の板
      const ch = rect4(tf(0.32, 38, 44), 0, 0, 34, 7); shadGrad(g, 57, 52, 20, 6, 0.4);
      solid(g, (c) => poly(c, ch), bb(ch), '#D8D2C4', { round: 1, depth: 0.7, spec: 0.3, lw: 1.4, paint(x) { const mm = tf(0.32, 38, 44), cols = ['#F2EEE4', '#9A968C', '#3C3A38', '#C8452E', '#3C8A4A', '#2F5FA8', '#E8C23A']; cols.forEach((c, i) => { poly(x, rect4(mm, 1 + i * 4.6, 1, 4.6, 5)); fill(x, c); }); }, inner(c) { c.fillStyle = 'rgba(232,140,50,0.25)'; c.fillRect(-90, -90, 180, 180); } });
      // カメラのふた（外れて落ちている）
      for (const q of [[-34, 50, 0.3], [20, 58, -0.2]]) { shadGrad(g, q[0] + 2, q[1] + 2, 8, 4, 0.4); solid(g, (c) => ell(c, q[0], q[1], 6.5, 4, q[2]), ebox(q[0], q[1], 6.5, 4), '#9C8468', Object.assign({}, mat, { round: 2.5, depth: -0.9, lw: 1.5 })); }
      // 着陸用の輪（ドーナツ形）
      const ring = (c) => { c.beginPath(); c.ellipse(0, 20, 49, 49 * K * 0.62, 0, 0, TAU); c.ellipse(0, 18, 33, 33 * K * 0.5, 0, 0, TAU, true); };
      solid(g, ring, [-49, -6, 98, 52], '#8E6A4A', Object.assign({}, mat, { round: 6, depth: 1.5, lw: 2, bumpH: 1.2, bump(x) { x.beginPath(); for (let i = 0; i < 28; i++) { const an = i / 28 * TAU; x.moveTo(cos(an) * 30, 19 + sin(an) * 12); x.lineTo(cos(an) * 52, 20 + sin(an) * 27); } line(x, 0.8, '#000000'); } }));
      // 支柱
      for (const sx of [-1, 1]) for (const q of [[30, 14, 20, -2], [18, 26, 12, 4]]) rod(g, [sx * q[0], q[1]], [sx * q[2], q[3]], 2, '#A58A6C');
      // 機器の球
      ball(g, 0, 2, 26, 22, 0, '#B8946C', Object.assign({}, mat, { round: 18, depth: 1.3, spec: 0.7, bumpH: 1, bump(x) { ell(x, 0, 6, 25, 12); line(x, 1.2, '#000000'); for (let i = 0; i < 10; i++) { const an = i / 10 * Math.PI + 0.15; ell(x, cos(an) * 24.5, 6 + sin(an) * 11.5, 1.2, 1.2); fill(x, '#FFFFFF'); } } }));
      // カメラの窓
      for (const sx of [-1, 1]) { const x = sx * 15, y = 13; solid(g, (c) => ell(c, x, y, 5.2, 4.6), ebox(x, y, 5.2, 4.6), '#6C5238', { round: 2, spec: 0.6, lw: 1.4 }); ell(g, x, y + 0.3, 3, 2.7); fill(g, rad(g, x - 0.8, y - 0.8, 0.2, x, y, 3, [0, '#8FB0D8', 0.5, '#1C2238', 1, '#05060C'])); line(g, 0.8); }
      // 歯車のような空力ブレーキ板
      const N = 30, teeth = []; for (let i = 0; i < N * 2; i++) { const an = (i + 0.5) / (N * 2) * TAU, r = i % 2 ? 43 : 38.5; teeth.push([cos(an) * r, -12 + sin(an) * r * K * 0.6]); }
      const disc = (c) => { poly(c, teeth); c.ellipse(0, -11, 13, 13 * K * 0.6, 0, 0, TAU, true); };
      shadGrad(g, 4, -2, 46, 24, 0.5);
      solid(g, disc, [-43, -34, 86, 44], TI, Object.assign({}, mat, { round: 2.5, depth: 0.9, lw: 1.8, bumpH: 1.1,
        paint(x) { x.fillStyle = rad(x, -10, -18, 4, 0, -12, 46, [0, '#E6C8A0', 0.6, '#C29A70', 1, '#9A7450']); x.fillRect(-46, -40, 92, 56); for (let i = 0; i < 9; i++) { const an = U.rand(i * 3 + 80) * TAU, r = 18 + U.rand(i * 3 + 81) * 20; ell(x, cos(an) * r, -12 + sin(an) * r * 0.48, 4 + U.rand(i) * 6, 2 + U.rand(i + 1) * 3); fill(x, 'rgba(70,36,16,0.3)'); } },
        bump(x) { ell(x, 0, -12, 30, 30 * K * 0.6); line(x, 1, '#000000'); ell(x, 0, -12, 21, 21 * K * 0.6); line(x, 1.4, '#FFFFFF'); x.beginPath(); for (let i = 0; i < N; i++) { const an = i / N * TAU; x.moveTo(cos(an) * 31, -12 + sin(an) * 31 * K * 0.6); x.lineTo(cos(an) * 42, -12 + sin(an) * 42 * K * 0.6); } line(x, 0.8, '#000000'); } }));
      // らせんアンテナの筒
      const cyl = (c) => { c.beginPath(); c.ellipse(0, -14, 12.5, 6.2, 0, 0, Math.PI); c.lineTo(-12.5, -34); c.ellipse(0, -34, 12.5, 6.2, 0, Math.PI, TAU); c.closePath(); };
      solid(g, cyl, [-12.5, -41, 25, 34], '#D9BE96', Object.assign({}, mat, { round: 7, depth: 1.2, spec: 0.8, lw: 1.8, bumpH: 1.3, bump(x) { x.beginPath(); for (let i = 0; i < 6; i++) { const y = -31 + i * 3.6; x.moveTo(-13, y - 1.5); x.quadraticCurveTo(0, y + 6.5, 13, y + 1.5); } line(x, 1.3, '#FFFFFF'); }, inner(c) { c.beginPath(); for (let i = 0; i < 6; i++) { const y = -31 + i * 3.6; c.moveTo(-13, y - 1.5); c.quadraticCurveTo(0, y + 6.5, 13, y + 1.5); } line(c, 0.7, 'rgba(70,40,20,0.7)'); } }));
      solid(g, (c) => ell(c, 0, -34, 12.5, 6.2), [-12.5, -40.2, 25, 12.4], '#E8D2AC', Object.assign({}, mat, { round: 3, depth: 0.8, lw: 1.6, bumpH: 0.9, bump(x) { ell(x, 0, -34, 7.5, 3.6); line(x, 1, '#000000'); ell(x, 0, -34, 2.4, 1.3); fill(x, '#FFFFFF'); } }));
      // 熱でこげた色
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = lin(g, 0, -40, 0, 60, [0, 'rgba(255,170,70,0.10)', 1, 'rgba(120,40,10,0.28)']); g.fillRect(-84, -84, 168, 168); g.globalCompositeOperation = 'source-over';
    });
    glint(ctx, -7, -37, 5, t, 6, U.rand(seed) * 0.8);
    // かげろう
    if (t) for (let i = 0; i < 4; i++) { const k = (t * 0.16 + i / 4 + U.rand(seed + i)) % 1; dot(ctx, '255,214,150', -30 + i * 20 + sin(t * 1.3 + i * 2) * 5, 6 - k * 62, 9 + k * 9, 0.2 * sin(Math.PI * k)); }
  });

  // ---------------------------------------------------------------- 水星：メッセンジャーの衝突地点。新しいクレーターと、ちらばった破片
  S.register('wreck', 'mercury', function (ctx, o) {
    const t = o.t || 0, seed = o.seed || 0;
    layer(ctx, 'w:mercury', WB, (g) => {
      // とびちった明るい砂のすじ
      for (let i = 0; i < 22; i++) { const an = i / 22 * TAU + U.rand(i * 3 + 5) * 0.25, L = 46 + U.rand(i * 3 + 6) * 34, w = 2 + U.rand(i * 3 + 7) * 5; g.beginPath(); g.moveTo(cos(an - 0.05) * 26, sin(an - 0.05) * 20); g.lineTo(cos(an) * L, sin(an) * L * 0.8); g.lineTo(cos(an + 0.05) * 26, sin(an + 0.05) * 20); g.closePath(); g.fillStyle = lin(g, cos(an) * 24, sin(an) * 18, cos(an) * L, sin(an) * L * 0.8, [0, 'rgba(236,232,224,0.5)', 1, 'rgba(236,232,224,0)']); g.fill(); }
      ell(g, 0, 0, 44, 34); fill(g, rad(g, 0, 0, 20, 0, 0, 44, [0, 'rgba(226,222,214,0.55)', 1, 'rgba(226,222,214,0)']));
      // クレーター（ふちが盛り上がり、中はへこむ）
      const rim = (c) => { c.beginPath(); c.ellipse(0, 0, 36, 27.5, -0.1, 0, TAU); c.ellipse(0, 0.5, 27, 20, -0.1, 0, TAU, true); };
      solid(g, rim, [-36, -28, 72, 56], '#8C8882', { round: 4.5, depth: 1.5, grain: 0.6, spec: 0.15, rim: 0.2, lw: 0 });
      solid(g, (c) => ell(c, 0, 0.5, 28, 21, -0.1), [-28, -21, 56, 43], '#5A5652', { round: 15, depth: -1.5, grain: 0.7, spec: 0.1, rim: 0, amb: 0.36, lw: 0, paint(x) { ell(x, 2, 2, 12, 8); fill(x, 'rgba(26,24,24,0.6)'); }, bump(x) { for (let i = 0; i < 9; i++) { const an = U.rand(i * 2 + 30) * TAU, r = 6 + U.rand(i * 2 + 31) * 16; ell(x, cos(an) * r, sin(an) * r * 0.75, 1.5 + U.rand(i) * 2.4, 1.2 + U.rand(i + 3) * 1.5); fill(x, '#FFFFFF'); } } });
      // 破片の影
      const sh = (x, y, rx, ry) => shadGrad(g, x + 4, y + 5, rx, ry, 0.55);
      // 日よけの布（白いセラミックの布）の切れはし
      sh(-46, -30, 22, 12);
      const m1 = tf(-0.5, -48, -32), sun = [m1(-18, -10), m1(-4, -13), m1(16, -9), m1(19, 4), m1(8, 11), m1(-6, 8), m1(-17, 10)];
      solid(g, (c) => poly(c, sun), bb(sun), '#EFEBDD', { round: 2.2, depth: 1, spec: 0.25, gloss: 8, grain: 0.35, lw: 1.6, bumpH: 1.6, bump(x) { x.beginPath(); for (let i = -3; i <= 3; i++) { const a = m1(i * 5.5, -14), b = m1(i * 5.5 + 2, 12); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } line(x, 1.1, '#000000'); crinkle(x, bb(sun), 9, 8); }, inner(c) { const a = m1(19, 4), b = m1(8, 11); c.fillStyle = rad(c, a[0], a[1], 1, a[0], a[1], 15, [0, 'rgba(40,30,24,0.8)', 1, 'rgba(40,30,24,0)']); c.fillRect(-90, -90, 180, 180); c.fillStyle = rad(c, b[0], b[1], 1, b[0], b[1], 10, [0, 'rgba(40,30,24,0.6)', 1, 'rgba(40,30,24,0)']); c.fillRect(-90, -90, 180, 180); } });
      rod(g, m1(-20, -12), m1(18, -11), 1.6, '#B8BCC6');
      // 太陽電池パネル（鏡とセルが交互にならぶ）
      sh(46, -34, 24, 13);
      const m2 = tf(0.42, 46, -36), pp = [m2(-21, -11), m2(21, -11), m2(21, 11), m2(-12, 11), m2(-21, 3)];
      panel(g, [m2(-21, -11), m2(21, -11), m2(21, 11), m2(-21, 11)], 6, 3, { seed: 3, paint(x, at) { for (let i = 0; i < 6; i += 2) for (let j = 0; j < 3; j++) { poly(x, [at(i / 6, j / 3), at((i + 1) / 6, j / 3), at((i + 1) / 6, (j + 1) / 3), at(i / 6, (j + 1) / 3)]); fill(x, lin(x, 30, -50, 60, -20, [0, '#F4F8FF', 0.5, '#AEB8CC', 1, '#E4EAF6'])); } x.beginPath(); const a = at(0.62, 0), b = at(0.5, 0.45), d = at(0.7, 1), e = at(0.3, 0.6); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(d[0], d[1]); x.moveTo(b[0], b[1]); x.lineTo(e[0], e[1]); line(x, 0.8, 'rgba(240,244,255,0.9)'); }, bump(x, at) { x.beginPath(); const a = at(0.62, 0), b = at(0.5, 0.45), d = at(0.7, 1), e = at(0.3, 0.6); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(d[0], d[1]); x.moveTo(b[0], b[1]); x.lineTo(e[0], e[1]); line(x, 1.2, '#000000'); } });
      rod(g, m2(21, 0), m2(33, 2), 2, '#B8BCC6');
      // 燃料タンク（へこんだチタンの球）
      sh(40, 34, 16, 9);
      ball(g, 38, 31, 13, 12, 0, '#B9BEC8', { round: 10, spec: 1, gloss: 26, rimRgb: '200,220,255', lw: 1.8, bumpH: 2.4, bump(x) { ell(x, 42, 34, 6, 4.5, 0.5); fill(x, 'rgba(0,0,0,0.8)'); ell(x, 38, 31, 12.4, 3.4, 0.2); line(x, 0.8, '#000000'); }, inner(c) { c.fillStyle = rad(c, 44, 38, 1, 44, 38, 12, [0, 'rgba(60,40,30,0.55)', 1, 'rgba(60,40,30,0)']); c.fillRect(-90, -90, 180, 180); } });
      // 金色の断熱フィルムの切れはし
      for (const q of [[-42, 34, 13, 8, 0.4, 11], [-12, 50, 8, 5, -0.6, 23], [8, -52, 9, 5, 0.9, 37], [62, 6, 6, 4, 0.2, 51]]) { sh(q[0], q[1], q[2], q[3] * 0.8); const mm = tf(q[4], q[0], q[1]), P = [mm(-q[2], -q[3] * 0.6), mm(-q[2] * 0.2, -q[3]), mm(q[2], -q[3] * 0.5), mm(q[2] * 0.7, q[3] * 0.8), mm(-q[2] * 0.1, q[3] * 0.5), mm(-q[2] * 0.8, q[3])]; foil(g, (c) => poly(c, P), bb(P), q[5]); }
      // 磁力計のブームと、小さなかけら
      rod(g, [-64, 12], [-36, 22], 1.6, '#C8CCD4'); rod(g, [-36, 22], [-28, 20], 1.6, '#C8CCD4'); ball(g, -65, 11.5, 3, 3, 0, '#D8DCE4', { lw: 1.3 });
      for (let i = 0; i < 12; i++) { const an = U.rand(i * 4 + 90) * TAU, r = 34 + U.rand(i * 4 + 91) * 38, x = cos(an) * r, y = sin(an) * r * 0.82, s = 1.2 + U.rand(i * 4 + 92) * 2; poly(g, [[x - s, y], [x, y - s], [x + s * 1.2, y + s * 0.3], [x, y + s]]); fill(g, i % 3 ? '#C9CDD6' : '#3A3E4A'); line(g, 0.8); }
    });
    glint(ctx, 39, -41, 6, t, 5.5, U.rand(seed) * 0.8); glint(ctx, -38, 31, 5, t, 7.3, U.rand(seed + 1) * 0.8 + 0.4); glint(ctx, 33, 25, 5, t, 9.1, U.rand(seed + 2) * 0.8 + 0.2);
  });

  // ---------------------------------------------------------------- 地球：スカイラブの破片。こげた酸素タンクが、赤い土にめりこんでいる
  S.register('wreck', 'earth', function (ctx, o) {
    const t = o.t || 0, seed = o.seed || 0;
    const m = tf(-0.35, 0, 2);
    layer(ctx, 'w:earth', WB, (g) => {
      // えぐれた赤い土
      const scar = [m(-74, -4), m(-50, -24), m(-10, -30), m(40, -26), m(66, -8), m(60, 18), m(20, 30), m(-30, 30), m(-66, 18)];
      blob(g, scar.map((q) => [q[0] * 1.12, q[1] * 1.14])); fill(g, rad(g, 0, 0, 30, 0, 0, 84, [0, 'rgba(124,74,46,0.55)', 0.6, 'rgba(124,74,46,0.35)', 1, 'rgba(124,74,46,0)']));
      solid(g, (c) => blob(c, scar), bb(scar, 4), '#7C4A2E', { round: 9, depth: -0.9, grain: 0.9, spec: 0.08, rim: 0, amb: 0.5, lw: 0, paint(x) { for (let i = 0; i < 46; i++) { const c = m(-70 + U.rand(i * 3 + 9) * 140, -28 + U.rand(i * 3 + 10) * 58); ell(x, c[0], c[1], 1 + U.rand(i) * 3.2, 0.8 + U.rand(i + 5) * 1.8, -0.35); fill(x, i % 2 ? 'rgba(70,28,12,0.5)' : 'rgba(214,136,84,0.5)'); } }, bump(x) { x.beginPath(); for (let i = -3; i <= 3; i++) { const a = m(-74, i * 7), b = m(-20, i * 6); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } line(x, 1.6, 'rgba(0,0,0,0.6)'); } });
      // 土の盛り上がり（落ちた向きの先）
      const mound = [m(30, -22), m(58, -18), m(72, 0), m(62, 20), m(34, 24), m(46, 2)];
      solid(g, (c) => blob(c, mound), bb(mound, 4), '#A4562C', { round: 6, depth: 1.3, grain: 0.7, spec: 0.1, rim: 0.2, lw: 0 });
      shadGrad(g, 6, 20, 56, 22, 0.6);
      // タンク（まるい両はしの筒）
      const cap = (c) => { const a = m(-42, -17), b = m(26, -17), d = m(26, 17), e = m(-42, 17), q1 = m(52, -17), q2 = m(52, 17), q3 = m(-64, 17), q4 = m(-64, -17); c.beginPath(); c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.bezierCurveTo(q1[0], q1[1], q2[0], q2[1], d[0], d[1]); c.lineTo(e[0], e[1]); c.bezierCurveTo(q3[0], q3[1], q4[0], q4[1], a[0], a[1]); c.closePath(); };
      solid(g, cap, [-66, -40, 120, 84], '#7C7A78', { round: 15, depth: 1.35, spec: 0.75, gloss: 18, grain: 0.3, rimRgb: '200,214,236', lw: 2.2, bumpH: 1.5,
        paint(x) {
          // 熱で変色した金属（青むらさき → わら色）と、すす
          const a = m(-60, 0), b = m(46, 0); x.fillStyle = lin(x, a[0], a[1], b[0], b[1], [0, '#8E8C8A', 0.3, '#A49C8E', 0.5, '#B48A5C', 0.66, '#7A5E86', 0.8, '#4A5078', 1, '#2C2A30']); x.fillRect(-90, -90, 180, 180);
          for (let i = 0; i < 18; i++) { const c = m(-58 + U.rand(i * 3 + 50) * 100, -16 + U.rand(i * 3 + 51) * 32), r = 4 + U.rand(i * 3 + 52) * 10; ell(x, c[0], c[1], r, r * 0.6, -0.35); fill(x, rad(x, c[0], c[1], 0, c[0], c[1], r, [0, i % 3 ? 'rgba(24,20,20,0.55)' : 'rgba(160,82,40,0.5)', 1, 'rgba(24,20,20,0)'])); }
        },
        bump(x) {
          // 溶接のつぎ目と、帯
          for (const u of [-30, -6, 18]) { const a = m(u, -18), b = m(u, 18); poly(x, [a, b], true); line(x, 2.2, '#FFFFFF'); poly(x, [m(u + 1.6, -18), m(u + 1.6, 18)], true); line(x, 0.8, '#000000'); }
          const a = m(-58, -2), b = m(44, -2); poly(x, [a, b], true); line(x, 0.8, '#000000');
          for (let i = 0; i < 6; i++) { const c = m(-50 + U.rand(i + 70) * 86, -12 + U.rand(i + 76) * 24); ell(x, c[0], c[1], 2.5 + U.rand(i) * 3, 2 + U.rand(i + 1) * 2); fill(x, 'rgba(0,0,0,0.6)'); }
        } });
      // 口金（フランジ）
      const f = m(6, -3); solid(g, (c) => ell(c, f[0], f[1], 8.5, 7, -0.35), ebox(f[0], f[1], 8.5, 7), '#9A9896', { round: 2.5, depth: 1.4, spec: 0.9, lw: 1.6, bumpH: 1.2, bump(x) { for (let i = 0; i < 8; i++) { const an = i / 8 * TAU; ell(x, f[0] + cos(an) * 6.2, f[1] + sin(an) * 5, 0.9, 0.9); fill(x, '#FFFFFF'); } } });
      ell(g, f[0], f[1], 3.6, 3, -0.35); fill(g, rad(g, f[0] - 1, f[1] - 1, 0.3, f[0], f[1], 3.6, [0, '#3A3836', 1, '#08080A'])); line(g, 1);
      // はがれかけた断熱材（ガラス繊維）
      const ins = [m(-52, -17), m(-38, -21), m(-26, -17), m(-30, -6), m(-40, -2), m(-50, -8)];
      solid(g, (c) => poly(c, ins), bb(ins), '#E8DCB8', { round: 2, depth: 1.2, grain: 0.9, spec: 0.1, lw: 1.5, bumpH: 1.3, bump(x) { crinkle(x, bb(ins), 4, 7); } });
      const ins2 = [m(26, 6), m(40, 8), m(44, 17), m(32, 20), m(24, 15)];
      solid(g, (c) => poly(c, ins2), bb(ins2), '#D8CCA8', { round: 2, depth: 1.2, grain: 0.9, spec: 0.1, lw: 1.5 });
      // めりこんだはしに、かぶさる土
      const dirt = [m(34, -24), m(52, -14), m(60, 2), m(52, 18), m(38, 24), m(48, 4), m(44, -10)];
      solid(g, (c) => blob(c, dirt), bb(dirt, 4), '#B4622E', { round: 4, depth: 1.2, grain: 0.8, spec: 0.1, rim: 0.2, lw: 0 });
      // ちらばった小さな破片
      for (const q of [[-56, 36, 9, 5, 0.5, 7], [-22, -46, 7, 4, -0.3, 19]]) { shadGrad(g, q[0] + 3, q[1] + 3, q[2], q[3], 0.5); const mm = tf(q[4], q[0], q[1]), P = [mm(-q[2], -q[3] * 0.4), mm(-q[2] * 0.1, -q[3]), mm(q[2], -q[3] * 0.3), mm(q[2] * 0.6, q[3]), mm(-q[2] * 0.6, q[3] * 0.7)]; solid(g, (c) => poly(c, P), bb(P), '#5E5C60', { round: 2, depth: 1.1, spec: 0.7, grain: 0.3, lw: 1.5, bumpH: 1.6, bump(x) { crinkle(x, bb(P), q[5], 6); } }); }
      // 草（動かないぶん）
      for (const q of [[-68, -26], [62, 40], [-10, 48], [72, -32], [-74, 30]]) { g.beginPath(); for (let i = -3; i <= 3; i++) { g.moveTo(q[0] + i * 0.8, q[1]); g.quadraticCurveTo(q[0] + i * 1.5, q[1] - 4.5, q[0] + i * 2.7, q[1] - 6.5 - (3 - abs(i)) * 1.1); } line(g, 1.9, 'rgba(30,36,14,0.85)'); line(g, 0.9, q[0] > 0 ? '#CFC878' : '#A9BE66'); }
    });
    // 草が風にゆれる
    ctx.beginPath(); for (const q of [[-42, 46, 0], [50, -42, 1.7]]) { const sw = sin(t * 1.8 + q[2] + seed) * 1.8; for (let i = -2; i <= 2; i++) { ctx.moveTo(q[0] + i * 1, q[1]); ctx.quadraticCurveTo(q[0] + i * 1.8 + sw * 0.4, q[1] - 5, q[0] + i * 3.2 + sw, q[1] - 7.5 - (2 - abs(i)) * 1.4); } } line(ctx, 1.9, 'rgba(30,36,14,0.85)'); line(ctx, 0.9, '#B9C870');
    glint(ctx, -30, 0, 6, t, 6.5, U.rand(seed) * 0.8);
  });

  // ---------------------------------------------------------------- 木星：ガリレオのプローブ（想像図）。パラシュートで雲の中をおりていく
  S.register('wreck', 'jupiter', function (ctx, o) {
    const t = o.t || 0, seed = o.seed || 0, sw = sin(t * 0.9 + seed) * 0.07, bob = sin(t * 0.7 + seed) * 2.5;
    if (!o.icon) { shad(ctx, 26, 62 + bob * 0.3, 34, 12, 0.3); shad(ctx, 10, 34 + bob * 0.3, 44, 16, 0.2); }
    ctx.translate(0, bob);
    const px = sin(t * 0.9 + seed - 0.9) * 3.5, PY = 46, cx = sw * 60, CY = -30;       // プローブと、かさの中心
    // つりひも
    ctx.beginPath(); for (let i = 0; i < 9; i++) { const u = i / 8 * 2 - 1, ex = cx + u * 47, ey = CY + 13 + Math.sqrt(1 - u * u * 0.96) * 17; ctx.moveTo(px, PY - 12); ctx.lineTo(ex, ey); } line(ctx, 0.9, 'rgba(250,244,230,0.85)');
    ctx.beginPath(); ctx.moveTo(px, PY - 4); ctx.lineTo(px, PY - 13); line(ctx, 2.4); line(ctx, 1.2, '#E4E0D4');
    // プローブ本体（降下モジュール）
    ctx.save(); ctx.translate(px, PY); ctx.rotate(px * 0.02);
    layer(ctx, 'w:jupiter:probe', [-26, -22, 52, 44], (g) => {
      // うしろのカバー（丸いふた）と、胴
      ball(g, 0, 3, 22, 16.5, 0, '#C9CCD2', { round: 12, depth: 1.3, spec: 0.9, gloss: 24, rimRgb: '255,220,180', lw: 2, bumpH: 1.2, paint(x) { x.fillStyle = lin(x, 0, -14, 0, 20, [0, '#E6E8EC', 0.5, '#B8BCC4', 1, '#6E6258']); x.fillRect(-24, -16, 48, 38); }, bump(x) { ell(x, 0, 4, 21.5, 9); line(x, 1, '#000000'); for (let i = 0; i < 12; i++) { const an = i / 12 * Math.PI + 0.13; ell(x, cos(an) * 20, 4.5 + sin(an) * 8.6, 1, 1); fill(x, '#FFFFFF'); } } });
      const top = (c) => ell(c, 0, -2, 17, 10.5); foil(g, top, [-17, -12.5, 34, 21], 61, { round: 6, depth: 1 });
      // アンテナと計器の窓
      solid(g, (c) => ell(c, 0, -4, 7, 4.4), [-7, -8.4, 14, 8.8], '#EEF0F4', { round: 2.5, depth: -0.9, spec: 0.5, lw: 1.4 });
      rod(g, [0, -4], [0, -10], 1.2, '#D8DCE4'); ball(g, 0, -10.5, 1.8, 1.8, 0, '#E8ECF2', { lw: 1.1 });
      for (const q of [[-12.5, 8], [12.5, 8], [0, 12]]) { ell(g, q[0], q[1], 2.6, 2.1); fill(g, rad(g, q[0] - 0.6, q[1] - 0.6, 0.2, q[0], q[1], 2.6, [0, '#8FC0E8', 0.5, '#1E2C58', 1, '#070A18'])); line(g, 0.9); }
      // 熱でこげたふち
      g.globalCompositeOperation = 'source-atop'; g.fillStyle = lin(g, 0, 6, 0, 20, [0, 'rgba(60,28,12,0)', 1, 'rgba(60,28,12,0.6)']); g.fillRect(-26, 6, 52, 16); g.globalCompositeOperation = 'source-over';
    });
    led(ctx, -7, 0.5, '255,90,70', t, 2.4, 10);
    ctx.restore();
    // パラシュートのかさ
    ctx.save(); ctx.translate(cx, CY); ctx.rotate(sw * 0.8); ctx.scale(1 + sin(t * 2.1 + seed) * 0.012, 1 - sin(t * 2.1 + seed) * 0.02);
    layer(ctx, 'w:jupiter:chute', [-54, -44, 108, 82], (g) => {
      const N = 14, hem = []; for (let i = 0; i < N * 2; i++) { const an = (i + 0.5) / (N * 2) * TAU, r = i % 2 ? 1 : 0.955; hem.push([cos(an) * 50 * r, -4 + sin(an) * 35 * r]); }
      const AX = -5, AY = -13;       // かさのてっぺん（少し奥にずれて見える）
      solid(g, (c) => blob(c, hem, 0.9), [-50, -39, 100, 70], '#F4EBD8', { round: 22, depth: 1.25, spec: 0.3, gloss: 10, rim: 0.6, rimRgb: '255,214,170', amb: 0.5, lw: 2, bumpH: 2.2,
        paint(x) { for (let i = 0; i < N; i++) { const a0 = i / N * TAU, a1 = (i + 1) / N * TAU; x.beginPath(); x.moveTo(AX, AY); x.lineTo(cos(a0) * 54, -4 + sin(a0) * 38); x.lineTo(cos(a1) * 54, -4 + sin(a1) * 38); x.closePath(); x.fillStyle = i % 2 ? '#F28C3A' : '#FBF4E4'; x.fill(); } ell(x, 0, -4, 50, 35); line(x, 5, 'rgba(200,96,40,0.35)'); },
        bump(x) { x.beginPath(); for (let i = 0; i < N; i++) { const an = i / N * TAU; x.moveTo(AX, AY); x.lineTo(cos(an) * 54, -4 + sin(an) * 38); } line(x, 2.4, 'rgba(0,0,0,0.85)'); },
        inner(c) { c.beginPath(); for (let i = 0; i < N; i++) { const an = i / N * TAU; c.moveTo(AX, AY); c.lineTo(cos(an) * 54, -4 + sin(an) * 38); } line(c, 0.7, 'rgba(90,50,24,0.55)'); } });
      // てっぺんの空気ぬき穴
      ell(g, AX, AY, 6.5, 4.6); fill(g, rad(g, AX, AY, 1, AX, AY, 6.5, [0, '#1A1418', 1, '#4A3428'])); line(g, 1.6);
      ell(g, AX, AY, 9, 6.4); line(g, 1, 'rgba(120,70,36,0.7)');
    });
    ctx.restore();
    // かさの前がわのひも
    ctx.beginPath(); for (let i = 1; i < 8; i += 2) { const u = i / 8 * 2 - 1; ctx.moveTo(px + u * 3, PY - 10); ctx.lineTo(cx + u * 44, CY + 30 - abs(u) * 6); } line(ctx, 0.8, 'rgba(255,250,240,0.5)');
  });

  // ---------------------------------------------------------------- 土星：カッシーニ（想像図）。大きな白いアンテナと、金色の胴
  S.register('wreck', 'saturn', function (ctx, o) {
    const t = o.t || 0, seed = o.seed || 0, bob = sin(t * 0.6 + seed) * 2.5, heat = 0.5 + 0.5 * sin(t * 3.1 + seed);
    if (!o.icon) shad(ctx, 22, 60 + bob * 0.3, 52, 15, 0.28);
    ctx.translate(0, bob); ctx.rotate(sin(t * 0.4 + seed) * 0.025);
    const m = tf(0.62, -4, -2);       // 機体の軸（アンテナが左上、エンジンが右下）
    // 大気にふれて光りはじめた、進む先
    const hp = m(0, 62); dot(ctx, '255,150,70', hp[0], hp[1], 30 + heat * 8, 0.3 + heat * 0.2);
    layer(ctx, 'w:saturn', WB, (g) => {
      // 磁力計のブーム（長いトラス）
      const b0 = m(-10, 14), b1 = m(-74, 30); rod(g, b0, b1, 2.2, '#C9CDD6');
      g.beginPath(); for (let i = 0; i < 11; i++) { const a = m(-12 - i * 6, 12 + i * 1.5 + (i % 2 ? 2.4 : -2.4)), b = m(-18 - i * 6, 13.5 + i * 1.5 + (i % 2 ? -2.4 : 2.4)); g.moveTo(a[0], a[1]); g.lineTo(b[0], b[1]); } line(g, 0.8, 'rgba(230,234,242,0.9)');
      // 電波・プラズマ波アンテナ（3 本の細い棒）
      rod(g, m(8, 20), m(58, -6), 1.1, '#D8DCE4'); rod(g, m(8, 20), m(52, 40), 1.1, '#D8DCE4'); rod(g, m(-8, 22), m(-34, 58), 1.1, '#D8DCE4');
      // 原子力電池（黒いひれつきの筒）3 本
      for (const q of [[-13, 44, -0.5], [13, 44, 0.5], [0, 50, 0]]) { const mm = (x, y) => m(q[0] + x * cos(q[2]) - y * sin(q[2]), q[1] + x * sin(q[2]) + y * cos(q[2])), P = [mm(-3.6, 0), mm(3.6, 0), mm(3.6, 22), mm(-3.6, 22)]; solid(g, (c) => rpoly(c, P, 2), bb(P), '#3C404C', { round: 3, depth: 1.4, spec: 0.7, gloss: 20, lw: 1.5, bumpH: 1.5, bump(x) { x.beginPath(); for (let i = 1; i < 8; i++) { const a = mm(-4, i * 2.7), b = mm(4, i * 2.7); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } line(x, 1, '#FFFFFF'); } }); }
      // メインエンジン（2 つのノズル）
      for (const sx of [-5.5, 5.5]) { const c = m(sx, 56); solid(g, (cc) => ell(cc, c[0], c[1], 5.6, 4.6, 0.6), ebox(c[0], c[1], 5.6, 4.6), '#8A7E78', { round: 3, depth: -1.2, spec: 0.6, lw: 1.5 }); ell(g, c[0], c[1], 2.4, 2, 0.6); fill(g, '#15110F'); }
      // 胴（金色の断熱フィルムでつつまれた筒）
      const bodyP = rect4(m, -14, -8, 28, 60); foil(g, (c) => rpoly(c, bodyP, 5), bb(bodyP), 71, { round: 9, depth: 1.3, lw: 2 });
      const band = rect4(m, -14.5, 14, 29, 5); solid(g, (c) => poly(c, band), bb(band), '#D8DCE4', { round: 1.5, depth: 1.2, spec: 0.8, lw: 1.3 });
      for (const q of [[-9, 26, 7, 9], [3, 34, 8, 7]]) { const P = rect4(m, q[0], q[1], q[2], q[3]); solid(g, (c) => rpoly(c, P, 1.2), bb(P), '#2E3240', { round: 1.5, depth: 1.2, spec: 0.7, lw: 1.2 }); }
      // ホイヘンス（横についた金色の円盤形の着陸機）
      const hy = m(21, 12);
      foil(g, (c) => ell(c, hy[0], hy[1], 13, 12, 0.6), ebox(hy[0], hy[1], 13, 12), 83, { round: 9, depth: 1.3, lw: 1.8, col: '#E2B24A' });
      ell(g, hy[0], hy[1], 6.5, 6, 0.6); line(g, 1, 'rgba(110,70,16,0.7)'); ell(g, hy[0], hy[1], 2, 1.8); fill(g, '#6A4A18');
      // 高利得アンテナ（白い大きな皿）
      const hg = m(0, -26);
      shadGrad(g, hg[0] + 8, hg[1] + 12, 34, 26, 0.35);
      dishAnt(g, hg[0], hg[1], 36, 31, 0.62, { lw: 2.2, inner(c) { c.fillStyle = rad(c, hg[0] + 8, hg[1] + 8, 4, hg[0], hg[1], 38, [0, 'rgba(255,224,170,0.28)', 1, 'rgba(255,224,170,0)']); c.fillRect(-90, -90, 180, 180); } });
      // 副反射鏡と、それを支える 3 本の柱
      const fd = [hg[0] - 4, hg[1] - 6];
      for (let i = 0; i < 3; i++) { const an = i / 3 * TAU + 0.5; rod(g, [hg[0] + cos(an) * 22, hg[1] + sin(an) * 19], fd, 1.3, '#C9CDD6'); }
      ball(g, fd[0], fd[1], 6, 5.4, 0, '#E8ECF2', { spec: 0.9, lw: 1.5 }); ell(g, fd[0], fd[1], 2.4, 2.1); fill(g, '#5A6070');
    });
    const hg = m(0, -26), gk = ((t / 6.5 + U.rand(seed) * 0.8) % 1);
    if (gk < 0.3) { const s = sin(Math.PI * gk / 0.3), u = gk / 0.3 * 2 - 1; dot(ctx, '255,255,255', hg[0] + u * 22, hg[1] - 6 + u * 8, 13 * s, 0.6 * s, 20 * s); star4(ctx, hg[0] + u * 22, hg[1] - 6 + u * 8, 6 * s, 0.9); }
    // 火花が後ろへ流れる
    if (t) for (let i = 0; i < 4; i++) { const k = (t * 0.5 + i / 4 + U.rand(seed + i)) % 1, a = m(-8 + i * 5 + sin(i * 9) * 4, 60 - k * 34); dot(ctx, '255,190,110', a[0] + (i % 2 ? 14 : -12) * k, a[1], 4 * (1 - k), 0.8 * (1 - k)); }
    led(ctx, m(-8, 30)[0], m(-8, 30)[1], '120,255,170', t, 3.2, 8);
  });

  // ---------------------------------------------------------------- 天王星・海王星：なぞの探査機の残骸（架空）
  // どこの星のものとも分からない形にしてある：輪の形の船体、3 枚の帆、まん中で光りつづける結晶
  function mystery(planet, tint, glowRgb, ang) {
    S.register('wreck', planet, function (ctx, o) {
      const t = o.t || 0, seed = o.seed || 0, bob = sin(t * 0.65 + seed) * 2.5, pulse = 0.5 + 0.5 * sin(t * 1.5 + seed), nep = planet === 'neptune';
      shad(ctx, 20, 58 + bob * 0.3, 50, 14, 0.3);
      ctx.translate(0, bob); ctx.rotate(sin(t * 0.45 + seed) * 0.03);
      const m = tf(ang, 0, -2), K = 0.74;
      const E = (x, y) => m(x, y * K);
      layer(ctx, 'w:' + planet, WB, (g) => {
        // 帆（うすい膜。1 枚はやぶれている）
        const sail = (a0, len, torn, sd) => {
          const c = cos(a0), s = sin(a0), P = torn ? [E(c * 30 - s * 9, s * 30 + c * 9), E(c * (len * 0.62) - s * 17, s * (len * 0.62) + c * 17), E(c * (len * 0.74) - s * 6, s * (len * 0.74) + c * 6), E(c * (len * 0.52), s * (len * 0.52)), E(c * (len * 0.66) + s * 9, s * (len * 0.66) - c * 9), E(c * (len * 0.42) + s * 14, s * (len * 0.42) - c * 14), E(c * 30 + s * 9, s * 30 - c * 9)] : [E(c * 30 - s * 9, s * 30 + c * 9), E(c * (len * 0.62) - s * 17, s * (len * 0.62) + c * 17), E(c * len, s * len), E(c * (len * 0.62) + s * 17, s * (len * 0.62) - c * 17), E(c * 30 + s * 9, s * 30 - c * 9)];
          const b = bb(P), a = E(c * 30, s * 30), e = E(c * len, s * len);
          solid(g, (cc) => poly(cc, P), b, tint, { round: 1.5, depth: 0.8, spec: 1, gloss: 16, rim: 0.4, amb: 0.5, lw: 1.5, bumpH: 1.2,
            paint(x) { x.fillStyle = lin(x, a[0], a[1], e[0], e[1], [0, '#3A2E7A', 0.35, tint, 0.7, '#7AE0D4', 1, '#F2C8FF']); x.fillRect(-90, -90, 180, 180); x.beginPath(); for (let i = 1; i < 6; i++) { const u = i / 6, p0 = E(c * lerp(30, len, u) - s * 18, s * lerp(30, len, u) + c * 18), p1 = E(c * lerp(30, len, u) + s * 18, s * lerp(30, len, u) - c * 18); x.moveTo(p0[0], p0[1]); x.lineTo(p1[0], p1[1]); } line(x, 0.7, 'rgba(255,255,255,0.5)'); },
            bump(x) { crinkle(x, b, sd, 12); poly(x, [a, e], true); line(x, 1.4, '#FFFFFF'); } });
          rod(g, a, e, 1.4, '#E4E0F0');
        };
        sail(2.2, 76, false, 5); sail(-2.0, 70, nep, 17); sail(0.15, 74, !nep, 29);
        // 輪の形の船体
        const ring = (c) => { c.beginPath(); const p = m(0, 0); c.ellipse(p[0], p[1], 34, 34 * K, ang, 0, TAU); c.ellipse(p[0], p[1] - 1.5, 21, 21 * K * 0.92, ang, 0, TAU, true); };
        solid(g, ring, [-36, -34, 72, 64], '#D8DAE6', { round: 6, depth: 1.6, spec: 0.9, gloss: 26, rimRgb: glowRgb, rim: 0.8, lw: 2, bumpH: 1.3,
          paint(x) { x.fillStyle = lin(x, -30, -26, 30, 26, [0, '#F2F2FA', 0.5, '#C4C6D8', 1, '#8C8EA8']); x.fillRect(-40, -40, 80, 76); for (let i = 0; i < 6; i++) { const an = i / 6 * TAU + 0.4, p = E(cos(an) * 27.5, sin(an) * 27.5); ell(x, p[0], p[1], 5, 3.4, an + ang); fill(x, i % 2 ? '#3A3C58' : tint); } },
          bump(x) { x.beginPath(); for (let i = 0; i < 18; i++) { const an = i / 18 * TAU, a = E(cos(an) * 20, sin(an) * 20), b = E(cos(an) * 35, sin(an) * 35); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); } line(x, 0.8, '#000000'); for (let i = 0; i < 6; i++) { const an = i / 6 * TAU + 0.4, p = E(cos(an) * 27.5, sin(an) * 27.5); ell(x, p[0], p[1], 5.6, 4, an + ang); line(x, 1, '#FFFFFF'); } },
          inner(c) {
            // どの文字とも分からない記号
            const gl = (an, k) => { const p = E(cos(an) * 27.5, sin(an) * 27.5); c.save(); c.translate(p[0], p[1]); c.rotate(an + ang + Math.PI / 2); c.beginPath(); if (k === 0) { c.arc(0, 0, 1.8, 0.4, TAU - 0.4); c.moveTo(-2.6, 2.6); c.lineTo(2.6, 2.6); } else if (k === 1) { c.moveTo(-2.4, -2); c.lineTo(0, 2); c.lineTo(2.4, -2); c.moveTo(0, -2.6); c.lineTo(0, -0.6); } else { c.moveTo(-2.6, -1.4); c.lineTo(2.6, -1.4); c.moveTo(-2.6, 1.4); c.lineTo(0.6, 1.4); c.moveTo(2.2, 1.4); c.arc(2, 1.4, 0.3, 0, TAU); } line(c, 0.9, 'rgba(' + glowRgb + ',0.95)'); c.restore(); };
            gl(0.4, 0); gl(0.4 + TAU / 3, 1); gl(0.4 + TAU * 2 / 3, 2);
            const f = E(-20, 16); c.fillStyle = rad(c, f[0], f[1], 2, f[0], f[1], 26, [0, 'rgba(250,255,255,0.75)', 1, 'rgba(250,255,255,0)']); c.fillRect(-40, -40, 80, 76);   // 霜
          } });
        // 結晶をささえる 3 本の柱
        for (let i = 0; i < 3; i++) { const an = i / 3 * TAU + 1.1; rod(g, E(cos(an) * 21, sin(an) * 21), [m(0, 0)[0], m(0, 0)[1] - 5], 1.6, '#B8BAD0'); }
        // 切れたケーブル
        const c0 = E(30, 14), c1 = E(52, 34); g.beginPath(); g.moveTo(c0[0], c0[1]); g.bezierCurveTo(c0[0] + 10, c0[1] + 2, c1[0] - 12, c1[1] + 6, c1[0], c1[1]); line(g, 2.6); g.beginPath(); g.moveTo(c0[0], c0[1]); g.bezierCurveTo(c0[0] + 10, c0[1] + 2, c1[0] - 12, c1[1] + 6, c1[0], c1[1]); line(g, 1.3, '#6A6C88');
      });
      // まん中の結晶（まだ光っている）
      const cc = m(0, 0), cy = cc[1] - 6 + sin(t * 1.1 + seed) * 1.2;
      dot(ctx, glowRgb, cc[0], cy, 22 + pulse * 10, 0.4 + pulse * 0.35);
      ctx.translate(cc[0], cy);
      layer(ctx, 'w:' + planet + ':core', [-11, -15, 22, 30], (g) => {
        const P = [[0, -13], [8, -5], [8, 5], [0, 13], [-8, 5], [-8, -5]], cg = glowRgb.split(',').map(Number), hex = '#' + cg.map((v) => ('0' + Math.round(v * 0.8).toString(16)).slice(-2)).join('');
        solid(g, (c) => poly(c, P), bb(P), hex, { round: 4, depth: 1.4, spec: 1.2, gloss: 40, rim: 1, rimRgb: '255,255,255', amb: 0.62, lw: 1.7, bumpH: 2.2, bump(x) { poly(x, [[0, -13], [0, 13]], true); line(x, 3, '#FFFFFF'); poly(x, [[-8, -5], [0, -2], [8, -5]], true); line(x, 1, '#000000'); poly(x, [[-8, 5], [0, 2], [8, 5]], true); line(x, 1, '#000000'); }, inner(c) { c.fillStyle = rad(c, 0, 0, 1, 0, 0, 10, [0, 'rgba(255,255,255,0.85)', 1, 'rgba(255,255,255,0)']); c.fillRect(-10, -14, 20, 28); } });
      });
      ctx.translate(-cc[0], -cy);
      star4(ctx, cc[0] - 2, cy - 3, 3 + pulse * 5, 0.9);
      // 帆のきれはしが、ひらひらする
      const fp = nep ? E(cos(-2.0) * 36, sin(-2.0) * 36) : E(cos(0.15) * 38, sin(0.15) * 38);
      ctx.save(); ctx.translate(fp[0], fp[1]); ctx.rotate(nep ? -1.9 : -0.6); ctx.beginPath(); tent(ctx, 0, 0, 24, 8, t, seed, 3, { sp: nep ? 7 : 2.2, wl: 4, taper: 0.5 }); tent(ctx, 6, -2, 17, 6, t, seed + 2, 2.5, { sp: nep ? 8 : 2.6, wl: 4, taper: 0.5 }); tfill(ctx, tint, 1.4); ctx.restore();
      // ただよう光のつぶ
      if (t) for (let i = 0; i < 4; i++) { const k = (t * 0.2 + i / 4 + U.rand(seed + i)) % 1, an = i * 1.7 + t * 0.3; dot(ctx, glowRgb, cc[0] + cos(an) * (10 + k * 26), cy + sin(an) * (6 + k * 16) - k * 10, 3.5 * sin(Math.PI * k), 0.9 * sin(Math.PI * k)); }
    });
  }
  mystery('uranus', '#4FBFC8', '130,255,236', 0.5);
  mystery('neptune', '#4A68E0', '170,160,255', -0.35);
})();
