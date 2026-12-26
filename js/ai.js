// Bilgisayar rakibi: aday vuruşları fizik motorunda baştan sona dener, sonucu kurallarla puanlar.
// Seviyeler nişan / güç hatası, aday sayısı ve konum (sonraki vuruş) hesabıyla ayrılır.
// think() bir üreteçtir: oyun her karede birkaç adım çalıştırır (ekran donmaz).
import { T, AIMS, GROUP, cloneBalls, simulate, strike, placeOk, PHYS } from './physics.js';
import { judge, cloneRules, targets } from './rules.js';
import { AI_LEVELS } from './config.js';

const R = T.R;
const gauss = (rnd) => {
  let u = 0,
    v = 0;
  while (!u) u = rnd();
  while (!v) v = rnd();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};

/** Bir beyaz yerinden sokulabilecek basit vuruşlar (geometri ile): [{ angle, power, q, t, k }] */
export function options(balls, cx, cy, groups) {
  const out = [];
  for (const t of balls) {
    if (!t.on || t.n === 0 || !groups.includes(GROUP(t.n))) continue;
    for (let k = 0; k < AIMS.length; k++) {
      const a = AIMS[k];
      let ux = t.x - a.x,
        uy = t.y - a.y;
      const d2 = Math.hypot(ux, uy);
      ux /= d2;
      uy /= d2;
      const gx = t.x + ux * 2 * R,
        gy = t.y + uy * 2 * R;
      let vx = gx - cx,
        vy = gy - cy;
      const d1 = Math.hypot(vx, vy);
      if (d1 < 1) continue;
      vx /= d1;
      vy /= d1;
      const cos = -(vx * ux + vy * uy); // beyaz yönü ile hedef->cep yönü arasındaki açı
      if (cos < 0.22) continue;
      // orta cebe çok yatık girişler olmaz
      if ((k === 1 || k === 4) && Math.abs(uy) < 0.55) continue;
      if (blocked(balls, cx, cy, gx, gy, [0, t.n])) continue;
      if (blocked(balls, t.x, t.y, a.x, a.y, [0, t.n])) continue;
      // gereken hız: hedef top cebe varmalı, beyaz yolda yavaşlar
      const aE = 430;
      const vo = Math.sqrt(2 * aE * (d2 + 40));
      const v0 = Math.sqrt((vo / (0.97 * cos)) ** 2 + 2 * aE * d1);
      const q = cos * cos * (1 / (1 + d1 / 600)) * (1 / (1 + d2 / 500));
      out.push({ angle: Math.atan2(vy, vx), power: v0 / PHYS.maxV, q, t: t.n, k });
    }
  }
  return out.sort((a, b) => b.q - a.q);
}
function blocked(balls, x1, y1, x2, y2, skip) {
  const dx = x2 - x1,
    dy = y2 - y1,
    L2 = dx * dx + dy * dy || 1;
  for (const b of balls) {
    if (!b.on || skip.includes(b.n)) continue;
    let t = ((b.x - x1) * dx + (b.y - y1) * dy) / L2;
    if (t < 0 || t > 1) continue;
    const px = x1 + dx * t - b.x,
      py = y1 + dy * t - b.y;
    if (px * px + py * py < (2 * R - 0.5) ** 2) return true;
  }
  return false;
}

/** Vuruştan sonra masanın sırası gelen oyuncu için ne kadar iyi olduğu (0..1) */
function position(balls, rules, p) {
  const c = balls[0];
  if (!c.on) return 0;
  const o = options(balls, c.x, c.y, targets(rules, balls, p));
  if (!o.length) return 0;
  return Math.min(1, o[0].q * 1.2 + Math.min(o.length, 4) * 0.05);
}

/** Yerleştirme adayları (topu elde) */
function places(balls, rules) {
  const out = [];
  const g = targets(rules, balls);
  for (const t of balls) {
    if (!t.on || t.n === 0 || !g.includes(GROUP(t.n))) continue;
    for (let k = 0; k < AIMS.length; k++) {
      const a = AIMS[k];
      let ux = t.x - a.x,
        uy = t.y - a.y;
      const d = Math.hypot(ux, uy);
      ux /= d;
      uy /= d;
      if ((k === 1 || k === 4) && Math.abs(uy) < 0.6) continue;
      for (const D of [70, 150]) {
        const x = t.x + ux * (2 * R + D),
          y = t.y + uy * (2 * R + D);
        if (placeOk(balls, x, y, 0, rules.kitchen) && !blocked(balls, t.x, t.y, a.x, a.y, [0, t.n]))
          out.push({ x, y, q: 1 / (1 + d / 500) });
      }
    }
  }
  out.sort((a, b) => b.q - a.q);
  return out.slice(0, 8);
}

/**
 * Üreteç: her deneme sonrası yield eder, sonunda vuruşu döndürür.
 * shot = { angle, power, spinX, spinY, place: {x,y} | null }
 */
