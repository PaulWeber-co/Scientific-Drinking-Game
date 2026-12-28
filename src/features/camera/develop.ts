import { DISPOSABLE, addGrain, applyFilmLook, photoFormat, viewfinderCrop } from './filmLook';
import { scoreFrame } from '../album/score';
import { toneOf } from '../album/tone';

/** Was beim Auslösen entsteht. */
export interface DevelopedFrame {
  /** Das Bild fürs eigene Album – mit Korn, wie es immer war. */
  local: Blob;
  /** Nur in einer Online-Runde: die Fassung fürs gemeinsame Album. */
  share?: SharedFrame;
}

export interface SharedFrame {
  /** Volle Auflösung, ohne Korn – das kommt beim Betrachter wieder drauf. */
  full: Blob;
  /** Vorschau fürs Raster, ebenfalls ohne Korn. */
  thumb: Blob;
  /** Qualitätswert fürs Best-of, 0 bis 1. */
  score: number;
  /** 24 Farbflächen, die beim Warten auf der Leine hängen – siehe `tone.ts`. */
  tone: string;
}

/** Kurze Kante der Vorschau. Reicht für ein Dreierraster auf jedem Telefon. */
export const THUMB_EDGE = 320;
/** Volle Fassung: so lange heruntergehen, bis sie unter diese Größe passt. */
const SHARE_MAX_BYTES = 1_100_000;
const SHARE_QUALITIES = [0.8, 0.7, 0.6];

/**
 * Macht aus einem Sucherbild ein belichtetes Foto.
 *
 * Hier passiert alles, was den Unterschied zwischen einem Handyfoto mit
 * Filter und einem Einwegkamera-Bild ausmacht: der versetzte Ausschnitt des
 * optischen Suchers, der harte Blitz-Abfall zum Rand, Korn, warmer Stich –
 * und das eingebrannte Datum, das jede Kamera mit Datenrückwand hatte.
 *
 * Das Format kommt aus der Quelle: ein hoher Stream wird ein hohes Foto.
 *
 * Mit `share` entsteht zusätzlich die Fassung fürs gemeinsame Album: dieselbe
 * Belichtung ohne Korn, dazu eine Vorschau und ein Qualitätswert. Gerechnet
 * wird nur einmal; das Korn kommt erst danach aufs eigene Bild.
 */
export async function developFrame(
  source: CanvasImageSource,
  sourceW: number,
  sourceH: number,
  at: number = Date.now(),
  share = false,
): Promise<DevelopedFrame | null> {
  const { w: W, h: H } = photoFormat(sourceW, sourceH);
  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  const crop = viewfinderCrop(sourceW, sourceH);
  ctx.drawImage(source, crop.x, crop.y, crop.w, crop.h, 0, 0, W, H);

  const image = ctx.getImageData(0, 0, W, H);
  applyFilmLook(image.data, W, H, { ...DISPOSABLE, grain: 0 });

  let shared: SharedFrame | undefined;
  if (share) {
    ctx.putImageData(image, 0, 0);
    burnInDate(ctx, W, H, at);
    shared = await sharedFrame(canvas);
  }

  addGrain(image.data, DISPOSABLE.grain);
  ctx.putImageData(image, 0, 0);
  burnInDate(ctx, W, H, at);

  const local = await encode(canvas, 0.82);
  if (!local) return null;
  return { local, ...(shared ? { share: shared } : {}) };
}

async function sharedFrame(canvas: HTMLCanvasElement): Promise<SharedFrame | undefined> {
  let full: Blob | null = null;
  for (const q of SHARE_QUALITIES) {
    full = await encode(canvas, q);
    if (!full || full.size <= SHARE_MAX_BYTES) break;
  }
  const scale = THUMB_EDGE / Math.min(canvas.width, canvas.height);
  const small = document.createElement('canvas');
  small.width = Math.round(canvas.width * scale);
  small.height = Math.round(canvas.height * scale);
  const sctx = small.getContext('2d');
  if (!full || full.size > SHARE_MAX_BYTES || !sctx) return undefined;
  sctx.imageSmoothingQuality = 'high';
  sctx.drawImage(canvas, 0, 0, small.width, small.height);
  const pixels = sctx.getImageData(0, 0, small.width, small.height);
  const thumb = await encode(small, 0.7);
  if (!thumb) return undefined;
  return {
    full,
    thumb,
    score: scoreFrame(pixels.data, small.width, small.height),
    tone: toneOf(pixels.data, small.width, small.height),
  };
}

function encode(canvas: HTMLCanvasElement, quality: number): Promise<Blob | null> {
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
}

/**
 * Datum unten rechts, in dem Orange, das jeder als „analog" liest.
 *
 * Nur das Datum: der Name der App steht auf dem Papier, nicht im Bild
 * (siehe `print.ts`). Eine Kamera mit Datenrückwand belichtete Zahlen mit,
 * niemals eine Marke.
 *
 * Genau genommen ist das der Look einer Kompaktkamera mit Datenrückwand und
 * nicht der einer Wegwerfkamera – die druckte gar nichts aufs Bild. Aber es
 * ist das gelernte Zeichen dafür, und ein Foto ohne die Zahlen wirkt neben
 * einem mit sofort wie das schlechtere.
 */
function burnInDate(ctx: CanvasRenderingContext2D, W: number, H: number, at: number): void {
  const d = new Date(at);
  const zz = (n: number) => String(n).padStart(2, '0');
  const text = `${zz(d.getDate())}.${zz(d.getMonth() + 1)}.${d.getFullYear()} ${zz(d.getHours())}:${zz(d.getMinutes())}`;

  ctx.save();
  ctx.textAlign = 'right';
  ctx.textBaseline = 'alphabetic';
  ctx.font = '600 40px "DS-Digital", "Courier New", monospace';
  // Das Datum wurde vom Licht der LED mitbelichtet, nicht aufgedruckt: es
  // leuchtet in das Bild hinein statt darauf zu liegen.
  ctx.globalCompositeOperation = 'lighter';
  ctx.shadowColor = 'rgba(255,140,20,0.9)';
  ctx.shadowBlur = 14;
  ctx.fillStyle = 'rgba(255,150,40,0.92)';
  ctx.fillText(text, W - 46, H - 46);
  ctx.restore();
}

/**
 * Trägt das Korn wieder auf ein Bild aus dem gemeinsamen Album auf.
 *
 * Erst beim Speichern: Wer das Bild verschickt oder in die Galerie legt,
 * soll denselben Abzug bekommen wie der Fotograf.
 */
export async function regrain(photo: Blob): Promise<Blob> {
  const bild = await createImageBitmap(photo);
  const canvas = document.createElement('canvas');
  canvas.width = bild.width;
  canvas.height = bild.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    bild.close();
    return photo;
  }
  ctx.drawImage(bild, 0, 0);
  bild.close();
  const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
  addGrain(image.data, DISPOSABLE.grain);
  ctx.putImageData(image, 0, 0);
  return (await encode(canvas, 0.86)) ?? photo;
}
