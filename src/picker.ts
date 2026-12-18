// Full-screen eyedropper overlay. One of these windows covers each monitor and
// shows that monitor's screenshot; we read pixels from the screenshot itself.
import { convertFileSrc, invoke } from '@tauri-apps/api/core';
import { cursorPosition, getCurrentWindow, PhysicalPosition } from '@tauri-apps/api/window';
import { inkFor, rgbToHex } from './lib/color';

const win = getCurrentWindow();
const index = Number(win.label.replace('pick-', '')) || 0;

const screen = document.getElementById('screen') as HTMLCanvasElement;
const lens = document.getElementById('lens') as HTMLDivElement;
const zoom = document.getElementById('zoom') as HTMLCanvasElement;
const chipSwatch = document.getElementById('chip-swatch') as HTMLSpanElement;
const chipHex = document.getElementById('chip-hex') as HTMLSpanElement;
const zctx = zoom.getContext('2d')!;

const ZOOM_PX = zoom.width; // canvas size in CSS px (176)
let cells = 11; // odd number of screen pixels across the lens
let pixels: Uint8ClampedArray;
let W = 0;
let H = 0;
let px = -1; // current screen pixel (physical, relative to this monitor)
let py = -1;
let done = false;

const toCss = () => W / window.innerWidth; // screenshot px per CSS px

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

  // Place the lens beside the cursor, flipping near screen edges.
  const cx = px / toCss(), cy = py / toCss();
  const lw = lens.offsetWidth, lh = lens.offsetHeight, gap = 24;
  let lx = cx + gap, ly = cy + gap;
  if (lx + lw > window.innerWidth) lx = cx - gap - lw;
  if (ly + lh > window.innerHeight) ly = cy - gap - lh;
  lens.style.transform = `translate(${Math.round(lx)}px, ${Math.round(ly)}px)`;
  lens.hidden = false;
}

function moveTo(x: number, y: number) {
  px = Math.max(0, Math.min(W - 1, x));
  py = Math.max(0, Math.min(H - 1, y));
  draw();
}

async function finish(hex: string | null) {
  if (done) return;
  done = true;
  await invoke('finish_pick', { hex });
}

async function load() {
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

  await win.show();
  document.body.classList.add('active');

  // Start the lens where the cursor already is, if it's on this monitor.
  const [cur, pos] = await Promise.all([cursorPosition(), win.outerPosition()]);
  const lx = Math.round(cur.x - pos.x), ly = Math.round(cur.y - pos.y);
  if (lx >= 0 && ly >= 0 && lx < W && ly < H) {
    await win.setFocus();
    moveTo(lx, ly);
  }
}

window.addEventListener('mousemove', (e) => {
  const s = toCss();
  moveTo(Math.floor(e.clientX * s), Math.floor(e.clientY * s));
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
  if ((e.key === 'Enter' || e.key === ' ') && px >= 0) return void finish(rgbToHex(colorAt(px, py)));
  const step = e.shiftKey ? 10 : 1;
  const d: Record<string, [number, number]> = {
    ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step],
  };
  const m = d[e.key];
  if (!m || px < 0) return;
  moveTo(px + m[0], py + m[1]);
  // Move the real cursor too, so the mouse and the lens stay together.
  void win.setCursorPosition(new PhysicalPosition(Math.round((px + 0.5) / toCss() * devicePixelRatio), Math.round((py + 0.5) / toCss() * devicePixelRatio)));
});

load().catch((err) => {
  console.error(err);
  void finish(null);
});
