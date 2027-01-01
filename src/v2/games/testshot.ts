/** Ein gezeichnetes Beispielfoto, damit man das Spiel auch ohne Kamera versteht. */
export const TEST_SCENE = 'Titanic';

export function drawTestShot(size: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const g = c.getContext('2d')!;
  g.scale(size / 100, size / 100);
  const poly = (color: string, ...p: number[]) => {
    g.fillStyle = color;
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
    g.fill();
  };
  const dot = (color: string, x: number, y: number, r: number) => {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, y, r, 0, 7);
    g.fill();
  };
  const limb = (color: string, w: number, ...p: number[]) => {
    g.strokeStyle = color;
    g.lineWidth = w;
    g.lineCap = g.lineJoin = 'round';
    g.beginPath();
    for (let i = 0; i < p.length; i += 2) g.lineTo(p[i]!, p[i + 1]!);
    g.stroke();
  };
  ['#f26b4e', '#f5875a', '#f8a56b', '#fbc482', '#fde0a4'].forEach((s, i) => poly(s, 0, i * 12, 100, i * 12, 100, 100, 0, 100));
  dot('#fff3c9', 73, 52, 9);
  poly('#274b6d', 0, 60, 100, 60, 100, 100, 0, 100);
  poly('#fde0a4', 60, 64, 88, 64, 84, 65.6, 64, 65.6);
  poly('#f8a56b', 66, 69, 92, 69, 88, 70.4, 70, 70.4);
  poly('#3c6a8f', 4, 72, 24, 72, 20, 73.5, 8, 73.5);
  // Bug von schräg hinten, mit Reling.
  poly('#1b1a22', 6, 100, 50, 66, 94, 100);
  poly('#8c3b2e', 16, 100, 50, 73, 84, 100);
  poly('#b8674a', 24, 100, 50, 79, 76, 100);
  limb('#f4f4f6', 1, 10, 88, 50, 57, 90, 88);
  limb('#f4f4f6', 0.7, 22, 90, 22, 79);
  limb('#f4f4f6', 0.7, 78, 90, 78, 79);
  // Zwei Leute, Arme weit auseinander.
  limb('#2b2b36', 5.4, 46, 80, 46, 94);
  limb('#2b2b36', 5.4, 52, 80, 52, 94);
  limb('#3a5b43', 12, 49, 58, 49, 78);
  limb('#3a5b43', 4.4, 46, 56, 30, 49, 20, 45);
  limb('#3a5b43', 4.4, 54, 56, 70, 49, 80, 45);
  dot('#e9b48c', 50, 43, 6.4);
  poly('#6b3d1e', 43, 43, 44, 36, 50, 34.5, 56, 36, 57, 43, 53, 39.5, 47, 39.5);
  limb('#a8324a', 9.5, 50, 62, 50, 76);
  poly('#a8324a', 45, 74, 55, 74, 61, 95, 39, 95);
  limb('#e9b48c', 3.4, 46, 60, 32, 54, 21, 50);
  limb('#e9b48c', 3.4, 54, 60, 68, 54, 79, 50);
  dot('#f0c19c', 50, 51, 5.4);
  poly('#c4622d', 44, 52, 44.6, 46.4, 50, 44.4, 55.4, 46.4, 56, 52, 60, 58, 54, 57, 55, 50, 45, 50);
  return c;
}
