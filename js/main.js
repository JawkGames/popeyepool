// Ekranlar, menüler, HUD ve açılış (yükleme) ekranı.
import { platform } from './platform.js';
import { ads } from './ads.js';
import { Save } from './save.js';
import { Localization } from './i18n.js';
import { LANGUAGES } from './lang/index.js';
import { AudioManager } from './audio.js';
import { C } from './config.js';
import { loadSheets, drawCover, putFrame, F } from './art.js';
import { GameScene } from './game.js';
import { Input, fullscreen } from './input.js';

platform.applyBodyClass();
const $ = (id) => document.getElementById(id);
const native = platform.isNativeApp();
const save = new Save(),
  loc = new Localization(save.settings.lang),
  audio = new AudioManager(save.settings),
  t = (k, v) => loc.t(k, v);
let W = 1280;
const input = new Input($('screen'), () => ({ W }), back, () => audio.unlock());
const panel = $('panel'),
  shade = $('shade');
let scene = null,
  phaser = null,
  images = {},
  selecting = false,
  busy = false,
  prior = 'aim';
const LEVELS = ['easy', 'medium', 'hard'];

// ---- ekran boyu: yükseklik 720 sabit, en ekran oranına göre (kenarlarda boşluk yok) ----
function resize() {
  const a = innerWidth / innerHeight;
  W = Math.round(Math.max(960, Math.min(1720, 720 * a)));
  const zoom = Math.min(innerWidth / W, innerHeight / 720);
  const s = $('screen').style;
  s.setProperty('--w', W + 'px');
  s.setProperty('--zoom', zoom);
  if (phaser) phaser.scale.resize(W, 720);
  paintCover();
}
window.addEventListener('resize', resize);

// ---- yükleme / kapak (siyah-beyazdan soldan sağa renklenir) ----
let coverPos = 0;
function paintCover() {
  if (!images.hero) return;
  const art = drawCover(W, 720, images);
  for (const id of ['cover', 'tint']) {
    const cv = $(id);
    cv.width = W;
    cv.height = 720;
    cv.getContext('2d').drawImage(art, 0, 0);
  }
  $('tint').style.clipPath = 'inset(0 ' + (100 - coverPos * 100) + '% 0 0)';
}

// ---- yazılar ----
function soundIcon() {
  const n = audio.soundState;
  $('sound').innerHTML =
    '<svg viewBox="0 0 50 50"><path d="M3 18H12L25 7V43L12 32H3Z" fill="currentColor"/><path d="' +
    (n === 2 ? 'M31 17L46 33 M31 33L46 17' : n ? 'M32 18Q39 25 32 32' : 'M31 17Q40 25 31 33 M39 10Q54 25 39 40') +
    '" fill="none" stroke="currentColor" stroke-width="4" stroke-linecap="round"/></svg>';
}
function words() {
  for (const el of document.querySelectorAll('[data-word]')) el.textContent = t(el.dataset.word);
  $('best').textContent = '★  ' + t('wins') + '  ' + save.totalWins + (save.bestStreak > 1 ? '   🔥 ' + save.bestStreak : '');
  $('language').textContent = loc.info().flag + '  ' + loc.info().name;
  soundIcon();
}
function draw(cv, fn) {
  const g = cv.getContext('2d');
  g.clearRect(0, 0, cv.width, cv.height);
  fn(g, cv.width, cv.height);
}

