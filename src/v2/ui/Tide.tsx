import { useEffect, useRef } from 'react';
import { create } from 'zustand';
import { Surface, reducedMotion } from './surface';

interface TideState {
  run: { color: string; swap: () => void; down: boolean } | null;
}
const useTide = create<TideState>(() => ({ run: null }));

/**
 * Bildschirmwechsel: Eine Welle steigt über den Schirm, darunter wird
 * getauscht, oben läuft sie wieder ab. `down` läuft andersherum – zurück.
 */
export function tide(color: string, swap: () => void, down = false) {
  if (reducedMotion() || useTide.getState().run) {
    swap();
    return;
  }
  useTide.setState({ run: { color, swap, down } });
}

const COVER = 340;
const CLEAR = 420;
const ease = (x: number) => (x < 0.5 ? 2 * x * x : 1 - (-2 * x + 2) ** 2 / 2);

export function Tide() {
  const run = useTide((s) => s.run);
  const svg = useRef<SVGSVGElement>(null);
  const path = useRef<SVGPathElement>(null);

  useEffect(() => {
    if (!run) return;
    const w = svg.current!.clientWidth;
    const h = svg.current!.clientHeight;
    const front = new Surface();
    front.tilt(run.down ? -260 : 260);
    front.splash(0.2 + Math.random() * 0.6, -300);
    const start = performance.now();
    let last = start;
    let swapped = false;
    let raf = 0;
    const tick = (t: number) => {
      const at = t - start;
      front.step(Math.min(0.04, (t - last) / 1000));
      last = t;
      const covering = at < COVER;
      const p = covering ? ease(at / COVER) : ease(Math.min(1, (at - COVER) / CLEAR));
      if (!covering && !swapped) {
        swapped = true;
        run.swap();
      }
      // Die Welle hat immer nur eine bewegte Kante; die andere liegt außerhalb.
      const pad = 50;
      const edge = run.down === covering ? -pad + (h + 2 * pad) * p : h + pad - (h + 2 * pad) * p;
      const shape = front.path(w, h + 2 * pad, edge, 1);
      const below = run.down !== covering;
      path.current!.setAttribute('d', below ? shape : `M0 -99H${w}V${h + 99}H0Z${shape}`);
      if (at < COVER + CLEAR) raf = requestAnimationFrame(tick);
      else useTide.setState({ run: null });
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      if (!swapped) run.swap();
    };
  }, [run]);

  return run ? (
    <svg className="tide" ref={svg} aria-hidden>
      <path ref={path} fill={run.color} fillRule="evenodd" />
    </svg>
  ) : null;
}
