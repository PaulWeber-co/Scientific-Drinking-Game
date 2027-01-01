import type { GameId } from '../games/meta';

/**
 * Jedes Spiel hat statt eines Fotos eine kleine Maschine, die vormacht, was im
 * Spiel passiert. Zwei Farben, eine Bewegung.
 */
export function Emblem({ id }: { id: GameId }) {
  return (
    <svg className={`emblem emblem--${id}`} viewBox="0 0 120 120" aria-hidden>
      {ART[id]}
    </svg>
  );
}

const DOTS = [20, 60, 100].flatMap((x) => [38, 82].map((y) => [x, y] as const));

const ART: Record<GameId, React.ReactNode> = {
  // Der Preis steigt, eine Hand schlägt zu.
  schmerzgrenze: (
    <>
      <path className="a-line" d="M14 8v100h40V8" />
      <svg x="14" y="8" width="40" height="100" viewBox="0 0 40 100">
        <rect className="a a-climb" width="40" height="100" />
      </svg>
      <g className="a-hand">
        <path className="d" d="M66 62V32q0-5 5-5t5 5v16-24q0-5 5-5t5 5v24-22q0-5 5-5t5 5v24-17q0-5 5-5t5 5v36q0 24-21 24-13 0-19-12z" />
      </g>
    </>
  ),
  // Sechs Punkte, ein paar kippen um. Der gestrichelte ist das Phantom.
  dunkelziffer: (
    <>
      {DOTS.map(([x, y], i) =>
        i === 4 ? (
          <circle key={i} className="a-dash" cx={x} cy={y} r="14" />
        ) : (
          <g key={i}>
            <circle className="a-line" cx={x} cy={y} r="14" />
            <circle className="a a-blink" cx={x} cy={y} r="14" style={{ animationDelay: `${i * 0.55}s` }} />
          </g>
        ),
      )}
    </>
  ),
  // Zwei Zeiger auf derselben Skala finden sich nicht.
  fremdbild: (
    <>
      <path className="a" d="M54 8h12v104H54z" />
      <path className="b a-left" d="M4 50l38 14-38 14z" />
      <path className="a a-right" d="M116 28L78 42l38 14z" />
    </>
  ),
  // Zwei Reihen, die untere hinkt um genau eins hinterher.
  zuspaet: (
    <g className="a-shift">
      {[0, 1, 2, 3, 4].map((i) => (
        <g key={i}>
          <rect className={i % 2 ? 'a' : 'a-line'} x={i * 32 - 12} y="26" width="24" height="28" />
          <rect className={i % 2 ? 'b-line' : 'b'} x={i * 32 - 12} y="66" width="24" height="28" />
        </g>
      ))}
    </g>
  ),
  // Dieselbe Sprechblase, mal wahr, mal nicht.
  klugscheisser: (
    <>
      <path className="a" d="M8 14h104v70H62l-26 24V84H8z" />
      <path className="c-line a-yes" d="M38 50l16 16 30-34" />
      <path className="c-line a-no" d="M42 32l34 34M76 32L42 66" />
    </>
  ),
  // Kopf über Wasser.
  biszumhals: (
    <>
      <g className="a-bob">
        <circle className="a" cx="60" cy="50" r="28" />
        <circle className="c" cx="51" cy="46" r="4" />
        <circle className="c" cx="71" cy="46" r="4" />
        <circle className="c" cx="61" cy="62" r="5" />
      </g>
      <path className="b a-wave" d="M-40 76q10-10 20 0t20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0 20 0v50h-200z" />
    </>
  ),
  // Matsch, Umriss, Gesicht.
  halbscharf: (
    <>
      <path className="d" d="M16 6h88v108H16z" />
      <path className="b" d="M24 14h72v70H24z" />
      <g className="a-blur">
        <path className="d" d="M36 30h20v20H36zM56 44h26v18H56zM44 62h32v22H44z" />
      </g>
      <g className="a-sharp">
        <path className="b" d="M24 14h72v70H24z" />
        <circle className="d" cx="60" cy="42" r="15" />
        <path className="d" d="M32 84c0-20 12-26 28-26s28 6 28 26z" />
      </g>
    </>
  ),
};
