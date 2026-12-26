// Görseller: sprite sayfaları (assets/sprites) + kodla çizilen bilardo masası, toplar, ıstaka, gemi salonu ve kapak.
// Toplar piksel piksel boyanır: her topun dönme matrisi var, yuvarlandıkça numarası ve şeridi döner.
import { C, THEMES, layout } from './config.js';
import { T, POCKETS, RAILS } from './physics.js';

// Sprite sayfaları: 4 sütun x 3 satır, kare hücre (tools/sprites.py üretir)
export const SHEETS = {
  hero: { file: 'hero.webp', cell: 256, base: 244 },
  items: { file: 'items.webp', cell: 256, base: 244 },
};
export const UNIT = 220;
export const F = {
  hero: { stand: 0, push: 1, flex: 2, crouch: 3, back: 4, fall: 8, dizzy: 9, spinach: 10, win: 11 },
  ball: 0, spinach: 1, barrel: 2, buoy: 3,
  pirate: { stand: 4, walk: 5, jump: 6, back: 7 },
  gull: { sit: 8, fly: 9, back: 10 },
  coin: 11,
};

let seed = 7;
const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export function canvas(w, h) {
  const cv = document.createElement('canvas');
  cv.width = Math.max(1, Math.ceil(w));
  cv.height = Math.max(1, Math.ceil(h));
  return cv;
}
function grad(g, x0, y0, x1, y1, stops) {
  const gr = g.createLinearGradient(x0, y0, x1, y1);
  stops.forEach((c, i) => gr.addColorStop(i / (stops.length - 1), c));
  return gr;
}
function rrect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.closePath();
}

// ---------------- sprite sayfaları ----------------
export async function loadSheets() {
  const out = {};
  await Promise.all(
    Object.keys(SHEETS).map(
      (n) =>
        new Promise((res) => {
          const img = new Image();
          const url = './assets/sprites/' + SHEETS[n].file + '?v=' + C.surum;
          const end = () => {
            if (img.naturalWidth) out[n] = img;
            res();
          };
          img.onload = end;
          // Test sunucusu (raw.githack) görselleri başka kökenden verir: CORS ile istenmezse tuval kirlenir ve sahne açılmaz.
          img.onerror = () => {
            if (img.crossOrigin) {
              img.crossOrigin = null;
              img.src = url;
            } else end();
          };
          img.crossOrigin = 'anonymous';
          img.src = url;
        }),
    ),
  );
  return out;
}
/** Sprite karesini tuvale çizer: (x, y) = ayak noktası, hh = ekrandaki boy */
export function putFrame(g, img, frame, x, y, hh, { flip = false } = {}) {
  if (!img) return;
  const cell = 256,
    sx = (frame % 4) * cell,
    sy = Math.floor(frame / 4) * cell,
    k = hh / UNIT;
  g.save();
  g.translate(x, y);
  if (flip) g.scale(-1, 1);
  g.drawImage(img, sx, sy, cell, cell, -cell * 0.5 * k, -244 * k, cell * k, cell * k);
  g.restore();
}

// ---------------- toplar ----------------
export const BALL_COLORS = ['#f4f1e6', '#f2c41c', '#1f4fbf', '#d3242a', '#5a2d91', '#f07a18', '#11804a', '#7d1d1f', '#161616'];
const hexRGB = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const RGB = BALL_COLORS.map(hexRGB);
export const ballColor = (n) => BALL_COLORS[n === 0 ? 0 : n > 8 ? n - 8 : n];

