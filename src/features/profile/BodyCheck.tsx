import { useState } from 'react';
import type { Sex, StomachState } from '../../engine/types';
import { Icon } from '../../components/icons';
import { Segmented, Sheet, Stepper } from '../../components/ui';
import { haptic } from '../../lib/haptics';
import { usePlayer } from '../../store/player';
import { DrinkGrid } from '../drinks/DrinkGrid';

/**
 * „Kurz zu dir" – was beim Beitritt über eine Einladung übersprungen wurde.
 *
 * Steht als Zeile in der Runde und auf der Pegel-Seite, bis die Werte da
 * sind. Kein Fenster, das von selbst aufspringt: Wer gerade reinkommt, will
 * erst sehen, wo er gelandet ist. Bis dahin rechnet die App vorsichtig.
 */
export function BodyCheck() {
  const show = usePlayer((s) => s.bodyGuess && !!s.profile && !s.profile.alcoholFree);
  const [open, setOpen] = useState(false);
  if (!show && !open) return null;
  return (
    <>
      {show && (
        <button
          className="notice notice--mint row koerpercheck"
          aria-haspopup="dialog"
          onClick={() => {
            haptic('tap');
            setOpen(true);
          }}
        >
          <span className="grow">
            <strong>Deine Werte fehlen noch.</strong> Bis dahin sind die Ansagen für dich vorsichtig
            gerechnet. Dauert zehn Sekunden.
          </span>
          <Icon name="chevronRight" size={17} />
        </button>
      )}
      <BodySheet open={open} onClose={() => setOpen(false)} />
    </>
  );
}

function BodySheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const patch = usePlayer((s) => s.patchProfile);
  const setDrink = usePlayer((s) => s.setDrink);
  const drink = usePlayer((s) => s.currentDrinkId);
  // Bewusst nicht vorausgewählt: eine geratene Angabe sähe aus wie eine echte.
  const [sex, setSex] = useState<Sex | null>(null);
  const [weightKg, setWeight] = useState(70);
  const [stomach, setStomach] = useState<StomachState>('light');
  const [drinkId, setDrinkId] = useState(drink);
  const [missing, setMissing] = useState(false);

  const save = () => {
    if (!sex) {
      haptic('warn');
      setMissing(true);
      return;
    }
    haptic('success');
    patch({ sex, weightKg, stomach });
    setDrink(drinkId);
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Kurz zu dir" action={{ label: 'Sichern', onClick: save }}>
      <div className="stack">
        <p className="t-sub">Bleibt auf deinem Handy. Die anderen sehen davon nichts.</p>
        <div className="field" role="group" aria-label="Geschlecht">
          <span className="field__label">Körper</span>
          <Segmented<Sex | ''>
            value={sex ?? ''}
            onChange={(v) => {
              setSex(v || null);
              setMissing(false);
            }}
            options={[
              { value: 'male', label: 'Männlich' },
              { value: 'female', label: 'Weiblich' },
              { value: 'diverse', label: 'Divers' },
            ]}
          />
          {missing && (
            <p className="t-caption koerpercheck__fehlt" role="alert">
              Das brauchen wir für die Rechnung.
            </p>
          )}
        </div>
        <div className="field" role="group" aria-label="Gewicht">
          <span className="field__label">Gewicht</span>
          <Stepper label="Gewicht" value={weightKg} onChange={setWeight} min={35} max={200} unit="kg" />
        </div>
        <div className="field" role="group" aria-label="Magen">
          <span className="field__label">Schon was gegessen?</span>
          <Segmented<StomachState>
            value={stomach}
            onChange={setStomach}
            options={[
              { value: 'empty', label: 'Leer' },
              { value: 'light', label: 'Snack' },
              { value: 'full', label: 'Satt' },
            ]}
          />
        </div>
        <div className="field" role="group" aria-label="Getränk">
          <span className="field__label">Was trinkst du?</span>
          <DrinkGrid value={drinkId} onChange={setDrinkId} />
        </div>
      </div>
    </Sheet>
  );
}
