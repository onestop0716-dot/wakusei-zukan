/* 惑星図鑑 — 小さな描画ランタイム
 *
 * index.html の <script type="text/x-template" id="app-template"> に書かれた
 * テンプレートを読み、game.js の Component クラスが renderVals() で返す値を
 * 流しこんで画面を作ります。外部ライブラリは使いません。
 *
 * テンプレートの書き方
 *   {{ a.b }}                       値の埋めこみ（点つなぎの参照だけ。式は書けません）
 *   <sc-if value="{{ cond }}">      cond が真のときだけ中身を出す
 *   <sc-for list="{{ xs }}" as="x"> xs の要素ごとにくり返す（{{ $index }} も使える）
 *   onClick="{{ fn }}"              イベント。値は renderVals() が返す関数
 *   ref="{{ fn }}"                  要素ができたとき fn(el)、消えたとき fn(null)
 *   key="{{ id }}"                  値が変わったら要素を作り直す
 */
(function () {
  'use strict';

  // ---------------------------------------------------------------- 構文解析
  const VOID = new Set(['br', 'hr', 'img', 'input', 'meta', 'link', 'area', 'base', 'col', 'embed', 'source', 'track', 'wbr']);
  const SVG_NS = 'http://www.w3.org/2000/svg';
  // React と同じ名前で書かれたイベントのうち、DOM と名前がちがうもの
  const EVENT_NAMES = { blur: 'focusout', focus: 'focusin', doubleclick: 'dblclick' };
  let nextId = 0;

  function decode(text) {
    if (text.indexOf('&') < 0) return text;
    const box = document.createElement('textarea');
    box.innerHTML = text;
    return box.value;
  }

  // "a {{ x.y }} b" → ['a ', { path: ['x', 'y'] }, ' b']
  function parts(text) {
    const out = [];
    const re = /\{\{\s*([^}]*?)\s*\}\}/g;
    let last = 0, m;
    while ((m = re.exec(text))) {
      if (m.index > last) out.push(decode(text.slice(last, m.index)));
      out.push({ path: m[1].split('.') });
      last = re.lastIndex;
    }
    if (last < text.length) out.push(decode(text.slice(last)));
    return out;
  }

  // 改行をふくむ空白は、JSX と同じように取りのぞく
  function tidy(text) {
    const lines = text.split('\n');
    if (lines.length === 1) return text;
    return lines
      .map((line, i) => {
        if (i > 0) line = line.replace(/^[ \t]+/, '');
        if (i < lines.length - 1) line = line.replace(/[ \t]+$/, '');
        return line;
      })
      .filter((line) => line)
      .join(' ');
  }

  function parse(src) {
    const root = { tag: '#root', attrs: [], children: [] };
    const stack = [root];
    const re = /<!--[\s\S]*?-->|<\/([a-zA-Z][\w-]*)\s*>|<([a-zA-Z][\w-]*)((?:\s+[^\s"=<>\/]+(?:\s*=\s*"[^"]*")?)*)\s*(\/?)>/g;
    let last = 0, m;
    const text = (raw) => {
      const t = tidy(raw);
      if (t) stack[stack.length - 1].children.push({ id: nextId++, text: parts(t) });
    };
    while ((m = re.exec(src))) {
      if (m.index > last) text(src.slice(last, m.index));
      last = re.lastIndex;
      if (m[1]) {
        if (stack.length > 1 && stack[stack.length - 1].tag === m[1]) stack.pop();
        else throw new Error('テンプレートの閉じタグが合いません: </' + m[1] + '>');
      } else if (m[2]) {
        const node = { id: nextId++, tag: m[2], attrs: [], children: [] };
        const attrRe = /([^\s"=<>\/]+)(?:\s*=\s*"([^"]*)")?/g;
        let a;
        while ((a = attrRe.exec(m[3]))) {
          if (a[1].indexOf('hint-') === 0) continue; // デザインツール用の目印
          node.attrs.push({ name: a[1], parts: a[2] === undefined ? [''] : parts(a[2]) });
        }
        stack[stack.length - 1].children.push(node);
        if (!m[4] && !VOID.has(m[2])) stack.push(node);
      }
    }
    if (last < src.length) text(src.slice(last));
    if (stack.length !== 1) throw new Error('テンプレートに閉じていないタグがあります: <' + stack[stack.length - 1].tag + '>');
    return root.children;
  }

  // ---------------------------------------------------------------- 値の参照
  const LITERALS = { true: true, false: false, null: null, undefined: undefined };

  function lookup(path, scope) {
    const head = path[0];
    if (path.length === 1) {
      if (head in LITERALS) return LITERALS[head];
      if (head !== '' && !isNaN(head)) return Number(head);
    }
    let v = scope[head];
    for (let i = 1; i < path.length && v != null; i++) v = v[path[i]];
    return v;
  }

  // 属性やテキストの値。穴ひとつだけなら生の値、まざっていれば文字列
  function value(ps, scope) {
    if (ps.length === 1) return typeof ps[0] === 'string' ? ps[0] : lookup(ps[0].path, scope);
    let s = '';
    for (const p of ps) {
      if (typeof p === 'string') s += p;
      else {
        const v = lookup(p.path, scope);
        if (v != null && v !== false && v !== true) s += v;
      }
    }
    return s;
  }

  // ---------------------------------------------------------------- 仮想ツリー
  function build(nodes, scope, keyTail, svg, out) {
    for (const n of nodes) {
      if (n.text) {
        const v = value(n.text, scope);
        out.push({ key: n.id + keyTail, text: v == null || v === false || v === true ? '' : String(v) });
      } else if (n.tag === 'sc-if') {
        const a = n.attrs.find((q) => q.name === 'value');
        if (a && value(a.parts, scope)) build(n.children, scope, keyTail, svg, out);
      } else if (n.tag === 'sc-for') {
        const listAttr = n.attrs.find((q) => q.name === 'list');
        const asAttr = n.attrs.find((q) => q.name === 'as');
        const list = listAttr ? value(listAttr.parts, scope) : null;
        const name = asAttr ? value(asAttr.parts, scope) : 'item';
        if (Array.isArray(list)) {
          list.forEach((item, i) => {
            const inner = Object.create(scope);
            inner[name] = item;
            inner.$index = i;
            build(n.children, inner, keyTail + '.' + i, svg, out);
          });
        }
      } else {
        const inSvg = svg || n.tag === 'svg';
        const v = { key: n.id + keyTail, tag: n.tag, svg: inSvg, attrs: {}, on: null, ref: null, children: [] };
        for (const a of n.attrs) {
          const val = value(a.parts, scope);
          if (a.name === 'key') v.key += '|' + val; // 値が変わると、要素を作り直す（登場のアニメーションをやり直す）
          else if (a.name === 'ref') v.ref = val;
          else if (/^on[A-Z]/.test(a.name)) {
            const type = a.name.slice(2).toLowerCase();
            (v.on = v.on || {})[EVENT_NAMES[type] || type] = val;
          } else v.attrs[a.name] = val;
        }
        build(n.children, scope, keyTail, inSvg, v.children);
        out.push(v);
      }
    }
    return out;
  }

  // ---------------------------------------------------------------- DOM への反映
  function setAttr(el, name, val) {
    const loose = name.indexOf('aria-') === 0 || name.indexOf('data-') === 0;
    if (val == null || (val === false && !loose)) el.removeAttribute(name);
    else el.setAttribute(name, val === true && !loose ? '' : String(val));
  }

  function listen(el, type) {
    el.addEventListener(type, (e) => {
      const fn = el.__on && el.__on[type];
      if (typeof fn === 'function') fn(e);
    });
  }

  // ref は、要素がページに入ったあとで呼ぶ（中で focus() などを使えるように）
  let newRefs = [];

  function create(v) {
    if (v.tag === undefined) {
      v.el = document.createTextNode(v.text);
      return v.el;
    }
    const el = (v.el = v.svg ? document.createElementNS(SVG_NS, v.tag) : document.createElement(v.tag));
    for (const name in v.attrs) setAttr(el, name, v.attrs[name]);
    if (v.on) {
      el.__on = v.on;
      for (const type in v.on) listen(el, type);
    }
    for (const c of v.children) el.appendChild(create(c));
    if (typeof v.ref === 'function') newRefs.push(v);
    return el;
  }

  function update(old, v) {
    const el = (v.el = old.el);
    if (v.tag === undefined) {
      if (old.text !== v.text) el.nodeValue = v.text;
      return;
    }
    for (const name in v.attrs) if (old.attrs[name] !== v.attrs[name]) setAttr(el, name, v.attrs[name]);
    for (const name in old.attrs) if (!(name in v.attrs)) el.removeAttribute(name);
    if (v.on) {
      const had = el.__on || {};
      el.__on = v.on;
      for (const type in v.on) if (!(type in had)) listen(el, type);
    } else if (el.__on) el.__on = {};
    reconcile(el, old.children, v.children);
  }

  function release(v) {
    if (v.tag === undefined) return;
    for (const c of v.children) release(c);
    if (typeof v.ref === 'function') v.ref(null);
  }

  // 同じ key の要素は使いまわし、なくなったものは消し、新しいものは作る
  function reconcile(parent, olds, news) {
    const byKey = new Map();
    for (const o of olds) byKey.set(o.key, o);
    const kept = new Set();
    for (const v of news) {
      const o = byKey.get(v.key);
      if (o && o.tag === v.tag) kept.add(o.el);
    }
    // 先に、なくなる要素を消す（残る要素を動かさずにすむ）
    for (const o of olds) {
      if (kept.has(o.el)) continue;
      release(o);
      if (o.el.parentNode === parent) parent.removeChild(o.el);
    }
    let cursor = parent.firstChild;
    for (const v of news) {
      const o = byKey.get(v.key);
      if (o && kept.has(o.el)) {
        update(o, v);
        if (v.el === cursor) cursor = cursor.nextSibling;
        else parent.insertBefore(v.el, cursor);
      } else {
        parent.insertBefore(create(v), cursor);
      }
    }
  }

  // ---------------------------------------------------------------- 部品の土台
  // game.js の Component はこのクラスを継ぎます（React のクラス部品に近い作り）
  class DCLogic {
    constructor(props) {
      this.props = props || {};
      this.state = {};
    }
    setState(patch, done) {
      const next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
      if (next) this.state = Object.assign({}, this.state, next);
      if (this.__schedule) this.__schedule(done);
    }
    forceUpdate(done) {
      if (this.__schedule) this.__schedule(done);
    }
  }

  function mount(Component, host, templateSource, props) {
    const template = parse(templateSource);
    const comp = new Component(props || {});
    let tree = [];
    let queued = false;
    let after = [];

    const render = () => {
      queued = false;
      const prev = comp.__shown || comp.state;
      const next = build(template, comp.renderVals(), '', false, []);
      reconcile(host, tree, next);
      tree = next;
      const made = newRefs;
      newRefs = [];
      for (const v of made) v.ref(v.el);
      const first = !comp.__shown;
      comp.__shown = comp.state;
      const calls = after;
      after = [];
      if (first) {
        if (comp.componentDidMount) comp.componentDidMount();
      } else if (comp.componentDidUpdate) comp.componentDidUpdate(comp.props, prev);
      for (const fn of calls) fn();
    };

    comp.__schedule = (done) => {
      if (typeof done === 'function') after.push(done);
      if (queued) return;
      queued = true;
      Promise.resolve().then(render);
    };

    render();
    return comp;
  }

  window.DCLogic = DCLogic;
  window.PlanetRuntime = { mount, parse };
})();
