import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from '@testing-library/react';
import { render } from '../../test/render';
import { wortbombe } from './index';
import { PartyCtx, type PartyValue } from '../../features/party/PartyContext';
import type { GamePlayer } from '../types';

vi.mock('../../lib/haptics', () => ({
  haptic: vi.fn(),
  // Der Zünder schlägt nicht mehr gleich hart, sondern härter, je näher der
  // Knall kommt.
  hapticRamp: vi.fn(),
  setHapticsEnabled: vi.fn(),
}));
vi.mock('../../lib/sound', () => ({
  sound: vi.fn(),
  stopSounds: vi.fn(),
  setSoundEnabled: vi.fn(),
}));

const { haptic } = await import('../../lib/haptics');
const { sound, stopSounds } = await import('../../lib/sound');

const spieler: GamePlayer[] = [
  { id: 'p0', name: 'Paul', color: 'blue', online: true },
  { id: 'p1', name: 'Toni', color: 'pink', online: true },
  { id: 'p2', name: 'Mia', color: 'green', online: true },
];

type Zustand = ReturnType<typeof wortbombe.createState>;

function Spiel({
  state,
  me,
  online,
  isHost,
}: {
  state: Zustand;
  me: GamePlayer;
  online: boolean;
  isHost: boolean;
}) {
  const Game = wortbombe.Component;
  return (
    <PartyCtx.Provider value={{ me, players: spieler } as unknown as PartyValue}>
      <Game
        state={state}
        players={spieler}
        me={me}
        isHost={isHost}
        online={online}
        dispatch={() => {}}
        quit={() => {}}
      />
    </PartyCtx.Provider>
  );
}

const ticks = () => vi.mocked(sound).mock.calls.filter((c) => c[0] === 'tick').length;
const knalle = () => vi.mocked(sound).mock.calls.filter((c) => c[0] === 'boom').length;

beforeEach(() => {
  vi.mocked(haptic).mockClear();
  vi.mocked(sound).mockClear();
  vi.mocked(stopSounds).mockClear();
});

describe('Wortbombe: scharf machen', () => {
  it('lässt einen zweiten Start die laufende Zündschnur nicht zurücksetzen', () => {
    // Online steht der Knopf auf jedem Handy; zwei schnelle Taps kommen als
    // zwei Aktionen beim Host an. Der zweite darf nichts mehr ändern.
    const start = wortbombe.createState(spieler);
    const scharf = wortbombe.reduce(start, { type: 'start', by: 'p0', at: 1 }, spieler);
    expect(scharf.phase).toBe('running');
    const nochmal = wortbombe.reduce(scharf, { type: 'start', by: 'p1', at: 2 }, spieler);
    expect(nochmal).toBe(scharf);
  });
});

describe('Wortbombe: Weitergabe', () => {
  const running = (): Zustand => ({
    ...wortbombe.createState(spieler),
    phase: 'running',
    order: ['p0', 'p1', 'p2'],
    holderIndex: 1,
    armedAt: 1_000,
    explodesAt: 30_000,
  });

  it('lässt die Bombe unmittelbar vor dem Ablauf weiterreichen', () => {
    const state = wortbombe.reduce(running(), { type: 'pass', by: 'p1', at: 29_999 }, spieler);
    expect(state.phase).toBe('running');
    expect(state.order[state.holderIndex]).toBe('p2');
  });

  it.each([30_000, 30_100])('trifft bei einem Tap um %i den bisherigen Halter', (at) => {
    const state = wortbombe.reduce(running(), { type: 'pass', by: 'p1', at }, spieler);
    expect(state.phase).toBe('boom');
    expect(state.order[state.holderIndex]).toBe('p1');
    expect(state.losses).toEqual({ p1: 1 });
    // Der später eintreffende Timer darf dieselbe Explosion nicht doppelt zählen.
    expect(wortbombe.reduce(state, { type: 'boom', by: 'p0', at: 30_250 }, spieler)).toBe(state);
  });

  it('überspringt nach dem Verlassen einer früheren Person niemanden', () => {
    const remaining = spieler.filter((p) => p.id !== 'p0');
    const state = wortbombe.reduce(running(), { type: 'pass', by: 'p1', at: 20_000 }, remaining);
    expect(state.order).toEqual(['p1', 'p2']);
    expect(state.order[state.holderIndex]).toBe('p2');
  });
});

