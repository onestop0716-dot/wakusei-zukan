/* 惑星図鑑 — 音のエンジン
 *
 * 音はすべて Web Audio API でその場で合成します（音声ファイルは使いません）。
 * だから file:// で開いても、ネットがなくても鳴ります。
 *
 * 使い方（window.PlanetAudio）
 *   unlock()                 ボタンのクリックなど、ユーザーの操作の中で一度呼ぶ
 *   setMuted(bool) / isMuted()
 *   scene(name, { planet })  'title' | 'browse' | 'detail' | 'landing' | 'surface'
 *   set(param, 0..1)         'wind' | 'sea' | 'danger' | 'speed'
 *   sfx(name, opts)          効果音（一覧は下の SFX を参照）
 *   state()                  { unlocked, muted, scene, planet }
 *
 * どの関数も、まだ unlock していないとき・ミュート中・Web Audio がないときは
 * 何もしません。例外も投げません。
 *
 * つくり
 *   Engine  … ひとつの AudioContext の上に組んだ音の回路。時刻はすべて
 *             ctx.currentTime を基準に「少し先まで予約する」方式なので、
 *             OfflineAudioContext の上でも同じように動きます（テスト用）。
 *   音楽    … 場面ごとの設定（MUSIC）から、ゆっくり入れかわる和音のパッドと、
 *             まばらな鐘の音をその場で作りつづけます。同じ並びは二度と来ません。
 *   片づけ  … 鳴らした音は「いつまで」を記録しておき、tick() のたびに
 *             終わったものを切りはなします（長く遊んでもノードが増えません）。
 */
