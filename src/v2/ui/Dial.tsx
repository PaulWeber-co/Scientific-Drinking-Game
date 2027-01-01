import { useRef, type ReactNode } from 'react';
import { haptic } from '../../lib/haptics';
import { clampPegel } from '../logic/zones';
import { Flood, type FloodHandle } from './Flood';
import { Staff } from './Staff';
import { sfx } from './sfx';

/**
 * Der Pegel bewegt sich nur zwischen diesen Höhen. Darunter ist es immer nass,
 * darüber immer trocken – genau dort steht kleiner Text, denn von der
 * Wasserlinie durchschnitten wäre er nicht zu lesen.
 */
export const FLOOR = 0.25;
export const SPAN = 0.6;
export const toLevel = (value: number) => FLOOR + (value / 100) * SPAN;

interface Props {
  value: number;
  onChange: (v: number) => void;
  label: string;
  valueText?: string;
  air: string;
  water: string;
  on: string;
  onWater: string;
  children?: ReactNode;
}

/** Wasserstand zum Ziehen: überall anfassen, hoch und runter. */
export function Dial({ value, onChange, label, valueText, children, ...colors }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const flood = useRef<FloodHandle>(null);
  const grab = useRef<{ y: number; from: number } | null>(null);
  const last = useRef(value);

  const set = (raw: number, x = 0.5) => {
    const v = clampPegel(raw);
    if (v === last.current) return;
    flood.current?.splash(x, (last.current - v) * 16);
    if (Math.floor(v / 10) !== Math.floor(last.current / 10)) {
      haptic('select');
      sfx.drop(v / 100);
    }
    last.current = v;
    onChange(v);
  };

  return (
    <div
      ref={box}
      className="dial"
      role="slider"
      tabIndex={0}
      aria-label={label}
      aria-orientation="vertical"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={value}
      aria-valuetext={valueText}
      onKeyDown={(e) => {
        const by = { ArrowUp: 2, ArrowRight: 2, ArrowDown: -2, ArrowLeft: -2, PageUp: 20, PageDown: -20 }[e.key];
        if (!by) return;
        e.preventDefault();
        set(value + by);
      }}
      onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        grab.current = { y: e.clientY, from: value };
        last.current = value;
      }}
      onPointerMove={(e) => {
        if (!grab.current) return;
        const r = box.current!.getBoundingClientRect();
        const moved = (grab.current.y - e.clientY) / (r.height * SPAN);
        set(grab.current.from + moved * 100, (e.clientX - r.left) / r.width);
      }}
      onPointerUp={() => (grab.current = null)}
      onPointerCancel={() => (grab.current = null)}
    >
      <Flood ref={flood} level={toLevel(value)} stiff={190} {...colors}>
        <div className="dial__staff" style={{ bottom: `${FLOOR * 100}%`, height: `${SPAN * 100}%` }}>
          <Staff />
        </div>
        {children}
      </Flood>
      <div className="dial__grip" style={{ bottom: `${toLevel(value) * 100}%` }} aria-hidden>
        <svg viewBox="0 0 24 40">
          <path d="M5 15l7-8 7 8M5 25l7 8 7-8" />
        </svg>
      </div>
    </div>
  );
}