describe('Wortbombe: der Knall', () => {
  // Reihenfolge festnageln: `createState` mischt, sonst waere der „Nicht-Halter"
  // mal doch der Halter und der Lauf nur manchmal rot.
  const knallt = (): Zustand => ({
    ...wortbombe.createState(spieler),
    phase: 'boom',
    order: ['p0', 'p1', 'p2'],
    holderIndex: 0,
  });

  it('schlägt genau einmal zu, auch wenn derselbe Zustand erneut gerendert wird', () => {
    // Frueher stand hier `rerender(<div />)` - das ist ein Abbau, kein zweiter
    // Durchlauf, und die Zusicherung war trivial wahr.
    const state = knallt();
    const { rerender } = render(<Spiel state={state} me={spieler[0]} online={false} isHost />);
    rerender(<Spiel state={state} me={spieler[0]} online={false} isHost />);
    expect(knalle()).toBe(1);
  });

  it('erreicht als Vibration auch ein Gerät, das weder Halter noch Host ist', () => {
    // Vorher lief der Zuend-Timer fuer diese Person gar nicht: sie sah die
    // Explosion, spuerte und hoerte aber nichts.
    render(<Spiel state={knallt()} me={spieler[2]} online isHost={false} />);
    // 'boom' statt 'error': Der Schlag ist das Ereignis selbst, keine
    // Fehlermeldung – und er muss sich vom letzten Tick des Zünders absetzen.
    expect(haptic).toHaveBeenCalledWith('boom');
  });

  it('klingt online nur dort, wo auch der Zünder klang', () => {
    // Sechs versetzte Knalle sind kein Ereignis, sondern ein Steinschlag.
    render(<Spiel state={knallt()} me={spieler[2]} online isHost={false} />);
    expect(knalle()).toBe(0);
  });

  it('bricht laufende Klänge ab, wenn das Spiel verlassen wird', () => {
    const { unmount } = render(<Spiel state={knallt()} me={spieler[0]} online={false} isHost />);
    unmount();
    expect(stopSounds).toHaveBeenCalled();
  });
});

describe('Wortbombe: der Zünder', () => {
  beforeEach(() => vi.useFakeTimers());
  afterEach(() => vi.useRealTimers());

  const laeuft = (holderIndex: number): Zustand => ({
    ...wortbombe.createState(spieler),
    phase: 'running',
    order: ['p0', 'p1', 'p2'],
    holderIndex,
    // Beide Zeitpunkte gehoeren zusammen: der Takt kommt aus dem Verhaeltnis
    // von verstrichener zu gesamter Zuendzeit.
    armedAt: Date.now(),
    explodesAt: Date.now() + 30_000,
  });

  it('tickt und zieht dabei an', () => {
    render(<Spiel state={laeuft(0)} me={spieler[0]} online={false} isHost />);
    act(() => void vi.advanceTimersByTime(2_000));
    const frueh = ticks();
    vi.mocked(sound).mockClear();
    // Gleich langes Fenster kurz vor dem Knall: der Takt muss dichter sein.
    act(() => void vi.advanceTimersByTime(26_000));
    vi.mocked(sound).mockClear();
    act(() => void vi.advanceTimersByTime(2_000));
    expect(ticks()).toBeGreaterThan(frueh);
  });

  it('behält den Takt, wenn das Handy weitergegeben wird', () => {
    // Stuende `isHolder` in den Abhaengigkeiten, liefe der Effekt bei jeder
    // Weitergabe neu an: erst 900 ms Ruhe, dann wieder der Anfangstakt.
    const state = laeuft(0);
    const { rerender } = render(<Spiel state={state} me={spieler[0]} online={false} isHost />);
    act(() => void vi.advanceTimersByTime(20_000));
    vi.mocked(sound).mockClear();

    rerender(<Spiel state={{ ...state, holderIndex: 1 }} me={spieler[0]} online={false} isHost />);
    act(() => void vi.advanceTimersByTime(899));
    expect(ticks()).toBeGreaterThan(0);
  });
});

describe('Wortbombe: Kategorien-Stapel', () => {
  afterEach(async () => {
    const { useApp } = await import('../../store/app');
    const { useCustomCards } = await import('../../store/cards');
    useApp.setState({ spicy: {} });
    useCustomCards.setState({ byGame: {} });
  });

  it('zieht beim Scharfmachen die nächste Kategorie vom Stapel', () => {
    const start = wortbombe.createState(spieler);
    const scharf = wortbombe.reduce(start, { type: 'start', by: 'p0' }, spieler);
    expect(scharf.category).toBe(start.deck![0]);
    expect(scharf.deck).toHaveLength(start.deck!.length - 1);
  });

  it('enthält die Kategorien aus dem alten Kategorien-Spiel', async () => {
    const { CATEGORIES } = await import('./categories');
    const texte = CATEGORIES.map((c) => c.text);
    expect(texte).toContain('Eissorten');
    expect(new Set(texte).size).toBe(texte.length);
  });

  it('mischt eigene Kategorien ein und Spicy nur mit Schalter', async () => {
    const { useApp } = await import('../../store/app');
    const { useCustomCards } = await import('../../store/cards');
    const { CATEGORIES } = await import('./categories');
    useCustomCards.setState({ byGame: { wortbombe: [{ id: 'c_1', text: 'Biersorten', heat: 1 }] } });
    const ohne = wortbombe.createState(spieler);
    const alle = [ohne.category, ...ohne.deck!];
    expect(alle).toContain('Biersorten');
    const spicy = CATEGORIES.filter((c) => c.spicy).map((c) => c.text);
    expect(alle.some((t) => spicy.includes(t))).toBe(false);
    useApp.setState({ spicy: { wortbombe: true } });
    const mit = wortbombe.createState(spieler);
    expect([mit.category, ...mit.deck!].some((t) => spicy.includes(t))).toBe(true);
  });

  it('kommt mit Spielständen ohne Stapel aus älteren Versionen zurecht', () => {
    const alt = { ...wortbombe.createState(spieler), deck: undefined };
    const scharf = wortbombe.reduce(alt, { type: 'start', by: 'p0' }, spieler);
    expect(typeof scharf.category).toBe('string');
    expect(scharf.deck!.length).toBeGreaterThan(10);
  });
});
