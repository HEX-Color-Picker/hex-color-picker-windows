import { invoke } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
import { register, unregister } from '@tauri-apps/plugin-global-shortcut';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { enable, disable, isEnabled } from '@tauri-apps/plugin-autostart';
import { openUrl } from '@tauri-apps/plugin-opener';
import { getVersion } from '@tauri-apps/api/app';
import {
  contrast, formats, harmonies, hexToRgb, inkFor, normalizeHex, scale,
} from './lib/color';
import { store, type Format } from './lib/store';
import { acceleratorFromEvent, prettyHotkey } from './lib/hotkey';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

const stage = $<HTMLElement>('stage');
const hexInput = $<HTMLInputElement>('hex');
const formatsList = $<HTMLUListElement>('formats');
const panel = $<HTMLElement>('panel');
const favBtn = $<HTMLButtonElement>('fav');
const toast = $<HTMLDivElement>('toast');
const settingsDlg = $<HTMLDialogElement>('settings');
const hotkeyBtn = $<HTMLButtonElement>('hotkey');
const hotkeyMsg = $<HTMLElement>('hotkey-msg');

type Tab = 'history' | 'favorites' | 'harmonies' | 'contrast';
let tab: Tab = 'history';
const packaged = await invoke<boolean>('is_packaged').catch(() => false);

const FORMAT_LABELS: Record<Format, string> = { hex: 'HEX', rgb: 'RGB', hsl: 'HSL', hsv: 'HSV', oklch: 'OKLCH' };

/* ---------- helpers ---------- */

function display(hex: string) {
  return store.settings.lowercase ? hex.toLowerCase() : hex;
}

function formatted(hex: string, f: Format) {
  const v = formats(hex)[f];
  return f === 'hex' ? display(v) : v;
}

let toastTimer = 0;
function say(msg: string) {
  toast.textContent = msg;
  toast.classList.add('show');
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => toast.classList.remove('show'), 1400);
}

async function copy(text: string, label = text) {
  try {
    await writeText(text);
    say(`Copied ${label}`);
  } catch (e) {
    say('Could not copy');
    console.error(e);
  }
}

function swatch(hex: string, opts: { onClick?: () => void; title?: string } = {}) {
  const b = document.createElement('button');
  b.className = 'swatch';
  b.style.setProperty('--sw', hex);
  b.title = opts.title ?? display(hex);
  b.setAttribute('aria-label', display(hex));
  b.addEventListener('click', opts.onClick ?? (() => setColor(hex)));
  return b;
}

function empty(text: string) {
  const p = document.createElement('p');
  p.className = 'empty';
  p.textContent = text;
  return p;
}

/* ---------- rendering ---------- */

function setColor(hex: string, { save = true } = {}) {
  store.current = hex;
  if (save) store.save();
  render();
}

function render() {
  const hex = store.current;
  const ink = inkFor(hexToRgb(hex));
  stage.style.setProperty('--c', hex);
  stage.style.setProperty('--ink', ink);
  document.documentElement.style.setProperty('--accent', hex);
  document.documentElement.style.setProperty('--accent-ink', ink);
  if (document.activeElement !== hexInput) hexInput.value = display(hex);

  const fav = store.favorites.includes(hex);
  favBtn.setAttribute('aria-pressed', String(fav));
  favBtn.title = favBtn.ariaLabel = fav ? 'Remove from favorites' : 'Add to favorites';

  formatsList.replaceChildren(
    ...(Object.keys(FORMAT_LABELS) as Format[]).map((f) => {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const value = formatted(hex, f);
      b.innerHTML = `<span class="f-label"></span><code></code><span class="f-copy">Copy</span>`;
      b.querySelector('.f-label')!.textContent = FORMAT_LABELS[f];
      b.querySelector('code')!.textContent = value;
      if (f === store.settings.format) b.classList.add('default');
      b.addEventListener('click', () => copy(value));
      li.append(b);
      return li;
    }),
  );

  renderPanel();
}

