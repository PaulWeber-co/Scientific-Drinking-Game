import { useId, useState } from 'react';
import { Link } from 'react-router-dom';
import { AGE_GATE_TEXT, ageGate } from '../../engine/age';
import { MIN_AGE_ALCOHOL, MIN_AGE_APP } from '../../engine/constants';
import type { Profile } from '../../engine/types';
import { Segmented } from '../../components/ui';
import { Avatar, colorFor } from '../../components/ui/Avatar';
import { haptic } from '../../lib/haptics';
import { defaultProfile } from '../../store/player';
import type { Invite } from '../lobby/invite';

type AgeBand = 'jung' | 'teen' | 'voll';
type Mode = 'alcohol' | 'dry' | 'driver';

/** Aus der Altersstufe wird eine Zahl, mit der der Rest der App rechnet. */
const AGE: Record<AgeBand, number> = { jung: MIN_AGE_APP - 1, teen: MIN_AGE_APP, voll: 25 };

/**
 * Der kurze Weg in eine Runde: Name, Alter, Spielweise – drin.
 *
 * Wer eingeladen wird, steht meist schon neben den anderen. Acht Schritte
 * Einrichtung hieß bisher, dass alle auf ihn warten. Der Rest kommt danach
 * in der Runde (`BodyCheck`); solange rechnet die App mit einem leichten
 * Körper, also eher zu wenig als zu viel.
 */
export function InviteStart({
  invite,
  onJoin,
  onFull,
}: {
  invite: Invite;
  onJoin: (profile: Profile, drinkId: string, bodyGuess: boolean) => void;
  /** Lieber gleich alles einstellen – der ausführliche Weg. */
  onFull: () => void;
}) {
  const uid = useId();
  const [name, setName] = useState('');
  const [age, setAge] = useState<AgeBand | ''>('');
  const [mode, setMode] = useState<Mode | ''>('');
  const [tried, setTried] = useState(false);

  const gate = age ? ageGate(AGE[age]) : null;
  // Unter 18 bleibt nur alkoholfrei; eine frühere Wahl gilt dann nicht mehr.
  const chosen: Mode | '' = gate === 'restricted' && mode === 'alcohol' ? '' : mode;
  const trimmed = name.trim();
  const open = [
    trimmed.length < 2 && 'dein Name',
    !age && 'dein Alter',
    gate !== 'blocked' && !chosen && 'wie du mitspielst',
  ].filter((x): x is string => !!x);

  const join = () => {
    if (open.length || gate === 'blocked' || !age || !chosen) {
      haptic('warn');
      setTried(true);
      return;
    }
    haptic('success');
    const dry = chosen !== 'alcohol';
    onJoin(
      {
        ...defaultProfile(),
        name: trimmed,
        color: colorFor(trimmed),
        age: AGE[age],
        alcoholFree: dry,
        designatedDriver: chosen === 'driver',
        ...(dry ? {} : { sex: 'female' as const, weightKg: 55 }),
      },
      dry ? 'soft' : 'beer-pils',
      !dry,
    );
  };

  return (
    <div className="screen screen--full onboarding einladung">
      <div className="onboarding__body stack-6">
        <div className="stack-2">
          <p className="einladung__code">
            Runde <strong>{invite.code}</strong>
          </p>
          <h1 className="t-large t-balance" tabIndex={-1}>
            {invite.from ? `${invite.from} lädt dich ein` : 'Du bist eingeladen'}
          </h1>
          <p className="t-sub t-balance">Drei Angaben, dann bist du drin.</p>
        </div>

        <div className="stack">
          <div className="einladung__name">
            <Avatar name={trimmed || '?'} color={colorFor(trimmed || 'x')} />
            <input
              id={`${uid}-name`}
              className="input grow"
              aria-label="Spitzname"
              placeholder="Dein Spitzname"
              maxLength={16}
              autoCapitalize="words"
              autoComplete="nickname"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <div className="field" role="group" aria-label="Wie alt bist du?">
            <span className="field__label">Wie alt bist du?</span>
            <Segmented<AgeBand | ''>
              value={age}
              onChange={setAge}
              options={[
                { value: 'jung', label: `Unter ${MIN_AGE_APP}` },
                { value: 'teen', label: `${MIN_AGE_APP} bis ${MIN_AGE_ALCOHOL - 1}` },
                { value: 'voll', label: `Ab ${MIN_AGE_ALCOHOL}` },
              ]}
            />
          </div>
          {gate && gate !== 'full' && (
            <div className={`notice notice--${gate === 'blocked' ? 'red' : 'orange'}`}>{AGE_GATE_TEXT[gate]}</div>
          )}

          {gate !== 'blocked' && (
            <div className="field" role="group" aria-label="Wie spielst du mit?">
              <span className="field__label">Wie spielst du mit?</span>
              <Segmented<Mode | ''>
                value={chosen}
                onChange={setMode}
                options={[
                  ...(gate === 'restricted' ? [] : [{ value: 'alcohol' as const, label: 'Mit Alkohol' }]),
                  { value: 'dry', label: 'Alkoholfrei' },
                  { value: 'driver', label: 'Ich fahre' },
                ]}
              />
            </div>
          )}
        </div>

        <p className="t-caption">
          Alle Berechnungen sind Schätzungen und ersetzen keine medizinische Beratung. Medikamente,
          Müdigkeit und Tagesform verändern die Wirkung erheblich. Fahre nie unter Alkoholeinfluss.
        </p>
      </div>

      <div className="onboarding__actions">
        <div className="legal-links t-caption">
          <Link to="/impressum">Impressum</Link>
          <span aria-hidden>·</span>
          <Link to="/datenschutz">Datenschutz</Link>
        </div>
        <button
          className="btn btn--plain"
          onClick={() => {
            haptic('tap');
            onFull();
          }}
        >
          Lieber gleich alles einstellen
        </button>
        <button className="btn btn--brand btn--block btn--lg" disabled={gate === 'blocked'} onClick={join}>
          Mitspielen
        </button>
        {tried && open.length > 0 && (
          <p className="t-caption t-center einladung__offen" role="alert">
            Es fehlt noch: {open.join(', ')}
          </p>
        )}
      </div>
    </div>
  );
}