/** Dönme matrisi (yerel -> görünüm), satır düzeninde 3x3 */
export const ident = () => new Float64Array([1, 0, 0, 0, 1, 0, 0, 0, 1]);
export function randomOrient(r = Math.random) {
  let M = ident();
  M = rotate(M, 1, 0, 0, r() * 6.28);
  M = rotate(M, 0, 1, 0, r() * 6.28);
  return rotate(M, 0, 0, 1, r() * 6.28);
}
/** M'yi (ax, ay, az) ekseni çevresinde a radyan döndürür (görünüm uzayında) */
export function rotate(M, ax, ay, az, a) {
  const c = Math.cos(a),
    s = Math.sin(a),
    t = 1 - c;
  const r = [t * ax * ax + c, t * ax * ay - s * az, t * ax * az + s * ay, t * ax * ay + s * az, t * ay * ay + c, t * ay * az - s * ax, t * ax * az - s * ay, t * ay * az + s * ax, t * az * az + c];
  const o = new Float64Array(9);
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 3; j++) o[i * 3 + j] = r[i * 3] * M[j] + r[i * 3 + 1] * M[3 + j] + r[i * 3 + 2] * M[6 + j];
  return o;
}
/** Masada (dx, dy) kadar yuvarlanan topun dönmesi */
export function roll(M, dx, dy) {
  const d = Math.hypot(dx, dy);
  if (d < 1e-6) return M;
  return rotate(M, -dy / d, dx / d, 0, d / T.R);
}

export class BallArt {
  /** size: tuval kenarı (piksel) */
  constructor(size) {
    this.size = size;
    const N = size * size;
    this.nx = new Float32Array(N);
    this.ny = new Float32Array(N);
    this.nz = new Float32Array(N);
    this.dif = new Float32Array(N);
    this.spec = new Float32Array(N);
    this.alpha = new Uint8ClampedArray(N);
    const r = size / 2 - 0.5,
      lx = -0.36,
      ly = -0.48,
      lz = 0.8;
    for (let j = 0; j < size; j++)
      for (let i = 0; i < size; i++) {
        const k = j * size + i;
        const x = (i + 0.5 - size / 2) / r,
          y = (j + 0.5 - size / 2) / r,
          q = x * x + y * y;
        const d = Math.sqrt(q) * r;
        const a = Math.max(0, Math.min(1, r - d + 0.5));
        this.alpha[k] = a * 255;
        if (!a) continue;
        const z = Math.sqrt(Math.max(0, 1 - Math.min(1, q)));
        this.nx[k] = x;
        this.ny[k] = y;
        this.nz[k] = z;
        const nl = Math.max(0, x * lx + y * ly + z * lz);
        this.dif[k] = 0.3 + 0.82 * nl - 0.12 * (1 - z);
        // yansıyan ışık (bakış z)
        const rz = 2 * nl * z - lz;
        this.spec[k] = Math.pow(Math.max(0, rz), 46) * 255 * 0.95 + Math.pow(Math.max(0, rz), 6) * 26;
      }
    // numara dairesi dokuları (1..15)
    this.digits = [];
    const D = 40;
    for (let n = 1; n <= 15; n++) {
      const cv = canvas(D, D),
        g = cv.getContext('2d');
      g.fillStyle = '#fff';
      g.fillRect(0, 0, D, D);
      g.fillStyle = '#111';
      g.textAlign = 'center';
      g.textBaseline = 'middle';
      g.font = (n > 9 ? 22 : 27) + 'px Arial Black, Arial, sans-serif';
      g.fillText(String(n), D / 2, D / 2 + 2);
      this.digits[n] = { d: g.getImageData(0, 0, D, D).data, D };
    }
  }
  /** Topu tuvale boyar (M: dönme matrisi) */
  paint(cv, n, M) {
    const S = this.size;
    const g = cv.getContext('2d');
    if (!this.img || this.img.width !== S) this.img = g.createImageData(S, S);
    const out = this.img.data;
    const base = RGB[n === 0 ? 0 : n > 8 ? n - 8 : n];
    const white = RGB[0];
    const stripe = n > 8,
      dg = this.digits[n];
    for (let k = 0, p = 0; k < S * S; k++, p += 4) {
      const al = this.alpha[k];
      out[p + 3] = al;
      if (!al) continue;
      const x = this.nx[k],
        y = this.ny[k],
        z = this.nz[k];
      // yerel koordinat: L = M^T N
      const Lx = M[0] * x + M[3] * y + M[6] * z,
        Ly = M[1] * x + M[4] * y + M[7] * z,
        Lz = M[2] * x + M[5] * y + M[8] * z;
      let r, gg, b;
      if (n === 0) {
        // beyaz top: üç eksende küçük kırmızı benek (dönüş görünsün)
        const dot = Math.abs(Lz) > 0.965 || Math.abs(Lx) > 0.965 || Math.abs(Ly) > 0.965;
        [r, gg, b] = dot ? [200, 40, 40] : white;
      } else if (Math.abs(Lz) > 0.875) {
        // numara dairesi
        const u = (Lz > 0 ? Lx : -Lx) / 0.484,
          v = Ly / 0.484;
        const ix = Math.max(0, Math.min(dg.D - 1, ((u + 1) / 2) * dg.D)) | 0,
          iy = Math.max(0, Math.min(dg.D - 1, ((v + 1) / 2) * dg.D)) | 0;
        const q = (iy * dg.D + ix) * 4;
        r = dg.d[q];
        gg = dg.d[q + 1];
        b = dg.d[q + 2];
      } else if (stripe && Math.abs(Lx) > 0.7) [r, gg, b] = white;
      else [r, gg, b] = base;
      const f = this.dif[k],
        s = this.spec[k];
      out[p] = r * f + s;
      out[p + 1] = gg * f + s;
      out[p + 2] = b * f + s;
    }
    g.putImageData(this.img, 0, 0);
  }
}

