// Full-screen eyedropper overlay. One of these windows covers each monitor and
// shows that monitor's screenshot; we read pixels from the screenshot itself.
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { cursorPosition, getCurrentWindow, PhysicalPosition } from '@tauri-apps/api/window';
import { writeText } from '@tauri-apps/plugin-clipboard-manager';
import { inkFor, rgbToHex } from './lib/color';

const win = getCurrentWindow();
const index = Number(win.label.replace('pick-', '')) || 0;

const screen = document.getElementById('screen') as HTMLCanvasElement;
const lens = document.getElementById('lens') as HTMLDivElement;
const zoom = document.getElementById('zoom') as HTMLCanvasElement;
const chipSwatch = document.getElementById('chip-swatch') as HTMLSpanElement;
const chipHex = document.getElementById('chip-hex') as HTMLSpanElement;
const hint = document.getElementById('hint') as HTMLParagraphElement;
const zctx = zoom.getContext('2d')!;

const ZOOM_PX = zoom.width; // canvas size in CSS px (176)
let cells = 11; // odd number of screen pixels across the lens
let pixels: Uint8ClampedArray;
let W = 0;
let H = 0;
let px = -1; // current screen pixel (physical, relative to this monitor)
let py = -1;
let done = false;
let mouse: { x: number; y: number } | null = null; // last mouse position, CSS px
let lastEvent = { x: 0, y: 0 };

// Monitor rectangle on the desktop (physical px), and where that monitor's
// top-left corner sits inside this window's client area (physical px).
// Windows may place or scale the overlay slightly differently from what we
// asked for, so we never assume the window matches the monitor exactly:
// the screenshot is drawn, and the cursor is mapped, using these offsets.
let geo = { x: 0, y: 0, w: 0, h: 0 };
let offX = 0;
let offY = 0;

function colorAt(x: number, y: number) {
  const i = (y * W + x) * 4;
  return { r: pixels[i], g: pixels[i + 1], b: pixels[i + 2] };
}

function draw() {
  if (px < 0) return;
  const half = (cells - 1) / 2;
  const cell = ZOOM_PX / cells;
  zctx.fillStyle = '#000';
  zctx.fillRect(0, 0, ZOOM_PX, ZOOM_PX);
  for (let dy = -half; dy <= half; dy++) {
    for (let dx = -half; dx <= half; dx++) {
      const x = px + dx, y = py + dy;
      if (x < 0 || y < 0 || x >= W || y >= H) continue;
      const c = colorAt(x, y);
      zctx.fillStyle = `rgb(${c.r} ${c.g} ${c.b})`;
      zctx.fillRect((dx + half) * cell, (dy + half) * cell, Math.ceil(cell), Math.ceil(cell));
    }
  }
  // Pixel grid
  zctx.strokeStyle = 'rgba(0,0,0,0.12)';
  zctx.lineWidth = 1;
  zctx.beginPath();
  for (let i = 1; i < cells; i++) {
    const p = Math.round(i * cell) + 0.5;
    zctx.moveTo(p, 0); zctx.lineTo(p, ZOOM_PX);
    zctx.moveTo(0, p); zctx.lineTo(ZOOM_PX, p);
  }
  zctx.stroke();
  // Centre pixel
  const c = colorAt(px, py);
  const o = half * cell;
  zctx.lineWidth = 2;
  zctx.strokeStyle = inkFor(c);
  zctx.strokeRect(o + 1, o + 1, cell - 2, cell - 2);

  const hex = rgbToHex(c);
  chipHex.textContent = hex;
  chipSwatch.style.background = hex;

  // The lens sits right on the cursor (the system cursor is hidden), so the
  // square in its centre is exactly the pixel that will be picked.
  const dpr = devicePixelRatio;
  const cx = mouse ? mouse.x : (px + 0.5 + offX) / dpr;
  const cy = mouse ? mouse.y : (py + 0.5 + offY) / dpr;
  lens.style.transform = `translate(${cx - ZOOM_PX / 2}px, ${cy - ZOOM_PX / 2}px)`;
  lens.hidden = false;
}

function moveTo(x: number, y: number, from: { x: number; y: number } | null = null) {
  mouse = from;
  px = Math.max(0, Math.min(W - 1, x));
  py = Math.max(0, Math.min(H - 1, y));
  draw();
}

async function finish(hex: string | null) {
  if (done) return;
  done = true;
  await invoke('finish_pick', { hex });
}

