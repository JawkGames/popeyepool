// Bilardo fiziği (Phaser'sız, Node'da da çalışır: yapay zekâ ve testler aynı kodu kullanır).
// Dünya: çuha 0..1000 x 0..500 birim (1 birim ≈ 2.5 mm). Toplar eşit kütleli daireler.
// Bant: cep ağızları arasında doğru parçaları + cep çeneleri; top merkezi çuhadan taşarsa cebe düşer.
// Falso: beyaz topta iki değer. top = ileri/geri (vuruşta aktarılır, ilk top temasında hıza eklenir),
// side = sağ/sol (bantta sekme açısını çevirir). İkisi de kayarken zamanla söner.

export const T = { L: 1000, H: 500, R: 12.5 };
export const PHYS = {
  roll: 300, // yuvarlanma yavaşlaması (birim/sn²)
  drag: 0.42, // hızla orantılı sürtünme (1/sn)
  stop: 4, // bunun altındaki hız durur
  ballE: 0.94, // top-top esneklik
  railE: 0.78, // bant esnekliği
  railT: 0.9, // bantta teğet hız kaybı
  topK: 0.78, // ileri/geri falsonun temasta hıza katkısı
  topDecay: 1.5, // ileri/geri falsonun sönme hızı (1/sn)
  sideK: 0.34, // yan falsonun bantta açıya etkisi (radyan / birim falso)
  sideDecay: 0.35,
  maxV: 2700, // en sert vuruş
  dt: 1 / 120,
};

// Cepler: ağız eni (köşe a, orta b), cep merkezi ve yakalama yarıçapı
const A = 36,
  B = 27;
export const POCKETS = [
  { x: -7, y: -7, r: 25, c: 1 },
  { x: 500, y: -13, r: 22, c: 0 },
  { x: 1007, y: -7, r: 25, c: 1 },
  { x: -7, y: 507, r: 25, c: 1 },
  { x: 500, y: 513, r: 22, c: 0 },
  { x: 1007, y: 507, r: 25, c: 1 },
];
// Cebe nişan noktası (ağzın biraz içi): yapay zekâ ve nişan yardımı için
export const AIMS = [
  { x: 4, y: 4 },
  { x: 500, y: -2 },
  { x: 996, y: 4 },
  { x: 4, y: 496 },
  { x: 500, y: 502 },
  { x: 996, y: 496 },
];

// Bant doğru parçaları (üst sol köşeden başlayıp simetriyle çoğaltılır)
function buildRails() {
  const top = [
    [A, 0, 500 - B, 0],
    [500 + B, 0, 1000 - A, 0],
    // çeneler (ağızdan cebe doğru eğik)
    [A, 0, A - 11, -16],
    [500 - B, 0, 500 - B + 5, -18],
    [500 + B, 0, 500 + B - 5, -18],
    [1000 - A, 0, 1000 - A + 11, -16],
  ];
  const left = [
    [0, A, 0, 500 - A],
    [0, A, -16, A - 11],
    [0, 500 - A, -16, 500 - A + 11],
  ];
  const out = [];
  for (const s of top) {
    out.push(s);
    out.push([s[0], 500 - s[1], s[2], 500 - s[3]]);
  }
  for (const s of left) {
    out.push(s);
    out.push([1000 - s[0], s[1], 1000 - s[2], s[3]]);
  }
  return out.map(([x1, y1, x2, y2]) => {
    const dx = x2 - x1,
      dy = y2 - y1,
      len = Math.hypot(dx, dy);
    return { x1, y1, x2, y2, dx, dy, len2: len * len };
  });
}
export const RAILS = buildRails();

export const GROUP = (n) => (n === 0 ? 'cue' : n === 8 ? 'eight' : n < 8 ? 'solid' : 'stripe');

