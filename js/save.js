// Kayıt (localStorage): ayarlar, bilgisayara karşı galibiyetler ve seri.

import { DEFAULT_SETTINGS } from './config.js';

const KEY = 'popeyepool.v1';

export class Save {
  constructor() {
    this.data = { settings: { ...DEFAULT_SETTINGS }, wins: { easy: 0, medium: 0, hard: 0 }, streak: 0, bestStreak: 0, level: 'easy', seen: {} };
    try {
      const raw = JSON.parse(localStorage.getItem(KEY) || 'null');
      if (raw && typeof raw === 'object') {
        Object.assign(this.data, raw);
        this.data.settings = { ...DEFAULT_SETTINGS, ...(raw.settings || {}) };
        this.data.wins = { easy: 0, medium: 0, hard: 0, ...(raw.wins || {}) };
      }
    } catch (_) {
      /* bozuk kayıt: varsayılanlarla devam */
    }
    this._timer = null;
  }

  get settings() {
    return this.data.settings;
  }
  get totalWins() {
    const w = this.data.wins;
    return (w.easy | 0) + (w.medium | 0) + (w.hard | 0);
  }
  wins(level) {
    return this.data.wins[level] | 0;
  }
  get streak() {
    return this.data.streak | 0;
  }
  get bestStreak() {
    return this.data.bestStreak | 0;
  }
  win(level) {
    this.data.wins[level] = (this.data.wins[level] | 0) + 1;
    this.data.streak = this.streak + 1;
    this.data.bestStreak = Math.max(this.bestStreak, this.data.streak);
    this.touch();
  }
  lose() {
    this.data.streak = 0;
    this.touch();
  }
  get level() {
    return this.data.level || 'easy';
  }
  set level(v) {
    this.data.level = v;
    this.touch();
  }

  /** Diske yazmayı kısa süre erteler (sık çağrılsa da tek yazım) */
  touch() {
    if (this._timer) return;
    this._timer = setTimeout(() => {
      this._timer = null;
      this.flush();
    }, 400);
  }
  flush() {
    try {
      localStorage.setItem(KEY, JSON.stringify(this.data));
    } catch (_) {
      /* depolama kapalıysa kayıtsız oynanır */
    }
  }
  seen(k) {
    return Boolean(this.data.seen && this.data.seen[k]);
  }
  mark(k) {
    this.data.seen = this.data.seen || {};
    if (!this.data.seen[k]) {
      this.data.seen[k] = 1;
      this.touch();
    }
  }
}
