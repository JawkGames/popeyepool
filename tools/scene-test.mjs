// Sahne denemesi (Node, sahte Phaser + node-canvas): gerçek GameScene akışı çökmeden maç bitiriyor mu?
// İnsan tarafını bot oynar (güç çubuğuna gerçek dokunuş olaylarıyla). İsteğe bağlı tek kare çizimi: --png dosya.png
// Kullanım: NODE_PATH=<canvas modülü> node --experimental-default-type=module tools/scene-test.mjs [maç] [cpu seviyesi]
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const { createCanvas, loadImage } = require('canvas');
const noop = () => {};
function chain(extra = {}) {
  const t = { x: 0, y: 0, scale: 1, rotation: 0, alpha: 1, visible: true, width: 40, text: '', texture: { key: 'k' }, ...extra };
  const px = new Proxy(t, {
    get(o, k) {
      if (k in o) return o[k];
      return (...a) => {
        if (k === 'setPosition') (o.x = a[0]), (o.y = a[1]);
        if (k === 'setVisible') o.visible = a[0];
        if (k === 'setText') o.text = a[0];
        if (k === 'setTexture') o.texture = { key: a[0] };
        if (k === 'setRotation') o.rotation = a[0];
        if (k === 'setFrame') o.frame = a[0];
        if (k === 'destroy') o.visible = false;
        return px;
      };
    },
    set(o, k, v) {
      o[k] = v;
      return true;
    },
  });
  return px;
}
globalThis.window = globalThis;
globalThis.document = { createElement: () => createCanvas(10, 10) };
globalThis.performance = performance;
const W = +process.env.W || 1280;
const objs = [];
globalThis.Phaser = {
  Scene: class {
    constructor() {
      const tex = new Map();
      this.textures = {
        exists: (k) => tex.has(k),
        addCanvas: (k, cv) => tex.set(k, cv),
        addSpriteSheet: (k, im) => tex.set(k, im),
        get: (k) => ({ getSourceImage: () => tex.get(k), refresh: noop }),
        map: tex,
      };
      this.add = {
        image: (x, y, k) => {
          const o = chain({ texture: { key: k } });
          objs.push(o);
          return o;
        },
        text: () => chain(),
        graphics: () => chain(),
      };
      this.scale = { width: W, on: noop };
      this.time = { now: 0 };
    }
  },
  BlendModes: { ADD: 1 },
};
const { GameScene } = await import('../js/game.js');
const images = { hero: await loadImage('assets/sprites/hero.webp').catch(() => null), items: await loadImage('assets/sprites/items.webp').catch(() => null) };
const { think } = await import('../js/ai.js');

const N = +process.argv[2] || 3;
const level = process.argv[3] || 'hard';
const q = [];
const inp = { queue: q, keys: new Set(), take: () => q.shift() || null, reset: () => (q.length = 0), key: () => false };
const st = { over: 0, wins: [0, 0], frames: 0, states: {} };
let s;
s = new GameScene({
  input: inp,
  audio: { play: noop },
  save: { seen: () => true, mark: noop, win: noop, lose: noop },
  images,
  t: (k) => k,
  ui: (x) => {
    st.states[x] = (st.states[x] || 0) + 1;
    if (x === 'over') {
      st.over++;
      st.wins[s.rules.winner]++;
      if (st.over < N) s.startMatch(st.over % 2 ? 'duo' : 'cpu', level);
    }
  },
  ready: noop,
});
s.create();
s.startMatch('cpu', level);
let botBusy = false;
const t0 = performance.now();
for (let f = 0; f < (+process.env.F || 200000) && st.over < N; f++) {
  s.time.now += 16.7;
  if (s.state === 'aim' && !botBusy) {
    const g = think(s.balls, s.rules, 'medium');
    let r;
    while (!(r = g.next()).done);
    const shot = r.value;
    if (shot.place) {
      s.balls[0].x = shot.place.x;
      s.balls[0].y = shot.place.y;
    }
    s.aim.angle = shot.angle;
    s.aim.spinX = shot.spinX;
    s.aim.spinY = shot.spinY;
    const bx = s.col.r;
    q.push({ type: 'down', id: 1, x: bx, y: 400 }, { type: 'move', id: 1, x: bx, y: 400 + shot.power * 260 }, { type: 'up', id: 1, x: bx, y: 400 + shot.power * 260 });
    botBusy = true;
  }
  if (s.state !== 'aim') botBusy = false;
  s.update(0, 16.7);
  st.frames++;
}
st.ms = Math.round(performance.now() - t0);
console.log(st);

// tek kare çizimi
const png = process.argv.indexOf('--png');
if (png > 0) {
  const out = createCanvas(W, 720),
    g = out.getContext('2d');
  const { putFrame } = await import('../js/art.js');
  const { hero, items } = images;
  const tx = s.textures.map;
  const draw = (o) => {
    if (!o.visible || o.alpha === 0) return;
    const k = o.texture.key;
    if (k === 'hero' || k === 'items') {
      putFrame(g, k === 'hero' ? hero : items, o.frame || 0, o.x, o.y, (s.chars[0].h || 190), { flip: o === s.chars[1].im });
      return;
    }
    const cv = tx.get(k);
    if (!cv || !cv.width) return;
    g.save();
    g.translate(o.x, o.y);
    g.rotate(o.rotation || 0);
    const ox = k.startsWith('cue_') ? 0 : k.startsWith('back') || k.startsWith('table') ? 0 : -0.5;
    const oy = k.startsWith('back') || k.startsWith('table') ? 0 : -0.5;
    let w = cv.width,
      h = cv.height;
    if (k.startsWith('ball')) w = h = 2 * 12.5 * s.L.s;
    if (k === 'shadow') w = h = 2.5 * 12.5 * s.L.s;
    if (k === 'glow' || k === 'ring') return g.restore();
    g.drawImage(cv, ox * w, oy * h, w, h);
    g.restore();
  };
  // derinlik sırası: arka, masa, gölge, top, ıstaka, karakter
  const order = (o) => {
    const k = o.texture.key;
    return k.startsWith('back') ? 0 : k.startsWith('table') ? 1 : k === 'shadow' ? 2 : k.startsWith('ball') ? 3 : k.startsWith('cue_') ? 6 : 7;
  };
  [...objs].sort((a, b) => order(a) - order(b)).forEach(draw);
  require('fs').writeFileSync(process.argv[png + 1], out.toBuffer('image/png'));
  console.log('png yazıldı');
}
