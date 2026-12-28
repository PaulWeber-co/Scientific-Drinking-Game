import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { GamePlayer } from '../../games/types';
import { useApp } from '../../store/app';
import { defaultProfile, usePlayer } from '../../store/player';
import { PartyCtx, type PartyValue } from '../party/PartyContext';
import { LobbyScreen } from '../lobby/LobbyScreen';
import { GAMES, visibleGames } from '../../games/registry';
import { GameDetail, GamesScreen } from './GamesScreen';

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn(), setHapticsEnabled: vi.fn() }));

function mount(
  count: number,
  path = '/spiele/top-ten',
  startGame = vi.fn().mockResolvedValue(true),
  options: Partial<PartyValue> = {},
) {
  const players: GamePlayer[] = Array.from({ length: count }, (_, i) => ({
    id: `p${i}`, name: `Person ${i}`, color: 'blue', online: true,
  }));
  const party = { mode: 'local', players, me: players[0], startGame, ...options } as unknown as PartyValue;
  render(
    <MemoryRouter initialEntries={[path]}>
      <PartyCtx.Provider value={party}>
        <Routes>
          <Route path="/spiele" element={<GamesScreen />} />
          <Route path="/spiele/:id" element={<GameDetail />} />
          <Route path="/lobby" element={<LobbyScreen />} />
          <Route path="/spiel" element={<p>Spiel gestartet</p>} />
        </Routes>
      </PartyCtx.Provider>
    </MemoryRouter>,
  );
  return startGame;
}

beforeEach(() => {
  usePlayer.setState({ profile: { ...defaultProfile(), name: 'Paul' }, log: [] });
  useApp.setState({ recentGames: [], gameLength: 'mittel', undercoverCount: 1, undercoverRules: useApp.getInitialState().undercoverRules });
});

describe('Spielergrenzen in der Spieleauswahl', () => {
  it('kennzeichnet Spiele, deren maximale Spielerzahl überschritten ist', () => {
    mount(11, '/spiele');
    const card = screen.getByRole('button', { name: /Top Ten/ });
    expect(card).toHaveClass('gametile--dim');
    expect(card).toHaveTextContent('Max. 10');
  });

  it('startet Top Ten mit elf Leuten nicht und führt zur Anpassung der Runde', () => {
    const startGame = mount(11);
    expect(screen.queryByRole('button', { name: "Los geht's" })).toBeNull();
    expect(screen.getByText(/Top Ten ist für höchstens 10 Leute/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Runde anpassen' }));
    expect(screen.getByRole('button', { name: 'Zurück zu Top Ten ›' })).toBeInTheDocument();
    expect(startGame).not.toHaveBeenCalled();
  });

  it('lässt ein Spiel an seiner oberen Grenze starten', async () => {
    const startGame = mount(10);
    fireEvent.click(screen.getByRole('button', { name: "Los geht's" }));
    expect(startGame).toHaveBeenCalledExactlyOnceWith('top-ten');
    expect(await screen.findByText('Spiel gestartet')).toBeInTheDocument();
  });
});


it.each(['Leute hinzufügen', '1 von 2 Spielern'])('trägt nach %s die Leute direkt auf der Spielseite ein', (label) => {
  const addLocalPlayer = vi.fn();
  const startGame = mount(1, '/spiele/kings-cup', undefined, { addLocalPlayer });
  fireEvent.click(screen.getByRole('button', { name: label }));
  expect(screen.getByRole('status')).toHaveTextContent('1 Person mit dir, es fehlt noch 1.');
  fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: 'Lisa' } });
  fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
  expect(addLocalPlayer).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ name: 'Lisa' }));
  expect(screen.getByRole('heading', { name: 'Ring of Fire' })).toBeInTheDocument();
  expect(startGame).not.toHaveBeenCalled();
});