/** Top gölgesi (yumuşak elips) */
export function shadowTex(size) {
  const cv = canvas(size, size),
    g = cv.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, 'rgba(0,0,0,0.55)');
  gr.addColorStop(0.55, 'rgba(0,0,0,0.3)');
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return cv;
}
export function glowTex(color, size = 96) {
  const cv = canvas(size, size),
    g = cv.getContext('2d');
  const gr = g.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  gr.addColorStop(0, color);
  gr.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = gr;
  g.fillRect(0, 0, size, size);
  return cv;
}

// ---------------- masa ----------------
/** Masa (bantlar, çuha, cepler, elmaslar). lay = layout(W); tuval tüm ekran boyunda değil, masanın çevresi kadar. */
export function tableTex(lay, theme = THEMES[0]) {
  const { s, rail } = lay;
  const pad = Math.ceil(rail * 0.6);
  const Wd = lay.fw + 2 * rail + 2 * pad,
    Hd = lay.fh + 2 * rail + 2 * pad;
  const cv = canvas(Wd, Hd),
    g = cv.getContext('2d');
  const ox = pad + rail,
    oy = pad + rail; // çuha sol üst
  const X = (x) => ox + x * s,
    Y = (y) => oy + y * s;
  seed = 11;
  // gölge
  g.save();
  g.shadowColor = 'rgba(0,0,0,0.6)';
  g.shadowBlur = pad * 0.9;
  g.shadowOffsetY = pad * 0.35;
  g.fillStyle = '#000';
  rrect(g, pad, pad, lay.fw + 2 * rail, lay.fh + 2 * rail, rail * 0.6);
  g.fill();
  g.restore();
  // ahşap bant
  const w = theme.wood;
  g.fillStyle = grad(g, 0, pad, 0, Hd - pad, [shadeHex(w, 0.25), w, shadeHex(w, -0.35)]);
  rrect(g, pad, pad, lay.fw + 2 * rail, lay.fh + 2 * rail, rail * 0.6);
  g.fill();
  // ahşap damarları
  g.save();
  rrect(g, pad, pad, lay.fw + 2 * rail, lay.fh + 2 * rail, rail * 0.6);
  g.clip();
  for (let i = 0; i < 90; i++) {
    g.strokeStyle = `rgba(${rnd() < 0.5 ? '0,0,0' : '255,220,170'},${0.04 + rnd() * 0.06})`;
    g.lineWidth = 0.6 + rnd() * 1.6;
    const y0 = pad + rnd() * (Hd - 2 * pad);
    g.beginPath();
    g.moveTo(pad, y0);
    for (let x = pad; x < Wd; x += 40) g.lineTo(x, y0 + Math.sin(x * 0.013 + i) * 3);
    g.stroke();
  }
  g.restore();
  // dış kenar parlaklığı ve iç oluk
  g.strokeStyle = 'rgba(255,230,190,0.35)';
  g.lineWidth = 2;
  rrect(g, pad + 2, pad + 2, lay.fw + 2 * rail - 4, lay.fh + 2 * rail - 4, rail * 0.55);
  g.stroke();
  // pirinç köşe süsleri
  for (const [cx, cy] of [
    [pad + rail * 0.5, pad + rail * 0.5],
    [Wd - pad - rail * 0.5, pad + rail * 0.5],
    [pad + rail * 0.5, Hd - pad - rail * 0.5],
    [Wd - pad - rail * 0.5, Hd - pad - rail * 0.5],
  ]) {
    g.fillStyle = grad(g, cx - rail * 0.4, cy - rail * 0.4, cx + rail * 0.4, cy + rail * 0.4, ['#fff0b0', '#d9a43a', '#7a5214']);
    g.beginPath();
    g.arc(cx, cy, rail * 0.42, 0, Math.PI * 2);
    g.fill();
  }
  // çuha (bant oluğu dahil)
  const cw = 0.34 * rail; // lastik bant genişliği (piksel)
  const fg = g.createRadialGradient(X(500), Y(250), 10, X(500), Y(250), lay.fw * 0.62);
  fg.addColorStop(0, theme.felt[0]);
  fg.addColorStop(1, theme.felt[1]);
  g.fillStyle = fg;
  g.fillRect(X(0) - cw, Y(0) - cw, lay.fw + 2 * cw, lay.fh + 2 * cw);
  // çuha dokusu
  const img = g.getImageData(X(0) - cw, Y(0) - cw, Math.ceil(lay.fw + 2 * cw), Math.ceil(lay.fh + 2 * cw));
  const d = img.data;
  for (let i = 0; i < d.length; i += 4) {
    const k = (rnd() - 0.5) * 10;
    d[i] += k;
    d[i + 1] += k;
    d[i + 2] += k;
  }
  g.putImageData(img, X(0) - cw, Y(0) - cw);
  // lastik bantlar (ağızlar arası): RAILS içindeki uzun parçalar
  const dark = shadeHex(theme.felt[1], -0.15);
  for (const r of RAILS) {
    const len = Math.sqrt(r.len2);
    if (len < 100) continue;
    const nx = -r.dy / len,
      ny = r.dx / len; // dışa doğru normal: çuhanın dışı
    // dışa bakan normali seç
    const mx = (r.x1 + r.x2) / 2,
      my = (r.y1 + r.y2) / 2;
    const sgn = (mx + nx * 10 - 500) ** 2 / 4 + (my + ny * 10 - 250) ** 2 > (mx - 500) ** 2 / 4 + (my - 250) ** 2 ? 1 : -1;
    const ex = nx * sgn,
      ey = ny * sgn;
    const ux = r.dx / len,
      uy = r.dy / len;
    const cwW = cw / s;
    const p = [
      [r.x1, r.y1],
      [r.x2, r.y2],
      [r.x2 + ex * cwW + ux * cwW * 0.55, r.y2 + ey * cwW + uy * cwW * 0.55],
      [r.x1 + ex * cwW - ux * cwW * 0.55, r.y1 + ey * cwW - uy * cwW * 0.55],
    ];
    g.fillStyle = grad(g, X(r.x1), Y(r.y1), X(r.x1 + ex * cwW), Y(r.y1 + ey * cwW), [shadeHex(theme.felt[0], -0.05), dark]);
    g.beginPath();
    p.forEach(([x, y], i) => (i ? g.lineTo(X(x), Y(y)) : g.moveTo(X(x), Y(y))));
    g.closePath();
    g.fill();
    // bant burnu ışığı
    g.strokeStyle = 'rgba(255,255,255,0.14)';
    g.lineWidth = 1.5;
    g.beginPath();
    g.moveTo(X(r.x1), Y(r.y1));
    g.lineTo(X(r.x2), Y(r.y2));
    g.stroke();
  }
  // cepler
  for (const p of POCKETS) {
    const r = (p.c ? 23 : 20) * s;
    const px = X(p.c ? p.x - Math.sign(p.x - 500) * 2 : p.x),
      py = Y(p.y - Math.sign(p.y - 250) * (p.c ? 2 : 1));
    // deri / pirinç çember
    g.fillStyle = grad(g, px - r * 1.4, py - r * 1.4, px + r * 1.4, py + r * 1.4, ['#f6dc8c', '#b98a2c', '#5a3c10']);
    g.beginPath();
    g.arc(px, py, r * 1.32, 0, Math.PI * 2);
    g.fill();
    const hg = g.createRadialGradient(px, py, r * 0.2, px, py, r);
    hg.addColorStop(0, '#000');
    hg.addColorStop(0.8, '#090605');
    hg.addColorStop(1, '#2a1d12');
    g.fillStyle = hg;
    g.beginPath();
    g.arc(px, py, r, 0, Math.PI * 2);
    g.fill();
  }
  // elmaslar (sedef)
  const dm = (x, y) => {
    g.fillStyle = '#f4efe2';
    g.beginPath();
    g.moveTo(x, y - rail * 0.14);
    g.lineTo(x + rail * 0.09, y);
    g.lineTo(x, y + rail * 0.14);
    g.lineTo(x - rail * 0.09, y);
    g.closePath();
    g.fill();
  };
  const mid = rail * 0.55;
  for (const x of [125, 250, 375, 625, 750, 875]) {
    dm(X(x), Y(0) - mid - cw * 0.3);
    dm(X(x), Y(500) + mid + cw * 0.3);
  }
  for (const y of [125, 250, 375]) {
    dm(X(0) - mid - cw * 0.3, Y(y));
    dm(X(1000) + mid + cw * 0.3, Y(y));
  }
  // ayak noktası ve başlama çizgisi
  g.fillStyle = 'rgba(255,255,255,0.35)';
  g.beginPath();
  g.arc(X(750), Y(250), 2.2, 0, Math.PI * 2);
  g.fill();
  g.strokeStyle = 'rgba(255,255,255,0.12)';
  g.lineWidth = 1.5;
  g.beginPath();
  g.moveTo(X(250), Y(0));
  g.lineTo(X(250), Y(500));
  g.stroke();
  // lamba ışığı
  const lg = g.createRadialGradient(X(500), Y(200), 20, X(500), Y(250), lay.fw * 0.7);
  lg.addColorStop(0, 'rgba(255,240,200,0.14)');
  lg.addColorStop(1, 'rgba(0,0,0,0.18)');
  g.fillStyle = lg;
  g.fillRect(X(0), Y(0), lay.fw, lay.fh);
  return { cv, ox: lay.x - pad - rail, oy: lay.y - pad - rail };
}
function shadeHex(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const f = (v) => Math.max(0, Math.min(255, Math.round(k > 0 ? v + (255 - v) * k : v * (1 + k))));
  return `rgb(${f(n >> 16)},${f((n >> 8) & 255)},${f(n & 255)})`;
}

