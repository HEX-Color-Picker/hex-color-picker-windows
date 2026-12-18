// Tiny localStorage-backed state. Everything stays on this computer.
export type Format = 'hex' | 'rgb' | 'hsl' | 'hsv' | 'oklch';

export type Settings = {
  hotkey: string;
  autoCopy: boolean;
  format: Format;
  lowercase: boolean;
};

const DEFAULTS: Settings = {
  hotkey: 'Alt+Shift+C',
  autoCopy: true,
  format: 'hex',
  lowercase: false,
};

const HISTORY_MAX = 500;

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? { ...fallback, ...JSON.parse(raw) } : fallback;
  } catch {
    return fallback;
  }
}

function readList(key: string): string[] {
  try {
    const v = JSON.parse(localStorage.getItem(key) || '[]');
    return Array.isArray(v) ? v.filter((x) => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export const store = {
  settings: read<Settings>('settings', DEFAULTS),
  history: readList('history'),
  favorites: readList('favorites'),
  current: localStorage.getItem('current') || '#2563EB',

  save() {
    localStorage.setItem('settings', JSON.stringify(this.settings));
    localStorage.setItem('history', JSON.stringify(this.history));
    localStorage.setItem('favorites', JSON.stringify(this.favorites));
    localStorage.setItem('current', this.current);
  },

  addHistory(hex: string) {
    this.history = [hex, ...this.history.filter((h) => h !== hex)].slice(0, HISTORY_MAX);
  },

  toggleFavorite(hex: string): boolean {
    const has = this.favorites.includes(hex);
    this.favorites = has ? this.favorites.filter((h) => h !== hex) : [hex, ...this.favorites];
    return !has;
  },
};
