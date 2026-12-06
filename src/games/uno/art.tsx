import { COLOR_INFO, colorOf, kindOf, valueOf, type Color } from './rules';

/**
 * Die UNO-Karte als Reines: Farbe, Zahl, ein Oval.
 *
 * Kein Bild, keine Schriftart, die man laden müsste – die Karte besteht aus
 * demselben CSS wie der Rest der App und bleibt damit auf jedem Gerät gleich.
 * Schwarz bekommt vier Farbstreifen im Grund, damit man erkennt, welches
 * dieser beiden schwarzen Kartenformate auf dem Tisch liegt.
 */

export type CardSize = 'xs' | 'sm' | 'md' | 'lg' | 'xl';

/** Was in die Mitte der Karte gehört – je nach Art ein Zeichen. */
function glyph(id: number): string {
  switch (kindOf(id)) {
    case 'ueberspringen':
      return '⊘';
    case 'wechsel':
      return '⇄';
    case 'plus2':
      return '+2';
    case 'schwarz':
      return '◆';
    case 'plus4':
      return '+4';
    default:
      return String(valueOf(id) ?? '');
  }
}

export function UnoCard({
  id,
  size = 'md',
  className = '',
  faceDown = false,
}: {
  id: number;
  size?: CardSize;
  className?: string;
  faceDown?: boolean;
}) {
  if (faceDown) {
    return <span className={`uno-card uno-card--back uno-card--${size} ${className}`} aria-hidden />;
  }
  const color = colorOf(id);
  const black = color == null;
  const label = black ? (kindOf(id) === 'plus4' ? 'Wunschfarbe +4' : 'Wunschfarbe') : null;
  return (
    <span
      className={[
        'uno-card',
        `uno-card--${size}`,
        black ? 'uno-card--black' : `uno-card--c${color}`,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      style={black ? undefined : { ['--c' as string]: COLOR_INFO[color].color }}
      role="img"
      aria-label={label ?? `Karte ${id}`}
    >
      {kindOf(id) === 'zahl' ? (
        <>
          <span className="uno-card__corner uno-card__corner--a">{glyph(id)}</span>
          <span className="uno-card__oval">{glyph(id)}</span>
          <span className="uno-card__corner uno-card__corner--b">{glyph(id)}</span>
        </>
      ) : (
        <span className="uno-card__oval uno-card__oval--wide">{glyph(id)}</span>
      )}
    </span>
  );
}

/** Der Nachziehstapel: die Rückseite mit dem Schrägband. */
export function DeckCard({ count, size = 'md' }: { count: number; size?: CardSize }) {
  return (
    <span className={`uno-deck uno-deck--${size}`}>
      <UnoCard id={0} size={size} faceDown />
      <span className="uno-deck__count t-mono-num">{count}</span>
    </span>
  );
}

/** Vier Farbtöpfe – für die angesagte Farbe nach einer schwarzen Karte. */
export function ColorPicker({
  onPick,
  current,
  disabled,
}: {
  onPick: (c: Color) => void;
  current?: Color | null;
  disabled?: boolean;
}) {
  return (
    <div className="uno-colors" role="group" aria-label="Farbe ansagen">
      {COLOR_INFO.map((info, i) => (
        <button
          key={info.name}
          className={`uno-colorbtn pressable ${current === i ? 'uno-colorbtn--on' : ''}`}
          style={{ ['--c' as string]: info.color, ['--deep' as string]: info.deep }}
          disabled={disabled}
          aria-label={info.name}
          onClick={() => onPick(i as Color)}
        >
          <span className="uno-colorbtn__dot" />
          <span className="uno-colorbtn__name">{info.name}</span>
        </button>
      ))}
    </div>
  );
}

/** Kleiner Farbfleck – die laufende Farbe über dem Ablagestapel. */
export function ColorDot({ color, label }: { color: Color; label?: string }) {
  return (
    <span className="uno-dot">
      <span
        className="uno-dot__circle"
        style={{ ['--c' as string]: COLOR_INFO[color].color }}
        aria-hidden
      />
      <span className="uno-dot__text">
        <span className="t-caption">{label ?? 'Farbe'}</span>
        <strong>{COLOR_INFO[color].name}</strong>
      </span>
    </span>
  );
}