function renderPanel() {
  document.querySelectorAll<HTMLButtonElement>('[role=tab]').forEach((t) =>
    t.setAttribute('aria-selected', String(t.dataset.tab === tab)),
  );
  const hex = store.current;
  const nodes: Node[] = [];

  if (tab === 'history' || tab === 'favorites') {
    const list = tab === 'history' ? store.history : store.favorites;
    if (!list.length) {
      nodes.push(empty(tab === 'history'
        ? `Colors you pick appear here. Press ${prettyHotkey(store.settings.hotkey)} anywhere.`
        : 'Star a color to keep it here.'));
    } else {
      const grid = document.createElement('div');
      grid.className = 'grid';
      grid.append(...list.map((h) => {
        const s = swatch(h);
        if (h === hex) s.classList.add('active');
        return s;
      }));
      nodes.push(grid);
      const clear = document.createElement('button');
      clear.className = 'link';
      clear.textContent = tab === 'history' ? `Clear history (${list.length})` : `Clear favorites (${list.length})`;
      let armed = false;
      clear.addEventListener('click', () => {
        if (!armed) {
          armed = true;
          clear.textContent = 'Click again to clear';
          return;
        }
        if (tab === 'history') store.history = [];
        else store.favorites = [];
        store.save();
        render();
      });
      nodes.push(clear);
    }
  }

  if (tab === 'harmonies') {
    const names: Record<string, string> = {
      complementary: 'Complementary', analogous: 'Analogous', triadic: 'Triadic',
      split: 'Split complementary', tetradic: 'Tetradic',
    };
    const all = { ...harmonies(hex), shades: scale(hex, 9) } as Record<string, string[]>;
    names.shades = 'Tints & shades';
    for (const [key, colors] of Object.entries(all)) {
      const row = document.createElement('div');
      row.className = 'harmony';
      const h = document.createElement('h3');
      h.textContent = names[key];
      const band = document.createElement('div');
      band.className = 'band';
      band.append(...colors.map((c) => swatch(c, { onClick: () => copy(display(c)), title: `Copy ${display(c)}` })));
      row.append(h, band);
      nodes.push(row);
    }
  }

  if (tab === 'contrast') {
    const rgb = hexToRgb(hex);
    for (const [bg, name] of [['#FFFFFF', 'on white'], ['#000000', 'on black']] as const) {
      const ratio = contrast(rgb, hexToRgb(bg));
      const card = document.createElement('div');
      card.className = 'contrast';
      card.style.background = bg;
      card.style.color = hex;
      const pass = (min: number) => (ratio >= min ? 'pass' : 'fail');
      card.innerHTML = `
        <div class="sample">Aa</div>
        <div class="meta">
          <strong></strong>
          <span class="ratio"></span>
          <span class="badges">
            <span class="${pass(4.5)}">AA</span><span class="${pass(7)}">AAA</span><span class="${pass(3)}">AA Large</span>
          </span>
        </div>`;
      card.querySelector('strong')!.textContent = `${display(hex)} ${name}`;
      card.querySelector('.ratio')!.textContent = `${ratio.toFixed(2)} : 1`;
      nodes.push(card);
    }
  }

  panel.replaceChildren(...nodes);
}

/* ---------- picking ---------- */

async function pick() {
  try {
    await invoke('start_pick');
  } catch (e) {
    say('Could not capture the screen');
    console.error(e);
  }
}

await listen<string>('picked', async ({ payload }) => {
  const hex = normalizeHex(payload);
  if (!hex) return;
  store.addHistory(hex);
  setColor(hex);
  if (store.settings.autoCopy) await copy(formatted(hex, store.settings.format));
});

$('pick').addEventListener('click', pick);

/* ---------- global hotkey ---------- */

let registered: string | null = null;

async function applyHotkey(acc: string): Promise<boolean> {
  if (registered) {
    await unregister(registered).catch(() => {});
    registered = null;
  }
  try {
    await register(acc, (e) => {
      if (e.state === 'Pressed') void pick();
    });
    registered = acc;
    hotkeyMsg.textContent = 'Works from any app.';
    hotkeyMsg.classList.remove('error');
    return true;
  } catch (e) {
    hotkeyMsg.textContent = `${prettyHotkey(acc)} is taken by another app. Try another.`;
    hotkeyMsg.classList.add('error');
    console.error(e);
    return false;
  }
}