/** Başlangıç dizilişi (üçgen, tepe ayak noktasında). Köşelerde birer düz ve çizgili, ortada 8. */
export function rack(rnd = Math.random) {
  const R = T.R,
    gap = 0.15,
    d = 2 * R + gap,
    apx = 750,
    apy = 250;
  // 15 yer: satır satır (1,2,3,4,5)
  const spots = [];
  for (let row = 0; row < 5; row++)
    for (let k = 0; k <= row; k++) spots.push({ x: apx + row * d * Math.cos(Math.PI / 6), y: apy + (k - row / 2) * d });
  // yer 4 = orta (3. satırın ortası) -> 8; arka köşeler (10 ve 14) bir düz bir çizgili
  const solids = [1, 2, 3, 4, 5, 6, 7],
    stripes = [9, 10, 11, 12, 13, 14, 15];
  shuffle(solids, rnd);
  shuffle(stripes, rnd);
  const nums = new Array(15);
  nums[4] = 8;
  const s1 = rnd() < 0.5;
  nums[10] = s1 ? solids.pop() : stripes.pop();
  nums[14] = s1 ? stripes.pop() : solids.pop();
  const rest = shuffle([...solids, ...stripes], rnd);
  for (let i = 0; i < 15; i++) if (nums[i] == null) nums[i] = rest.pop();
  const balls = [ball(0, 220, 250)];
  spots.forEach((p, i) => balls.push(ball(nums[i], p.x + (rnd() - 0.5) * 0.2, p.y + (rnd() - 0.5) * 0.2)));
  balls.sort((a, b) => a.n - b.n);
  return balls;
}
function shuffle(a, rnd) {
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}
export function ball(n, x, y) {
  return { n, x, y, vx: 0, vy: 0, on: true, top: 0, side: 0, sink: -1 };
}
export function cloneBalls(balls) {
  return balls.map((b) => ({ ...b }));
}

/** Topun yeri geçerli mi (çuha içinde, başka topla çakışmıyor) */
export function placeOk(balls, x, y, self = 0, kitchen = false) {
  const R = T.R;
  if (x < R || x > T.L - R || y < R || y > T.H - R) return false;
  if (kitchen && x > 250) return false;
  for (const b of balls) if (b.on && b.n !== self && (b.x - x) ** 2 + (b.y - y) ** 2 < (2 * R + 0.6) ** 2) return false;
  return true;
}

/** Vuruş: beyaz topa hız ve falso verir. spinX = yan (-1 sol .. 1 sağ), spinY = ileri(+)/geri(-) */
export function strike(balls, angle, power, spinX = 0, spinY = 0) {
  const c = balls[0];
  const v = Math.max(0, Math.min(1, power)) * PHYS.maxV;
  c.vx = Math.cos(angle) * v;
  c.vy = Math.sin(angle) * v;
  c.top = spinY * v;
  c.side = spinX;
}

export function moving(balls) {
  for (const b of balls) if (b.on && (b.vx || b.vy)) return true;
  return false;
}

/**
 * Bir zaman adımı. ev: olay kaydı (shot nesnesi) — ilk temas, bant, cebe giren, sesler için çarpışmalar.
 * Dönüş: hâlâ hareket var mı
 */
export function step(balls, dt, ev) {
  const R = T.R;
  let vmax = 0;
  for (const b of balls) if (b.on) vmax = Math.max(vmax, Math.abs(b.vx) + Math.abs(b.vy));
  if (!vmax) return false;
  const n = Math.min(12, Math.max(1, Math.ceil((vmax * dt) / (R * 0.45))));
  const h = dt / n;
  for (let s = 0; s < n; s++) {
    for (const b of balls) {
      if (!b.on || (!b.vx && !b.vy)) continue;
      b.x += b.vx * h;
      b.y += b.vy * h;
      if (b.n === 0) {
        const k = Math.exp(-PHYS.topDecay * h);
        b.top *= k;
        b.side *= Math.exp(-PHYS.sideDecay * h);
      }
    }
    collideBalls(balls, ev);
    for (const b of balls) if (b.on) collideRails(b, ev) || pocket(b, ev);
  }
  // sürtünme
  let any = false;
  for (const b of balls) {
    if (!b.on) continue;
    const v = Math.hypot(b.vx, b.vy);
    if (!v) continue;
    const nv = Math.max(0, v - PHYS.roll * dt - v * PHYS.drag * dt);
    if (nv < PHYS.stop && (b.x < 0 || b.x > T.L || b.y < 0 || b.y > T.H)) {
      // cep ağzında duran top içeri yuvarlanır
      const p = nearestPocket(b);
      const d = Math.hypot(p.x - b.x, p.y - b.y) || 1;
      b.vx = ((p.x - b.x) / d) * 60;
      b.vy = ((p.y - b.y) / d) * 60;
      any = true;
    } else if (nv < PHYS.stop) {
      b.vx = b.vy = 0;
      if (b.n === 0) b.top = b.side = 0;
    } else {
      b.vx *= nv / v;
      b.vy *= nv / v;
      any = true;
    }
  }
  return any;
}

