import { applyFilmLook, DISPOSABLE } from '../camera/filmLook';
import type { SharedPhoto } from './server';
import { toneOf } from './tone';

/**
 * Ein Beispielalbum ohne Datenbank – unter `#/album/geteilt/demo`, noch im
 * Trocknen unter `#/album/geteilt/demo-labor`.
 *
 * Damit lässt sich das Album ansehen, ohne erst eine Runde
 * mit fünf Telefonen zu starten. Die Bilder werden gezeichnet: Lichter,
 * Köpfe, Gläser, darüber derselbe Blitz-Look wie bei echten Fotos.
 */

export const DEMO_ID = 'demo';
/** Dasselbe Beispiel, aber noch auf der Leine – zeigt, wie das Warten aussieht. */
export const DEMO_LAB_ID = 'demo-labor';

export function isDemoId(id: string): boolean {
  return id === DEMO_ID || id === DEMO_LAB_ID;
}

const PEOPLE = [
  { pid: 'd_anna', by: 'Anna', c: 'pink', n: 7 },
  { pid: 'd_ben', by: 'Ben', c: 'blue', n: 5 },
  { pid: 'd_chris', by: 'Chris', c: 'green', n: 6 },
  { pid: 'd_dana', by: 'Dana', c: 'orange', n: 4 },
  { pid: 'd_emre', by: 'Emre', c: 'purple', n: 5 },
];

function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Das Beispielverzeichnis: 27 Bilder von fünf Leuten, ein Abend von 20 bis
 * 2 Uhr. `locked`: noch nicht entwickelt, das Album geht um 9 Uhr auf.
 */
export function demoIndex(now: number = Date.now(), locked = false): SharedPhoto[] {
  const opens = new Date(now);
  if (opens.getHours() >= 9) opens.setDate(opens.getDate() + 1);
  opens.setHours(9, 0, 0, 0);
  const start = new Date(now);
  start.setDate(start.getDate() - 1);
  start.setHours(20, 10, 0, 0);
  const r = rng(7);
  const out: SharedPhoto[] = [];
  let n = 0;
  for (const p of PEOPLE) {
    for (let i = 0; i < p.n; i++) {
      const at = start.getTime() + Math.floor(r() * 6 * 3_600_000);
      out.push({
        id: `ph_demo${String(n++).padStart(11, '0')}`,
        at,
        developAt: locked ? opens.getTime() : at - 1,
        by: p.by,
        pid: p.pid,
        c: p.c,
        q: Math.round((0.35 + r() * 0.6) * 1000) / 1000,
        tone: demoTone(n),
      });
    }
  }
  return out.sort((a, b) => a.at - b.at);
}

/** Eine Farbprobe wie von einem Bild aus der Bar: dunkler Rand, warmes Licht, bunte Shirts. */
function demoTone(seed: number): string {
  const r = rng(seed * 97 + 13);
  const px = new Uint8ClampedArray(4 * 6 * 4);
  const lamp = [220 + r() * 35, 120 + r() * 60, 40 + r() * 50];
  const shirt = [r() * 200, r() * 130, r() * 170];
  for (let i = 0; i < 24; i++) {
    const row = i >> 2;
    const mid = i % 4 === 1 || i % 4 === 2;
    const base = row < 2 ? lamp : row < 4 && mid ? [214, 150, 112] : shirt;
    const light = (mid ? 0.95 : 0.5) * (0.65 + r() * 0.35);
    px.set([base[0] * light, base[1] * light, base[2] * light, 255], i * 4);
  }
  return toneOf(px, 4, 6);
}

const drawn = new Map<string, Promise<Blob>>();

/** Ein gezeichnetes Beispielbild. `full` ist größer, aber nicht voll aufgelöst – es ist nur ein Muster. */
export function demoImage(id: string, kind: 't' | 'f'): Promise<Blob> {
  const k = `${id}/${kind}`;
  let hit = drawn.get(k);
  if (!hit) {
    hit = draw(id, kind === 't' ? 320 : 720);
    drawn.set(k, hit);
  }
  return hit;
}

