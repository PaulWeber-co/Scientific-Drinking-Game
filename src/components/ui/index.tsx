import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { Icon } from '../icons';
import { AVATAR_COLORS, avatarStyle, type AvatarColor } from './Avatar';
import { createPortal } from 'react-dom';
import { haptic } from '../../lib/haptics';
import { useSwipeDown } from '../../lib/gestures';
import { useModalDialog } from '../../lib/modal';

export function NavBar({
  title,
  left,
  right,
}: {
  title?: ReactNode;
  left?: ReactNode;
  right?: ReactNode;
}) {
  // Milchglas erst, wenn Inhalt unter die Leiste scrollt – wie unter iOS.
  const [edge, setEdge] = useState(false);
  useEffect(() => {
    const update = () => setEdge(window.scrollY > 2);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);
  return (
    <header className={`navbar${edge ? ' navbar--edge' : ''}`}>
      <div className="navbar__slot">{left}</div>
      <div className="navbar__title">{title}</div>
      <div className="navbar__slot navbar__slot--end">{right}</div>
    </header>
  );
}

export function Sheet({
  open,
  onClose,
  title,
  action,
  closeLabel,
  children,
}: {
  open: boolean;
  onClose: () => void;
  title?: ReactNode;
  /**
   * Ein Formular, das etwas anlegt: rechts oben steht dann die Aktion, links
   * „Abbrechen" – wie bei „Neuer Kontakt" in iOS. Ohne `action` schließt der
   * Knopf rechts nur.
   */
  action?: { label: string; onClick: () => void };
  /** Beschriftung des Schließen-Knopfs. Standard: „Abbrechen" mit Aktion, sonst „Fertig". */
  closeLabel?: string;
  children: ReactNode;
}) {
  const dialog = useRef<HTMLDivElement>(null);
  useModalDialog(dialog, open, onClose);
  const titleId = useId();

  // Ein Sheet ist ein Ebenenwechsel – der gehoert gespuert, egal ueber
  // welchen der Wege es zugeht (Knopf, Hintergrund, Escape, Wisch).
  const schliessen = () => {
    haptic('tap');
    onClose();
  };
  // Nach unten wegziehen wie unter iOS – der Fertig-Knopf sitzt oben rechts
  // und damit am weitesten vom Daumen weg.
  const backdrop = useRef<HTMLDivElement>(null);
  const swipeRef = useSwipeDown<HTMLDivElement>(schliessen, backdrop);
  const setDialog = useCallback((el: HTMLDivElement | null) => {
    dialog.current = el;
    swipeRef(el);
  }, [swipeRef]);

  if (!open) return null;
  // Portal ans <body>: die Screens haben durch ihre Einblend-Animation einen
  // eigenen Stacking-Context, sonst läge das Sheet unter der Tab-Leiste.
  return createPortal(
    <div className="sheet-backdrop" ref={backdrop} onClick={schliessen} role="presentation">
      <div
        ref={setDialog}
        className="sheet"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby={title ? titleId : undefined}
        tabIndex={-1}
      >
        <div className="sheet__header">
        <div className="sheet__grabber" />
        {action ? (
          <>
            <div className="row-between" style={{ marginBottom: 4 }}>
              <button className="btn btn--plain" onClick={schliessen}>
                {closeLabel ?? 'Abbrechen'}
              </button>
              <button
                className="btn btn--plain"
                style={{ fontWeight: 700 }}
                onClick={() => {
                  haptic('tap');
                  action.onClick();
                }}
              >
                {action.label}
              </button>
            </div>
            {title && (
              <div id={titleId} data-sheet-title tabIndex={-1} className="t-title2" style={{ marginBottom: 12 }}>
                {title}
              </div>
            )}
          </>
        ) : (
          title && (
            <div className="row-between" style={{ marginBottom: 12 }}>
              <div id={titleId} data-sheet-title tabIndex={-1} className="t-title2">{title}</div>
              <button className="btn btn--plain" onClick={schliessen}>
                {closeLabel ?? 'Fertig'}
              </button>
            </div>
          )
        )}
        </div>
        <div className="sheet__content">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (v: T) => void;
}) {
  return (
    <div className="segmented" role="group">
      {options.map((o) => (
        <button
          key={o.value}
          className="segmented__opt"
          aria-pressed={value === o.value}
          onClick={() => {
            haptic('select');
            onChange(o.value);
          }}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function Stepper({
  label = 'Wert',
  value,
  onChange,
  min,
  max,
  step = 1,
  unit,
}: {
  label?: string;
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}) {
  const set = (v: number) => {
    const next = Math.min(max, Math.max(min, v));
    if (next !== value) haptic('tap');
    onChange(next);
  };
  return (
    <div className="stepper">
      <button className="stepper__btn" onClick={() => set(value - step)} aria-label={`${label} verringern, aktuell ${value}${unit ? ` ${unit}` : ''}`}>
        <Icon name="minus" size={19} strokeWidth={2.2} />
      </button>
      <div className="stepper__value" role="spinbutton" tabIndex={0} aria-label={label}
        aria-valuenow={value} aria-valuemin={min} aria-valuemax={max}
        aria-valuetext={`${value}${unit ? ` ${unit}` : ''}`}
        onKeyDown={(event) => {
          if (event.key === 'ArrowUp' || event.key === 'ArrowDown') {
            event.preventDefault();
            set(value + (event.key === 'ArrowUp' ? step : -step));
          }
        }}>
        {value}
        {unit && <span className="stepper__unit">{unit}</span>}
      </div>
      <button className="stepper__btn" onClick={() => set(value + step)} aria-label={`${label} erhöhen, aktuell ${value}${unit ? ` ${unit}` : ''}`}>
        <Icon name="plus" size={19} strokeWidth={2.2} />
      </button>
    </div>
  );
}

/**
 * Stepper für einen optionalen Wert. Ohne Wert gibt es nur den
 * Angeben-Knopf, mit Wert den Stepper plus Entfernen – beides gleich
 * flach erreichbar. Was nicht angegeben ist, rechnet die App mit
 * Standardwerten; die Anzeige darf nie einen Wert zeigen, der nicht gilt.
 */
export function OptionalStepper({
  value,
  onChange,
  defaultValue,
  addLabel,
  removeLabel,
  ...stepper
}: {
  value: number | undefined;
  onChange: (v: number | undefined) => void;
  label?: string;
  defaultValue: number;
  addLabel: string;
  removeLabel: string;
  min: number;
  max: number;
  step?: number;
  unit?: string;
}) {
  if (value === undefined) {
    return (
      <button
        className="btn btn--plain"
        onClick={() => {
          haptic('select');
          onChange(defaultValue);
        }}
      >
        {addLabel}
      </button>
    );
  }
  return (
    <div className="stack-2">
      <Stepper value={value} onChange={onChange} {...stepper} />
      <button
        className="btn btn--plain"
        onClick={() => {
          haptic('tap');
          onChange(undefined);
        }}
      >
        {removeLabel}
      </button>
    </div>
  );
}

/**
 * Schieber mit Rasten.
 *
 * Ein Wertregler ohne Rueckmeldung fuehlt sich auf dem Handy nach nichts an –
 * man zieht an einer Zahl statt an einem Regler. Ein kurzer Impuls je Schritt
 * ist genau das, was iOS an seinen eigenen Reglern macht, und der Grund, warum
 * die sich „echt“ anfuehlen.
 *
 * Steht hier und nicht zweimal inline: Onboarding und Profil hatten denselben
 * Zielpegel-Regler als Kopie, mit denselben Grenzen und ohne Haptik.
 */
export function Slider({
  value,
  onChange,
  min,
  max,
  step = 1,
  label,
}: {
  value: number;
  onChange: (v: number) => void;
  min: number;
  max: number;
  step?: number;
  label?: string;
}) {
  return (
    <input
      className="slider"
      type="range"
      min={min}
      max={max}
      step={step}
      value={value}
      aria-label={label}
      onChange={(e) => {
        const next = Number(e.target.value);
        // Nur bei echter Aenderung: `change` feuert auch, wenn der Finger
        // innerhalb derselben Raste wandert.
        if (next !== value) haptic('tap');
        onChange(next);
      }}
    />
  );
}

const COLOR_LABEL: Record<AvatarColor, string> = {
  indigo: 'Indigo',
  purple: 'Violett',
  pink: 'Pink',
  red: 'Rot',
  orange: 'Orange',
  yellow: 'Gelb',
  green: 'Grün',
  mint: 'Mint',
  teal: 'Türkis',
  blue: 'Blau',
};

/** Ersetzt die Emoji-Auswahl: der Avatar ist ein Monogramm in Wunschfarbe. */
export function ColorPicker({
  value,
  onChange,
}: {
  value: AvatarColor;
  onChange: (v: AvatarColor) => void;
}) {
  return (
    <div className="scroll-x" role="group" aria-label="Avatarfarbe">
      {AVATAR_COLORS.map((c) => (
        <button
          key={c}
          className={`swatch pressable ${c === value ? 'swatch--on' : ''}`}
          style={avatarStyle(c)}
          onClick={() => {
            haptic('select');
            onChange(c);
          }}
          aria-label={COLOR_LABEL[c]}
          aria-pressed={c === value}
        >
          {c === value && <Icon name="check" size={15} strokeWidth={2.4} />}
        </button>
      ))}
    </div>
  );
}

export function ListItem({
  icon,
  title,
  subtitle,
  right,
  onClick,
  active,
}: {
  icon?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  right?: ReactNode;
  onClick?: () => void;
  active?: boolean;
}) {
  const inner = (
    <>
      {icon && <span className="listicon">{icon}</span>}
      <span className="grow">
        <span className="t-headline" style={{ display: 'block' }}>
          {title}
        </span>
        {subtitle && <span className="t-caption">{subtitle}</span>}
      </span>
      {right ?? (onClick && <Icon name="chevronRight" size={17} className="list__chevron" />)}
    </>
  );
  if (!onClick) return <div className={`list__item ${active ? 'list__item--active' : ''}`}>{inner}</div>;
  return (
    <button
      className={`list__item ${active ? 'list__item--active' : ''}`}
      onClick={() => {
        haptic('tap');
        onClick();
      }}
    >
      {inner}
    </button>
  );
}

export function Toggle({
  disabled,
  checked,
  onChange,
  label,
  describedBy,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label?: string;
  /** Id eines erklaerenden Textes. Ohne ihn liest ein Screenreader nur
   *  „Schalter, ein" vor und die Einschraenkung darunter faellt weg. */
  describedBy?: string;
  disabled?: boolean;
}) {
  return (
    <button
      role="switch"
      disabled={disabled}
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      className={`toggle ${checked ? 'toggle--on' : ''}`}
      onClick={() => {
        haptic('select');
        onChange(!checked);
      }}
    >
      <span className="toggle__knob" />
    </button>
  );
}
