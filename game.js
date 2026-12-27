/* 惑星図鑑 — ゲーム本体
 *
 * Component クラスが状態（state）を持ち、renderVals() が index.html の
 * テンプレートに流しこむ値を返します。描画は runtime.js が行います。
 */
class Component extends DCLogic {
constructor(...args) {
super(...args);
this.state = { sel: null, mode: 'title', x: 360, y: 1050, rot: 90, walking: false, swim: false, phase: 0, dismissed: null, toast: '', hp: 3, inv: 0, et: 0, gearOpen: false, ch: 0, face: null, gear: { helmet: 'std', suit: 'std', pack: 'std', boots: 'std' }, own: {}, prog: {}, confirmNew: false, slot: 1, saves: [], cine: false, banner: null, muted: false };
try { this.state.muted = !!(window.PlanetAudio && window.PlanetAudio.isMuted && window.PlanetAudio.isMuted()); } catch (err) {}
this.state.saves = this.readAll(true);
this.state.slot = this.latest(this.state.saves);
// 画面の外にある地点のボタンにフォーカスが移ると、ブラウザが地図ごとスクロールさせてしまうので、すぐ元にもどす
this.sceneRef = (el) => { if (el && this._scene !== el) { this._scene = el; el.addEventListener('scroll', () => { if (el.scrollLeft || el.scrollTop) { el.scrollLeft = 0; el.scrollTop = 0; } }); try { el.focus({ preventScroll: true }); } catch (err) {} } };
this.gearRef = (el) => { if (el && this._gearEl !== el) { try { el.focus({ preventScroll: true }); } catch (err) {} } this._gearEl = el; };
// カメラは 2 枚の入れもの（地面／その上のもの）を同じだけ動かす
this.camA = (el) => { this._camA = el; if (!el) { this._view = null; this._cam = null; } };
this.camB = (el) => { this._camB = el; };
this.fxU = (el) => { this._fxU = el; this.wire(); };
this.fxO = (el) => { this._fxO = el; this.wire(); };
this.entRef = (el) => { this._ent = el; };
this.faceRef = (el) => { this._face = el; };
this.entryRef = (el) => {
const FX = window.PlanetFX;
if (!FX) return;
if (el) FX.entry.start(el, { rgb: this.rgb(this.accent()), air: this.state.sel !== 'mercury', dur: 3.3 }); else FX.entry.stop();
};
this.tick = (ts) => {
this._raf = null;
const st = this.state;
if (st.mode !== 'surface' || st.gearOpen || !this._w) return;
const dt = Math.min(0.05, Math.max(0, (ts - this._last) / 1000));
this._last = ts;
const more = this._cine ? this.cinema(dt) : this.sim(dt);
this.frame(dt);
if (more && !this._raf) this._raf = requestAnimationFrame(this.tick);
};
}
data() {
const g = (a, b, c) => 'radial-gradient(circle at 32% 30%, ' + a + ' 0%, ' + b + ' 50%, ' + c + ' 100%)';
const hi = 'radial-gradient(circle at 30% 28%, rgba(255,255,255,0.32) 0%, rgba(255,255,255,0) 42%), ';
return [
{ id: 'mercury', ja: '水星', en: 'MERCURY', size: 38, accent: '#CFC9C2', glow: 'rgba(207,201,194,0.25)', bg: g('#D6D0C9', '#8E8880', '#4A4641'),
type: '岩石惑星', diameter: '4,879 km', mass: '0.055', dist: '0.39 au（約5,790万 km）', year: '88日', day: '58.6日', moons: '0', temp: '約167℃',
desc: '太陽にもっとも近く、もっとも小さな惑星。大気がほとんどないため、昼は約430℃、夜は約−170℃と、寒暖差がきわめて大きい世界です。' },
{ id: 'venus', ja: '金星', en: 'VENUS', size: 62, accent: '#E9CD8E', glow: 'rgba(233,205,142,0.28)', bg: g('#F6E3B4', '#D9B56E', '#7C5A2A'),
type: '岩石惑星', diameter: '12,104 km', mass: '0.815', dist: '0.72 au（約1億820万 km）', year: '225日', day: '243日（逆向き）', moons: '0', temp: '約464℃',
desc: '大きさも重さも地球によく似た惑星。厚い二酸化炭素の大気による温室効果で、太陽系でもっとも熱い表面をもちます。' },
{ id: 'earth', ja: '地球', en: 'EARTH', size: 66, accent: '#8CC4FF', glow: 'rgba(110,170,255,0.32)', bg: 'radial-gradient(circle at 62% 36%, rgba(126,200,150,0.75) 0%, rgba(126,200,150,0) 17%), radial-gradient(circle at 38% 64%, rgba(126,200,150,0.7) 0%, rgba(126,200,150,0) 21%), ' + g('#A6D6FF', '#3B7BD6', '#12305F'),
type: '岩石惑星', diameter: '12,756 km', mass: '1', dist: '1 au（約1億4,960万 km）', year: '365.25日', day: '23時間56分', moons: '1', temp: '約15℃',
desc: '表面の約7割を液体の水がおおう、わたしたちの星。いまのところ、生命の存在が確認されている唯一の天体です。' },
{ id: 'mars', ja: '火星', en: 'MARS', size: 48, accent: '#F0A27C', glow: 'rgba(240,140,100,0.28)', bg: g('#F3AC88', '#C4603A', '#5E2414'),
type: '岩石惑星', diameter: '6,792 km', mass: '0.107', dist: '1.52 au（約2億2,790万 km）', year: '687日', day: '24時間37分', moons: '2', temp: '約−65℃',
desc: '酸化鉄をふくむ砂におおわれた赤い惑星。太陽系最大の火山オリンポス山や巨大な峡谷があり、かつて水が流れた跡も見つかっています。' },
{ id: 'jupiter', ja: '木星', en: 'JUPITER', size: 132, accent: '#E3C9A3', glow: 'rgba(227,201,163,0.26)', bg: hi + 'linear-gradient(180deg, #B98B62 0%, #E3C9A3 14%, #C49A6C 26%, #EAD8BA 40%, #B67F55 52%, #E6CFA8 64%, #C8A078 78%, #A87B55 100%)',
type: '巨大ガス惑星', diameter: '142,984 km', mass: '317.8', dist: '5.20 au（約7億7,830万 km）', year: '11.86年', day: '9時間56分', moons: '95', temp: '約−110℃',
desc: '太陽系でもっとも大きな惑星。おもに水素とヘリウムでできており、しま模様の雲と、数百年つづく巨大な嵐「大赤斑」で知られます。' },
{ id: 'saturn', ja: '土星', en: 'SATURN', size: 106, ring: true, accent: '#EBDDB4', glow: 'rgba(235,221,180,0.24)', bg: hi + 'linear-gradient(180deg, #CDB583 0%, #EBDDB4 22%, #D7C08C 45%, #EFE3C0 62%, #C9AF7C 100%)',
type: '巨大ガス惑星', diameter: '120,536 km', mass: '95.2', dist: '9.58 au（約14億2,940万 km）', year: '29.46年', day: '10時間33分', moons: '274', temp: '約−140℃',
desc: '氷の粒でできた美しい環をもつ惑星。平均密度は水よりも小さく、太陽系の惑星のなかでもっとも軽いつくりをしています。' },
{ id: 'uranus', ja: '天王星', en: 'URANUS', size: 84, accent: '#A8E0E2', glow: 'rgba(168,224,226,0.26)', bg: g('#DDF7F5', '#8FD3D6', '#3C7C86'),
type: '巨大氷惑星', diameter: '51,118 km', mass: '14.5', dist: '19.2 au（約28億7,500万 km）', year: '84.0年', day: '17時間14分（逆向き）', moons: '28', temp: '約−195℃',
desc: '自転軸がほぼ横だおしになったまま公転する、青緑色の惑星。大気にふくまれるメタンが赤い光を吸収し、この色を生みます。' },
{ id: 'neptune', ja: '海王星', en: 'NEPTUNE', size: 80, accent: '#9DB8FF', glow: 'rgba(120,150,255,0.3)', bg: g('#A6BEFF', '#3F5FD8', '#16225F'),
type: '巨大氷惑星', diameter: '49,528 km', mass: '17.1', dist: '30.1 au（約45億440万 km）', year: '164.8年', day: '16時間6分', moons: '16', temp: '約−200℃',
desc: '太陽からもっとも遠い惑星。深い青色の大気には、時速2,000 kmに達する太陽系最速級の風が吹いています。' }
];
}
chars() {
return [
{ name: 'ソラ', role: '宇宙飛行士', suit: '#F2F3F7', shade: '#C3C8D2', accent: '#6FA8FF', headR: '50%' },
{ name: 'ハル', role: '地質学者', suit: '#F2A65A', shade: '#C47B36', accent: '#FFF1D6', headR: '50%' },
{ name: 'ミドリ', role: '生物学者', suit: '#8FD3A0', shade: '#5DA673', accent: '#1F4A33', headR: '50%' },
{ name: 'K-7', role: '探査ロボット', suit: '#B9C0CC', shade: '#878E9E', accent: '#5FE0E6', headR: '5px', robot: true }
];
}
catalog() {
return [
{ slot: 'helmet', label: 'ヘルメット', opts: [
{ id: 'std', name: '標準バイザー', chip: '#1B2233' },
{ id: 'gold', name: '反射バイザー', from: 'mercury', visor: '#E8B84A', chip: '#E8B84A' },
{ id: 'ring', name: 'リングヘルメット', from: 'saturn', ring: true, chip: '#E8C86A' }] },
{ slot: 'suit', label: 'スーツ', opts: [
{ id: 'std', name: '標準スーツ', chip: '#F2F3F7' },
{ id: 'heat', name: '耐熱スーツ', from: 'venus', suit: '#D9DEE6', shade: '#9AA2B1', accent: '#FF7A3D', chip: '#FF7A3D' },
{ id: 'storm', name: 'ストームスーツ', from: 'jupiter', suit: '#D9B88C', shade: '#A87B55', accent: '#7A4A2A', chip: '#D9B88C' }] },
{ slot: 'pack', label: 'バックパック', opts: [
{ id: 'std', name: '標準パック', chip: '#AEB4C1' },
{ id: 'jet', name: 'ジェットパック', fx: '進む速さ +20%', from: 'mars', pack: '#E0564A', speed: 1.2, chip: '#E0564A' },
{ id: 'deep', name: 'ディープパック', fx: '風の影響 −60%', from: 'neptune', pack: '#3F5FD8', wind: 0.4, chip: '#3F5FD8' }] },
{ slot: 'boots', label: 'ブーツ', opts: [
{ id: 'std', name: '標準ブーツ', chip: '#878E9E' },
{ id: 'trek', name: 'たんけんブーツ', fx: '進む速さ +25%', from: 'earth', boot: '#7A5230', speed: 1.25, chip: '#7A5230' },
{ id: 'ice', name: 'アイスブーツ', fx: '進む速さ +40%', from: 'uranus', boot: '#8FD3D6', speed: 1.4, chip: '#8FD3D6' }] }
];
}
// えらべる顔。絵は sprites-hero.js が id で描き分ける（K-7 は同じ id の画面表示になる）
faces() {
return [
{ id: 'smile', name: 'にこにこ' }, { id: 'brave', name: 'きりっと' }, { id: 'gentle', name: 'おっとり' }, { id: 'freckle', name: 'そばかす' },
{ id: 'glasses', name: 'めがね' }, { id: 'beard', name: 'ひげ' }, { id: 'wink', name: 'ウインク' }, { id: 'sleepy', name: 'ねむねむ' }
];
}
faceOf(ci) { return this.state.face || ['smile', 'brave', 'gentle', 'smile'][ci] || 'smile'; }
loadout(who) {
const st = this.state;
const ci = who === undefined ? st.ch : who;
const ch = this.chars()[ci];
const use = {};
this.catalog().forEach((s) => { use[s.slot] = s.opts.find((o) => o.id === st.gear[s.slot]) || s.opts[0]; });
const shade = use.suit.shade || ch.shade;
const fx = [use.pack.fx, use.boots.fx].filter((v) => v);
return {
name: ch.name, role: ch.role, ch: ci, robot: !!ch.robot, face: this.faceOf(ci), gear: { helmet: use.helmet.id, suit: use.suit.id, pack: use.pack.id, boots: use.boots.id },
suit: use.suit.suit || ch.suit, shade, accent: use.suit.accent || ch.accent,
head: ch.robot ? '#D5DAE3' : '#FFFFFF', headR: ch.headR, antenna: !!ch.robot,
visor: use.helmet.visor || (ch.robot ? ch.accent : '#1B2233'), ring: !!use.helmet.ring,
pack: use.pack.pack || '#AEB4C1', boot: use.boots.boot || this.mix(shade, '#000000', 0.3),
speed: (use.boots.speed || 1) * (use.pack.speed || 1), wind: use.pack.wind || 1, jet: use.pack.id === 'jet',
summary: fx.length ? fx.join('\n') : '装備の効果はありません'
};
}
mix(a, b, t) {
const p = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const A = p(a), B = p(b);
return '#' + A.map((v, i) => Math.round(v + (B[i] - v) * t).toString(16).padStart(2, '0')).join('');
}
worlds() {
return {
mercury: { place: '水星の地表', sky: 'rgba(0,0,0,0)', fog: '#0A0A0C', sun: 120, sunGlow: '0 0 90px 30px rgba(255,244,214,0.45)', cols: ['#77726B', '#5A5650', '#4A4743'], kinds: ['crater', 'crater'], amp: 2.6, pocks: 12, flat: true,
g: '0.38 G', temp: '−170〜430℃', press: 'ほぼ真空', skyText: '昼でも黒い空',
feats: [['bowl', 0.12, 0.02, 6], ['bowl', 0.24, 0.075, 13], ['bowl', 0.45, 0.022, 7], ['bowl', 0.56, 0.012, 4], ['step', 0.7, 0.012, 11], ['bowl', 0.86, 0.025, 8]],
lm: [[0.24, 'カロリス盆地', '直径およそ1,550 km。太陽系でも最大級の衝突盆地で、巨大な天体がぶつかった跡です。'], [0.705, '長い断崖', '長さ数百 kmにおよぶ崖。水星の内部が冷えて、惑星全体がわずかに縮んだ跡と考えられています。']],
wreck: ['メッセンジャーの衝突地点', '2015年4月、燃料を使い切った探査機メッセンジャーが水星に衝突し、4年間の周回観測を終えました。', true],
item: { n: '氷のかけら', d: '太陽の光が届かないクレーターの底には、水の氷があると考えられています。', bg: '#CFEAFF', r: '3px', rot: 45 },
alien: { n: 'モル', k: 'ヒカゲ族', bg: '#8E9BB8', eyes: 2, hello: '昼は430℃、夜は−170℃。だからぼくらヒカゲ族は、クレーターの影でくらしているんだ。' }, gift: 'gold' },
venus: { place: '金星の地表', sky: 'linear-gradient(180deg, #B97A22 0%, #DDA94F 55%, #EFCB80 100%)', fog: '#DDA94F', hz: '#EFCB80', sun: 320, sunBg: 'radial-gradient(circle, rgba(255,243,208,0.6) 0%, rgba(255,243,208,0) 68%)', sunGlow: 'none', cols: ['#B5802F', '#8C5C20', '#5E3D16'], kinds: ['dome', 'dome'], amp: 1.4,
g: '0.90 G', temp: '約464℃', press: '約92気圧', skyText: '黄橙色の厚い雲',
feats: [['bump', 0.24, 0.07, 26], ['bump', 0.47, 0.02, 4]],
lm: [[0.24, 'マクスウェル山', '高さおよそ11 km。金星でもっとも高い山です。'], [0.72, '溶岩の平原', '金星の表面の大部分は、火山活動で流れ出た溶岩がつくった平原でおおわれています。']],
wreck: ['ベネラ13号', '1982年にソ連の探査機が着陸。高温と高圧のなか、約2時間にわたって写真とデータを送りました。', true],
item: { n: '玄武岩のかけら', d: 'ベネラ探査機の分析で、金星の岩は地球の玄武岩に近いことがわかっています。', bg: '#6B5A52', r: '40% 60% 45% 55%', rot: 12 },
alien: { n: 'ボルカ', k: 'ネツ族', bg: '#F08A4B', eyes: 1, hello: 'ここは464℃、気圧は地球の92倍。きみのスーツ、とけていないかい?' }, gift: 'heat' },
earth: { place: '地球の地表', sky: 'linear-gradient(180deg, #2B66C2 0%, #86BBF0 60%, #DCEEFB 100%)', fog: '#86BBF0', hz: '#DCEEFB', sun: 46, sunGlow: '0 0 60px 22px rgba(255,250,230,0.7)', cols: ['#8FA9C6', '#4E8566', '#2B5E3F'], kinds: ['ridged', 'dome'], amp: 2.4, sea: [0.615, 0.825, 26],
g: '1 G', temp: '約15℃', press: '1気圧', skyText: '青い空',
feats: [['peak', 0.22, 0.06, 36], ['canyon', 0.72, 0.1, 13], ['trench', 0.72, 0.035, 20]],
lm: [[0.22, 'エベレスト', '標高8,849 m。地球でもっとも高い山です。'], [0.72, 'マリアナ海溝', '深さおよそ10,900 m。海のなかでもっとも深い場所です。']],
wreck: ['スカイラブの破片', '1979年、アメリカの宇宙ステーション「スカイラブ」が大気圏に落下し、破片の一部がオーストラリア西部で見つかりました。', true],
item: { n: 'アンモナイトの化石', d: 'アンモナイトは、約6,600万年前に絶滅した海の生きものです。', bg: '#E6D2A8', r: '50%', rot: 0 }, at: { items: [[760, 1480], [1820, 420], [1100, 1050]], alien: [1300, 1300], wreck: [1760, 1150] },
alien: { n: 'ピポ', k: '観光客', bg: '#B58CF0', eyes: 3, hello: 'この星は水と生きものだらけ。宇宙でもめずらしい景色だから、観光に来たんだ。' }, gift: 'trek' },
mars: { place: '火星の地表', sky: 'linear-gradient(180deg, #A87650 0%, #D3A77C 60%, #EBCBA6 100%)', fog: '#D3A77C', hz: '#EBCBA6', sun: 30, sunGlow: '0 0 40px 14px rgba(236,244,255,0.6)', cols: ['#B06A44', '#8A4426', '#6B2E18'], kinds: ['mesa', 'mesa'], amp: 2.6, pocks: 4,
g: '0.38 G', temp: '約−65℃', press: '約0.006気圧', skyText: '黄褐色の空、夕焼けは青',
feats: [['shield', 0.24, 0.12, 30], ['canyon', 0.72, 0.055, 24], ['bowl', 0.88, 0.03, 7]],
lm: [[0.24, 'オリンポス山', '高さおよそ22 km。太陽系でもっとも大きな火山で、すそ野の直径は約600 kmあります。'], [0.72, 'マリネリス峡谷', '長さおよそ4,000 km、深さは最大で約7 km。太陽系最大級の峡谷です。']],
wreck: ['探査車オポチュニティ', '2004年に着陸し、14年以上にわたって約45 kmを走りました。2018年の大規模な砂嵐で通信がとだえています。', true], rover: true,
item: { n: 'ブルーベリー', d: 'オポチュニティが見つけた、数mmの鉄鉱物の粒の愛称。かつて水があった証拠のひとつです。', bg: '#7C8AA8', r: '50%', rot: 0 },
alien: { n: 'ルード', k: 'サビ族', bg: '#E8A04A', eyes: 2, hello: 'この赤い色は、砂にふくまれる鉄のサビ。重力は地球の約4割だから、体がふわりと軽いだろう?' }, gift: 'jet' },
jupiter: { gas: true, place: '木星の雲の上層', sky: 'linear-gradient(180deg, #33241A 0%, #86603E 45%, #DDBD92 100%)', fog: '#B98B62', hz: '#DDBD92', sun: 12, sunGlow: '0 0 24px 8px rgba(255,248,230,0.6)', cols: ['#E6CFA8', '#C49A6C', '#9C6F49'], kinds: ['cloud', 'cloud'], amp: 2.2, wind: 0.005,
g: '2.53 G', temp: '約−110℃', press: '約1気圧の高度', skyText: 'アンモニアの雲',
feats: [['bowl', 0.24, 0.07, 7], ['bump', 0.72, 0.05, 11]], spot: [0, '#C4573A', '#8E3A26'],
lm: [[0.24, '大赤斑', '地球がまるごと入るほど大きな嵐。時速400 kmをこえる風がうずを巻いています。'], [0.72, 'アンモニアの雲', 'いちばん上に見える白い雲は、アンモニアの氷の粒でできています。']],
wreck: ['ガリレオのプローブ（想像図）', '1995年に大気へ突入し、約58分間データを送りつづけました。実際の機体は高温と高圧でこわれ、蒸発したと考えられています。', true],
item: { n: 'アンモニアの氷', d: '木星の白い雲をつくっている、アンモニアの氷の結晶です。', bg: '#FFFFFF', r: '3px', rot: 45 },
alien: { n: 'ジュピ', k: 'クラゲ族', bg: '#7FD6C2', eyes: 2, jelly: true, hello: '木星には地面がないから、ぼくらは一生、雲のあいだをただよってくらすのさ。' }, gift: 'storm' },
saturn: { gas: true, ring: true, place: '土星の雲の上層', sky: 'linear-gradient(180deg, #2A2414 0%, #84703E 45%, #E6D5A0 100%)', fog: '#D7C08C', hz: '#E6D5A0', sun: 8, sunGlow: '0 0 18px 6px rgba(255,248,230,0.6)', cols: ['#EBDDB4', '#D2BA84', '#AD9159'], kinds: ['cloud', 'cloud'], amp: 2, wind: 0.004,
g: '1.06 G', temp: '約−140℃', press: '約1気圧の高度', skyText: '淡い金色のもや',
feats: [['bump', 0.24, 0.06, 6], ['bowl', 0.72, 0.06, 6]], hex: 0.72,
lm: [[0.24, '空にかかる環', '環の広がりはおよそ28万 km。それでいて厚さは、ほとんどの場所で数十mほどしかありません。'], [0.72, '北極の六角形', '北極をとりまく六角形の気流。一辺の長さが約14,500 kmあり、地球の直径をこえます。']],
wreck: ['カッシーニ（想像図）', '2017年9月、探査機カッシーニは土星の大気に突入し、13年にわたる観測を終えました。実際の機体は燃えつきています。', true],
item: { n: '環の氷のかけら', d: '土星の環は、ほとんどが水の氷の粒でできています。', bg: '#DFF3FF', r: '3px', rot: 45 },
alien: { n: 'ワッカ', k: 'ワ族', bg: '#9FB4FF', eyes: 1, jelly: true, hello: '空の環が見えるかい? あれは氷の粒の集まりなんだよ。' }, gift: 'ring' },
uranus: { gas: true, place: '天王星の雲の上層', sky: 'linear-gradient(180deg, #0B323B 0%, #4A98A0 50%, #BDEBEA 100%)', fog: '#8FD3D6', hz: '#BDEBEA', sun: 5, sunGlow: '0 0 14px 5px rgba(255,255,255,0.6)', cols: ['#C3EEEC', '#8FD3D6', '#5BA3AA'], kinds: ['cloud', 'cloud'], amp: 1.6, wind: 0.003,
g: '0.89 G', temp: '約−195℃', press: '約1気圧の高度', skyText: '青緑のもや',
feats: [['bump', 0.24, 0.08, 5], ['bump', 0.72, 0.05, 7]],
lm: [[0.24, 'メタンのもや', '上空のメタンが赤い光を吸収するため、天王星は青緑色に見えます。'], [0.72, '42年つづく昼', '自転軸がおよそ98度かたむいているため、極では昼と夜がそれぞれ約42年つづきます。']],
wreck: ['なぞの探査機の残骸（架空）', 'これは架空の残骸です。実際に天王星をおとずれた探査機は、1986年に通過したボイジャー2号だけです。', false],
item: { n: 'メタンの氷', d: '天王星の上空には、メタンの氷でできた雲があります。', bg: '#BDF3F0', r: '3px', rot: 45 },
alien: { n: 'テン', k: 'ヨコ族', bg: '#FFB3C7', eyes: 2, jelly: true, hello: 'この星は横だおしで回っている。だからぼくらも、横になってくらすのが好きなんだ。' }, gift: 'ice' },
neptune: { gas: true, place: '海王星の雲の上層', sky: 'linear-gradient(180deg, #060A2A 0%, #213695 50%, #6C8AEE 100%)', fog: '#3F5FD8', hz: '#6C8AEE', sun: 4, sunGlow: '0 0 12px 4px rgba(255,255,255,0.6)', cols: ['#829EF6', '#4A66DA', '#2A3DA4'], kinds: ['cloud', 'cloud'], amp: 2.2, wind: 0.012,
g: '1.14 G', temp: '約−200℃', press: '約1気圧の高度', skyText: '深い青のもや',
feats: [['bowl', 0.24, 0.07, 8], ['bump', 0.72, 0.04, 6]], spot: [0, '#1A2670', '#0C1446'],
lm: [[0.24, '大暗斑', '1989年にボイジャー2号が見つけた、地球ほどの大きさの嵐。1994年の観測では消えていました。'], [0.72, '超音速の風', '時速およそ2,000 km。太陽系でもっとも速い風が吹いています。']],
wreck: ['なぞの探査機の残骸（架空）', 'これは架空の残骸です。実際に海王星をおとずれた探査機は、1989年に通過したボイジャー2号だけです。', false],
item: { n: 'ダイヤモンドの粒', d: '海王星の内部では、高い圧力で炭素がダイヤモンドになり、雨のようにふるという仮説があります。', bg: '#EAF2FF', r: '3px', rot: 45 },
alien: { n: 'ネプ', k: 'カゼ族', bg: '#FFE08A', eyes: 3, jelly: true, hello: '風は時速2,000 km。流されないよう、しっかりつかまって!' }, gift: 'deep' }
};
}
world(p, i) {
this._worlds = this._worlds || {};
if (this._worlds[p.id]) return this._worlds[p.id];
const w = this.worlds()[p.id];
const W = 3200, H = 2000, id = p.id;
const mix = (a, b, k) => this.mix(a, b, k);
let t = (i + 1) * 7919;
const rnd = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
const base = { mercury: '#77726B', venus: '#B06C2C', earth: '#4A8558', mars: '#A85C36', jupiter: '#C9A27A', saturn: '#D6BE86', uranus: '#A8DCE2', neptune: '#3C68D0' }[id];
const under = [], over = [];
const at = { start: [360, 1050], lm1: [1000, 640], alien: [1420, 1240], wreck: [2020, 1180], lm2: [2520, 720], items: [[760, 1480], [1820, 420], [2780, 1560]], ...(w.at || {}) };
w.base = base;
w.tex = 'tx-' + id;
if (id === 'earth') w.coast = (y) => 2090 + 90 * Math.sin(y / 260) + 46 * Math.sin(y / 97 + 1);
w.under = under;
w.over = over;
w.windPx = { jupiter: 60, saturn: 50, uranus: 30, neptune: 110 }[id] || 0;
w.grav = parseFloat(w.g);
w.start = at.start;
w.items = at.items.map((q) => ({ x: q[0], y: q[1] }));
w.marks = [
{ kind: 'lm', no: 1, x: at.lm1[0], y: at.lm1[1], t: w.lm[0][1], b: w.lm[0][2] },
{ kind: 'alien', x: at.alien[0], y: at.alien[1], t: w.alien.n },
{ kind: 'wreck', x: at.wreck[0], y: at.wreck[1], t: w.wreck[0], b: w.wreck[1], real: w.wreck[2] },
{ kind: 'lm', no: 2, x: at.lm2[0], y: at.lm2[1], t: w.lm[1][1], b: w.lm[1][2] }
];
w.sp = 'sp sp-' + id;
w.foe = { n: { mercury: 'マグマガニ', venus: 'サンムシ', earth: 'ヨロイムシ', mars: 'スナサソリ', jupiter: 'カミナリエイ', saturn: 'コオリトゲ', uranus: 'メタンウナギ', neptune: 'アラシドリ' }[id], T: { mercury: 6, venus: 7.5, earth: 6, mars: 5.5, jupiter: 6, saturn: 6.5, uranus: 5.5, neptune: 4.8 }[id], v: { mercury: 150, venus: 130, earth: 150, mars: 155, jupiter: 145, saturn: 135, uranus: 150, neptune: 160 }[id], ball: id === 'saturn' };
w.foeAt = w.items.map((it, k) => ({ cx: it.x, cy: it.y, ph: k * 2.1 + i, dir: k % 2 ? -1 : 1 }));
this._worlds[p.id] = w;
return w;
}
orbit(f, th) { return [f.cx + 150 * Math.cos(th), f.cy + 100 * Math.sin(th)]; }
pack() {
const w = this._w;
if (!this._foes || this._foes.w !== w) {
this._foes = w.foeAt.map((f) => { const q = this.orbit(f, f.ph); return { th: f.ph, x: q[0], y: q[1], rot: Math.atan2(-150 * Math.sin(f.ph) * f.dir, -100 * Math.cos(f.ph) * f.dir) * 180 / Math.PI, mode: 'patrol', cool: 0 }; });
this._foes.w = w;
}
return this._foes;
}
view() {
const ball = this._w.foe.ball;
return this.pack().map((f) => ({ x: f.x, y: f.y, rot: ball ? 12 * Math.sin(f.rot * Math.PI / 180) : f.rot, alert: f.mode === 'chase' }));
}
safe(x, y) {
const w = this._w;
return Math.hypot(w.start[0] - x, w.start[1] - y) < 150 || w.marks.some((m) => Math.hypot(m.x - x, m.y + 56 - y) < 150);
}
steer(f, want, dt) {
const d = ((((want - f.rot + 180) % 360) + 360) % 360) - 180, m = 420 * dt;
f.rot = ((((f.rot + Math.max(-m, Math.min(m, d)) + 180) % 360) + 360) % 360) - 180;
return Math.max(0, Math.min(1, 1.5 - Math.abs(d) / 30));
}
prowl(dt, x, y, inv) {
const w = this._w, safe = this.safe(x, y);
let spotted = false;
this.pack().forEach((f, k) => {
const h = w.foeAt[k], d = Math.hypot(x - f.x, y - f.y);
f.cool = Math.max(0, f.cool - dt);
if (f.mode === 'patrol') {
const go = this.steer(f, Math.atan2(-150 * Math.sin(f.th) * h.dir, -100 * Math.cos(f.th) * h.dir) * 180 / Math.PI, dt);
f.th += h.dir * dt * go * 2 * Math.PI / w.foe.T;
const q = this.orbit(h, f.th);
f.x = q[0]; f.y = q[1];
if (d < 220 && !safe && inv <= 0 && f.cool <= 0) { f.mode = 'chase'; spotted = true; this.fx('alert', { x: f.x, y: f.y }); this.sfx('alert'); }
return;
}
let tx = x, ty = y, sp = w.foe.v;
if (f.mode === 'chase' && (safe || inv > 0 || d > 430 || Math.hypot(f.x - h.cx, f.y - h.cy) > 520)) f.mode = 'back';
if (f.mode === 'back') { const q = this.orbit(h, f.th); tx = q[0]; ty = q[1]; sp = 120; }
const gx = tx - f.x, gy = ty - f.y, g = Math.hypot(gx, gy);
if (f.mode === 'back' && g <= Math.max(1, sp * dt)) { f.x = tx; f.y = ty; f.mode = 'patrol'; f.cool = 3; return; }
if (g > 0.5) {
const step = sp * dt * this.steer(f, Math.atan2(gx, -gy) * 180 / Math.PI, dt);
f.x += gx / g * step; f.y += gy / g * step;
}
});
return spotted;
}
clash(x, y, inv) {
if (inv > 0) return null;
const st = this.state, w = this._w, pack = this.pack();
const f = pack.find((q) => Math.hypot(q.x - x, q.y - y) < 42);
if (!f) return null;
this._target = null;
pack.forEach((q) => { if (q.mode === 'chase') q.mode = 'back'; });
const hp = st.hp - 1;
this.fx('hit', { x, y }); this.sfx('hit'); this._hurtAt = performance.now();
if (hp <= 0) {
const out = { x: w.start[0], y: w.start[1], hp: 3, inv: 2.4, walking: false, swim: false, dismissed: null };
setTimeout(() => { this.fx('respawn', { x: w.start[0], y: w.start[1] }); this.sfx('respawn'); }, 260);
this.say(w.foe.n + 'にぶつかって体力がなくなり、着陸地点にもどりました。体力は回復しています。', out);
return out;
}
const d = Math.hypot(x - f.x, y - f.y) || 1;
const q = this.bound(x + (x - f.x) / d * 120, y + (y - f.y) / d * 120);
const out = { x: q[0], y: q[1], hp, inv: 1.8 };
this.say(w.foe.n + 'にぶつかった! 体力 ' + hp + ' / 3。はなれると、あきらめて帰っていきます。', out);
return out;
}
saveKey(n) { return 'wakusei-zukan-save-v1-slot' + n; }
readSave(n) {
try {
const d = JSON.parse(window.localStorage.getItem(this.saveKey(n)));
return d && d.v === 1 ? d : null;
} catch (err) { return null; }
}
readAll(migrate) {
if (migrate) {
try {
const ls = window.localStorage, old = ls.getItem('wakusei-zukan-save-v1');
if (old) { if (!ls.getItem(this.saveKey(1))) ls.setItem(this.saveKey(1), old); ls.removeItem('wakusei-zukan-save-v1'); }
} catch (err) {}
}
return [1, 2, 3].map((n) => this.readSave(n));
}
latest(saves) {
let best = 1, t = -1;
saves.forEach((d, i) => { if (d && Number(d.t) > t) { t = Number(d.t); best = i + 1; } });
return best;
}
snap(o) { return { ch: o.ch, face: o.face || null, gear: o.gear, own: o.own, prog: o.prog, sel: o.sel, at: o.mode === 'surface' || o.mode === 'landing' ? 'surface' : 'browse' }; }
writeSave() {
const st = this.state;
this._sig = JSON.stringify(this.snap(st));
try {
window.localStorage.setItem(this.saveKey(st.slot), JSON.stringify({ v: 1, ...this.snap(st), x: Math.round(st.x), y: Math.round(st.y), t: Date.now() }));
return true;
} catch (err) { return false; }
}
componentDidMount() {
this.sync({});
if (window.PlanetSprites) window.PlanetSprites.onready = () => { if (this.state.mode === 'surface' && !this._raf) this.frame(0, true); };
window.addEventListener('resize', () => { if (this.state.mode === 'surface' && !this._raf) this.frame(0, true); else if (this.state.mode === 'browse') this.forceUpdate(); });
}
componentDidUpdate(props, prev) {
const st = this.state;
this.sync(prev || {});
if (st.mode === 'title') return;
if (JSON.stringify(this.snap(st)) !== this._sig) this.writeSave();
if (st.mode === 'surface' && !st.gearOpen && !this._raf && this._w && !this.reduced()) this.run();
}
// ---------------------------------------------------------------- 演出とのつなぎ（fx.js / audio.js / planets3d.js）
// どの部品も、なくてもゲームは動く
fx(name, d) { const FX = window.PlanetFX; if (FX && this.state.mode === 'surface') FX.surface.emit(name, d); }
sfx(name, opts) { const A = window.PlanetAudio; if (A && A.sfx) { try { A.sfx(name, opts); } catch (err) {} } }
rgb(hex) { const n = parseInt(String(hex).slice(1), 16); return ((n >> 16) & 255) + ',' + ((n >> 8) & 255) + ',' + (n & 255); }
accent() { const p = this.data().find((q) => q.id === this.state.sel); return p ? p.accent : '#FFFFFF'; }
wire() { const FX = window.PlanetFX; if (FX) FX.surface.attach(this._fxU || null, this._fxO || null); }
banner(top, main) {
clearTimeout(this._bt);
this._bk = (this._bk || 0) + 1;
this.setState({ banner: { k: this._bk, top, main } });
this._bt = setTimeout(() => this.setState({ banner: null }), 3700);
}
// 画面が変わったら、音・背景・3D の惑星に知らせる
sync(prev) {
const st = this.state, FX = window.PlanetFX, A = window.PlanetAudio, G = window.Planets3D;
const key = st.mode + ':' + (st.sel || '');
if (key !== this._sceneKey) {
this._sceneKey = key;
const name = st.mode === 'browse' ? (st.sel ? 'detail' : 'browse') : st.mode;
if (A && A.scene) { try { A.scene(name, { planet: st.sel }); } catch (err) {} }
if (FX) { FX.space.setActive(st.mode !== 'surface'); FX.space.mood(st.sel && st.mode !== 'title' ? this.rgb(this.accent()) : null, st.sel && st.mode !== 'title' ? 0.34 : 0.55); }
if (G && G.refresh) { try { G.refresh(); } catch (err) {} }
}
if (st.mode === 'surface' && this._w) {
if (prev.mode !== 'surface' || this._fxFor !== this._w) {
this._fxFor = this._w;
this._step = null;
if (FX) { FX.surface.begin(st.sel, { accent: this.rgb(this.accent()), coast: this._w.coast }); if (this._cine) FX.surface.emit('cloudbreak', { rgb: this.rgb(this._w.fog) }); }
this.frame(0, true);
} else if (!this._raf) this.frame(0, true);
} else this._fxFor = null;
const act = st.mode === 'surface' ? this._active : null;
if (act !== this._shown) {
this._shown = act;
if (act != null && this._w) { const m = this._w.marks[act]; if (m.kind === 'alien') { this.sfx('talk'); this.fx('talk', { x: m.x, y: m.y }); } else this.sfx('open'); }
}
}
// カメラ。主人公を少し先回りして、なめらかに追う
camera(dt, snap) {
const el = this._scene, st = this.state;
if (!el || !this._camA || !this._camB) return null;
const vw = el.clientWidth, vh = el.clientHeight;
if (!vw || !vh) return null;
const cover = Math.max(vw / 3200, vh / 2000);
const chased = (this._foes || []).some((f) => f.mode === 'chase');
const base = vw < 700 ? 0.84 : vw >= 1000 ? 1.12 : 1;   // 広い画面では少し寄って、キャラクターを大きく見せる
const want = Math.max(cover, base * (chased ? 0.92 : 1));
const r = st.rot * Math.PI / 180, ahead = st.walking ? 64 : 0;
const tx0 = st.x + Math.sin(r) * ahead, ty0 = st.y - Math.cos(r) * ahead;
let cam = this._cam;
if (!cam || snap) cam = this._cam = { x: tx0, y: ty0, z: this._cine ? this._cam ? this._cam.z : cover : want };
else if (!this._cine) {
const k = 1 - Math.exp(-dt * 4.2);
cam.x += (tx0 - cam.x) * k; cam.y += (ty0 - cam.y) * k;
cam.z += (want - cam.z) * (1 - Math.exp(-dt * 2.4));
}
cam.z = Math.max(cover, cam.z);
const hw = vw / 2 / cam.z, hh = vh / 2 / cam.z;
const cx = Math.min(3200 - hw, Math.max(hw, cam.x)), cy = Math.min(2000 - hh, Math.max(hh, cam.y));
const FX = window.PlanetFX, sh = FX && !this.reduced() ? FX.surface.shakeOffset() : [0, 0];
const tx = vw / 2 - cx * cam.z + sh[0], ty = vh / 2 - cy * cam.z + sh[1];
const tf = 'translate3d(' + tx.toFixed(2) + 'px,' + ty.toFixed(2) + 'px,0) scale(' + cam.z.toFixed(4) + ')';
this._camA.style.transform = tf; this._camB.style.transform = tf;
return (this._view = { tx, ty, z: cam.z, vw, vh });
}
// 1 コマぶんのカメラとエフェクト
frame(dt, snap) {
const v = this.camera(dt, snap), FX = window.PlanetFX, st = this.state, w = this._w;
if (!v || !FX || !w) return;
const pr = st.prog[st.sel] || { found: {}, got: {}, done: false };
const ready = Object.keys(pr.got).length >= 3 && !pr.done;
FX.surface.frame(dt, { tx: v.tx, ty: v.ty, z: v.z, vw: v.vw, vh: v.vh, px: st.x, py: st.y, rot: st.rot, moving: st.walking, swim: st.swim, gas: !!w.gas, jet: !!this.loadout().jet, cine: !!this._cine,
items: w.items.map((it, i) => ({ x: it.x, y: it.y, got: !!pr.got[i] })),
marks: w.marks.map((m, i) => ({ x: m.x, y: m.y, found: !!pr.found[i], ready: m.kind === 'alien' && ready })) });
this.paint(dt, v, pr);
}
// 着陸の演出のあいだに、その惑星の絵を 1 回ずつ描いて控えを作っておく（地表で最初の 1 コマが引っかからないように）
warm(id) {
const S = window.PlanetSprites;
if (!S || typeof document === 'undefined') return;
const cv = document.createElement('canvas'); cv.width = cv.height = 8;
const ctx = cv.getContext('2d'), k = Math.min(window.devicePixelRatio || 1, 2), z = window.innerWidth < 700 ? 0.84 : window.innerWidth >= 1000 ? 1.12 : 1;
const jobs = [['wreck', id, {}], ['alien', id, { near: 0 }], ['item', id, {}], ['foe', id, { rot: 90, moving: 1, alert: 0 }], ['hero', null, { rot: 90, look: this.loadout() }]];
jobs.forEach((j, i) => setTimeout(() => {
if (this.state.sel !== id) return;
const q = k * z * (j[0] === 'hero' ? 1.28 : 1);
ctx.setTransform(q, 0, 0, q, 4, 4);
try { S.draw(ctx, j[0], j[1], { t: 0, seed: 1, ...j[2] }); } catch (err) {}
}, 500 + i * 320));
}
// キャラクター・宇宙人・敵・アイテム・探査機を 1 枚の canvas に描く（絵は sprites*.js）
paint(dt, v, pr) {
const S = window.PlanetSprites, cv = this._ent, st = this.state, w = this._w;
if (!S || !cv) return;
const k = Math.min(window.devicePixelRatio || 1, 2), W = Math.round(v.vw * k), H = Math.round(v.vh * k);
if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
const ctx = cv.getContext('2d'), id = st.sel, t = this.reduced() ? 0 : performance.now() / 1000;
ctx.setTransform(1, 0, 0, 1, 0, 0);
ctx.clearRect(0, 0, W, H);
const x0 = -v.tx / v.z - 140, y0 = -v.ty / v.z - 140, x1 = (v.vw - v.tx) / v.z + 140, y1 = (v.vh - v.ty) / v.z + 140;
const list = [], add = (kind, x, y, o, base) => { if (x > x0 && x < x1 && y > y0 && y < y1) list.push({ kind, x, y, o, base: base === undefined ? y : base }); };
const al = w.marks[1], wr = w.marks[2];
add('wreck', wr.x, wr.y, { t, seed: 2 }, wr.y - 30);
const ad = Math.hypot(st.x - al.x, st.y - al.y) || 1;
add('alien', al.x, al.y, { t, seed: 1, near: Math.max(0, Math.min(1, 1 - (Math.hypot(al.x - st.x, al.y + 56 - st.y) - 110) / 220)), happy: pr.done ? 1 : 0, dx: (st.x - al.x) / ad, dy: (st.y - al.y) / ad }, al.y + 30);
w.items.forEach((it, i) => { if (!pr.got[i]) add('item', it.x, it.y, { t, seed: i * 7 + 3 }); });
const ball = w.foe.ball;
(this._foes && this._foes.w === w ? this._foes : []).forEach((f, i) => {
f.al = (f.al || 0) + ((f.mode === 'chase' ? 1 : 0) - (f.al || 0)) * Math.min(1, dt * 6);
add('foe', f.x, f.y, { t, seed: i + 11, rot: ball ? 12 * Math.sin(f.rot * Math.PI / 180) : f.rot, heading: f.rot, moving: 1, alert: f.al }, f.y + (w.gas ? 40 : 0));
});
const hero = S.has('hero', null) && !this._cine;
if (hero) {
const lo = this.loadout(), gas = !!w.gas;
list.push({ kind: 'hero', x: st.x, y: st.y, base: st.y + 6, o: { t, rot: st.rot, moving: st.walking ? 1 : 0, step: st.phase * (4 + 7 * Math.sqrt(w.grav)), swim: st.swim, glider: gas, jet: !!lo.jet && st.walking, lowG: !gas && w.grav < 0.5, hurt: Math.max(0, Math.min(1, (st.inv - 1.2) * 2)), look: lo } });
}
list.sort((a, b) => a.base - b.base);
const drop = this._landed ? Math.min(1, (performance.now() - this._landed) / 600) : 1;
for (const e of list) {
ctx.setTransform(k * v.z, 0, 0, k * v.z, k * (e.x * v.z + v.tx), k * (e.y * v.z + v.ty));
ctx.globalAlpha = 1;
if (e.kind === 'hero') {
ctx.scale(1.28, 1.28);   // 主人公は少し大きく描いて、細部が見えるようにする
if (st.inv > 0 && Math.floor(st.inv * 9) % 2 === 0) ctx.globalAlpha = 0.4;
if (drop < 1) { const q = 1 - drop, s = 1 + 1.8 * q * q; ctx.scale(s, s); ctx.globalAlpha *= Math.min(1, drop * 2.5); }
}
S.draw(ctx, e.kind, e.kind === 'hero' ? null : id, e.o);
}
ctx.globalAlpha = 1;
this.portrait(S, k, t);
}
// 左下の顔。ひろう・ぶつかる・見つかる・話す、で表情が変わる
portrait(S, k, t) {
const cv = this._face, st = this.state;
if (!cv || !S.has('face', null)) return;
const w = cv.clientWidth, h = cv.clientHeight;
if (!w || !h) return;
const W = Math.round(w * k), H = Math.round(h * k);
if (cv.width !== W || cv.height !== H) { cv.width = W; cv.height = H; }
const ctx = cv.getContext('2d'), s = Math.min(w, h) / 100, now = performance.now();
const fade = (at, ms) => (at ? Math.max(0, Math.min(1, 1 - (now - at) / ms)) : 0), rise = (v) => Math.max(0, Math.min(1, v));
ctx.setTransform(1, 0, 0, 1, 0, 0);
ctx.clearRect(0, 0, W, H);
ctx.setTransform(k * s, 0, 0, k * s, W / 2, H / 2);
const chased = (this._foes || []).some((f) => f.mode === 'chase');
this._alertV = (this._alertV || 0) + ((chased ? 1 : 0) - (this._alertV || 0)) * 0.12;
S.draw(ctx, 'face', null, { t, look: this.loadout(), happy: this._happyAt > now ? 1 : rise(fade(this._happyAt, 1800) * 1.6), hurt: rise(fade(this._hurtAt, 900) * 1.5), alert: this._alertV, talk: this._active === 1 ? 1 : 0 });
}
// 着陸の後半：上空から着陸地点へズームする
cinema(dt) {
const c = this._cine, el = this._scene, w = this._w;
if (!el || !this._cam) { this.camera(0, true); if (!this._cam) return true; }
c.t += dt;
const cover = Math.max(el.clientWidth / 3200, el.clientHeight / 2000) * 1.02, end = el.clientWidth < 700 ? 0.84 : el.clientWidth >= 1000 ? 1.12 : 1;
const p = Math.min(1, c.t / c.dur), e = 1 - Math.pow(1 - p, 2.2);
this._cam.x = w.start[0]; this._cam.y = w.start[1];
this._cam.z = cover * Math.pow(Math.max(end, cover) / cover, e);
if (p >= 1) {
this._cine = null;
this._landed = performance.now();
this.setState({ cine: false });
const p0 = this.data().find((q) => q.id === this.state.sel);
this.fx(w.gas ? 'respawn' : 'touchdown', { x: w.start[0], y: w.start[1] });
this.sfx('touchdown');
this.banner(p0.en + ' — ' + (w.gas ? 'GLIDING' : 'LANDED'), w.place);
}
return true;
}
// 着陸の前半が終わったら地表へ。地形の画像が読めるまでは待つ（最長で約 3 秒）
arrive(force) {
if (this.state.mode !== 'landing') return;
const L = this._landing || {};
if (!force && !L.ready && performance.now() - L.t0 < 6400) { this._t = setTimeout(() => this.arrive(), 120); return; }
clearTimeout(this._t);
this._cine = { t: 0, dur: 3.3 };
this._cined = true;
this._cam = null;
this.setState({ mode: 'surface' });
this.run();
}
fresh() { return { sel: null, mode: 'browse', x: 360, y: 1050, rot: 90, walking: false, swim: false, phase: 0, dismissed: null, toast: '', hp: 3, inv: 0, et: 0, gearOpen: false, ch: 0, face: null, gear: { helmet: 'std', suit: 'std', pack: 'std', boots: 'std' }, own: {}, prog: {}, confirmNew: false, foes: null, cine: false, banner: null }; }
newGame() {
this.halt();
const next = this.fresh();
this._sig = JSON.stringify(this.snap(next));
this.setState(next);
}
erase() {
try { window.localStorage.removeItem(this.saveKey(this.state.slot)); } catch (err) {}
this.setState({ confirmNew: false, saves: this.readAll() });
}
resume() {
const d = this.readSave(this.state.slot);
if (!d) { this.newGame(); return; }
this.halt();
const next = this.fresh();
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
next.own = obj(d.own);
next.ch = this.chars()[d.ch] ? d.ch : 0;
next.face = this.faces().some((f) => f.id === d.face) ? d.face : null;
this.catalog().forEach((s) => {
const o = s.opts.find((q) => q.id === obj(d.gear)[s.slot]);
if (o && (!o.from || next.own[o.id])) next.gear[s.slot] = o.id;
});
this.data().forEach((p) => {
const q = obj(d.prog)[p.id];
if (q) next.prog[p.id] = { found: obj(q.found), got: obj(q.got), done: !!q.done };
});
next.sel = this.data().some((p) => p.id === d.sel) ? d.sel : null;
if (next.sel && d.at === 'surface' && isFinite(d.x) && isFinite(d.y)) {
const q = this.bound(Number(d.x), Number(d.y));
next.mode = 'surface'; next.x = q[0]; next.y = q[1];
}
this._sig = JSON.stringify(this.snap(next));
this.setState(next);
}
reduced() { return typeof window !== 'undefined' && !!window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches; }
halt() { clearTimeout(this._t); if (this._raf) cancelAnimationFrame(this._raf); this._raf = null; this._keys = {}; this._target = null; this._stick = null; this._pd = null; this._drag = false; this._cine = null; this._cined = false; }
run() { if (!this._raf) { this._last = performance.now(); this._raf = requestAnimationFrame(this.tick); } }
touch(x, y) {
const st = this.state, w = this._w, id = st.sel;
const pr = st.prog[id] || { found: {}, got: {}, done: false };
let found = pr.found, got = pr.got, toast = null, near = null;
w.marks.forEach((m, i) => { if (Math.hypot(m.x - x, m.y - y) < 120) near = i; });
if (near !== null && !found[near]) { found = { ...found, [near]: true }; this.fx('discover', { x: w.marks[near].x, y: w.marks[near].y }); this.sfx('discover'); }
w.items.forEach((it, i) => {
if (got[i] || Math.hypot(it.x - x, it.y - y) > 38) return;
got = { ...got, [i]: true };
this._happyAt = performance.now(); this.fx('pickup', { x: it.x, y: it.y }); this.sfx('pickup', { index: Object.keys(got).length });
toast = w.item.n + 'を手に入れた（' + Object.keys(got).length + ' / 3）。' + w.item.d;
});
const out = { dismissed: near === null ? null : st.dismissed };
if (found !== pr.found || got !== pr.got) out.prog = { ...st.prog, [id]: { ...pr, found, got } };
if (toast) this.say(toast, out);
return out;
}
say(text, out) {
clearTimeout(this._tt);
this._tt = setTimeout(() => this.setState({ toast: '' }), 6000);
if (out) out.toast = text; else this.setState({ toast: text });
}
bound(x, y) { return [Math.min(3150, Math.max(50, x)), Math.min(1950, Math.max(50, y))]; }
sim(dt) {
const st = this.state, w = this._w, lo = this.loadout(), k = this._keys || {};
let dx = (k.r ? 1 : 0) - (k.l ? 1 : 0), dy = (k.d ? 1 : 0) - (k.u ? 1 : 0);
if (!dx && !dy && this._stick) { dx = this._stick[0]; dy = this._stick[1]; }
if (dx || dy) this._target = null;
else if (this._target) {
const gx = this._target[0] - st.x, gy = this._target[1] - st.y, d = Math.hypot(gx, gy);
if (d < 6) this._target = null; else { dx = gx / d; dy = gy / d; }
}
const len = Math.hypot(dx, dy), moving = len > 0;
if (moving) { dx /= len; dy /= len; }
const swim = !!w.coast && st.x > w.coast(st.y);
const sp = 250 * lo.speed * (swim ? 0.55 : 1);
const wind = w.windPx && moving ? (Math.floor(st.y / 250) % 2 === 0 ? 1 : -1) * w.windPx * lo.wind : 0;
const q = this.bound(st.x + (dx * sp + wind) * dt, st.y + dy * sp * dt);
const et = st.et + dt, inv = Math.max(0, st.inv - dt);
const spotted = this.prowl(dt, q[0], q[1], inv);
const hit = this.clash(q[0], q[1], inv);
const out = this.touch(q[0], q[1]);
if (moving && !w.gas) {
const n = Math.floor((st.phase + dt) * (4 + 7 * Math.sqrt(w.grav)) / Math.PI);
if (n !== this._step) {
this._step = n;
const surface = swim ? 'water' : { earth: 'grass', mars: 'sand', uranus: 'ice' }[st.sel] || 'rock';
this.fx('step', { x: q[0], y: q[1], rot: Math.atan2(dx, -dy) * 180 / Math.PI, foot: n % 2, surface, hop: w.grav < 0.5 });
this.sfx('step', { surface });
}
}
const A = window.PlanetAudio;
if (A && A.set && (this._at = (this._at || 0) + 1) % 6 === 0) {
try {
A.set('speed', moving ? 1 : 0);
A.set('danger', this.pack().some((f) => f.mode === 'chase') ? 1 : 0);
if (w.coast) A.set('sea', Math.max(0, 1 - Math.abs(q[0] - w.coast(q[1])) / 700));
if (w.windPx) A.set('wind', Math.min(1, 0.35 + w.windPx / 160 + (moving ? 0.15 : 0)));
} catch (err) {}
}
if (spotted && !hit && !out.toast) this.say(w.foe.n + 'に見つかった! はなれるか、宇宙人や探査機のそばへにげましょう。', out);
this.setState({ x: q[0], y: q[1], rot: moving ? Math.atan2(dx, -dy) * 180 / Math.PI : st.rot, walking: moving, swim, phase: moving ? st.phase + dt : 0, et, inv, ...out, ...(hit || {}), foes: this.view() });
return !this.reduced();
}
hop(x, y, rot) {
const q = this.bound(x, y), w = this._w;
this.setState({ x: q[0], y: q[1], rot: rot === undefined ? this.state.rot : rot, walking: false, swim: !!w.coast && q[0] > w.coast(q[1]), phase: 0, inv: 0, ...this.touch(q[0], q[1]), ...(this.clash(q[0], q[1], 0) || {}), foes: this.view() });
}
walkTo(x, y) {
if (this.reduced()) { this.hop(x, y); return; }
this._target = this.bound(x, y);
this.run();
}
stars(count, twinkle) {
const key = count + ':' + twinkle;
if (this._starKey === key) return this._stars;
let t = 20261226;
const rnd = () => { t += 0x6D2B79F5; let r = Math.imul(t ^ (t >>> 15), 1 | t); r ^= r + Math.imul(r ^ (r >>> 7), 61 | r); return ((r ^ (r >>> 14)) >>> 0) / 4294967296; };
const list = [];
for (let i = 0; i < count; i++) {
const big = rnd() > 0.9;
list.push({ x: (rnd() * 100).toFixed(2), y: (rnd() * 100).toFixed(2), r: big ? 2 : 1, o: (0.25 + rnd() * 0.6).toFixed(2), cls: twinkle && rnd() > 0.7 ? 'tw' : '' });
}
this._starKey = key;
this._stars = list;
return list;
}
renderVals() {
const st = this.state;
const selId = st.sel;
const top = () => { if (typeof window !== 'undefined') window.scrollTo(0, 0); };
const FX = typeof window !== 'undefined' ? window.PlanetFX : null;
const go = (id) => () => { this.halt(); if (FX && id && st.mode === 'browse') FX.space.warp(700, 0.5); this.setState({ sel: id, mode: 'browse', cine: false, banner: null }); top(); };
const TILT = { mercury: 2, venus: 3, earth: 20, mars: 22, jupiter: 3, saturn: 16, uranus: 98, neptune: 28 };
const SPIN = { mercury: 150, venus: 170, earth: 64, mars: 68, jupiter: 40, saturn: 48, uranus: 76, neptune: 60 };
const GS = { mercury: 52, venus: 74, earth: 78, mars: 60, jupiter: 124, saturn: 100, uranus: 92, neptune: 88 };
const BOX = { mercury: 70, venus: 90, earth: 120, mars: 84, jupiter: 230, saturn: 282, uranus: 112, neptune: 110 };
const MOONS = {
earth: [{ i: 0, ja: '月', en: 'MOON', km: '3,474 km', r: 0.98, s: 0.2, lr: 0.74, ls: 0.2, T: 36, ph: 0.62, note: '地球のただ1つの衛星。いつも同じ面を地球に向けています。' }],
mars: [{ i: 1, ja: 'フォボス', en: 'PHOBOS', km: '約22 km', r: 0.72, s: 0.07, lr: 0.68, ls: 0.1, T: 9, ph: 0.1, note: '火星のすぐ近くを、約7時間40分で1周します。大きなクレーター「スティックニー」があります。' },
{ i: 2, ja: 'ダイモス', en: 'DEIMOS', km: '約12 km', r: 0.92, s: 0.055, lr: 0.76, ls: 0.085, T: 22, ph: 0.55, note: 'フォボスより小さく、なめらかな表面をもつ衛星です。' }],
jupiter: [{ i: 3, ja: 'イオ', en: 'IO', km: '3,643 km', r: 0.64, s: 0.075, lr: 0.6, ls: 0.075, T: 12, ph: 0.15, note: '太陽系でもっとも火山活動がはげしい天体です。' },
{ i: 4, ja: 'エウロパ', en: 'EUROPA', km: '3,122 km', r: 0.76, s: 0.066, lr: 0.68, ls: 0.066, T: 19, ph: 0.7, note: '氷の殻の下に、液体の海があると考えられています。' },
{ i: 5, ja: 'ガニメデ', en: 'GANYMEDE', km: '5,268 km', r: 0.9, s: 0.105, lr: 0.75, ls: 0.1, T: 30, ph: 0.4, note: '太陽系で最大の衛星。水星よりも大きな直径をもちます。' },
{ i: 6, ja: 'カリスト', en: 'CALLISTO', km: '4,821 km', r: 1.06, s: 0.095, lr: 0.82, ls: 0.092, T: 46, ph: 0.88, note: 'クレーターにびっしりおおわれた、古い表面をもつ衛星です。' }],
saturn: [{ i: 7, ja: 'ミマス', en: 'MIMAS', km: '396 km', r: 1.18, s: 0.045, T: 12, ph: 0.3, note: '直径の約3分の1もある大クレーター「ハーシェル」が目印です。' },
{ i: 8, ja: 'エンケラドス', en: 'ENCELADUS', km: '504 km', r: 1.22, s: 0.05, lr: 1.2, ls: 0.05, T: 16, ph: 0.8, note: '南極の割れ目から、氷の粒と水蒸気をふき出しています。' },
{ i: 9, ja: 'レア', en: 'RHEA', km: '1,527 km', r: 1.26, s: 0.07, lr: 1.27, ls: 0.07, T: 26, ph: 0.05, note: '土星で2番目に大きい、氷と岩の衛星です。' },
{ i: 10, ja: 'タイタン', en: 'TITAN', km: '5,150 km', r: 1.3, s: 0.13, lr: 1.34, ls: 0.12, T: 40, ph: 0.52, note: '厚い窒素の大気をもち、地表にメタンの湖や川があります。' }],
uranus: [{ i: 11, ja: 'ミランダ', en: 'MIRANDA', km: '472 km', r: 0.66, s: 0.04, T: 12, ph: 0.2, note: '太陽系でも最大級の断崖など、つぎはぎのような地形をもちます。' },
{ i: 12, ja: 'アリエル', en: 'ARIEL', km: '1,158 km', r: 0.76, s: 0.075, lr: 0.7, ls: 0.08, T: 18, ph: 0.75, note: '天王星の大きな衛星のなかで、もっとも明るい表面をもちます。' },
{ i: 13, ja: 'チタニア', en: 'TITANIA', km: '1,577 km', r: 0.9, s: 0.09, lr: 0.86, ls: 0.095, T: 30, ph: 0.45, note: '天王星で最大の衛星。長い峡谷が走っています。' },
{ i: 14, ja: 'オベロン', en: 'OBERON', km: '1,523 km', r: 0.98, s: 0.088, T: 42, ph: 0.95, note: 'クレーターの多い、天王星でもっとも外側の大きな衛星です。' }],
neptune: [{ i: 15, ja: 'プロテウス', en: 'PROTEUS', km: '約420 km', r: 0.66, s: 0.045, T: 12, ph: 0.3, note: 'いびつな形をした、暗い色の衛星です。' },
{ i: 16, ja: 'トリトン', en: 'TRITON', km: '2,707 km', r: 0.92, s: 0.14, lr: 0.8, ls: 0.14, T: 30, ph: 0.7, retro: true, note: '海王星の自転と逆向きに公転する、めずらしい大型衛星です。' }]
};
const FLAT = { saturn: 0.29, uranus: 0.28 };
const orbits = (id, list) => (MOONS[id] || []).filter((m) => !list || m.lr).map((m) => {
const R = list ? m.lr : m.r, S = list ? m.ls : m.s;
return { ja: m.ja, en: m.en, km: m.km, note: m.note, tilt: TILT[id], back: -TILT[id], r: (R * 100).toFixed(1), s: (S / R * 100).toFixed(1), ar: (1 / (FLAT[id] || 0.24)).toFixed(2) + ' / 1',
T: m.T + 's', h: m.T / 2 + 's', d0: (-m.ph * m.T).toFixed(2) + 's', d1: (-m.ph * m.T - m.T / 4).toFixed(2) + 's', dir: m.retro ? 'alternate-reverse' : 'alternate', bp: (m.i / 16 * 100).toFixed(3) + '%' };
});
const vwN = typeof window !== 'undefined' ? window.innerWidth : 1200;
const U = Math.max(0.56, Math.min(1, vwN < 900 ? (vwN - 64) / 740 : (vwN - 84) / 1104));
const planets = this.data().map((p, i) => ({
...p,
ring: !!p.ring,
size: Math.round(GS[p.id] * U),
gl: 'gl gl-' + p.id,
tx: 'gx gx-' + p.id,
tilt: TILT[p.id],
spin: SPIN[p.id] + 's',
spinS: SPIN[p.id],
dir: p.id === 'venus' ? 'reverse' : 'normal',
gw: p.ring ? '250%' : '108.7%',
gh: p.ring ? '125%' : '108.7%',
ds: p.ring ? 0.64 : 1,
cw: p.ring ? '250%' : '125%',
ch: '125%',
lw: p.ring ? '250vmin' : '125vmin',
lm: p.ring ? '-62.5vmin 0 0 -125vmin' : '-62.5vmin 0 0 -62.5vmin',
sdir: p.id === 'venus' ? '-1' : '1',
delay: (0.15 + i * 0.07).toFixed(2) + 's',
bob: (-i * 1.7).toFixed(1) + 's',
ml: orbits(p.id, true),
md: orbits(p.id, false),
noMoons: !(MOONS[p.id] || []).length,
no: String(i + 1).padStart(2, '0'),
box: Math.max(62, Math.round(BOX[p.id] * U)),
enShow: U >= 0.75,
rowH: Math.round(184 * U),
dot: p.accent,
dotRing: p.id === selId ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0)',
pick: go(p.id)
}));
const idx = Math.max(0, planets.findIndex((p) => p.id === selId));
const n = planets.length;
const sel = planets[idx];
const src = this.world(sel, idx);
if (st.mode !== 'browse') this._w = src;
const lo = this.loadout();
const gas = !!src.gas;
const pr = st.prog[sel.id] || { found: {}, got: {}, done: false };
const cat = this.catalog();
let gift = null;
cat.forEach((s) => s.opts.forEach((o) => { if (o.id === src.gift) gift = { ...o, slot: s.slot }; }));
const gotCount = Object.keys(pr.got).length;
let near = null;
src.marks.forEach((m, i) => { if (Math.hypot(m.x - st.x, m.y - st.y) < 120) near = i; });
const active = near !== null && st.dismissed !== near && !st.cine ? near : null;
this._active = active;
const marks = src.marks.map((m, i) => ({
title: m.t, x: m.x, y: m.y, kind: m.kind === 'lm' ? 'POINT' : m.kind === 'alien' ? 'ALIEN' : 'PROBE',
pad: m.kind === 'lm' ? 0 : m.kind === 'alien' ? 70 : 78,
dotO: m.kind === 'lm' ? 1 : 0,
chipLine: active === i ? 'rgba(255,255,255,0.9)' : 'rgba(255,255,255,0.3)',
dotCls: pr.found[i] ? '' : 'pu',
dotBg: pr.found[i] ? '#FFFFFF' : 'rgba(255,255,255,0.15)',
open: (e) => { e.stopPropagation(); this.setState({ dismissed: null }); this.walkTo(m.x, m.y + 56); }
}));
let card = { tag: '', title: '', body: '', can: false, act: null, actLabel: '', pic: false, cls: src.sp, pos: '0%', kind: 'alien' };
if (active !== null) {
const m = src.marks[active];
if (m.kind === 'lm') card = { ...card, tag: 'POINT 0' + m.no, title: m.t, body: m.b };
else if (m.kind === 'wreck') card = { ...card, pic: true, pos: '33.333%', kind: 'wreck', tag: m.real ? '探査機　実在の記録' : '探査機　架空', title: m.t, body: m.b };
else {
const ready = gotCount >= 3 && !pr.done;
card = {
...card, pic: true,
tag: src.alien.k + '　架空の宇宙人', title: src.alien.n, can: ready, actLabel: src.item.n + 'をわたす',
body: pr.done ? 'ありがとう! 「' + gift.name + '」は「キャラクターと装備」からいつでも変えられるよ。'
: ready ? src.item.n + 'を3つ見つけたんだね! お礼に「' + gift.name + '」をあげよう。'
: src.alien.hello + ' ' + src.item.n + 'を3つ集めてきてくれたら、「' + gift.name + '」をあげるよ。（いま ' + gotCount + ' / 3）',
act: (e) => {
e.stopPropagation();
const s2 = this.state;
const p2 = s2.prog[sel.id] || pr;
this.setState({ own: { ...s2.own, [gift.id]: true }, gear: { ...s2.gear, [gift.slot]: gift.id }, prog: { ...s2.prog, [sel.id]: { ...p2, done: true } } });
this._happyAt = performance.now() + 1600; this.fx('gift', { x: src.marks[1].x, y: src.marks[1].y }); this.sfx('gift');
this.banner('QUEST COMPLETE', '「' + gift.name + '」を手に入れた');
this.say('「' + gift.name + '」を手に入れて、装備しました。');
}
};
}
}
const foes = st.mode === 'browse' || st.mode === 'title' || this._w !== src ? [] : (this._foes && this._foes.w === src && st.foes) || this.view();
const how = '矢印キー、行きたい場所のタップ、画面をなぞる操作で' + (gas ? '進めます。地面がないので、グライダーで雲の上をすべります。' + (src.windPx >= 100 ? '進むあいだ、帯ごとに向きの変わる強い風に流されます。' : '進むあいだ、雲の帯ごとに向きの変わる風に流されます。') : '歩けます。' + (src.grav < 0.5 ? '重力は地球の約4割。はずむように歩きます。' : src.coast ? '海の中では、泳ぐので遅くなります。' : '')) + ' アイテムの近くにいる' + src.foe.n + '（架空の生きもの）は、見つけると追いかけてきます。ぶつかると体力がへります。';
const w = {
place: src.place, fog: src.fog, g: src.g, temp: src.temp, press: src.press, skyText: src.skyText,
base: src.base, tex: src.tex, under: src.under, over: src.over,
foes: foes.map((f) => ({ x: f.x.toFixed(1), y: f.y.toFixed(1), rot: f.rot.toFixed(1), cls: src.sp, ao: f.alert ? 1 : 0, glow: f.alert ? 'drop-shadow(0 0 10px rgba(255,90,70,0.9))' : 'drop-shadow(0 6px 6px rgba(0,0,0,0.45))' })),
cine: st.cine, cineCls: st.cine ? 'cine' : this._cined ? '' : 'fd', danger: foes.some((f) => f.alert) ? 1 : 0,
status: gas ? 'GLIDING' : 'LANDED',
itemName: src.item.n,
marks,
items: src.items.map((it, i) => ({ x: it.x, y: it.y, o: pr.got[i] ? 0 : 1, cls: src.sp + ' br', d: (-i * 0.8) + 's' })),
dots: src.marks.map((m, i) => ({ x: m.x / 32, y: m.y / 20, s: 6, m: -3, r: '50%', bg: pr.found[i] ? '#FFFFFF' : 'rgba(255,255,255,0.4)' }))
.concat(src.items.map((it, i) => ({ x: it.x / 32, y: it.y / 20, s: 4, m: -2, r: '1px', bg: pr.got[i] ? 'rgba(255,255,255,0)' : sel.accent })))
.concat(foes.map((f) => ({ x: (f.x / 32).toFixed(2), y: (f.y / 20).toFixed(2), s: 5, m: -2.5, r: '50%', bg: f.alert ? '#FFFFFF' : '#FF6A5A' })))
};
const ang = st.phase * (4 + 7 * Math.sqrt(src.grav));
const sw = st.walking && !gas ? Math.sin(ang) : 0;
const c = {
x: st.x.toFixed(1), y: st.y.toFixed(1), rot: st.rot.toFixed(1),
sc: (1.18 * (st.walking && !gas && src.grav < 0.5 ? 1 + 0.16 * Math.abs(Math.sin(ang / 2)) : st.swim ? 0.86 : 1)).toFixed(3),
fl: (8 - sw * 6).toFixed(1), fr: (8 + sw * 6).toFixed(1),
al: (13 + sw * 4).toFixed(1), ar: (13 - sw * 4).toFixed(1),
o: st.inv > 0 && Math.floor(st.inv * 9) % 2 === 0 ? 0.35 : 1,
show: !st.cine,
dom: !st.cine && !(typeof window !== 'undefined' && window.PlanetSprites && window.PlanetSprites.has('hero', null)),
jet: lo.jet && st.walking,
floater: gas,
mx: (st.x / 32).toFixed(2), my: (st.y / 20).toFixed(2)
};
const pname = (id) => (planets.find((p) => p.id === id) || {}).ja || '';
const closeGear = (e) => {
if (e) e.stopPropagation();
this.setState({ gearOpen: false });
setTimeout(() => { if (this._scene && this.state.mode === 'surface') { try { this._scene.focus({ preventScroll: true }); } catch (err) {} this.run(); } }, 0);
};
const count = (d, k) => (d.prog && typeof d.prog === 'object' ? Object.values(d.prog) : []).reduce((n, q) => n + (q && q[k] && typeof q[k] === 'object' ? Object.keys(q[k]).filter((i) => q[k][i] && (k !== 'found' || i !== '1')).length : 0), 0);
const cur = st.saves[st.slot - 1] || null;
const title = {
saturn: planets[5].bg, jupiter: planets[4].bg,
no: st.slot,
plain: !!cur && !st.confirmNew, confirm: !!cur && st.confirmNew, none: !cur,
label: cur ? 'つづきから' : 'はじめる',
slots: st.saves.map((d, i) => {
const on = st.slot === i + 1;
const pl = d ? planets.find((q) => q.id === d.sel) : null;
const dt = d ? new Date(d.t) : null;
const when = dt && !isNaN(dt) ? (dt.getMonth() + 1) + '月' + dt.getDate() + '日 ' + dt.getHours() + ':' + String(dt.getMinutes()).padStart(2, '0') : '';
return {
no: i + 1, on: on ? 'true' : 'false',
where: !d ? 'からっぽ' : !pl ? '惑星の一覧' : d.at === 'surface' ? this.worlds()[pl.id].place : pl.ja + 'のページ',
detail: d ? 'アイテム ' + count(d, 'got') + ' / 24　装備 ' + Object.keys(d.own && typeof d.own === 'object' ? d.own : {}).filter((k) => d.own[k]).length + ' / 8' : 'あたらしくはじめる',
when,
line: on ? '#FFFFFF' : 'rgba(255,255,255,0.28)',
fill: on ? 'rgba(255,255,255,0.12)' : 'rgba(6,7,11,0.5)',
ink: on ? '#FFFFFF' : '#B5BAC6',
pick: () => this.setState({ slot: i + 1, confirmNew: false }),
glow: on ? '0 0 34px rgba(150,180,255,0.28), inset 0 0 0 1px rgba(255,255,255,0.25)' : 'none'
};
}),
go: () => { if (FX) FX.space.warp(1100, 0.8); this.sfx('warp'); this.resume(); top(); },
askNew: () => this.setState({ confirmNew: true }),
cancel: () => this.setState({ confirmNew: false }),
erase: () => this.erase()
};
const keyName = (e) => ({ ArrowLeft: 'l', a: 'l', A: 'l', ArrowRight: 'r', d: 'r', D: 'r', ArrowUp: 'u', w: 'u', W: 'u', ArrowDown: 'd', s: 'd', S: 'd' })[e.key];
return {
planets,
stars: this.stars(this.props.starCount ?? 120, this.props.twinkle ?? true),
isBrowse: st.mode === 'browse',
isIndex: !selId && st.mode === 'browse',
isTitle: st.mode === 'title',
title,
has3d: typeof window !== 'undefined' && !!(window.Planets3D && window.Planets3D.supported),
art: ((S) => { const ok = !!S && S.has('hero-front', null), face = !!S && S.has('face', null); return { front: ok, noFront: !ok, face, look: ok ? JSON.stringify(lo) : '' }; })(typeof window !== 'undefined' ? window.PlanetSprites : null),
faces: this.faces().map((f) => { const on = lo.face === f.id; return {
name: f.name, on, look: JSON.stringify({ ...lo, face: f.id }),
line: on ? '#FFFFFF' : 'rgba(255,255,255,0.22)', fill: on ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0)',
pick: () => this.setState({ face: f.id })
}; }),
sound: { label: st.muted ? 'サウンド オフ' : 'サウンド オン', pressed: st.muted ? 'false' : 'true', o: st.muted ? 0.3 : 1, toggle: (e) => { if (e) e.stopPropagation(); const A = window.PlanetAudio, m = !this.state.muted; if (A && A.setMuted) { try { if (A.unlock) A.unlock(); A.setMuted(m); } catch (err) {} } this.setState({ muted: m }); } },
banner: st.banner || { k: 0, top: '', main: '' },
hasBanner: !!st.banner && st.mode === 'surface',
camA: this.camA, camB: this.camB, fxU: this.fxU, fxO: this.fxO, entRef: this.entRef, faceRef: this.faceRef, entryRef: this.entryRef,
skipLanding: () => this.arrive(true),
toTitle: () => { this.halt(); this.setState({ sel: null, mode: 'title', confirmNew: false, cine: false, banner: null, saves: this.readAll() }); top(); },
saveNow: (e) => { e.stopPropagation(); this.sfx('save'); this.say(this.writeSave() ? 'セーブ' + this.state.slot + 'に保存しました。次は「つづきから」で、この場所から再開できます。' : 'このブラウザではセーブできませんでした。'); },
isDetail: !!selId && st.mode === 'browse',
isLanding: st.mode === 'landing',
isSurface: st.mode === 'surface',
sel,
w,
wr: { x: src.marks[2].x, y: src.marks[2].y, cls: src.sp },
al: { x: src.marks[1].x, y: src.marks[1].y, cls: src.sp + ' br' },
hp: st.hp,
hearts: [1, 2, 3].map((k) => ({ bg: st.hp >= k ? '#FF6A5A' : 'rgba(255,255,255,0)' })),
c,
a: lo,
card,
hasCard: active !== null,
closeCard: (e) => { e.stopPropagation(); this.setState({ dismissed: active }); },
msg: st.toast || how,
gotCount,
foundCount: [0, 2, 3].filter((i) => pr.found[i]).length,
gearOpen: st.gearOpen,
chars: this.chars().map((ch, i) => ({
name: ch.name, role: ch.role, suit: ch.suit, accent: ch.accent, head: ch.robot ? '#D5DAE3' : '#FFFFFF', headR: ch.headR, visor: ch.robot ? ch.accent : '#1B2233',
on: st.ch === i,
look: typeof window !== 'undefined' && window.PlanetSprites && window.PlanetSprites.has('hero-front', null) ? JSON.stringify(this.loadout(i)) : '',
line: st.ch === i ? '#FFFFFF' : 'rgba(255,255,255,0.22)',
fill: st.ch === i ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0)',
pick: () => this.setState({ ch: i })
})),
slots: cat.map((s) => ({
label: s.label,
opts: s.opts.map((o) => {
const locked = !!o.from && !st.own[o.id];
const on = st.gear[s.slot] === o.id;
return {
name: o.name, locked, on,
sub: locked ? pname(o.from) + 'の宇宙人からもらえます' : o.fx || (o.id === 'std' ? 'はじめからの装備' : '見た目が変わります'),
line: on ? '#FFFFFF' : 'rgba(255,255,255,0.22)',
fill: on ? 'rgba(255,255,255,0.1)' : 'rgba(255,255,255,0)',
chip: locked ? 'rgba(255,255,255,0.06)' : s.slot === 'suit' && o.id === 'std' ? this.chars()[st.ch].suit : o.chip,
ink: locked ? '#9097A8' : '#F2F3F7',
chipO: locked ? 0.3 : 1,
cursor: locked ? 'not-allowed' : 'pointer',
pick: () => { this.sfx('equip'); this.setState({ gear: { ...this.state.gear, [s.slot]: o.id } }); }
};
})
})),
openGear: (e) => { if (e) e.stopPropagation(); this._keys = {}; this._target = null; this.setState({ gearOpen: true }); },
closeGear,
gearKey: (e) => { if (e.key === 'Escape') closeGear(e); },
gearRef: this.gearRef,
sceneRef: this.sceneRef,
prev: planets[(idx + n - 1) % n],
next: planets[(idx + 1) % n],
back: go(null),
land: () => {
const reduce = this.reduced();
this.halt();
this._w = src;
this._foes = null;
this.setState({ mode: reduce ? 'surface' : 'landing', x: src.start[0], y: src.start[1], rot: 90, walking: false, swim: false, phase: 0, dismissed: null, toast: '', hp: 3, inv: 0, et: 0, foes: null, cine: !reduce, banner: null });
top();
if (reduce) return;
// 地形の画像を先に読んでおく
const L = (this._landing = { t0: performance.now(), ready: false });
const img = new Image();
img.onload = img.onerror = () => { L.ready = true; };
img.src = 'assets/tx-' + sel.id + '.jpg';
if (FX) FX.space.warp(3000, 1);
this.warm(sel.id);
this.sfx('warp');
this.sfx('descend', { duration: 3.3, air: sel.id === 'mercury' ? 0 : 1 });
this._t = setTimeout(() => this.arrive(), 3300);
},
leave: go(selId),
stick: ((k) => { if (k) this._sk = k; const q = k || this._sk || { ox: 0, oy: 0 }; return { ox: q.ox, oy: q.oy, kx: k ? k.kx : 0, ky: k ? k.ky : 0, o: k ? 1 : 0 }; })(st.stick),
stop: (e) => e.stopPropagation(),
scene: {
click: (e) => {
if (e.target.closest && e.target.closest('button')) return;
if (this._drag) { this._drag = false; return; }
const b = e.currentTarget.getBoundingClientRect();
if (this._cine) { this._cine.t = this._cine.dur; return; }
const v = this._view || this.camera(0, true) || { tx: 0, ty: 0, z: 1 };
this.walkTo((e.clientX - b.left - v.tx) / v.z, (e.clientY - b.top - v.ty) / v.z);
},
down: (e) => {
this._drag = false;
if (this.state.gearOpen || this._cine || (e.pointerType === 'mouse' && e.button !== 0) || (e.target.closest && e.target.closest('button'))) return;
const b = e.currentTarget.getBoundingClientRect();
this._pd = { id: e.pointerId, x: e.clientX, y: e.clientY, ox: e.clientX - b.left, oy: e.clientY - b.top };
try { e.currentTarget.setPointerCapture(e.pointerId); } catch (err) {}
},
move: (e) => {
const p = this._pd;
if (!p || p.id !== e.pointerId || this.reduced()) return;
const dx = e.clientX - p.x, dy = e.clientY - p.y, d = Math.hypot(dx, dy);
if (!this._drag && d < 14) return;
this._drag = true;
this._target = null;
this._stick = d < 10 ? null : [dx / d, dy / d];
const k = Math.min(1, 44 / Math.max(d, 1));
this.setState({ stick: { ox: p.ox, oy: p.oy, kx: dx * k, ky: dy * k } });
this.run();
},
up: (e) => {
const p = this._pd;
if (!p || p.id !== e.pointerId) return;
this._pd = null; this._stick = null;
if (this.state.stick) this.setState({ stick: null });
},
keyDown: (e) => {
const k = keyName(e);
if (!k || this.state.gearOpen || this._cine) return;
e.preventDefault();
if (this.reduced()) { if (!e.repeat) { const s2 = this.state; this.hop(s2.x + (k === 'r' ? 60 : k === 'l' ? -60 : 0), s2.y + (k === 'd' ? 60 : k === 'u' ? -60 : 0), { u: 0, r: 90, d: 180, l: -90 }[k]); } return; }
this._keys = { ...(this._keys || {}), [k]: true };
this.run();
},
keyUp: (e) => { const k = keyName(e); if (k) this._keys = { ...(this._keys || {}), [k]: false }; },
blur: (e) => { if (!e.currentTarget.contains(e.relatedTarget)) this._keys = {}; }
}
};
}
componentWillUnmount() { this.halt(); clearTimeout(this._tt); clearTimeout(this._bt); }
}

