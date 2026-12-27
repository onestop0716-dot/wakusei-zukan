/* 惑星図鑑 — 演出
 *
 * window.PlanetFX に 3 つの部品があります。どれも <canvas> に絵を描くだけで、
 * ゲームの進行（game.js）には関わりません。なくてもゲームは動きます。
 *
 *   PlanetFX.space    背景の宇宙（星・星雲・流れ星・ワープ）
 *   PlanetFX.surface  地表のエフェクト（足あと・砂ぼこり・天候・入手や発見の光）
 *   PlanetFX.entry    着陸時の大気圏突入
 */
(function () {
  'use strict';

  const TAU = Math.PI * 2;
  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const ease = (t) => t * t * (3 - 2 * t);
  const rnd = (a, b) => (b === undefined ? Math.random() * a : a + Math.random() * (b - a));
  const reduced = () => !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const dpr = () => Math.min(window.devicePixelRatio || 1, 2);
  const sfx = (name, opts) => { const a = window.PlanetAudio; if (a && a.sfx) a.sfx(name, opts); };

  // ぼんやり光る丸。何度も使うので、色ごとに 1 回だけ作ってとっておく
  const sprites = {};
  function glow(rgb, soft) {
    const key = rgb + (soft ? 's' : '');
    if (sprites[key]) return sprites[key];
    const size = 128, c = document.createElement('canvas');
    c.width = c.height = size;
    const g = c.getContext('2d');
    const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
    if (soft) {
      gr.addColorStop(0, 'rgba(' + rgb + ',0.9)');
      gr.addColorStop(0.5, 'rgba(' + rgb + ',0.45)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    } else {
      gr.addColorStop(0, 'rgba(' + rgb + ',1)');
      gr.addColorStop(0.22, 'rgba(' + rgb + ',0.55)');
      gr.addColorStop(0.55, 'rgba(' + rgb + ',0.13)');
      gr.addColorStop(1, 'rgba(' + rgb + ',0)');
    }
    g.fillStyle = gr;
    g.fillRect(0, 0, size, size);
    return (sprites[key] = c);
  }

  function fit(canvas, w, h, cap) {
    const k = Math.min(dpr(), cap || 2), W = Math.round(w * k), H = Math.round(h * k);
    if (canvas.width !== W || canvas.height !== H) { canvas.width = W; canvas.height = H; }
    return k;
  }

  // ====================================================================== 背景の宇宙
  const space = (function () {
    let canvas = null, ctx = null, W = 0, H = 0, raf = 0, last = 0, active = true;
    let stars = [], shots = [], nebulae = [], nextShot = 4;
    let px = 0, py = 0, tpx = 0, tpy = 0;                 // 指やマウスの位置による視差
    const warp = { t: 0, dur: 0, power: 0 };
    const mood = { rgb: [34, 42, 84], to: [34, 42, 84], a: 0.55, toA: 0.55 };
    const PALETTE = ['255,255,255', '214,228,255', '255,240,214', '190,208,255', '255,222,190'];

    // 値ノイズを重ねて、星雲の絵を 1 枚作る
    function nebula(seed, c1, c2, bandAngle) {
      const size = 256, c = document.createElement('canvas');
      c.width = c.height = size;
      const g = c.getContext('2d'), img = g.createImageData(size, size), d = img.data;
      let s = seed >>> 0;
      const R = () => (s = (s * 1664525 + 1013904223) >>> 0) / 4294967296;
      const octs = [3, 6, 12, 24, 48].map((n) => { const a = new Float32Array((n + 1) * (n + 1)); for (let i = 0; i < a.length; i++) a[i] = R(); return { n, a }; });
      const at = (o, u, v) => {
        const x = u * o.n, y = v * o.n, xi = Math.min(o.n - 1, Math.floor(x)), yi = Math.min(o.n - 1, Math.floor(y));
        let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
        const w = o.n + 1, a = o.a[yi * w + xi], b = o.a[yi * w + xi + 1], e = o.a[(yi + 1) * w + xi], f = o.a[(yi + 1) * w + xi + 1];
        return a + (b - a) * fx + (e - a) * fy + (a - b - e + f) * fx * fy;
      };
      const ca = Math.cos(bandAngle), sa = Math.sin(bandAngle);
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) {
        const u = x / (size - 1), v = y / (size - 1);
        let n = 0, amp = 0.5;
        for (const o of octs) { n += at(o, u, v) * amp; amp *= 0.5; }
        const hue = at(octs[1], v, u) * 0.6 + at(octs[2], u, v) * 0.4;
        const band = Math.exp(-Math.pow(((u - 0.5) * sa - (v - 0.5) * ca) / 0.2, 2));     // 天の川のような帯
        const edge = ease(clamp(Math.min(u, 1 - u, v, 1 - v) / 0.18, 0, 1));              // ふちは透明に
        const dens = ease(clamp((n - 0.4) / 0.36, 0, 1));
        const a = dens * (0.18 + 0.82 * band) * edge;
        const i = (y * size + x) * 4;
        d[i] = lerp(c1[0], c2[0], hue); d[i + 1] = lerp(c1[1], c2[1], hue); d[i + 2] = lerp(c1[2], c2[2], hue);
        d[i + 3] = a * 255;
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    function seedStars() {
      const n = Math.round(clamp((W * H) / 2300, 220, 760));
      stars = [];
      for (let i = 0; i < n; i++) {
        const z = Math.pow(Math.random(), 1.7) * 0.85 + 0.15;
        const big = Math.random() > 0.965;
        let x = rnd(-0.6, 0.6) * W, y = rnd(-0.6, 0.6) * H;
        if (i % 3 === 0) {                                // 3 割は帯のまわりに集める
          const t = rnd(-0.7, 0.7), off = (Math.random() + Math.random() + Math.random() - 1.5) * 0.16;
          x = (t * 0.86 - off * 0.5) * W; y = (-t * 0.5 - off * 0.86) * H;
        }
        stars.push({ x, y, z, r: big ? rnd(1.3, 2.1) : rnd(0.45, 1.15) * (0.6 + z * 0.6), a: rnd(0.35, 1) * (0.45 + z * 0.55), c: (Math.random() * PALETTE.length) | 0, tw: rnd(0.4, 2.2), ph: rnd(TAU), big, born: 0 });
      }
      stars.sort((a, b) => a.c - b.c);
    }

    function resize() {
      if (!canvas) return;
      W = window.innerWidth; H = window.innerHeight;
      const k = fit(canvas, W, H);
      ctx.setTransform(k, 0, 0, k, 0, 0);
      seedStars();
    }

    function draw(now) {
      raf = 0;
      if (!active || !canvas) return;
      const dt = Math.min(0.05, (now - last) / 1000 || 0.016);
      last = now;
      const t = now / 1000, still = reduced();
      px += (tpx - px) * Math.min(1, dt * 3); py += (tpy - py) * Math.min(1, dt * 3);
      for (let i = 0; i < 3; i++) mood.rgb[i] += (mood.to[i] - mood.rgb[i]) * Math.min(1, dt * 1.6);
      mood.a += (mood.toA - mood.a) * Math.min(1, dt * 1.6);

      // 背景と、下からにじむ光
      ctx.globalCompositeOperation = 'source-over';
      ctx.globalAlpha = 1;
      ctx.fillStyle = '#05060A';
      ctx.fillRect(0, 0, W, H);
      const scrollY = window.scrollY || 0;
      const m = mood.rgb.map((v) => Math.round(v)).join(',');
      ctx.globalAlpha = mood.a;
      ctx.drawImage(glow(m, true), -W * 0.25, H * 0.5 - scrollY * 0.05, W * 1.5, H * 1.1);

      // 星雲
      ctx.globalCompositeOperation = 'lighter';
      nebulae.forEach((nb, i) => {
        const s = Math.max(W, H) * nb.s, dx = Math.sin(t * 0.011 + i * 2.1) * 30 - px * 10 * nb.z, dy = Math.cos(t * 0.009 + i) * 22 - py * 10 * nb.z - scrollY * 0.03;
        ctx.globalAlpha = nb.a;
        ctx.drawImage(nb.img, W * nb.x - s / 2 + dx, H * nb.y - s / 2 + dy, s, s);
      });

      // ワープの強さ（0 → 山 → 0）
      let rate = 0;
      if (warp.dur > 0) {
        warp.t += dt;
        const p = warp.t / warp.dur;
        if (p >= 1) warp.dur = 0; else rate = warp.power * Math.pow(Math.sin(Math.PI * p), 1.4) * 3.4;
      }

      // 星
      const cx = W / 2, cy = H / 2, fw = W * 1.2, fh = H * 1.2;
      let curC = -1;
      ctx.lineCap = 'round';
      for (const s of stars) {
        if (rate > 0) {
          const f = Math.exp(rate * dt * (0.35 + s.z));
          s.x *= f; s.y *= f;
          if (Math.abs(s.x) > fw / 2 || Math.abs(s.y) > fh / 2) {
            const ang = rnd(TAU), rad = rnd(0.03, 0.3) * Math.hypot(W, H) / 2;
            s.x = Math.cos(ang) * rad; s.y = Math.sin(ang) * rad; s.born = t;
          }
        } else if (!still) {
          s.x -= dt * 2.2 * s.z;
          if (s.x < -fw / 2) s.x += fw;
        }
        let x = s.x - px * 16 * s.z, y = s.y - py * 16 * s.z - scrollY * 0.14 * s.z;
        y = ((((y + fh / 2) % fh) + fh) % fh) - fh / 2;
        const tw = still ? 1 : 0.72 + 0.28 * Math.sin(t * s.tw + s.ph);
        const fade = s.born ? clamp((t - s.born) * 3, 0, 1) : 1;
        const a = s.a * tw * fade;
        if (s.c !== curC) { curC = s.c; ctx.fillStyle = ctx.strokeStyle = 'rgb(' + PALETTE[curC] + ')'; }
        ctx.globalAlpha = a;
        if (rate > 0.05) {
          const k = 1 - Math.exp(-rate * 0.075 * (0.35 + s.z));
          ctx.lineWidth = s.r * 1.5;
          ctx.beginPath(); ctx.moveTo(cx + x, cy + y); ctx.lineTo(cx + x * (1 - k), cy + y * (1 - k)); ctx.stroke();
        } else if (s.big) {
          ctx.globalAlpha = a * 0.5;
          ctx.drawImage(glow(PALETTE[s.c]), cx + x - s.r * 7, cy + y - s.r * 7, s.r * 14, s.r * 14);
          ctx.globalAlpha = a;
          ctx.beginPath(); ctx.arc(cx + x, cy + y, s.r, 0, TAU); ctx.fill();
        } else {
          ctx.fillRect(cx + x - s.r, cy + y - s.r, s.r * 2, s.r * 2);
        }
      }

      // 流れ星
      if (!still && rate === 0) {
        nextShot -= dt;
        if (nextShot <= 0) {
          nextShot = rnd(5, 13);
          const ang = rnd(0.25, 0.6) + (Math.random() > 0.5 ? 0 : Math.PI - 0.85), sp = rnd(620, 980);
          shots.push({ x: rnd(0.1, 0.9) * W, y: rnd(0.02, 0.45) * H, vx: Math.cos(ang) * sp, vy: Math.sin(ang) * sp, life: 0, max: rnd(0.55, 0.95) });
        }
      }
      for (let i = shots.length - 1; i >= 0; i--) {
        const s = shots[i];
        s.life += dt; s.x += s.vx * dt; s.y += s.vy * dt;
        const p = s.life / s.max;
        if (p >= 1) { shots.splice(i, 1); continue; }
        const a = Math.sin(Math.PI * p), len = 0.16;
        const gr = ctx.createLinearGradient(s.x, s.y, s.x - s.vx * len, s.y - s.vy * len);
        gr.addColorStop(0, 'rgba(255,255,255,' + (0.95 * a).toFixed(3) + ')');
        gr.addColorStop(1, 'rgba(160,200,255,0)');
        ctx.globalAlpha = 1; ctx.strokeStyle = gr; ctx.lineWidth = 1.6;
        ctx.beginPath(); ctx.moveTo(s.x, s.y); ctx.lineTo(s.x - s.vx * len, s.y - s.vy * len); ctx.stroke();
        ctx.globalAlpha = a * 0.8;
        ctx.drawImage(glow('255,255,255'), s.x - 9, s.y - 9, 18, 18);
        curC = -1;
      }

      // ワープの山で、中心がふわっと白くなる
      if (rate > 0.4) {
        ctx.globalAlpha = clamp((rate - 0.4) / 3, 0, 1) * 0.5;
        const r = Math.hypot(W, H) * 0.7;
        ctx.drawImage(glow('200,220,255', true), cx - r / 2, cy - r / 2, r, r);
      }
      ctx.globalAlpha = 1;
      ctx.globalCompositeOperation = 'source-over';
      raf = requestAnimationFrame(draw);
    }

    function kick() { if (active && canvas && !raf) { last = performance.now(); raf = requestAnimationFrame(draw); } }

    return {
      start() {
        if (canvas) return;
        canvas = document.createElement('canvas');
        canvas.id = 'space';
        canvas.setAttribute('aria-hidden', 'true');
        document.body.insertBefore(canvas, document.body.firstChild);
        ctx = canvas.getContext('2d');
        nebulae = [
          { img: nebula(11, [46, 78, 190], [136, 70, 190], 0.52), x: 0.3, y: 0.34, s: 1.25, a: 0.5, z: 0.25 },
          { img: nebula(29, [24, 128, 150], [190, 84, 128], 2.2), x: 0.78, y: 0.72, s: 1.05, a: 0.34, z: 0.4 },
          { img: nebula(47, [90, 70, 200], [40, 110, 200], 1.1), x: 0.62, y: 0.2, s: 0.8, a: 0.26, z: 0.55 }
        ];
        resize();
        window.addEventListener('resize', resize);
        window.addEventListener('pointermove', (e) => { tpx = e.clientX / Math.max(1, W) - 0.5; tpy = e.clientY / Math.max(1, H) - 0.5; }, { passive: true });
        document.addEventListener('visibilitychange', () => { if (!document.hidden) kick(); });
        kick();
      },
      // 地表にいるあいだは見えないので、描くのを止める
      setActive(on) { active = !!on; if (canvas) canvas.style.visibility = active ? 'visible' : 'hidden'; kick(); },
      warp(ms, power) { if (reduced()) return; warp.t = 0; warp.dur = (ms || 900) / 1000; warp.power = power || 1; kick(); },
      // 画面の下からにじむ光の色（'r,g,b'）。null でもとの紺色にもどす
      mood(rgb, strength) {
        mood.to = rgb ? rgb.split(',').map(Number) : [34, 42, 84];
        mood.toA = strength === undefined ? 0.55 : strength;
      }
    };
  })();

  // ====================================================================== 地表のエフェクト
  const surface = (function () {
    let under = null, over = null, uc = null, oc = null;
    let planet = null, info = null, t = 0, view = null, kdpr = 1;
    let parts = [], decals = [], rings = [], texts = [], blobs = [];
    let shake = 0, flash = 0, bolt = null, devil = null;
    const timers = {};
    const MAX = 520;

    const DUST = { mercury: '150,144,136', venus: '214,150,80', earth: '176,160,120', mars: '214,140,100', jupiter: '255,246,228', saturn: '255,248,222', uranus: '226,250,250', neptune: '200,216,255' };

    function add(p) { if (parts.length < MAX) parts.push(p); return p; }
    // 一定のペースで何かを起こす（1 秒あたり rate 回）
    function every(key, rate, dt, fn) {
      timers[key] = (timers[key] || 0) + dt * rate;
      let n = 0;
      while (timers[key] >= 1 && n++ < 8) { timers[key] -= 1; fn(); }
    }
    function after(key, dt, lo, hi, fn) {
      if (timers[key] === undefined) timers[key] = rnd(lo, hi);
      timers[key] -= dt;
      if (timers[key] <= 0) { timers[key] = rnd(lo, hi); fn(); }
    }
    const inViewX = () => rnd(view.wx0 - 80, view.wx1 + 80);
    const inViewY = () => rnd(view.wy0 - 80, view.wy1 + 80);
    const bandDir = (y) => (Math.floor(y / 250) % 2 === 0 ? 1 : -1);

    function begin(id, world) {
      planet = id; info = world || {};
      parts = []; decals = []; rings = []; texts = []; blobs = []; bolt = null; devil = null; flash = 0; shake = 0;
      for (const k in timers) delete timers[k];
      if (id === 'earth') for (let i = 0; i < 6; i++) blobs.push({ x: rnd(3200), y: rnd(2000), w: rnd(520, 900), h: rnd(300, 520), vx: 16, vy: -5, a: 0.2, rgb: '0,10,20' });
      if (id === 'neptune') for (let i = 0; i < 4; i++) blobs.push({ x: rnd(3200), y: rnd(2000), w: rnd(600, 1000), h: rnd(260, 420), vx: -42, vy: 6, a: 0.22, rgb: '4,8,40' });
      if (id === 'venus') for (let i = 0; i < 5; i++) blobs.push({ x: rnd(3200), y: rnd(2000), w: rnd(700, 1100), h: rnd(380, 620), vx: 11, vy: 3, a: 0.12, rgb: '255,214,140', top: true });
      if (id === 'uranus') for (let i = 0; i < 5; i++) blobs.push({ x: rnd(3200), y: rnd(2000), w: rnd(700, 1100), h: rnd(380, 620), vx: -8, vy: 4, a: 0.1, rgb: '236,255,255', top: true });
      if (id === 'saturn') for (let i = 0; i < 3; i++) blobs.push({ x: i * 1300 + rnd(300), y: 1000, w: rnd(240, 420), h: 5200, vx: 9, vy: 0, a: 0.13, rgb: '30,20,0', rot: 0.5 });
    }

    // ---- 天候と空気感（惑星ごと）
    function ambient(dt) {
      const v = view;
      if (planet === 'mercury') {
        every('glint', 2.2, dt, () => add({ x: inViewX(), y: inViewY(), vx: 0, vy: 0, life: 0, max: rnd(0.5, 1), size: rnd(5, 10), rgb: '255,250,235', kind: 'star' }));
        every('wind', 5, dt, () => add({ x: v.wx1 + 60, y: inViewY(), vx: -rnd(700, 1100), vy: rnd(60, 140), life: 0, max: 1.4, size: 1, len: rnd(16, 34), rgb: '255,244,214', a: 0.2, kind: 'streak' }));
      } else if (planet === 'venus') {
        every('ember', 9, dt, () => add({ x: inViewX(), y: inViewY(), vx: rnd(-14, 26), vy: -rnd(18, 60), life: 0, max: rnd(1.6, 3.4), size: rnd(5, 12), rgb: Math.random() > 0.4 ? '255,150,60' : '255,214,120', a: 0.8, wob: rnd(TAU), kind: 'glow' }));
        after('bolt', dt, 9, 20, () => { flash = 1; bolt = { t: 0 }; sfx('thunder', { near: rnd(0.2, 0.7) }); });
      } else if (planet === 'earth') {
        every('pollen', 5, dt, () => { const x = inViewX(), y = inViewY(); if (!info.coast || x < info.coast(y) - 20) add({ x, y, vx: rnd(8, 26), vy: rnd(-12, 4), life: 0, max: rnd(2.5, 5), size: rnd(1.2, 2.2), rgb: '255,250,220', a: 0.55, wob: rnd(TAU), kind: 'dot' }); });
        every('glitter', 9, dt, () => { const x = inViewX(), y = inViewY(); if (info.coast && x > info.coast(y) + 30) add({ x, y, vx: 0, vy: 0, life: 0, max: rnd(0.4, 0.9), size: rnd(4, 9), rgb: '255,255,255', kind: 'star' }); });
        after('birds', dt, 10, 24, () => {
          const dir = Math.random() > 0.5 ? 1 : -1, y0 = rnd(v.wy0 + 80, v.wy1 - 80), x0 = dir > 0 ? v.wx0 - 120 : v.wx1 + 120, n = 5 + ((Math.random() * 3) | 0);
          for (let i = 0; i < n; i++) { const k = Math.ceil(i / 2) * (i % 2 ? 1 : -1); add({ x: x0 - dir * Math.abs(k) * 26, y: y0 + k * 20, vx: dir * 150, vy: -14, life: 0, max: 26, size: 7, rgb: '20,24,30', ph: rnd(TAU), kind: 'bird' }); }
        });
      } else if (planet === 'mars') {
        every('sand', 13, dt, () => add({ x: v.wx0 - 60, y: inViewY(), vx: rnd(280, 520), vy: rnd(-20, 30), life: 0, max: 5, size: 1, len: rnd(18, 44), rgb: '255,214,170', a: rnd(0.12, 0.3), kind: 'streak' }));
        if (!devil) after('devil', dt, 6, 16, () => { const ang = rnd(TAU), d = rnd(330, 620); devil = { x: v.px + Math.cos(ang) * d, y: v.py + Math.sin(ang) * d, vx: rnd(-26, 26), vy: rnd(-18, 18), t: 0, max: rnd(14, 22) }; });
        if (devil) {
          devil.t += dt; devil.x += devil.vx * dt; devil.y += devil.vy * dt;
          const k = Math.sin(Math.PI * clamp(devil.t / devil.max, 0, 1));
          every('devilp', 34 * k, dt, () => { const a = rnd(TAU), r = rnd(4, 34); add({ x: devil.x, y: devil.y, ox: devil, ang: a, rad: r, spin: rnd(4, 7), grow: rnd(12, 26), life: 0, max: rnd(0.9, 1.6), size: rnd(8, 18), rgb: '226,170,130', a: 0.26 * k, kind: 'swirl' }); });
          if (devil.t > devil.max) devil = null;
        }
      } else if (planet === 'jupiter' || planet === 'saturn' || planet === 'uranus' || planet === 'neptune') {
        const cfg = { jupiter: [16, 260, 420, 60, 120, 0.2], saturn: [9, 170, 300, 50, 100, 0.18], uranus: [5, 90, 160, 40, 80, 0.14], neptune: [26, 620, 940, 90, 170, 0.26] }[planet];
        every('wisp', cfg[0], dt, () => { const y = inViewY(), d = bandDir(y); add({ x: d > 0 ? v.wx0 - 120 : v.wx1 + 120, y, vx: d * rnd(cfg[1], cfg[2]), vy: 0, life: 0, max: 9, size: 1.4, len: rnd(cfg[3], cfg[4]), rgb: '255,255,255', a: rnd(cfg[5] * 0.5, cfg[5]), kind: 'streak' }); });
        if (planet === 'jupiter') after('bolt', dt, 6, 14, () => { bolt = { t: 0, x: inViewX(), y: inViewY(), local: true }; sfx('thunder', { near: rnd(0, 0.4) }); });
        if (planet === 'saturn') every('ice', 6, dt, () => add({ x: inViewX(), y: inViewY(), vx: rnd(-10, 10), vy: rnd(4, 16), life: 0, max: rnd(0.6, 1.3), size: rnd(4, 10), rgb: '224,244,255', kind: 'star' }));
        if (planet === 'uranus') every('snow', 15, dt, () => add({ x: inViewX(), y: v.wy0 - 30 + rnd(v.wy1 - v.wy0), vx: -rnd(16, 40), vy: rnd(18, 44), life: 0, max: rnd(2.6, 4.6), size: rnd(1.2, 2.6), rgb: '236,255,255', a: 0.7, wob: rnd(TAU), kind: 'dot' }));
        if (planet === 'neptune') every('diamond', 5, dt, () => add({ x: inViewX(), y: inViewY(), vx: -rnd(40, 90), vy: rnd(160, 260), life: 0, max: rnd(0.45, 0.8), size: rnd(5, 11), rgb: '236,244,255', kind: 'star' }));
      }
    }

    // ---- 主人公のまわり
    function player(dt) {
      const v = view;
      if (!v.moving) return;
      const r = v.rot * Math.PI / 180, fx = Math.sin(r), fy = -Math.cos(r);
      if (v.gas) {                                         // グライダーの翼のはしから、白い筋
        every('trail', 46, dt, () => { for (const s of [-1, 1]) add({ x: v.px - fx * 14 + -fy * s * 44, y: v.py - fy * 14 + fx * s * 44, vx: rnd(-6, 6), vy: rnd(-6, 6), life: 0, max: 0.9, size: 9, grow: 16, rgb: '255,255,255', a: 0.26, kind: 'puff', low: true }); });
      } else if (v.swim) {
        every('ripple', 3, dt, () => rings.push({ x: v.px, y: v.py, r0: 14, r1: 66, life: 0, max: 1.3, rgb: '255,255,255', a: 0.5, w: 1.6, low: true }));
        every('drop', 12, dt, () => add({ x: v.px + rnd(-12, 12), y: v.py + rnd(-12, 12), vx: -fx * rnd(20, 70) + rnd(-30, 30), vy: -fy * rnd(20, 70) + rnd(-30, 30), life: 0, max: rnd(0.3, 0.6), size: rnd(1.4, 2.6), rgb: '236,248,255', a: 0.8, kind: 'dot' }));
      }
      if (v.jet) every('jet', 30, dt, () => add({ x: v.px - fx * 26 + rnd(-6, 6), y: v.py - fy * 26 + rnd(-6, 6), vx: -fx * rnd(60, 140), vy: -fy * rnd(60, 140), life: 0, max: rnd(0.2, 0.45), size: rnd(4, 9), rgb: '255,190,90', a: 0.9, kind: 'glow', low: true }));
    }

    // ---- できごと（game.js から呼ばれる）
    function emit(name, d) {
      d = d || {};
      const x = d.x, y = d.y, dust = DUST[planet] || '255,255,255', acc = (info && info.accent) || '255,255,255';
      if (reduced() && name !== 'hit') return;
      if (name === 'step') {
        const r = d.rot * Math.PI / 180, fx = Math.sin(r), fy = -Math.cos(r), side = d.foot ? 1 : -1;
        const sx = x + -fy * side * 7 - fx * 6, sy = y + fx * side * 7 - fy * 6;
        if (d.surface !== 'water') decals.push({ x: sx, y: sy, rot: r, life: 0, max: 16, kind: 'foot', big: !!d.hop });
        if (decals.length > 150) decals.shift();
        const n = d.hop ? 6 : 3;
        for (let i = 0; i < n; i++) add({ x: sx + rnd(-4, 4), y: sy + rnd(-4, 4), vx: -fx * rnd(8, 40) + rnd(-22, 22), vy: -fy * rnd(8, 40) + rnd(-22, 22), life: 0, max: rnd(0.5, d.hop ? 1.4 : 0.9), size: rnd(5, 9), grow: rnd(10, d.hop ? 30 : 18), rgb: dust, a: d.surface === 'grass' ? 0.14 : 0.3, kind: 'puff', low: true });
      } else if (name === 'pickup') {
        rings.push({ x, y, r0: 10, r1: 110, life: 0, max: 0.6, rgb: acc, a: 0.9, w: 3 });
        rings.push({ x, y, r0: 6, r1: 70, life: -0.08, max: 0.5, rgb: '255,255,255', a: 0.8, w: 1.5 });
        for (let i = 0; i < 26; i++) { const a = rnd(TAU), sp = rnd(80, 320); add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 3.2, life: 0, max: rnd(0.5, 1), size: rnd(5, 12), rgb: i % 3 ? acc : '255,255,255', kind: i % 2 ? 'star' : 'glow' }); }
        for (let i = 0; i < 9; i++) add({ x, y, vx: rnd(-160, 160), vy: rnd(-220, -40), life: -i * 0.035, max: 0.95, size: 10, rgb: acc, kind: 'home' });
        texts.push({ x, y: y - 30, text: '+1', life: 0, max: 1.1, rgb: '255,255,255' });
      } else if (name === 'discover') {
        for (let i = 0; i < 3; i++) rings.push({ x, y, r0: 16, r1: 190, life: -i * 0.22, max: 1.3, rgb: '255,255,255', a: 0.75, w: 2, low: true });
        for (let i = 0; i < 20; i++) { const a = rnd(TAU), rr = rnd(10, 90); add({ x: x + Math.cos(a) * rr, y: y + Math.sin(a) * rr, vx: rnd(-12, 12), vy: -rnd(30, 110), life: -rnd(0.4), max: rnd(0.7, 1.4), size: rnd(5, 11), rgb: i % 2 ? '255,255,255' : acc, kind: 'star' }); }
      } else if (name === 'alert') {
        for (let i = 0; i < 2; i++) rings.push({ x, y, r0: 20, r1: 96, life: -i * 0.16, max: 0.55, rgb: '255,106,90', a: 0.95, w: 3 });
      } else if (name === 'hit') {
        shake = Math.max(shake, 16);
        if (reduced()) return;
        rings.push({ x, y, r0: 8, r1: 90, life: 0, max: 0.4, rgb: '255,120,104', a: 1, w: 4 });
        for (let i = 0; i < 22; i++) { const a = rnd(TAU), sp = rnd(120, 420); add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 4, life: 0, max: rnd(0.3, 0.7), size: rnd(2, 4), len: rnd(8, 20), rgb: i % 2 ? '255,106,90' : '255,236,230', a: 1, kind: 'streak' }); }
      } else if (name === 'respawn') {
        for (let i = 0; i < 3; i++) rings.push({ x, y, r0: 150 - i * 40, r1: 10, life: -i * 0.12, max: 0.7, rgb: '255,255,255', a: 0.7, w: 2 });
        for (let i = 0; i < 18; i++) { const a = rnd(TAU); add({ x: x + Math.cos(a) * 90, y: y + Math.sin(a) * 90, vx: -Math.cos(a) * 130, vy: -Math.sin(a) * 130, life: 0, max: 0.65, size: rnd(5, 10), rgb: '255,255,255', kind: 'star' }); }
      } else if (name === 'gift') {
        for (let i = 0; i < 4; i++) rings.push({ x, y, r0: 20, r1: 260, life: -i * 0.18, max: 1.2, rgb: i % 2 ? '255,224,150' : acc, a: 0.8, w: 3 });
        for (let i = 0; i < 110; i++) { const a = -Math.PI / 2 + rnd(-1.15, 1.15), sp = rnd(160, 560); add({ x, y: y - 20, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, grav: 520, drag: 1.1, life: -rnd(0.9), max: rnd(1, 2), size: rnd(5, 13), rgb: ['255,224,150', acc, '255,255,255'][i % 3], kind: i % 3 ? 'star' : 'glow' }); }
        shake = Math.max(shake, 5);
      } else if (name === 'touchdown') {
        shake = Math.max(shake, 12);
        rings.push({ x, y, r0: 20, r1: 260, life: 0, max: 0.9, rgb: dust, a: 0.6, w: 6, low: true });
        for (let i = 0; i < 46; i++) { const a = rnd(TAU), sp = rnd(60, 330); add({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, drag: 2.6, life: 0, max: rnd(0.8, 1.8), size: rnd(10, 22), grow: rnd(26, 60), rgb: dust, a: 0.34, kind: 'puff', low: i % 2 === 0 }); }
      } else if (name === 'cloudbreak') {
        for (let i = 0; i < 12; i++) add({ sx: rnd(-0.1, 1.1), sy: rnd(-0.1, 1.1), life: -i * 0.07, max: rnd(0.7, 1.2), size: rnd(0.35, 0.7), rgb: d.rgb || '255,255,255', a: 0.8, kind: 'cloud', screen: true });
      } else if (name === 'talk') {
        rings.push({ x, y, r0: 30, r1: 84, life: 0, max: 0.6, rgb: acc, a: 0.7, w: 2 });
        for (let i = 0; i < 8; i++) add({ x: x + rnd(-30, 30), y: y - 40 + rnd(-10, 10), vx: rnd(-20, 20), vy: -rnd(30, 80), life: -i * 0.04, max: 0.8, size: rnd(5, 9), rgb: acc, kind: 'star' });
      }
    }

    // ---- 1 コマぶんの計算と描画
    function frame(dt, v) {
      if (!under || !over || !uc || !oc) return;
      view = v; t += dt;
      const z = v.z;
      v.wx0 = -v.tx / z; v.wy0 = -v.ty / z; v.wx1 = (v.vw - v.tx) / z; v.wy1 = (v.vh - v.ty) / z;
      kdpr = fit(under, v.vw, v.vh, 1.5); fit(over, v.vw, v.vh, 1.5);   // やわらかい粒なので、細かさはひかえめで足りる
      const still = reduced();
      if (!still && !v.cine) { ambient(dt); player(dt); }
      shake *= Math.exp(-dt * 7); if (shake < 0.2) shake = 0;
      flash *= Math.exp(-dt * 5);

      const SX = (x) => x * z + v.tx, SY = (y) => y * z + v.ty;
      for (const c of [uc, oc]) { c.setTransform(kdpr, 0, 0, kdpr, 0, 0); c.clearRect(0, 0, v.vw, v.vh); c.globalAlpha = 1; c.globalCompositeOperation = 'source-over'; }

      // ===== 下の層（地面のすぐ上。キャラクターより下）
      // 雲や嵐の影
      for (const b of blobs) {
        if (!still) { b.x += b.vx * dt; b.y += b.vy * dt; if (b.x > 3200 + b.w) b.x = -b.w; if (b.x < -b.w) b.x = 3200 + b.w; if (b.y < -b.h) b.y = 2000 + b.h; if (b.y > 2000 + b.h) b.y = -b.h; }
        if (b.top) continue;
        uc.globalAlpha = b.a;
        if (b.rot) { uc.save(); uc.translate(SX(b.x), SY(b.y)); uc.rotate(b.rot); uc.drawImage(glow(b.rgb, true), -b.w * z / 2, -b.h * z / 2, b.w * z, b.h * z); uc.restore(); }
        else uc.drawImage(glow(b.rgb, true), SX(b.x) - b.w * z / 2, SY(b.y) - b.h * z / 2, b.w * z, b.h * z);
      }
      // 足あと
      for (let i = decals.length - 1; i >= 0; i--) {
        const d = decals[i];
        d.life += dt;
        if (d.life >= d.max) { decals.splice(i, 1); continue; }
        const a = clamp((d.life - 0.1) * 5, 0, 1) * (1 - Math.pow(d.life / d.max, 3)) * 0.34;
        if (a <= 0) continue;
        uc.save(); uc.translate(SX(d.x), SY(d.y)); uc.rotate(d.rot); uc.globalAlpha = a; uc.fillStyle = '#0A0806';
        uc.beginPath(); uc.ellipse(0, 0, (d.big ? 5 : 4.2) * z, (d.big ? 8.5 : 7.2) * z, 0, 0, TAU); uc.fill(); uc.restore();
      }
      // まだ取っていないアイテムの光
      uc.globalCompositeOperation = 'lighter';
      const acc = (info && info.accent) || '255,255,255';
      (v.items || []).forEach((it, i) => {
        if (it.got) return;
        const s = (150 + 26 * Math.sin(t * 2.4 + i)) * z;
        uc.globalAlpha = 0.42 + 0.14 * Math.sin(t * 2.4 + i);
        uc.drawImage(glow(acc), SX(it.x) - s / 2, SY(it.y) - s / 2, s, s);
      });
      // まだ見つけていない場所の合図
      (v.marks || []).forEach((m, i) => {
        if (m.found || still) return;
        const p = ((t * 0.5 + i * 0.31) % 1), r = (24 + p * 70) * z;
        uc.globalAlpha = (1 - p) * 0.5; uc.strokeStyle = '#FFFFFF'; uc.lineWidth = 1.5;
        uc.beginPath(); uc.arc(SX(m.x), SY(m.y), r, 0, TAU); uc.stroke();
      });
      // 木星の雲の中のいなずま
      if (bolt) {
        bolt.t += dt;
        const k = bolt.t < 0.07 ? 1 : bolt.t < 0.13 ? 0.25 : bolt.t < 0.2 ? 0.9 : Math.max(0, 1 - (bolt.t - 0.2) * 3.4);
        if (bolt.local) { const s = 620 * z; uc.globalAlpha = k * 0.6; uc.drawImage(glow('210,226,255'), SX(bolt.x) - s / 2, SY(bolt.y) - s / 2, s, s); }
        else flash = Math.max(flash, k);
        if (bolt.t > 0.6) bolt = null;
      }
      // 主人公のまわりのあかり
      uc.globalAlpha = 0.11;
      uc.drawImage(glow('255,255,255', true), SX(v.px) - 170 * z, SY(v.py) - 170 * z, 340 * z, 340 * z);
      uc.globalCompositeOperation = 'source-over';

      // ===== 粒
      const hx = 78, hy = v.vh - 58;                       // 入手した光が飛んでいく先（左下の個数表示）
      for (let i = parts.length - 1; i >= 0; i--) {
        const p = parts[i];
        p.life += dt;
        if (p.life < 0) continue;
        if (p.life >= p.max) { parts.splice(i, 1); continue; }
        const k = p.life / p.max, c = p.low ? uc : oc;
        if (p.kind === 'cloud') {                          // 着陸のとき、雲をつきぬける
          const s = Math.max(v.vw, v.vh) * p.size * (0.5 + k * 2.6);
          c.globalAlpha = p.a * Math.sin(Math.PI * k);
          c.drawImage(glow(p.rgb, true), p.sx * v.vw - s / 2, p.sy * v.vh - s / 2, s, s);
          continue;
        }
        if (p.kind === 'swirl') { p.ang += p.spin * dt; p.rad += p.grow * dt; p.x = p.ox.x + Math.cos(p.ang) * p.rad; p.y = p.ox.y + Math.sin(p.ang) * p.rad * 0.6 - k * 40; }
        else if (p.kind === 'home') {                      // いったん広がってから、表示へ吸いこまれる
          const tx = (hx - v.tx) / z, ty = (hy - v.ty) / z, pull = ease(clamp((k - 0.25) / 0.75, 0, 1));
          p.x += p.vx * dt * (1 - pull); p.y += p.vy * dt * (1 - pull);
          p.x += (tx - p.x) * Math.min(1, pull * dt * 14); p.y += (ty - p.y) * Math.min(1, pull * dt * 14);
        } else {
          if (p.drag) { const f = Math.exp(-p.drag * dt); p.vx *= f; p.vy *= f; }
          if (p.grav) p.vy += p.grav * dt;
          if (p.wob !== undefined) p.x += Math.sin(t * 2 + p.wob) * 10 * dt;
          p.x += p.vx * dt; p.y += p.vy * dt;
        }
        const x = SX(p.x), y = SY(p.y);
        if (x < -200 || x > v.vw + 200 || y < -200 || y > v.vh + 200) { if (p.kind === 'streak' || p.kind === 'bird') { if (p.life > 1.5) parts.splice(i, 1); } continue; }
        const fade = p.kind === 'streak' && p.max > 2 ? Math.min(1, p.life * 3) : Math.sin(Math.PI * Math.min(1, k * 0.5 + 0.5)) * Math.min(1, p.life * 8);
        if (p.kind === 'dot') { c.globalAlpha = (p.a || 1) * fade; c.fillStyle = 'rgb(' + p.rgb + ')'; c.beginPath(); c.arc(x, y, p.size * z, 0, TAU); c.fill(); }
        else if (p.kind === 'glow' || p.kind === 'home') { const s = p.size * z * (p.kind === 'home' ? 2.2 : 2.6); c.globalCompositeOperation = 'lighter'; c.globalAlpha = (p.a || 1) * fade; c.drawImage(glow(p.rgb), x - s / 2, y - s / 2, s, s); c.globalCompositeOperation = 'source-over'; }
        else if (p.kind === 'puff' || p.kind === 'swirl') { const s = (p.size + (p.kind === 'puff' ? (p.grow || 0) * k : 0)) * z * 2; c.globalAlpha = (p.a || 0.3) * (1 - k); c.drawImage(glow(p.rgb, true), x - s / 2, y - s / 2, s, s); }
        else if (p.kind === 'star') {                      // 十字のきらめき
          const s = p.size * z * Math.sin(Math.PI * k);
          c.globalCompositeOperation = 'lighter'; c.globalAlpha = 0.95; c.fillStyle = 'rgb(' + p.rgb + ')';
          c.beginPath(); c.moveTo(x, y - s); c.quadraticCurveTo(x, y, x + s, y); c.quadraticCurveTo(x, y, x, y + s); c.quadraticCurveTo(x, y, x - s, y); c.quadraticCurveTo(x, y, x, y - s); c.fill();
          c.globalAlpha = 0.5; c.drawImage(glow(p.rgb), x - s, y - s, s * 2, s * 2); c.globalCompositeOperation = 'source-over';
        } else if (p.kind === 'streak') {
          const sp = Math.hypot(p.vx, p.vy) || 1, L = p.len * z;
          c.globalAlpha = (p.a || 1) * fade; c.strokeStyle = 'rgb(' + p.rgb + ')'; c.lineWidth = Math.max(1, p.size * z); c.lineCap = 'round';
          c.beginPath(); c.moveTo(x, y); c.lineTo(x - p.vx / sp * L, y - p.vy / sp * L); c.stroke();
        } else if (p.kind === 'bird') {
          const flap = Math.sin(t * 9 + p.ph) * 0.55, s = p.size * z, d = p.vx > 0 ? 1 : -1;
          uc.globalAlpha = 0.2; uc.fillStyle = '#000'; uc.beginPath(); uc.ellipse(x + 26 * z, y + 34 * z, s * 0.9, s * 0.4, 0, 0, TAU); uc.fill();
          c.globalAlpha = 0.9; c.strokeStyle = 'rgb(' + p.rgb + ')'; c.lineWidth = 1.8 * z; c.lineCap = 'round'; c.lineJoin = 'round';
          c.beginPath(); c.moveTo(x - d * s * 0.4, y - s * (0.9 + flap)); c.lineTo(x, y); c.lineTo(x - d * s * 0.4, y + s * (0.9 + flap)); c.stroke();
        }
      }
      // ===== 輪
      for (let i = rings.length - 1; i >= 0; i--) {
        const r = rings[i];
        r.life += dt;
        if (r.life < 0) continue;
        if (r.life >= r.max) { rings.splice(i, 1); continue; }
        const k = r.life / r.max, e = 1 - Math.pow(1 - k, 3), c = r.low ? uc : oc;
        c.globalAlpha = r.a * (1 - k); c.strokeStyle = 'rgb(' + r.rgb + ')'; c.lineWidth = r.w * z * (1 - k * 0.6);
        c.beginPath(); c.arc(SX(r.x), SY(r.y), Math.max(0.5, lerp(r.r0, r.r1, e) * z), 0, TAU); c.stroke();
      }
      // ===== 上の層：もや、文字、いなずまの光、行き先のしるし
      for (const b of blobs) {
        if (!b.top) continue;
        oc.globalAlpha = b.a;
        oc.drawImage(glow(b.rgb, true), SX(b.x) - b.w * z / 2, SY(b.y) - b.h * z / 2, b.w * z, b.h * z);
      }
      for (let i = texts.length - 1; i >= 0; i--) {
        const q = texts[i];
        q.life += dt;
        if (q.life >= q.max) { texts.splice(i, 1); continue; }
        const k = q.life / q.max;
        oc.globalAlpha = Math.min(1, k * 8) * (1 - Math.pow(k, 3));
        oc.font = '400 ' + Math.round(22 * z) + "px 'Jost', sans-serif"; oc.textAlign = 'center';
        oc.lineWidth = 4; oc.strokeStyle = 'rgba(6,7,11,0.8)'; oc.fillStyle = 'rgb(' + q.rgb + ')';
        const y = SY(q.y) - (1 - Math.pow(1 - k, 2)) * 46;
        oc.strokeText(q.text, SX(q.x), y); oc.fillText(q.text, SX(q.x), y);
      }
      if (flash > 0.02) { oc.globalAlpha = flash * 0.26; oc.fillStyle = '#FFF6E0'; oc.fillRect(0, 0, v.vw, v.vh); }
      if (!v.cine) pointers(SX, SY, acc);
      oc.globalAlpha = 1; uc.globalAlpha = 1;
    }

    // 画面の外にある目標（アイテム・未発見の場所）の方向を、画面のふちに小さく出す
    function pointers(SX, SY, acc) {
      const v = view, L = 34, T = Math.min(150, v.vh * 0.24), R = v.vw - 34, B = v.vh - Math.min(170, v.vh * 0.27);
      const list = [];
      (v.items || []).forEach((it) => { if (!it.got) list.push({ x: it.x, y: it.y, rgb: acc }); });
      (v.marks || []).forEach((m) => { if (!m.found || m.ready) list.push({ x: m.x, y: m.y, rgb: m.ready ? '255,224,150' : '255,255,255' }); });
      list.forEach((q) => { q.d = Math.hypot(q.x - v.px, q.y - v.py); });
      list.sort((a, b) => a.d - b.d);
      const cx = SX(v.px), cy = SY(v.py);
      list.slice(0, 3).forEach((q, i) => {
        const x = SX(q.x), y = SY(q.y);
        if (x > L && x < R && y > T && y < B) return;
        const dx = x - cx, dy = y - cy;
        let k = Infinity;
        if (dx > 0) k = Math.min(k, (R - cx) / dx); else if (dx < 0) k = Math.min(k, (L - cx) / dx);
        if (dy > 0) k = Math.min(k, (B - cy) / dy); else if (dy < 0) k = Math.min(k, (T - cy) / dy);
        if (!isFinite(k) || k <= 0) return;
        const ex = cx + dx * k, ey = cy + dy * k, ang = Math.atan2(dy, dx), pulse = 0.72 + 0.28 * Math.sin(t * 3 + i);
        oc.save(); oc.translate(ex, ey); oc.rotate(ang);
        oc.globalAlpha = 0.5 * pulse; oc.drawImage(glow(q.rgb), -22, -22, 44, 44);
        oc.globalAlpha = 0.95 * pulse; oc.fillStyle = 'rgb(' + q.rgb + ')'; oc.strokeStyle = 'rgba(6,7,11,0.85)'; oc.lineWidth = 1.5;
        oc.beginPath(); oc.moveTo(11, 0); oc.lineTo(-5, -7); oc.lineTo(-1, 0); oc.lineTo(-5, 7); oc.closePath(); oc.fill(); oc.stroke();
        oc.restore();
      });
    }

    return {
      attach(u, o) { under = u; over = o; uc = u ? u.getContext('2d') : null; oc = o ? o.getContext('2d') : null; },
      begin, frame, emit,
      // 画面のゆれ（game.js がカメラに足す）
      shakeOffset() { return shake ? [Math.sin(t * 71) * shake, Math.cos(t * 57) * shake] : [0, 0]; },
      lightning() { flash = 1; }
    };
  })();

  // ====================================================================== 大気圏突入
  const entry = (function () {
    let canvas = null, ctx = null, raf = 0, t0 = 0, opts = null, lines = [], sparks = [];
    function draw(now) {
      raf = 0;
      if (!canvas || !opts) return;
      const W = canvas.clientWidth, H = canvas.clientHeight, k = fit(canvas, W, H);
      const t = (now - t0) / 1000, p = clamp(t / opts.dur, 0, 1);
      const heat = ease(clamp((p - 0.18) / 0.3, 0, 1)) * (1 - ease(clamp((p - 0.86) / 0.14, 0, 1)));
      ctx.setTransform(k, 0, 0, k, 0, 0);
      ctx.clearRect(0, 0, W, H);
      const cx = W / 2, cy = H * 0.52, R = Math.hypot(W, H) * 0.6, rgb = opts.air ? opts.rgb : '190,214,255';
      ctx.globalCompositeOperation = 'lighter';
      if (opts.air) {                                       // 熱でかがやく空気。まん中は透かして、惑星が見えるようにする
        const g = ctx.createRadialGradient(cx, cy, R * 0.22, cx, cy, R);
        g.addColorStop(0, 'rgba(' + rgb + ',0)');
        g.addColorStop(0.5, 'rgba(' + rgb + ',' + (0.16 * heat).toFixed(3) + ')');
        g.addColorStop(0.8, 'rgba(255,214,170,' + (0.34 * heat).toFixed(3) + ')');
        g.addColorStop(1, 'rgba(255,150,80,' + (0.62 * heat).toFixed(3) + ')');
        ctx.globalAlpha = 1; ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
        ctx.globalAlpha = heat * 0.2 * (0.85 + 0.15 * Math.sin(t * 38));
        ctx.drawImage(glow('255,236,214', true), cx - R * 0.5, H - R * 0.38, R, R * 0.76);
      } else {                                              // 空気がない星では、逆噴射の光だけ
        ctx.globalAlpha = heat * 0.4 * (0.8 + 0.2 * Math.sin(t * 46));
        ctx.drawImage(glow('170,206,255', true), cx - R * 0.5, H - R * 0.45, R, R * 0.9);
      }
      const n = Math.round(lines.length * (opts.air ? heat : heat * 0.35));
      ctx.lineCap = 'round';
      for (let i = 0; i < n; i++) {
        const l = lines[i];
        l.r += l.v * (0.4 + heat) * 0.016;
        if (l.r > 1.1) l.r = rnd(0.05, 0.25);
        const r0 = l.r * R, r1 = (l.r + l.len * (0.4 + heat)) * R, ca = Math.cos(l.a), sa = Math.sin(l.a);
        ctx.globalAlpha = l.o * heat * clamp((l.r - 0.18) * 2.4, 0, 1);
        ctx.strokeStyle = 'rgb(' + (opts.air ? (i % 3 === 0 ? rgb : i % 3 === 1 ? '255,206,140' : '255,246,230') : '214,230,255') + ')';
        ctx.lineWidth = l.w;
        ctx.beginPath(); ctx.moveTo(cx + ca * r0, cy + sa * r0); ctx.lineTo(cx + ca * r1, cy + sa * r1); ctx.stroke();
      }
      if (opts.air && heat > 0.2 && sparks.length < 70) sparks.push({ a: rnd(TAU), r: rnd(0.05, 0.2), v: rnd(0.7, 1.6), s: rnd(6, 14) });
      for (let i = sparks.length - 1; i >= 0; i--) {
        const s = sparks[i];
        s.r += s.v * 0.016;
        if (s.r > 1.1) { sparks.splice(i, 1); continue; }
        ctx.globalAlpha = heat * (1 - s.r);
        ctx.drawImage(glow('255,214,150'), cx + Math.cos(s.a) * s.r * R - s.s, cy + Math.sin(s.a) * s.r * R - s.s, s.s * 2, s.s * 2);
      }
      ctx.globalCompositeOperation = 'source-over'; ctx.globalAlpha = 1;
      const host = canvas.parentElement;                    // 機体のゆれ
      if (host) host.style.transform = heat > 0.05 ? 'translate(' + (Math.sin(t * 61) * heat * 5).toFixed(1) + 'px,' + (Math.cos(t * 47) * heat * 5).toFixed(1) + 'px)' : '';
      if (p < 1) raf = requestAnimationFrame(draw);
    }
    return {
      // el: 着陸画面の <canvas>。opts: { rgb: 'r,g,b'（大気の色）, air: 大気があるか, dur: 秒 }
      start(el, o) {
        this.stop();
        if (!el || reduced()) return;
        canvas = el; ctx = el.getContext('2d'); opts = Object.assign({ rgb: '255,200,150', air: true, dur: 3.4 }, o);
        lines = []; sparks = [];
        for (let i = 0; i < 150; i++) lines.push({ a: rnd(TAU), r: rnd(0.05, 1), v: rnd(0.6, 1.8), len: rnd(0.05, 0.22), w: rnd(1, 3.2), o: rnd(0.25, 0.9) });
        t0 = performance.now();
        raf = requestAnimationFrame(draw);
      },
      stop() { if (raf) cancelAnimationFrame(raf); raf = 0; if (canvas && canvas.parentElement) canvas.parentElement.style.transform = ''; canvas = null; opts = null; }
    };
  })();

  window.PlanetFX = { space, surface, entry };
})();
