// Bilgisayar - bilgisayar maçları (Node): kurallar, fizik ve yapay zekâ çökmeden bitiyor mu, ne kadar sürüyor?
// Kullanım: node --experimental-default-type=module tools/sim.mjs [maç sayısı] [seviye1] [seviye2]
import { rack, strike, step, newShot, PHYS, cloneBalls, placeOk } from '../js/physics.js';
import { newRules, judge } from '../js/rules.js';
import { think } from '../js/ai.js';

const N = +process.argv[2] || 10;
const lv = [process.argv[3] || 'medium', process.argv[4] || process.argv[3] || 'medium'];
let wins = [0, 0],
  shots = 0,
  fouls = 0,
  maxThink = 0,
  sumThink = 0,
  thinks = 0,
  stuck = 0;
for (let m = 0; m < N; m++) {
  const balls = rack();
  const rules = newRules(m % 2);
  let k = 0;
  while (rules.winner < 0 && k < 300) {
    k++;
    const t0 = performance.now();
    const g = think(balls, rules, lv[rules.turn]);
    let r;
    while (!(r = g.next()).done);
    const shot = r.value;
    const dt = performance.now() - t0;
    maxThink = Math.max(maxThink, dt);
    sumThink += dt;
    thinks++;
    if (shot.place) {
      if (!placeOk(balls, shot.place.x, shot.place.y, 0, rules.kitchen)) throw new Error('bad place');
      balls[0].x = shot.place.x;
      balls[0].y = shot.place.y;
    }
    const before = cloneBalls(balls);
    strike(balls, shot.angle, shot.power, shot.spinX, shot.spinY);
    const ev = newShot();
    let t = 0;
    while (step(balls, PHYS.dt, ev)) {
      t += PHYS.dt;
      if (t > 30) {
        stuck++;
        for (const b of balls) b.vx = b.vy = 0;
        break;
      }
    }
    for (const b of balls)
      if (b.on && (b.x < -1 || b.x > 1001 || b.y < -1 || b.y > 501)) throw new Error('ball off table ' + JSON.stringify(b));
    const res = judge(rules, balls, ev, before);
    shots++;
    if (res.foul) fouls++;
  }
  if (rules.winner >= 0) wins[rules.winner]++;
  console.log('maç', m + 1, 'kazanan', rules.winner, rules.why, 'vuruş', k);
}
console.log({ lv, wins, shotsPerGame: shots / N, foulRate: (fouls / shots).toFixed(2), avgThinkMs: (sumThink / thinks).toFixed(1), maxThinkMs: maxThink.toFixed(0), stuck });