async function layout() {
  const inner = await win.innerPosition();
  const dpr = devicePixelRatio;
  offX = geo.x - inner.x;
  offY = geo.y - inner.y;
  Object.assign(screen.style, {
    left: `${offX / dpr}px`,
    top: `${offY / dpr}px`,
    width: `${W / dpr}px`,
    height: `${H / dpr}px`,
  });
  // Keep the hint on the monitor even if the window overhangs it.
  hint.style.left = `${(offX + W / 2) / dpr}px`;
  hint.style.top = `${(offY + H) / dpr - 24}px`;
  draw();
}

async function load() {
  const g = await invoke<[number, number, number, number] | null>('pick_geometry', { index });
  if (!g) throw new Error('no monitor geometry');
  // The Rust side serves the screenshot over the "shot" protocol.
  const res = await fetch(convertFileSrc(String(index), 'shot'));
  if (!res.ok) throw new Error(`screenshot ${res.status}`);
  const bitmap = await createImageBitmap(await res.blob());
  W = bitmap.width;
  H = bitmap.height;
  screen.width = W;
  screen.height = H;
  const ctx = screen.getContext('2d', { willReadFrequently: true })!;
  ctx.drawImage(bitmap, 0, 0);
  pixels = ctx.getImageData(0, 0, W, H).data;
  bitmap.close();
  geo = { x: g[0], y: g[1], w: W, h: H };

  await win.show();
  await layout();
  document.body.classList.add('active');

  // Start the lens where the cursor already is, if it's on this monitor.
  const cur = await cursorPosition();
  const lx = Math.floor(cur.x - geo.x), ly = Math.floor(cur.y - geo.y);
  if (lx >= 0 && ly >= 0 && lx < W && ly < H) {
    await win.setFocus();
    moveTo(lx, ly);
  }
}

window.addEventListener('resize', () => void layout());

// Mouse events come in CSS pixels, which are rounded at 125%/150% scaling, so
// after a quick estimate we ask for the exact physical cursor position.
let exactPending = false;
window.addEventListener('mousemove', (e) => {
  const dpr = devicePixelRatio;
  lastEvent = { x: e.clientX, y: e.clientY };
  moveTo(Math.floor(e.clientX * dpr - offX), Math.floor(e.clientY * dpr - offY), lastEvent);
  if (exactPending || !geo.w) return;
  exactPending = true;
  requestAnimationFrame(async () => {
    try {
      const cur = await cursorPosition();
      const x = Math.floor(cur.x - geo.x), y = Math.floor(cur.y - geo.y);
      if (x >= 0 && y >= 0 && x < W && y < H) moveTo(x, y, lastEvent);
    } finally {
      exactPending = false;
    }
  });
});

window.addEventListener('mouseenter', () => void win.setFocus());
document.addEventListener('mouseleave', () => (lens.hidden = true));

window.addEventListener('mousedown', (e) => {
  e.preventDefault();
  if (e.button === 0 && px >= 0) void finish(rgbToHex(colorAt(px, py)));
  else void finish(null);
});
window.addEventListener('contextmenu', (e) => e.preventDefault());

window.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    cells = Math.max(5, Math.min(31, cells + (e.deltaY > 0 ? 2 : -2)));
    draw();
  },
  { passive: false },
);

window.addEventListener('keydown', (e) => {
  e.preventDefault();
  if (e.key === 'Escape') return void finish(null);
  if (e.key.toLowerCase() === 'd') return void copyDiagnostics();
  if ((e.key === 'Enter' || e.key === ' ') && px >= 0) return void finish(rgbToHex(colorAt(px, py)));
  const step = e.shiftKey ? 10 : 1;
  const d: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
  };
  const m = d[e.key];
  if (!m || px < 0) return;
  moveTo(px + m[0], py + m[1]);
  // Move the real cursor too, so the mouse and the lens stay together.
  void win.setCursorPosition(new PhysicalPosition(px + offX, py + offY));
});

// Press D while picking: copies sizes and offsets to the clipboard for bug reports.
async function copyDiagnostics() {
  const [inner, outer, size, cur] = await Promise.all([
    win.innerPosition(), win.outerPosition(), win.innerSize(), cursorPosition(),
  ]);
  const info = {
    monitor: geo, screenshot: { W, H }, dpr: devicePixelRatio,
    css: { w: innerWidth, h: innerHeight }, innerPos: inner, outerPos: outer, innerSize: size,
    offset: { x: offX, y: offY }, cursor: cur, lastMouseCss: lastEvent, picked: { px, py },
  };
  await writeText(JSON.stringify(info));
  chipHex.textContent = 'Diagnostics copied';
}

load().catch((err) => {
  console.error(err);
  void finish(null);
});
