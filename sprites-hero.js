/* 惑星図鑑 — 主人公の絵
 *
 * sprites.js（土台）に 3 つの絵を登録します。
 *   'hero'        地表を真上から見たすがた（歩く・泳ぐ・グライダー・ジェット）
 *   'hero-front'  装備画面などに出す、正面の全身図
 *   'face'        ヘルメットごしの顔だけの絵（気分で表情が変わる）
 *
 * どれも o.look（game.js の loadout() が返す色と装備）で見た目が変わります。
 * 光は、地形と同じく左上から当たります。向きを変えても、てかりは左上に残ります。
 *
 * 顔は o.look.face でえらびます（smile / brave / gentle / freckle / glasses / beard / wink / sleepy。
 * 知らない名前や未指定は smile）。K-7 は同じ名前の「画面の顔」になります。
 * 'face' と 'hero-front' は、気分 o.happy / o.hurt / o.alert / o.talk（どれも 0〜1）で表情が変わります。
 */
(function () {
  'use strict';
  const S = window.PlanetSprites;
  if (!S) return;

  const TAU = Math.PI * 2;
  const INK = 'rgba(16,19,28,0.86)';
  const INK_SOFT = 'rgba(16,19,28,0.42)';
  const LIGHT = [-0.64, -0.77];                      // 画面上での光の向き（左上）
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

  // ---------------------------------------------------------------- 色
  function rgb(h) {
    h = String(h || '');
    if (/^#[0-9a-f]{6}$/i.test(h)) { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; }
    if (/^#[0-9a-f]{3}$/i.test(h)) return [1, 2, 3].map((i) => parseInt(h[i] + h[i], 16));
    const m = h.match(/(\d+)[^\d]+(\d+)[^\d]+(\d+)/);
    return m ? [+m[1], +m[2], +m[3]] : null;
  }
  const mix = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];
  const tone = (c, k) => (k >= 0 ? mix(c, [255, 255, 255], k) : mix(c, [8, 10, 18], -k));
  const css = (c, a) => (a === undefined ? 'rgb(' : 'rgba(') + Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]) + (a === undefined ? ')' : ',' + a + ')');
  // 1 つの色から、明るい面・中間・影・いちばん暗いところを作る
  function ramp(c) {
    return { c, hh: css(tone(c, 0.78)), h: css(tone(c, 0.42)), m: css(c), l: css(tone(c, -0.34)), d: css(tone(c, -0.58)) };
  }
  const same = (a, b) => String(a || '').toLowerCase() === b;
  const lum = (c) => c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  const trio = (c) => Math.round(c[0]) + ',' + Math.round(c[1]) + ',' + Math.round(c[2]);

  // o.look（色と装備）から、絵に使う色の一式を作る。同じ見た目なら同じものを返す
  let faceOf = null;                                 // 顔の色の一式を作る（下の「顔」のところで決める）
  const palettes = new Map();
  let paletteCount = 0;
  function palette(look) {
    const L = look || {};
    const g = L.gear || {};
    const key = L.suit + '|' + L.shade + '|' + L.accent + '|' + L.head + '|' + L.headR + '|' + L.visor + '|' + L.pack + '|' + L.boot + '|' + L.antenna + '|' + L.ring + '|' + L.jet + '|' + L.robot + '|' + g.helmet + '|' + g.suit + '|' + g.pack + '|' + g.boots + '|' + L.face;
    let p = palettes.get(key);
    if (p) return p;
    const suit = rgb(L.suit) || [242, 243, 247];
    const shade = rgb(L.shade) || tone(suit, -0.2);
    const accent = rgb(L.accent) || [111, 168, 255];
    const robot = L.robot !== undefined ? !!L.robot : !!L.antenna || (L.headR !== undefined && L.headR !== '50%');
    const visor = rgb(L.visor) || (robot ? accent : [27, 34, 51]);
    const pack = rgb(L.pack) || [174, 180, 193];
    const boot = rgb(L.boot) || tone(shade, -0.3);
    const lamp = lum(accent) < 110 ? tone(accent, 0.55) : accent;      // 暗い色のときも、あかりは見えるように
    p = {
      id: ++paletteCount, robot,
      gold: g.helmet ? g.helmet === 'gold' : !robot && visor[0] > 170 && visor[1] > 120 && visor[2] < 150,
      ring: g.helmet ? g.helmet === 'ring' : !!L.ring,
      suitKind: g.suit || (same(L.accent, '#ff7a3d') ? 'heat' : same(L.suit, '#d9b88c') ? 'storm' : 'std'),
      packKind: g.pack || (L.jet || same(L.pack, '#e0564a') ? 'jet' : same(L.pack, '#3f5fd8') ? 'deep' : 'std'),
      bootKind: g.boots || (same(L.boot, '#7a5230') ? 'trek' : same(L.boot, '#8fd3d6') ? 'ice' : 'std'),
      suit: ramp(suit), shade: ramp(shade), accent: ramp(accent),
      head: ramp(rgb(L.head) || (robot ? [213, 218, 227] : [255, 255, 255])),
      visor: ramp(visor), pack: ramp(pack), boot: ramp(boot),
      glove: ramp(mix(shade, [40, 46, 62], 0.42)),
      metal: ramp([176, 184, 198]), dark: ramp([58, 64, 80]), wing: ramp([214, 220, 232]),
      lampRgb: trio(lamp), lampHot: css(tone(lamp, 0.55)), lampDim: css(tone(lamp, -0.25)),
      visorRgb: trio(visor), visorHot: css(tone(visor, 0.6)),
      beat: css(tone(lamp, 0.3)),
      face: faceOf(L.face)
    };
    if (palettes.size > 120) palettes.clear();
    palettes.set(key, p);
    return p;
  }

  // ---------------------------------------------------------------- とっておく絵
  // 動かない部分は、光の向きごとに 1 回だけ描いてとっておき、毎回はそれを貼るだけにする。
  // 土台の cache() は消さないので、装備を何度も変えても増えすぎないよう、ここで古いものから捨てる
  const kept = new Map();
  let keptBytes = 0;
  const CAP = 30e6;
  const DIRS = 24;                                   // 光の向きのきざみ
  const TIERS = [0.4, 0.75, 1.25, 2, 3];             // とっておく絵の細かさ（画面の倍率に合わせる）
  function keep(key, x, y, w, h, sc, draw) {
    let k = kept.get(key);
    if (k) return k;
    const c = document.createElement('canvas');
    c.width = Math.ceil(w * sc); c.height = Math.ceil(h * sc);
    const g = c.getContext('2d');
    g.scale(c.width / w, c.height / h); g.translate(-x, -y);
    draw(g);
    k = { c, x, y, w, h, n: c.width * c.height * 4 };
    keptBytes += k.n; kept.set(key, k);
    if (keptBytes > CAP) {
      for (const e of kept) { if (keptBytes <= CAP * 0.6 || e[0] === key) break; kept.delete(e[0]); keptBytes -= e[1].n; }
    }
    return k;
  }
  const put = (ctx, k, x, y) => ctx.drawImage(k.c, k.x + x, k.y + y, k.w, k.h);
  let lastScale = 1;                                 // いま描いている絵の、画面での倍率
  function tierOf(ctx) {
    let s = 1;
    if (ctx.getTransform) { const m = ctx.getTransform(); s = Math.sqrt(m.a * m.a + m.b * m.b); }
    lastScale = s;
    s *= 1.2;
    for (let i = 0; i < TIERS.length; i++) if (TIERS[i] >= s) return i;
    return TIERS.length - 1;
  }
  // 部品ごとの番号を作る（色の一式・部品・光の向き・細かさ）
  const kid = (p, part, dir, tier) => ((p.id * 16 + part) * 32 + dir) * 8 + tier;
  // にじむ光と、地面の影
  function glowOf(rgbStr) {
    return keep('g' + rgbStr, -1, -1, 2, 2, 24, (g) => {
      const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(0, 'rgba(' + rgbStr + ',1)'); q.addColorStop(0.35, 'rgba(' + rgbStr + ',0.5)'); q.addColorStop(1, 'rgba(' + rgbStr + ',0)');
      g.fillStyle = q; g.fillRect(-1, -1, 2, 2);
    });
  }
  function glowAt(ctx, x, y, r, rgbStr, a) {
    if (a <= 0.01) return;
    const k = glowOf(rgbStr);
    ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = a > 1 ? 1 : a;
    ctx.drawImage(k.c, x - r, y - r, r * 2, r * 2);
    ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
  }
  function shadowAt(ctx, x, y, rx, ry, a) {
    const k = keep('shadow', -1, -1, 2, 2, 32, (g) => {
      const q = g.createRadialGradient(0, 0, 0, 0, 0, 1);
      q.addColorStop(0, 'rgba(4,6,16,1)'); q.addColorStop(0.55, 'rgba(4,6,16,0.6)'); q.addColorStop(1, 'rgba(4,6,16,0)');
      g.fillStyle = q; g.fillRect(-1, -1, 2, 2);
    });
    ctx.globalAlpha = a; ctx.drawImage(k.c, x - rx, y - ry, rx * 2, ry * 2); ctx.globalAlpha = 1;
  }

  // ---------------------------------------------------------------- 形
  function rr(ctx, x, y, w, h, r) {
    r = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }
  const circle = (ctx, x, y, r) => { ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); };
  // ふくらみのある面（光の側が明るい）
  function vol(ctx, x, y, r, c, lx, ly, k) {
    const g = ctx.createRadialGradient(x + lx * r * (k || 0.5), y + ly * r * (k || 0.5), r * 0.04, x, y, r * 1.08);
    g.addColorStop(0, c.hh); g.addColorStop(0.3, c.h); g.addColorStop(0.62, c.m); g.addColorStop(1, c.l);
    return g;
  }
  // 平らな面・筒（光の向きにそって明るさが変わる）
  function lin(ctx, x, y, r, c, lx, ly) {
    const g = ctx.createLinearGradient(x + lx * r, y + ly * r, x - lx * r, y - ly * r);
    g.addColorStop(0, c.h); g.addColorStop(0.42, c.m); g.addColorStop(1, c.l);
    return g;
  }
  function ink(ctx, w) { ctx.strokeStyle = INK; ctx.lineWidth = w || 1.25; ctx.lineJoin = 'round'; ctx.stroke(); }
  function glowDot(ctx, x, y, r, rgbStr, a) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, 'rgba(' + rgbStr + ',' + a + ')'); g.addColorStop(1, 'rgba(' + rgbStr + ',0)');
    ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; circle(ctx, x, y, r); ctx.fill(); ctx.globalCompositeOperation = 'source-over';
  }

  // ================================================================ 真上から見たすがた
  // 体の向きは上（−y）が前。lx, ly は「体から見た」光の向き。
  // paint○○ は、とっておく絵（動かない部分）を描く。動く光や炎は hero() の中でそのつど描く

  // くつ。back は、くつ底が見えているとき（泳ぐ・うつぶせ）
  function paintBoot(g, p, lx, ly, back) {
    g.scale(1.04, 0.8);
    g.beginPath();
    g.moveTo(-4.5, 7.4);
    g.bezierCurveTo(-5.5, 2, -5.8, -5.6, -3.3, -8.5);
    g.bezierCurveTo(-1.6, -10.1, 1.6, -10.1, 3.3, -8.5);
    g.bezierCurveTo(5.8, -5.6, 5.5, 2, 4.5, 7.4);
    g.bezierCurveTo(2.6, 8.8, -2.6, 8.8, -4.5, 7.4);
    g.closePath();
    g.fillStyle = back ? lin(g, 0, 0, 9, { h: p.boot.l, m: p.boot.d, l: p.boot.d }, lx, ly) : vol(g, 0, -1, 9.4, p.boot, lx, ly, 0.45);
    g.fill(); ink(g, 1.15);
    if (back) {                                        // くつ底のみぞ
      g.strokeStyle = 'rgba(255,255,255,0.2)'; g.lineWidth = 0.9; g.lineCap = 'round';
      for (let i = -5.5; i <= 5.5; i += 2.2) { g.beginPath(); g.moveTo(-3, i); g.lineTo(3, i); g.stroke(); }
      if (p.bootKind === 'ice') { g.fillStyle = '#EEF4F8'; for (const q of [[-2.4, -6.5], [2.4, -6.5], [0, -2], [-2.4, 3.5], [2.4, 3.5]]) { circle(g, q[0], q[1], 0.9); g.fill(); } }
      return;
    }
    // つま先のおおい
    g.beginPath();
    g.moveTo(-4, -4.3);
    g.bezierCurveTo(-3.7, -7.8, -1.6, -9.2, 0, -9.2);
    g.bezierCurveTo(1.6, -9.2, 3.7, -7.8, 4, -4.3);
    g.bezierCurveTo(2, -5.5, -2, -5.5, -4, -4.3);
    g.fillStyle = p.bootKind === 'trek' ? 'rgba(236,202,148,0.9)' : p.bootKind === 'ice' ? 'rgba(240,252,255,0.85)' : 'rgba(255,255,255,0.3)';
    g.fill();
    g.strokeStyle = INK_SOFT; g.lineWidth = 0.55; g.stroke();
    // 足首の輪
    g.beginPath(); g.moveTo(-4.5, 4.3); g.quadraticCurveTo(0, 6.1, 4.5, 4.3);
    g.strokeStyle = p.metal.m; g.lineWidth = 1.8; g.stroke();
    g.strokeStyle = 'rgba(16,19,28,0.4)'; g.lineWidth = 0.5;
    g.beginPath(); g.moveTo(-4.4, 3.3); g.quadraticCurveTo(0, 5.1, 4.4, 3.3); g.stroke();
    if (p.bootKind === 'trek') {                       // ひも
      g.strokeStyle = 'rgba(255,240,210,0.96)'; g.lineWidth = 0.75; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-2.3, -2.8 + i * 2.2); g.lineTo(2.3, -1.8 + i * 2.2); g.moveTo(2.3, -2.8 + i * 2.2); g.lineTo(-2.3, -1.8 + i * 2.2); g.stroke(); }
    } else if (p.bootKind === 'ice') {                 // スパイクと雪のしるし
      g.fillStyle = '#F2F7FA'; g.strokeStyle = INK; g.lineWidth = 0.55;
      [[-3.6, -8.6, -0.6], [0, -10.2, 0], [3.6, -8.6, 0.6], [-5.6, -2.5, -1.35], [5.6, -2.5, 1.35], [-5.4, 3, -1.5], [5.4, 3, 1.5]].forEach((q) => {
        g.save(); g.translate(q[0], q[1]); g.rotate(q[2]);
        g.beginPath(); g.moveTo(-1.15, 0.8); g.lineTo(0, -2.4); g.lineTo(1.15, 0.8); g.closePath(); g.fill(); g.stroke(); g.restore();
      });
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 0.7; g.lineCap = 'round';
      g.beginPath(); g.moveTo(-1.8, -0.4); g.lineTo(1.8, -0.4); g.moveTo(0, -2.2); g.lineTo(0, 1.4); g.moveTo(-1.3, -1.7); g.lineTo(1.3, 0.9); g.moveTo(1.3, -1.7); g.lineTo(-1.3, 0.9); g.stroke();
    } else {
      g.strokeStyle = 'rgba(16,19,28,0.3)'; g.lineWidth = 0.7;
      g.beginPath(); g.moveTo(-3.7, 0.2); g.quadraticCurveTo(0, 1.5, 3.7, 0.2); g.stroke();
    }
    // てかり
    g.beginPath(); g.ellipse(lx * 2.3, -3 + ly * 2.3, 1.4, 2.6, Math.atan2(ly, lx) + Math.PI / 2, 0, TAU);
    g.fillStyle = 'rgba(255,255,255,0.55)'; g.fill();
  }

  function paintGlove(g, p, lx, ly, side) {
    circle(g, 0, 0, 4.7);
    g.fillStyle = vol(g, 0, 0, 4.7, p.glove, lx, ly, 0.45); g.fill(); ink(g, 1.1);
    circle(g, -side * 3.5, -1.9, 1.9);                    // 親指
    g.fillStyle = vol(g, -side * 3.5, -1.9, 1.9, p.glove, lx, ly); g.fill(); ink(g, 0.85);
    g.strokeStyle = 'rgba(16,19,28,0.42)'; g.lineWidth = 0.55; g.lineCap = 'round';   // 指のすじ
    g.beginPath(); g.moveTo(-1.6, -4); g.lineTo(-1.4, -1.6); g.moveTo(0.4, -4.4); g.lineTo(0.4, -1.9); g.moveTo(2.3, -3.8); g.lineTo(2, -1.5); g.stroke();
    g.beginPath(); g.arc(0, 0, 4.7, 0.22 * Math.PI, 0.78 * Math.PI);             // そで口の輪
    g.strokeStyle = p.accent.m; g.lineWidth = 1.5; g.lineCap = 'butt'; g.stroke();
    circle(g, lx * 2.1, ly * 2.1, 0.9); g.fillStyle = 'rgba(255,255,255,0.5)'; g.fill();
  }

  // 手足（とっておく絵の中で使う、ていねいな方）
  function limb(g, x1, y1, cx, cy, x2, y2, w, c, lx, ly) {
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2);
    g.strokeStyle = INK; g.lineWidth = w + 2.2; g.stroke();
    g.strokeStyle = lin(g, (x1 + x2) / 2, (y1 + y2) / 2, w * 0.9, c, lx, ly); g.lineWidth = w; g.stroke();
    g.beginPath(); g.moveTo(x1 + lx * w * 0.2, y1 + ly * w * 0.2); g.quadraticCurveTo(cx + lx * w * 0.2, cy + ly * w * 0.2, x2 + lx * w * 0.2, y2 + ly * w * 0.2);
    g.strokeStyle = 'rgba(255,255,255,0.34)'; g.lineWidth = w * 0.32; g.stroke();
  }
  // 手足（毎回描く、かるい方）
  function limbLive(ctx, x1, y1, cx, cy, x2, y2, w, c, lx, ly) {
    ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(x1, y1); ctx.quadraticCurveTo(cx, cy, x2, y2);
    ctx.strokeStyle = INK; ctx.lineWidth = w + 2.2; ctx.stroke();
    ctx.strokeStyle = c.m; ctx.lineWidth = w; ctx.stroke();
    const ox = lx * w * 0.22, oy = ly * w * 0.22;
    ctx.beginPath(); ctx.moveTo(x1 + ox, y1 + oy); ctx.quadraticCurveTo(cx + ox, cy + oy, x2 + ox, y2 + oy);
    ctx.strokeStyle = c.hh; ctx.globalAlpha = 0.6; ctx.lineWidth = w * 0.36; ctx.stroke(); ctx.globalAlpha = 1;
  }

  function tank(g, x, y0, y1, r, c, lx) {
    const q = g.createLinearGradient(x - r, 0, x + r, 0), k = clamp(0.5 + lx * 0.3, 0.2, 0.8);
    q.addColorStop(0, c.l); q.addColorStop(Math.max(0.05, k - 0.22), c.m); q.addColorStop(k, c.hh); q.addColorStop(Math.min(0.95, k + 0.24), c.m); q.addColorStop(1, c.d);
    rr(g, x - r, y0, r * 2, y1 - y0, r);
    g.fillStyle = q; g.fill(); ink(g, 1.05);
    g.strokeStyle = 'rgba(16,19,28,0.38)'; g.lineWidth = 0.7;
    g.beginPath(); g.moveTo(x - r + 0.6, y0 + r * 0.95); g.lineTo(x + r - 0.6, y0 + r * 0.95); g.moveTo(x - r + 0.6, y1 - r * 0.95); g.lineTo(x + r - 0.6, y1 - r * 0.95); g.stroke();
    circle(g, x, y0 + r * 0.5, 0.9); g.fillStyle = 'rgba(16,19,28,0.55)'; g.fill();     // 口金
  }

  const PACK = {
    std: { hw: 13.2, top: 7.6, h: 16.2, box: [-14.5, 6.5, 29, 18.5] },
    jet: { hw: 13.2, top: 7.6, h: 16.2, box: [-20, 6.5, 40, 21.5] },
    deep: { hw: 15.2, top: 6.6, h: 18.6, box: [-16.5, 5.5, 33, 21] }
  };

  function paintPack(g, p, lx, ly) {
    const k = p.packKind, c = p.pack, m = PACK[k] || PACK.std, hw = m.hw, top = m.top, hgt = m.h;
    if (k === 'jet') {
      for (const s of [-1, 1]) {                             // ノズル
        g.beginPath(); g.moveTo(s * 6.6 - 2.6, 21.5); g.lineTo(s * 6.6 + 2.6, 21.5); g.lineTo(s * 6.6 + 3.9, 26.6); g.lineTo(s * 6.6 - 3.9, 26.6); g.closePath();
        g.fillStyle = lin(g, s * 6.6, 24, 4, p.dark, lx, ly); g.fill(); ink(g, 1.05);
        g.beginPath(); g.ellipse(s * 6.6, 26.4, 3.1, 1.1, 0, 0, TAU); g.fillStyle = '#161A26'; g.fill();
      }
      for (const s of [-1, 1]) {                             // 安定板
        g.beginPath(); g.moveTo(s * 12.6, 10); g.lineTo(s * 18.6, 19.5); g.lineTo(s * 17.4, 23.5); g.lineTo(s * 12.2, 21); g.closePath();
        g.fillStyle = lin(g, s * 15, 17, 6, c, lx, ly); g.fill(); ink(g, 1.05);
        g.strokeStyle = 'rgba(255,255,255,0.8)'; g.lineWidth = 1; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 14.4, 13.8); g.lineTo(s * 17.3, 19.6); g.stroke();
      }
    }
    rr(g, -hw, top, hw * 2, hgt, k === 'deep' ? 6.5 : 4.6);
    g.fillStyle = lin(g, 0, top + hgt / 2, hw, c, lx, ly); g.fill(); ink(g, 1.2);
    rr(g, -hw + 1.3, top + 1.3, hw * 2 - 2.6, hgt - 2.6, 3.4);
    g.strokeStyle = 'rgba(255,255,255,0.24)'; g.lineWidth = 0.8; g.stroke();
    if (k === 'deep') {
      // 黄色と黒の帯
      g.save(); rr(g, -hw + 1, top + hgt - 5.2, hw * 2 - 2, 3.6, 1.2); g.clip();
      g.fillStyle = '#F2C230'; g.fillRect(-hw, top + hgt - 6, hw * 2, 5);
      g.fillStyle = '#1A1D28'; for (let i = -hw - 4; i < hw + 4; i += 4.2) { g.beginPath(); g.moveTo(i, top + hgt - 1); g.lineTo(i + 2.1, top + hgt - 1); g.lineTo(i + 4.4, top + hgt - 6); g.lineTo(i + 2.3, top + hgt - 6); g.closePath(); g.fill(); }
      g.restore();
      for (const s of [-1, 1]) { rr(g, s * 11 - 2.1, top + 2.6, 4.2, 9.4, 2); g.fillStyle = lin(g, s * 11, top + 7, 3, p.metal, lx, ly); g.fill(); ink(g, 0.9); }
      // ジャイロの丸窓
      circle(g, 0, top + 7.6, 6.3); g.fillStyle = lin(g, 0, top + 7.6, 6.3, p.metal, lx, ly); g.fill(); ink(g, 1.05);
      circle(g, 0, top + 7.6, 4.5);
      const q = g.createRadialGradient(lx * 1.6, top + 7.6 + ly * 1.6, 0.3, 0, top + 7.6, 4.6);
      q.addColorStop(0, '#DFF9FF'); q.addColorStop(0.4, '#49C6E8'); q.addColorStop(1, '#0D2B5C');
      g.fillStyle = q; g.fill(); ink(g, 0.8);
    } else {
      tank(g, -6.4, top + 1.3, top + hgt - 1.3, 4.5, p.metal, lx);
      tank(g, 6.4, top + 1.3, top + hgt - 1.3, 4.5, p.metal, lx);
      if (k === 'jet') {                                     // 赤い帯
        g.fillStyle = c.m; g.fillRect(-10.6, top + 6.4, 8.4, 2.6); g.fillRect(2.2, top + 6.4, 8.4, 2.6);
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(-10.6, top + 6.4, 8.4, 0.7); g.fillRect(2.2, top + 6.4, 8.4, 0.7);
      }
      // まん中の機器
      rr(g, -1.8, top + 2.2, 3.6, hgt - 4.4, 1.5); g.fillStyle = p.dark.m; g.fill(); ink(g, 0.8);
      circle(g, 0, top + hgt / 2, 1.3); g.fillStyle = p.lampDim; g.fill();
    }
  }
  // バックパックの動く部分（表示灯・ジャイロ・炎）
  function packLive(ctx, p, t, firing) {
    const k = p.packKind, m = PACK[k] || PACK.std;
    if (k === 'deep') {
      const cy = m.top + 7.6;
      ctx.save(); ctx.translate(0, cy); ctx.rotate(t * 2.4);
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 0.9;
      ctx.beginPath(); ctx.ellipse(0, 0, 3.6, 1.3, 0, 0, TAU); ctx.stroke(); ctx.beginPath(); ctx.ellipse(0, 0, 1.3, 3.6, 0, 0, TAU); ctx.stroke();
      ctx.restore();
      glowAt(ctx, 0, cy, 9.5, '90,210,255', 0.32 + 0.16 * Math.sin(t * 3));
    } else {
      const led = 0.55 + 0.45 * Math.sin(t * 3.1), y = m.top + m.h / 2;
      circle(ctx, 0, y, 1.15); ctx.fillStyle = p.lampHot; ctx.globalAlpha = 0.35 + 0.65 * led; ctx.fill(); ctx.globalAlpha = 1;
      glowAt(ctx, 0, y, 5.6, p.lampRgb, 0.6 * led);
    }
    if (firing && k === 'jet') { flame(ctx, -6.6, 26, 18, 2.7, t, 0); flame(ctx, 6.6, 26, 18, 2.7, t, 1); }
  }
  function flame(ctx, x, y, len, w, t, i) {
    const f = 0.78 + 0.22 * Math.sin(t * 47 + i * 2.3) + 0.1 * Math.sin(t * 83 + i), L = len * f, tip = x + Math.sin(t * 31 + i) * 0.9;
    ctx.globalCompositeOperation = 'lighter';
    ctx.fillStyle = 'rgba(255,110,36,0.55)';
    ctx.beginPath(); ctx.moveTo(x - w, y); ctx.bezierCurveTo(x - w * 1.5, y + L * 0.4, x - w * 0.3, y + L * 0.8, tip, y + L);
    ctx.bezierCurveTo(x + w * 0.3, y + L * 0.8, x + w * 1.5, y + L * 0.4, x + w, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,206,96,0.85)';
    ctx.beginPath(); ctx.moveTo(x - w * 0.7, y); ctx.quadraticCurveTo(x - w * 0.8, y + L * 0.4, tip * 0.5 + x * 0.5, y + L * 0.68); ctx.quadraticCurveTo(x + w * 0.8, y + L * 0.4, x + w * 0.7, y); ctx.closePath(); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,244,0.95)';
    ctx.beginPath(); ctx.moveTo(x - w * 0.4, y); ctx.quadraticCurveTo(x, y + L * 0.5, x + w * 0.4, y); ctx.closePath(); ctx.fill();
    ctx.globalCompositeOperation = 'source-over';
    glowAt(ctx, x, y + L * 0.3, w * 4.6, '255,150,60', 0.5 * f);
  }

  const HR = 12.6;                                       // ヘルメットの半径
  // ヘルメット（原点が中心）。prone は、うつぶせ（グライダー）で頭のうしろが見えているとき
  function paintHelmet(g, p, lx, ly, prone) {
    const R = HR, la = Math.atan2(ly, lx);
    if (p.robot) {
      for (const s of [-1, 1]) { rr(g, s * 14 - 2, -4.8, 4, 9.6, 1.6); g.fillStyle = lin(g, s * 14, 0, 4, p.shade, lx, ly); g.fill(); ink(g, 0.9); circle(g, s * 14.6, 0, 0.8); g.fillStyle = p.accent.m; g.fill(); }
      rr(g, -12.8, -13, 25.6, 26, 5);
      g.fillStyle = lin(g, 0, 0, 17, p.head, lx, ly); g.fill(); ink(g, 1.25);
      rr(g, -11, -11.2, 22, 22.4, 3.6); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.8; g.stroke();
      // 板の合わせ目とボルト、うしろの放熱口
      g.strokeStyle = 'rgba(16,19,28,0.3)'; g.lineWidth = 0.65;
      g.beginPath(); g.moveTo(-10.8, 2.2); g.lineTo(10.8, 2.2); g.moveTo(-3, 2.2); g.lineTo(-3, 12); g.stroke();
      g.strokeStyle = 'rgba(16,19,28,0.5)'; g.lineWidth = 0.8; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(-9, 5.2 + i * 2.2); g.lineTo(-5, 5.2 + i * 2.2); g.stroke(); }
      for (const q of [[-9.2, -9.4], [9.2, -9.4], [-9.2, 9.6], [9.2, 9.6]]) {
        circle(g, q[0], q[1], 1.2); g.fillStyle = p.metal.l; g.fill();
        circle(g, q[0] + lx * 0.4, q[1] + ly * 0.4, 0.5); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill();
      }
      // 光る目の帯（暗いところまで。光は毎回描く）
      const vy = prone ? -12.4 : -10.6, vh = prone ? 3.2 : 6.8;
      rr(g, -10, vy, 20, vh, 2.6); g.fillStyle = '#0C1220'; g.fill(); ink(g, 0.9);
      rr(g, -8.6, vy + 1.2, 17.2, Math.max(0.8, vh - 2.4), 1.5); g.fillStyle = css(p.visor.c, 0.5); g.fill();
      // アンテナの土台と棒
      circle(g, 5.6, 6.2, 2.6); g.fillStyle = lin(g, 5.6, 6.2, 2.6, p.dark, lx, ly); g.fill(); ink(g, 0.9);
      g.strokeStyle = INK; g.lineWidth = 2.5; g.lineCap = 'round'; g.beginPath(); g.moveTo(5.6, 6.2); g.lineTo(7.8 - lx * 1.6, 4.4 - ly * 1.6); g.stroke();
      g.strokeStyle = p.metal.h; g.lineWidth = 1.1; g.stroke();
      // てかり
      g.beginPath(); g.ellipse(lx * 7.4, ly * 7.4 + 3, 4.2, 1.4, la + Math.PI / 2, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill();
      return;
    }
    // えりの金具（きざみつき）
    circle(g, 0, 0, R + 1.8); g.fillStyle = lin(g, 0, 0, R + 2, p.metal, lx, ly); g.fill(); ink(g, 1.2);
    g.beginPath(); g.arc(0, 0, R + 0.9, 0, TAU); g.setLineDash([0.7, 1.9]); g.strokeStyle = 'rgba(16,19,28,0.5)'; g.lineWidth = 1.4; g.stroke(); g.setLineDash([]);
    // 耳の通信機
    for (const s of [-1, 1]) {
      rr(g, s * (R + 0.8) - 2.1, -3.4, 4.2, 7.8, 1.8); g.fillStyle = lin(g, s * (R + 1), 0, 4, p.shade, lx, ly); g.fill(); ink(g, 0.9);
      circle(g, s * (R + 1.2), -0.8, 0.85); g.fillStyle = p.accent.m; g.fill();
    }
    // 外がわの球
    circle(g, 0, 0, R); g.fillStyle = vol(g, 0, 0, R, p.head, lx, ly, 0.52); g.fill();
    g.save(); circle(g, 0, 0, R); g.clip();
    // うしろの色板と、前から後ろへ走る帯
    g.strokeStyle = 'rgba(16,19,28,0.16)'; g.lineWidth = 0.6; g.beginPath(); g.arc(0, 0, R - 2.6, 0.12 * Math.PI, 0.88 * Math.PI); g.stroke();
    g.fillStyle = p.accent.m; g.fillRect(-1.7, -R, 3.4, R * 2);
    g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(-1.7, -R, 0.9, R * 2);
    g.strokeStyle = 'rgba(16,19,28,0.3)'; g.lineWidth = 0.5; g.beginPath(); g.moveTo(-1.7, -R); g.lineTo(-1.7, R); g.moveTo(1.7, -R); g.lineTo(1.7, R); g.stroke();
    // 影がわのくらがり
    const sh = g.createRadialGradient(lx * R * 0.5, ly * R * 0.5, R * 0.5, 0, 0, R * 1.05);
    sh.addColorStop(0, 'rgba(16,22,44,0)'); sh.addColorStop(1, 'rgba(16,22,44,0.3)');
    g.fillStyle = sh; g.fillRect(-R, -R, R * 2, R * 2);
    g.restore();
    circle(g, 0, 0, R); ink(g, 1.25);
    // バイザー（前がわのガラス）
    const vr = R - 1.5, a0 = prone ? -0.76 * Math.PI : -0.93 * Math.PI, a1 = prone ? -0.24 * Math.PI : -0.07 * Math.PI, dip = prone ? -8 : 2.2;
    const visorPath = () => { g.beginPath(); g.arc(0, 0, vr, a0, a1); g.quadraticCurveTo(0, dip, Math.cos(a0) * vr, Math.sin(a0) * vr); g.closePath(); };
    visorPath(); g.strokeStyle = p.shade.l; g.lineWidth = 2.6; g.lineJoin = 'round'; g.stroke();     // 枠
    visorPath();
    const vc = p.visor;
    const q = g.createLinearGradient(lx * vr, -5 + ly * 6, -lx * vr, -5 - ly * 6);
    if (p.gold) { q.addColorStop(0, '#FFF6CF'); q.addColorStop(0.28, css(tone(vc.c, 0.25))); q.addColorStop(0.62, css(tone(vc.c, -0.28))); q.addColorStop(1, '#5B3A10'); }
    else { q.addColorStop(0, css(tone(vc.c, 0.42))); q.addColorStop(0.35, css(tone(vc.c, 0.1))); q.addColorStop(1, css(tone(vc.c, -0.6))); }
    g.fillStyle = q; g.fill();
    g.save(); visorPath(); g.clip();
    // 空の映りこみ（光の側が青白く、反対は地面の色）
    const sky = g.createLinearGradient(lx * vr, ly * vr, -lx * vr * 0.2, -ly * vr * 0.2);
    sky.addColorStop(0, p.gold ? 'rgba(255,255,255,0.55)' : 'rgba(150,196,255,0.55)'); sky.addColorStop(1, 'rgba(150,196,255,0)');
    g.fillStyle = sky; g.fillRect(-R, -R, R * 2, R * 2);
    const gnd = g.createLinearGradient(-lx * vr, -ly * vr, 0, 0);
    gnd.addColorStop(0, p.gold ? 'rgba(120,60,10,0.5)' : 'rgba(255,170,110,0.28)'); gnd.addColorStop(1, 'rgba(255,170,110,0)');
    g.fillStyle = gnd; g.fillRect(-R, -R, R * 2, R * 2);
    // 中の顔のかげ
    if (!prone) {
      g.beginPath(); g.ellipse(0, -3.6, 6, 3.4, 0, 0, TAU); g.fillStyle = p.gold ? 'rgba(70,40,6,0.3)' : 'rgba(4,6,14,0.42)'; g.fill();
      // 頭のてっぺん（髪）と、ひたいが、ガラスごしにうっすら見える
      g.beginPath(); g.ellipse(0, -3.2, 5.2, 3, 0, 0, TAU); g.fillStyle = 'rgba(' + p.face.hairRgb + ',' + (p.gold ? 0.3 : 0.6) + ')'; g.fill();
      g.beginPath(); g.ellipse(0, -5.9, 3.3, 1.1, 0, 0, TAU); g.fillStyle = 'rgba(' + p.face.skinRgb + ',' + (p.gold ? 0.3 : 0.55) + ')'; g.fill();
    }
    // 丸みにそった光のすじ
    g.lineCap = 'round';
    g.beginPath(); g.arc(0, 0, vr - 2.3, la - 0.62, la + 0.62); g.strokeStyle = 'rgba(255,255,255,0.6)'; g.lineWidth = 1.4; g.stroke();
    g.beginPath(); g.arc(0, 0, vr - 4.9, la - 0.3, la + 0.38); g.strokeStyle = 'rgba(255,255,255,0.26)'; g.lineWidth = 0.9; g.stroke();
    g.restore();
    visorPath(); ink(g, 1);
    g.beginPath(); g.arc(0, 0, vr - 0.9, a0 + 0.1, a1 - 0.1); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.55; g.stroke();
    // 影がわのふちに、地面からの照り返し
    g.beginPath(); g.arc(0, 0, R - 0.9, la + Math.PI - 0.7, la + Math.PI + 0.7); g.strokeStyle = 'rgba(190,214,255,0.45)'; g.lineWidth = 0.9; g.stroke();
    // 頭の上のあかりの台
    rr(g, -2.6, 7, 5.2, 3.2, 1.3); g.fillStyle = p.dark.m; g.fill(); ink(g, 0.7);
    circle(g, 0, 8.6, 1); g.fillStyle = p.lampDim; g.fill();
    if (p.ring) paintRing(g, lx, ly);
  }
  function paintRing(g, lx, ly) {
    const r = 18.6, la = Math.atan2(ly, lx);
    circle(g, 0, 0, r); g.strokeStyle = INK; g.lineWidth = 4.7; g.stroke();
    const q = g.createLinearGradient(lx * r, ly * r, -lx * r, -ly * r);
    q.addColorStop(0, '#FFF3C4'); q.addColorStop(0.3, '#F0CC6A'); q.addColorStop(0.7, '#B98A2C'); q.addColorStop(1, '#7A5516');
    g.strokeStyle = q; g.lineWidth = 3; g.stroke();
    g.beginPath(); g.arc(0, 0, r, 0, TAU); g.setLineDash([1.1, 5.2]); g.strokeStyle = 'rgba(90,60,10,0.55)'; g.lineWidth = 3; g.lineCap = 'butt'; g.stroke(); g.setLineDash([]);
    g.beginPath(); g.arc(0, 0, r + 0.5, la - 0.75, la + 0.75); g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 0.9; g.lineCap = 'round'; g.stroke();
  }
  // ヘルメットの動く光。lx, ly はいまの正確な光の向き
  function helmetLive(ctx, p, t, hx, hy, lx, ly, prone) {
    const R = HR;
    if (p.robot) {
      const vy = hy + (prone ? -12.4 : -10.6), vh = prone ? 3.2 : 6.8, scan = Math.sin(t * 1.7);
      rr(ctx, hx - 3.4 + scan * 5, vy + 1.2, 6.8, Math.max(0.8, vh - 2.4), 1.4); ctx.fillStyle = p.visorHot; ctx.fill();
      glowAt(ctx, hx + scan * 5, vy + vh / 2, 11, p.visorRgb, 0.6);
      const pulse = 0.5 + 0.5 * Math.sin(t * 4.2), ax = hx + 7.8 - lx * 1.6, ay = hy + 4.4 - ly * 1.6;
      circle(ctx, ax, ay, 2.4); ctx.fillStyle = p.lampHot; ctx.fill(); ctx.strokeStyle = INK; ctx.lineWidth = 0.9; ctx.stroke();
      glowAt(ctx, ax, ay, 8, p.lampRgb, 0.3 + 0.55 * pulse);
      return;
    }
    // 球のてかり（いつも左上）
    const la = Math.atan2(ly, lx);
    ctx.beginPath(); ctx.ellipse(hx + lx * R * 0.56, hy + ly * R * 0.56, 3.6, 1.8, la + Math.PI / 2, 0, TAU); ctx.fillStyle = 'rgba(255,255,255,0.93)'; ctx.fill();
    circle(ctx, hx + lx * R * 0.22 - ly * 4.4, hy + ly * R * 0.22 + lx * 4.4, 0.9); ctx.fillStyle = 'rgba(255,255,255,0.8)'; ctx.fill();
    // ときどきガラスを走る光
    const sw = (t * 0.23) % 1;
    if (sw < 0.3 && !prone) {
      const q = sw / 0.3, a = -0.86 * Math.PI + q * 0.72 * Math.PI;
      ctx.beginPath(); ctx.arc(hx, hy, R - 3.6, a - 0.32, a + 0.32);
      ctx.strokeStyle = 'rgba(255,255,255,' + (0.42 * Math.sin(Math.PI * q)).toFixed(3) + ')'; ctx.lineWidth = 1.8; ctx.lineCap = 'round'; ctx.stroke();
    }
    // 頭の上のあかり
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    circle(ctx, hx, hy + 8.6, 0.95); ctx.fillStyle = p.lampHot; ctx.globalAlpha = 0.3 + 0.7 * pulse; ctx.fill(); ctx.globalAlpha = 1;
    glowAt(ctx, hx, hy + 8.6, 4.8, p.lampRgb, 0.5 * pulse);
  }

  const SHX = 19, SHY = 1.4;                             // 肩の位置
  // 胴と肩（ヘルメットの中心は hy）
  function paintTorso(g, p, lx, ly, hy) {
    const w = 39, d = 20.6, x = -w / 2, y = -8;
    rr(g, x, y, w, d, 9.6);
    g.fillStyle = vol(g, 0, y + d / 2, w * 0.56, p.suit, lx, ly, 0.5); g.fill();
    g.save(); rr(g, x, y, w, d, 9.6); g.clip();
    if (p.suitKind === 'heat') {                          // 銀のキルト
      g.strokeStyle = 'rgba(16,19,28,0.17)'; g.lineWidth = 0.55;
      for (let i = -44; i < 44; i += 4.4) { g.beginPath(); g.moveTo(i, y); g.lineTo(i + d, y + d); g.moveTo(i + d, y); g.lineTo(i, y + d); g.stroke(); }
    }
    if (p.suitKind === 'storm') {                         // たすきがけのベルト
      g.strokeStyle = css(p.accent.c, 0.92); g.lineWidth = 2.4;
      g.beginPath(); g.moveTo(-w / 2 + 8, y); g.lineTo(w / 2 - 8, y + d); g.moveTo(w / 2 - 8, y); g.lineTo(-w / 2 + 8, y + d); g.stroke();
    }
    // 背中のしわと合わせ目
    g.strokeStyle = 'rgba(16,19,28,0.2)'; g.lineWidth = 0.7; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-9, y + d - 1); g.quadraticCurveTo(-7.4, y + d - 6, -10.6, y + d - 9.5); g.moveTo(9, y + d - 1); g.quadraticCurveTo(7.4, y + d - 6, 10.6, y + d - 9.5); g.stroke();
    // ヘルメットとパックが落とす影
    const ao = g.createRadialGradient(-lx * 2.6, hy - ly * 2.6, 10.5, -lx * 2.6, hy - ly * 2.6, 20.5);
    ao.addColorStop(0, 'rgba(10,14,30,0.55)'); ao.addColorStop(1, 'rgba(10,14,30,0)');
    g.fillStyle = ao; g.fillRect(x, y, w, d);
    const bk = g.createLinearGradient(0, y + d - 6.5, 0, y + d);
    bk.addColorStop(0, 'rgba(10,14,30,0)'); bk.addColorStop(1, 'rgba(10,14,30,0.36)');
    g.fillStyle = bk; g.fillRect(x, y + d - 6.5, w, 6.5);
    rr(g, x + 0.9 - lx * 0.5, y + 0.9 - ly * 0.5, w - 1.8, d - 1.8, 8.8); g.strokeStyle = 'rgba(255,255,255,0.3)'; g.lineWidth = 0.8; g.stroke();
    g.restore();
    rr(g, x, y, w, d, 9.6); ink(g, 1.25);
    // 肩
    for (const s of [-1, 1]) {
      const cx = s * SHX, cy = SHY, r = 6.3, cap = p.robot ? p.metal : p.suitKind === 'storm' ? p.accent : p.suit;
      circle(g, cx, cy, r); g.fillStyle = vol(g, cx, cy, r, cap, lx, ly, 0.5); g.fill();
      g.save(); circle(g, cx, cy, r); g.clip();
      if (p.robot) {
        circle(g, cx, cy, 3.1); g.fillStyle = p.dark.m; g.fill(); g.strokeStyle = 'rgba(16,19,28,0.5)'; g.lineWidth = 0.6; g.stroke();
        circle(g, cx, cy, 1.3); g.fillStyle = p.accent.m; g.fill();
      } else if (p.suitKind === 'storm') {
        g.fillStyle = '#EAD3A6'; for (let i = -1; i <= 1; i++) { circle(g, cx - s * 2.6, cy + i * 3.3, 0.7); g.fill(); }
        g.strokeStyle = 'rgba(255,236,200,0.5)'; g.lineWidth = 0.5; g.setLineDash([1, 1]); g.beginPath(); g.arc(cx, cy, r - 1.5, 0, TAU); g.stroke(); g.setLineDash([]);
      } else {
        if (p.suitKind === 'heat') {
          g.strokeStyle = 'rgba(16,19,28,0.17)'; g.lineWidth = 0.55;
          for (let i = -12; i < 12; i += 4.4) { g.beginPath(); g.moveTo(cx + i - 8, cy - 8); g.lineTo(cx + i + 8, cy + 8); g.moveTo(cx + i + 8, cy - 8); g.lineTo(cx + i - 8, cy + 8); g.stroke(); }
        }
        g.fillStyle = p.accent.m; g.fillRect(cx - 1.9, cy - r, 3.8, r * 2);
        g.fillStyle = 'rgba(255,255,255,0.4)'; g.fillRect(cx - 1.9, cy - r, 0.9, r * 2);
      }
      g.restore();
      circle(g, cx, cy, r); ink(g, 1.15);
      g.beginPath(); g.arc(cx, cy, r - 1.3, Math.atan2(ly, lx) - 0.8, Math.atan2(ly, lx) + 0.8); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 0.8; g.lineCap = 'round'; g.stroke();
    }
    if (p.suitKind === 'heat') {                          // 銀のてり
      g.save(); rr(g, x, y, w, d, 9.6); g.clip();
      const sh = g.createLinearGradient(x, y, x + w, y + d);
      sh.addColorStop(0.1, 'rgba(255,255,255,0)'); sh.addColorStop(0.3, 'rgba(255,255,255,0.5)'); sh.addColorStop(0.42, 'rgba(255,255,255,0)'); sh.addColorStop(0.68, 'rgba(255,255,255,0.28)'); sh.addColorStop(0.8, 'rgba(255,255,255,0)');
      g.fillStyle = sh; g.fillRect(x, y, w, d); g.restore();
    }
    // 空気のホース
    if (!p.robot) {
      for (const s of [-1, 1]) {
        g.lineCap = 'round';
        g.beginPath(); g.moveTo(s * 9.2, 11.2); g.bezierCurveTo(s * 14.6, 9.4, s * 15.4, hy + 6, s * 12.6, hy + 3.4);
        g.strokeStyle = INK; g.lineWidth = 3; g.stroke();
        g.strokeStyle = p.dark.m; g.lineWidth = 1.8; g.stroke();
        g.setLineDash([0.9, 1.6]); g.strokeStyle = 'rgba(255,255,255,0.42)'; g.lineCap = 'butt'; g.stroke(); g.setLineDash([]);
      }
    }
  }

  // グライダーと、その上にうつぶせになった体（ぜんぶ動かないので 1 枚にまとめる）
  function paintGlider(g, p, lx, ly) {
    const path = () => {
      g.beginPath();
      g.moveTo(0, -38);
      g.bezierCurveTo(9, -25, 33, 4, 55, 25);
      g.lineTo(51.5, 31.5);
      g.bezierCurveTo(35, 23, 15, 18.5, 0, 21);
      g.bezierCurveTo(-15, 18.5, -35, 23, -51.5, 31.5);
      g.lineTo(-55, 25);
      g.bezierCurveTo(-33, 4, -9, -25, 0, -38);
      g.closePath();
    };
    path(); g.fillStyle = lin(g, 0, 0, 52, p.wing, lx, ly); g.fill();
    g.save(); path(); g.clip();
    // 左右の翼で明るさを変える
    const side = g.createLinearGradient(-55, 0, 55, 0);
    side.addColorStop(0, lx < 0 ? 'rgba(255,255,255,0.3)' : 'rgba(10,14,30,0.3)'); side.addColorStop(0.5, 'rgba(255,255,255,0)'); side.addColorStop(1, lx < 0 ? 'rgba(10,14,30,0.3)' : 'rgba(255,255,255,0.3)');
    g.fillStyle = side; g.fillRect(-56, -40, 112, 74);
    // 骨組み
    g.strokeStyle = 'rgba(16,19,28,0.2)'; g.lineWidth = 0.8;
    for (const s of [-1, 1]) for (const q of [[10, 20], [22, 22.5], [35, 26], [46, 30]]) { g.beginPath(); g.moveTo(s * q[0] * 0.16, -30 + q[0] * 0.5); g.lineTo(s * q[0], q[1]); g.stroke(); }
    // 色の帯
    for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(s * 37, 9.5); g.lineTo(s * 43.5, 16); g.lineTo(s * 37, 27.5); g.lineTo(s * 30, 24.6); g.closePath(); g.fillStyle = css(p.accent.c, 0.92); g.fill();
      g.beginPath(); g.moveTo(s * 27.5, -1); g.lineTo(s * 31, 2.6); g.lineTo(s * 24, 23.2); g.lineTo(s * 19.6, 22.2); g.closePath(); g.fillStyle = css(p.accent.c, 0.5); g.fill();
    }
    // 体が落とす影と、後ろのふちの影
    const bs = g.createRadialGradient(-lx * 5, -ly * 5 + 2, 8, -lx * 5, -ly * 5 + 2, 30);
    bs.addColorStop(0, 'rgba(10,14,30,0.42)'); bs.addColorStop(1, 'rgba(10,14,30,0)');
    g.fillStyle = bs; g.fillRect(-56, -40, 112, 74);
    const tr = g.createLinearGradient(0, 10, 0, 32); tr.addColorStop(0, 'rgba(10,14,30,0)'); tr.addColorStop(1, 'rgba(10,14,30,0.34)');
    g.fillStyle = tr; g.fillRect(-56, 10, 112, 24);
    g.restore();
    // まん中の背骨
    g.beginPath(); g.moveTo(0, -38); g.lineTo(3.3, -8); g.lineTo(2.2, 21); g.lineTo(-2.2, 21); g.lineTo(-3.3, -8); g.closePath();
    g.fillStyle = lin(g, 0, -8, 5, p.accent, lx, ly); g.fill(); g.strokeStyle = INK_SOFT; g.lineWidth = 0.7; g.stroke();
    path(); ink(g, 1.3);
    // 前のふちのてかり
    g.lineCap = 'round'; g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.1;
    for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 1.4, -34.5); g.bezierCurveTo(s * 10, -22.5, s * 32.6, 4.6, s * 52.6, 24); g.globalAlpha = (s < 0) === (lx < 0) ? 1 : 0.35; g.stroke(); }
    g.globalAlpha = 1;
    // 翼のはしの小さな板
    for (const s of [-1, 1]) {
      g.save(); g.translate(s * 53.2, 28.2); g.rotate(s * -0.5);
      rr(g, -1.7, -5.4, 3.4, 10.8, 1.6); g.fillStyle = p.dark.m; g.fill(); ink(g, 0.9);
      g.restore();
      circle(g, s * 53.4, 25.4, 1.05); g.fillStyle = s < 0 ? '#FF5A4D' : '#58F08C'; g.fill();
    }
    // にぎる棒
    g.strokeStyle = INK; g.lineWidth = 3.1; g.beginPath(); g.moveTo(-19.5, -18); g.lineTo(19.5, -18); g.stroke();
    g.strokeStyle = p.metal.h; g.lineWidth = 1.5; g.stroke();
    // うつぶせの体
    for (const s of [-1, 1]) {
      limb(g, s * 5.6, 10, s * 5.9, 19, s * 5.9, 27, 8.2, p.suit, lx, ly);
      g.save(); g.translate(s * 5.9, 33.5); g.rotate(Math.PI); paintBoot(g, p, -lx, -ly, true); g.restore();
    }
    for (const s of [-1, 1]) {
      limb(g, s * SHX, 4.5, s * 23, -8, s * 17.6, -17.4, 7.4, p.robot ? p.shade : p.suit, lx, ly);
      g.save(); g.translate(s * 17.2, -18); paintGlove(g, p, lx, ly, s); g.restore();
    }
    g.save(); g.translate(0, 3); paintTorso(g, p, lx, ly, -16); g.restore();
    g.save(); g.translate(0, -6.6); paintPack(g, p, lx, ly); g.restore();     // 背中が上なので、パックは胴の上
    g.save(); g.translate(0, -13); paintHelmet(g, p, lx, ly, true); g.restore();
  }

  function hero(ctx, o, u) {
    const t = o.t || 0, moving = clamp(o.moving === undefined ? 0 : +o.moving || 0, 0, 1);
    const hurt = clamp(+o.hurt || 0, 0, 1);
    const p = palette(o.look);
    const th = (+o.rot || 0) * Math.PI / 180;
    const cs = Math.cos(th), sn = Math.sin(th);
    const lx = LIGHT[0] * cs + LIGHT[1] * sn, ly = -LIGHT[0] * sn + LIGHT[1] * cs;   // いまの正確な光の向き
    const dir = ((Math.round(th / (TAU / DIRS)) % DIRS) + DIRS) % DIRS;             // とっておく絵に使う、きざんだ向き
    const qa = dir * TAU / DIRS, qc = Math.cos(qa), qs = Math.sin(qa);
    const qx = LIGHT[0] * qc + LIGHT[1] * qs, qy = -LIGHT[0] * qs + LIGHT[1] * qc;
    const tier = tierOf(ctx), sc = TIERS[tier];
    const step = +o.step || 0;
    const sw = Math.sin(step) * moving;
    const breath = 1 + 0.014 * Math.sin(t * 2.1);

    if (o.glider) {
      // ---- 雲の上をすべるグライダー
      const bank = clamp(o.bank === undefined ? Math.sin(t * 0.8) * 0.5 * (0.35 + 0.65 * moving) : +o.bank || 0, -1, 1);
      const lift = 1 + 0.02 * Math.sin(t * 1.3);
      ctx.save(); ctx.translate(16, 23); ctx.rotate(th); shadowAt(ctx, 0, 4, 54, 34, 0.3); ctx.restore();
      ctx.rotate(th);
      ctx.transform(1, bank * 0.1, 0, 1, 0, 0);
      ctx.scale(lift * (1 - Math.abs(bank) * 0.05), lift);
      if (moving > 0.05) {                                 // 後ろの光
        const f = 0.8 + 0.2 * Math.sin(t * 38);
        glowAt(ctx, 0, 25, 17 * f, p.lampRgb, 0.7 * moving);
        glowAt(ctx, 0, 24, 7 * f, '255,255,255', 0.7 * moving);
      }
      const k = keep(kid(p, 7, dir, tier), -58, -41, 116, 86, sc, (g) => paintGlider(g, p, qx, qy));
      put(ctx, k, 0, 0);
      for (const s of [-1, 1]) glowAt(ctx, s * 53.4, 25.4, 5, s < 0 ? '255,90,77' : '88,240,140', 0.45 + 0.35 * Math.sin(t * 5 + s));
      ctx.translate(0, -6.6); packLive(ctx, p, t, !!o.jet && moving > 0.05); ctx.translate(0, 6.6);
      helmetLive(ctx, p, t, 0, -13, lx, ly, true);
      if (hurt > 0.02) {
        ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = hurt * 0.5; put(ctx, k, 0, 0); ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
        glowAt(ctx, 0, -2, 48, '255,96,76', 0.5 * hurt);
      }
      return;
    }

    const hop = o.lowG ? Math.abs(Math.sin(step / 2)) * moving : 0;
    const swim = !!o.swim;
    // ---- 地面の影（いつも右下。はねると体からはなれる）
    if (swim) shadowAt(ctx, 2, 4, 26, 20, 0.22);
    else shadowAt(ctx, 5 + hop * 8, 7.5 + hop * 10, 28 * (1 - hop * 0.2), 21 * (1 - hop * 0.2), 0.46 * (1 - hop * 0.35));

    ctx.rotate(th);
    const scale = (swim ? 0.92 : 1) * (1 + hop * 0.14) * (1 + 0.012 * Math.abs(Math.cos(step)) * moving);
    if (scale !== 1) ctx.scale(scale, scale);

    // ---- 足
    const limbCol = p.robot ? p.shade : p.suit;
    if (swim) {
      const kb = keep(kid(p, 1, dir, tier), -7.8, -9.4, 15.6, 17.8, sc, (g) => paintBoot(g, p, -qx, -qy, true));
      ctx.globalAlpha = 0.45;
      for (const s of [-1, 1]) { ctx.translate(s * 7.8, 13 + 5 * sw * s); ctx.rotate(Math.PI); put(ctx, kb, 0, 0); ctx.rotate(-Math.PI); ctx.translate(-s * 7.8, -(13 + 5 * sw * s)); }
      ctx.globalAlpha = 1;
    } else {
      const kb = keep(kid(p, 0, dir, tier), -7.8, -9.4, 15.6, 17.8, sc, (g) => paintBoot(g, p, qx, qy, false));
      for (const s of [-1, 1]) {
        const fy = -9.5 - 8 * sw * s;                   // 右足が前に出るとき、左足は後ろ
        limbLive(ctx, s * 7.4, 2, s * 7.6, fy * 0.5 + 3, s * 7.8, fy + 4.5, 8, limbCol, lx, ly);
        put(ctx, kb, s * 7.8, fy);
      }
    }

    // ---- バックパック
    const pb = PACK[p.packKind] || PACK.std;
    const kp = keep(kid(p, 2, dir, tier), pb.box[0], pb.box[1], pb.box[2], pb.box[3], sc, (g) => paintPack(g, p, qx, qy));
    if (swim) ctx.globalAlpha = 0.82;
    put(ctx, kp, 0, 0);
    ctx.globalAlpha = 1;
    packLive(ctx, p, t, !!o.jet && moving > 0.05 && !swim);

    // ---- 水面（下半身にかぶさる）
    if (swim) {
      const kw = keep('water', -1, -1, 2, 2, 24, (g) => {
        const q = g.createRadialGradient(0, 0, 0.1, 0, 0, 1);
        q.addColorStop(0, 'rgba(150,214,244,0.55)'); q.addColorStop(0.6, 'rgba(120,196,236,0.32)'); q.addColorStop(1, 'rgba(120,196,236,0)');
        g.fillStyle = q; g.fillRect(-1, -1, 2, 2);
      });
      ctx.drawImage(kw.c, -27, -9, 54, 44);
      ctx.lineCap = 'round';
      for (let i = 0; i < 3; i++) {
        const q = (t * 0.55 + i / 3) % 1, r = 20 + q * 13;
        ctx.beginPath(); ctx.ellipse(0, 5, r, r * 0.86, 0, 0.16 * Math.PI, 0.84 * Math.PI);
        ctx.strokeStyle = 'rgba(255,255,255,' + (0.55 * (1 - q)).toFixed(3) + ')'; ctx.lineWidth = 1.5 * (1 - q * 0.5); ctx.stroke();
      }
    }

    // ---- 腕と胴（歩くと少しひねる）
    const hy = -2.2 - Math.abs(Math.cos(step)) * 0.8 * moving;
    const twist = sw * 0.085;
    ctx.rotate(twist);
    if (breath !== 1) ctx.scale(breath, breath);
    for (const s of [-1, 1]) {
      const a = -sw * s;                                 // 腕は足と逆に振る
      let hx2, hy2, ex, ey;
      if (swim) {
        const q = Math.sin(step + (s > 0 ? 0 : 0.5)) * (0.4 + 0.6 * moving);
        hx2 = s * (21 + 6 * Math.abs(q)); hy2 = -11 + 9 * q; ex = s * 26; ey = -3;
      } else {
        hx2 = s * (22.2 - 1.6 * Math.abs(a)); hy2 = -4.4 - 8.6 * a + (moving ? 0 : 0.5 * Math.sin(t * 2.1 + s));
        ex = s * 24.6; ey = -0.5 - 4 * a;
      }
      limbLive(ctx, s * SHX, SHY, ex, ey, hx2, hy2, 7.4, limbCol, lx, ly);
      const kg = keep(kid(p, s < 0 ? 3 : 4, dir, tier), -7, -7, 14, 14, sc, (g) => paintGlove(g, p, qx, qy, s));
      put(ctx, kg, hx2, hy2);
    }
    const kt = keep(kid(p, 5, dir, tier), -26.5, -9.4, 53, 23, sc, (g) => paintTorso(g, p, qx, qy, -2.2));
    put(ctx, kt, 0, 0);

    // ---- 頭（体と逆に、わずかに回る）
    ctx.rotate(-twist - sw * 0.04);
    const hb = p.ring ? 22 : 17.5;
    const kh = keep(kid(p, 6, dir, tier), -hb, -hb, hb * 2, hb * 2, sc, (g) => paintHelmet(g, p, qx, qy, false));
    put(ctx, kh, 0, hy);
    helmetLive(ctx, p, t, 0, hy, lx, ly, false);

    // ---- ぶつかったときの光
    if (hurt > 0.02) {
      ctx.globalCompositeOperation = 'lighter'; ctx.globalAlpha = hurt * 0.55;
      put(ctx, kh, 0, hy); put(ctx, kt, 0, 0);
      ctx.globalAlpha = 1; ctx.globalCompositeOperation = 'source-over';
      glowAt(ctx, 0, 0, 38, '255,96,76', 0.55 * hurt);
    }
  }

  // ================================================================ 正面の全身図
  const FL = [-0.6, -0.8];                               // 正面図の光（左上）
  const HEADY = -63;                                     // ヘルメットの中心の高さ

  function fBoot(g, p, x, s) {
    const y = 84;
    g.beginPath();
    g.moveTo(x - 12.5, y); g.lineTo(x + 12.5, y);
    g.bezierCurveTo(x + 14 + s * 3, y + 8, x + 16 + s * 3.5, y + 15, x + 15 + s * 3.5, y + 20);
    g.lineTo(x - 15 + s * 3.5, y + 20);
    g.bezierCurveTo(x - 16 + s * 3.5, y + 15, x - 14 + s * 3, y + 8, x - 12.5, y);
    g.closePath();
    g.fillStyle = vol(g, x, y + 8, 20, p.boot, FL[0], FL[1], 0.45); g.fill(); ink(g, 1.7);
    // くつ底
    rr(g, x - 16.5 + s * 3.5, y + 15.5, 33, 6.4, 2.6);
    g.fillStyle = p.bootKind === 'trek' ? '#D8B682' : p.bootKind === 'ice' ? '#E6F4F8' : p.dark.l; g.fill(); ink(g, 1.5);
    g.strokeStyle = 'rgba(16,19,28,0.35)'; g.lineWidth = 0.9;
    for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(x + s * 3.5 + i * 5.6, y + 17.4); g.lineTo(x + s * 3.5 + i * 5.6, y + 21.2); g.stroke(); }
    // つま先
    g.beginPath(); g.ellipse(x + s * 3, y + 12.5, 10.5, 4.6, 0, Math.PI, TAU); g.fillStyle = 'rgba(255,255,255,0.22)'; g.fill();
    // 足首の輪
    rr(g, x - 13.6, y - 3, 27.2, 6.4, 3); g.fillStyle = lin(g, x, y, 14, p.metal, FL[0], 0); g.fill(); ink(g, 1.4);
    if (p.bootKind === 'trek') {
      g.strokeStyle = '#FFEBC8'; g.lineWidth = 1.3; g.lineCap = 'round';
      for (let i = 0; i < 3; i++) { g.beginPath(); g.moveTo(x - 5 + s * 2, y + 5 + i * 3.4); g.lineTo(x + 5 + s * 2, y + 6.6 + i * 3.4); g.moveTo(x + 5 + s * 2, y + 5 + i * 3.4); g.lineTo(x - 5 + s * 2, y + 6.6 + i * 3.4); g.stroke(); }
    } else if (p.bootKind === 'ice') {
      g.fillStyle = '#F4FAFC'; g.strokeStyle = INK; g.lineWidth = 0.9;
      for (let i = -2; i <= 2; i++) { const bx = x + s * 3.5 + i * 6.4; g.beginPath(); g.moveTo(bx - 2.2, y + 21.4); g.lineTo(bx, y + 26.6); g.lineTo(bx + 2.2, y + 21.4); g.closePath(); g.fill(); g.stroke(); }
      g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 1.2; g.lineCap = 'round';
      g.beginPath(); g.moveTo(x - 7, y + 6); g.lineTo(x - 3, y + 6); g.moveTo(x - 5, y + 4); g.lineTo(x - 5, y + 8); g.stroke();
    } else {
      g.strokeStyle = 'rgba(16,19,28,0.3)'; g.lineWidth = 1; g.beginPath(); g.moveTo(x - 11, y + 8.4); g.quadraticCurveTo(x, y + 11, x + 11, y + 8.4); g.stroke();
    }
    g.beginPath(); g.ellipse(x - 6 + s * 2, y + 7, 2.3, 4.6, 0.3, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.36)'; g.fill();
  }

  // 筒のような手足（左から光）
  function fTube(g, x0, y0, x1, y1, r, c) {
    const ang = Math.atan2(y1 - y0, x1 - x0), nx = -Math.sin(ang), ny = Math.cos(ang);
    g.lineCap = 'round';
    g.beginPath(); g.moveTo(x0, y0); g.lineTo(x1, y1);
    g.strokeStyle = INK; g.lineWidth = r * 2 + 3.2; g.stroke();
    const mx = (x0 + x1) / 2, my = (y0 + y1) / 2, sgn = nx > 0 ? -1 : 1;
    const q = g.createLinearGradient(mx + nx * r * sgn, my + ny * r * sgn, mx - nx * r * sgn, my - ny * r * sgn);
    q.addColorStop(0, c.m); q.addColorStop(0.24, c.hh); q.addColorStop(0.55, c.m); q.addColorStop(0.9, c.l); q.addColorStop(1, c.m);
    g.strokeStyle = q; g.lineWidth = r * 2; g.stroke();
  }

  function fJoint(g, p, x, y, r) {
    circle(g, x, y, r); g.fillStyle = vol(g, x, y, r, p.metal, FL[0], FL[1]); g.fill(); ink(g, 1.3);
    circle(g, x, y, r * 0.42); g.fillStyle = p.dark.m; g.fill();
    circle(g, x - r * 0.12, y - r * 0.14, r * 0.14); g.fillStyle = 'rgba(255,255,255,0.6)'; g.fill();
  }

  // いちばん下の層：影・バックパック・足
  function paintFrontBase(g, p, u) {
    u.shadow(g, 2, 105, 46, 7.5, 0.5);
    const pk = p.packKind, pw = pk === 'deep' ? 40 : 35;
    if (pk === 'jet') {
      for (const s of [-1, 1]) {
        g.beginPath(); g.moveTo(s * 30, -6); g.lineTo(s * 47, 20); g.lineTo(s * 45, 31); g.lineTo(s * 30, 26); g.closePath();
        g.fillStyle = lin(g, s * 38, 14, 14, p.pack, FL[0], FL[1]); g.fill(); ink(g, 1.6);
        g.strokeStyle = 'rgba(255,255,255,0.7)'; g.lineWidth = 1.4; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 36, 6); g.lineTo(s * 43.5, 19.5); g.stroke();
        g.beginPath(); g.moveTo(s * 27, 30); g.lineTo(s * 39, 30); g.lineTo(s * 42, 42); g.lineTo(s * 24, 42); g.closePath();
        g.fillStyle = lin(g, s * 33, 36, 10, p.dark, FL[0], FL[1]); g.fill(); ink(g, 1.5);
      }
    }
    rr(g, -pw, -44, pw * 2, 76, 12); g.fillStyle = lin(g, 0, -6, pw, p.pack, FL[0], FL[1]); g.fill(); ink(g, 1.8);
    for (const s of [-1, 1]) {                             // 肩ごしに見えるタンク
      const tx = s * 30, tc = pk === 'std' ? p.metal : p.pack;
      rr(g, tx - 8.5, -58, 17, 35, 8.5);
      const q = g.createLinearGradient(tx - 8.5, 0, tx + 8.5, 0);
      q.addColorStop(0, tc.m); q.addColorStop(0.28, tc.hh); q.addColorStop(0.6, tc.m); q.addColorStop(1, tc.d);
      g.fillStyle = q; g.fill(); ink(g, 1.6);
      g.strokeStyle = 'rgba(16,19,28,0.35)'; g.lineWidth = 1; g.beginPath(); g.moveTo(tx - 8, -49); g.lineTo(tx + 8, -49); g.stroke();
      if (pk === 'deep') { g.fillStyle = '#F2C230'; g.fillRect(tx - 7.8, -45, 15.6, 3.6); g.fillStyle = '#1A1D28'; for (let i = 0; i < 4; i++) g.fillRect(tx - 7.8 + i * 4.2, -45, 2, 3.6); }
      if (pk === 'jet') { g.fillStyle = '#FFFFFF'; g.fillRect(tx - 7.8, -45, 15.6, 3); }
    }
    const kneeY = 56;
    for (const s of [-1, 1]) {
      fTube(g, s * 13, 30, s * 13.6, 82, 12.4, p.suit);
      if (p.robot) fJoint(g, p, s * 13.3, kneeY, 7.6);
      else {
        rr(g, s * 13.3 - 9.2, kneeY - 7.6, 18.4, 15.2, 5.4); g.fillStyle = lin(g, s * 13.3, kneeY, 10, p.shade, FL[0], FL[1]); g.fill(); ink(g, 1.3);
        g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1; g.lineCap = 'round'; g.beginPath(); g.moveTo(s * 13.3 - 5.6, kneeY - 4.2); g.lineTo(s * 13.3 + 2, kneeY - 4.2); g.stroke();
      }
      // しわと色の帯
      g.strokeStyle = 'rgba(16,19,28,0.22)'; g.lineWidth = 1; g.lineCap = 'round';
      g.beginPath(); g.moveTo(s * 13 - 9, 41.5); g.quadraticCurveTo(s * 13, 44.6, s * 13 + 9, 41.5); g.moveTo(s * 13.4 - 9, 70); g.quadraticCurveTo(s * 13.4, 73, s * 13.4 + 9, 70); g.stroke();
      g.fillStyle = p.accent.m; g.fillRect(s * 13.5 - 12.2, 75, 24.4, 3.6);
      g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(s * 13.5 - 12.2, 75, 24.4, 0.9);
      fBoot(g, p, s * 14, s);
    }
    // またの影
    const cr = g.createLinearGradient(0, 30, 0, 46); cr.addColorStop(0, 'rgba(10,14,30,0.4)'); cr.addColorStop(1, 'rgba(10,14,30,0)');
    g.fillStyle = cr; g.fillRect(-24, 30, 48, 16);
  }

  // まん中の層：腕・胴・ベルト・胸の操作盤
  function paintFrontUpper(g, p) {
    for (const s of [-1, 1]) {
      const hx = s * 41, hy = 25;
      fTube(g, s * 30, -21, s * 37.6, 2, 9.8, p.suit);
      fTube(g, s * 37.6, 2, hx, hy - 6, 9.2, p.suit);
      if (p.robot) { fJoint(g, p, s * 30, -21, 8.2); fJoint(g, p, s * 37.6, 2, 6.4); }
      else {
        g.strokeStyle = 'rgba(16,19,28,0.24)'; g.lineWidth = 1; g.beginPath(); g.moveTo(s * 37.6 - 8, 0); g.quadraticCurveTo(s * 37.6, 4.4, s * 37.6 + 8, 1.2); g.stroke();
        g.save(); g.translate(s * 32.4, -12.5); g.rotate(s * -0.3); g.fillStyle = p.accent.m; g.fillRect(-10.4, -2, 20.8, 4.2); g.fillStyle = 'rgba(255,255,255,0.35)'; g.fillRect(-10.4, -2, 20.8, 1); g.restore();
      }
      // 手ぶくろ
      rr(g, hx - 9.6, hy - 9.4, 19.2, 6, 2.8); g.fillStyle = lin(g, hx, hy - 6, 10, p.metal, FL[0], 0); g.fill(); ink(g, 1.3);
      circle(g, hx, hy + 5, 10.6); g.fillStyle = vol(g, hx, hy + 5, 10.6, p.glove, FL[0], FL[1]); g.fill(); ink(g, 1.6);
      circle(g, hx - s * 9, hy + 2.4, 4.2); g.fillStyle = vol(g, hx - s * 9, hy + 2.4, 4.2, p.glove, FL[0], FL[1]); g.fill(); ink(g, 1.3);
      g.strokeStyle = 'rgba(16,19,28,0.38)'; g.lineWidth = 1; g.lineCap = 'round';
      g.beginPath(); g.moveTo(hx - 3.6, hy + 8); g.lineTo(hx - 3.6, hy + 14.6); g.moveTo(hx + 0.8, hy + 8.8); g.lineTo(hx + 0.8, hy + 15.4); g.moveTo(hx + 5, hy + 8); g.lineTo(hx + 5, hy + 14.2); g.stroke();
    }
    // 胴
    const tw = 57, th = 66;
    rr(g, -tw / 2, -33, tw, th, 17); g.fillStyle = vol(g, 0, -2, 40, p.suit, FL[0], FL[1], 0.55); g.fill();
    g.save(); rr(g, -tw / 2, -33, tw, th, 17); g.clip();
    if (p.suitKind === 'heat') {
      g.strokeStyle = 'rgba(16,19,28,0.15)'; g.lineWidth = 0.9;
      for (let i = -110; i < 110; i += 10) { g.beginPath(); g.moveTo(i, -33); g.lineTo(i + 70, 37); g.moveTo(i + 70, -33); g.lineTo(i, 37); g.stroke(); }
      const sh = g.createLinearGradient(-30, -33, 30, 33);
      sh.addColorStop(0.12, 'rgba(255,255,255,0)'); sh.addColorStop(0.3, 'rgba(255,255,255,0.55)'); sh.addColorStop(0.44, 'rgba(255,255,255,0)'); sh.addColorStop(0.7, 'rgba(255,255,255,0.3)'); sh.addColorStop(0.84, 'rgba(255,255,255,0)');
      g.fillStyle = sh; g.fillRect(-30, -34, 60, 70);
    }
    // 両わきの色の帯
    for (const s of [-1, 1]) { g.fillStyle = p.accent.m; g.fillRect(s * 21 - 2.6, -34, 5.2, 70); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fillRect(s * 21 - 2.6, -34, 1.3, 70); }
    if (p.suitKind === 'storm') {
      g.strokeStyle = css(p.accent.c); g.lineWidth = 5.4;
      g.beginPath(); g.moveTo(-26, -30); g.lineTo(24, 22); g.moveTo(26, -30); g.lineTo(-24, 22); g.stroke();
      g.strokeStyle = 'rgba(255,236,200,0.45)'; g.lineWidth = 0.9; g.setLineDash([2.4, 2.4]);
      g.beginPath(); g.moveTo(-28, -28); g.lineTo(22, 24); g.moveTo(28, -28); g.lineTo(-22, 24); g.stroke(); g.setLineDash([]);
      for (const s of [-1, 1]) { rr(g, s * 22 - 10, -35, 20, 15, 6); g.fillStyle = lin(g, s * 22, -28, 11, p.accent, FL[0], FL[1]); g.fill(); g.strokeStyle = INK_SOFT; g.lineWidth = 1; g.stroke(); }
    }
    // しわ
    g.strokeStyle = 'rgba(16,19,28,0.2)'; g.lineWidth = 1; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-17, 13); g.quadraticCurveTo(-8, 17, -2, 14.5); g.moveTo(17, 13); g.quadraticCurveTo(9, 16.4, 3, 14.5); g.moveTo(-24, -4); g.quadraticCurveTo(-19, -1, -17, 4); g.moveTo(24, -4); g.quadraticCurveTo(19, -1, 17, 4); g.stroke();
    // ヘルメットの影と、下のかげり、右からの青い照り返し
    const ao = g.createLinearGradient(0, -34, 0, -16); ao.addColorStop(0, 'rgba(10,14,30,0.5)'); ao.addColorStop(1, 'rgba(10,14,30,0)');
    g.fillStyle = ao; g.fillRect(-30, -34, 60, 18);
    const lo = g.createLinearGradient(0, 14, 0, 34); lo.addColorStop(0, 'rgba(10,14,30,0)'); lo.addColorStop(1, 'rgba(10,14,30,0.3)');
    g.fillStyle = lo; g.fillRect(-30, 14, 60, 20);
    rr(g, -tw / 2 + 1.8, -31.2, tw - 2.4, th - 2.4, 15.6); g.strokeStyle = 'rgba(255,255,255,0.34)'; g.lineWidth = 1.2; g.stroke();
    rr(g, -tw / 2 - 1.2, -34, tw, th, 17); g.strokeStyle = 'rgba(150,190,255,0.3)'; g.lineWidth = 1.6; g.stroke();
    g.restore();
    rr(g, -tw / 2, -33, tw, th, 17); ink(g, 1.9);
    // ベルト
    rr(g, -27.6, 19.6, 55.2, 8.4, 3.4); g.fillStyle = lin(g, 0, 24, 28, p.shade, FL[0], FL[1]); g.fill(); ink(g, 1.4);
    rr(g, -6.4, 18.6, 12.8, 10.4, 2.4); g.fillStyle = lin(g, 0, 24, 7, p.metal, FL[0], FL[1]); g.fill(); ink(g, 1.2);
    rr(g, -3.4, 21.4, 6.8, 4.8, 1.2); g.fillStyle = p.accent.m; g.fill();
    for (const s of [-1, 1]) { rr(g, s * 17.4 - 4.2, 20.6, 8.4, 9.4, 2); g.fillStyle = lin(g, s * 17.4, 25, 5, p.shade, FL[0], FL[1]); g.fill(); ink(g, 1.1); g.strokeStyle = 'rgba(16,19,28,0.4)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(s * 17.4 - 4, 23.6); g.lineTo(s * 17.4 + 4, 23.6); g.stroke(); }
    // ホース
    if (!p.robot) for (const s of [-1, 1]) {
      g.beginPath(); g.moveTo(s * 25.5, -36); g.bezierCurveTo(s * 33, -22, s * 28, -8, s * 16.2, -5);
      g.strokeStyle = INK; g.lineWidth = 5.6; g.lineCap = 'round'; g.stroke();
      g.strokeStyle = p.dark.m; g.lineWidth = 3.4; g.stroke();
      g.setLineDash([1.6, 2.6]); g.strokeStyle = 'rgba(255,255,255,0.36)'; g.lineCap = 'butt'; g.stroke(); g.setLineDash([]);
      circle(g, s * 16, -5, 3.6); g.fillStyle = vol(g, s * 16, -5, 3.6, p.metal, FL[0], FL[1]); g.fill(); ink(g, 1.1);
    }
    // 胸の操作盤（動く線とあかりは毎回描く）
    rr(g, -15.5, -17, 31, 23, 4.6); g.fillStyle = lin(g, 0, -6, 16, p.dark, FL[0], FL[1]); g.fill(); ink(g, 1.4);
    rr(g, -12.4, -14, 15.6, 10.4, 1.8); g.fillStyle = '#081320'; g.fill();
    g.fillStyle = 'rgba(255,255,255,0.1)'; g.fillRect(-12, -13.8, 14.8, 3.4);
    circle(g, 8.6, -11.6, 2.2); g.fillStyle = p.accent.m; g.fill(); ink(g, 0.9);
    circle(g, 8.6, -5.6, 2.2); g.fillStyle = '#5A2A2A'; g.fill(); ink(g, 0.9);
    g.fillStyle = 'rgba(255,255,255,0.75)'; for (let i = 0; i < 4; i++) g.fillRect(-11.6 + i * 4.3, 0.6, 2.8, 2.2);
    g.fillStyle = p.accent.m; g.fillRect(5.6, 0.6, 6.6, 2.2);
    if (p.robot) { circle(g, 0, 12.4, 3.6); g.fillStyle = p.lampDim; g.fill(); ink(g, 1); }
  }

  // ================================================================ 顔
  // 顔は 8 種類。ヘルメットのガラスごしに見える。動かない部分（頭・髪・肌の影）はとっておき、
  // 目・まゆ・口だけを毎回描く。K-7 は同じ id の「画面の顔」になる
  const FACES = {
    smile: { skin: [241, 201, 165], hair: [44, 41, 54], iris: [112, 70, 40], U: 5.2, L: 4.5, tilt: 0, by: -6.6, bi: 0.2, bo: 0.6, arch: 1.5, bw: 1.7, W: 5.2, s: 1, O: 0, blush: 0.3 },
    brave: { skin: [146, 94, 62], hair: [30, 25, 27], iris: [70, 42, 24], U: 4.4, L: 4.2, tilt: -0.1, by: -6, bi: 1.3, bo: -0.7, arch: 0.8, bw: 2.4, W: 4.6, s: 0.55, O: 0, asym: 0.55, blush: 0.2, jaw: 1.12 },
    gentle: { skin: [251, 224, 207], hair: [184, 136, 88], iris: [98, 130, 80], U: 4.9, L: 4.5, tilt: 0.15, by: -7, bi: -0.5, bo: 1, arch: 1.2, bw: 1.35, W: 3.9, s: 0.8, O: 0, blush: 0.55 },
    freckle: { skin: [252, 227, 210], hair: [204, 84, 44], iris: [58, 142, 98], U: 5.7, L: 4.7, tilt: 0, by: -7.3, bi: 0, bo: 0.3, arch: 1.6, bw: 1.5, W: 6, s: 1.1, O: 0.62, teeth: 1, blush: 0.36 },
    glasses: { skin: [219, 182, 140], hair: [32, 32, 44], iris: [66, 46, 36], U: 5, L: 4.4, tilt: 0, by: -7.4, bi: 0.2, bo: 0.4, arch: 1, bw: 1.6, W: 3.8, s: 0.75, O: 0, blush: 0.24 },
    beard: { skin: [222, 170, 126], hair: [146, 150, 160], iris: [84, 122, 162], U: 4.5, L: 4.1, tilt: 0.07, by: -6.4, bi: 0.2, bo: 0.8, arch: 1.3, bw: 2.3, W: 4.4, s: 0.85, O: 0, blush: 0.26, jaw: 1.08 },
    wink: { skin: [228, 178, 138], hair: [234, 196, 94], iris: [60, 124, 198], U: 5.2, L: 4.5, tilt: -0.04, by: -6.7, bi: 0.3, bo: 0.2, arch: 1.5, bw: 1.6, W: 5, s: 1.05, O: 0.34, teeth: 1, asym: 0.9, blush: 0.3, wink: 1 },
    sleepy: { skin: [178, 124, 84], hair: [46, 62, 114], iris: [176, 122, 48], U: 2.3, L: 4.2, tilt: 0.1, by: -6, bi: -0.7, bo: 0.9, arch: 0.5, bw: 1.7, W: 2.1, s: 0, O: 0.46, round: 1, blush: 0.22 }
  };
  const LED = { smile: ['arc', 'arc'], brave: ['angled', 'angled'], gentle: ['big', 'big'], freckle: ['star', 'star'], glasses: ['square', 'square'], beard: ['round', 'round'], wink: ['round', 'arc'], sleepy: ['line', 'line'] };
  const faceMade = {};
  faceOf = function (id) {
    if (!Object.prototype.hasOwnProperty.call(FACES, id)) id = 'smile';
    let f = faceMade[id];
    if (f) return f;
    const d = FACES[id], skin = d.skin, dk = [skin[0] * 0.6, skin[1] * 0.42, skin[2] * 0.4];
    f = { id };
    for (const k in d) f[k] = d[k];
    f.S = { hh: css(tone(skin, 0.4)), h: css(tone(skin, 0.18)), m: css(skin), l: css(mix(skin, dk, 0.32)), d: css(mix(skin, dk, 0.62)) };
    f.dk = trio(dk);
    f.lid = css(mix(skin, dk, 0.16)); f.under = css(mix(skin, dk, 0.08));
    f.lipC = css(mix(skin, [198, 74, 86], 0.5)); f.lipD = css(mix(mix(skin, [198, 74, 86], 0.5), [70, 22, 30], 0.6));
    f.line = css(mix(dk, [34, 18, 22], 0.65)); f.lineSoft = css(mix(dk, [34, 18, 22], 0.4), 0.55);
    f.H = ramp(d.hair); f.hairDark = css(tone(d.hair, -0.5), 0.92);
    f.browC = css(lum(d.hair) > 120 ? mix(d.hair, [84, 52, 34], 0.5) : tone(d.hair, -0.15));
    f.blushRgb = lum(skin) < 150 ? '222,96,86' : '255,126,134';
    f.hairRgb = trio(d.hair); f.skinRgb = trio(skin);
    f.led = LED[id];
    return (faceMade[id] = f);
  };

  const FACE_Y = HEADY - 1;                               // 顔の中心（正面図の座標）
  const FS = 1.1;                                         // ヘルメットの中での顔の大きさ
  function visorPath(g) {
    const HY = HEADY;
    g.beginPath();
    g.moveTo(-25.4, HY - 3);
    g.bezierCurveTo(-26, HY - 21, -15, HY - 25.6, 0, HY - 25.6);
    g.bezierCurveTo(15, HY - 25.6, 26, HY - 21, 25.4, HY - 3);
    g.bezierCurveTo(25, HY + 12, 14.6, HY + 20.4, 0, HY + 20.4);
    g.bezierCurveTo(-14.6, HY + 20.4, -25, HY + 12, -25.4, HY - 3);
    g.closePath();
  }
  function facePath(g, j) {
    const jx = 10.6 * j;
    g.beginPath(); g.moveTo(0, -17.6);
    g.bezierCurveTo(10.6, -17.6, 16.5, -10.5, 16.2, -1.5);
    g.bezierCurveTo(16, 6.6, jx, 13.2, 5, 15.5);
    g.quadraticCurveTo(0, 17, -5, 15.5);
    g.bezierCurveTo(-jx, 13.2, -16, 6.6, -16.2, -1.5);
    g.bezierCurveTo(-16.5, -10.5, -10.6, -17.6, 0, -17.6);
    g.closePath();
  }
  // 左のこめかみから頭の上を通って右のこめかみへ
  function capTop(g, gs, gt, yl) {
    g.moveTo(-(16.6 + gs), yl);
    g.bezierCurveTo(-(17.9 + gs), -11.5, -11.5, -(18.4 + gt), 0, -(18.7 + gt));
    g.bezierCurveTo(11.5, -(18.4 + gt), 17.9 + gs, -11.5, 16.6 + gs, yl);
  }
  const shadeOf = (f, a) => 'rgba(' + f.dk + ',' + a + ')';
  // 髪のかたまり。path() で形を作り、inside() で中の毛の流れを描く
  function hairMass(g, f, path, inside) {
    path();
    const q = g.createLinearGradient(-13, -23, 11, 8);
    q.addColorStop(0, f.H.h); q.addColorStop(0.4, f.H.m); q.addColorStop(1, f.H.l);
    g.fillStyle = q; g.fill();
    g.save(); path(); g.clip();
    if (inside) inside();
    g.restore();
    path(); g.strokeStyle = f.hairDark; g.lineWidth = 0.9; g.lineJoin = 'round'; g.stroke();
  }
  function strand(g, col, w, a, x1, y1, cx, cy, x2, y2) {
    g.globalAlpha = a; g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round';
    g.beginPath(); g.moveTo(x1, y1); g.quadraticCurveTo(cx, cy, x2, y2); g.stroke(); g.globalAlpha = 1;
  }
  // 頭のてっぺんの、つやの帯
  function gloss(g, f, y, a) {
    g.globalAlpha = a === undefined ? 0.34 : a; g.strokeStyle = f.H.hh; g.lineWidth = 2.4; g.lineCap = 'round';
    g.beginPath(); g.moveTo(-11.5, y + 2.6); g.quadraticCurveTo(-2, y - 2.4, 8.5, y + 0.6); g.stroke();
    g.lineWidth = 1; g.beginPath(); g.moveTo(10.2, y + 1.3); g.lineTo(12.2, y + 2.4); g.stroke();
    g.globalAlpha = 1;
  }
  // 前髪が、ひたいに落とす影
  function fringeShadow(g, f, path) {
    g.save(); facePath(g, f.jaw || 1); g.clip(); g.translate(0.5, 1.8); path(); g.fillStyle = shadeOf(f, 0.26); g.fill(); g.restore();
  }
  function bumps(g, f, list) {
    g.strokeStyle = f.hairDark; g.lineWidth = 1.8;
    for (const c of list) { circle(g, c[0], c[1], c[2]); g.stroke(); }
    const q = g.createLinearGradient(-13, -23, 11, 8);
    q.addColorStop(0, f.H.h); q.addColorStop(0.4, f.H.m); q.addColorStop(1, f.H.l);
    g.fillStyle = q;
    for (const c of list) { circle(g, c[0], c[1], c[2]); g.fill(); }
    g.lineCap = 'round';
    list.forEach((c, i) => {                                // くるんとした毛のつや
      g.globalAlpha = 0.55; g.strokeStyle = f.H.hh; g.lineWidth = 0.9;
      g.beginPath(); g.arc(c[0] - 0.3, c[1] - 0.3, c[2] * 0.56, Math.PI * (0.95 + (i % 3) * 0.12), Math.PI * (1.75 + (i % 3) * 0.12)); g.stroke();
      g.globalAlpha = 0.5; g.strokeStyle = f.H.d; g.lineWidth = 0.7;
      g.beginPath(); g.arc(c[0] + 0.5, c[1] + 0.5, c[2] * 0.5, Math.PI * 0.1, Math.PI * 0.75); g.stroke();
    });
    g.globalAlpha = 1;
  }

  // ---- 顔のうしろの髪
  const HAIR_BACK = {
    smile(g, f) { hairMass(g, f, () => { g.beginPath(); capTop(g, 1.3, 2.3, 3); g.closePath(); }); },
    brave(g, f) { hairMass(g, f, () => { g.beginPath(); capTop(g, 0.3, 2.4, -3); g.closePath(); }); },
    gentle(g, f) {
      hairMass(g, f, () => { g.beginPath(); capTop(g, 1, 1.7, 2); g.closePath(); });
    },
    freckle(g, f) {
      bumps(g, f, [[-17.4, 3.4, 4.3], [17.4, 3.4, 4.3], [-18.9, -3.6, 4.9], [18.9, -3.6, 4.9], [-16.6, -10.6, 5.3], [16.6, -10.6, 5.3], [-10.8, -16.4, 5.5], [10.8, -16.4, 5.5], [-3.8, -19.2, 5.5], [3.8, -19.3, 5.5], [0, -13, 8], [-9, -9, 8], [9, -9, 8]]);
    },
    glasses(g, f) {
      hairMass(g, f, () => {
        g.beginPath(); capTop(g, 2.3, 2.2, -2);
        g.bezierCurveTo(19.9, 5, 18.8, 11.4, 13.2, 13.2); g.lineTo(-13.2, 13.2); g.bezierCurveTo(-18.8, 11.4, -19.9, 5, -18.9, -2); g.closePath();
      });
    },
    beard(g, f) { hairMass(g, f, () => { g.beginPath(); capTop(g, 0.7, 1.3, 1.5); g.closePath(); }); },
    wink(g, f) { hairMass(g, f, () => { g.beginPath(); capTop(g, 1.1, 2, 2.5); g.closePath(); }); },
    sleepy(g, f) {
      hairMass(g, f, () => {
        g.beginPath(); capTop(g, 1.7, 2.7, 3.6);
        g.lineTo(21.8, 1.2); g.lineTo(17.6, -1.4); g.lineTo(-17.6, -1.4); g.lineTo(-20.6, 4.2); g.closePath();
        g.moveTo(-17.4, -9); g.lineTo(-22.6, -12.4); g.lineTo(-16, -14.2); g.closePath();
        g.moveTo(16.6, -11); g.lineTo(22.2, -15.2); g.lineTo(13.6, -16.2); g.closePath();
        g.moveTo(-1, -20.4); g.bezierCurveTo(0.4, -24.6, 4.6, -26, 8.2, -23.4); g.bezierCurveTo(5.4, -23.6, 4, -22, 4.6, -19.6); g.closePath();
      });
    }
  };

  // ---- ひたいにかかる髪
  const HAIR_FRONT = {
    smile(g, f) {
      const path = () => {
        g.beginPath(); capTop(g, 0.9, 2.5, -2.5);
        g.lineTo(16.3, -6.4); g.quadraticCurveTo(13.6, -11.4, 7.4, -12.8);
        g.quadraticCurveTo(3, -9.2, -3.2, -7.6); g.quadraticCurveTo(-5.8, -7.3, -7.4, -5.4);
        g.quadraticCurveTo(-8.6, -8.2, -11.4, -7.4); g.quadraticCurveTo(-13.6, -6.6, -14.5, -3.8);
        g.quadraticCurveTo(-16, -6, -17.5, -2.5); g.closePath();
      };
      fringeShadow(g, f, path);
      hairMass(g, f, path, () => {
        strand(g, f.H.hh, 0.8, 0.5, 6.6, -14.6, -1, -12.6, -6.4, -7.6);
        strand(g, f.H.hh, 0.7, 0.4, 4.4, -16.6, -5, -14.6, -11, -8.6);
        strand(g, f.H.d, 0.7, 0.6, 7.6, -13.2, 1, -10.6, -3.4, -8.2);
        strand(g, f.H.d, 0.7, 0.5, 8.6, -14, 13.4, -12.6, 15.8, -7.2);
        strand(g, f.H.hh, 0.7, 0.35, 9.8, -16, 14.6, -14, 16.6, -9);
        gloss(g, f, -17.6);
      });
    },
    brave(g, f) {
      const path = () => {
        g.beginPath(); capTop(g, 0.2, 2.7, -5.6);
        g.lineTo(15.4, -10.4); g.quadraticCurveTo(14.6, -12.6, 12, -12.6); g.quadraticCurveTo(0, -13.6, -12, -12.6);
        g.quadraticCurveTo(-14.6, -12.6, -15.4, -10.4); g.lineTo(-16.8, -5.6); g.closePath();
      };
      // こめかみの、かりあげ
      g.save(); facePath(g, f.jaw); g.clip();
      for (const s of [-1, 1]) { const q = g.createLinearGradient(s * 17, 0, s * 12.6, 0); q.addColorStop(0, 'rgba(' + f.hairRgb + ',0.6)'); q.addColorStop(1, 'rgba(' + f.hairRgb + ',0)'); g.fillStyle = q; g.fillRect(s > 0 ? 12 : -18, -12, 6, 12.5); }
      g.restore();
      fringeShadow(g, f, path);
      hairMass(g, f, path, () => {
        g.lineCap = 'round';
        for (let i = 0; i < 90; i++) {                       // こまかい巻き毛
          const x = -17 + S.util.rand(i * 3 + 1) * 34, y = -22 + S.util.rand(i * 3 + 2) * 12, a = S.util.rand(i * 3 + 3) * TAU;
          g.globalAlpha = i % 3 ? 0.42 : 0.6; g.strokeStyle = i % 3 ? f.H.h : f.H.d; g.lineWidth = 0.65;
          g.beginPath(); g.arc(x, y, 1.05, a, a + 3.6); g.stroke();
        }
        g.globalAlpha = 1;
        gloss(g, f, -18.2, 0.2);
      });
    },
    gentle(g, f) {
      const path = () => {
        g.beginPath(); capTop(g, 0.8, 1.8, 0.4);
        g.quadraticCurveTo(15.6, -3.4, 15, -5.4); g.quadraticCurveTo(10, -12.8, -2.8, -15.8);
        g.quadraticCurveTo(-11.4, -12.6, -15, -5.4); g.quadraticCurveTo(-15.6, -3.4, -17.4, 0.4); g.closePath();
      };
      fringeShadow(g, f, path);
      hairMass(g, f, path, () => {
        strand(g, f.H.d, 0.7, 0.6, -2.8, -19.6, -2.6, -17.4, -2.8, -15.8);
        strand(g, f.H.hh, 0.9, 0.6, -5, -18.6, -13, -15, -16, -6.4);
        strand(g, f.H.hh, 0.8, 0.45, -3.6, -17.4, -10.6, -14.2, -14, -8);
        strand(g, f.H.hh, 0.9, 0.6, -0.6, -18.6, 9.6, -16.4, 15.8, -7);
        strand(g, f.H.d, 0.7, 0.45, -1.6, -17, 7.4, -14.4, 13.6, -8.4);
        strand(g, f.H.d, 0.7, 0.4, -4.4, -19.2, -15, -17, -17.4, -8);
        gloss(g, f, -18.4, 0.3);
      });
      // こめかみのおくれ毛
      for (const s of [-1, 1]) {
        strand(g, f.hairDark, 1.9, 1, s * 15.2, -5, s * 16.6, 1, s * 14.6, 7.6);
        strand(g, f.H.m, 1.1, 1, s * 15.2, -5, s * 16.6, 1, s * 14.6, 7.6);
      }
    },
    freckle(g, f) {
      const list = [[-13.4, -8.6, 3.9], [13.6, -8.8, 3.9], [-8.6, -11.6, 4.5], [8.8, -11.8, 4.5], [-2.8, -12.8, 4.7], [3.2, -13, 4.7]];
      g.save(); facePath(g, 1); g.clip(); g.translate(0.5, 1.8); g.fillStyle = shadeOf(f, 0.24); for (const c of list) { circle(g, c[0], c[1], c[2]); g.fill(); } g.restore();
      bumps(g, f, list);
    },
    glasses(g, f) {
      const path = () => {
        g.beginPath(); capTop(g, 1.1, 2.4, -2);
        g.lineTo(17, 9.2); g.quadraticCurveTo(15, 10.8, 13.4, 8.6); g.lineTo(13.7, -7);
        g.quadraticCurveTo(0, -9.2, -13.7, -7); g.lineTo(-13.4, 8.6); g.quadraticCurveTo(-15, 10.8, -17, 9.2); g.lineTo(-17.7, -2); g.closePath();
      };
      fringeShadow(g, f, path);
      hairMass(g, f, path, () => {
        for (let i = -5; i <= 5; i++) strand(g, i % 2 ? f.H.h : f.H.d, 0.6, 0.3, i * 2.5 + 0.4, -17.5, i * 2.6, -12, i * 2.55, -7.6);
        for (const s of [-1, 1]) { strand(g, f.H.h, 0.7, 0.4, s * 15.6, -8, s * 16.6, 0, s * 15.2, 8.6); }
        gloss(g, f, -15.6, 0.4);
      });
    },
    beard(g, f) {
      const path = () => {
        g.beginPath(); capTop(g, 0.5, 1.3, -3.6);
        g.lineTo(14.8, -9.6); g.quadraticCurveTo(12.6, -13.4, 9.6, -15); g.quadraticCurveTo(5, -12.2, 0, -12.6);
        g.quadraticCurveTo(-5, -12.2, -9.6, -15); g.quadraticCurveTo(-12.6, -13.4, -14.8, -9.6); g.lineTo(-17.1, -3.6); g.closePath();
      };
      fringeShadow(g, f, path);
      hairMass(g, f, path, () => {
        for (let i = 0; i < 16; i++) { const x = -15 + S.util.rand(i * 5 + 7) * 30; strand(g, i % 2 ? f.H.hh : f.H.d, 0.7, 0.5, x, -20, x * 1.02, -17, x * 1.05 + 0.4, -13.4); }
        gloss(g, f, -18, 0.3);
      });
    },
    wink(g, f) {
      const path = () => {
        g.beginPath(); g.moveTo(-17.3, -2); g.lineTo(-16, -6.4);
        g.quadraticCurveTo(-13.6, -11.4, -8, -11.2); g.quadraticCurveTo(1.6, -6, 10.4, -8.3);
        g.quadraticCurveTo(14.8, -9.4, 18.6, -12.8);
        g.bezierCurveTo(17.6, -19.4, 9, -23.4, 0.5, -22.9); g.bezierCurveTo(-11, -22.6, -19.2, -13, -17.3, -2); g.closePath();
      };
      fringeShadow(g, f, path);
      hairMass(g, f, path, () => {
        strand(g, f.H.hh, 1, 0.7, -12.6, -11.6, -2, -15.6, 14, -13.4);
        strand(g, f.H.hh, 0.8, 0.55, -14.6, -8.4, -3, -10.6, 9.6, -10.4);
        strand(g, f.H.d, 0.8, 0.55, -10.6, -13.8, 0, -18.4, 15.4, -15.6);
        strand(g, f.H.d, 0.7, 0.45, -15.6, -6, -8, -9.4, 0.6, -8.2);
        strand(g, f.H.hh, 0.8, 0.5, -8.6, -17.6, 2, -21.4, 13, -18.6);
        gloss(g, f, -19.4, 0.4);
      });
    },
    sleepy(g, f) {
      const path = () => {
        g.beginPath(); capTop(g, 1.2, 2.9, -2);
        g.lineTo(15.6, -5.4); g.quadraticCurveTo(15, -8.4, 13.4, -10.6); g.quadraticCurveTo(12.4, -8.6, 10.6, -7.6);
        g.quadraticCurveTo(9.8, -9.8, 7.4, -11.2); g.quadraticCurveTo(4.6, -8, 1.2, -4.4);
        g.quadraticCurveTo(0.4, -8.6, -2.2, -11.4); g.quadraticCurveTo(-4, -9.2, -6.4, -7.8);
        g.quadraticCurveTo(-7.4, -10, -9.6, -11.6); g.quadraticCurveTo(-11, -9.2, -13.2, -7.8);
        g.quadraticCurveTo(-13.8, -9.8, -15.2, -11.2); g.quadraticCurveTo(-15.8, -8, -17, -5.2); g.closePath();
      };
      fringeShadow(g, f, path);
      hairMass(g, f, path, () => {
        strand(g, f.H.hh, 0.8, 0.55, -2, -20.6, -8, -16, -9.4, -11.8);
        strand(g, f.H.hh, 0.8, 0.5, 2, -20.4, 3.4, -13, 1.6, -6.2);
        strand(g, f.H.hh, 0.8, 0.5, 5.4, -19.6, 10.6, -15.4, 13, -10.8);
        strand(g, f.H.d, 0.7, 0.6, -5.6, -19.6, -12.6, -15.6, -14.8, -11);
        strand(g, f.H.d, 0.7, 0.55, 0, -19, -1, -14, -2, -11.6);
        strand(g, f.H.d, 0.7, 0.5, 8.6, -18, 9.4, -14, 7.6, -11.4);
        gloss(g, f, -18.6, 0.28);
      });
    }
  };

  // 頭ぜんたい（動かない部分）。原点は顔の中心
  function paintFaceHead(g, p, f) {
    const j = f.jaw || 1, Sk = f.S;
    (HAIR_BACK[f.id] || HAIR_BACK.smile)(g, f);
    // 首
    rr(g, -6.6, 9.5, 13.2, 17, 4);
    const nq = g.createLinearGradient(0, 14, 0, 23); nq.addColorStop(0, Sk.d); nq.addColorStop(1, Sk.l);
    g.fillStyle = nq; g.fill(); g.strokeStyle = f.lineSoft; g.lineWidth = 0.8; g.stroke();
    if (f.id === 'gentle') {                                 // うしろで結んだ髪が、肩にかかる
      hairMass(g, f, () => { g.beginPath(); g.moveTo(9, 8); g.bezierCurveTo(17.5, 9, 20.4, 16, 17.4, 24.5); g.lineTo(9.4, 24.5); g.bezierCurveTo(12.4, 18, 11.4, 13, 7.6, 11.4); g.closePath(); }, () => {
        strand(g, f.H.hh, 0.8, 0.55, 12, 10.4, 17.4, 14, 15.6, 23.6); strand(g, f.H.d, 0.7, 0.5, 10.6, 11.6, 14.6, 15, 12.4, 23.6);
      });
      rr(g, 8.2, 8.2, 3.4, 4.6, 1.4); g.fillStyle = p.accent.m; g.fill(); g.strokeStyle = f.lineSoft; g.lineWidth = 0.6; g.stroke();
    }
    // インナーのえり
    g.beginPath(); g.ellipse(0, 27.6, 19, 9.6, 0, Math.PI, TAU); g.closePath();
    const cq = g.createLinearGradient(-16, 0, 16, 0); cq.addColorStop(0, '#3A4660'); cq.addColorStop(0.5, '#28324A'); cq.addColorStop(1, '#1A2236');
    g.fillStyle = cq; g.fill(); g.strokeStyle = 'rgba(10,13,22,0.9)'; g.lineWidth = 0.9; g.stroke();
    g.beginPath(); g.ellipse(0, 27.6, 16.4, 7.4, 0, Math.PI * 1.08, Math.PI * 1.92); g.strokeStyle = p.accent.m; g.lineWidth = 1.1; g.stroke();
    // 耳
    for (const s of [-1, 1]) {
      g.beginPath(); g.ellipse(s * 16.4, 1.5, 3.1, 4.3, s * 0.12, 0, TAU);
      g.fillStyle = s < 0 ? Sk.m : Sk.l; g.fill(); g.strokeStyle = f.lineSoft; g.lineWidth = 0.8; g.stroke();
      g.beginPath(); g.ellipse(s * 16.9, 1.7, 1.3, 2.4, s * 0.12, 0, TAU); g.fillStyle = shadeOf(f, 0.32); g.fill();
    }
    // 顔
    facePath(g, j);
    const fq = g.createRadialGradient(-4.6, -6.6, 1.5, 0, 0, 22.5);
    fq.addColorStop(0, Sk.hh); fq.addColorStop(0.28, Sk.h); fq.addColorStop(0.62, Sk.m); fq.addColorStop(1, Sk.l);
    g.fillStyle = fq; g.fill();
    g.save(); facePath(g, j); g.clip();
    // かげになる側と、あごの下
    let q = g.createLinearGradient(4, 0, 17, 0); q.addColorStop(0, shadeOf(f, 0)); q.addColorStop(1, shadeOf(f, 0.24));
    g.fillStyle = q; g.fillRect(4, -18, 13, 36);
    q = g.createLinearGradient(0, 9.5, 0, 17.5); q.addColorStop(0, shadeOf(f, 0)); q.addColorStop(1, shadeOf(f, 0.26));
    g.fillStyle = q; g.fillRect(-17, 9.5, 34, 8);
    // 目のくぼみ
    for (const s of [-1, 1]) {
      g.save(); g.translate(s * 7.4, 0.9); g.scale(1, 0.78);
      q = g.createRadialGradient(0, 0, 1, 0, 0, 7.4); q.addColorStop(0, shadeOf(f, 0.2)); q.addColorStop(0.5, shadeOf(f, 0.12)); q.addColorStop(1, shadeOf(f, 0));
      g.fillStyle = q; g.fillRect(-8, -8, 16, 16); g.restore();
    }
    // ほお
    for (const s of [-1, 1]) {
      g.save(); g.translate(s * 10.6, 7); g.scale(1, 0.66);
      q = g.createRadialGradient(0, 0, 0.5, 0, 0, 5.4); q.addColorStop(0, 'rgba(' + f.blushRgb + ',' + f.blush + ')'); q.addColorStop(1, 'rgba(' + f.blushRgb + ',0)');
      g.fillStyle = q; g.fillRect(-6, -6, 12, 12); g.restore();
    }
    // 鼻
    g.beginPath(); g.ellipse(0.7, 7.7, 2.3, 0.95, 0, 0, TAU); g.fillStyle = shadeOf(f, 0.3); g.fill();
    g.strokeStyle = shadeOf(f, 0.3); g.lineWidth = 0.75; g.lineCap = 'round';
    g.beginPath(); g.moveTo(1.7, 2.4); g.quadraticCurveTo(2.8, 5.6, 1.5, 7.2); g.stroke();
    q = g.createRadialGradient(-0.5, 5.7, 0, -0.5, 5.7, 1.7); q.addColorStop(0, 'rgba(255,255,255,0.5)'); q.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = q; g.fillRect(-2.4, 3.8, 3.8, 3.8);
    // 下くちびるの下
    g.beginPath(); g.ellipse(0, 14.3, 3.2, 0.95, 0, 0, TAU); g.fillStyle = shadeOf(f, 0.14); g.fill();
    // ガラスのふちからの照り返し
    q = g.createLinearGradient(9, 0, 16.6, 0); q.addColorStop(0, 'rgba(190,220,255,0)'); q.addColorStop(1, 'rgba(190,220,255,0.6)');
    facePath(g, j); g.strokeStyle = q; g.lineWidth = 2.6; g.stroke();
    q = g.createLinearGradient(-16.6, 0, -9, 0); q.addColorStop(0, 'rgba(255,255,255,0.42)'); q.addColorStop(1, 'rgba(255,255,255,0)');
    facePath(g, j); g.strokeStyle = q; g.lineWidth = 2.2; g.stroke();
    g.restore();
    facePath(g, j); g.strokeStyle = f.lineSoft; g.lineWidth = 0.85; g.stroke();

    if (f.id === 'freckle') {                                // そばかす
      g.fillStyle = 'rgba(176,96,58,0.62)';
      for (const d of [[-11.6, 5.2], [-9.4, 6.4], [-7.4, 5.2], [-12.4, 7.4], [-9.6, 8.6], [-5.6, 6.4], [11.6, 5.2], [9.4, 6.4], [7.4, 5.2], [12.4, 7.4], [9.6, 8.6], [5.6, 6.4], [-1.6, 4.6], [1.4, 4.2], [-3.2, 5.6], [3, 5.6]]) { circle(g, d[0], d[1], 0.55); g.fill(); }
    }
    if (f.id === 'beard') {
      // あごひげ
      const bp = () => {
        g.beginPath(); g.moveTo(-16.3, 3.4);
        g.bezierCurveTo(-16.4, 9.4, -11.8, 15.2, -5.2, 17.6); g.quadraticCurveTo(0, 19.4, 5.2, 17.6);
        g.bezierCurveTo(11.8, 15.2, 16.4, 9.4, 16.3, 3.4);
        g.quadraticCurveTo(13.8, 6.6, 9.6, 7.6); g.quadraticCurveTo(7.4, 12.8, 0, 13.6); g.quadraticCurveTo(-7.4, 12.8, -9.6, 7.6); g.quadraticCurveTo(-13.8, 6.6, -16.3, 3.4);
        g.closePath();
      };
      hairMass(g, f, bp, () => {
        g.lineCap = 'round';
        for (let i = 0; i < 70; i++) {
          const a = Math.PI * (0.06 + 0.88 * S.util.rand(i * 4 + 11)), r = 11.5 + S.util.rand(i * 4 + 12) * 6.5, x = Math.cos(a) * r * 1.02, y = 2.4 + Math.sin(a) * r * 0.94;
          g.globalAlpha = 0.6; g.strokeStyle = i % 3 === 0 ? '#5E6270' : '#F4F5F8'; g.lineWidth = 0.6;
          g.beginPath(); g.moveTo(x, y); g.lineTo(x + Math.cos(a) * 0.4, y + 1.5); g.stroke();
        }
        g.globalAlpha = 1;
      });
      // 目じりと、ひたいのしわ
      g.strokeStyle = shadeOf(f, 0.42); g.lineWidth = 0.5; g.lineCap = 'round';
      for (const s of [-1, 1]) { g.beginPath(); g.moveTo(s * 13.3, 0.3); g.lineTo(s * 14.5, -0.5); g.moveTo(s * 13.3, 2.1); g.lineTo(s * 14.6, 2.6); g.stroke(); }
      g.strokeStyle = shadeOf(f, 0.28); g.beginPath(); g.moveTo(-6, -9.6); g.quadraticCurveTo(0, -10.6, 6, -9.6); g.moveTo(-4, -8); g.quadraticCurveTo(0, -8.7, 4, -8); g.stroke();
    }
    (HAIR_FRONT[f.id] || HAIR_FRONT.smile)(g, f);
  }

  // 目やまゆより手前にあるもの（めがね・口ひげ）。ガラスの層に入れる
  function paintFaceOver(g, f) {
    if (f.id === 'glasses') {
      for (const s of [-1, 1]) {
        circle(g, s * 7.5, 1.5, 6.2); g.fillStyle = 'rgba(200,230,255,0.1)'; g.fill();
        g.strokeStyle = '#1A1C28'; g.lineWidth = 1.5; g.stroke();
        g.beginPath(); g.arc(s * 7.5, 1.5, 5.4, Math.PI * 1.1, Math.PI * 1.45); g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 0.6; g.stroke();
        // レンズの光
        g.strokeStyle = 'rgba(255,255,255,0.75)'; g.lineWidth = 1.1; g.lineCap = 'round';
        g.beginPath(); g.moveTo(s * 7.5 - 3.6, 0.4); g.lineTo(s * 7.5 - 1.2, -2.8); g.stroke();
        g.lineWidth = 0.6; g.beginPath(); g.moveTo(s * 7.5 - 2.2, 1.6); g.lineTo(s * 7.5 - 0.4, -0.8); g.stroke();
        g.strokeStyle = '#1A1C28'; g.lineWidth = 1.2; g.beginPath(); g.moveTo(s * 13.6, 0.6); g.lineTo(s * 16.6, -0.4); g.stroke();
      }
      g.strokeStyle = '#1A1C28'; g.lineWidth = 1.3; g.beginPath(); g.moveTo(-1.5, 0.9); g.quadraticCurveTo(0, -0.3, 1.5, 0.9); g.stroke();
    }
    if (f.id === 'beard') {
      const mp = () => {
        g.beginPath(); g.moveTo(0, 8.5);
        g.bezierCurveTo(2.6, 7.4, 6.4, 8.2, 8.4, 11.2); g.bezierCurveTo(5.6, 10.8, 2.8, 10.6, 0, 10.1);
        g.bezierCurveTo(-2.8, 10.6, -5.6, 10.8, -8.4, 11.2); g.bezierCurveTo(-6.4, 8.2, -2.6, 7.4, 0, 8.5); g.closePath();
      };
      hairMass(g, f, mp, () => {
        for (let i = -4; i <= 4; i++) { if (!i) continue; strand(g, i % 2 ? '#F4F5F8' : '#5E6270', 0.55, 0.6, i * 0.9, 8.6, i * 1.6, 9, i * 1.9, 10.6); }
      });
    }
  }

  // ひとみ（とっておく小さな絵）
  function paintIris(g, f) {
    const c = f.iris, r = 3.45;
    const q = g.createLinearGradient(0, -r, 0, r);
    q.addColorStop(0, css(tone(c, -0.62))); q.addColorStop(0.5, css(c)); q.addColorStop(1, css(tone(c, 0.42)));
    circle(g, 0, 0, r); g.fillStyle = q; g.fill();
    circle(g, 0, 0, r - 0.3); g.strokeStyle = css(tone(c, -0.66), 0.9); g.lineWidth = 0.6; g.stroke();
    g.beginPath(); g.arc(0, 0, r - 1.15, 0.14 * Math.PI, 0.86 * Math.PI); g.strokeStyle = css(tone(c, 0.62), 0.75); g.lineWidth = 0.95; g.lineCap = 'round'; g.stroke();
    circle(g, 0, 0.1, 1.5); g.fillStyle = '#0B0A12'; g.fill();
    circle(g, -1.3, -1.5, 1.2); g.fillStyle = '#FFFFFF'; g.fill();
    circle(g, 1.45, 1.55, 0.6); g.fillStyle = 'rgba(255,255,255,0.88)'; g.fill();
  }

  const EW = 4.8;                                         // 目のはば（半分）
  // 片目。U・L は上と下のまぶたの開きぐあい。m は左右（−1 が向かって左）
  function eyeLive(ctx, f, kI, x, y, m, U, L, tilt, ix, iy) {
    const w = EW, cx = w * 0.62;
    ctx.save(); ctx.translate(x, y); if (tilt) ctx.rotate(tilt * m);
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (U + L > 1.1) {
      // 白目
      ctx.beginPath(); ctx.moveTo(-w, 0); ctx.bezierCurveTo(-cx, -U, cx, -U, w, 0); ctx.bezierCurveTo(cx, L, -cx, L, -w, 0);
      ctx.fillStyle = '#FBF8F4'; ctx.fill();
      ctx.save(); ctx.clip();
      put(ctx, kI, ix, 0.35 + iy);
      ctx.fillStyle = 'rgba(40,24,40,0.2)'; ctx.fillRect(-w, -U, w * 2, U * 0.36);       // 上まぶたの影
      ctx.restore();
      // 下まぶたの線
      ctx.beginPath(); ctx.moveTo(-w * 0.62, L * 0.6); ctx.quadraticCurveTo(0, L * 0.84, w * 0.62, L * 0.6);
      ctx.strokeStyle = f.lineSoft; ctx.lineWidth = 0.5; ctx.stroke();
      // 上まぶたの線（目じりを少しだけのばす）
      ctx.beginPath(); ctx.moveTo(m * (w + 0.75), -0.3); ctx.lineTo(m * w, 0); ctx.bezierCurveTo(m * cx, -U, -m * cx, -U, -m * w, 0);
      ctx.strokeStyle = f.line; ctx.lineWidth = 1.15; ctx.stroke();
      if (U > 3) {                                          // ふたえの線
        ctx.beginPath(); ctx.moveTo(-w * 0.7, -U * 0.62 - 0.9); ctx.quadraticCurveTo(0, -U * 0.9 - 1.1, w * 0.7, -U * 0.62 - 0.9);
        ctx.strokeStyle = f.lineSoft; ctx.lineWidth = 0.45; ctx.stroke();
      }
    } else {
      // とじた目
      ctx.beginPath(); ctx.moveTo(-w, 0); ctx.bezierCurveTo(-cx, -U, cx, -U, w, 0);
      ctx.strokeStyle = f.line; ctx.lineWidth = 1.4; ctx.stroke();
    }
    ctx.restore();
  }

  const lerp = (a, b, t) => a + (b - a) * t;
  const mood = (o) => ({ happy: clamp(+o.happy || 0, 0, 1), hurt: clamp(+o.hurt || 0, 0, 1), alert: clamp(+o.alert || 0, 0, 1), talk: clamp(+o.talk || 0, 0, 1) });
  // まばたき（0 = 開いている、1 = とじている）。ときどき 2 回つづく
  function blinkAt(t, u, seed) {
    if (!t) return 0;
    const P = 3.4, n = Math.floor(t / P), q = t - n * P, at = 0.6 + u.rand(n * 7 + seed) * 2.2;
    let d = q - at;
    if (u.rand(n * 13 + seed + 5) > 0.72 && d > 0.2) d -= 0.26;
    return d > 0 && d < 0.17 ? Math.sin(Math.PI * d / 0.17) : 0;
  }

  // 顔の動く部分（原点は顔の中心）。px は画面での細かさ
  function faceLive(ctx, p, f, t, md, u, tier, px) {
    const h = md.happy, w = md.hurt, a = md.alert, k = md.talk;
    if (px < 0.4) {                                        // とても小さいときは、目の点と口だけ
      ctx.fillStyle = f.line;
      circle(ctx, -7.4, 1.8, 2.7); ctx.fill();
      if (f.wink) ctx.fillRect(4.4, 1, 6, 2); else { circle(ctx, 7.4, 1.8, 2.7); ctx.fill(); }
      ctx.fillStyle = f.lipD; ctx.fillRect(-3.4, 10.4, 6.8, 2);
      return;
    }
    const sc = TIERS[tier];
    const kI = keep(kid(p, 12, 0, tier), -4.2, -4.2, 8.4, 8.4, sc * 1.5, (g) => paintIris(g, f));
    // 目のうごき
    const sn = Math.floor(t / 1.7), sq = clamp((t - sn * 1.7) / 0.11, 0, 1);
    const ix = lerp((u.rand(sn * 2 + 40) - 0.5) * 1.5, (u.rand(sn * 2 + 42) - 0.5) * 1.5, t ? sq : 1) * (1 - a) * (1 - w);
    const iy = lerp((u.rand(sn * 2 + 41) - 0.5) * 0.7, (u.rand(sn * 2 + 43) - 0.5) * 0.7, t ? sq : 1) * (1 - a);
    const b = blinkAt(t, u, f.U > 2 ? 3 : 9);
    for (const m of [-1, 1]) {
      const hh = f.wink && m > 0 ? 1 : h;
      let U = lerp(f.U, Math.max(f.U, 5.3) + 1, a), L = f.L + a * 0.6, tilt = f.tilt * (1 - a);
      U = lerp(U, 3.3, hh); L = lerp(L, -2.7, hh);
      U = lerp(U, 0.5, w); L = lerp(L, 0.25, w); tilt = lerp(tilt, -0.34, w);
      if (b && U + L > 1.1) U = lerp(U, -L * 0.8, b);
      eyeLive(ctx, f, kI, m * 7.4, 1.7 + hh * 0.9, m, U, L, tilt, ix, iy);
    }
    // まゆ
    const by = f.by - 0.8 * h - 2.3 * a + 1.1 * w, bi = f.bi + 1.9 * w - 0.3 * h, bo = f.bo - 0.7 * w + 0.2 * a;
    ctx.beginPath();
    for (const m of [-1, 1]) { ctx.moveTo(m * 3.5, by + bi); ctx.quadraticCurveTo(m * 7.8, by - f.arch * (1 + 0.5 * a + 0.3 * h) * 1.6 + (bi + bo) * 0.5, m * 12.3, by + bo); }
    ctx.strokeStyle = f.browC; ctx.lineWidth = f.bw; ctx.lineCap = 'round'; ctx.stroke();
    // ほおの赤み（うれしいとき）
    if (h > 0.03) {
      const kb = glowOf(f.blushRgb);
      ctx.globalAlpha = 0.5 * h; ctx.drawImage(kb.c, -15.6, 3.4, 10, 7); ctx.drawImage(kb.c, 5.6, 3.4, 10, 7); ctx.globalAlpha = 1;
    }
    // 口
    const my = 10.7;
    let W = f.W, s = f.s, O = f.O, teeth = f.teeth || 0, round = f.round || 0;
    s = lerp(s, 1.35, h); O = Math.max(O, 0.55 * h); if (h > 0.3) teeth = Math.max(teeth, h); W = lerp(W, Math.max(W, 5.6), h); round *= 1 - h;
    if (k > 0.02) { const tk = k * (0.16 + 0.6 * Math.abs(Math.sin(t * 10.5)) * (0.6 + 0.4 * Math.sin(t * 3.7 + 1))); O = Math.max(O, tk); if (O === tk) teeth *= 0.5; }
    W = lerp(W, 2.2, a); s = lerp(s, 0, a); O = lerp(O, 0.5, a); round = lerp(round, 1, a); teeth *= 1 - a;
    W = lerp(W, 4.4, w); s = lerp(s, -0.55, w); O = lerp(O, 0.36, w); round *= 1 - w;
    const as = (f.asym || 0) * (1 - w) * (1 - a), yl = my - s * 0.9 + as * 0.7, yr = my - s * 0.9 - as * 0.9;
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    if (w > 0.5) {                                         // くいしばった歯
      const gw = 4.6, gy = my - 0.9, gh = 3.5;
      rr(ctx, -gw, gy, gw * 2, gh, 1.5); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.beginPath(); ctx.moveTo(-gw + 0.6, gy + gh * 0.5); ctx.lineTo(gw - 0.6, gy + gh * 0.5);
      ctx.moveTo(-1.6, gy + 0.4); ctx.lineTo(-1.6, gy + gh - 0.4); ctx.moveTo(1.6, gy + 0.4); ctx.lineTo(1.6, gy + gh - 0.4);
      ctx.strokeStyle = 'rgba(60,40,50,0.45)'; ctx.lineWidth = 0.45; ctx.stroke();
      rr(ctx, -gw, gy, gw * 2, gh, 1.5); ctx.strokeStyle = f.lipD; ctx.lineWidth = 0.95; ctx.stroke();
    } else if (round > 0.5) {
      ctx.beginPath(); ctx.ellipse(0, my + 0.9, W * 0.95, 1.1 + O * 3.4, 0, 0, TAU);
      ctx.fillStyle = '#4A1A24'; ctx.fill(); ctx.strokeStyle = f.lipD; ctx.lineWidth = 0.9; ctx.stroke();
      if (O > 0.4) { ctx.beginPath(); ctx.ellipse(0, my + 1.3 + O * 2.2, W * 0.55, 0.9, 0, 0, TAU); ctx.fillStyle = '#E8707E'; ctx.fill(); }
    } else if (O < 0.1) {
      ctx.beginPath(); ctx.moveTo(-W, yl); ctx.quadraticCurveTo(0, my + s * 2.1, W, yr);
      ctx.strokeStyle = f.lipD; ctx.lineWidth = 1.2; ctx.stroke();
      ctx.beginPath(); ctx.moveTo(-W * 0.4, my + s * 1.1 + 1.7); ctx.quadraticCurveTo(0, my + s * 1.5 + 2.5, W * 0.4, my + s * 1.1 + 1.7);
      ctx.strokeStyle = f.lipC; ctx.globalAlpha = 0.6; ctx.lineWidth = 1.3; ctx.stroke(); ctx.globalAlpha = 1;
    } else {
      const top = my + s * 0.9 - 0.2, bot = my + s * 2.1 + O * 7.4;
      ctx.beginPath(); ctx.moveTo(-W, yl); ctx.quadraticCurveTo(0, top, W, yr); ctx.quadraticCurveTo(0, bot, -W, yl); ctx.closePath();
      ctx.fillStyle = '#4A1A24'; ctx.fill();
      const depth = (bot - top) * 0.5;
      if (depth > 2.3) { ctx.beginPath(); ctx.ellipse(0, (yl + yr) * 0.25 + bot * 0.5 - 1.05, W * 0.44, 0.95, 0, 0, TAU); ctx.fillStyle = '#E8707E'; ctx.fill(); }
      if (teeth > 0.05) {
        ctx.beginPath(); ctx.moveTo(-W, yl); ctx.quadraticCurveTo(0, top, W, yr); ctx.quadraticCurveTo(0, top + Math.min(2.9, depth * 1.1), -W, yl); ctx.closePath();
        ctx.fillStyle = '#FFFFFF'; ctx.globalAlpha = teeth > 1 ? 1 : teeth; ctx.fill(); ctx.globalAlpha = 1;
      }
      ctx.beginPath(); ctx.moveTo(-W, yl); ctx.quadraticCurveTo(0, top, W, yr); ctx.quadraticCurveTo(0, bot, -W, yl); ctx.closePath();
      ctx.strokeStyle = f.lipD; ctx.lineWidth = 0.95; ctx.stroke();
    }
    // 冷やあせ
    if (w > 0.05) {
      const q = t ? (t * 0.9) % 1 : 0.3, x = 14.6, y = -8 + q * 7;
      ctx.globalAlpha = w * (1 - q * 0.6);
      ctx.beginPath(); ctx.moveTo(x, y - 2.6); ctx.bezierCurveTo(x + 2.2, y + 0.4, x + 1.5, y + 2.2, x, y + 2.2); ctx.bezierCurveTo(x - 1.5, y + 2.2, x - 2.2, y + 0.4, x, y - 2.6);
      ctx.fillStyle = '#A8DCFF'; ctx.fill(); ctx.strokeStyle = 'rgba(40,90,150,0.7)'; ctx.lineWidth = 0.5; ctx.stroke();
      circle(ctx, x - 0.5, y + 0.6, 0.5); ctx.fillStyle = '#FFFFFF'; ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  // ---- K-7 の画面の顔
  function ledEye(ctx, kind, x, y, m, open, z) {
    ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    switch (kind) {
      case 'arc': ctx.beginPath(); ctx.arc(x, y + 2.6 * z, 4.8 * z, Math.PI * 1.13, Math.PI * 1.87); ctx.lineWidth = 2.7 * z; ctx.stroke(); break;
      case 'chev': ctx.beginPath(); ctx.moveTo(x + m * 4.2 * z, y - 4.2 * z); ctx.lineTo(x - m * 3 * z, y); ctx.lineTo(x + m * 4.2 * z, y + 4.2 * z); ctx.lineWidth = 2.5 * z; ctx.stroke(); break;
      case 'line': rr(ctx, x - 4.8 * z, y - 1.2, 9.6 * z, 2.4, 1.2); ctx.fill(); break;
      case 'angled':
        ctx.beginPath(); ctx.moveTo(x - m * 4.4 * z, y - 1 * open * z); ctx.lineTo(x + m * 4.4 * z, y - 5.4 * open * z); ctx.lineTo(x + m * 4.4 * z, y + 4.8 * open * z); ctx.lineTo(x - m * 4.4 * z, y + 4.8 * open * z); ctx.closePath();
        ctx.fill(); ctx.lineWidth = 1.2; ctx.stroke(); break;
      case 'big': ctx.beginPath(); ctx.ellipse(x, y, 5.7 * z, Math.max(0.7, 6 * open * z), 0, 0, TAU); ctx.fill(); break;
      case 'star':
        ctx.beginPath();
        for (let i = 0; i < 10; i++) { const r = (i % 2 ? 2.9 : 6.6) * z, a = -Math.PI / 2 + i * Math.PI / 5; ctx.lineTo(x + Math.cos(a) * r, y + 0.4 + Math.sin(a) * r * Math.max(0.12, open)); }
        ctx.closePath(); ctx.fill(); ctx.lineWidth = 1; ctx.stroke(); break;
      case 'square':
        ctx.lineWidth = 1.5; ctx.strokeRect(x - 6.2 * z, y - 6.2 * z, 12.4 * z, 12.4 * z);
        ctx.fillRect(x - 3.3 * z, y - 3.3 * z * open, 6.6 * z, Math.max(1, 6.6 * z * open)); break;
      default: rr(ctx, x - 4.2 * z, y - 5.4 * open * z, 8.4 * z, Math.max(1.3, 10.8 * open * z), 3.8 * Math.max(0.15, open) * z); ctx.fill();
    }
  }
  function robotFaceLive(ctx, p, f, t, md, u, px) {
    const h = md.happy, w = md.hurt, a = md.alert, k = md.talk, ey = -68.6;
    const blink = t && (t % 4.2) > 4.05 ? 0.12 : 1, z = 1 + 0.2 * a;
    ctx.fillStyle = p.visorHot; ctx.strokeStyle = p.visorHot;
    if (px < 0.4) { ctx.fillRect(-14, ey - 4, 7, 8); ctx.fillRect(7, ey - 4, 7, 8); return; }
    const base = (1 - h) * (1 - w);
    if (base > 0.02) {
      const open = (kd) => (a > 0.5 && (kd === 'line' || kd === 'arc') ? 'round' : kd);
      ctx.globalAlpha = base; ledEye(ctx, open(f.led[0]), -10.4, ey, -1, blink, z); ledEye(ctx, open(f.led[1]), 10.4, ey, 1, blink, z);
    }
    if (h * (1 - w) > 0.02) { ctx.globalAlpha = h * (1 - w); ledEye(ctx, 'arc', -10.4, ey, -1, 1, z); ledEye(ctx, 'arc', 10.4, ey, 1, 1, z); }
    if (w > 0.02) { ctx.globalAlpha = w; ledEye(ctx, 'chev', -10.4, ey, -1, 1, 1); ledEye(ctx, 'chev', 10.4, ey, 1, 1, 1); }
    ctx.globalAlpha = 1;
    if (base > 0.5 && blink === 1 && (f.led[0] === 'round' || f.led[0] === 'big')) {
      ctx.fillStyle = 'rgba(255,255,255,0.9)'; circle(ctx, -11.8, ey - 2.8, 1.3); ctx.fill();
      if (f.led[1] !== 'arc') { circle(ctx, 9, ey - 2.8, 1.3); ctx.fill(); }
      ctx.fillStyle = p.visorHot;
    }
    // 口
    const myy = -59.4;
    if (k > 0.3 && w < 0.5) {
      for (let i = -2; i <= 2; i++) { const hh = 1.4 + 3.6 * k * Math.abs(Math.sin(t * 11 + i * 1.3)); ctx.fillRect(i * 3.4 - 1.1, myy - hh * 0.5, 2.2, hh); }
    } else if (w > 0.5) {
      ctx.beginPath(); ctx.moveTo(-7.5, myy); for (let i = 1; i <= 6; i++) ctx.lineTo(-7.5 + i * 2.5, myy + (i % 2 ? -1.5 : 1.5)); ctx.lineWidth = 1.4; ctx.stroke();
    } else if (a > 0.5) {
      ctx.lineWidth = 1.4; ctx.strokeRect(-2.2, myy - 2.2, 4.4, 4.4);
    } else if (h > 0.5) {
      ctx.beginPath(); ctx.moveTo(-6.4, myy - 1.6); ctx.quadraticCurveTo(0, myy + 6, 6.4, myy - 1.6); ctx.closePath(); ctx.fill();
    } else if (f.id === 'beard') {                           // LED の口ひげ
      ctx.beginPath(); ctx.moveTo(0, myy - 1.6); ctx.bezierCurveTo(-3.4, myy - 4, -8, myy - 2.6, -10.6, myy + 1.6); ctx.bezierCurveTo(-7, myy + 0.4, -3.4, myy + 1.6, 0, myy + 0.4);
      ctx.bezierCurveTo(3.4, myy + 1.6, 7, myy + 0.4, 10.6, myy + 1.6); ctx.bezierCurveTo(8, myy - 2.6, 3.4, myy - 4, 0, myy - 1.6); ctx.closePath(); ctx.fill();
    } else if (f.id === 'sleepy') {
      ctx.fillRect(-2.2, myy - 0.7, 4.4, 1.5);
    } else {
      ctx.globalAlpha = 0.85; for (let i = -2; i <= 2; i++) ctx.fillRect(i * 3.4 - 1.1, myy - (Math.abs(i) < 2 ? 0 : 1.2), 2.2, 1.6); ctx.globalAlpha = 1;
    }
    if (f.id === 'sleepy' && h < 0.5 && w < 0.5 && a < 0.5) {  // ねむりの「z」
      ctx.lineWidth = 1.1;
      for (let i = 0; i < 2; i++) {
        const q = t ? (t * 0.45 + i * 0.5) % 1 : 0.3 + i * 0.4, x = 15.2 + q * 3.4 + i, y = -70 - q * 7, r = 1.5 + q * 1.3;
        ctx.globalAlpha = Math.sin(Math.PI * q);
        ctx.beginPath(); ctx.moveTo(x - r, y - r); ctx.lineTo(x + r, y - r); ctx.lineTo(x - r, y + r); ctx.lineTo(x + r, y + r); ctx.stroke();
      }
      ctx.globalAlpha = 1;
    }
    if (a > 0.05) {                                         // 「!」
      ctx.globalAlpha = a; ctx.fillStyle = '#FFE36A';
      rr(ctx, 18.2, ey - 7.5, 2.6, 8.4, 1.2); ctx.fill(); circle(ctx, 19.5, ey + 3.6, 1.45); ctx.fill();
      ctx.globalAlpha = 1;
    }
    if (w > 0.05) {                                         // 画面のみだれ
      const n = Math.floor(t * 14);
      ctx.fillStyle = 'rgba(255,255,255,' + (0.3 * w).toFixed(3) + ')';
      ctx.fillRect(-23, -80 + u.rand(n) * 22, 46, 1.6); ctx.fillRect(-23, -80 + u.rand(n + 9) * 22, 30, 1);
    }
    const gl = (0.42 + 0.12 * Math.sin(t * 2.3)) * (0.5 + 0.5 * blink);
    glowAt(ctx, -10.4, ey, 12, p.visorRgb, gl); glowAt(ctx, 10.4, ey, 12, p.visorRgb, gl);
  }

  // いちばん上の層：えり・ヘルメット（または頭）・輪。ガラスの中の顔もここに入る
  function paintFrontHead(g, p, u) {
    const HX = 0, HY = HEADY;
    g.beginPath(); g.ellipse(0, -32.4, 22.4, 6.6, 0, 0, TAU); g.fillStyle = lin(g, 0, -32, 22, p.metal, FL[0], 0.2); g.fill(); ink(g, 1.6);
    g.beginPath(); g.ellipse(0, -32.4, 20.6, 5, 0, 0.1 * Math.PI, 0.9 * Math.PI); g.setLineDash([1.2, 3]); g.strokeStyle = 'rgba(16,19,28,0.45)'; g.lineWidth = 2; g.stroke(); g.setLineDash([]);
    if (p.ring) {                                           // 輪のうしろ半分
      g.save(); g.translate(HX, HY + 11); g.rotate(-0.17);
      g.beginPath(); g.ellipse(0, 0, 49, 9.5, 0, Math.PI, TAU); g.strokeStyle = INK; g.lineWidth = 8.4; g.lineCap = 'butt'; g.stroke();
      g.strokeStyle = '#8E661C'; g.lineWidth = 5.6; g.stroke();
      g.restore();
    }
    if (p.robot) {
      // 首のじゃばら
      for (let i = 0; i < 3; i++) { rr(g, -11, -38.6 + i * 2.8, 22, 3.4, 1.6); g.fillStyle = lin(g, 0, -37, 11, p.dark, FL[0], 0); g.fill(); g.strokeStyle = INK; g.lineWidth = 0.9; g.stroke(); }
      // アンテナ
      g.strokeStyle = INK; g.lineWidth = 5; g.lineCap = 'round'; g.beginPath(); g.moveTo(12, -92); g.lineTo(15, -103); g.stroke();
      g.strokeStyle = p.metal.h; g.lineWidth = 2.4; g.stroke();
      circle(g, 15.5, -105, 4.6); g.fillStyle = vol(g, 15.5, -105, 4.6, p.accent, FL[0], FL[1]); g.fill(); ink(g, 1.3);
      // 耳
      for (const s of [-1, 1]) { rr(g, s * 32 - 4.6, -74, 9.2, 21, 3.6); g.fillStyle = lin(g, s * 32, -63, 6, p.shade, FL[0], FL[1]); g.fill(); ink(g, 1.4); circle(g, s * 33, -63.5, 2); g.fillStyle = p.accent.m; g.fill(); }
      // 頭
      rr(g, -30, -92, 60, 55, 11); g.fillStyle = lin(g, 0, -64, 38, p.head, FL[0], FL[1]); g.fill(); ink(g, 1.9);
      rr(g, -27.4, -89.4, 54.8, 49.8, 9); g.strokeStyle = 'rgba(255,255,255,0.55)'; g.lineWidth = 1.1; g.stroke();
      g.strokeStyle = 'rgba(16,19,28,0.24)'; g.lineWidth = 0.9; g.beginPath(); g.moveTo(-28, -50.5); g.lineTo(28, -50.5); g.stroke();
      g.strokeStyle = 'rgba(16,19,28,0.45)'; g.lineWidth = 1.1; g.lineCap = 'round';
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * 4, -47.6); g.lineTo(i * 4, -42.4); g.stroke(); }
      for (const q of [[-24.4, -86.4], [24.4, -86.4], [-24.4, -43], [24.4, -43]]) { circle(g, q[0], q[1], 1.9); g.fillStyle = p.metal.l; g.fill(); circle(g, q[0] - 0.5, q[1] - 0.6, 0.8); g.fillStyle = 'rgba(255,255,255,0.85)'; g.fill(); }
      // 顔の画面（目と口は毎回描く）
      rr(g, -23.4, -81, 46.8, 25.6, 7.4);
      const sg = g.createLinearGradient(0, -81, 0, -55); sg.addColorStop(0, '#0A1120'); sg.addColorStop(1, '#16233A');
      g.fillStyle = sg; g.fill(); ink(g, 1.4);
      g.save(); rr(g, -23.4, -81, 46.8, 25.6, 7.4); g.clip();
      g.fillStyle = 'rgba(255,255,255,0.05)'; for (let y = -81; y < -55; y += 2.4) g.fillRect(-24, y, 48, 1);
      g.beginPath(); g.moveTo(-23, -81); g.lineTo(-4, -81); g.lineTo(-17, -55); g.lineTo(-23, -55); g.closePath(); g.fillStyle = 'rgba(255,255,255,0.08)'; g.fill();
      g.restore();
      g.beginPath(); g.ellipse(-17, -86.2, 8.6, 1.7, 0, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.75)'; g.fill();
    } else {
      const R = 34.5;
      // 耳の通信機
      for (const s of [-1, 1]) {
        rr(g, s * (R + 0.5) - 5, HY - 9, 10, 20, 4); g.fillStyle = lin(g, s * (R + 1), HY, 7, p.shade, FL[0], FL[1]); g.fill(); ink(g, 1.5);
        circle(g, s * (R + 1.6), HY - 1, 2.1); g.fillStyle = p.accent.m; g.fill();
      }
      // 球
      circle(g, HX, HY, R); g.fillStyle = vol(g, HX, HY, R, p.head, FL[0], FL[1], 0.5); g.fill(); ink(g, 2);
      // 頭の上の色の帯
      g.save(); circle(g, HX, HY, R - 1); g.clip();
      g.beginPath(); g.ellipse(HX, HY - R - 3, 17, 11.6, 0, 0, TAU); g.fillStyle = css(p.accent.c, 0.92); g.fill();
      g.beginPath(); g.ellipse(HX, HY - R - 4.4, 13, 9, 0, 0, TAU); g.fillStyle = css(p.head.c, 0.55); g.fill();
      g.restore();
      // ガラスの枠
      g.save(); g.translate(HX, HY - 2.6); g.scale(1.075, 1.085); g.translate(-HX, -(HY - 2.6)); visorPath(g); g.restore();
      g.fillStyle = lin(g, HX, HY, 30, p.shade, FL[0], FL[1]); g.fill(); ink(g, 1.3);
      // ヘルメットの内がわ（クッション）
      visorPath(g);
      const bq = g.createLinearGradient(0, HY - 26, 0, HY + 21); bq.addColorStop(0, '#2A3348'); bq.addColorStop(0.5, '#1A2132'); bq.addColorStop(1, '#0E131E');
      g.fillStyle = bq; g.fill();
      g.save(); visorPath(g); g.clip();
      for (const s of [-1, 1]) {
        g.beginPath(); g.ellipse(s * 24.5, HY - 2, 7.4, 17, 0, 0, TAU);
        const pq = g.createLinearGradient(s * 17, 0, s * 26, 0); pq.addColorStop(0, '#465068'); pq.addColorStop(1, '#2B3346');
        g.fillStyle = pq; g.fill(); g.strokeStyle = 'rgba(8,10,18,0.6)'; g.lineWidth = 0.8; g.stroke();
        g.strokeStyle = 'rgba(255,255,255,0.14)'; g.lineWidth = 0.7; g.beginPath(); g.ellipse(s * 24.5, HY - 2, 5.6, 14.6, 0, s > 0 ? Math.PI * 0.6 : -Math.PI * 0.4, s > 0 ? Math.PI * 1.4 : Math.PI * 0.4); g.stroke();
      }
      g.beginPath(); g.ellipse(0, HY - 27, 17, 6.4, 0, 0, TAU); g.fillStyle = '#3A4359'; g.fill(); g.strokeStyle = 'rgba(8,10,18,0.6)'; g.lineWidth = 0.8; g.stroke();
      // 顔
      g.translate(0, FACE_Y); g.scale(FS, FS); paintFaceHead(g, p, p.face);
      g.restore();
      visorPath(g); ink(g, 1.6);
      // 球のてかりと、右下の照り返し
      g.beginPath(); g.ellipse(HX - 20.4, HY - 23.6, 8.4, 3.4, -0.86, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.92)'; g.fill();
      circle(g, HX - 28.2, HY - 11.6, 1.7); g.fillStyle = 'rgba(255,255,255,0.8)'; g.fill();
      g.beginPath(); g.arc(HX, HY, R - 1.6, 0.08 * Math.PI, 0.36 * Math.PI); g.strokeStyle = 'rgba(180,206,255,0.5)'; g.lineWidth = 1.4; g.lineCap = 'round'; g.stroke();
      // あごの部品
      rr(g, -8.4, HY + 22.6, 16.8, 6.4, 2.6); g.fillStyle = lin(g, 0, HY + 26, 9, p.dark, FL[0], FL[1]); g.fill(); ink(g, 1.2);
      circle(g, 0, HY + 25.8, 1.5); g.fillStyle = p.lampDim; g.fill();
    }
    if (p.ring) {                                           // 輪の手前半分
      g.save(); g.translate(HX, HY + 11); g.rotate(-0.17);
      g.beginPath(); g.ellipse(0, 0, 49, 9.5, 0, 0, Math.PI); g.strokeStyle = INK; g.lineWidth = 8.4; g.lineCap = 'butt'; g.stroke();
      const q = g.createLinearGradient(-49, 0, 49, 0); q.addColorStop(0, '#FFF3C4'); q.addColorStop(0.3, '#F0CC6A'); q.addColorStop(0.75, '#C2922F'); q.addColorStop(1, '#8E661C');
      g.strokeStyle = q; g.lineWidth = 5.6; g.stroke();
      g.beginPath(); g.ellipse(0, 0, 49, 9.5, 0, 0, Math.PI); g.setLineDash([1.6, 8]); g.strokeStyle = 'rgba(90,60,10,0.5)'; g.lineWidth = 5.6; g.stroke(); g.setLineDash([]);
      g.beginPath(); g.ellipse(0, -1.3, 49, 9.5, 0, 0.55 * Math.PI, 0.94 * Math.PI); g.strokeStyle = 'rgba(255,255,255,0.85)'; g.lineWidth = 1.2; g.lineCap = 'round'; g.stroke();
      g.restore();
    }
  }

  // ガラスの層：めがねなど手前のもの、ガラスの色、ふちの影、映りこみ。目や口の上にかぶさる
  function paintGlass(g, p) {
    const HY = HEADY;
    g.save(); visorPath(g); g.clip();
    g.save(); g.translate(0, FACE_Y); g.scale(FS, FS); paintFaceOver(g, p.face); g.restore();
    // ガラスの色
    const q = g.createLinearGradient(-22, HY - 26, 20, HY + 20);
    if (p.gold) { q.addColorStop(0, 'rgba(255,236,150,0.22)'); q.addColorStop(0.5, 'rgba(240,180,50,0.3)'); q.addColorStop(1, 'rgba(130,72,8,0.46)'); }
    else { q.addColorStop(0, css(tone(p.visor.c, 0.5), 0.1)); q.addColorStop(0.55, css(p.visor.c, 0.08)); q.addColorStop(1, css(tone(p.visor.c, -0.4), 0.3)); }
    g.fillStyle = q; g.fillRect(-27, HY - 27, 54, 50);
    // ふちの内がわの影（ガラスの厚み）
    visorPath(g); g.strokeStyle = 'rgba(6,8,18,0.16)'; g.lineWidth = 9; g.stroke();
    visorPath(g); g.strokeStyle = 'rgba(6,8,18,0.2)'; g.lineWidth = 4.4; g.stroke();
    const vs = g.createLinearGradient(0, HY + 8, 0, HY + 21); vs.addColorStop(0, 'rgba(0,0,0,0)'); vs.addColorStop(1, 'rgba(0,0,0,0.28)');
    g.fillStyle = vs; g.fillRect(-27, HY + 8, 54, 14);
    // 映りこみのすじ
    g.beginPath(); g.moveTo(-23.6, HY - 3.4); g.bezierCurveTo(-23.6, HY - 18.4, -15, HY - 23.2, -4.6, HY - 23.8); g.bezierCurveTo(-13.4, HY - 20.4, -19, HY - 13, -19.6, HY - 2); g.closePath();
    g.fillStyle = p.gold ? 'rgba(255,250,224,0.62)' : 'rgba(255,255,255,0.5)'; g.fill();
    g.beginPath(); g.ellipse(-20.6, HY + 6, 1.4, 4, 0.16, 0, TAU); g.fillStyle = 'rgba(255,255,255,0.3)'; g.fill();
    g.beginPath(); g.moveTo(12, HY - 24); g.lineTo(17.4, HY - 22); g.lineTo(6, HY + 21); g.lineTo(1.5, HY + 21); g.closePath(); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fill();
    g.beginPath(); g.moveTo(19, HY - 21); g.lineTo(21, HY - 20); g.lineTo(11, HY + 20); g.lineTo(9.6, HY + 20); g.closePath(); g.fillStyle = 'rgba(255,255,255,0.05)'; g.fill();
    // 右下のふちに、うっすら地平線
    g.beginPath(); g.ellipse(2, HY + 40, 46, 26, 0, 1.2 * Math.PI, 1.8 * Math.PI); g.strokeStyle = p.gold ? 'rgba(255,240,190,0.3)' : css(tone(p.accent.c, 0.5), 0.26); g.lineWidth = 0.9; g.stroke();
    g.restore();
    visorPath(g); ink(g, 1.6);
    g.beginPath(); g.moveTo(-23.2, HY - 5); g.bezierCurveTo(-23.6, HY - 18, -15.4, HY - 23.6, -2, HY - 24); g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = 0.7; g.lineCap = 'round'; g.stroke();
  }

  // 4 つの先をもつ、きらめき
  function sparkle(ctx, x, y, r, a) {
    if (a <= 0.02) return;
    ctx.globalAlpha = a > 1 ? 1 : a; ctx.fillStyle = '#FFFFFF';
    ctx.beginPath();
    ctx.moveTo(x, y - r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.quadraticCurveTo(x, y, x, y + r); ctx.quadraticCurveTo(x, y, x - r, y); ctx.quadraticCurveTo(x, y, x, y - r);
    ctx.fill(); ctx.globalAlpha = 1;
  }

  // 頭（ヘルメットと顔）をまるごと描く。正面図と、顔だけの絵の両方で使う
  function drawHead(ctx, p, u, t, md, tier, px) {
    const sc = TIERS[tier], HY = HEADY, f = p.face;
    const x0 = p.ring ? -57 : p.robot ? -38 : -42, y0 = p.robot ? -112 : -100;
    put(ctx, keep(kid(p, 10, 0, tier), x0, y0, -x0 * 2, -24 - y0, sc, (g) => paintFrontHead(g, p, u)), 0, 0);
    if (p.robot) {
      robotFaceLive(ctx, p, f, t, md, u, px);
      glowAt(ctx, 15.5, -105, 15, p.lampRgb, 0.3 + 0.6 * (0.5 + 0.5 * Math.sin(t * 4.2)));
      sparkle(ctx, -17, -86.2, 5, 0.9 * Math.max(0, Math.sin(t * 1.3 + 1)));
      if (md.happy > 0.05) { sparkle(ctx, -27, -78, 5 * md.happy, md.happy * (0.5 + 0.5 * Math.sin(t * 6))); sparkle(ctx, 27, -56, 4 * md.happy, md.happy * (0.5 + 0.5 * Math.sin(t * 6 + 2))); }
      return;
    }
    ctx.save(); ctx.translate(0, FACE_Y); ctx.scale(FS, FS); faceLive(ctx, p, f, t, md, u, tier, px); ctx.restore();
    put(ctx, keep(kid(p, 11, 0, tier), -28, HY - 28, 56, 51, sc, (g) => paintGlass(g, p)), 0, 0);
    if (px >= 0.4) {
      // ガラスに映る星のまたたき
      ctx.fillStyle = '#FFFFFF';
      for (let i = 0; i < 4; i++) {
        const sx = [-9, 4, 17, 20.5][i], sy = HY + [-22, -23.2, -15, 4][i], tw = 0.5 + 0.5 * Math.sin(t * (1.3 + i * 0.5) + i * 2.1);
        ctx.globalAlpha = 0.2 + 0.6 * tw; circle(ctx, sx, sy, 0.55 + (i % 2) * 0.35); ctx.fill();
      }
      ctx.globalAlpha = 1;
      sparkle(ctx, 20.6, HY - 17.6, 3.4, 0.2 + 0.5 * Math.max(0, Math.sin(t * 1.7)));
      sparkle(ctx, -22.5, HY - 25.5, 7.5, Math.max(0, Math.sin(t * 1.1 + 2)) * 0.95);
    }
    const pulse = 0.5 + 0.5 * Math.sin(t * 2.6);
    circle(ctx, 0, HY + 25.8, 1.3); ctx.fillStyle = p.lampHot; ctx.globalAlpha = 0.3 + 0.7 * pulse; ctx.fill(); ctx.globalAlpha = 1;
    glowAt(ctx, 0, HY + 25.8, 6.5, p.lampRgb, 0.55 * pulse);
    // 気分のしるし
    if (md.happy > 0.05) {
      const hp = md.happy;
      sparkle(ctx, -15.4, HY - 9, 4.4 * hp, hp * (0.45 + 0.55 * Math.sin(t * 6)));
      sparkle(ctx, 17.4, HY + 9.5, 3.6 * hp, hp * (0.45 + 0.55 * Math.sin(t * 6 + 2.1)));
    }
    if (md.hurt > 0.05) {                                    // ガラスが白く光る
      visorPath(ctx); ctx.fillStyle = 'rgba(255,255,255,' + (md.hurt * (0.11 + 0.09 * Math.sin(t * 26))).toFixed(3) + ')'; ctx.fill();
    }
    if (md.alert > 0.05) {                                   // 「!」
      const al = md.alert, k = 0.7 + 0.3 * al, x = 17.6, y = HY - 14;
      ctx.globalAlpha = al; ctx.strokeStyle = 'rgba(40,24,6,0.85)'; ctx.lineWidth = 1.6; ctx.lineJoin = 'round';
      ctx.beginPath(); ctx.moveTo(x - 1.7 * k, y - 6.5 * k); ctx.lineTo(x + 1.7 * k, y - 6.5 * k); ctx.lineTo(x + 0.9 * k, y + 1.4 * k); ctx.lineTo(x - 0.9 * k, y + 1.4 * k); ctx.closePath();
      ctx.stroke(); ctx.fillStyle = '#FFE36A'; ctx.fill();
      circle(ctx, x, y + 4.6 * k, 1.5 * k); ctx.stroke(); ctx.fill();
      ctx.globalAlpha = 1;
    }
  }

  function front(ctx, o, u) {
    const t = o.t || 0;
    const p = palette(o.look);
    const tier = tierOf(ctx), sc = TIERS[tier], px = lastScale;
    const br = Math.sin(t * 1.9), sway = Math.sin(t * 0.9) * 0.022;
    const lift = -1.2 * (0.5 + 0.5 * br);

    put(ctx, keep(kid(p, 8, 0, tier), -60, -112, 120, 224, sc, (g) => paintFrontBase(g, p, u)), 0, 0);

    // ---- 体（息で少し上下する）
    ctx.translate(0, lift);
    put(ctx, keep(kid(p, 9, 0, tier), -56, -46, 112, 94, sc, (g) => paintFrontUpper(g, p)), 0, 0);
    if (px >= 0.55) {
      // 心拍の線
      ctx.strokeStyle = p.beat; ctx.lineWidth = 1.05; ctx.lineJoin = 'round'; ctx.lineCap = 'round'; ctx.beginPath();
      for (let i = 0; i <= 15; i++) {
        const q = (i / 15 + t * 0.55) % 1, y = -8.6 + (q > 0.42 && q < 0.5 ? -3.4 : q >= 0.5 && q < 0.58 ? 2.8 : 0) + Math.sin(i * 1.7 + t * 2) * 0.3;
        if (i) ctx.lineTo(-11.8 + i * 0.96, y); else ctx.moveTo(-11.8, y);
      }
      ctx.stroke();
    }
    if (Math.sin(t * 3.2) > 0.2) {                           // 赤いあかりの点めつ
      circle(ctx, 8.6, -5.6, 1.7); ctx.fillStyle = '#FF7A60'; ctx.fill();
      glowAt(ctx, 8.6, -5.6, 6.5, '255,120,96', 0.6);
    }
    glowAt(ctx, 8.6, -11.6, 5, p.lampRgb, 0.3 + 0.2 * Math.sin(t * 2.2));
    if (p.robot) {                                           // 胸のあかり
      const k = 0.5 + 0.5 * Math.sin(t * 2.4);
      circle(ctx, 0, 12.4, 2.7); ctx.fillStyle = p.lampHot; ctx.globalAlpha = 0.35 + 0.65 * k; ctx.fill(); ctx.globalAlpha = 1;
      glowAt(ctx, 0, 12.4, 12, p.lampRgb, 0.35 + 0.4 * k);
    }

    // ---- 頭（ゆっくり左右にゆれる）
    ctx.translate(sway * 30, 0);                           // 回さずに横へずらす（そのほうが速い）
    drawHead(ctx, p, u, t, mood(o), tier, px);
  }

  // 顔だけの絵（HUD など）。箱は [-50,-50,100,100]、中心が頭
  function faceKind(ctx, o, u) {
    const t = o.t || 0;
    const p = palette(o.look);
    const k = p.robot ? 1.1 : p.ring ? 1 : 1.24, cy = p.robot ? -69.5 : -61.6;
    // 息と、ごく小さなゆれ（回さずにずらすだけ。小さい絵を速く描くため）
    ctx.translate(Math.sin(t * 0.9) * 0.5, Math.sin(t * 1.9) * 0.45);
    ctx.scale(k, k); ctx.translate(0, -cy);
    const tier = tierOf(ctx);
    drawHead(ctx, p, u, t, mood(o), tier, lastScale);
  }

  S.register('hero', null, hero);
  S.register('hero-front', null, front);
  S.register('face', null, faceKind);
})();
