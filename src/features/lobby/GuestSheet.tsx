import { useRef, useState } from 'react';
import { MAX_TARGET_BAC, MIN_AGE_ALCOHOL, MIN_AGE_APP, MIN_TARGET_BAC } from '../../engine/constants';
import { findDrink } from '../../engine/drinks';
import type { Profile, Sex, StomachState } from '../../engine/types';
import { ColorPicker, OptionalStepper, Segmented, Sheet, Stepper } from '../../components/ui';
import { Avatar, type AvatarColor } from '../../components/ui/Avatar';
import { haptic } from '../../lib/haptics';
import { formatBac } from '../../lib/format';
import type { GamePlayer } from '../../games/types';
import { DrinkGrid } from '../drinks/DrinkGrid';
import { useParty } from '../party/PartyContext';
import { guestProfile, removeQuestion } from './guests';

/**
 * Alle Werte eines Gastes auf diesem Handy ändern.
 *
 * Angelegt wird ein Gast nur mit Namen (siehe `QuickGuests`). Hier steht,
 * was die Ansagen genauer macht – wer es weglässt, spielt trotzdem mit.
 */
export function GuestSheet({ edit, onClose }: { edit: GamePlayer | null; onClose: () => void }) {
  const submit = useRef<(() => void) | null>(null);
  // Der key sorgt dafür, dass die Felder zum richtigen Gast gehören, auch
  // wenn direkt danach ein anderer geöffnet wird.
  return (
    <Sheet
      open={edit !== null}
      onClose={onClose}
      title={edit ? `${edit.name} ändern` : ''}
      action={{ label: 'Fertig', onClick: () => submit.current?.() }}
    >
      {edit && <GuestForm key={edit.id} onDone={onClose} edit={edit} submitRef={submit} />}
    </Sheet>
  );
}

