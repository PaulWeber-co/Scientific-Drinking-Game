import { useLayoutEffect, useRef, type CSSProperties } from 'react';

interface Props {
  children: string;
  /** Größte Schrifthöhe in Pixeln. Kleiner wird sie nur, wenn es sein muss. */
  max?: number;
  className?: string;
  as?: 'h1' | 'h2' | 'span' | 'div';
  style?: CSSProperties;
}

/** Schmaler als 62 laufen die Buchstaben ineinander. */
const NARROW = 62;
const WIDE = 150;

/**
 * Ein Wort, das seine Zeile genau füllt. Anybody lässt sich in der Breite von
 * 62 bis 150 dehnen: Kurze Wörter werden breit, lange schmal und hoch – die
 * Höhe bleibt. Erst wenn die schmalste Breite nicht reicht, schrumpft die Größe.
 */
export function Fit({ children, max = 96, className = '', as: Tag = 'span', style }: Props) {
  const ref = useRef<HTMLElement>(null);

  useLayoutEffect(() => {
    const el = ref.current!;
    let alive = true;
    const measure = () => {
      const room = el.clientWidth;
      const inner = el.firstElementChild as HTMLElement | null;
      if (!alive || !room || !inner) return;
      const widthAt = (stretch: number) => {
        inner.style.fontStretch = `${stretch}%`;
        inner.style.fontSize = '100px';
        return inner.getBoundingClientRect().width / (el.offsetWidth ? el.getBoundingClientRect().width / el.offsetWidth : 1);
      };
      const need = (room * 100) / max;
      let lo = NARROW;
      let hi = WIDE;
      let size = max;
      const min = widthAt(NARROW);
      if (min >= need) {
        hi = NARROW;
        size = (room * 100) / min;
      } else if (widthAt(WIDE) > need) {
        for (let i = 0; i < 7; i++) {
          const mid = (lo + hi) / 2;
          if (widthAt(mid) > need) hi = mid;
          else lo = mid;
        }
        hi = lo;
      }
      inner.style.fontStretch = `${hi.toFixed(1)}%`;
      inner.style.fontSize = `${Math.floor(size * 0.995 * 10) / 10}px`;
    };
    measure();
    document.fonts?.ready.then(measure).catch(() => {});
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => {
      alive = false;
      ro.disconnect();
    };
  }, [children, max]);

  return (
    <Tag ref={ref as never} className={`fit ${className}`} style={style}>
      <span>{children}</span>
    </Tag>
  );
}