export function* think(balls0, rules0, levelName, rnd = Math.random) {
  const L = AI_LEVELS[levelName] || AI_LEVELS.medium;
  const me = rules0.turn;
  const c0 = balls0[0];

  // açılış
  if (rules0.breakShot) {
    let place = null;
    if (rules0.inHand) {
      for (let i = 0; i < 20 && !place; i++) {
        const x = 200 + rnd() * 30,
          y = 250 + (rnd() - 0.5) * 120;
        if (placeOk(balls0, x, y, 0, true)) place = { x, y };
      }
    }
    const cx = place ? place.x : c0.x,
      cy = place ? place.y : c0.y;
    let apex = null,
      bd = 1e9;
    for (const b of balls0)
      if (b.on && b.n) {
        const d = Math.hypot(b.x - 750, b.y - 250);
        if (d < bd) {
          bd = d;
          apex = b;
        }
      }
    const ang = Math.atan2(apex.y - cy, apex.x - cx) + gauss(rnd) * 0.004;
    return { angle: ang, power: L.breakPower, spinX: 0, spinY: 0, place };
  }

  const spots = rules0.inHand ? places(balls0, rules0) : [];
  if (!spots.length) spots.push(null);
  if (rules0.inHand && !spots[0]) {
    // uygun yer yoksa boş bir yer bul
    for (let i = 0; i < 200; i++) {
      const x = R + rnd() * (T.L - 2 * R),
        y = R + rnd() * (T.H - 2 * R);
      if (placeOk(balls0, x, y, 0, rules0.kitchen)) {
        spots[0] = { x, y };
        break;
      }
    }
  }

  const tries = [];
  for (const sp of spots) {
    const cx = sp ? sp.x : c0.x,
      cy = sp ? sp.y : c0.y;
    const op = options(balls0, cx, cy, targets(rules0, balls0)).slice(0, L.options);
    for (const o of op)
      for (const f of L.powers)
        for (const s of L.spins) tries.push({ angle: o.angle, power: Math.min(1, o.power * f), spinX: s[0], spinY: s[1], place: sp, q: o.q });
  }
  // sokulacak vuruş yoksa: savunma (kendi topuna doğrudan, hafif)
  if (!tries.length) {
    const cx = spots[0] ? spots[0].x : c0.x,
      cy = spots[0] ? spots[0].y : c0.y;
    const g = targets(rules0, balls0);
    for (const t of balls0) {
      if (!t.on || !t.n || !g.includes(GROUP(t.n))) continue;
      const a = Math.atan2(t.y - cy, t.x - cx);
      for (const da of [0, -0.05, 0.05, -0.12, 0.12])
        for (const pw of [0.3, 0.5]) tries.push({ angle: a + da, power: pw, spinX: 0, spinY: 0, place: spots[0], q: 0 });
    }
    // hiç yoksa (topların arkasında) rastgele açılar
    for (let i = 0; tries.length < 12 && i < 24; i++)
      tries.push({ angle: rnd() * Math.PI * 2, power: 0.4 + rnd() * 0.4, spinX: 0, spinY: 0, place: spots[0], q: 0 });
  }

  let scored = [];
  for (const tr of tries.slice(0, L.maxSims)) {
    const balls = cloneBalls(balls0),
      rules = cloneRules(rules0);
    if (tr.place) {
      balls[0].x = tr.place.x;
      balls[0].y = tr.place.y;
    }
    const before = cloneBalls(balls);
    strike(balls, tr.angle, tr.power, tr.spinX, tr.spinY);
    const ev = simulate(balls);
    const res = judge(rules, balls, ev, before);
    let sc;
    if (res.win) sc = 10000;
    else if (res.lose) sc = -10000;
    else if (res.foul) sc = -900;
    else if (res.cont) sc = 1000 + res.potOwn * 60 + L.posW * 600 * position(balls, rules, me);
    else sc = -L.posW * 500 * position(balls, rules, 1 - me) + (tr.q ? 0 : 50);
    scored.push({ ...tr, sc });
    yield;
  }
  scored.sort((a, b) => b.sc - a.sc);
  // kolay seviye bazen en iyisini değil ilk üçten birini seçer
  let pick = scored[0];
  if (L.sloppy && scored.length > 1 && rnd() < L.sloppy) pick = scored[Math.min(scored.length - 1, 1 + Math.floor(rnd() * 2))];
  if (!pick) return { angle: rnd() * 6.28, power: 0.5, spinX: 0, spinY: 0, place: spots[0] };
  return {
    angle: pick.angle + gauss(rnd) * L.aimErr,
    power: Math.max(0.08, Math.min(1, pick.power * (1 + gauss(rnd) * L.powErr))),
    spinX: pick.spinX,
    spinY: pick.spinY,
    place: pick.place,
  };
}
