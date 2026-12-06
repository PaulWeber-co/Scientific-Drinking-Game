import { useState } from 'react';
import { Segmented, Sheet, Toggle } from '../../components/ui';
import { haptic } from '../../lib/haptics';
import type { GameActionInput, GamePlayer } from '../types';
import { WaitingFor } from '../shared/pieces';
import { UnoCard } from './art';
import { goalFor, targetFor, type State } from './game';
import { COLOR_INFO, DECK_SIZE, HAND_SIZE, WILD } from './rules';

/**
 * Der Tisch wird eingerichtet: Ziel-Punkte, der Vergiss-Ruf.
 *
 * Ändern kann nur, wer die Lobby hält – sonst ziehen zwei Leute gleichzeitig
 * an denselben Schaltern. Alle sehen die Einstellungen live mit.
 *
 * Die Länge kommt aus der App-Einstellung (`gameLength`) und wird hier nur
 * gezeigt: Das Pair hat sie schon auf der Spielseite gesehen, dieselbe Zahl
 * steht in `state.options` – und die Partie endet daran.
 */
export function Setup({
  state,
  players,
  isHost,
  dispatch,
}: {
  state: State;
  players: GamePlayer[];
  isHost: boolean;
  dispatch: (a: GameActionInput) => void;
}) {
  const [regeln, setRegeln] = useState(false);
  const da = players.filter((p) => p.online !== false);
  const count = da.length || players.length;
  const host = players.find((p) => p.isHost);
  const enough = count >= 2;
  const goal = goalFor(state.options.length);

  const Ziele = [250, 500, 1000].map((t) => ({ value: String(t), label: `${t}` }));

  return (
    <div className="uno-setup stack-4">
      <div className="uno-hero" aria-hidden>
        {COLOR_INFO.map((info, i) => (
          <UnoCard
            key={info.name}
            id={i * 26 + 7}
            size={i === 1 ? 'xl' : 'lg'}
            className={`uno-hero__card uno-hero__card--${i}`}
          />
        ))}
      </div>
      <p className="t-sub t-center t-balance">
        Farbe oder Zahl, und wer als Erster keine Karte mehr hat, rechnet den anderen die Hände aus.
      </p>

      <section className="stack-3">
        <span className="t-upper">Partie</span>
        <div className={`uno-option ${isHost ? '' : 'uno-option--locked'}`}>
          <div className="grow">
            <div className="t-headline">Ziel-Punkte</div>
            <div className="t-caption" id="uno-rule-target">
              Wer die Punkte zuerst hat, gewinnt. Weniger Punkte: kürzere Partie.
            </div>
          </div>
          <div className="uno-option__control">
            {isHost ? (
              <Segmented<string>
                value={String(state.options.target)}
                onChange={(v) => dispatch({ type: 'rule', rule: 'target', value: Number(v) })}
                options={Ziele}
              />
            ) : (
              <span className="t-sub t-mono-num">{state.options.target}</span>
            )}
          </div>
        </div>
        <div className={`uno-option ${isHost ? '' : 'uno-option--locked'}`}>
          <div className="grow">
            <div className="t-headline">Vergiss-Ruf</div>
            <div className="t-caption" id="uno-rule-uno">
              Mit einer Karte bleibt kurz Zeit für „UNO!". Wer es versäumt, zieht zwei nach.
            </div>
          </div>
          <Toggle
            checked={state.options.unoStrafe}
            label="Vergiss-Ruf"
            describedBy="uno-rule-uno"
            onChange={(on) => isHost && dispatch({ type: 'rule', rule: 'unoStrafe', on })}
          />
        </div>
      </section>

      <section className="stack-3">
        <div className="row-between">
          <span className="t-upper">Die Karten</span>
          <button className="btn btn--plain btn--sm" onClick={() => setRegeln(true)}>
            Was gilt hier?
          </button>
        </div>
        <div className="uno-rules">
          <div className="uno-rule">
            <UnoCard id={10} size="sm" />
            <div>
              <div className="t-headline">Überspringen</div>
              <p className="t-sub">Die nächste Person darf nicht legen.</p>
            </div>
          </div>
          <div className="uno-rule">
            <UnoCard id={11} size="sm" />
            <div>
              <div className="t-headline">Richtungswechsel</div>
              <p className="t-sub">
                Dreht den Tisch. Bei zwei Personen überspringt er stattzu drehen.
              </p>
            </div>
          </div>
          <div className="uno-rule">
            <UnoCard id={12} size="sm" />
            <div>
              <div className="t-headline">+2</div>
              <p className="t-sub">Die nächste Person zieht zwei und setzt aus.</p>
            </div>
          </div>
          <div className="uno-rule">
            <UnoCard id={WILD} size="sm" />
            <div>
              <div className="t-headline">Wunschfarbe und +4</div>
              <p className="t-sub">
                Schwarz passt immer. +4 nur ohne Karte der laufenden Farbe auf der Hand.
              </p>
            </div>
          </div>
        </div>
      </section>

      <p className="t-caption t-center">
        {count} Leute · {HAND_SIZE} Karten pro Hand · {DECK_SIZE} Karten im Stapel
        {goal != null ? ` · höchstens ${goal} Hände` : ''} · ab{' '}
        {targetFor(state.options.length)} Punkten
      </p>

      {!enough && (
        <div className="notice notice--orange">
          UNO braucht mindestens zwei Leute in der Lobby.
        </div>
      )}

      {isHost ? (
        <button
          className="btn btn--brand btn--block btn--lg"
          disabled={!enough}
          onClick={() => {
            haptic('heavy');
            dispatch({ type: 'deal' });
          }}
        >
          Karten austeilen
        </button>
      ) : (
        <WaitingFor names={[host?.name ?? 'Host']} what="Richtet den Tisch ein" />
      )}

      <Sheet open={regeln} onClose={() => setRegeln(false)} title="Was hier gilt">
        <div className="stack-3">
          <p className="t-sub">
            Gelegt wird in der laufenden Farbe oder mit derselben Zahl. Schwarz passt immer, und auf
            eine +4 darf keine +2 gelegt werden – gestapelt wird nicht.
          </p>
          <p className="t-sub">
            Eine +4 ist nur legbar, wenn keine Karte der laufenden Farbe auf der Hand liegt. Wer
            trotzdem eine legt, wird von den anderen darauf hingewiesen.
          </p>
          <p className="t-sub">
            Punkte zählt die Runde gut: Die Restkarten aller anderen gehen auf das Konto der Person,
            die als Erste keine Karte mehr hat. Ziffern zählen ihren Wert, Sonderkarten 20, Schwarz
            50.
          </p>
        </div>
      </Sheet>
    </div>
  );
}