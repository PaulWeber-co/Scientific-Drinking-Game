import type { Photo, Player } from '../store';
import type { Finding } from './findings';
import { inkOn, INK, PAPER } from './zones';

const W = 1080;
const PAD = 72;

/** Zeichnet das Protokoll als Bild – komplett auf dem Gerät. */
export async function protocolImage(
  ranked: readonly Player[],
  points: Record<string, number>,
  found: readonly Finding[],
  photos: readonly Photo[],
): Promise<HTMLCanvasElement> {
  await document.fonts?.ready;
  const shots = photos.slice(-3);
  const rows = found.slice(0, 4);
  const c = document.createElement('canvas');
  c.width = W;
  c.height = 860 + rows.length * 176 + (shots.length ? 430 : 0);
  const g = c.getContext('2d')!;
  const font = (px: number, w = 800, stretch = 'normal') => (g.font = `${w} ${stretch} ${px}px Anybody, sans-serif`);
  const wrap = (text: string, max: number, lines: number): string[] => {
    const res: string[] = [];
    let line = '';
    for (const word of text.split(' ')) {
      const next = line ? `${line} ${word}` : word;
      if (g.measureText(next).width > max && line) {
        res.push(line);
        line = word;
      } else line = next;
    }
    res.push(line);
    if (res.length > lines) return [...res.slice(0, lines - 1), `${res[lines - 1]} …`];
    return res;
  };

  g.fillStyle = '#FFD60A';
  g.fillRect(0, 0, W, c.height);
  g.fillStyle = INK;
  font(168, 900);
  g.fillText('Pegel', PAD, 210);
  font(40, 700);
  g.fillText(new Date().toLocaleDateString('de-DE', { day: 'numeric', month: 'long', year: 'numeric' }), PAD, 300);

  const top = Math.max(1, ...ranked.map((p) => points[p.id] ?? 0));
  const n = Math.max(1, ranked.length);
  const gap = 14;
  const w = (W - 2 * PAD - gap * (n - 1)) / n;
  ranked.forEach((p, i) => {
    const x = PAD + i * (w + gap);
    const h = Math.max(70, (360 * (points[p.id] ?? 0)) / top);
    g.fillStyle = p.color;
    g.fillRect(x, 720 - h, w, h);
    g.fillStyle = inkOn(p.color);
    font(50, 900);
    g.fillText(String(points[p.id] ?? 0), x + 14, 720 - h + 56);
    g.fillStyle = INK;
    let px = 34;
    font(px, 700);
    while (g.measureText(p.name).width > w && px > 16) font(--px, 700);
    g.fillText(p.name, x, 768);
  });

  let y = 820;
  for (const f of rows) {
    g.fillStyle = f.color;
    g.fillRect(0, y, W, 176);
    g.fillStyle = inkOn(f.color);
    font(42, 900);
    g.fillText(wrap(f.head, W - 2 * PAD, 1)[0]!, PAD, y + 62);
    g.font = '500 30px Archivo, sans-serif';
    wrap(f.body, W - 2 * PAD, 2).forEach((l, i) => g.fillText(l, PAD, y + 108 + i * 38));
    y += 176;
  }

  const imgs = await Promise.all(
    shots.map(async (p) => {
      const img = new Image();
      img.src = p.src;
      await img.decode().catch(() => {});
      return { img, caption: p.caption };
    }),
  );
  imgs.forEach(({ img, caption }, i) => {
    g.save();
    g.translate(PAD + 150 + i * 320, y + 215);
    g.rotate([-0.05, 0.04, -0.03][i]!);
    g.fillStyle = PAPER;
    g.fillRect(-145, -170, 290, 340);
    g.drawImage(img, -127, -152, 254, 254);
    g.fillStyle = INK;
    g.font = '400 26px "Permanent Marker", cursive';
    g.fillText(wrap(caption, 250, 1)[0]!, -125, 145);
    g.restore();
  });
  return c;
}

/** Teilen-Dialog des Handys. `false`, wenn es den hier nicht gibt. */
export async function shareImage(canvas: HTMLCanvasElement): Promise<boolean> {
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, 'image/png'));
  if (!blob) return false;
  const file = new File([blob], 'pegel-protokoll.png', { type: 'image/png' });
  if (!navigator.canShare?.({ files: [file] })) return false;
  try {
    await navigator.share({ files: [file] });
    return true;
  } catch (e) {
    // Abgebrochen heißt: Der Dialog war da, die Person wollte nicht.
    return (e as Error).name === 'AbortError';
  }
}
