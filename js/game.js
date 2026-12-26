// Oyun sahnesi (Phaser): masa, toplar, ıstaka, nişan yardımı, dokunmatik denetimler, sıra akışı.
// Fizik physics.js, kurallar rules.js, bilgisayar ai.js içindedir; bu dosya çizer ve akışı yönetir.
// Denetimler: masaya dokun / sürükle = nişan, sol sütun tekerleği = ince ayar, sol alttaki top = falso,
// sağ sütundaki ıstakayı aşağı çek ve bırak = vuruş. Topu elde: beyaz topu sürükle.
import { C, THEMES, layout } from './config.js';
import { T, PHYS, POCKETS, rack, strike, step, newShot, cloneBalls, placeOk, traceAim, GROUP } from './physics.js';
import { newRules, cloneRules, judge, targets, remaining } from './rules.js';
import { think } from './ai.js';
import { SHEETS, F, UNIT, BallArt, roll, rotate, ident, shadowTex, glowTex, tableTex, cueTex, backTex, canvas } from './art.js';

const TAU = Math.PI * 2;
const wrap = (a) => ((a % TAU) + TAU + Math.PI) % TAU - Math.PI;
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
const Z = { back: 0, table: 1, shadow: 2, ball: 3, guide: 4, cue: 6, ui: 7, char: 7, text: 10 };
// Karakter pozları: oyuncu 1 Popeye (hero sayfası), oyuncu 2 korsan (items sayfası)
const POSE = [
  { sheet: 'hero', idle: F.hero.stand, aim: F.hero.push, happy: F.hero.flex, foul: F.hero.dizzy, win: F.hero.win, lose: F.hero.fall },
  { sheet: 'items', idle: F.pirate.stand, aim: F.pirate.walk, happy: F.pirate.jump, foul: F.pirate.back, win: F.pirate.jump, lose: F.pirate.back },
];

export class GameScene extends Phaser.Scene {
  constructor(hooks) {
    super('game');
    this.hooks = hooks; // { input, audio, save, images, t, ui(state), ready(scene) }
    this.state = 'menu';
    this.match = null;
  }