function showHotkey() {
  hotkeyBtn.textContent = prettyHotkey(store.settings.hotkey);
  $('pick-hotkey').textContent = prettyHotkey(store.settings.hotkey);
}

let recording = false;
hotkeyBtn.addEventListener('click', async () => {
  if (recording) return;
  recording = true;
  if (registered) await unregister(registered).catch(() => {});
  registered = null;
  hotkeyBtn.textContent = 'Press keys…';
  hotkeyBtn.classList.add('recording');
});

window.addEventListener(
  'keydown',
  async (e) => {
    if (!recording) return;
    e.preventDefault();
    e.stopPropagation();
    if (e.key === 'Escape') {
      recording = false;
    } else {
      const acc = acceleratorFromEvent(e);
      if (!acc) return; // still holding modifiers
      recording = false;
      store.settings.hotkey = acc;
      store.save();
    }
    hotkeyBtn.classList.remove('recording');
    showHotkey();
    render();
    await applyHotkey(store.settings.hotkey);
  },
  true,
);

/* ---------- settings ---------- */

const autoCopy = $<HTMLInputElement>('auto-copy');
const copyFormat = $<HTMLSelectElement>('copy-format');
const lowercase = $<HTMLInputElement>('lowercase');
const autostart = $<HTMLInputElement>('autostart');

$('open-settings').addEventListener('click', async () => {
  autoCopy.checked = store.settings.autoCopy;
  copyFormat.value = store.settings.format;
  lowercase.checked = store.settings.lowercase;
  if (packaged) {
    // Store (MSIX) installs: Windows manages start-up apps itself.
    autostart.hidden = true;
    $('startup-settings').hidden = false;
  } else {
    autostart.checked = await isEnabled().catch(() => false);
  }
  settingsDlg.showModal();
});

autoCopy.addEventListener('change', () => { store.settings.autoCopy = autoCopy.checked; store.save(); });
copyFormat.addEventListener('change', () => { store.settings.format = copyFormat.value as Format; store.save(); render(); });
lowercase.addEventListener('change', () => { store.settings.lowercase = lowercase.checked; store.save(); render(); });
autostart.addEventListener('change', async () => {
  try {
    await (autostart.checked ? enable() : disable());
  } catch (e) {
    autostart.checked = !autostart.checked;
    say('Could not change startup setting');
    console.error(e);
  }
});
$('startup-settings').addEventListener('click', () => void openUrl('ms-settings:startupapps'));
$('site-link').addEventListener('click', (e) => {
  e.preventDefault();
  void openUrl('https://hex-color-picker.github.io');
});

/* ---------- main controls ---------- */

hexInput.addEventListener('input', () => {
  const hex = normalizeHex(hexInput.value);
  hexInput.classList.toggle('invalid', !hex);
  if (hex) setColor(hex);
});
hexInput.addEventListener('blur', () => {
  hexInput.classList.remove('invalid');
  hexInput.value = display(store.current);
});
hexInput.addEventListener('keydown', (e) => {
  if (e.key === 'Enter') hexInput.blur();
});

favBtn.addEventListener('click', () => {
  const added = store.toggleFavorite(store.current);
  store.save();
  say(added ? 'Added to favorites' : 'Removed from favorites');
  render();
});

document.querySelectorAll<HTMLButtonElement>('[role=tab]').forEach((t) =>
  t.addEventListener('click', () => {
    tab = t.dataset.tab as Tab;
    renderPanel();
  }),
);

// Ctrl+C anywhere outside a text field copies the current color in the default format.
document.addEventListener('keydown', (e) => {
  const inField = (e.target as HTMLElement).closest('input, select, textarea');
  if (e.ctrlKey && e.key.toLowerCase() === 'c' && !inField && !getSelection()?.toString()) {
    e.preventDefault();
    void copy(formatted(store.current, store.settings.format));
  }
});

showHotkey();
render();
getVersion().then((v) => ($('version').textContent = `Version ${v}`)).catch(() => {});
await applyHotkey(store.settings.hotkey);