function collideBalls(balls, ev) {
  const R2 = 2 * T.R;
  for (let i = 0; i < balls.length; i++) {
    const a = balls[i];
    if (!a.on) continue;
    for (let j = i + 1; j < balls.length; j++) {
      const b = balls[j];
      if (!b.on) continue;
      const dx = b.x - a.x,
        dy = b.y - a.y;
      if (Math.abs(dx) > R2 || Math.abs(dy) > R2) continue;
      const d2 = dx * dx + dy * dy;
      if (d2 >= R2 * R2 || d2 === 0) continue;
      const d = Math.sqrt(d2),
        nx = dx / d,
        ny = dy / d;
      // iç içe girmeyi düzelt
      const push = (R2 - d) / 2 + 0.01;
      a.x -= nx * push;
      a.y -= ny * push;
      b.x += nx * push;
      b.y += ny * push;
      const rel = (a.vx - b.vx) * nx + (a.vy - b.vy) * ny;
      if (rel <= 0) continue;
      // ilk temas (beyaz top)
      const cue = a.n === 0 ? a : b.n === 0 ? b : null;
      let dirx = 0,
        diry = 0;
      if (cue) {
        const sp = Math.hypot(cue.vx, cue.vy) || 1;
        dirx = cue.vx / sp;
        diry = cue.vy / sp;
        if (ev && ev.first == null) ev.first = cue === a ? b.n : a.n;
      }
      const j0 = ((1 + PHYS.ballE) / 2) * rel;
      a.vx -= j0 * nx;
      a.vy -= j0 * ny;
      b.vx += j0 * nx;
      b.vy += j0 * ny;
      if (cue && cue.top) {
        // ileri / geri falso: temastan sonra beyaz top ilerler ya da geri çekilir
        const k = PHYS.topK * cue.top;
        cue.vx += dirx * k;
        cue.vy += diry * k;
        cue.top = 0;
      }
      if (ev) {
        ev.touched = true;
        if (ev.sounds) ev.sounds.push({ t: 'ball', v: rel, x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
      }
    }
  }
}

function collideRails(b, ev) {
  const R = T.R;
  // çuhanın içinde ve banttan uzaksa denetleme
  if (b.x > R + 1 && b.x < T.L - R - 1 && b.y > R + 1 && b.y < T.H - R - 1) return false;
  let hit = false;
  for (const s of RAILS) {
    let t = ((b.x - s.x1) * s.dx + (b.y - s.y1) * s.dy) / s.len2;
    t = t < 0 ? 0 : t > 1 ? 1 : t;
    const px = s.x1 + s.dx * t,
      py = s.y1 + s.dy * t;
    const dx = b.x - px,
      dy = b.y - py,
      d2 = dx * dx + dy * dy;
    if (d2 >= R * R || d2 === 0) continue;
    const d = Math.sqrt(d2),
      nx = dx / d,
      ny = dy / d;
    b.x = px + nx * (R + 0.01);
    b.y = py + ny * (R + 0.01);
    const vn = b.vx * nx + b.vy * ny;
    if (vn >= 0) continue;
    const tx = -ny,
      ty = nx,
      vt = b.vx * tx + b.vy * ty;
    let nvx = -vn * PHYS.railE * nx + vt * PHYS.railT * tx,
      nvy = -vn * PHYS.railE * ny + vt * PHYS.railT * ty;
    if (b.n === 0 && b.side) {
      // yan falso sekme açısını çevirir (sağ falso = saat yönü)
      const ang = b.side * PHYS.sideK * Math.min(1, -vn / 600 + 0.35);
      const c = Math.cos(ang),
        sn = Math.sin(ang);
      [nvx, nvy] = [nvx * c - nvy * sn, nvx * sn + nvy * c];
      b.side *= 0.55;
    }
    if (b.n === 0) b.top *= 0.4;
    b.vx = nvx;
    b.vy = nvy;
    hit = true;
    if (ev) {
      if (ev.touched) ev.rail = true;
      if (b.n === 0 && !ev.touched) ev.cueRailBefore = true;
      if (ev.sounds) ev.sounds.push({ t: 'rail', v: -vn, x: b.x, y: b.y });
    }
  }
  return hit;
}

function nearestPocket(b) {
  let best = POCKETS[0],
    bd = 1e9;
  for (const p of POCKETS) {
    const d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < bd) {
      bd = d;
      best = p;
    }
  }
  return best;
}

function pocket(b, ev) {
  const R = T.R;
  const out = b.x < 0 || b.x > T.L || b.y < 0 || b.y > T.H;
  if (!out) return false;
  let best = null,
    bd = 1e9;
  for (let i = 0; i < POCKETS.length; i++) {
    const p = POCKETS[i],
      d = Math.hypot(b.x - p.x, b.y - p.y);
    if (d < bd) {
      bd = d;
      best = i;
    }
  }
  const p = POCKETS[best];
  const past = Math.max(-b.x, b.x - T.L, -b.y, b.y - T.H);
  if (bd < p.r || past > R * 0.55) {
    b.on = false;
    b.pocket = best;
    b.px = b.x;
    b.py = b.y;
    b.pvx = b.vx;
    b.pvy = b.vy;
    b.vx = b.vy = 0;
    if (ev) {
      ev.potted.push(b.n);
      if (ev.sounds) ev.sounds.push({ t: 'pocket', v: 1, x: p.x, y: p.y, n: b.n });
    }
    return true;
  }
  // ağızda yavaşlayan top cebe doğru çekilir
  b.vx += (p.x - b.x) * 0.02;
  b.vy += (p.y - b.y) * 0.02;
  return false;
}

/** Yeni vuruş kaydı */
export function newShot(sounds = false) {
  return { first: null, touched: false, rail: false, potted: [], sounds: sounds ? [] : null };
}

/** Vuruşu sonuna kadar hesaplar (yapay zekâ). En çok maxT saniye. */
export function simulate(balls, maxT = 14) {
  const ev = newShot(false);
  let t = 0;
  while (t < maxT && step(balls, PHYS.dt, ev)) t += PHYS.dt;
  // takılan top kalırsa durdur
  for (const b of balls) b.vx = b.vy = 0;
  return ev;
}

/**
 * Nişan çizgisi: beyaz topun (x, y) noktasından a açısıyla gittiğinde ilk neye değer?
 * Dönüş: { x, y (beyazın temas anındaki merkezi), ball (değdiği top) | null, rail: bant normal açısı }
 */
export function traceAim(balls, x, y, a) {
  const R = T.R,
    dx = Math.cos(a),
    dy = Math.sin(a);
  let best = 1e9,
    hitBall = null;
  for (const b of balls) {
    if (!b.on || b.n === 0) continue;
    const fx = b.x - x,
      fy = b.y - y;
    const t = fx * dx + fy * dy;
    if (t <= 0) continue;
    const c2 = fx * fx + fy * fy - t * t,
      r2 = 4 * R * R;
    if (c2 > r2) continue;
    const s = t - Math.sqrt(r2 - c2);
    if (s < best) {
      best = s;
      hitBall = b;
    }
  }
  // banda (dikdörtgen içi, yarıçap kadar içeride)
  let tr = 1e9;
  if (dx > 0) tr = Math.min(tr, (T.L - R - x) / dx);
  if (dx < 0) tr = Math.min(tr, (R - x) / dx);
  if (dy > 0) tr = Math.min(tr, (T.H - R - y) / dy);
  if (dy < 0) tr = Math.min(tr, (R - y) / dy);
  if (tr < best) return { x: x + dx * tr, y: y + dy * tr, ball: null, dist: tr };
  return { x: x + dx * best, y: y + dy * best, ball: hitBall, dist: best };
}