  // ---------- kurulum ----------
  create() {
    const { images } = this.hooks;
    for (const k of Object.keys(SHEETS))
      if (images[k] && !this.textures.exists(k))
        this.textures.addSpriteSheet(k, images[k], { frameWidth: SHEETS[k].cell, frameHeight: SHEETS[k].cell });
    this.tex('shadow', () => shadowTex(64));
    this.tex('glow', () => glowTex('rgba(255,230,120,0.85)', 128));
    this.tex('ring', () => glowTex('rgba(255,255,255,0.7)', 96));
    this.back = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setDepth(Z.back);
    this.table = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0).setDepth(Z.table);
    this.guide = this.add.graphics().setDepth(Z.guide);
    this.ui = this.add.graphics().setDepth(Z.ui);
    this.cue = this.add.image(0, 0, '__DEFAULT').setOrigin(0, 0.5).setDepth(Z.cue).setVisible(false);
    this.barCue = this.add.image(0, 0, '__DEFAULT').setOrigin(0.5, 0).setDepth(Z.ui + 1);
    this.spinImg = this.add.image(0, 0, '__DEFAULT').setDepth(Z.ui);
    this.glow = this.add.image(0, 0, 'glow').setDepth(Z.char - 1).setBlendMode(Phaser.BlendModes.ADD);
    this.chars = [0, 1].map((i) => {
      const s = POSE[i].sheet;
      const im = this.add.image(0, 0, this.textures.exists(s) ? s : '__DEFAULT').setDepth(Z.char);
      im.setOrigin(0.5, SHEETS[s].base / SHEETS[s].cell);
      return { im, pose: 'idle', t: 0 };
    });
    this.banner = this.add
      .text(0, 0, '', { fontFamily: 'Lilita, Arial', fontSize: '46px', color: '#ffe27a', stroke: '#2a0d07', strokeThickness: 9, align: 'center' })
      .setOrigin(0.5)
      .setDepth(Z.text)
      .setVisible(false);
    this.hint = this.add
      .text(0, 0, '', { fontFamily: 'Lilita, Arial', fontSize: '24px', color: '#fff4d9', stroke: '#2a0d07', strokeThickness: 6, align: 'center' })
      .setOrigin(0.5)
      .setDepth(Z.text);
    this.bannerT = 0;
    this.drags = new Map();
    this.aim = { angle: Math.PI, power: 0, spinX: 0, spinY: 0, keyPower: 0.5 };
    this.balls = rack();
    this.rules = newRules(0);
    this.B = [];
    this.layoutAll();
    this.scale.on('resize', () => this.layoutAll());
    this.hooks.ready(this);
  }
  tex(name, make) {
    if (!this.textures.exists(name)) this.textures.addCanvas(name, make());
    return name;
  }

  // ---------- yerleşim ----------
  layoutAll() {
    const W = (this.W = this.scale.width);
    const L = (this.L = layout(W));
    const th = THEMES[(this.match ? this.match.no : 0) % THEMES.length];
    this.back.setTexture(this.tex('back_' + W, () => backTex(W)));
    const tk = 'table_' + th.name + '_' + W;
    if (!this.textures.exists(tk)) {
      const tb = tableTex(L, th);
      this.textures.addCanvas(tk, tb.cv);
      this.tableOff = [tb.ox, tb.oy];
    } else {
      const pad = Math.ceil(L.rail * 0.6);
      this.tableOff = [L.x - pad - L.rail, L.y - pad - L.rail];
    }
    this.table.setTexture(tk).setPosition(this.tableOff[0], this.tableOff[1]);
    // toplar
    const r = T.R * L.s;
    const size = Math.max(16, Math.ceil(2 * r * 1.7));
    if (!this.art || this.art.size !== size) this.art = new BallArt(size);
    for (const o of this.B) {
      o.im.destroy();
      o.sh.destroy();
    }
    this.B = this.balls.map((b, i) => {
      const key = 'ball' + i + '_' + size;
      if (!this.textures.exists(key)) this.textures.addCanvas(key, canvas(size, size));
      const old = this.B && this.B[i];
      const o = {
        key,
        tx: this.textures.get(key),
        M: old ? old.M : this.orient(i),
        dirty: true,
        im: this.add.image(0, 0, key).setDepth(Z.ball).setDisplaySize(2 * r, 2 * r),
        sh: this.add.image(0, 0, 'shadow').setDepth(Z.shadow).setDisplaySize(2.5 * r, 2.5 * r).setAlpha(0.8),
        sink: null,
      };
      return o;
    });
    // ıstaka
    const cl = Math.round(L.fw * 0.62),
      ct = Math.max(7, Math.round(r * 0.62));
    this.cue.setTexture(this.tex('cue_' + cl, () => cueTex(cl, ct)));
    // yan sütunlar
    const colW = L.x - L.rail;
    this.col = { w: colW, l: colW / 2, r: W - colW / 2 };
    const bl = Math.round(330),
      bt = Math.max(10, Math.round(colW * 0.13));
    this.barCue.setTexture(this.tex('bcue_' + bl + '_' + bt, () => vertical(cueTex(bl, bt))));
    const sr = Math.round(Math.min(56, colW * 0.36));
    this.spinR = sr;
    this.spinImg.setTexture(this.tex('spinball_' + sr, () => plainBall(sr * 2))).setPosition(this.col.l, 630);
    const ch = Math.min(200, colW * 1.45);
    this.chars.forEach((c, i) => {
      c.h = ch;
      c.im.setPosition(i ? this.col.r : this.col.l, 300);
      c.im.setScale(ch / UNIT);
      if (i) c.im.setFlipX(true);
    });
    this.banner.setPosition(W / 2, L.y + L.fh / 2);
    this.hint.setPosition(W / 2, L.y + L.fh + L.rail + 2).setOrigin(0.5, 1);
    this.syncBalls(true);
  }
  /** Rastgele ama numarası üste yakın duruş */
  orient(i) {
    let M = ident();
    M = rotate(M, 0, 0, 1, Math.random() * TAU);
    M = rotate(M, 1, 0, 0, (Math.random() - 0.5) * 1.1);
    return rotate(M, 0, 1, 0, (Math.random() - 0.5) * 1.1);
  }
  sx(x) {
    return this.L.x + x * this.L.s;
  }
  sy(y) {
    return this.L.y + y * this.L.s;
  }
  wx(px) {
    return (px - this.L.x) / this.L.s;
  }
  wy(py) {
    return (py - this.L.y) / this.L.s;
  }

  // ---------- maç ----------
  /** mode: 'cpu' | 'duo', level: easy | medium | hard */
  startMatch(mode, level) {
    const prev = this.match;
    const same = prev && prev.mode === mode && prev.level === level;
    const no = prev ? prev.no + 1 : 0;
    // ilk vuruş: bilgisayara karşı ilk maçta oyuncu, sonra sırayla
    const first = same ? 1 - prev.first : 0;
    this.match = { mode, level, no, first, used: false, shots: 0, pots: [0, 0] };
    this.balls = rack();
    this.rules = newRules(first);
    this.snap = null;
    for (const c of this.chars) c.pose = 'idle';
    this.layoutAll();
    for (let i = 0; i < this.B.length; i++) {
      this.B[i].M = this.orient(i);
      this.B[i].dirty = true;
    }
    this.cpu = null;
    this.timer = 2.2;
    this.mode('intro');
  }
  isCpu(p = this.rules.turn) {
    return this.match && this.match.mode === 'cpu' && p === 1;
  }
  name(p) {
    const t = this.hooks.t;
    if (p === 0) return 'Popeye';
    return this.match && this.match.mode === 'cpu' ? t('pirate') : t('player2');
  }
  mode(s) {
    this.state = s;
    this.hooks.ui(s);
  }
  /** Sırayı başlatır (vuruş sonrası, açılışta) */
  beginTurn() {
    const r = this.rules;
    this.cue.setVisible(false);
    if (r.winner >= 0) return this.finish();
    const c = this.balls[0];
    if (r.inHand && !placeOk(this.balls, c.x, c.y, 0, r.kitchen)) this.freeSpot(r.kitchen ? 200 : 250, 250);
    this.aim.power = 0;
    this.aim.spinX = this.aim.spinY = 0;
    this.drags.clear();
    this.hooks.input.reset();
    const p = r.turn;
    this.chars[p].pose = 'aim';
    this.chars[1 - p].pose = this.chars[1 - p].t > 0 ? this.chars[1 - p].pose : 'idle';
    if (this.isCpu()) {
      this.cpu = { phase: 'wait', t: C.cpuWait, gen: null, shot: null };
      this.mode('cpu');
    } else {
      this.aim.angle = this.defaultAngle();
      if (this.match.mode === 'cpu') this.snap = { balls: cloneBalls(this.balls), rules: cloneRules(r), M: this.B.map((o) => o.M) };
      this.mode('aim');
      if (this.match.mode === 'duo') this.say(this.hooks.t('turnOf', { name: this.name(p) }), '#cfefff', 1.1);
    }
    if (r.inHand && !r.breakShot) this.say(this.hooks.t('inHand'), '#9dff7a', 1.6);
  }
  /** En yakın vurulabilir topa doğru açı */
  defaultAngle() {
    const c = this.balls[0];
    const g = targets(this.rules, this.balls);
    let best = null,
      bd = 1e9;
    for (const b of this.balls) {
      if (!b.on || !b.n || !g.includes(GROUP(b.n))) continue;
      const d = Math.hypot(b.x - c.x, b.y - c.y);
      if (d < bd) {
        bd = d;
        best = b;
      }
    }
    return best ? Math.atan2(best.y - c.y, best.x - c.x) : this.aim.angle;
  }
  freeSpot(x0, y0) {
    const c = this.balls[0];
    c.on = true;
    for (let r = 0; r < 600; r += 4)
      for (let k = 0; k < 16; k++) {
        const x = x0 + Math.cos((k / 16) * TAU) * r,
          y = y0 + Math.sin((k / 16) * TAU) * r;
        if (placeOk(this.balls, x, y, 0, this.rules.kitchen)) {
          c.x = x;
          c.y = y;
          return;
        }
      }
  }
  shoot(angle, power, spinX, spinY) {
    if (power < 0.015) return;
    const a = this.hooks.audio;
    a.play('cue', 0.4 + power * 0.8);
    this.before = cloneBalls(this.balls);
    strike(this.balls, angle, power, spinX, spinY);
    this.ev = newShot(true);
    this.acc = 0;
    this.match.shots++;
    this.cueFly = { t: 0, a: angle, p: power };
    this.chars[this.rules.turn].pose = 'aim';
    this.mode('roll');
  }
  resolve() {
    const r = this.rules,
      p = r.turn,
      t = this.hooks.t,
      a = this.hooks.audio;
    const res = judge(r, this.balls, this.ev, this.before);
    if (r.groups[0] == null && res.assigned == null) {
      /* masa açık */
    }
    this.match.pots[p] += res.potOwn;
    // cebe giren beyaz top geri geldi: yeni dönüş
    if (this.ev.potted.includes(0)) {
      this.B[0].sink = null;
      this.B[0].M = this.orient(0);
    }
    if (this.ev.potted.includes(8) && this.balls[8].on) this.B[8].sink = null;
    const ch = this.chars[p];
    if (res.win || res.lose) {
      this.chars[r.winner].pose = 'win';
      this.chars[1 - r.winner].pose = 'lose';
      this.chars[0].t = this.chars[1].t = 0;
      return this.beginTurn();
    }
    if (res.foul) {
      ch.pose = 'foul';
      ch.t = 1.6;
      a.play('die', 0.7);
      this.say(t('foul') + '\n' + t('f_' + res.reason), '#ff8f7a', 2);
    } else if (res.potOwn) {
      ch.pose = 'happy';
      ch.t = 1.3;
      if (res.assigned) this.say(t('groupOf', { name: this.name(p), group: t(res.assigned) }), '#ffe27a', 2);
    } else ch.pose = 'idle';
    this.beginTurn();
  }
  finish() {
    const m = this.match,
      r = this.rules,
      sv = this.hooks.save;
    this.cue.setVisible(false);
    if (m.mode === 'cpu') {
      if (r.winner === 0) sv.win(m.level);
      else sv.lose();
    }
    this.hooks.audio.play(m.mode === 'cpu' && r.winner === 1 ? 'gameover' : 'clear');
    if (!(m.mode === 'cpu' && r.winner === 1)) this.hooks.audio.play('applause', 0.6);
    this.timer = 1.4;
    this.mode('ending');
  }
  /** Ödüllü reklam: son vuruşu yeniden dene */
  retryShot() {
    const s = this.snap;
    if (!s) return;
    this.match.used = true;
    this.balls = cloneBalls(s.balls);
    this.rules = cloneRules(s.rules);
    this.B.forEach((o, i) => {
      o.M = s.M[i];
      o.dirty = true;
      o.sink = null;
    });
    for (const c of this.chars) {
      c.pose = 'idle';
      c.t = 0;
    }
    this.layoutAll();
    this.beginTurn();
  }
  restartMatch() {
    this.match.no--; // aynı masa
    const m = this.match;
    this.match = { ...m, first: 1 - m.first };
    this.startMatch(m.mode, m.level);
  }
  say(text, color = '#ffe27a', dur = 1.6) {
    this.banner.setText(text).setColor(color).setVisible(true).setAlpha(1).setScale(0.7);
    this.bannerT = dur;
    this.bannerD = dur;
  }

  // ---------- girdi ----------
  zone(x, y) {
    const L = this.L,
      c = this.col;
    if (x > W2(this) - c.w && y > 330) return 'power';
    if (x < c.w && Math.hypot(x - c.l, y - 630) < this.spinR * 1.5) return 'spin';
    if (x < c.w && y > 330 && y < 560) return 'fine';
    if (x > L.x - L.rail * 1.5 && x < L.x + L.fw + L.rail * 1.5 && y > L.y - L.rail * 1.5 && y < L.y + L.fh + L.rail * 1.5) return 'table';
    return null;
  }
  handle(e) {
    const a = this.aim;
    if (e.type === 'key') {
      if (e.key === 'shoot' && a.keyPower > 0) this.shoot(a.angle, a.keyPower, a.spinX, a.spinY);
      return;
    }
    if (e.type === 'down') {
      const z = this.zone(e.x, e.y);
      if (!z) return;
      const d = { z, x0: e.x, y0: e.y, lx: e.x, ly: e.y };
      if (z === 'table') {
        const c = this.balls[0];
        const near = Math.hypot(e.x - this.sx(c.x), e.y - this.sy(c.y)) < Math.max(38, T.R * this.L.s * 3);
        if (this.rules.inHand && near) {
          d.z = 'place';
          d.ox = this.sx(c.x) - e.x;
          d.oy = this.sy(c.y) - e.y;
        }
      }
      if (d.z === 'power') a.power = 0;
      this.drags.set(e.id, d);
      this.dragMove(d, e.x, e.y);
      return;
    }
    const d = this.drags.get(e.id);
    if (!d) return;
    if (e.type === 'move') this.dragMove(d, e.x, e.y);
    if (e.type === 'up') {
      this.drags.delete(e.id);
      if (d.z === 'power') {
        const p = a.power;
        a.power = 0;
        if (!e.cancel && p > 0.015) this.shoot(a.angle, p, a.spinX, a.spinY);
      }
    }
  }
  dragMove(d, x, y) {
    const a = this.aim,
      c = this.balls[0];
    if (d.z === 'table') a.angle = Math.atan2(this.wy(y) - c.y, this.wx(x) - c.x);
    else if (d.z === 'fine') a.angle = wrap(a.angle + (y - d.ly) * C.fineAim);
    else if (d.z === 'spin') {
      let sx = (x - this.col.l) / this.spinR,
        sy = (y - 630) / this.spinR;
      const m = Math.hypot(sx, sy);
      if (m > 0.8) {
        sx *= 0.8 / m;
        sy *= 0.8 / m;
      }
      a.spinX = sx / 0.8;
      a.spinY = -sy / 0.8;
    } else if (d.z === 'power') a.power = clamp((y - d.y0) / 260, 0, 1);
    else if (d.z === 'place') {
      const k = this.rules.kitchen;
      let wx = clamp(this.wx(x + d.ox), T.R, (k ? 250 : T.L) - T.R),
        wy = clamp(this.wy(y + d.oy), T.R, T.H - T.R);
      if (placeOk(this.balls, wx, wy, 0, k)) {
        c.x = wx;
        c.y = wy;
      }
    }
    d.lx = x;
    d.ly = y;
  }
  keys(dt) {
    const k = (c) => this.hooks.input.key(c),
      a = this.aim;
    const fine = k('ShiftLeft') || k('ShiftRight');
    const sp = fine ? 0.08 : 0.9;
    if (k('ArrowLeft')) a.angle = wrap(a.angle - sp * dt);
    if (k('ArrowRight')) a.angle = wrap(a.angle + sp * dt);
    if (k('ArrowUp')) a.keyPower = clamp(a.keyPower + 0.6 * dt, 0.05, 1);
    if (k('ArrowDown')) a.keyPower = clamp(a.keyPower - 0.6 * dt, 0.05, 1);
    const s = 1.5 * dt;
    if (k('KeyA')) a.spinX = clamp(a.spinX - s, -1, 1);
    if (k('KeyD')) a.spinX = clamp(a.spinX + s, -1, 1);
    if (k('KeyW')) a.spinY = clamp(a.spinY + s, -1, 1);
    if (k('KeyS')) a.spinY = clamp(a.spinY - s, -1, 1);
  }

  // ---------- döngü ----------
  update(_, delta) {
    const dt = Math.min(0.05, delta / 1000);
    const st = this.state;
    for (const c of this.chars) if (c.t > 0 && (c.t -= dt) <= 0) c.pose = 'idle';
    if (st === 'intro') {
      this.timer -= dt;
      const e = this.hooks.input.take();
      if (this.timer <= 0 || (e && e.type === 'down')) {
        this.hooks.input.reset();
        this.beginTurn();
      }
    } else if (st === 'aim') {
      let e;
      while ((e = this.hooks.input.take()) && this.state === 'aim') this.handle(e);
      if (this.state === 'aim') this.keys(dt);
    } else if (st === 'cpu') this.cpuTick(dt);
    else if (st === 'roll') this.rollTick(dt);
    else if (st === 'ending') {
      this.timer -= dt;
      if (this.timer <= 0) this.mode('over');
    }
    if (this.bannerT > 0) {
      this.bannerT -= dt;
      const k = this.bannerT / this.bannerD;
      this.banner.setScale(Math.min(1, this.banner.scale + dt * 4));
      this.banner.setAlpha(k < 0.25 ? k / 0.25 : 1);
      if (this.bannerT <= 0) this.banner.setVisible(false);
    }
    this.sinkTick(dt);
    this.draw(dt);
  }
  rollTick(dt) {
    this.hooks.input.reset();
    if (this.cueFly) {
      this.cueFly.t += dt;
      if (this.cueFly.t > 0.18) this.cueFly = null;
    }
    this.acc += dt;
    let n = 0,
      moving = true;
    while (this.acc >= PHYS.dt && n < 8) {
      const prev = this.balls.map((b) => [b.x, b.y]);
      moving = step(this.balls, PHYS.dt, this.ev);
      this.balls.forEach((b, i) => {
        if (!b.on) return;
        const dx = b.x - prev[i][0],
          dy = b.y - prev[i][1];
        if (dx || dy) {
          this.B[i].M = roll(this.B[i].M, dx, dy);
          this.B[i].dirty = true;
        }
      });
      this.acc -= PHYS.dt;
      n++;
      if (!moving) break;
    }
    if (n === 8) this.acc = 0;
    this.sounds();
    if (!moving && !this.B.some((o) => o.sink)) {
      this.acc = 0;
      this.resolve();
    }
  }
  sounds() {
    const ev = this.ev,
      a = this.hooks.audio;
    if (!ev.sounds.length) return;
    let ball = 0,
      rail = 0;
    for (const s of ev.sounds) {
      if (s.t === 'ball') ball = Math.max(ball, s.v);
      else if (s.t === 'rail') rail = Math.max(rail, s.v);
      else if (s.t === 'pocket') {
        a.play('pocket', 0.9);
        const b = this.balls[s.n];
        this.B[s.n].sink = { t: 0, x: b.px, y: b.py, tx: s.x, ty: s.y };
        if (s.n !== 0) {
          const g = targets(this.rules, this.before);
          const own = s.n !== 8 && (this.rules.open || g.includes(GROUP(s.n)));
          if (own) a.play('pickup', 0.45);
        }
      }
    }
    if (ball > 30) a.play('clack', Math.min(1, ball / 1400));
    if (rail > 60) a.play('cushion', Math.min(1, rail / 1600));
    ev.sounds.length = 0;
  }
  sinkTick(dt) {
    for (const o of this.B) if (o.sink && (o.sink.t += dt) > 0.32) o.sink = null;
  }
  cpuTick(dt) {
    const cp = this.cpu,
      a = this.aim;
    this.hooks.input.reset();
    if (cp.phase === 'wait') {
      cp.t -= dt;
      if (cp.t <= 0) {
        cp.phase = 'think';
        cp.gen = think(this.balls, this.rules, this.match.level);
      }
    } else if (cp.phase === 'think') {
      const t0 = performance.now();
      let r;
      while (performance.now() - t0 < 7) {
        r = cp.gen.next();
        if (r.done) {
          cp.shot = r.value;
          cp.phase = cp.shot.place ? 'place' : 'turn';
          cp.from = { x: this.balls[0].x, y: this.balls[0].y };
          cp.t = 0;
          cp.a0 = a.angle;
          break;
        }
      }
    } else if (cp.phase === 'place') {
      cp.t += dt / 0.6;
      const k = Math.min(1, cp.t),
        e = k * k * (3 - 2 * k);
      const c = this.balls[0];
      c.x = cp.from.x + (cp.shot.place.x - cp.from.x) * e;
      c.y = cp.from.y + (cp.shot.place.y - cp.from.y) * e;
      if (k >= 1) {
        cp.phase = 'turn';
        cp.t = 0;
        cp.a0 = a.angle;
      }
    } else if (cp.phase === 'turn') {
      cp.t += dt / C.cpuAim;
      const k = Math.min(1, cp.t),
        e = k * k * (3 - 2 * k);
      a.angle = cp.a0 + wrap(cp.shot.angle - cp.a0) * e;
      if (k >= 1) {
        cp.phase = 'pull';
        cp.t = 0;
      }
    } else if (cp.phase === 'pull') {
      cp.t += dt / 0.5;
      a.power = Math.min(1, cp.t) * cp.shot.power;
      if (cp.t >= 1.15) {
        a.power = 0;
        this.cpu = null;
        this.shoot(cp.shot.angle, cp.shot.power, cp.shot.spinX, cp.shot.spinY);
      }
    }
  }

  // ---------- çizim ----------
  syncBalls(force) {
    const s = this.L.s,
      r = T.R * s;
    this.balls.forEach((b, i) => {
      const o = this.B[i];
      if (!o) return;
      if (o.sink) {
        const k = Math.min(1, o.sink.t / 0.3);
        const x = o.sink.x + (o.sink.tx - o.sink.x) * k,
          y = o.sink.y + (o.sink.ty - o.sink.y) * k;
        o.im.setVisible(true).setPosition(this.sx(x), this.sy(y)).setDisplaySize(2 * r * (1 - 0.35 * k), 2 * r * (1 - 0.35 * k)).setAlpha(1 - k * k);
        o.sh.setVisible(false);
        return;
      }
      o.im.setAlpha(1).setDisplaySize(2 * r, 2 * r);
      o.im.setVisible(b.on);
      o.sh.setVisible(b.on);
      if (!b.on) return;
      const px = this.sx(b.x),
        py = this.sy(b.y);
      o.im.setPosition(px, py);
      o.sh.setPosition(px + r * 0.28, py + r * 0.42);
      if (o.dirty || force) {
        this.art.paint(o.tx.getSourceImage(), b.n, o.M);
        o.tx.refresh();
        o.dirty = false;
        // ara sıra matrisi düzelt (yuvarlama hatası)
        if (Math.random() < 0.02) o.M = ortho(o.M);
      }
    });
  }
  draw(dt) {
    this.syncBalls(false);
    const g = this.guide,
      ui = this.ui,
      L = this.L,
      s = L.s,
      r = T.R * s;
    g.clear();
    ui.clear();
    const st = this.state;
    const c = this.balls[0];
    const cx = this.sx(c.x),
      cy = this.sy(c.y);
    const human = st === 'aim';
    const showCue = (human || st === 'cpu' || (st === 'roll' && this.cueFly)) && c.on && this.match;
    const cpuAiming = st === 'cpu' && this.cpu && ['turn', 'pull'].includes(this.cpu.phase);
    // nişan yardımı (yalnız insan)
    if (human && c.on) this.drawGuide(g, cx, cy);
    // topu elde: halka
    if ((human || (st === 'cpu' && this.cpu && this.cpu.phase === 'place')) && this.rules.inHand) {
      const pulse = 0.5 + 0.5 * Math.sin(this.time.now / 160);
      g.lineStyle(3, 0x9dff7a, 0.5 + 0.4 * pulse);
      g.strokeCircle(cx, cy, r * (1.6 + 0.25 * pulse));
      if (this.rules.kitchen) {
        g.fillStyle(0xffffff, 0.06);
        g.fillRect(this.sx(0), this.sy(0), 250 * s, 500 * s);
      }
    }
    // ıstaka
    if (showCue && (human || cpuAiming || st === 'roll')) {
      let ang = this.aim.angle,
        pull = this.aim.power;
      if (st === 'roll' && this.cueFly) {
        ang = this.cueFly.a;
        pull = Math.max(-0.15, this.cueFly.p * (1 - this.cueFly.t / 0.06));
      }
      const back = r * 1.15 + pull * 110 * s * 1.6 + 4;
      this.cue
        .setVisible(true)
        .setPosition(cx - Math.cos(ang) * back, cy - Math.sin(ang) * back)
        .setRotation(ang + Math.PI);
      // falso noktasına göre ıstaka hafif yana
      if (this.aim.spinX || this.aim.spinY) {
        const off = this.aim.spinX * r * 0.5;
        this.cue.x += -Math.sin(ang) * off;
        this.cue.y += Math.cos(ang) * off;
      }
    } else this.cue.setVisible(false);
    this.drawControls(ui, human);
    this.drawChars(dt);
    // alt ipucu
    let hint = '';
    if (human) {
      const t = this.hooks.t;
      if (this.rules.inHand) hint = t('hintPlace');
      else if (this.match && this.match.shots < 2) hint = t('hintAim');
    } else if (st === 'cpu') hint = this.hooks.t('thinking', { name: this.name(1) });
    if (this.hint.text !== hint) this.hint.setText(hint);
  }
  drawGuide(g, cx, cy) {
    const L = this.L,
      s = L.s,
      r = T.R * s,
      a = this.aim.angle,
      c = this.balls[0];
    const tr = traceAim(this.balls, c.x, c.y, a);
    const ex = this.sx(tr.x),
      ey = this.sy(tr.y);
    // kesik çizgi
    const len = Math.hypot(ex - cx, ey - cy);
    const dx = (ex - cx) / (len || 1),
      dy = (ey - cy) / (len || 1);
    g.lineStyle(2, 0xffffff, 0.75);
    for (let d = r; d < len - r; d += 14) {
      g.beginPath();
      g.moveTo(cx + dx * d, cy + dy * d);
      g.lineTo(cx + dx * Math.min(d + 8, len - r), cy + dy * Math.min(d + 8, len - r));
      g.strokePath();
    }
    const ok = !tr.ball || targets(this.rules, this.balls).includes(GROUP(tr.ball.n));
    g.lineStyle(2, ok ? 0xffffff : 0xff5a4a, 0.95);
    g.strokeCircle(ex, ey, r);
    if (!ok) {
      g.beginPath();
      g.moveTo(ex - r * 0.6, ey - r * 0.6);
      g.lineTo(ex + r * 0.6, ey + r * 0.6);
      g.moveTo(ex + r * 0.6, ey - r * 0.6);
      g.lineTo(ex - r * 0.6, ey + r * 0.6);
      g.strokePath();
    }
    if (tr.ball && ok) {
      const b = tr.ball;
      let nx = b.x - tr.x,
        ny = b.y - tr.y;
      const nl = Math.hypot(nx, ny) || 1;
      nx /= nl;
      ny /= nl;
      const cos = Math.max(0, Math.cos(a) * nx + Math.sin(a) * ny);
      const gl = C.guide * s * (0.35 + 0.65 * cos);
      g.lineStyle(3, 0xffe27a, 0.9);
      g.beginPath();
      g.moveTo(this.sx(b.x), this.sy(b.y));
      g.lineTo(this.sx(b.x) + nx * gl, this.sy(b.y) + ny * gl);
      g.strokePath();
      // beyazın sapma yönü
      let tx = Math.cos(a) - cos * nx,
        ty = Math.sin(a) - cos * ny;
      const tl = Math.hypot(tx, ty);
      if (tl > 0.05) {
        g.lineStyle(2, 0xffffff, 0.45);
        g.beginPath();
        g.moveTo(ex, ey);
        g.lineTo(ex + (tx / tl) * C.guide * s * 0.45 * tl, ey + (ty / tl) * C.guide * s * 0.45 * tl);
        g.strokePath();
      }
    }
  }
  drawControls(ui, human) {
    const col = this.col,
      a = this.aim,
      W = this.W;
    const on = human ? 1 : 0.35;
    // güç: sağ sütun
    const bx = col.r,
      top = 350,
      bh = 330;
    ui.fillStyle(0x0a1835, 0.55 * on + 0.2);
    ui.fillRoundedRect(bx - 30, top - 6, 60, bh + 12, 22);
    const p = human ? (this.drags.size && [...this.drags.values()].some((d) => d.z === 'power') ? a.power : 0) : a.power;
    const kp = human && !p ? a.keyPower : 0;
    // dolu kısım (yeşil -> kırmızı)
    const fill = p || 0;
    if (fill > 0) {
      const col2 = fill < 0.5 ? 0x5fe36a : fill < 0.8 ? 0xffc93a : 0xff5a3a;
      ui.fillStyle(col2, 0.85);
      ui.fillRoundedRect(bx - 22, top + 2, 44, (bh - 4) * fill, 16);
    }
    if (kp && this.hooks.input.keys.size) {
      ui.lineStyle(2, 0xffe27a, 0.8);
      ui.strokeRect(bx - 24, top + (bh - 4) * kp, 48, 2);
    }
    ui.lineStyle(3, 0xffd77a, 0.8 * on + 0.1);
    ui.strokeRoundedRect(bx - 30, top - 6, 60, bh + 12, 22);
    this.barCue.setPosition(bx, top + 10 + (p || 0) * (bh - 40) * 0.9).setAlpha(0.4 + 0.6 * on);
    this.barCue.setCrop(0, 0, this.barCue.width, Math.max(1, bh - 14 - (p || 0) * (bh - 40) * 0.9));
    // ince ayar tekerleği: sol sütun
    const fx = col.l,
      ft = 350,
      fh = 200;
    ui.fillStyle(0x0a1835, 0.55 * on + 0.2);
    ui.fillRoundedRect(fx - 26, ft, 52, fh, 18);
    const off = ((a.angle / C.fineAim) % 18 + 18) % 18;
    ui.lineStyle(3, 0xcfe9ff, 0.45 * on + 0.15);
    for (let y = ft + 8 + off; y < ft + fh - 6; y += 18) {
      const k = 1 - Math.abs((y - ft - fh / 2) / (fh / 2));
      ui.beginPath();
      ui.moveTo(fx - 18 * k - 4, y);
      ui.lineTo(fx + 18 * k + 4, y);
      ui.strokePath();
    }
    ui.lineStyle(3, 0xffd77a, 0.8 * on + 0.1);
    ui.strokeRoundedRect(fx - 26, ft, 52, fh, 18);
    // falso topu
    const sr = this.spinR;
    this.spinImg.setAlpha(0.45 + 0.55 * on);
    const dx = this.col.l + a.spinX * sr * 0.8,
      dy = 630 - a.spinY * sr * 0.8;
    ui.lineStyle(1.5, 0x000000, 0.25);
    ui.beginPath();
    ui.moveTo(this.col.l - sr * 0.85, 630);
    ui.lineTo(this.col.l + sr * 0.85, 630);
    ui.moveTo(this.col.l, 630 - sr * 0.85);
    ui.lineTo(this.col.l, 630 + sr * 0.85);
    ui.strokePath();
    ui.fillStyle(0xd4232a, 1);
    ui.fillCircle(dx, dy, Math.max(6, sr * 0.17));
    ui.lineStyle(2, 0xffffff, 0.9);
    ui.strokeCircle(dx, dy, Math.max(6, sr * 0.17));
    void W;
  }
  drawChars(dt) {
    const turn = this.rules.turn,
      now = this.time.now / 1000;
    const playing = ['aim', 'cpu', 'roll', 'intro'].includes(this.state);
    this.chars.forEach((c, i) => {
      const P = POSE[i];
      const fr = P[c.pose] ?? P.idle;
      if (c.im.texture.key !== '__DEFAULT') c.im.setFrame(fr);
      const bob = c.pose === 'happy' || c.pose === 'win' ? Math.abs(Math.sin(now * 7)) * -10 : 0;
      c.im.y = 300 + bob;
      c.im.setAlpha(this.match ? 1 : 0.0);
    });
    const show = this.match && playing && this.state !== 'ending';
    this.glow.setVisible(Boolean(show));
    if (show) {
      const x = turn ? this.col.r : this.col.l;
      this.glow.setPosition(x, 300 - this.chars[turn].h * 0.45).setDisplaySize(this.col.w * 1.3, this.chars[turn].h * 1.2);
      this.glow.setAlpha(0.35 + 0.15 * Math.sin(now * 4));
    }
    void dt;
  }

  // ---------- HUD yardımcıları ----------
  /** HUD için küçük top resmi */
  mini(n, size) {
    const key = 'mini' + n + '_' + size;
    if (!this.miniArt || this.miniArt.size !== size) this.miniArt = new BallArt(size);
    if (!this.minis) this.minis = {};
    if (!this.minis[key]) {
      const cv = canvas(size, size);
      let M = ident();
      M = rotate(M, 1, 0, 0, -0.25);
      this.miniArt.paint(cv, n, M);
      this.minis[key] = cv;
    }
    return this.minis[key];
  }
  /** Oyuncunun topları: [{n, on}] */
  tray(p) {
    const g = this.rules.groups[p];
    if (!g) return null;
    const list = this.balls.filter((b) => GROUP(b.n) === g).map((b) => ({ n: b.n, on: b.on }));
    if (remaining(this.balls, g) === 0) list.push({ n: 8, on: this.balls[8].on });
    return list;
  }
}