it('führt vom Eintragen zur Lobby, wenn jeder sein eigenes Handy nimmt', () => {
  mount(1, '/spiele/kings-cup');
  fireEvent.click(screen.getByRole('button', { name: 'Leute hinzufügen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Lieber jeder am eigenen Handy' }));
  expect(screen.getByRole('button', { name: 'Zurück zu Ring of Fire ›' })).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('Ring of Fire braucht mindestens 2 Leute, es fehlt noch 1.');
});

describe('Spiele mit eigenen Handys', () => {
  it('legt die Lobby wirklich an und zeigt sie dann', async () => {
    let fertig!: () => void;
    const createOnline = vi.fn(() => new Promise<string>((r) => { fertig = () => r('ABC123'); }));
    mount(3, '/spiele/stichmagie', undefined, { createOnline });
    fireEvent.click(screen.getByRole('button', { name: 'Lobby starten und einladen' }));
    expect(createOnline).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Lobby wird erstellt …' })).toBeDisabled();
    fertig();
    expect(await screen.findByRole('button', { name: /zu Stichmagie/ })).toBeInTheDocument();
  });

  it('bleibt beim Spiel und nennt den Grund, wenn das Netz fehlt', async () => {
    const createOnline = vi.fn().mockRejectedValue(new Error());
    mount(3, '/spiele/stichmagie', undefined, { createOnline, error: 'Keine Verbindung.' });
    fireEvent.click(screen.getByRole('button', { name: 'Lobby starten und einladen' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Keine Verbindung. Versuch es nochmal.');
    expect(screen.getByRole('button', { name: 'Lobby starten und einladen' })).toBeEnabled();
  });
});

it('zeigt den Kurztext und öffnet die Regeln über den beschrifteten Knopf', () => {
  mount(2, '/spiele/kings-cup');
  expect(screen.getByText(GAMES.find((game) => game.id === 'kings-cup')!.tagline)).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Regeln' }));
  expect(screen.getByRole('dialog')).toBeInTheDocument();
});

it('zeigt die Anzahl der Spiele und ihre Personengrenzen', () => {
  mount(2, '/spiele');
  const sichtbar = visibleGames();
  const min = Math.min(...sichtbar.map((game) => game.minPlayers));
  const max = Math.max(...sichtbar.map((game) => game.maxPlayers));
  expect(screen.getByText(`${sichtbar.length} Spiele · ${min}–${max} Personen`)).toBeVisible();
});

it('zeigt ausgeblendete Spiele weder auf der Wand noch unter „Zuletzt gespielt"', () => {
  const versteckt = GAMES.filter((game) => game.hidden);
  useApp.setState({ recentGames: versteckt.map((game) => game.id) });
  mount(2, '/spiele');
  for (const game of versteckt) expect(screen.queryByText(game.name), game.id).toBeNull();
  for (const game of visibleGames())
    expect(screen.getAllByText(game.name).length, game.id).toBeGreaterThan(0);
});

describe('Suche auf der Wand', () => {
  const tippen = (text: string) =>
    fireEvent.change(screen.getByRole('searchbox', { name: 'Spiel suchen' }), { target: { value: text } });

  it('zeigt nur Spiele, deren Name den Suchtext enthält, ohne Abschnitte', () => {
    mount(2, '/spiele');
    tippen('  wer ');
    const erwartet = visibleGames().filter((g) => g.name.toLowerCase().includes('wer'));
    expect(erwartet.length).toBeGreaterThan(1);
    const kacheln = document.querySelectorAll('.gametile');
    expect(kacheln).toHaveLength(erwartet.length);
    for (const g of erwartet) expect(screen.getByRole('button', { name: new RegExp(g.name) })).toBeInTheDocument();
    expect(screen.getByText(`${erwartet.length} von ${visibleGames().length} Spielen`)).toBeInTheDocument();
    expect(document.querySelector('.wandteil')).toBeNull();
  });

  it('sagt, wenn nichts passt, und leert die Suche auf Wunsch', () => {
    mount(2, '/spiele');
    tippen('xyz');
    expect(screen.getByText('Kein Spiel zu „xyz"')).toBeInTheDocument();
    expect(document.querySelectorAll('.gametile')).toHaveLength(0);
    // Zwei Wege: das ✕ im Feld und der Knopf im Leerzustand. Hier der Knopf.
    const knoepfe = screen.getAllByRole('button', { name: 'Suche löschen' });
    expect(knoepfe).toHaveLength(2);
    fireEvent.click(knoepfe[1]);
    expect(screen.getByRole('searchbox', { name: 'Spiel suchen' })).toHaveValue('');
    expect(document.querySelectorAll('.wandteil').length).toBeGreaterThan(1);
  });
});

describe('Spielseite', () => {
  it('stellt Undercover im Sheet auf eins bis drei und zeigt die Wahl im Chip', () => {
    mount(4, '/spiele/undercover');
    fireEvent.click(screen.getByRole('button', { name: '1 Undercover' }));
    expect(screen.getByRole('dialog', { name: 'Undercover' })).toBeInTheDocument();
    const stepper = screen.getByRole('spinbutton', { name: 'Anzahl Undercover' });
    expect(stepper).toHaveAttribute('aria-valuemin', '1');
    expect(stepper).toHaveAttribute('aria-valuemax', '3');
    expect(screen.getByText('Ab 6 Leuten 2, ab 9 Leuten 3 – bei weniger zählt automatisch weniger.')).toBeVisible();
    for (let i = 0; i < 3; i++) {
      fireEvent.click(screen.getByRole('button', { name: /Anzahl Undercover erhöhen/ }));
    }
    expect(stepper).toHaveAttribute('aria-valuenow', '3');
    fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
    expect(screen.getByRole('button', { name: '1 Undercover' })).toBeInTheDocument();
    expect(useApp.getState().undercoverCount).toBe(3);
  });

  it('zeigt den Undercover-Chip nur auf der Undercover-Spielseite', () => {
    mount(4, '/spiele/kings-cup');
    expect(screen.queryByRole('button', { name: '1 Undercover' })).toBeNull();
  });

  it('zeigt Online-Gästen den Host-Hinweis und lässt sie nur mitspielen', () => {
    const startGame = vi.fn().mockResolvedValue(true);
    mount(6, '/spiele/undercover', startGame, {
      mode: 'online', isHost: false, status: 'playing', gameId: 'undercover',
    });
    expect(screen.getByText('Host legt die Anzahl fest')).toBeVisible();
    expect(screen.queryByRole('button', { name: '1 Undercover' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mitspielen' }));
    expect(screen.getByText('Spiel gestartet')).toBeVisible();
    expect(useApp.getState().recentGames).toContain('undercover');
    expect(startGame).not.toHaveBeenCalled();
  });

  it('lässt Online-Gäste keine Undercover-Partie starten', () => {
    const startGame = vi.fn().mockResolvedValue(true);
    mount(6, '/spiele/undercover', startGame, { mode: 'online', isHost: false, status: 'lobby' });
    expect(screen.queryByRole('button', { name: "Los geht's" })).toBeNull();
    expect(screen.getByRole('button', { name: 'Zur Lobby' })).toBeVisible();
    expect(startGame).not.toHaveBeenCalled();
  });

  it('nennt Dauer und Personen vor dem Start', () => {
    mount(2, '/spiele/kings-cup');
    const g = GAMES.find((game) => game.id === 'kings-cup')!;
    expect(screen.getByText(`${g.duration} · ${g.minPlayers}–${g.maxPlayers} Personen`)).toBeInTheDocument();
  });

  it('zeigt den Start an und nimmt keinen zweiten Tipp an', async () => {
    let fertig!: () => void;
    const startGame = vi.fn(() => new Promise<boolean>((r) => { fertig = () => r(true); }));
    mount(2, '/spiele/kings-cup', startGame);
    fireEvent.click(screen.getByRole('button', { name: "Los geht's" }));
    const knopf = screen.getByRole('button', { name: 'Spiel startet …' });
    expect(knopf).toBeDisabled();
    fireEvent.click(knopf);
    expect(startGame).toHaveBeenCalledTimes(1);
    fertig();
    expect(await screen.findByText('Spiel gestartet')).toBeInTheDocument();
    expect(useApp.getState().recentGames).toContain('kings-cup');
  });

  it('erklärt einen gescheiterten Start am Knopf und lässt es nochmal versuchen', async () => {
    const startGame = vi.fn().mockResolvedValueOnce(false).mockResolvedValueOnce(true);
    mount(2, '/spiele/kings-cup', startGame);
    fireEvent.click(screen.getByRole('button', { name: "Los geht's" }));
    expect(await screen.findByRole('alert')).toHaveTextContent(/ließ sich nicht starten/);
    expect(useApp.getState().recentGames).not.toContain('kings-cup');
    fireEvent.click(screen.getByRole('button', { name: 'Nochmal versuchen' }));
    await waitFor(() => expect(screen.getByText('Spiel gestartet')).toBeInTheDocument());
    expect(startGame).toHaveBeenCalledTimes(2);
  });
});

it('speichert fünf Schalter und sperrt die Restzahl bei verdeckter Anzahl oder Rolle', () => {
  useApp.setState({ undercoverCount: 3 });
  mount(6, '/spiele/undercover');
  fireEvent.click(screen.getByRole('button', { name: /Undercover$/ }));
  const toggle = (name: string) => screen.getByRole('switch', { name });
  const remaining = toggle('Restzahl zeigen');
  for (const name of ['Anzahl bekannt', 'Rolle beim Rauswurf']) {
    fireEvent.click(toggle(name));
    expect(remaining).toBeDisabled();
    expect(remaining).toHaveAttribute('aria-checked', 'false');
    fireEvent.click(toggle(name));
    expect(remaining).toBeEnabled();
    expect(remaining).toHaveAttribute('aria-checked', 'true');
  }
  for (const name of ['Hilfswort', 'Restzahl zeigen', 'Undercover kennen sich', 'Anzahl bekannt', 'Rolle beim Rauswurf']) {
    fireEvent.click(toggle(name));
  }
  expect(JSON.parse(localStorage.getItem('sdg.app')!).state.undercoverRules).toEqual({
    hint: false, countKnown: false, showRemaining: false, revealRole: false, knowEachOther: true,
  });
  fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
  expect(screen.getByRole('button', { name: 'bis zu 2' })).toHaveTextContent('•');
});

it('begrenzt den Chip auf die aktive Gruppe', () => {
  useApp.setState({ undercoverCount: 3 });
  mount(4, '/spiele/undercover');
  expect(screen.getByRole('button', { name: '1 Undercover' })).toBeInTheDocument();
});

it('zeigt bei geheimer Anzahl die wirksame Obergrenze im Chip', () => {
  useApp.setState({
    undercoverCount: 3,
    undercoverRules: { ...useApp.getState().undercoverRules, countKnown: false },
  });
  mount(6, '/spiele/undercover');
  expect(screen.getByRole('button', { name: 'bis zu 2' })).toHaveTextContent('•');
});

describe('Abschnitte der Spielewand', () => {
  it('zeigt keinen Abschnitt mit nur einem Spiel', () => {
    mount(4, '/spiele');
    const teile = Array.from(document.querySelectorAll('.wandteil'));
    expect(teile.length).toBeGreaterThan(2);
    for (const teil of teile) {
      const titel = teil.querySelector('.wandteil__titel')?.textContent;
      expect(teil.querySelectorAll('.gametile').length, titel ?? '').toBeGreaterThan(1);
    }
    // Jedes sichtbare Spiel steht trotzdem irgendwo.
    for (const g of visibleGames()) expect(screen.getByRole('button', { name: new RegExp(g.name) })).toBeInTheDocument();
  });
});
