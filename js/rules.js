// 8 top kuralları (sade, gündelik oyun için).
// - Açılışta masa açıktır. Açılış dışı ilk geçerli vuruşta ilk giren topun türü (düz / çizgili) oyuncunun olur.
// - Faul: beyaz cebe girer, hiçbir topa değmez, ilk değdiği top yanlıştır, ya da hiçbir top girmez ve
//   temastan sonra hiçbir top banda gitmez. Faulde rakip topu istediği yere koyar.
// - Kendi türünden top sokan (faulsüz) devam eder.
// - 8: kendi toplarını bitirdikten sonra faulsüz sokan kazanır; erken ya da faulle sokan kaybeder.
//   Açılışta giren 8 ayak noktasına geri konur.
import { GROUP, T, placeOk } from './physics.js';

export function newRules(first = 0) {
  return { turn: first, groups: [null, null], open: true, breakShot: true, inHand: true, kitchen: true, winner: -1, why: '' };
}
export function cloneRules(r) {
  return { ...r, groups: [...r.groups] };
}
export const other = (g) => (g === 'solid' ? 'stripe' : 'solid');

/** Oyuncunun masada kalan topları */
export function remaining(balls, g) {
  if (!g) return 7;
  let n = 0;
  for (const b of balls) if (b.on && GROUP(b.n) === g) n++;
  return n;
}
/** Şu an vurulması gereken türler (ilk değmesi gereken) */
export function targets(rules, balls, p = rules.turn) {
  const g = rules.groups[p];
  if (!g) return ['solid', 'stripe'];
  return remaining(balls, g) === 0 ? ['eight'] : [g];
}

/**
 * Vuruş sonucunu kurallara göre işler (rules ve balls değişir).
 * before: vuruştan önceki toplar (8 için "kendi topları bitmiş miydi" bilgisi)
 * Dönüş: { foul, reason, cont, assigned, win, lose, potOwn }
 */
export function judge(rules, balls, ev, before) {
  const p = rules.turn,
    o = 1 - p;
  const wasBreak = rules.breakShot;
  const myG = rules.groups[p];
  const cleared = myG && remaining(before, myG) === 0;
  const pot = ev.potted;
  const cuePot = pot.includes(0),
    eightPot = pot.includes(8);
  let foul = false,
    reason = '';
  if (cuePot) {
    foul = true;
    reason = 'scratch';
  } else if (ev.first == null) {
    foul = true;
    reason = 'noHit';
  } else {
    const fg = GROUP(ev.first);
    const want = !myG ? ['solid', 'stripe'] : cleared ? ['eight'] : [myG];
    if (!wasBreak && !want.includes(fg)) {
      foul = true;
      reason = 'wrongBall';
    } else if (!wasBreak && !pot.length && !ev.rail) {
      foul = true;
      reason = 'noRail';
    }
  }
  const res = { foul, reason, cont: false, assigned: null, win: false, lose: false, potOwn: 0 };
  rules.breakShot = false;
  rules.kitchen = false;

  if (eightPot) {
    if (wasBreak) {
      respot8(balls);
    } else {
      if (foul || !cleared) {
        res.lose = true;
        rules.winner = o;
        rules.why = foul ? 'eightFoul' : 'eightEarly';
      } else {
        res.win = true;
        rules.winner = p;
        rules.why = 'eight';
      }
      return res;
    }
  }
  // tür ataması
  if (rules.open && !wasBreak && !foul) {
    const firstPot = pot.find((n) => n !== 0 && n !== 8);
    if (firstPot != null) {
      const g = GROUP(firstPot);
      rules.groups[p] = g;
      rules.groups[o] = other(g);
      rules.open = false;
      res.assigned = g;
    }
  }
  const g = rules.groups[p];
  res.potOwn = pot.filter((n) => n !== 0 && n !== 8 && (!g || GROUP(n) === g)).length;
  res.cont = !foul && res.potOwn > 0;
  if (cuePot) {
    const c = balls[0];
    c.on = true;
    c.vx = c.vy = 0;
    c.top = c.side = 0;
    c.sink = -1;
    c.x = 250;
    c.y = 250;
  }
  rules.inHand = foul;
  if (!res.cont) rules.turn = o;
  return res;
}

/** Açılışta giren 8'i ayak noktasına (doluysa geriye doğru ilk boş yere) koyar */
export function respot8(balls) {
  const b = balls[8];
  b.on = true;
  b.vx = b.vy = 0;
  b.sink = -1;
  for (let x = 750; x < T.L - T.R; x += 2) {
    if (placeOk(balls, x, 250, 8)) {
      b.x = x;
      b.y = 250;
      return;
    }
  }
  b.x = 750;
  b.y = 250;
}