// ---------------- ıstaka ----------------
/** Istaka: uç x=0'da (solda), dip sağda. len x kalınlık */
export function cueTex(len, th) {
  const cv = canvas(len, th + 4),
    g = cv.getContext('2d');
  const y = 2,
    h = th;
  const taper = (x) => h * (0.42 + 0.58 * (x / len)); // uçta ince
  const shape = (x0, x1, fill) => {
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(x0, y + (h - taper(x0)) / 2);
    g.lineTo(x1, y + (h - taper(x1)) / 2);
    g.lineTo(x1, y + (h + taper(x1)) / 2);
    g.lineTo(x0, y + (h + taper(x0)) / 2);
    g.closePath();
    g.fill();
  };
  const L = len;
  shape(0, L * 0.012, '#3a78d0'); // tebeşirli uç
  shape(L * 0.012, L * 0.04, '#f6f1e2'); // yüksük
  shape(L * 0.04, L * 0.6, grad(g, 0, y, 0, y + h, ['#f6dfae', '#e0bb7c', '#a87d43']));
  shape(L * 0.6, L * 0.615, '#d8b35a');
  shape(L * 0.615, L * 0.72, grad(g, 0, y, 0, y + h, ['#7a3a1f', '#4e2312', '#2c120a']));
  // kol sargısı (halat)
  shape(L * 0.72, L * 0.9, grad(g, 0, y, 0, y + h, ['#e7d7b0', '#bfa373', '#7a6440']));
  g.strokeStyle = 'rgba(70,50,20,0.55)';
  g.lineWidth = 1;
  for (let x = L * 0.72; x < L * 0.9; x += 4) {
    g.beginPath();
    g.moveTo(x, y + (h - taper(x)) / 2);
    g.lineTo(x + 3, y + (h + taper(x)) / 2);
    g.stroke();
  }
  shape(L * 0.9, L * 0.91, '#d8b35a');
  shape(L * 0.91, L, grad(g, 0, y, 0, y + h, ['#5a2a16', '#2c120a', '#120604']));
  // parlak çizgi
  g.strokeStyle = 'rgba(255,255,255,0.35)';
  g.lineWidth = 1;
  g.beginPath();
  g.moveTo(L * 0.04, y + h / 2 - taper(L * 0.04) / 4);
  g.lineTo(L, y + h / 2 - taper(L) / 4);
  g.stroke();
  return cv;
}

