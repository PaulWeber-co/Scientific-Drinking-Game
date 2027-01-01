import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { App } from '../App';
import { GAME_LIST } from '../games/meta';
import { COLORS, DRIFT_ROUNDS, useNight } from '../store';

const players = ['Lena', 'Jonas', 'Mira', 'Tom'].map((name, i) => ({ id: `p${i}`, name, color: COLORS[i]! }));

beforeEach(() => {
  vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
  // Ohne Bewegung: Übergänge tauschen sofort, wie bei „Bewegung reduzieren".
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  useNight.setState({ players, pegel: 24, chosen: 24, adult: false, sound: false, facts: [], points: {}, seen: {}, played: [], photos: [], spot: 0, drift: null, round: null, screen: 'home' });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe('Pegel 2.0', () => {
  it('fragt beim ersten Start nur nach Namen', () => {
    useNight.setState({ players: [], screen: 'start' });
    render(<App />);
    fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Paul' } });
    fireEvent.click(screen.getByLabelText('Hinzufügen'));
    expect(useNight.getState().players.map((p) => p.name)).toEqual(['Paul']);
    expect(screen.queryByText(/Gewicht|Getränk|Promille/)).toBeNull();
  });

  it.each(GAME_LIST.map((g) => [g.name, g.id] as const))('%s startet aus der Erklärung heraus', (name, id) => {
    useNight.getState().open(id);
    render(<App />);
    expect(screen.getByRole('heading', { level: 1, name })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Los' }));
    expect(useNight.getState()).toMatchObject({ screen: 'play', round: { game: id } });
  });

  it('gibt den Regler auch der Tastatur und fragt vor Land unter nach dem Alter', () => {
    useNight.setState({ pegel: 78, chosen: 78 });
    render(<App />);
    fireEvent.keyDown(screen.getByRole('slider'), { key: 'PageUp' });
    expect(screen.getByRole('dialog').textContent).toContain('ab 18');
    expect(useNight.getState().pegel).toBe(79);
    fireEvent.click(screen.getByRole('button', { name: 'Ja, alle' }));
    expect(useNight.getState()).toMatchObject({ pegel: 80, adult: true });
  });

  it('merkt sich bei der Dunkelziffer nur die Zahl, nie die Stimmen', () => {
    vi.useFakeTimers();
    act(() => {
      useNight.getState().deal('dunkelziffer');
      useNight.getState().go('play');
    });
    render(<App />);
    fireEvent.click(screen.getByText('Geheim abstimmen'));
    for (const p of players) {
      fireEvent.click(screen.getByText(`Ich bin ${p.name}`));
      fireEvent.click(screen.getByRole('radio', { name: p.name === 'Mira' ? 'Ja' : 'Nein' }));
      fireEvent.click(screen.getByRole('radio', { name: '1' }));
      fireEvent.click(screen.getByText(/^Abgeben/));
    }
    for (let i = 0; i < 12; i++) act(() => void vi.advanceTimersByTime(1500));
    const { facts } = useNight.getState();
    expect(facts).toHaveLength(1);
    expect(facts[0]).toMatchObject({ kind: 'dark', of: 5 });
    expect([1, 2]).toContain((facts[0] as { yes: number }).yes);
    expect(JSON.stringify(useNight.getState().facts)).not.toMatch(/Mira|p2/);
    vi.useRealTimers();
  });

  it('endet beim Treibenlassen nach der letzten Runde im Protokoll', () => {
    const s = useNight.getState();
    s.startDrift();
    for (let i = 0; i < DRIFT_ROUNDS; i++) {
      useNight.getState().deal();
      useNight.getState().finishRound();
      if (i < DRIFT_ROUNDS - 1) useNight.getState().drifted();
    }
    expect(useNight.getState().drift).toBe(0);
    expect(new Set(useNight.getState().played).size).toBe(7);
  });
});