(function () {
  'use strict';

  // ================================================================ 小さな道具
  const hz = (midi) => 440 * Math.pow(2, (midi - 69) / 12);
  const clamp01 = (v) => Math.max(0, Math.min(1, Number(v) || 0));
  const LOOKAHEAD = 1.5; // 何秒先まで予約しておくか
  const MUSIC_GAIN = 0.5; // 音楽全体の大きさ（効果音よりひかえめに）

  // 種から決まる乱数（テストで同じ結果を出すため）
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  // 音量の形: 0 → peak（attack 秒）→ 指数的に減衰 → end でちょうど 0
  function pluck(param, t, peak, attack, tau, end) {
    param.setValueAtTime(0, t);
    param.linearRampToValueAtTime(peak, t + attack);
    param.setTargetAtTime(0, t + attack, tau);
    const tz = Math.max(t + attack + 0.002, end - 0.03);
    param.setValueAtTime(peak * Math.exp(-(tz - t - attack) / tau), tz);
    param.linearRampToValueAtTime(0, end);
  }

  // 音量の形: [[秒, 値], …] を直線でつなぐ。最後はかならず 0 にする
  function shape(param, t, points) {
    param.setValueAtTime(0, t);
    for (const p of points) param.linearRampToValueAtTime(p[1], t + p[0]);
  }

  // いまの値から v へ、dur 秒でなめらかに動かす（予約ずみの動きは取り消す）
  function glide(param, now, v, dur) {
    if (param.cancelAndHoldAtTime) param.cancelAndHoldAtTime(now);
    else {
      const cur = param.value;
      param.cancelScheduledValues(now);
      param.setValueAtTime(cur, now);
    }
    param.linearRampToValueAtTime(v, now + dur);
  }

  // ================================================================ 音楽の設定
  // 和音は「根音（root）からの半音の数」で書きます。
  // パッドに使う音は、長調・短調それぞれのペンタトニック（5音）と一部の長7度だけ。
  // この5音どうしには短2度（半音のぶつかり）も増4度（三全音）もできないので、
  // 和音が入れかわる途中で重なっても、にごりません。
  const MAJ = [0, 2, 4, 7, 9];
  const MIN = [0, 3, 5, 7, 10];

  const MUSIC = {
    // タイトル: ニ長調。ひろく、希望のある主題
    title: {
      root: 50, scale: MAJ, colour: [6], bar: 13, attack: 5, release: 6,
      chords: [[-12, 0, 7, 14, 16], [-15, -3, 4, 12, 19], [-12, 0, 7, 16, 23], [-17, -5, 2, 9, 14]],
      wave: 'sawtooth', detune: 6, cutoff: 980, sweep: 300, sweepRate: 0.045, level: 1, rev: 0.5,
      bell: { every: 4.2, lo: 69, hi: 93, decay: 1.5, level: 0.05, ratio: 2.0, bright: 0.22, wet: 0.9, echo: 0.35, motif: 0.25 }
    },
    // 惑星の一覧: タイトルと同じ調を、1オクターブ上で軽く
    browse: {
      root: 62, scale: MAJ, colour: [6], bar: 12, attack: 4.5, release: 5.5,
      chords: [[-12, 0, 7, 14], [-15, -3, 4, 12], [-17, -5, 2, 9]],
      wave: 'triangle', detune: 4, cutoff: 1500, sweep: 400, sweepRate: 0.05, level: 0.8, rev: 0.55,
      bell: { every: 5.5, lo: 74, hi: 98, decay: 1.3, level: 0.042, ratio: 2.0, bright: 0.18, wet: 1, echo: 0.4, motif: 0.15 }
    },
    // 水星: ホ長調。うすく、明るく、つめたい。音はまばら
    mercury: {
      root: 64, scale: MAJ, colour: [], bar: 16, attack: 6, release: 7,
      chords: [[0, 7, 14], [-5, 2, 14], [-7, 0, 7, 14]],
      wave: 'sine', detune: 3, cutoff: 2600, sweep: 500, sweepRate: 0.03, level: 0.7, rev: 0.7,
      bell: { every: 7.5, lo: 83, hi: 103, decay: 1.1, level: 0.04, ratio: 2.76, bright: 0.3, wet: 1.1, echo: 0.5, motif: 0 }
    },
    // 金星: ハ短調。音を厚く重ねた、あたたかくて少し不穏な響き
    venus: {
      root: 48, scale: MIN, colour: [], bar: 14, attack: 5.5, release: 6.5,
      chords: [[-12, 0, 7, 10, 15], [-14, -2, 5, 10, 15], [-19, -7, 0, 7, 15]],
      wave: 'sawtooth', detune: 9, cutoff: 640, sweep: 190, sweepRate: 0.06, level: 1.05, rev: 0.45,
      trem: { rate: 0.23, depth: 0.16 },
      bell: { every: 9, lo: 55, hi: 75, decay: 2.4, level: 0.05, ratio: 2.0, bright: 0.1, wet: 0.9, echo: 0.25, motif: 0 }
    },
    // 地球: ト長調。いちばん生き生きした、あたたかい長調
    earth: {
      root: 55, scale: MAJ, colour: [], bar: 10, attack: 4, release: 5,
      chords: [[-12, 0, 7, 14, 16], [-17, -5, 2, 9, 14], [-15, -3, 4, 12, 19], [-12, 0, 7, 16, 21]],
      wave: 'sawtooth', detune: 5, cutoff: 1050, sweep: 340, sweepRate: 0.07, level: 0.95, rev: 0.45,
      bell: { every: 3.1, lo: 67, hi: 91, decay: 1.3, level: 0.05, ratio: 2.0, bright: 0.2, wet: 0.8, echo: 0.35, motif: 0.4 }
    },
    // 火星: イ短調。3度のない空虚5度だけ。かわいて、さびしい
    mars: {
      root: 57, scale: MIN, colour: [], bar: 13, attack: 5, release: 6,
      chords: [[-12, 0, 7, 12], [-14, -2, 5, 10], [-12, 0, 7, 12], [-17, -5, 2, 7]],
      wave: 'triangle', detune: 4, cutoff: 1100, sweep: 250, sweepRate: 0.04, level: 0.9, rev: 0.22,
      bell: { every: 8, lo: 64, hi: 84, decay: 1.6, level: 0.045, ratio: 2.0, bright: 0.12, wet: 0.45, echo: 0.55, motif: 0 }
    },
    // 木星: ヘ長調。低く、巨大で、ゆっくりふくらむ
    jupiter: {
      root: 41, scale: MAJ, colour: [], bar: 22, attack: 9, release: 10,
      chords: [[-12, 0, 7, 14, 19], [-2, 5, 12, 17, 24], [-12, 0, 7, 14, 19], [-5, 2, 9, 14, 19]],
      wave: 'sawtooth', detune: 8, cutoff: 600, sweep: 240, sweepRate: 0.028, level: 1.1, rev: 0.6,
      trem: { rate: 0.05, depth: 0.25 },
      bell: { every: 11, lo: 48, hi: 67, decay: 3.2, level: 0.055, ratio: 2.4, bright: 0.12, wet: 1.1, echo: 0.3, motif: 0 }
    },
    // 土星: ロ長調。高い鐘がきらめく、ガラスのような響き
    saturn: {
      root: 59, scale: MAJ, colour: [6], bar: 12, attack: 5, release: 6,
      chords: [[0, 7, 14, 16], [-3, 4, 12, 16], [-5, 2, 9, 14]],
      wave: 'sine', detune: 5, cutoff: 3200, sweep: 600, sweepRate: 0.05, level: 0.75, rev: 0.7,
      trem: { rate: 4.6, depth: 0.07 },
      bell: { every: 2.3, lo: 83, hi: 107, decay: 0.9, level: 0.036, ratio: 2.76, bright: 0.35, wet: 1.2, echo: 0.6, motif: 0.3 }
    },
    // 天王星: ハ調。和音がまるごと全音ずつ上下に平行移動する、つめたく、宙にうく響き
    uranus: {
      root: 60, scale: [0, 2, 7, 9], colour: [], bar: 15, attack: 6, release: 7,
      chords: [[-12, 0, 7, 14], [-14, -2, 5, 12], [-12, 0, 7, 14], [-10, 2, 9, 16]],
      wave: 'triangle', detune: 7, cutoff: 1700, sweep: 500, sweepRate: 0.035, level: 0.7, rev: 0.85,
      bell: { every: 6.5, lo: 76, hi: 98, decay: 1.4, level: 0.038, ratio: 2.76, bright: 0.25, wet: 1.3, echo: 0.6, motif: 0 }
    },
    // 海王星: 変ロ短調。暗い青。深く、遠い
    neptune: {
      root: 46, scale: MIN, colour: [], bar: 18, attack: 7, release: 8,
      chords: [[-12, 0, 7, 15], [-14, -2, 5, 12, 15], [-7, 5, 10, 15]],
      wave: 'sawtooth', detune: 7, cutoff: 540, sweep: 160, sweepRate: 0.03, level: 1.1, rev: 0.8,
      bell: { every: 10, lo: 58, hi: 77, decay: 2.6, level: 0.034, ratio: 2.0, bright: 0.08, wet: 1.5, echo: 0.5, motif: 0 }
    }
  };

  // 場面ごとの混ぜぐあい（音楽・鐘・環境音）
  const MIX = {
    title: { music: 1, bells: true, amb: 0 },
    browse: { music: 0.9, bells: true, amb: 0 },
    detail: { music: 0.85, bells: true, amb: 0 },
    landing: { music: 0.3, bells: false, amb: 0.4 },
    surface: { music: 0.72, bells: true, amb: 1 }
  };

  // 地表の環境音。ノイズをフィルターに通した層を重ねる
  //   f: フィルターの種類  hz: 周波数  q: するどさ  g: 大きさ
  //   gust: 風の息づき（0=一定 … 1=大きくゆれる）  fast: ゆれの速さ
  //   event: ときどき鳴る音（rumble=遠い地鳴り, thunder=遠雷, life=生きものの気配）
  const AMBIENCE = {
    mercury: { layers: [{ f: 'highpass', hz: 5200, q: 0.5, g: 0.017, gust: 0.5, pan: -0.3 }, { f: 'bandpass', hz: 8200, q: 2, g: 0.012, gust: 0.7, pan: 0.4 }] },
    venus: { layers: [{ f: 'lowpass', hz: 230, q: 0.6, g: 0.024, gust: 0.45, pan: -0.2 }, { f: 'bandpass', hz: 430, q: 0.7, g: 0.017, gust: 0.7, pan: 0.3 }], event: 'rumble', gap: [14, 30] },
    earth: { layers: [{ f: 'bandpass', hz: 520, q: 0.5, g: 0.030, gust: 0.6, pan: -0.25 }, { f: 'highpass', hz: 3800, q: 0.5, g: 0.006, gust: 0.7, pan: 0.35 }], event: 'life', gap: [9, 22] },
    mars: { layers: [{ f: 'bandpass', hz: 780, q: 0.9, g: 0.034, gust: 0.85, pan: -0.3 }, { f: 'highpass', hz: 2600, q: 0.5, g: 0.008, gust: 0.9, pan: 0.3 }] },
    jupiter: { layers: [{ f: 'lowpass', hz: 150, q: 0.6, g: 0.026, gust: 0.4, pan: 0.2 }, { f: 'bandpass', hz: 310, q: 0.6, g: 0.018, gust: 0.7, pan: -0.3 }], event: 'thunder', gap: [12, 26] },
    saturn: { layers: [{ f: 'bandpass', hz: 1500, q: 1.4, g: 0.026, gust: 0.7, pan: -0.35 }, { f: 'highpass', hz: 6000, q: 0.5, g: 0.006, gust: 0.7, pan: 0.35 }] },
    uranus: { layers: [{ f: 'bandpass', hz: 1100, q: 2, g: 0.024, gust: 0.6, pan: 0.3 }, { f: 'bandpass', hz: 2400, q: 3, g: 0.012, gust: 0.8, pan: -0.3 }] },
    neptune: { layers: [{ f: 'bandpass', hz: 1900, q: 1.1, g: 0.022, gust: 0.8, fast: true, pan: -0.3 }, { f: 'highpass', hz: 4200, q: 0.5, g: 0.006, gust: 0.8, fast: true, pan: 0.3 }, { f: 'lowpass', hz: 180, q: 0.6, g: 0.015, gust: 0.3 }] }
  };

  // ================================================================ エンジン
  class Engine {
    constructor(ctx, opts) {
      opts = opts || {};
      this.ctx = ctx;
      this.rnd = rng(opts.seed == null ? Math.floor(Math.random() * 4294967296) : opts.seed);
      this.nodes = 0;          // いま生きているノードの数（増えつづけないことをテストで確かめる）
      this.voices = [];        // 鳴っている音 { until, nodes, sources, bed, kind }
      this.beds = [];          // 音楽の床（いま鳴っているものと、消えていく途中のもの）
      this.bed = null;
      this.layers = {};        // speed / sea / danger の、必要なときだけ作る層
      this.params = { wind: 0.35, sea: 0, danger: 0, speed: 0 };
      this.sceneName = null;
      this.planet = null;
      this.sceneKey = '';
      this.lastFired = {};
      this.falling = null;     // 鳴っている降下音
      this.build(opts);
    }

    get now() { return this.ctx.currentTime; }

    // ---------------------------------------------------------- ノードを作る
    keep(node) { this.nodes++; return node; }
    drop(list) {
      for (const n of list) {
        try { n.disconnect(); } catch (e) {}
        this.nodes--;
      }
    }
    gain(v) { const g = this.keep(this.ctx.createGain()); g.gain.value = v; return g; }
    osc(type, f) { const o = this.keep(this.ctx.createOscillator()); o.type = type; o.frequency.value = f; return o; }
    filt(type, f, q) {
      const b = this.keep(this.ctx.createBiquadFilter());
      b.type = type;
      b.frequency.value = Math.min(f, this.ctx.sampleRate * 0.45);
      b.Q.value = q == null ? 0.7 : q;
      return b;
    }
    noise() {
      const s = this.keep(this.ctx.createBufferSource());
      s.buffer = this.noiseBuf;
      s.loop = true;
      return s;
    }
    // ノイズはフィルターを通すと小さくなるので、通ったあとの大きさがそろうようにする係数
    even(type, f, q) {
      const nyq = this.ctx.sampleRate / 2;
      let bw = type === 'lowpass' ? f : type === 'highpass' ? Math.max(1000, Math.min(nyq, 14000) - f) : f / Math.max(0.3, q || 0.8) * 1.2;
      bw = Math.max(40, Math.min(nyq, bw));
      return 1 / (0.577 * Math.sqrt(bw / nyq));
    }

    // ---------------------------------------------------------- 回路の土台
    build(opts) {
      const ctx = this.ctx, sr = ctx.sampleRate;

      // 白色ノイズ（3秒ぶんをくり返し使う）
      const len = Math.floor(sr * 3);
      this.noiseBuf = ctx.createBuffer(1, len, sr);
      const d = this.noiseBuf.getChannelData(0);
      for (let i = 0; i < len; i++) d[i] = this.rnd() * 2 - 1;

      // 出口: まとめ → コンプレッサー → やわらかい天井 → ミュート → スピーカー
      this.out = this.gain(1);
      this.out.connect(ctx.destination);
      const ceiling = this.keep(ctx.createWaveShaper());
      const curve = new Float32Array(1025);
      for (let i = 0; i < 1025; i++) curve[i] = Math.tanh((i / 512 - 1) * 1.15) / Math.tanh(1.15) * 0.92;
      ceiling.curve = curve;
      ceiling.connect(this.out);
      const comp = this.keep(ctx.createDynamicsCompressor());
      comp.threshold.value = -16;
      comp.knee.value = 14;
      comp.ratio.value = 3;
      comp.attack.value = 0.012;
      comp.release.value = 0.3;
      this.trim = this.gain(0.8);
      comp.connect(this.trim);
      this.trim.connect(ceiling);
      this.pre = this.gain(1);
      this.pre.connect(comp);

      this.musicBus = this.gain(MUSIC_GAIN);
      this.musicBus.connect(this.pre);
      this.ambBus = this.gain(this.windGain());   // 'wind' で全体が強くなる
      this.ambBus.connect(this.pre);
      this.sfxBus = this.gain(1);
      this.sfxBus.connect(this.pre);

      // 残響（ひとつを全員で共有）。インパルス応答もここで作る
      this.revIn = this.gain(1);
      const rev = this.keep(ctx.createConvolver());
      rev.buffer = this.impulse(2.8);
      this.revOut = this.gain(opts.dry ? 0 : 0.55);
      this.revIn.connect(rev);
      rev.connect(this.revOut);
      this.revOut.connect(this.pre);

      // こだま（鐘の音にうっすら）
      this.echoIn = this.gain(1);
      const delay = this.keep(ctx.createDelay(1));
      delay.delayTime.value = 0.43;
      const damp = this.filt('lowpass', 2200, 0.5);
      const back = this.gain(0.33);
      this.echoOut = this.gain(opts.dry ? 0 : 0.5);
      const toRev = this.gain(0.3);
      this.echoIn.connect(delay);
      delay.connect(damp);
      damp.connect(back);
      back.connect(delay);
      delay.connect(this.echoOut);
      this.echoOut.connect(this.pre);
      delay.connect(toRev);
      toRev.connect(this.revIn);

      this.fixed = this.nodes; // 土台のノード数
    }

    // だんだん暗くなりながら消えていくノイズを、残響のインパルス応答にする
    impulse(seconds) {
      const ctx = this.ctx, sr = ctx.sampleRate, n = Math.floor(sr * seconds);
      const buf = ctx.createBuffer(2, n, sr);
      const fadeIn = sr * 0.012;
      for (let ch = 0; ch < 2; ch++) {
        const d = buf.getChannelData(ch);
        let lp = 0;
        for (let i = 0; i < n; i++) {
          const t = i / n;
          lp += (this.rnd() * 2 - 1 - lp) * (0.55 - 0.47 * t);
          d[i] = lp * Math.pow(1 - t, 2) * Math.exp(-3.4 * t) * (i < fadeIn ? i / fadeIn : 1);
        }
      }
      return buf;
    }

    windGain() { return 0.45 + 1.1 * this.params.wind; }

    mute(on) { glide(this.out.gain, this.now, on ? 0 : 1, on ? 0.12 : 0.4); }

    // ---------------------------------------------------------- 音の登録と片づけ
    // nodes: つないだノード全部  sources: start/stop するもの
    emit(nodes, sources, t0, end, kind, bed) {
      for (const s of sources) {
        if (s.buffer) s.start(t0, this.rnd() * 2.5);
        else s.start(t0);
        s.stop(end + 0.02);
      }
      const v = { until: end + 0.06, nodes, sources, bed: bed || null, kind: kind || 'sfx' };
      this.voices.push(v);
      return v;
    }

    sweep(now) {
      if (this.voices.length) {
        const live = [];
        for (const v of this.voices) {
          if (v.until < now) this.drop(v.nodes);
          else live.push(v);
        }
        this.voices = live;
      }
      for (let i = this.beds.length - 1; i >= 0; i--) {
        const bed = this.beds[i];
        if (bed.dead && bed.killAt < now) {
          this.killBed(bed, now);
          this.beds.splice(i, 1);
        }
      }
      for (const name in this.layers) {
        const L = this.layers[name];
        if (!L) continue;
        if (this.params[name] > 0.005) L.idle = null;
        else if (L.idle == null) L.idle = now;
        else if (now - L.idle > 3) {
          for (const s of L.sources) { try { s.stop(now); } catch (e) {} }
          this.drop(L.nodes);
          this.layers[name] = null;
        }
      }
    }

    // 出力先へつなぐ。o.pan: 左右  o.wet: 残響へ送る量  o.echo: こだまへ送る量
    route(node, o, nodes) {
      let last = node;
      if (o.pan && this.ctx.createStereoPanner) {
        const p = this.keep(this.ctx.createStereoPanner());
        p.pan.value = o.pan;
        last.connect(p);
        nodes.push(p);
        last = p;
      }
      last.connect(o.dest || this.sfxBus);
      if (o.wet) {
        const w = this.gain(o.wet);
        last.connect(w);
        w.connect(this.revIn);
        nodes.push(w);
      }
      if (o.echo) {
        const e = this.gain(o.echo);
        last.connect(e);
        e.connect(this.echoIn);
        nodes.push(e);
      }
    }

    // ---------------------------------------------------------- 音の部品
    // 音程のある音。o: { type, f, f2(行き先の高さ), glide, dur, peak, attack, tau または env, pan, wet, echo }
    tone(t, o) {
      const end = t + o.dur, nodes = [];
      const s = this.osc(o.type || 'sine', o.f);
      if (o.f2) {
        s.frequency.setValueAtTime(o.f, t);
        s.frequency.exponentialRampToValueAtTime(o.f2, t + (o.glide || o.dur));
      }
      const g = this.gain(0);
      if (o.env) shape(g.gain, t, o.env);
      else pluck(g.gain, t, o.peak, o.attack || 0.004, o.tau, end);
      s.connect(g);
      nodes.push(s, g);
      this.route(g, o, nodes);
      return this.emit(nodes, [s], t, end, o.kind, o.bed);
    }

    // ノイズの音。o: { f(フィルターの種類), hz, hz2, q, dur, peak, attack, tau または env, … }
    hiss(t, o) {
      const end = t + o.dur, nodes = [];
      const type = o.f || 'bandpass';
      const s = this.noise();
      const fl = this.filt(type, o.hz, o.q);
      if (o.hz2) {
        fl.frequency.setValueAtTime(Math.min(o.hz, this.ctx.sampleRate * 0.45), t);
        fl.frequency.exponentialRampToValueAtTime(Math.min(o.hz2, this.ctx.sampleRate * 0.45), t + (o.glide || o.dur));
      }
      const k = this.even(type, o.hz2 ? Math.sqrt(o.hz * o.hz2) : o.hz, o.q);
      const g = this.gain(0);
      if (o.env) shape(g.gain, t, o.env.map((p) => [p[0], p[1] * k]));
      else pluck(g.gain, t, o.peak * k, o.attack || 0.004, o.tau, end);
      s.connect(fl);
      fl.connect(g);
      nodes.push(s, fl, g);
      this.route(g, o, nodes);
      return this.emit(nodes, [s], t, end, o.kind, o.bed);
    }

    // 鐘・ガラスの音。基音と、少しずれた倍音を重ねる
    bell(t, midi, peak, b, o) {
      o = o || {};
      const f = hz(midi);
      const tau = b.decay * Math.min(1.7, Math.pow(660 / f, 0.35)); // 高い音ほど早く消える
      const end = t + tau * 5.5, nodes = [], sources = [];
      const g = this.gain(0);
      pluck(g.gain, t, peak, 0.006, tau, end);
      const parts = [[1, 1, 1]];
      if (f * b.ratio < 11000) parts.push([b.ratio, b.bright, 0.45]);
      if (f * 5.4 < 9000) parts.push([5.4, b.bright * 0.3, 0.2]);
      for (const p of parts) {
        const s = this.osc('sine', f * p[0]);
        const pg = this.gain(p[1]);
        if (p[2] < 1) pg.gain.setTargetAtTime(0, t, tau * p[2]); // 倍音は先に消える
        s.connect(pg);
        pg.connect(g);
        nodes.push(s, pg);
        sources.push(s);
      }
      nodes.push(g);
      this.route(g, o, nodes);
      return this.emit(nodes, sources, t, end, o.kind, o.bed);
    }

    // ---------------------------------------------------------- 音楽の床
    makeBed(id) {
      const m = MUSIC[id], now = this.now;
      const bed = {
        id, m, nodes: [], sources: [], dead: false, killAt: 0,
        chord: 0, nextChord: now + 0.03, pad: m.chords[0],
        bellsOn: true, nextBell: now + 2 + this.rnd() * m.bell.every, lastBell: null,
        amb: null, layers: null, nextEvent: Infinity, level: 0, ambLevel: 0
      };
      const mk = (n) => { bed.nodes.push(n); return n; };
      // 出口（そのまま・残響へ・こだまへ）。3つを同じ動きで上げ下げする
      bed.dry = mk(this.gain(0));
      bed.dry.connect(this.musicBus);
      bed.toRev = mk(this.gain(0));
      bed.toRev.connect(this.revIn);
      bed.toEcho = mk(this.gain(0));
      bed.toEcho.connect(this.echoIn);

      // パッド: 和音 → ローパス（ゆっくり開閉）→ 音量
      bed.padFilter = mk(this.filt('lowpass', m.cutoff, 0.6));
      const padGain = mk(this.gain(m.level * (m.trem ? 1 - m.trem.depth : 1)));
      const padWet = mk(this.gain(m.rev));
      bed.padFilter.connect(padGain);
      padGain.connect(bed.dry);
      padGain.connect(padWet);
      padWet.connect(bed.toRev);
      const lfo = mk(this.osc('sine', m.sweepRate));
      const lfoAmt = mk(this.gain(m.sweep));
      lfo.connect(lfoAmt);
      lfoAmt.connect(bed.padFilter.frequency);
      bed.sources.push(lfo);
      if (m.trem) {
        const tr = mk(this.osc('sine', m.trem.rate));
        const trAmt = mk(this.gain(m.level * m.trem.depth));
        tr.connect(trAmt);
        trAmt.connect(padGain.gain);
        bed.sources.push(tr);
      }

      // 鐘
      bed.bellBus = mk(this.gain(1));
      const bellWet = mk(this.gain(m.bell.wet));
      const bellEcho = mk(this.gain(m.bell.echo));
      bed.bellBus.connect(bed.dry);
      bed.bellBus.connect(bellWet);
      bellWet.connect(bed.toRev);
      bed.bellBus.connect(bellEcho);
      bellEcho.connect(bed.toEcho);

      for (const s of bed.sources) s.start(now);
      this.beds.push(bed);
      return bed;
    }

    bedLevel(bed, v, dur) {
      const now = this.now;
      bed.level = v;
      glide(bed.dry.gain, now, v, dur);
      glide(bed.toRev.gain, now, v, dur);
      glide(bed.toEcho.gain, now, v, dur);
    }

    // 環境音の層を作る（地表と降下のときだけ）
    makeAmbience(bed) {
      const cfg = AMBIENCE[bed.id];
      if (!cfg || bed.layers) return;
      const now = this.now;
      const mk = (n) => { bed.nodes.push(n); return n; };
      bed.amb = mk(this.gain(0));
      bed.amb.connect(this.ambBus);
      bed.layers = cfg.layers.map((c) => {
        const s = mk(this.noise());
        const fl = mk(this.filt(c.f, c.hz, c.q));
        const base = c.g * this.even(c.f, c.hz, c.q);
        const g = mk(this.gain(base * (1 - c.gust * 0.5)));
        s.connect(fl);
        fl.connect(g);
        if (c.pan && this.ctx.createStereoPanner) {
          const p = mk(this.keep(this.ctx.createStereoPanner()));
          p.pan.value = c.pan;
          g.connect(p);
          p.connect(bed.amb);
        } else g.connect(bed.amb);
        s.start(now, this.rnd() * 2.5);
        bed.sources.push(s);
        return { c, fl, g, base, next: now + this.rnd() * 2 };
      });
      bed.event = cfg.event || null;
      bed.gap = cfg.gap || null;
      bed.nextEvent = cfg.event ? now + cfg.gap[0] * (0.4 + 0.6 * this.rnd()) : Infinity;
    }

    killBed(bed, now) {
      const mine = [];
      this.voices = this.voices.filter((v) => (v.bed === bed ? (mine.push(v), false) : true));
      for (const v of mine) {
        for (const s of v.sources) { try { s.stop(now); } catch (e) {} }
        this.drop(v.nodes);
      }
      for (const s of bed.sources) { try { s.stop(now); } catch (e) {} }
      this.drop(bed.nodes);
    }

    // 和音をひとつ鳴らす。bar 秒のあいだ保ち、次の和音と重なりながら入れかわる
    playChord(bed, notes, t0) {
      const m = bed.m, t1 = t0 + m.bar, end = t1 + m.release;
      const attack = bed.chord === 0 ? Math.min(m.attack, 1.8) : m.attack; // 最初の和音だけは早めに立ちあげる
      const nodes = [], sources = [];
      const env = this.gain(0);
      env.gain.setValueAtTime(0, t0);
      env.gain.linearRampToValueAtTime(1, t0 + attack);
      env.gain.setValueAtTime(1, t1);
      env.gain.linearRampToValueAtTime(0, end);
      env.connect(bed.padFilter);
      nodes.push(env);
      const each = 0.11 / Math.sqrt(notes.length);
      for (const off of notes) {
        const midi = m.root + off, f = hz(midi);
        const tilt = Math.min(1.15, Math.pow(260 / f, 0.45)); // 高い音はひかえめに
        if (midi < 48) {
          // 低音はサイン波ひとつ（にごらせない）
          const s = this.osc('sine', f), g = this.gain(each * 0.8);
          s.connect(g);
          g.connect(env);
          nodes.push(s, g);
          sources.push(s);
        } else {
          // わずかに高さをずらした2本を重ねて、ゆらぎを出す
          const g = this.gain(each * tilt * (m.wave === 'sawtooth' ? 0.55 : m.wave === 'triangle' ? 0.95 : 1.05));
          for (const sign of [-1, 1]) {
            const s = this.osc(m.wave, f);
            s.detune.value = sign * m.detune * (0.8 + 0.4 * this.rnd());
            s.connect(g);
            nodes.push(s);
            sources.push(s);
          }
          g.connect(env);
          nodes.push(g);
        }
      }
      for (const s of sources) {
        s.start(t0);
        s.stop(end + 0.02);
      }
      this.voices.push({ until: end + 0.06, nodes, sources, bed, kind: 'pad' });
      bed.pad = notes;
    }

    // いまの和音とにごらない鐘の音をえらぶ（前の音の近くを好む）
    pickBell(bed) {
      const m = bed.m, b = m.bell, rootPc = ((m.root % 12) + 12) % 12, pool = [];
      for (let midi = b.lo; midi <= b.hi; midi++) {
        const deg = (((midi - rootPc) % 12) + 12) % 12;
        const inScale = m.scale.indexOf(deg) >= 0;
        const isColour = m.colour.indexOf(deg) >= 0;
        if (!inScale && !isColour) continue;
        let ok = true;
        if (!isColour) {
          for (const off of bed.pad) {
            const gap = (((midi - (m.root + off)) % 12) + 12) % 12;
            if (gap === 1 || gap === 6 || gap === 11) { ok = false; break; }
          }
        } else if (this.rnd() > 0.12 || midi < m.root + 18) ok = false; // 色づけの音は高いところで、たまにだけ
        if (ok) pool.push(midi);
      }
      if (!pool.length) return null;
      if (bed.lastBell == null) return pool[Math.floor(this.rnd() * pool.length)];
      const near = pool.filter((n) => n !== bed.lastBell && Math.abs(n - bed.lastBell) <= 7);
      const from = near.length && this.rnd() < 0.75 ? near : pool;
      return from[Math.floor(this.rnd() * from.length)];
    }

    playBell(bed, t) {
      const b = bed.m.bell;
      const count = this.rnd() < b.motif ? 2 + Math.floor(this.rnd() * 2) : 1; // たまに2〜3音のつながり
      for (let i = 0; i < count; i++) {
        const midi = this.pickBell(bed);
        if (midi == null) return;
        bed.lastBell = midi;
        this.bell(t + i * (0.32 + 0.12 * this.rnd()), midi, b.level * (0.6 + 0.4 * this.rnd()) * (i ? 0.8 : 1), b,
          { dest: bed.bellBus, pan: (this.rnd() - 0.5) * 0.9, bed, kind: 'bell' });
      }
    }

    // 風の息づき: 層の大きさとフィルターを、ゆっくり別の値へ
    gust(L, t) {
      const c = L.c, span = c.fast ? 0.7 + 1.5 * this.rnd() : 2 + 4 * this.rnd();
      L.g.gain.setTargetAtTime(L.base * (1 - c.gust * this.rnd()), t, span / 3);
      L.fl.frequency.setTargetAtTime(Math.min(c.hz * (0.8 + 0.45 * this.rnd()), this.ctx.sampleRate * 0.45), t, span / 2.5);
      L.next = t + span;
    }

    // ときどき鳴る環境の音
    ambientEvent(bed, t) {
      const o = { dest: bed.amb, bed, kind: 'amb' };
      if (bed.event === 'life') {
        // 生きものの気配: ごく小さな、高い2〜3声
        const n = 2 + Math.floor(this.rnd() * 2), f = 2500 + 900 * this.rnd(), pan = (this.rnd() - 0.5) * 1.4;
        for (let i = 0; i < n; i++) {
          this.tone(t + i * 0.13, Object.assign({ f: f * (1 + 0.04 * i), f2: f * (1.22 + 0.05 * i), dur: 0.11, env: [[0.02, 0.011], [0.07, 0.008], [0.11, 0]], pan, wet: 0.5 }, o));
        }
      } else this.rumble(t, bed.event === 'thunder' ? 0.3 * this.rnd() : 0, 0.75, o);
    }

    // 遠い地鳴り・遠雷。near: 0=遠い … 1=近く明るい
    rumble(t, near, level, o) {
      const dur = 1.6 + 0.9 * this.rnd() + 0.4 * near;
      const top = 90 + 260 * near, peak = (0.034 + 0.03 * near) * level;
      this.hiss(t, Object.assign({ f: 'lowpass', hz: top * 1.6, hz2: top * 0.55, q: 0.7, dur,
        env: [[0.06 + 0.25 * (1 - near), peak], [dur * 0.3, peak * 0.55], [dur * 0.45, peak * 0.8], [dur * 0.7, peak * 0.3], [dur, 0]],
        pan: (this.rnd() - 0.5) * 0.8, wet: 0.7 }, o));
      if (near > 0.3) {
        // 近いときだけ、頭にかわいた「ぱりっ」を少し
        this.hiss(t, Object.assign({ f: 'bandpass', hz: 1400, hz2: 500, q: 0.6, dur: 0.3, peak: 0.02 * near * level, attack: 0.004, tau: 0.06, wet: 0.5 }, o));
      }
    }

    // 少し先（horizon）までの音を予約する
    fillBed(bed, now, horizon) {
      const m = bed.m;
      for (let guard = 0; guard < 5000; guard++) {
        let what = 'chord', t = bed.nextChord;
        if (bed.bellsOn && bed.nextBell < t) { what = 'bell'; t = bed.nextBell; }
        if (bed.layers) {
          for (const L of bed.layers) if (L.next < t) { what = L; t = L.next; }
          if (bed.nextEvent < t) { what = 'event'; t = bed.nextEvent; }
        }
        if (t >= horizon) break;
        const at = Math.max(t, now + 0.02);
        if (what === 'chord') {
          this.playChord(bed, m.chords[bed.chord % m.chords.length], at);
          bed.chord++;
          bed.nextChord = at + m.bar;
        } else if (what === 'bell') {
          this.playBell(bed, at);
          bed.nextBell = at + m.bell.every * (0.45 + 1.1 * this.rnd());
        } else if (what === 'event') {
          if (bed.ambLevel > 0.5) this.ambientEvent(bed, at);
          bed.nextEvent = at + bed.gap[0] + (bed.gap[1] - bed.gap[0]) * this.rnd();
        } else this.gust(what, at);
      }
    }

    tick(until) {
      const now = this.now, horizon = until == null ? now + LOOKAHEAD : until;
      for (const bed of this.beds) if (!bed.dead) this.fillBed(bed, now, horizon);
      this.sweep(now);
    }

    // ---------------------------------------------------------- 場面
    scene(name, opts) {
      if (!MIX[name]) return;
      const planet = (opts && opts.planet) || null;
      const key = name + ':' + (planet || '');
      if (key === this.sceneKey) return;
      this.sceneKey = key;
      this.sceneName = name;
      this.planet = planet;
      const now = this.now, mix = MIX[name];
      const id = name === 'title' ? 'title' : name === 'browse' ? 'browse' : MUSIC[planet] ? planet : 'browse';

      if (!this.bed || this.bed.id !== id) {
        if (this.bed) {
          // 前の床は2秒かけて消し、消えきったら片づける
          const old = this.bed;
          this.bedLevel(old, 0, 2);
          if (old.amb) glide(old.amb.gain, now, 0, 1.6);
          old.dead = true;
          old.killAt = now + 2.2;
        }
        this.bed = this.makeBed(id);
      }
      const bed = this.bed;
      this.bedLevel(bed, mix.music, bed.level ? 1.6 : 2.4);
      if (mix.bells && !bed.bellsOn) bed.nextBell = now + 1 + this.rnd() * bed.m.bell.every;
      bed.bellsOn = mix.bells;
      glide(bed.bellBus.gain, now, mix.bells ? 1 : 0, 1.2);
      if (mix.amb > 0) this.makeAmbience(bed);
      if (bed.amb) glide(bed.amb.gain, now, mix.amb, mix.amb > bed.ambLevel ? 2.2 : 1.5);
      bed.ambLevel = mix.amb;

      if (name !== 'landing') this.stopFalling(0.35);
      if (name !== 'surface') for (const p of ['sea', 'danger', 'speed']) this.set(p, 0);
      this.tick();
    }

    // ---------------------------------------------------------- つまみ
    set(param, value) {
      if (!(param in this.params)) return;
      const v = clamp01(value), now = this.now;
      this.params[param] = v;
      if (param === 'wind') {
        this.ambBus.gain.setTargetAtTime(this.windGain(), now, 0.5);
        return;
      }
      let L = this.layers[param];
      if (!L) {
        if (v <= 0.005 || this.sceneName !== 'surface') return;
        L = this.layers[param] = this['make_' + param](now);
      }
      L.update(v, now);
    }

    // 動いているときの風切り音
    make_speed(now) {
      const s = this.noise(), fl = this.filt('bandpass', 600, 0.6), g = this.gain(0);
      const k = this.even('bandpass', 900, 0.6);
      s.connect(fl);
      fl.connect(g);
      g.connect(this.ambBus);
      s.start(now, this.rnd() * 2.5);
      return { nodes: [s, fl, g], sources: [s], idle: null, update: (v, t) => {
        g.gain.setTargetAtTime(v * v * 0.014 * k, t, 0.25);
        fl.frequency.setTargetAtTime(500 + 1400 * v, t, 0.3);
      } };
    }

    // 波の音: 低いうねりと、くだける白い音。2つの遅い波で寄せ引きをつくる
    make_sea(now) {
      const nodes = [], sources = [];
      const mk = (n) => { nodes.push(n); return n; };
      const out = mk(this.gain(0));
      out.connect(this.ambBus);
      const swell = mk(this.gain(0.55));   // 寄せ引き（0.55 を中心に ±0.45）
      swell.connect(out);
      for (const rate of [0.11, 0.173]) {
        const l = mk(this.osc('sine', rate)), a = mk(this.gain(rate < 0.15 ? 0.3 : 0.15));
        l.connect(a);
        a.connect(swell.gain);
        sources.push(l);
      }
      const body = mk(this.noise()), lp = mk(this.filt('lowpass', 750, 0.5)), hp = mk(this.filt('highpass', 130, 0.5));
      const bodyG = mk(this.gain(0.045 * this.even('lowpass', 750)));
      body.connect(lp);
      lp.connect(hp);
      hp.connect(bodyG);
      bodyG.connect(swell);
      const foam = mk(this.noise()), fhp = mk(this.filt('highpass', 2800, 0.5));
      const foamG = mk(this.gain(0.009 * this.even('highpass', 2800)));
      foam.connect(fhp);
      fhp.connect(foamG);
      foamG.connect(swell);
      sources.push(body, foam);
      for (const s of sources) {
        if (s.buffer) s.start(now, this.rnd() * 2.5);
        else s.start(now);
      }
      return { nodes, sources, idle: null, update: (v, t) => out.gain.setTargetAtTime(v, t, 0.5) };
    }

    // 追われているときの緊張: 低い鼓動と、ごくうすい半音のきしみ（ここだけは、わざとにごらせる）
    make_danger(now) {
      const nodes = [], sources = [];
      const mk = (n) => { nodes.push(n); return n; };
      const out = mk(this.gain(0));
      out.connect(this.sfxBus);
      const wet = mk(this.gain(0.4));
      out.connect(wet);
      wet.connect(this.revIn);
      const pulse = mk(this.gain(0.5));
      pulse.connect(out);
      const beat = mk(this.osc('sine', 1.7)), beatAmt = mk(this.gain(0.5));
      beat.connect(beatAmt);
      beatAmt.connect(pulse.gain);
      sources.push(beat);
      for (const p of [[55, 0.045], [110, 0.05], [165, 0.022], [220, 0.01]]) {
        const s = mk(this.osc('sine', p[0])), g = mk(this.gain(p[1]));
        s.connect(g);
        g.connect(pulse);
        sources.push(s);
      }
      const creak = mk(this.gain(0.5));
      creak.connect(out);
      const slow = mk(this.osc('sine', 0.31)), slowAmt = mk(this.gain(0.5));
      slow.connect(slowAmt);
      slowAmt.connect(creak.gain);
      sources.push(slow);
      for (const f of [1244.5, 1318.5]) {
        const s = mk(this.osc('sine', f)), g = mk(this.gain(0.007));
        s.connect(g);
        g.connect(creak);
        sources.push(s);
      }
      for (const s of sources) s.start(now);
      return { nodes, sources, idle: null, update: (v, t) => out.gain.setTargetAtTime(v, t, 0.35) };
    }

    // ---------------------------------------------------------- 効果音
    // いまの音楽の調に合わせた音の高さ。i: 音階の何番目か（5で1オクターブ上）
    note(i, baseMidi) {
      const m = this.bed ? this.bed.m : MUSIC.title;
      let root = m.root, scale = m.scale;
      if (scale === MIN) { root += 3; scale = MAJ; } // 短調のときは、同じ5音でできる長調（平行調）で明るく
      if (scale.length < 5) scale = MAJ;
      let base = baseMidi + ((((root - baseMidi) % 12) + 12) % 12);
      return base + scale[((i % 5) + 5) % 5] + 12 * Math.floor(i / 5);
    }

    stopFalling(fade) {
      const f = this.falling;
      if (!f) return;
      this.falling = null;
      const now = this.now;
      if (f.voice.until < now) return;
      glide(f.out.gain, now, 0, fade);
      for (const s of f.voice.sources) { try { s.stop(now + fade + 0.03); } catch (e) {} }
      f.voice.until = now + fade + 0.08;
    }

    sfx(name, opts) {
      const fn = SFX[name];
      if (!fn) return;
      opts = opts || {};
      const now = this.now, id = name + (opts.surface || '');
      if (this.lastFired[id] != null && now - this.lastFired[id] < 0.03) return; // 同じ音の連打はまとめる
      const busy = this.voices.reduce((n, v) => n + (v.kind === 'sfx' ? 1 : 0), 0);
      if (busy > 40 || (busy > 24 && QUIET[name])) return;                        // 同時に鳴らしすぎない
      this.lastFired[id] = now;
      fn.call(this, now + 0.005, opts);
    }
  }

  // 混みあってきたら省いてよい、小さな音
  const QUIET = { step: 1, hover: 1, sparkle: 1 };

  const BELL = { decay: 0.5, ratio: 2.0, bright: 0.25 };
  const GLASS = { decay: 0.32, ratio: 2.76, bright: 0.4 };

  // 効果音の一覧。this は Engine、t は鳴らしはじめる時刻
  const SFX = {
    // ボタン
    tap(t) {
      this.tone(t, { f: 1320, f2: 1180, dur: 0.14, peak: 0.125, attack: 0.003, tau: 0.03 });
      this.hiss(t, { f: 'highpass', hz: 4200, dur: 0.04, peak: 0.02, attack: 0.002, tau: 0.008 });
    },
    hover(t) {
      this.tone(t, { f: 1760, dur: 0.09, peak: 0.03, attack: 0.006, tau: 0.02 });
    },
    // 惑星をえらぶ・決定
    select(t) {
      this.bell(t, this.note(2, 76), 0.085, BELL, { wet: 0.5 });
      this.bell(t + 0.075, this.note(4, 76), 0.095, BELL, { wet: 0.6, echo: 0.2 });
    },
    back(t) {
      this.bell(t, this.note(4, 74), 0.06, BELL, { wet: 0.4 });
      this.bell(t + 0.075, this.note(2, 74), 0.065, BELL, { wet: 0.5 });
    },
    // パネルが開く・閉じる
    open(t) {
      this.hiss(t, { hz: 600, hz2: 2600, q: 0.8, dur: 0.26, env: [[0.09, 0.03], [0.26, 0]], wet: 0.3 });
      this.tone(t, { f: 660, f2: 990, dur: 0.2, peak: 0.03, attack: 0.02, tau: 0.05 });
    },
    close(t) {
      this.hiss(t, { hz: 2400, hz2: 600, q: 0.8, dur: 0.24, env: [[0.05, 0.026], [0.24, 0]], wet: 0.3 });
      this.tone(t, { f: 990, f2: 660, dur: 0.2, peak: 0.026, attack: 0.02, tau: 0.05 });
    },
    // 画面をとびこえる
    warp(t) {
      this.hiss(t, { hz: 220, hz2: 4200, q: 0.9, dur: 0.95, glide: 0.75, env: [[0.5, 0.018], [0.74, 0.04], [0.95, 0]], wet: 0.5 });
      this.hiss(t, { f: 'lowpass', hz: 160, hz2: 420, dur: 0.9, env: [[0.55, 0.024], [0.9, 0]] });
      this.tone(t, { f: 70, f2: 190, dur: 0.9, glide: 0.75, env: [[0.5, 0.04], [0.75, 0.06], [0.9, 0]] });
      this.bell(t + 0.72, this.note(5, 81), 0.05, GLASS, { wet: 1, echo: 0.4 });
    },
    // 降下。大気があれば突入のごう音、なければ噴射の音
    descend(t, o) {
      this.stopFalling(0.2);
      const D = Math.max(1, Math.min(20, Number(o.duration) || 4)), air = o.air !== false;
      const out = this.gain(1);
      out.connect(this.sfxBus);
      const wet = this.gain(0.25);
      out.connect(wet);
      wet.connect(this.revIn);
      const nodes = [out, wet], sources = [];
      const layer = (type, hz0, hz1, q, env) => {
        const s = this.noise(), fl = this.filt(type, hz0, q), g = this.gain(0);
        fl.frequency.setValueAtTime(hz0, t);
        fl.frequency.exponentialRampToValueAtTime(hz1, t + D);
        shape(g.gain, t, env.map((p) => [p[0], p[1] * this.even(type, Math.sqrt(hz0 * hz1), q)]));
        s.connect(fl);
        fl.connect(g);
        g.connect(out);
        nodes.push(s, fl, g);
        sources.push(s);
        return g;
      };
      const end = D + 0.3;
      if (air) {
        layer('lowpass', 90, 280, 0.6, [[D * 0.5, 0.015], [D * 0.9, 0.05], [D, 0.055], [end, 0]]);
        const roar = layer('bandpass', 300, 950, 0.5, [[D * 0.5, 0.006], [D * 0.9, 0.028], [D, 0.03], [end, 0]]);
        layer('highpass', 3200, 2400, 0.5, [[D * 0.6, 0.001], [D, 0.007], [end, 0]]);
        // 機体のゆれ（ごう音をこまかく震わせる）
        const shake = this.osc('sine', 11), amt = this.gain(0);
        shape(amt.gain, t, [[D, 0.008 * this.even('bandpass', 530, 0.5)], [end, 0]]);
        shake.connect(amt);
        amt.connect(roar.gain);
        nodes.push(shake, amt);
        sources.push(shake);
      } else {
        layer('bandpass', 1700, 2100, 0.8, [[0.4, 0.015], [D, 0.026], [end, 0]]);
        layer('lowpass', 200, 260, 0.6, [[0.5, 0.022], [D, 0.038], [end, 0]]);
        const eng = this.osc('triangle', 72), g = this.gain(0);
        shape(g.gain, t, [[0.5, 0.03], [D, 0.045], [end, 0]]);
        eng.connect(g);
        g.connect(out);
        nodes.push(eng, g);
        sources.push(eng);
      }
      const voice = this.emit(nodes, sources, t, t + end, 'sfx');
      this.falling = { out, voice };
    },
    // 着地: やわらかく深い「どん」と、舞いあがる砂
    touchdown(t) {
      this.stopFalling(0.15);
      this.tone(t, { f: 92, f2: 40, glide: 0.2, dur: 0.75, peak: 0.34, attack: 0.006, tau: 0.13 });
      this.tone(t, { type: 'triangle', f: 184, f2: 78, glide: 0.18, dur: 0.4, peak: 0.1, attack: 0.005, tau: 0.07 });
      this.hiss(t + 0.01, { f: 'lowpass', hz: 1100, hz2: 320, dur: 0.9, peak: 0.05, attack: 0.03, tau: 0.2, wet: 0.5 });
    },
    // 足音（毎回すこしずつ変える）
    step(t, o) {
      const r = this.rnd, v = 0.75 + 0.5 * r(), p = 0.85 + 0.3 * r(), pan = (r() - 0.5) * 0.3;
      switch (o.surface) {
        case 'sand':
          this.hiss(t, { f: 'lowpass', hz: 1500 * p, dur: 0.16, peak: 0.022 * v, attack: 0.008, tau: 0.03, pan });
          break;
        case 'grass':
          this.hiss(t, { hz: 3200 * p, q: 0.7, dur: 0.17, peak: 0.028 * v, attack: 0.012, tau: 0.032, pan });
          break;
        case 'water':
          this.hiss(t, { hz: 950 * p, hz2: 480 * p, q: 2, dur: 0.24, peak: 0.02 * v, attack: 0.012, tau: 0.05, pan });
          this.tone(t + 0.02, { f: 480 * p, f2: 860 * p, dur: 0.09, peak: 0.011 * v, attack: 0.008, tau: 0.02, pan });
          break;
        case 'cloud':
          this.hiss(t, { hz: 620 * p, q: 0.5, dur: 0.3, peak: 0.014 * v, attack: 0.035, tau: 0.06, pan });
          break;
        case 'ice':
          this.hiss(t, { f: 'highpass', hz: 4600 * p, dur: 0.1, peak: 0.024 * v, attack: 0.003, tau: 0.018, pan });
          this.tone(t, { f: 2500 * p, dur: 0.08, peak: 0.013 * v, attack: 0.003, tau: 0.015, pan });
          break;
        default: // rock
          this.hiss(t, { hz: 1900 * p, q: 1.2, dur: 0.12, peak: 0.028 * v, attack: 0.004, tau: 0.02, pan });
          this.tone(t, { f: 150 * p, f2: 90 * p, dur: 0.1, peak: 0.028 * v, attack: 0.004, tau: 0.02, pan });
      }
    },
    // アイテムを拾う: のぼっていくガラスの分散和音（1個目・2個目・3個目で高くなる）
    pickup(t, o) {
      const i = Math.max(0, Math.min(2, o.index | 0));
      [0, 1, 2, 4].forEach((d, k) => {
        this.bell(t + k * 0.07, this.note(i + d, 79), 0.06 + 0.012 * k, GLASS, { wet: 0.7, echo: k === 3 ? 0.35 : 0, pan: (k - 1.5) * 0.15 });
      });
    },
    // ごく小さなきらめき
    sparkle(t) {
      const r = this.rnd;
      this.bell(t, this.note(Math.floor(r() * 5) + 5, 88), 0.013 + 0.009 * r(), { decay: 0.14, ratio: 2.76, bright: 0.3 }, { wet: 0.8, pan: (r() - 0.5) * 1.2 });
    },
    // 地形の発見: あたたかい2音のチャイムと、うすいきらめき
    discover(t) {
      const warm = { decay: 0.95, ratio: 2.0, bright: 0.16 };
      const a = this.note(0, 69), b = this.note(3, 69);
      this.bell(t, a, 0.1, warm, { wet: 0.8, pan: -0.15 });
      this.tone(t, { type: 'triangle', f: hz(a - 12), dur: 1.4, env: [[0.03, 0.035], [0.5, 0.02], [1.4, 0]], wet: 0.5 });
      this.bell(t + 0.19, b, 0.11, warm, { wet: 0.9, echo: 0.3, pan: 0.15 });
      this.tone(t + 0.19, { type: 'triangle', f: hz(b - 12), dur: 1.5, env: [[0.03, 0.035], [0.6, 0.02], [1.5, 0]], wet: 0.5 });
      this.bell(t + 0.42, this.note(5, 81), 0.022, GLASS, { wet: 1.2, pan: 0.4 });
      this.bell(t + 0.55, this.note(7, 81), 0.016, GLASS, { wet: 1.2, pan: -0.4 });
    },
    // 宇宙人のあいさつ: 母音のような、みじかい3声
    talk(t) {
      const r = this.rnd, base = 230 + 110 * r(), nodes = [], end = 0.42;
      const s = this.osc('sawtooth', base);
      const f1 = this.filt('bandpass', 650, 4), f2 = this.filt('bandpass', 1500, 6), g = this.gain(0);
      const shapes = [[1, 1.22, 700, 1300], [1.18, 1.05, 420, 2100], [1.3, 1.5, 560, 1700]];
      const pts = [];
      shapes.forEach((v, i) => {
        const at = i * 0.12;
        s.frequency.setValueAtTime(base * v[0], t + at);
        s.frequency.linearRampToValueAtTime(base * v[1], t + at + 0.08);
        f1.frequency.setValueAtTime(v[2], t + at);
        f2.frequency.setValueAtTime(v[3], t + at);
        pts.push([at + 0.001, 0], [at + 0.02, 0.2], [at + 0.07, 0.15], [at + 0.105, 0]);
      });
      pts.push([end, 0]);
      shape(g.gain, t, pts);
      s.connect(f1);
      s.connect(f2);
      f1.connect(g);
      f2.connect(g);
      nodes.push(s, f1, f2, g);
      this.route(g, { wet: 0.35, pan: (r() - 0.5) * 0.4 }, nodes);
      this.emit(nodes, [s], t, t + end, 'sfx');
    },
    // 敵に見つかった: みじかい緊張（半音でぶつけた2音と、低い一打）
    alert(t) {
      this.tone(t, { type: 'triangle', f: 587.3, dur: 0.34, peak: 0.09, attack: 0.004, tau: 0.07, wet: 0.5, pan: -0.2 });
      this.tone(t, { type: 'triangle', f: 622.3, dur: 0.34, peak: 0.082, attack: 0.004, tau: 0.07, wet: 0.5, pan: 0.2 });
      this.tone(t + 0.09, { type: 'triangle', f: 880, dur: 0.3, peak: 0.065, attack: 0.004, tau: 0.06, wet: 0.6 });
      this.tone(t, { f: 115, f2: 78, dur: 0.3, peak: 0.18, attack: 0.005, tau: 0.06 });
    },
    // ぶつかった: にぶい衝撃と、沈みこむ低音。音楽もいっしゅん引っこめる
    hit(t) {
      this.tone(t, { f: 125, f2: 46, glide: 0.2, dur: 0.5, peak: 0.3, attack: 0.004, tau: 0.09 });
      this.hiss(t, { f: 'lowpass', hz: 520, dur: 0.25, peak: 0.07, attack: 0.003, tau: 0.04 });
      this.tone(t + 0.02, { type: 'triangle', f: 230, f2: 72, glide: 0.34, dur: 0.5, peak: 0.07, attack: 0.01, tau: 0.12, wet: 0.3 });
      const g = this.musicBus.gain;
      glide(g, this.now, MUSIC_GAIN * 0.5, 0.045);
      g.linearRampToValueAtTime(MUSIC_GAIN, t + 0.75);
    },
    // 着陸地点にもどる
    respawn(t) {
      this.hiss(t, { hz: 420, hz2: 3000, q: 1, dur: 0.7, env: [[0.45, 0.03], [0.7, 0]], wet: 0.6 });
      [0, 3, 5].forEach((d, k) => this.bell(t + 0.25 + k * 0.11, this.note(d, 72), 0.05, BELL, { wet: 0.8, pan: (k - 1) * 0.25 }));
    },
    // 装備をもらった: 2秒ほどの、やさしいファンファーレ
    gift(t) {
      const warm = { decay: 0.7, ratio: 2.0, bright: 0.2 };
      [0, 2, 3, 5, 7].forEach((d, k) => {
        this.bell(t + k * 0.11, this.note(d, 67), 0.07 + 0.008 * k, warm, { wet: 0.7, pan: (k - 2) * 0.16 });
      });
      // しめくくりの和音（根音・5度・オクターブ・3度）をふくらませる
      const at = t + 0.6;
      [[0, 55, 0.05], [3, 55, 0.04], [5, 55, 0.04], [7, 55, 0.03]].forEach((n) => {
        const f = hz(this.note(n[0], n[1]));
        this.tone(at, { type: 'triangle', f, dur: 1.7, env: [[0.25, n[2]], [0.8, n[2] * 0.8], [1.7, 0]], wet: 0.8 });
      });
      this.bell(at, this.note(10, 67), 0.06, { decay: 1.1, ratio: 2.0, bright: 0.25 }, { wet: 1, echo: 0.4 });
      this.bell(at + 0.16, this.note(12, 67), 0.03, GLASS, { wet: 1.2, pan: 0.4 });
      this.bell(at + 0.3, this.note(13, 67), 0.024, GLASS, { wet: 1.2, pan: -0.4 });
    },
    // 装備をつけかえる
    equip(t) {
      this.hiss(t, { hz: 2500, q: 1.5, dur: 0.06, peak: 0.05, attack: 0.002, tau: 0.01 });
      this.bell(t + 0.03, this.note(2, 72), 0.085, { decay: 0.25, ratio: 2.0, bright: 0.2 }, { wet: 0.3 });
    },
    // セーブした
    save(t) {
      this.bell(t, this.note(3, 72), 0.045, BELL, { wet: 0.4 });
      this.bell(t + 0.1, this.note(5, 72), 0.05, BELL, { wet: 0.5 });
    },
    // できない操作: ブザーではなく、やわらかい2回の「とん」
    deny(t) {
      this.tone(t, { type: 'triangle', f: 175, f2: 150, dur: 0.14, peak: 0.1, attack: 0.006, tau: 0.03 });
      this.tone(t + 0.1, { type: 'triangle', f: 150, f2: 128, dur: 0.16, peak: 0.1, attack: 0.006, tau: 0.035 });
    },
    // 遠雷。near: 0=遠い … 1=近い
    thunder(t, o) {
      this.rumble(t, clamp01(o.near), 1, {});
    }
  };

  // ================================================================ 窓口
  const KEY = 'wakusei-zukan-sound';
  let ctx = null, engine = null, timer = null, gesture = false, hooked = false;
  let muted = false;
  const wanted = { scene: null, opts: null, params: {} };
  try { muted = window.localStorage.getItem(KEY) === 'off'; } catch (e) {}

  // 何があっても例外を外に出さない
  const safe = (fn) => function () {
    try { return fn.apply(null, arguments); } catch (e) { return undefined; }
  };

  function running() { return !!ctx && ctx.state === 'running'; }

  // 止まっている AudioContext を起こす（iOS は操作の中でしか起きない）
  function wake() {
    if (!ctx || muted || ctx.state === 'running' || ctx.state === 'closed') return;
    if (typeof document !== 'undefined' && document.hidden) return;
    try {
      const p = ctx.resume();
      if (p && p.catch) p.catch(() => {});
    } catch (e) {}
  }

  function applyWanted() {
    if (!engine || muted) return;
    for (const p in wanted.params) engine.set(p, wanted.params[p]);
    if (wanted.scene) engine.scene(wanted.scene, wanted.opts);
  }

  function ensure() {
    if (engine || muted || !gesture) return;
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    try { ctx = new AC({ latencyHint: 'interactive' }); } catch (e) { ctx = new AC(); }
    engine = new Engine(ctx);
    applyWanted();
    timer = setInterval(safe(() => { if (running() && !muted) engine.tick(); }), 200);
    if (ctx.addEventListener) ctx.addEventListener('statechange', safe(() => { if (running()) applyWanted(); }));
    if (!hooked) {
      hooked = true;
      // 画面がかくれたら止め、もどったら起こす。割りこみ（電話など）のあとは次の操作で起こす
      document.addEventListener('visibilitychange', safe(() => {
        if (!ctx) return;
        if (document.hidden) { if (ctx.state === 'running') ctx.suspend(); } else wake();
      }));
      window.addEventListener('pageshow', safe(wake));
      for (const type of ['touchend', 'click', 'keydown']) window.addEventListener(type, safe(wake), true);
    }
  }

  const api = {
    unlock: safe(() => {
      gesture = true;
      ensure();
      wake();
    }),
    setMuted: safe((v) => {
      muted = !!v;
      try { window.localStorage.setItem(KEY, muted ? 'off' : 'on'); } catch (e) {}
      if (muted) {
        if (engine) {
          engine.mute(true);
          setTimeout(safe(() => { if (muted && running()) ctx.suspend(); }), 350);
        }
      } else {
        ensure();
        if (engine) {
          wake();
          engine.mute(false);
          if (running()) applyWanted();
        }
      }
    }),
    isMuted: () => muted,
    scene: safe((name, opts) => {
      if (!MIX[name]) return;
      wanted.scene = name;
      wanted.opts = opts ? { planet: opts.planet } : null;
      if (name !== 'surface') for (const p of ['sea', 'danger', 'speed']) if (p in wanted.params) wanted.params[p] = 0;
      if (engine && !muted && running()) engine.scene(name, wanted.opts);
    }),
    set: safe((param, value) => {
      wanted.params[param] = clamp01(value);
      if (engine && !muted && running()) engine.set(param, value);
    }),
    sfx: safe((name, opts) => {
      if (engine && !muted && running()) engine.sfx(name, opts);
    }),
    state: () => ({
      unlocked: gesture, muted, running: running(),
      scene: wanted.scene, planet: (wanted.opts && wanted.opts.planet) || null
    }),
    // ---- 以下はテスト用 ----
    _tap: () => (engine ? { ctx, engine, node: engine.out } : null),
    _engine: (context, opts) => new Engine(context, opts),
    _music: MUSIC,
    _sfx: Object.keys(SFX)
  };

  window.PlanetAudio = api;
})();