// ---- HUD: iki oyuncu kutusu (yüz, ad, kalan topları) ----
let last = {};
function hud() {
  if (!scene || !scene.match) return;
  const r = scene.rules;
  for (const p of [0, 1]) {
    const box = $('pl' + p);
    const nm = scene.name(p);
    if (last['n' + p] !== nm) box.querySelector('.nm').textContent = last['n' + p] = nm;
    const act = r.turn === p && ['aim', 'cpu', 'roll'].includes(scene.state);
    if (last['a' + p] !== act) box.classList.toggle('on', (last['a' + p] = act));
    const tray = scene.tray(p);
    const key = tray ? tray.map((b) => b.n + (b.on ? '+' : '-')).join() : 'open' + r.open;
    if (last['t' + p] !== key) {
      last['t' + p] = key;
      draw(box.querySelector('.tray'), (g, w, h) => {
        if (!tray) {
          g.fillStyle = 'rgba(207,233,255,0.55)';
          g.font = '22px Lilita, Arial';
          g.textBaseline = 'middle';
          g.fillText(t('open'), 4, h / 2 + 1);
          return;
        }
        tray.forEach((b, i) => {
          g.globalAlpha = b.on ? 1 : 0.22;
          g.drawImage(scene.mini(b.n, 30), 2 + i * 31, 2, 30, 30);
        });
        g.globalAlpha = 1;
      });
    }
  }
}
function faces() {
  draw($('pl0').querySelector('.face'), (g, s) => putFrame(g, images.hero, F.hero.stand, s / 2, s * 1.5, s * 1.55));
  draw($('pl1').querySelector('.face'), (g, s) => putFrame(g, images.items, F.pirate.stand, s / 2, s * 1.42, s * 1.5, { flip: true }));
}

// ---- panel ----
function button(label, fn, primary = false) {
  const el = document.createElement('button');
  el.textContent = label;
  if (primary) el.className = 'primary';
  el.onclick = () => {
    if (!busy) fn();
  };
  panel.append(el);
  return el;
}
function line(text, cls) {
  const p = document.createElement('p');
  p.textContent = text;
  if (cls) p.className = cls;
  panel.append(p);
  return p;
}
function title(text, light = false) {
  const h = document.createElement('h1');
  h.textContent = text;
  panel.replaceChildren(h);
  shade.hidden = false;
  shade.classList.toggle('light', light);
}
function languages() {
  selecting = true;
  title(t('language'));
  button('×', back).className = 'close';
  const group = document.createElement('div');
  group.className = 'langs';
  panel.append(group);
  for (const l of LANGUAGES) {
    const el = button(l.flag + ' ' + l.name, async () => {
      busy = true;
      if (await loc.setLanguage(l.code)) {
        save.settings.lang = l.code;
        save.flush();
        words();
      }
      busy = false;
      back();
    });
    if (l.code === loc.lang) el.className = 'cur';
    group.append(el);
  }
}
/** Zorluk seçimi (bilgisayara karşı) */
function levels() {
  selecting = true;
  title(t('chooseLevel'));
  button('×', back).className = 'close';
  for (const lv of LEVELS) {
    const el = button(t(lv) + (save.wins(lv) ? '   ★ ' + save.wins(lv) : ''), () => {
      selecting = false;
      save.level = lv;
      scene.startMatch('cpu', lv);
    }, lv === save.level);
    el.classList.add('lvl');
  }
}

function display(state) {
  const home = state === 'menu';
  $('match').hidden = home;
  $('home').hidden = !home;
  $('loading').hidden = !home;
  shade.hidden = true;
  if (!['aim'].includes(state)) input.reset();
  if (home) {
    last = {};
    words();
    return;
  }
  hud();
  const menu = () => scene.mode('menu');
  const m = scene.match;
  switch (state) {
    case 'intro': {
      last = {};
      $('modeL').textContent = m.mode === 'cpu' ? t(m.level) : t('twoPlayers');
      title(t('breaks', { name: scene.name(scene.rules.turn) }), true);
      line('Popeye  ⚓  ' + scene.name(1));
      if (!save.seen('howto')) {
        for (const k of ['tipAim', 'tipPower', 'tipSpin', 'tipRules']) line(t(k), 'tip');
        scene.timer = 9;
        save.mark('howto');
      }
      break;
    }
    case 'pause':
      title(t('paused'));
      button(t('resume'), back, true);
      button(t('restart'), () => {
        shade.hidden = true;
        scene.restartMatch();
      });
      button(t('menu'), menu);
      break;
    case 'over': {
      const r = scene.rules;
      const cpu = m.mode === 'cpu';
      const lost = cpu && r.winner === 1;
      title(cpu ? t(lost ? 'youLose' : 'youWin') : t('winnerIs', { name: scene.name(r.winner) }));
      line(t('w_' + r.why, { name: scene.name(r.winner) }));
      if (cpu) line(t(m.level) + '  ★ ' + save.wins(m.level) + '    🔥 ' + save.streak, 'tip');
      const rematch = async () => {
        busy = true;
        await ads.maybeInterstitial();
        busy = false;
        scene.startMatch(m.mode, m.level);
        if (document.hidden) pause();
      };
      if (lost && !m.used && scene.snap) {
        const msg = line(t('retryInfo'));
        button(
          (native ? '▶  ' : '') + t('retryShot'),
          async () => {
            busy = true;
            const ok =
              native && !ads.ready.rewarded && ads.ready.rewardedInterstitial
                ? await ads.showRewardedInterstitial()
                : await ads.showRewarded();
            busy = false;
            if (ok) {
              shade.hidden = true;
              scene.retryShot();
              if (document.hidden) pause();
            } else msg.textContent = t('adFail');
          },
          true,
        );
        button(t('rematch'), rematch);
      } else button(t('rematch'), rematch, true);
      button(t('menu'), menu);
      break;
    }
  }
}

