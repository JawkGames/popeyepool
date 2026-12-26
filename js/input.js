// Girdi: dokunma (çok parmak), fare, klavye (test).
// Dokunuşlar oyun koordinatına (W x 720) çevrilip olay kuyruğuna yazılır: {type: down|move|up, id, x, y}.
// Klavye: ← → nişan (Shift ince), ↑ ↓ güç, Boşluk vur, WASD falso, P / Esc duraklat, O tam ekran.
import { platform } from './platform.js';

export async function fullscreen() {
  if (platform.isNativeApp()) return;
  try {
    if (document.fullscreenElement || document.webkitFullscreenElement) {
      screen.orientation?.unlock?.();
      await (document.exitFullscreen || document.webkitExitFullscreen).call(document);
    } else {
      const root = document.documentElement;
      await (root.requestFullscreen || root.webkitRequestFullscreen).call(root);
      await screen.orientation?.lock?.('landscape');
    }
  } catch {}
}

export class Input {
  /** area: oyun ekranı öğesi (#screen), size(): {W} oyun eni */
  constructor(area, size, back, unlock) {
    this.queue = [];
    this.keys = new Set();
    this.live = new Set(); // oyun alanında başlayan dokunuşlar
    const pos = (e) => {
      const b = area.getBoundingClientRect();
      return { x: ((e.clientX - b.left) / b.width) * size().W, y: ((e.clientY - b.top) / b.height) * 720 };
    };
    window.addEventListener(
      'pointerdown',
      (e) => {
        unlock();
        if (e.target.closest('button, #shade, #home, #tools')) return;
        const b = area.getBoundingClientRect();
        if (!b.width) return;
        e.preventDefault();
        this.live.add(e.pointerId);
        this.push({ type: 'down', id: e.pointerId, ...pos(e) });
      },
      { passive: false },
    );
    window.addEventListener('pointermove', (e) => {
      if (!this.live.has(e.pointerId)) return;
      // aynı parmağın birikmiş hareketini tek olaya indir
      const last = this.queue[this.queue.length - 1];
      const p = { type: 'move', id: e.pointerId, ...pos(e) };
      if (last && last.type === 'move' && last.id === p.id) this.queue[this.queue.length - 1] = p;
      else this.push(p);
    });
    const up = (e) => {
      if (!this.live.delete(e.pointerId)) return;
      this.push({ type: 'up', id: e.pointerId, ...pos(e), cancel: e.type === 'pointercancel' });
    };
    window.addEventListener('pointerup', up);
    window.addEventListener('pointercancel', up);
    window.addEventListener('keydown', (e) => {
      if (e.ctrlKey || e.altKey || e.metaKey) return;
      const k = e.code;
      unlock();
      if (!e.repeat) {
        if (k === 'KeyO') fullscreen();
        if (k === 'Escape' || k === 'KeyP') back();
        if (k === 'Space' || k === 'Enter') this.push({ type: 'key', key: 'shoot' });
      }
      if (/^Arrow|^Key[WASD]$|^Space$/.test(k)) e.preventDefault();
      this.keys.add(k);
    });
    window.addEventListener('keyup', (e) => this.keys.delete(e.code));
    window.addEventListener('blur', () => this.keys.clear());
  }
  push(t) {
    if (this.queue.length < 40) this.queue.push(t);
  }
  take() {
    return this.queue.length ? this.queue.shift() : null;
  }
  key(k) {
    return this.keys.has(k);
  }
  reset() {
    this.queue.length = 0;
    this.live.clear();
  }
}
