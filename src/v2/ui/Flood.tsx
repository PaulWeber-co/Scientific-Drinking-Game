import { useEffect, useImperativeHandle, useRef, type CSSProperties, type ReactNode, type Ref } from 'react';
import { Surface, reducedMotion } from './surface';

export interface FloodHandle {
  splash: (x: number, force: number) => void;
}

interface Props {
  /** Füllstand 0–1. Wird gefedert angefahren. */
  level: number;
  air: string;
  water: string;
  on: string;
  onWater: string;
  /**
   * Liegt zur Hälfte im Wasser: wird zweimal gezeichnet, trocken und nass, und
   * das Wasser entscheidet, welche Fassung man sieht. Nur Bild und Schrift,
   * keine Knöpfe – die gehören als Geschwister darüber.
   */
  children?: ReactNode;
  /** Wie straff der Wasserstand folgt. Beim Ziehen mit dem Finger hoch. */
  stiff?: number;
  ref?: Ref<FloodHandle>;
}

/** Der Baustein der ganzen App: Farbe oben, Wasser unten, Schrift in beidem. */
export function Flood({ level, air, water, on, onWater, children, stiff = 60, ref }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const wet = useRef<HTMLDivElement>(null);
  const surface = useRef<Surface>(null);
  surface.current ??= new Surface();
  const goal = useRef({ level, stiff });
  goal.current = { level, stiff };

  useImperativeHandle(ref, () => ({ splash: (x, f) => surface.current!.splash(x, f) }), []);

  useEffect(() => {
    const el = box.current!;
    const layer = wet.current!;
    const sea = surface.current!;
    const calm = reducedMotion();
    let w = el.clientWidth;
    let h = el.clientHeight;
    let now = goal.current.level;
    let v = 0;
    let last = performance.now();
    let raf = 0;
    const paint = () => {
      // Ganz leer und ganz voll heißt wirklich leer und voll – ohne Wellenrest.
      const edge = now <= 0.001 ? 60 : now >= 0.999 ? -60 : 0;
      layer.style.clipPath = `path('${sea.path(w, h, h * (1 - now) + edge, calm ? 0 : 1)}')`;
    };
    const ro = new ResizeObserver(() => {
      w = el.clientWidth;
      h = el.clientHeight;
      paint();
    });
    ro.observe(el);
    const tick = (t: number) => {
      const dt = Math.min(0.04, Math.max(0, (t - last) / 1000));
      last = t;
      const { level: to, stiff: k } = goal.current;
      if (calm) now = to;
      else {
        v += ((to - now) * k - v * 2 * Math.sqrt(k) * 0.82) * dt;
        now += v * dt;
        // Schnelles Steigen wirft Wellen auf.
        if (Math.abs(v) > 0.12 && Math.random() < 0.3) sea.splash(Math.random(), v * -90);
        sea.step(dt);
      }
      paint();
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      ro.disconnect();
    };
  }, []);

  const ink = (bg: string, color: string) =>
    ({ background: bg, color, '--bg': bg }) as CSSProperties;
  return (
    <div className="flood" ref={box}>
      <div className="flood__layer" style={ink(air, on)}>
        {children}
      </div>
      <div className="flood__layer" ref={wet} style={ink(water, onWater)} aria-hidden>
        {children}
      </div>
    </div>
  );
}
