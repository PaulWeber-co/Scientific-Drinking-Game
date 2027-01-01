/**
 * Eine Wasseroberfläche als Kette gekoppelter Federn. Jede Säule will zurück
 * zur Ruhelage und zieht ihre Nachbarn mit – daraus entstehen Wellen, die
 * laufen und sich an den Rändern spiegeln, ohne dass eine davon gezeichnet ist.
 */
const N = 26;

export class Surface {
  private pos = new Float32Array(N);
  private vel = new Float32Array(N);
  private t = Math.random() * 100;

  /** x von 0 bis 1, Kraft in Pixeln pro Sekunde. */
  splash(x: number, force: number) {
    const c = x * (N - 1);
    for (let i = 0; i < N; i++) {
      const d = Math.abs(i - c);
      if (d < 4) this.vel[i]! += force * Math.cos((d / 4) * (Math.PI / 2));
    }
  }

  /** Kippt die ganze Fläche: links hoch, rechts runter oder umgekehrt. */
  tilt(force: number) {
    for (let i = 0; i < N; i++) this.vel[i]! += force * ((i / (N - 1)) * 2 - 1);
  }

  step(dt: number) {
    const steps = Math.max(1, Math.round(dt / 0.008));
    const h = dt / steps;
    for (let s = 0; s < steps; s++) {
      for (let i = 0; i < N; i++) {
        const l = this.pos[i ? i - 1 : 0]!;
        const r = this.pos[i < N - 1 ? i + 1 : N - 1]!;
        const a = 900 * (l + r - 2 * this.pos[i]!) - 38 * this.pos[i]! - 2.1 * this.vel[i]!;
        this.vel[i]! += a * h;
      }
      for (let i = 0; i < N; i++) this.pos[i]! += this.vel[i]! * h;
    }
    this.t += dt;
  }

  private y(i: number, calm: number) {
    const x = i / (N - 1);
    const idle = Math.sin(x * 7 + this.t * 1.5) * 3.2 + Math.sin(x * 12 - this.t * 1.1) * 1.8;
    return Math.max(-46, Math.min(46, this.pos[i]!)) + idle * calm;
  }

  /** Pfad der Wasserfläche: Oberkante als weiche Kurve, unten geschlossen. */
  path(w: number, h: number, top: number, calm = 1): string {
    const dx = w / (N - 1);
    let d = `M0 ${h + 2}L0 ${(top + this.y(0, calm)).toFixed(1)}`;
    for (let i = 1; i < N; i++) {
      const y0 = top + this.y(i - 1, calm);
      const y1 = top + this.y(i, calm);
      d += `Q${((i - 1) * dx).toFixed(1)} ${y0.toFixed(1)} ${((i - 0.5) * dx).toFixed(1)} ${((y0 + y1) / 2).toFixed(1)}`;
    }
    return `${d}L${w} ${(top + this.y(N - 1, calm)).toFixed(1)}L${w} ${h + 2}Z`;
  }
}

/** Systemeinstellung oder App-Schalter (`data-motion`, wie in Pegel 1). */
export const reducedMotion = () =>
  document.documentElement.dataset.motion === 'reduced' ||
  (typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches);
