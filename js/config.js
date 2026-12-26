// Popeye Pool — tüm ayarlar tek yerde.
import { deviceLanguage } from './lang/index.js';
export const DEFAULT_SETTINGS = { lang: deviceLanguage(), musicOff: false, muted: false };

// AdMob kimlikleri (tek merkez). appId Android manifestine scripts/hazirla.js ile yazılır.
export const AD_CONFIG = {
  appId: 'ca-app-pub-7983529419004158~2066135257',
  interstitialId: 'ca-app-pub-7983529419004158/4444886581',
  rewardedId: 'ca-app-pub-7983529419004158/2357458490',
  rewardedInterstitialId: 'ca-app-pub-7983529419004158/5743682508',
  isTestMode: false,
  interstitialCooldown: 100, // sn: iki geçiş reklamı arası en az
  afterRewardQuiet: 60, // sn: ödüllü reklamdan sonra geçiş reklamı yok
};

export const C = {
  surum: '0.03',
  cpuWait: 0.8, // bilgisayar düşünmeye başlamadan önce bekler (sn)
  cpuAim: 1.0, // bilgisayarın ıstakayı çevirme süresi
  guide: 230, // hedef topun gidiş çizgisi (dünya birimi)
  fineAim: 0.0016, // ince ayar tekerleği: piksel başına radyan
};

// Bilgisayar seviyeleri: nişan hatası (radyan), güç hatası (oran), denenen cep seçeneği, güç çarpanları, falsolar,
// konum ağırlığı (sonraki vuruşu düşünme), en çok deneme, bazen ikinci iyiyi seçme olasılığı
export const AI_LEVELS = {
  easy: { aimErr: 0.03, powErr: 0.2, options: 4, powers: [1.25], spins: [[0, 0]], posW: 0, maxSims: 10, sloppy: 0.45, breakPower: 0.8 },
  medium: { aimErr: 0.011, powErr: 0.08, options: 6, powers: [1.15, 1.6], spins: [[0, 0], [0, -0.45]], posW: 0.5, maxSims: 30, sloppy: 0.1, breakPower: 0.92 },
  hard: { aimErr: 0.0032, powErr: 0.035, options: 8, powers: [1.1, 1.45, 2], spins: [[0, 0], [0, 0.5], [0, -0.55]], posW: 1, maxSims: 60, sloppy: 0, breakPower: 1 },
};

/** Ekran yerleşimi: yükseklik 720, en W. Ortada masa, sol sütunda falso, sağ sütunda güç. */
export function layout(W) {
  const top = 84,
    side = W >= 1200 ? 175 : 140,
    railK = 0.058; // bant kalınlığı / çuha eni
  const maxW = W - 2 * side,
    maxH = 720 - top - 12;
  let fw = maxW / (1 + 2 * railK);
  if (fw / 2 + 2 * railK * fw > maxH) fw = maxH / (0.5 + 2 * railK);
  const s = fw / 1000,
    rail = fw * railK;
  const x = W / 2 - fw / 2,
    y = top + (maxH - fw / 2) / 2;
  return { s, x, y, fw, fh: fw / 2, rail, side, top };
}

// Masa temaları (eşleşme başına sırayla): çuha rengi, ahşap
export const THEMES = [
  { name: 'green', felt: ['#23955a', '#0e5a2f'], wood: '#7a4524' },
  { name: 'blue', felt: ['#2f74ba', '#15426f'], wood: '#5d3520' },
  { name: 'red', felt: ['#ad3a40', '#661820'], wood: '#4a2a1a' },
];
