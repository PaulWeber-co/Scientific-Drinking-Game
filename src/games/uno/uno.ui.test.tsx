import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { useState } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { PartyCtx, type PartyValue } from '../../features/party/PartyContext';
import { useApp } from '../../store/app';
import type { GameAction, GameActionInput, GamePlayer } from '../types';
import { uno } from './index';
import { legalCards, type State } from './game';
import { handCardName as cardName, kindOf } from './rules';

/**
 * UNO über die Oberfläche: Jeder Zug wird dort getippt, wo ihn eine Person
 * auch tippen würde – auf ihrem eigenen Gerät. Der Test wechselt dafür das
 * Gerät (`me`) zur Person, die dran ist; der Reducer läuft wie online beim
 * Host und der Zustand geht zwischendurch durch JSON.
 */

const NAMES = ['Anna', 'Ben', 'Cleo', 'Dana'];
const spieler = (n: number): GamePlayer[] =>
  Array.from({ length: n }, (_, i) => ({
    id: `p${i}`,
    name: NAMES[i],
    color: 'blue' as const,
    online: true,
    isHost: i === 0,
  }));

function seeded(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

interface Ctl {
  state: State;
  setMe: (id: string) => void;
}

/** Ein fertiger Tisch zum Spielen – für die Tests, die einen bestimmten Stand brauchen. */
function tisch(players: GamePlayer[], over: Partial<State> = {}): State {
  const base = uno.createState(players);
  const seats = base.seats.map((s) => s.id);
  return {
    ...base,
    phase: 'play',
    deck: [],
    discard: [0],
    color: 0,
    dir: 1,
    turn: seats[0],
    hands: Object.fromEntries(seats.map((id) => [id, []])),
    called: Object.fromEntries(seats.map((id) => [id, false])),
    grace: null,
    drew: null,
    round: 1,
    roundWinner: null,
    scores: Object.fromEntries(seats.map((id) => [id, 0])),
    log: [],
    auto: {},
    seq: 0,
    ...over,
  };
}

function mount(players: GamePlayer[], online = true, init?: (base: State) => State) {
  const ctl = {} as Ctl;
  function Harness() {
    const [state, setState] = useState(() => (init ? init(uno.createState(players)) : uno.createState(players)));
    const [meId, setMe] = useState('p0');
    ctl.state = state;
    ctl.setMe = setMe;
    const me = players.find((p) => p.id === meId)!;
    const dispatch = (a: GameActionInput) =>
      setState((s) => {
        const next = uno.reduce(s, { ...a, by: meId, at: 0 } as GameAction, players);
        // Wie über Firebase: der Zustand reist als JSON.
        return next === s ? s : JSON.parse(JSON.stringify(next));
      });
    const party = {
      me,
      players,
      mode: online ? 'online' : 'local',
      gameId: 'uno',
      logSipsFor: () => {},
      undoLastFor: () => {},
    } as unknown as PartyValue;
    const C = uno.Component;
    return (
      <MemoryRouter>
        <PartyCtx.Provider value={party}>
          <C
            state={state}
            players={players}
            me={me}
            isHost={meId === 'p0'}
            online={online}
            dispatch={dispatch}
            quit={() => {}}
          />
        </PartyCtx.Provider>
      </MemoryRouter>
    );
  }
  render(<Harness />);
  return ctl;
}

const als = (ctl: Ctl, id: string) => act(() => ctl.setMe(id));
const tippe = (el: Element) => act(() => fireEvent.click(el));

/** Eine Karte der eigenen Hand – der Name steht auf der Karte selbst. */
function handCard(name: string): HTMLElement {
  const hand = document.querySelector('.uno-hand') as HTMLElement;
  return within(hand).getAllByRole('button', { name })[0];
}

beforeEach(() => {
  vi.useFakeTimers();
  useApp.setState({ gameLength: 'mittel' });
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/**
 * Ein Zug für die Person am Zug – immer über die Knöpfe, nie über den
 * Reducer. Gibt zurück, ob weitergespielt wird.
 */
async function zug(ctl: Ctl, rng: () => number) {
  const s = ctl.state;
  const pick = <T,>(xs: T[]) => xs[Math.floor(rng() * xs.length)];
  switch (s.phase) {
    case 'setup': {
      await tippe(screen.getByRole('button', { name: 'Karten austeilen' }));
      return true;
    }
    case 'roundEnd': {
      await tippe(screen.getByRole('button', { name: /austeilen|Zum Finale/ }));
      return true;
    }
    case 'play':
    case 'drawn': {
      await als(ctl, s.turn);
      const legal = legalCards(s, s.turn);
      if (!legal.length) {
        // Nichts passt: ziehen, oder – wenn schon gezogen wurde – liegen lassen.
        if (s.phase === 'drawn') {
          await tippe(screen.getByRole('button', { name: 'Karte liegen lassen' }));
          return true;
        }
        await tippe(screen.getByRole('button', { name: 'Eine Karte ziehen' }));
        return true;
      }
      const card = pick(legal);
      await tippe(handCard(cardName(card)));
      if (isBlack(card)) {
        // Die Farbe wird erst angesagt – hier entscheidet der Zufall.
        const buttons = document.querySelectorAll<HTMLElement>('.uno-colorbtn');
        expect(buttons.length, 'Farbwahl').toBe(4);
        await tippe(buttons[Math.floor(rng() * 4)]);
      }
      return true;
    }
    default:
      return false;
  }
}

function isBlack(id: number): boolean {
  return kindOf(id) === 'schwarz' || kindOf(id) === 'plus4';
}

describe('UNO an der Oberfläche', () => {
  it('zeigt ohne Online-Lobby, dass eigene Handys nötig sind', () => {
    mount(spieler(3), false);
    expect(screen.getByText('Eigene Handys nötig')).toBeInTheDocument();
  });

  it('lässt nur den Host austeilen', async () => {
    const ctl = mount(spieler(3));
    expect(screen.getByRole('button', { name: 'Karten austeilen' })).toBeInTheDocument();
    await als(ctl, 'p1');
    expect(screen.queryByRole('button', { name: 'Karten austeilen' })).toBeNull();
    expect(screen.getByText('Richtet den Tisch ein')).toBeInTheDocument();
  });

  it('fragt bei einer schwarzen Karte die Farbe, bevor sie liegt', async () => {
    const ctl = mount(spieler(3), true, (base) =>
      tisch(spieler(3), {
        ...base,
        phase: 'play',
        discard: [0],
        color: 0,
        turn: 'p0',
        hands: { p0: [104, 1], p1: [2], p2: [3] },
      }),
    );
    await tippe(handCard('Wunschfarbe'));
    expect(document.querySelectorAll('.uno-colorbtn')).toHaveLength(4);
    expect(ctl.state.discard).toEqual([0]); // noch nicht gelegt
    await tippe(document.querySelectorAll<HTMLElement>('.uno-colorbtn')[2]);
    expect(ctl.state.discard).toHaveLength(2);
    expect(ctl.state.color).toBe(2);
  });

  it('bietet nur Karten an, die passen', async () => {
    const ctl = mount(spieler(3), true, (base) =>
      tisch(spieler(3), {
        ...base,
        phase: 'play',
        discard: [0], // Rot 0
        color: 0,
        turn: 'p0',
        hands: { p0: [27, 28], p1: [1], p2: [2] }, // Gelb 1 und Gelb 2 passen nicht
      }),
    );
    const hand = document.querySelector('.uno-hand') as HTMLElement;
    expect(hand).not.toBeNull();
    expect(within(hand).queryAllByRole('button')).toHaveLength(2);
    // Keine davon ist zum Legen freigegeben.
    expect(hand.querySelectorAll('.uno-hand__card--play')).toHaveLength(0);
    expect(ctl.state.phase).toBe('play');
    expect(screen.getByRole('button', { name: 'Eine Karte ziehen' })).toBeInTheDocument();
  });

  it('ruft UNO, wenn noch zwei Karten liegen', async () => {
    const ctl = mount(spieler(3), true, (base) =>
      tisch(spieler(3), {
        ...base,
        phase: 'play',
        discard: [0],
        color: 0,
        turn: 'p1',
        hands: { p0: [5], p1: [27, 28], p2: [2] },
      }),
    );
    expect(screen.queryByRole('button', { name: 'UNO rufen!' })).toBeNull();
    await als(ctl, 'p1');
    await tippe(screen.getByRole('button', { name: 'UNO rufen!' }));
    expect(ctl.state.called.p1).toBe(true);
    expect(screen.queryByRole('button', { name: 'UNO rufen!' })).toBeNull();
  });

  it('spielt mehrere ganze Partien bis zum Finale', async () => {
    for (const seed of [11, 23, 47]) {
      cleanup();
      vi.spyOn(Math, 'random').mockImplementation(seeded(seed));
      const ctl = mount(spieler(4));
      let zuege = 0;
      while (ctl.state.phase !== 'over' && zuege++ < 3000) {
        const weiter = await zug(ctl, seeded(zuege + seed));
        if (!weiter) break;
      }
      expect(ctl.state.phase, `Partie ${seed} hängt in ${ctl.state.phase}`).toBe('over');
    }
    expect(screen.getByRole('button', { name: /nochmal|Noch eine/ })).toBeInTheDocument();
  }, 60000);
});