// ---------------------------------------------------------------- 起動
// ページが作り直されても、遊んでいたセーブ枠から続けられるようにする
(function () {
  if (window.PlanetFX) window.PlanetFX.space.start();
  const audio = () => window.PlanetAudio;
  const unlock = () => { const A = audio(); if (A && A.unlock) { try { A.unlock(); } catch (err) {} } };
  ['click', 'keydown', 'touchend'].forEach((t) => window.addEventListener(t, unlock, { capture: true, passive: true }));
  // ボタンの音。data-sfx で種類を指定でき、ないときは軽いタップ音
  document.addEventListener('click', (e) => {
    const A = audio(), el = e.target.closest && e.target.closest('button');
    if (!A || !A.sfx || !el || el.disabled) return;
    const name = el.getAttribute('data-sfx') || 'tap';
    if (name !== 'none') { try { A.sfx(name); } catch (err) {} }
  }, true);
  // ホーム画面に追加したとき、オフラインでも開けるようにする（https で配っているときだけ）
  if ('serviceWorker' in navigator && location.protocol === 'https:' && !window.claude && /github\.io$|^localhost$/.test(location.hostname)) {
    window.addEventListener('load', () => { navigator.serviceWorker.register('sw.js').catch(() => {}); });
  }
  const boot = document.getElementById('boot');
  const reveal = () => { if (boot && !boot.dataset.done) { boot.dataset.done = '1'; boot.classList.add('out'); setTimeout(() => boot.remove(), 900); } };
  if (document.readyState === 'complete') setTimeout(reveal, 250); else { window.addEventListener('load', () => setTimeout(reveal, 250)); setTimeout(reveal, 3500); }
  const start = (kept) => {
    const game = PlanetRuntime.mount(Component, document.getElementById('app'), document.getElementById('app-template').textContent, {"starCount": 120, "twinkle": true});
    window.planetGame = game; // 調べもの用
    const hot = window.claude && window.claude.hot;
    if (hot && hot.snapshot) hot.snapshot(() => ({ slot: game.state.slot, playing: game.state.mode !== 'title' }));
    if (kept && kept.playing && game.readSave(kept.slot)) {
      game.setState({ slot: kept.slot });
      game.resume();
    }
  };
  const hot = window.claude && window.claude.hot;
  if (hot && hot.ready) hot.ready(start);
  else start((hot && hot.data) || {});
})();
