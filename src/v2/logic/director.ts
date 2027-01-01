import { GAME_LIST, type GameId } from '../games/meta';

/**
 * Die Regie fürs „Treiben lassen": nie dasselbe Spiel zweimal hintereinander,
 * am liebsten eins, das heute noch selten dran war.
 */
export function nextGame(
  players: number,
  played: readonly GameId[],
  choose: (list: GameId[]) => GameId,
): GameId {
  const possible = GAME_LIST.filter((g) => players >= g.min).map((g) => g.id);
  const last = played.at(-1);
  const rest = possible.length > 1 ? possible.filter((id) => id !== last) : possible;
  const times = (id: GameId) => played.filter((p) => p === id).length;
  const fewest = Math.min(...rest.map(times));
  return choose(rest.filter((id) => times(id) === fewest));
}