function pause() {
  if (!scene) return;
  input.reset();
  if (['aim', 'cpu', 'roll', 'intro', 'ending'].includes(scene.state)) {
    prior = scene.state;
    scene.mode('pause');
  }
}
function back() {
  if (busy || !scene) return;
  if (selecting) {
    selecting = false;
    shade.hidden = true;
  } else if (scene.state === 'pause') {
    scene.state = prior;
    display(prior === 'intro' ? 'intro' : prior);
  } else if (scene.state === 'over') scene.mode('menu');
  else if (scene.state === 'menu') {
    // Android: menüde geri tuşu iki kez basılınca çıkar
    const now = Date.now();
    const exit = now - (back.at || 0) < 2000;
    back.at = now;
    return exit ? 'exit' : '';
  } else pause();
}
function background(hidden) {
  if (hidden) {
    pause();
    save.flush();
  }
  audio.setBackground(hidden || ads.busy);
}
window.addEventListener('blur', pause);
window.poolBack = () => back() || '';
window.addEventListener('pagehide', () => background(true));
window.addEventListener('pageshow', () => background(document.hidden));
document.addEventListener('visibilitychange', () => background(document.hidden));
$('pause').onclick = pause;
$('full').onclick = fullscreen;
$('play').onclick = levels;
$('duo').onclick = () => scene && scene.startMatch('duo', 'duo');
$('language').onclick = languages;
$('sound').onclick = () => {
  audio.cycleSound();
  save.flush();
  soundIcon();
};
document.addEventListener('click', (e) => {
  if (e.target.closest('button')) audio.play('click', 0.6);
});
document.addEventListener('contextmenu', (e) => e.preventDefault());
// Tarayıcıda ilk dokunuşta tam ekran + yatay
if (!native)
  window.addEventListener(
    'pointerdown',
    (e) => {
      if (!document.fullscreenElement && !e.target.closest('#full') && matchMedia('(pointer:coarse)').matches) fullscreen();
    },
    { once: true },
  );

// ---- açılış ----
async function boot() {
  resize();
  $('version').textContent = 'v' + C.surum;
  let sounds = 0;
  const pics = loadSheets().then((x) => Object.assign(images, x));
  const snd = audio.preload((v) => (sounds = v));
  await Promise.all([pics, document.fonts.load('100px Lilita').catch(() => {})]);
  paintCover();
  faces();
  await new Promise((resolve) => {
    let prev = performance.now();
    (function frame(now) {
      coverPos = Math.min(0.15 + sounds * 0.85, coverPos + (now - prev) / 900);
      prev = now;
      $('tint').style.clipPath = 'inset(0 ' + (100 - coverPos * 100) + '% 0 0)';
      if (coverPos < 1) requestAnimationFrame(frame);
      else resolve();
    })(prev);
  });
  await Promise.all([snd, loc.init()]);
  phaser = new Phaser.Game({
    type: Phaser.AUTO,
    parent: 'board',
    width: W,
    height: 720,
    transparent: false,
    backgroundColor: '#2a150b',
    scale: { mode: Phaser.Scale.NONE },
    scene: new GameScene({
      input,
      audio,
      save,
      images,
      t,
      ui: display,
      ready(s) {
        scene = s;
        window.__scene = s;
        $('tools').hidden = false;
        display('menu');
        ads.init(audio);
      },
    }),
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false },
    banner: false,
  });
  (function loop() {
    hud();
    requestAnimationFrame(loop);
  })();
}
boot();