function GuestForm({
  onDone,
  edit,
  submitRef,
}: {
  onDone: () => void;
  edit: GamePlayer;
  /** Der Kopf des Sheets speichert: er ruft hierüber das Absenden auf. */
  submitRef: { current: (() => void) | null };
}) {
  const party = useParty();
  // Der Trink-Log des Gastes bleibt beim Bearbeiten unberührt.
  const alt = edit.local?.profile ?? guestProfile(edit.name, edit.color);
  const [name, setName] = useState(alt.name);
  const [color, setColor] = useState<AvatarColor>(alt.color);
  const [sex, setSex] = useState<Sex>(alt.sex);
  const [weight, setWeight] = useState(alt.weightKg);
  const [heightCm, setHeightCm] = useState<number | undefined>(alt.heightCm);
  const [age, setAge] = useState(alt.age);
  const [stomach, setStomach] = useState<StomachState>(alt.stomach);
  const [targetBac, setTargetBac] = useState(alt.targetBac);
  // Die Spielweise steuert die benoetigten Fragen; versteckte Eingaben
  // bleiben beim Wechsel erhalten, etwa beim Bearbeiten eines Gastes.
  const [alcoholFree, setAlcoholFree] = useState(alt.alcoholFree);
  const [driver, setDriver] = useState(alt.designatedDriver);
  const [drinkId, setDrinkId] = useState(() => {
    const own = edit.local?.drinkId;
    return own && own !== 'soft' ? own : 'beer-pils';
  });
  const effectiveDry = alcoholFree || driver || age < MIN_AGE_ALCOHOL;
  const mode = driver ? 'driver' : effectiveDry ? 'dry' : 'alcohol';
  const setMode = (next: string) => {
    setDriver(next === 'driver');
    setAlcoholFree(next !== 'alcohol');
  };

  const submit = () => {
    const profile: Profile = {
      name: name.trim() || 'Gast',
      color,
      sex,
      age,
      weightKg: weight,
      heightCm,
      stomach,
      targetBac,
      alcoholFree: effectiveDry,
      designatedDriver: driver,
    };
    const drink = effectiveDry ? 'soft' : drinkId;
    party.updateLocalPlayer(edit.id, { name: profile.name, color, profile, drinkId: drink });
    haptic('success');
    onDone();
  };
  submitRef.current = submit;

  const who = name.trim() || 'Der Gast';

  return (
    <div className="stack">
      <p className="t-sub t-balance">
        Änderungen gelten ab der nächsten Ansage. Was diese Person heute schon getrunken hat,
        bleibt erhalten. Alles bleibt auf diesem Gerät.
      </p>
      <input className="input" aria-label="Name" placeholder="Name" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="row" style={{ justifyContent: 'center' }}>
        <Avatar name={name || 'Gast'} color={color} size="lg" />
      </div>
      <ColorPicker value={color} onChange={setColor} />

      <div className="field" role="group" aria-label="Alter">
        <span className="field__label">Alter</span>
        <Stepper label="Alter" value={age} onChange={setAge} min={MIN_AGE_APP} max={99} unit="Jahre" />
      </div>
      <div className="field" role="group" aria-label="Spielweise">
        <span className="field__label">Wie spielt {name.trim() || 'die Person'} heute?</span>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            ...(age >= MIN_AGE_ALCOHOL ? [{ value: 'alcohol', label: 'Mit Alkohol' }] : []),
            { value: 'dry', label: 'Alkoholfrei' },
            { value: 'driver', label: 'Ich fahre' },
          ]}
        />
      </div>
      {effectiveDry ? (
        <div className="notice notice--neutral">{driver ? `${who} fährt heute und trinkt alkoholfrei mit.` : age < MIN_AGE_ALCOHOL ? `Unter ${MIN_AGE_ALCOHOL}: ${who} trinkt alkoholfrei mit.` : `${who} trinkt alkoholfrei mit.`}</div>
      ) : (
        <>
          <div className="list-header t-upper">Körperdaten</div>
          <Segmented<Sex> value={sex} onChange={setSex} options={[
            { value: 'male', label: 'Männlich' }, { value: 'female', label: 'Weiblich' }, { value: 'diverse', label: 'Divers' },
          ]} />
          <div className="field" role="group" aria-label="Gewicht">
            <span className="field__label">Gewicht</span>
            <Stepper label="Gewicht" value={weight} onChange={setWeight} min={35} max={200} unit="kg" />
          </div>
          <div className="field" role="group" aria-label="Körpergröße">
            <span className="field__label">Körpergröße (optional)</span>
            <OptionalStepper label="Körpergröße" value={heightCm} onChange={setHeightCm} defaultValue={175}
              addLabel="+ Körpergröße angeben (genauer)" removeLabel="Ohne Körpergröße rechnen"
              min={140} max={215} unit="cm" />
          </div>
          <div className="field">
            <span className="field__label">Magen</span>
            <Segmented<StomachState> value={stomach} onChange={setStomach} options={[
              { value: 'empty', label: 'Leer' }, { value: 'light', label: 'Snack' }, { value: 'full', label: 'Satt' },
            ]} />
          </div>
          <div className="field">
            <span className="field__label">Getränk: {findDrink(drinkId).name}</span>
            <DrinkGrid value={drinkId} onChange={setDrinkId} />
          </div>
          <div className="targetpick">
            <div className="t-upper">Zielpegel</div>
            <div className="targetpick__value t-mono-num">{formatBac(targetBac)}</div>
            <input
              className="slider"
              type="range"
              aria-label="Zielpegel"
              min={MIN_TARGET_BAC * 100}
              max={MAX_TARGET_BAC * 100}
              step={5}
              value={targetBac * 100}
              onChange={(e) => setTargetBac(Number(e.target.value) / 100)}
            />
          </div>
        </>
      )}
      <button
        className="btn btn--danger btn--block"
        onClick={() => {
          haptic('warn');
          if (!confirm(removeQuestion(edit.name))) return;
          party.removeLocalPlayer(edit.id);
          onDone();
        }}
      >
        Entfernen
      </button>
    </div>
  );
}
