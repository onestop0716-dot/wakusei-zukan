/* 惑星図鑑 — キャラクターの絵（土台）
 *
 * 主人公・宇宙人・敵・アイテム・探査機を、画像ではなく <canvas> に毎コマ描きます。
 * 絵そのものは sprites-hero.js / sprites-foes.js / sprites-friends.js が
 * PlanetSprites.register() で登録します。登録がないものは、前の画像（assets/sp-*.png）で代用します。
 *
 *   PlanetSprites.register(kind, planet, fn)   絵を登録。fn(ctx, o)
 *   PlanetSprites.draw(ctx, kind, planet, o)   その場に描く（原点＝足もと・中心）
 *   <canvas class="spc" data-kind="alien" data-planet="mars">   カードやボタンの中の小さな絵
 *
 * kind と、絵がおさまる箱（x, y, 幅, 高さ。原点から見た位置。単位は地表の px）
 */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const BOX = {
    alien: [-64, -72, 128, 128],
    wreck: [-84, -84, 168, 168],
    item: [-37, -39, 74, 74],
    foe: [-58, -58, 116, 116],
    hero: [-44, -44, 88, 88],
    'hero-front': [-60, -112, 120, 224],
    face: [-50, -50, 100, 100]
  };
  const CELL = { alien: 0, wreck: 1, item: 2, foe: 3 };
  const defs = {};
  const sheets = {};
  const warned = {};
  const reduced = () => !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- 絵を描く人のための道具
  const util = {
    TAU,
    clamp: (v, a, b) => Math.max(a, Math.min(b, v)),
    lerp: (a, b, t) => a + (b - a) * t,
    ease: (t) => t * t * (3 - 2 * t),
    // 0〜1 のでたらめな数。同じ seed なら同じ値
    rand(seed) { let t = (seed >>> 0) + 0x6D2B79F5; t = Math.imul(t ^ (t >>> 15), 1 | t); t ^= t + Math.imul(t ^ (t >>> 7), 61 | t); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; },
    // 地面に落ちるやわらかい影
    shadow(ctx, x, y, rx, ry, alpha) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, rx);
      g.addColorStop(0, 'rgba(0,0,0,' + (alpha === undefined ? 0.45 : alpha) + ')');
      g.addColorStop(0.6, 'rgba(0,0,0,' + (alpha === undefined ? 0.45 : alpha) * 0.55 + ')');
      g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.save(); ctx.translate(x, y); ctx.scale(1, ry / rx); ctx.translate(-x, -y);
      ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, rx, 0, TAU); ctx.fill(); ctx.restore();
    },
    // 光のにじみ
    glow(ctx, x, y, r, rgb, alpha) {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r);
      g.addColorStop(0, 'rgba(' + rgb + ',' + (alpha === undefined ? 0.8 : alpha) + ')');
      g.addColorStop(1, 'rgba(' + rgb + ',0)');
      ctx.save(); ctx.globalCompositeOperation = 'lighter'; ctx.fillStyle = g; ctx.beginPath(); ctx.arc(x, y, r, 0, TAU); ctx.fill(); ctx.restore();
    },
    // '#RRGGBB' を明るく（k > 0）／暗く（k < 0）した色
    shade(hex, k) {
      const n = parseInt(String(hex).slice(1), 16);
      const f = (v) => Math.round(k >= 0 ? v + (255 - v) * k : v * (1 + k));
      return 'rgb(' + f((n >> 16) & 255) + ',' + f((n >> 8) & 255) + ',' + f(n & 255) + ')';
    },
    // 動かない部分は 1 回だけ描いてとっておく。draw(ctx) は箱 [x, y, w, h] の中に描く。返り値を blit() にわたす
    cache(key, box, draw, scale) {
      if (cached[key]) return cached[key];
      const s = scale || 2, c = document.createElement('canvas');
      c.width = Math.ceil(box[2] * s); c.height = Math.ceil(box[3] * s);
      const g = c.getContext('2d');
      g.scale(s, s); g.translate(-box[0], -box[1]);
      draw(g);
      return (cached[key] = { canvas: c, box });
    },
    blit(ctx, kept) { ctx.drawImage(kept.canvas, kept.box[0], kept.box[1], kept.box[2], kept.box[3]); }
  };
  const cached = {};

  function sheet(planet) {
    if (!sheets[planet]) { const img = new Image(); img.onload = () => { if (typeof S.onready === 'function') S.onready(); S.refresh(); }; img.src = 'assets/sp-' + planet + '.png'; sheets[planet] = img; }
    return sheets[planet];
  }

  // 登録がないときは、前の画像をそのまま使う
  function fallback(ctx, kind, planet, o) {
    const cell = CELL[kind], b = BOX[kind];
    if (cell === undefined || !planet) return false;
    const img = sheet(planet);
    if (!img.complete || !img.naturalWidth) return false;
    const cw = img.naturalWidth / 4;
    if (kind !== 'item') util.shadow(ctx, 6, b[1] + b[3] * 0.78, b[2] * 0.36, b[2] * 0.15, 0.4);
    if (kind === 'foe') ctx.rotate((o.rot || 0) * Math.PI / 180);
    if (kind === 'item') ctx.translate(0, Math.sin((o.t || 0) * 2.4 + (o.seed || 0)) * 5);
    ctx.drawImage(img, cw * cell, 0, cw, img.naturalHeight, b[0], b[1], b[2], b[3]);
    return true;
  }

  const S = {
    BOX, util,
    register(kind, planet, fn) { defs[kind + ':' + (planet || '*')] = fn; },
    has(kind, planet) { return !!(defs[kind + ':' + planet] || defs[kind + ':*']); },
    // ctx の原点を、描きたい場所に合わせてから呼ぶ。o.t は秒
    draw(ctx, kind, planet, o) {
      const fn = defs[kind + ':' + planet] || defs[kind + ':*'];
      o = o || {};
      if (o.t === undefined) o.t = reduced() ? 0 : performance.now() / 1000;
      ctx.save();
      try {
        if (fn) fn(ctx, o, util); else fallback(ctx, kind, planet, o);
      } catch (err) {
        if (!warned[kind + planet]) { warned[kind + planet] = 1; if (window.console) console.warn('sprite', kind, planet, err); }
        ctx.restore(); ctx.save();
        try { fallback(ctx, kind, planet, o); } catch (e2) {}
      }
      ctx.restore();
    },
    // 画面に出ている <canvas class="spc"> を描きなおす
    paint() {
      const list = document.getElementsByClassName('spc');
      if (!list.length) return false;
      const k = Math.min(window.devicePixelRatio || 1, 2), t = reduced() ? 0 : performance.now() / 1000;
      for (let i = 0; i < list.length; i++) {
        const c = list[i], kind = c.getAttribute('data-kind'), b = BOX[kind];
        const w = c.clientWidth, h = c.clientHeight;
        if (!b || !w || !h) continue;
        const W = Math.round(w * k), H = Math.round(h * k);
        if (c.width !== W || c.height !== H) { c.width = W; c.height = H; }
        const ctx = c.getContext('2d'), s = Math.min(w / b[2], h / b[3]);
        ctx.setTransform(1, 0, 0, 1, 0, 0);
        ctx.clearRect(0, 0, W, H);
        ctx.setTransform(k * s, 0, 0, k * s, k * (w / 2 - (b[0] + b[2] / 2) * s), k * (h / 2 - (b[1] + b[3] / 2) * s));
        let look = null;
        const raw = c.getAttribute('data-look');
        if (raw) { try { look = JSON.parse(raw); } catch (err) {} }
        S.draw(ctx, kind, c.getAttribute('data-planet'), { t, seed: i, icon: true, rot: 0, moving: 0, alert: 0, look });
      }
      return true;
    }
  };

  // 小さな絵は、出ているあいだだけ動かす
  let raf = 0, idle = 0;
  function loop() {
    raf = 0;
    if (S.paint()) idle = 0; else idle++;
    if (idle < 30 && !reduced()) raf = requestAnimationFrame(loop);
  }
  S.refresh = function () { idle = 0; if (!raf) raf = requestAnimationFrame(loop); };
  if (typeof MutationObserver !== 'undefined') {
    const start = () => { new MutationObserver(S.refresh).observe(document.body, { childList: true, subtree: true }); S.refresh(); };
    if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
  }
  document.addEventListener('visibilitychange', () => { if (!document.hidden) S.refresh(); });

  window.PlanetSprites = S;
})();