function W2(scene) {
  return scene.W;
}
/** Matris sütunlarını yeniden dikleştirir */
function ortho(M) {
  const c0 = [M[0], M[3], M[6]],
    c1 = [M[1], M[4], M[7]];
  const n = (v) => {
    const l = Math.hypot(...v);
    return v.map((x) => x / l);
  };
  const a = n(c0);
  const d = a[0] * c1[0] + a[1] * c1[1] + a[2] * c1[2];
  const b = n([c1[0] - d * a[0], c1[1] - d * a[1], c1[2] - d * a[2]]);
  const c = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  return new Float64Array([a[0], b[0], c[0], a[1], b[1], c[1], a[2], b[2], c[2]]);
}
/** Yatay ıstaka tuvalini dik çevirir (uç yukarıda) */
function vertical(src) {
  const cv = canvas(src.height, src.width),
    g = cv.getContext('2d');
  g.translate(src.height, 0);
  g.rotate(Math.PI / 2);
  g.drawImage(src, 0, 0);
  return cv;
}
/** Falso seçimi için büyük düz beyaz top */
function plainBall(size) {
  const cv = canvas(size, size),
    g = cv.getContext('2d');
  const r = size / 2;
  const gr = g.createRadialGradient(r * 0.7, r * 0.6, r * 0.1, r, r, r);
  gr.addColorStop(0, '#ffffff');
  gr.addColorStop(0.6, '#ece6d4');
  gr.addColorStop(1, '#9d9684');
  g.fillStyle = gr;
  g.beginPath();
  g.arc(r, r, r - 1, 0, Math.PI * 2);
  g.fill();
  return cv;
}
