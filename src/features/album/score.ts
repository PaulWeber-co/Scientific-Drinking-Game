/**
 * Wie gut ist ein Bild – grob, ohne Gesichtserkennung.
 *
 * Gerechnet wird beim Auslösen, auf dem kleinen Vorschaubild: Dort liegen
 * die Pixel ohnehin schon vor, und der Wert reist verschlüsselt mit. Wer das
 * Album später öffnet, kann das Best-of zeigen, ohne vorher alle Bilder zu
 * laden.
 *
 * Was eine Partynacht kaputt macht, ist fast immer dasselbe: verwackelt,
 * schwarz, ins Leere geblitzt. Genau das fangen die vier Werte:
 *
 * - Schärfe: wie stark benachbarte Pixel sich unterscheiden (Laplace).
 * - Belichtung: mittlere Helligkeit nah an der Mitte, wenig Ausgebranntes
 *   oder Abgesoffenes.
 * - Kontrast: Streuung der Helligkeit – ein graues Nichts hat keine.
 * - Farbigkeit: Maß nach Hasler und Süsstrunk; Lichter, Kleidung, Drinks.
 */
export function scoreFrame(data: Uint8ClampedArray, width: number, height: number): number {
  const n = width * height;
  if (!n) return 0;
  const luma = new Float32Array(n);
  let sum = 0;
  let clipped = 0;
  let rgSum = 0;
  let ybSum = 0;
  let rgSq = 0;
  let ybSq = 0;
  for (let i = 0, p = 0; p < n; i += 4, p++) {
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const l = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
    luma[p] = l;
    sum += l;
    if (l < 0.03 || l > 0.97) clipped++;
    const rg = r - g;
    const yb = 0.5 * (r + g) - b;
    rgSum += rg;
    ybSum += yb;
    rgSq += rg * rg;
    ybSq += yb * yb;
  }
  const mean = sum / n;
  let varSum = 0;
  for (let p = 0; p < n; p++) varSum += (luma[p] - mean) ** 2;
  const std = Math.sqrt(varSum / n);

  // Laplace über das Innere: Summe der Beträge, normiert auf die Fläche.
  let lap = 0;
  let count = 0;
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const p = y * width + x;
      const v = 4 * luma[p] - luma[p - 1] - luma[p + 1] - luma[p - width] - luma[p + width];
      lap += Math.abs(v);
      count++;
    }
  }
  const sharp = count ? lap / count : 0;

  const rgMean = rgSum / n;
  const ybMean = ybSum / n;
  const rgStd = Math.sqrt(Math.max(0, rgSq / n - rgMean ** 2));
  const ybStd = Math.sqrt(Math.max(0, ybSq / n - ybMean ** 2));
  const colorfulness = Math.hypot(rgStd, ybStd) + 0.3 * Math.hypot(rgMean, ybMean);

  const sSharp = Math.min(1, sharp / 0.06);
  const sExposure = Math.max(0, 1 - Math.abs(mean - 0.48) * 2.2);
  const sContrast = Math.min(1, std / 0.22);
  const sColor = Math.min(1, colorfulness / 70);
  const sClip = 1 - Math.min(1, (clipped / n) * 2.5);

  const q = 0.32 * sSharp + 0.24 * sExposure + 0.2 * sContrast + 0.14 * sColor + 0.1 * sClip;
  return Math.round(q * 1000) / 1000;
}
