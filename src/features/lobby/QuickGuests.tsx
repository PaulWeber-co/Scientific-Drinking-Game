import { useRef, useState, type FormEvent } from 'react';
import { Sheet } from '../../components/ui';
import { Avatar } from '../../components/ui/Avatar';
import { Icon, type IconName } from '../../components/icons';
import { haptic } from '../../lib/haptics';
import { MIN_AGE_ALCOHOL } from '../../engine/constants';
import { plural } from '../../lib/format';
import type { GamePlayer } from '../../games/types';
import { useParty } from '../party/PartyContext';
import { GuestSheet } from './GuestSheet';
import { GUEST_DRINK, freeColor, guestMode, guestProfile, removeQuestion, splitNames, type GuestMode } from './guests';

const MODES: { value: GuestMode; label: string; icon: IconName }[] = [
  { value: 'alcohol', label: 'Mit Alkohol', icon: 'beerMug' },
  { value: 'dry', label: 'Alkoholfrei', icon: 'water' },
  { value: 'driver', label: 'Fährt', icon: 'steering' },
];

/**
 * Leute für „Ein Handy für alle" eintragen: Name, Enter, nächster Name.
 *
 * Vorher kam pro Person ein ganzes Formular mit Gewicht, Magen und
 * Zielpegel – bei sechs Leuten war die Stimmung weg, bevor es losging.
 * Hier reicht der Name; ob jemand Alkohol trinkt, ist ein Tipp daneben.
 * Genauere Werte gibt es über den Namen, wenn jemand sie will.
 */
export function QuickGuests({
  open,
  onClose,
  need = 0,
  onOwnDevices,
}: {
  open: boolean;
  onClose: () => void;
  /** So viele Leute braucht das gewählte Spiel mindestens. */
  need?: number;
  /** Ausweg für Runden, in denen jeder sein Handy dabeihat. */
  onOwnDevices?: () => void;
}) {
  const party = useParty();
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const guests = party.players.filter((p) => p.local);
  const missing = need - party.players.length;

  const add = (): boolean => {
    const names = splitNames(text);
    if (!names.length) return false;
    const taken = party.players.map((p) => p.color);
    for (const name of names) {
      const color = freeColor(taken);
      taken.push(color);
      party.addLocalPlayer({ name, color, profile: guestProfile(name, color), drinkId: GUEST_DRINK });
    }
    haptic('success');
    setText('');
    return true;
  };

  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (!add()) haptic('warn');
    // Die Tastatur bleibt offen: gleich kommt der nächste Name.
    input.current?.focus();
  };

  // Wer den letzten Namen tippt und direkt „Fertig" drückt, meint ihn auch so.
  const close = () => {
    add();
    onClose();
  };

  const setMode = (p: GamePlayer, mode: GuestMode) => {
    if (!p.local) return;
    haptic('select');
    const dry = mode !== 'alcohol';
    party.updateLocalPlayer(p.id, {
      profile: { ...p.local.profile, alcoholFree: dry, designatedDriver: mode === 'driver' },
      drinkId: dry ? 'soft' : p.local.drinkId === 'soft' ? GUEST_DRINK : p.local.drinkId,
    });
  };

  const remove = (p: GamePlayer) => {
    haptic('warn');
    // Nachfragen nur, wenn dabei etwas verloren geht.
    if (p.local?.log.length && !confirm(removeQuestion(p.name))) return;
    party.removeLocalPlayer(p.id);
  };

  return (
    <>
      <Sheet open={open && editing === null} onClose={close} title="Wer spielt mit?">
        <div className="stack">
          <form className="schnellgast" onSubmit={submit}>
            <input
              ref={input}
              className="input"
              aria-label="Name"
              placeholder={guests.length ? 'Nächster Name' : 'Name'}
              value={text}
              autoFocus
              autoCapitalize="words"
              autoComplete="off"
              enterKeyHint="next"
              maxLength={160}
              onChange={(e) => setText(e.target.value)}
            />
            <button className="btn btn--brand" type="submit" aria-label="Hinzufügen">
              <Icon name="plus" size={20} strokeWidth={2.2} />
            </button>
          </form>

          <p className="t-caption" role="status">
            {missing > 0
              ? `${party.players.length} ${plural(party.players.length, 'Person', 'Leute')} mit dir, es ${plural(missing, 'fehlt', 'fehlen')} noch ${missing}.`
              : guests.length
                ? `${party.players.length} Leute mit dir.`
                : 'Mehrere auf einmal gehen auch: Lisa, Tobi, Mia'}
          </p>

          {guests.length > 0 && (
            <>
              <div className="list">
                {guests.map((p) => {
                  const profile = p.local!.profile;
                  const minor = profile.age < MIN_AGE_ALCOHOL;
                  const mode = guestMode(profile);
                  return (
                    <div key={p.id} className="list__item schnellgast__zeile">
                      <button
                        type="button"
                        className="schnellgast__name pressable"
                        aria-label={`Werte von ${p.name} ändern`}
                        onClick={() => {
                          haptic('tap');
                          add();
                          setEditing(p.id);
                        }}
                      >
                        <Avatar name={p.name} color={p.color} size="sm" />
                        <span className="t-headline">{p.name}</span>
                      </button>
                      <div className="schnellgast__art" role="group" aria-label={`Wie spielt ${p.name}?`}>
                        {MODES.filter((m) => !minor || m.value !== 'alcohol').map((m) => (
                          <button
                            key={m.value}
                            type="button"
                            aria-label={`${p.name}: ${m.label}`}
                            aria-pressed={mode === m.value}
                            onClick={() => setMode(p, m.value)}
                          >
                            <Icon name={m.icon} size={19} />
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="schnellgast__weg"
                        aria-label={`${p.name} entfernen`}
                        onClick={() => remove(p)}
                      >
                        <Icon name="close" size={16} />
                      </button>
                    </div>
                  );
                })}
              </div>
              <p className="t-caption">
                Bier, Wasser oder Lenkrad: So spielt die Person mit. Unter {MIN_AGE_ALCOHOL} bitte
                alkoholfrei wählen. Für Gewicht und Getränk auf den Namen tippen, sonst rechnet die
                App mit vorsichtigen Standardwerten.
              </p>
            </>
          )}

          {onOwnDevices && (
            <button
              type="button"
              className="btn btn--plain btn--block"
              onClick={() => {
                haptic('tap');
                onClose();
                onOwnDevices();
              }}
            >
              Lieber jeder am eigenen Handy
            </button>
          )}
        </div>
      </Sheet>
      <GuestSheet edit={guests.find((p) => p.id === editing) ?? null} onClose={() => setEditing(null)} />
    </>
  );
}
