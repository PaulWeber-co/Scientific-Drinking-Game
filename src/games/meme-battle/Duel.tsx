import { useEffect } from 'react';
import { haptic } from '../../lib/haptics';
import type { GameActionInput, GamePlayer } from '../types';
import { currentAuthor, DUEL_MS, duelVoters, pickOf, type State } from './game';
import { Label, MemeImage, MemePrint } from './Meme';
import { TimerBar, TopicNote, tiltFor } from './parts';
import { ReactionBar, ReactionLayer } from './Reactions';
import { templateOf } from './templates';

/**
 * Abstimmen zu zweit: beide Memes untereinander, ein Tipp aufs bessere.
 *
 * Anonym wäre hier Theater – wer das andere gebaut hat, ist klar. Geheim
 * bleibt aber, was die andere Person wählt, bis beide fertig sind.
 */
export function DuelView({
  state,
  players,
  me,
  topic,
  dispatch,
}: {
  state: State;
  players: GamePlayer[];
  me: GamePlayer;
  topic: string | null;
  dispatch: (a: GameActionInput) => void;
}) {
  const mine = pickOf(state, me.id);
  const plays = state.order.includes(me.id);
  const other = players.find((p) => p.id !== me.id && state.order.includes(p.id));
  const waiting = duelVoters(state, players).some((id) => id !== me.id && pickOf(state, id) === null);
  const target = currentAuthor(state);

  useEffect(() => haptic('heavy'), [state.round]);

  return (
    <div className="md-vote md-duel stack-3">
      <div className="md-vote__head">
        <span className="t-upper">Welches ist besser?</span>
        {state.deadline !== null && (
          <TimerBar key={state.deadline} until={state.deadline} total={DUEL_MS} />
        )}
      </div>

      {topic && <TopicNote text={topic} />}

      <div className="md-vote__stage md-duel__paar" role="group" aria-label="Welches Meme ist besser?">
        {state.order.map((author, i) => {
          const meme = state.memes[author];
          const template = templateOf(meme?.t);
          const own = author === me.id;
          const name = own ? 'Dein Meme' : `Von ${players.find((p) => p.id === author)?.name ?? state.names[author] ?? 'gegenüber'}`;
          const on = mine === author;
          return (
            <button
              key={author}
              className={`md-duel__wahl pressable ${on ? 'md-duel__wahl--on' : ''}`}
              style={{ ['--i' as string]: i }}
              aria-pressed={on}
              aria-label={`${name}: ${meme?.x.filter(Boolean).join(' / ')}`}
              disabled={!plays}
              onClick={() => {
                haptic('success');
                dispatch({ type: 'pick', target: author });
              }}
            >
              <MemePrint
                className="md-print--develop"
                tilt={tiltFor(author + state.round, 1.5)}
                ar={template ? template.w / template.h : undefined}
                caption={name}
                badge={on ? <Label tone="mint" icon="flame">Besser</Label> : undefined}
                stamp={false}
              >
                {template && meme ? (
                  <MemeImage template={template} texts={meme.x} />
                ) : (
                  <div className="md-missing">{meme?.x.filter(Boolean).join(' / ')}</div>
                )}
              </MemePrint>
            </button>
          );
        })}
        <ReactionLayer key={`fx-${state.round}`} reactions={state.reactions} feel />
      </div>

      <p className="t-caption t-center" role="status">
        {!plays
          ? 'Die beiden machen das unter sich aus.'
          : mine === null
            ? 'Tippe auf das bessere. Seid ihr euch uneinig, bekommt keins Punkte.'
            : waiting
              ? `${other?.name ?? 'Die andere Person'} überlegt noch. Du kannst dich umentscheiden.`
              : 'Beide haben gewählt …'}
      </p>

      {target && <ReactionBar dispatch={dispatch} target={target} />}
    </div>
  );
}