async function draw(id: string, short: number): Promise<Blob> {
  let seed = 0;
  for (const ch of id) seed = (seed * 31 + ch.charCodeAt(0)) >>> 0;
  const r = rng(seed);
  const tall = r() > 0.2;
  const W = tall ? short : Math.round(short * 1.5);
  const H = tall ? Math.round(short * 1.5) : short;
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Kein Canvas');
  const s = short / 320;

  // Raum: warm oder kühl, immer dunkel.
  const hue = Math.floor(r() * 360);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, `hsl(${hue} 45% 14%)`);
  bg.addColorStop(1, `hsl(${(hue + 40) % 360} 35% 6%)`);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Lichter im Hintergrund, unscharf.
  for (let i = 0; i < 22; i++) {
    const x = r() * W;
    const y = r() * H * 0.6;
    const rad = (8 + r() * 26) * s;
    const g = ctx.createRadialGradient(x, y, 0, x, y, rad);
    const lh = (hue + Math.floor(r() * 160) - 80 + 360) % 360;
    g.addColorStop(0, `hsla(${lh} 95% 70% / ${0.55 + r() * 0.4})`);
    g.addColorStop(1, `hsla(${lh} 95% 60% / 0)`);
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Leute.
  const skins = ['#f1c7a6', '#d9a07a', '#b97a52', '#8a5536', '#f5d3b8'];
  const count = 1 + Math.floor(r() * 3);
  for (let i = 0; i < count; i++) {
    const cx = W * ((i + 0.5) / count) + (r() - 0.5) * W * 0.12;
    const headR = (W / count) * (0.16 + r() * 0.06);
    const cy = H * (0.45 + r() * 0.12);
    const shirt = `hsl(${Math.floor(r() * 360)} ${40 + r() * 40}% ${25 + r() * 30}%)`;
    ctx.fillStyle = shirt;
    ctx.beginPath();
    ctx.ellipse(cx, cy + headR * 3.1, headR * 2.1, headR * 2.2, 0, Math.PI, 0);
    ctx.lineTo(cx + headR * 2.1, H);
    ctx.lineTo(cx - headR * 2.1, H);
    ctx.fill();
    ctx.fillStyle = skins[Math.floor(r() * skins.length)];
    ctx.beginPath();
    ctx.ellipse(cx, cy, headR * 0.86, headR, 0, 0, Math.PI * 2);
    ctx.fill();
    // Haare
    ctx.fillStyle = `hsl(${20 + Math.floor(r() * 30)} ${30 + r() * 30}% ${8 + r() * 30}%)`;
    ctx.beginPath();
    ctx.ellipse(cx, cy - headR * 0.35, headR * 0.92, headR * 0.72, 0, Math.PI, 0);
    ctx.fill();
    // Lachen
    ctx.strokeStyle = 'rgba(60,20,20,0.75)';
    ctx.lineWidth = Math.max(1.5, headR * 0.08);
    ctx.beginPath();
    ctx.arc(cx, cy + headR * 0.2, headR * 0.38, 0.15 * Math.PI, 0.85 * Math.PI);
    ctx.stroke();
    // Glas
    if (r() > 0.4) {
      const gx = cx + headR * (r() > 0.5 ? 1.6 : -1.6);
      const gy = cy + headR * 2.2;
      ctx.fillStyle = `hsla(${r() > 0.5 ? 42 : 350} 90% 55% / 0.85)`;
      ctx.fillRect(gx - headR * 0.32, gy, headR * 0.64, headR * 1.1);
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.fillRect(gx - headR * 0.32, gy, headR * 0.64, headR * 0.18);
    }
  }

  const img = ctx.getImageData(0, 0, W, H);
  applyFilmLook(img.data, W, H, { ...DISPOSABLE, grain: 0 }, r);
  ctx.putImageData(img, 0, 0);

  return new Promise((resolve, reject) =>
    canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Kein Bild'))), 'image/jpeg', 0.82),
  );
}