// ---------------- gemi salonu ----------------
export function backTex(W) {
  const cv = canvas(W, 720),
    g = cv.getContext('2d');
  seed = 5;
  // maun duvar panelleri
  g.fillStyle = grad(g, 0, 0, 0, 720, ['#3b1f12', '#2a150b', '#1a0c06']);
  g.fillRect(0, 0, W, 720);
  const pw = 150;
  for (let x = -20; x < W; x += pw) {
    g.fillStyle = 'rgba(0,0,0,0.25)';
    g.fillRect(x, 0, 4, 720);
    g.fillStyle = 'rgba(255,210,160,0.06)';
    g.fillRect(x + 4, 0, 2, 720);
    // panel çerçevesi
    g.strokeStyle = 'rgba(255,200,140,0.08)';
    g.lineWidth = 3;
    rrect(g, x + 16, 120, pw - 32, 360, 10);
    g.stroke();
  }
  // tavan kirişi ve halat
  g.fillStyle = grad(g, 0, 0, 0, 40, ['#5a3218', '#2e170b']);
  g.fillRect(0, 0, W, 34);
  g.strokeStyle = '#c9a86a';
  g.lineWidth = 5;
  g.beginPath();
  for (let x = 0; x <= W; x += 6) g.lineTo(x, 46 + Math.sin(x / 60) * 8);
  g.stroke();
  // lomboz (yuvarlak gemi pencereleri): yan sütunlarda
  const port = (cx, cy, r) => {
    g.fillStyle = grad(g, cx - r, cy - r, cx + r, cy + r, ['#fff0b5', '#c8952f', '#5c3d0c']);
    g.beginPath();
    g.arc(cx, cy, r, 0, Math.PI * 2);
    g.fill();
    const sea = g.createLinearGradient(0, cy - r, 0, cy + r);
    sea.addColorStop(0, '#7cc6f2');
    sea.addColorStop(0.52, '#cfeeff');
    sea.addColorStop(0.53, '#2c7fb8');
    sea.addColorStop(1, '#0f3e66');
    g.fillStyle = sea;
    g.beginPath();
    g.arc(cx, cy, r * 0.76, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = 'rgba(255,255,255,0.3)';
    g.beginPath();
    g.ellipse(cx - r * 0.25, cy - r * 0.3, r * 0.3, r * 0.14, -0.6, 0, Math.PI * 2);
    g.fill();
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      g.fillStyle = '#6b4a14';
      g.beginPath();
      g.arc(cx + Math.cos(a) * r * 0.88, cy + Math.sin(a) * r * 0.88, r * 0.06, 0, Math.PI * 2);
      g.fill();
    }
  };
  const lay = layout(W);
  for (let x = lay.side / 2; x < W; x += Math.max(260, (W - lay.side) / 3)) port(x, 160, 42);
  port(W - lay.side / 2, 160, 42);
  // tahta zemin (alt)
  g.fillStyle = grad(g, 0, 560, 0, 720, ['#6b3f1f', '#40220f']);
  g.fillRect(0, 590, W, 130);
  for (let y = 590; y < 720; y += 22) {
    g.fillStyle = 'rgba(0,0,0,0.3)';
    g.fillRect(0, y, W, 2);
  }
  // asılı fener ışığı (masa üstü)
  const lg = g.createRadialGradient(W / 2, 60, 10, W / 2, 360, W * 0.55);
  lg.addColorStop(0, 'rgba(255,214,140,0.35)');
  lg.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = lg;
  g.fillRect(0, 0, W, 720);
  return cv;
}

// ---------------- kapak / yükleme ekranı ----------------
export function drawCover(W, H, images) {
  const cv = canvas(W, H),
    g = cv.getContext('2d');
  g.drawImage(backTex(W), 0, 0);
  // masa (kapakta büyük, sağa kaymış)
  const lay = layout(W);
  const k = 1;
  const fake = { ...lay, s: lay.s * k, fw: lay.fw * k, fh: lay.fh * k, rail: lay.rail * k };
  fake.x = W * 0.6 - fake.fw / 2;
  fake.y = 420 - fake.fh / 2;
  const tb = tableTex(fake, THEMES[0]);
  g.drawImage(tb.cv, tb.ox, tb.oy);
  // toplar: üçgen dizilim + beyaz
  const size = Math.round(2 * T.R * fake.s * 1.5);
  const art = new BallArt(size);
  const tmp = canvas(size, size);
  const d = 2 * T.R + 0.3;
  let n = 0;
  const nums = [1, 9, 2, 10, 8, 3, 11, 7, 14, 4, 5, 13, 15, 6, 12];
  const sh = shadowTex(64);
  const put = (num, wx, wy) => {
    const px = fake.x + wx * fake.s,
      py = fake.y + wy * fake.s,
      r = T.R * fake.s;
    g.drawImage(sh, px - r * 1.1 + r * 0.25, py - r * 1.1 + r * 0.35, r * 2.2, r * 2.2);
    let M = ident();
    M = rotate(M, 0, 0, 1, (num * 0.7) % 1.2 - 0.6);
    M = rotate(M, 1, 0, 0, 0.25);
    art.paint(tmp, num, M);
    g.drawImage(tmp, px - r, py - r, 2 * r, 2 * r);
  };
  for (let row = 0; row < 5; row++)
    for (let c = 0; c <= row; c++) put(nums[n++], 720 + row * d * 0.866, 250 + (c - row / 2) * d);
  put(0, 300, 260);
  // Popeye ve korsan
  if (images.hero) {
    g.fillStyle = 'rgba(0,0,0,0.35)';
    g.beginPath();
    g.ellipse(W * 0.17, H - 14, 120, 20, 0, 0, Math.PI * 2);
    g.fill();
    putFrame(g, images.hero, F.hero.win, W * 0.17, H - 8, 400);
  }
  if (images.items) putFrame(g, images.items, F.pirate.stand, W * 0.92, H - 6, 230, { flip: true });
  // başlık
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  const tx = W * 0.2,
    ty = 104;
  g.lineJoin = 'round';
  g.font = '104px Lilita, Arial Black, sans-serif';
  g.lineWidth = 22;
  g.strokeStyle = '#2a0d07';
  g.strokeText('POPEYE', tx, ty);
  g.fillStyle = grad(g, 0, ty - 50, 0, ty + 50, ['#fff27a', '#ffb32b', '#f07a1d']);
  g.fillText('POPEYE', tx, ty);
  g.font = '118px Lilita, Arial Black, sans-serif';
  g.strokeText('POOL', tx, ty + 100);
  g.fillStyle = grad(g, 0, ty + 48, 0, ty + 152, ['#d9fff0', '#45d68a', '#138046']);
  g.fillText('POOL', tx, ty + 100);
  return cv;
}
