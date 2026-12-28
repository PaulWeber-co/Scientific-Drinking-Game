import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { useState } from 'react';
import { LobbyScreen } from './LobbyScreen';
import { guestProfile } from './guests';
import { PartyCtx, type PartyValue } from '../party/PartyContext';
import { defaultProfile, usePlayer } from '../../store/player';
import type { GamePlayer } from '../../games/types';
import type { Profile } from '../../engine/types';
import { findDrink, sipsPerServing } from '../../engine/drinks';
import { gamesForGroup, loadGame } from '../../games/registry';
import { makeDrinkEvent } from '../../engine/sips';
import { Router } from '../../app/Router';

const me: GamePlayer = { id: 'me', name: 'Paul', color: 'blue', online: true, isHost: true };

afterEach(() => vi.restoreAllMocks());

function party(patch: Partial<PartyValue> = {}): PartyValue {
  return {
    mode: 'local',
    code: null,
    status: 'lobby',
    connection: 'offline',
    error: null,
    notice: null,
    players: [me],
    me,
    isHost: true,
    gameId: null,
    gameState: null,
    startedBy: null,
    startedAt: 0,
    createOnline: vi.fn(),
    joinOnline: vi.fn(),
    startLocal: vi.fn(),
    leave: vi.fn(),
    removePlayer: vi.fn(),
    addLocalPlayer: vi.fn(),
    updateLocalPlayer: vi.fn(),
    removeLocalPlayer: vi.fn(),
    startGame: vi.fn(),
    endGame: vi.fn(),
    dispatch: vi.fn(),
    logSipsFor: vi.fn(),
    ...patch,
  } as PartyValue;
}

const anna: GamePlayer = {
  id: 'g1',
  name: 'Anna',
  color: 'pink',
  online: true,
  local: { profile: guestProfile('Anna', 'pink'), drinkId: 'beer-pils', log: [] },
};

/** Öffnet das ausführliche Formular eines Gastes. */
function openGuestSheet(guest: GamePlayer = anna) {
  const updateLocalPlayer = vi.fn();
  render(
    <MemoryRouter initialEntries={['/lobby']}>
      <PartyCtx.Provider value={party({ players: [me, guest], updateLocalPlayer })}>
        <LobbyScreen />
      </PartyCtx.Provider>
    </MemoryRouter>,
  );
  fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${guest.name}`) }));
  return updateLocalPlayer;
}

function submitted(updateLocalPlayer: ReturnType<typeof vi.fn>) {
  fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
  expect(updateLocalPlayer).toHaveBeenCalledTimes(1);
  return updateLocalPlayer.mock.calls[0][1] as { name: string; profile: Profile; drinkId: string };
}

/** Eine Runde, in der Eintragen, Ändern und Entfernen wirklich etwas tun. */
function LiveParty({ start = [me], children, patch }: { start?: GamePlayer[]; children: React.ReactNode; patch?: Partial<PartyValue> }) {
  const [players, setPlayers] = useState(start);
  const value = party({
    players,
    addLocalPlayer: (g) =>
      setPlayers((cur) => [
        ...cur,
        { id: `g${cur.length}`, name: g.name, color: g.color, online: true, local: { profile: g.profile, drinkId: g.drinkId, log: [] } },
      ]),
    updateLocalPlayer: (id, p) =>
      setPlayers((cur) =>
        cur.map((x) => (x.id === id && x.local ? { ...x, name: p.name ?? x.name, local: { ...x.local, ...p } } : x)),
      ),
    removeLocalPlayer: (id) => setPlayers((cur) => cur.filter((x) => x.id !== id)),
    ...patch,
  });
  seen = players;
  return <PartyCtx.Provider value={value}>{children}</PartyCtx.Provider>;
}
let seen: GamePlayer[] = [];

describe('Leute schnell eintragen', () => {
  beforeEach(() => {
    // Der Host hat auffällige Werte – nichts davon darf beim Gast landen.
    usePlayer.setState({
      profile: { ...defaultProfile(), name: 'Paul', age: 34, heightCm: 190, stomach: 'empty', targetBac: 0.6, alcoholFree: true },
      onboarded: true,
      bodyGuess: false,
    });
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <LiveParty>
          <LobbyScreen />
        </LiveParty>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Mitspieler hinzufügen' }));
  });
  const type = (text: string) => fireEvent.change(screen.getByRole('textbox', { name: 'Name' }), { target: { value: text } });
  const enter = () => fireEvent.click(screen.getByRole('button', { name: 'Hinzufügen' }));

  it('braucht nur einen Namen und erbt nichts vom Host', () => {
    type('Anna');
    enter();
    expect(seen[1].local).toMatchObject({
      drinkId: 'beer-pils',
      profile: {
        name: 'Anna', sex: 'female', age: 25, weightKg: 65, heightCm: undefined, stomach: 'light',
        targetBac: 0.4, alcoholFree: false, designatedDriver: false,
      },
    });
    // Feld leer und bereit für den nächsten Namen, das Fenster bleibt offen.
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveValue('');
    expect(screen.getByRole('textbox', { name: 'Name' })).toHaveFocus();
  });

  it('nimmt mehrere Namen auf einmal und gibt jedem eine eigene Farbe', () => {
    type('Lisa, Tobi,, Mia ');
    enter();
    expect(seen.map((p) => p.name)).toEqual(['Paul', 'Lisa', 'Tobi', 'Mia']);
    expect(new Set(seen.map((p) => p.color)).size).toBe(4);
  });

  it('nimmt den getippten Namen auch mit, wenn man direkt Fertig drückt', () => {
    type('Anna');
    fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
    expect(seen.map((p) => p.name)).toEqual(['Paul', 'Anna']);
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('legt ohne Namen niemanden an', () => {
    enter();
    fireEvent.click(screen.getByRole('button', { name: 'Fertig' }));
    expect(seen).toHaveLength(1);
  });

  it('stellt die Spielweise mit einem Tipp um und wieder zurück', () => {
    type('Anna');
    enter();
    fireEvent.click(screen.getByRole('button', { name: 'Anna: Fährt' }));
    expect(seen[1].local).toMatchObject({ drinkId: 'soft', profile: { alcoholFree: true, designatedDriver: true } });
    fireEvent.click(screen.getByRole('button', { name: 'Anna: Mit Alkohol' }));
    expect(seen[1].local).toMatchObject({ drinkId: 'beer-pils', profile: { alcoholFree: false, designatedDriver: false } });
  });

  it('entfernt ohne Rückfrage, solange nichts eingetragen ist', () => {
    const ask = vi.spyOn(window, 'confirm');
    type('Anna');
    enter();
    fireEvent.click(screen.getByRole('button', { name: 'Anna entfernen' }));
    expect(seen).toHaveLength(1);
    expect(ask).not.toHaveBeenCalled();
  });

  it('öffnet über den Namen die genauen Werte und kommt zur Liste zurück', () => {
    type('Anna');
    enter();
    fireEvent.click(screen.getByRole('button', { name: 'Werte von Anna ändern' }));
    const edit = screen.getByRole('dialog', { name: 'Anna ändern' });
    fireEvent.click(within(edit).getByRole('button', { name: /^Gewicht erhöhen/ }));
    fireEvent.click(within(edit).getByRole('button', { name: 'Fertig' }));
    expect(seen[1].local!.profile.weightKg).toBe(66);
    expect(screen.getByRole('dialog', { name: 'Wer spielt mit?' })).toBeInTheDocument();
  });
});

describe('Werte eines Gastes ändern', () => {
  beforeEach(() => {
    // Der Host hat auffällige Werte – nichts davon darf beim Gast landen.
    usePlayer.setState({
      profile: {
        ...defaultProfile(),
        name: 'Paul',
        age: 34,
        heightCm: 190,
        stomach: 'empty',
        targetBac: 0.6,
        alcoholFree: true,
      },
      onboarded: true,
    });
  });

  it('übernimmt Zielpegel, Magen und Körpergröße aus dem Formular', () => {
    const add = openGuestSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Leer' }));
    fireEvent.change(screen.getByLabelText('Zielpegel'), { target: { value: '55' } });
    fireEvent.click(screen.getByRole('button', { name: '+ Körpergröße angeben (genauer)' }));
    fireEvent.click(screen.getByRole('button', { name: /^Körpergröße erhöhen/ }));
    const { profile } = submitted(add);
    expect(profile.stomach).toBe('empty');
    expect(profile.targetBac).toBeCloseTo(0.55);
    expect(profile.heightCm).toBe(176);
  });

  it('lässt die Körpergröße wieder weg, wenn sie entfernt wird', () => {
    const add = openGuestSheet();
    fireEvent.click(screen.getByRole('button', { name: '+ Körpergröße angeben (genauer)' }));
    fireEvent.click(screen.getByRole('button', { name: 'Ohne Körpergröße rechnen' }));
    expect(submitted(add).profile.heightCm).toBeUndefined();
  });

  it('kann alkoholfrei mitspielen und bekommt dann kein alkoholisches Getränk', () => {
    const add = openGuestSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Alkoholfrei' }));
    expect(screen.queryByText(/^Getränk:/)).toBeNull();
    expect(screen.queryByRole('group', { name: 'Gewicht' })).toBeNull();
    expect(screen.queryByRole('slider', { name: 'Zielpegel' })).toBeNull();
    const { profile, drinkId } = submitted(add);
    expect(profile.alcoholFree).toBe(true);
    expect(profile.designatedDriver).toBe(false);
    expect(drinkId).toBe('soft');
  });

  it('fährt heute heißt auch alkoholfrei', () => {
    const add = openGuestSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Ich fahre' }));
    expect(screen.getByRole('button', { name: 'Ich fahre' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    const { profile } = submitted(add);
    expect(profile.designatedDriver).toBe(true);
    expect(profile.alcoholFree).toBe(true);
  });

  it('behält eingegebene Körperdaten beim Wechsel der Spielweise', () => {
    const add = openGuestSheet();
    fireEvent.click(screen.getByRole('button', { name: /^Gewicht erhöhen/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Ich fahre' }));
    expect(screen.queryByRole('group', { name: 'Gewicht' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Mit Alkohol' }));
    expect(submitted(add).profile.weightKg).toBe(66);
  });

  it('bietet unter 18 nur alkoholfreie Spielweisen und blendet Berechnungsfragen aus', () => {
    const add = openGuestSheet();
    const age = within(screen.getByRole('group', { name: 'Alter' }));
    for (let i = 0; i < 8; i++) fireEvent.click(age.getByRole('button', { name: /^Alter verringern/ }));
    expect(screen.queryByRole('button', { name: 'Mit Alkohol' })).toBeNull();
    expect(screen.queryByRole('group', { name: 'Gewicht' })).toBeNull();
    expect(screen.queryByRole('slider', { name: 'Zielpegel' })).toBeNull();
    const result = submitted(add);
    expect(result.profile.alcoholFree).toBe(true);
    expect(result.profile.age).toBe(17);
    expect(result.drinkId).toBe('soft');
  });

  it('wer wieder Mit Alkohol wählt, fährt auch nicht – die Auswahl zeigt, was gilt', () => {
    const add = openGuestSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Ich fahre' }));
    fireEvent.click(screen.getByRole('button', { name: 'Mit Alkohol' }));
    expect(screen.getByRole('button', { name: 'Ich fahre' })).toHaveAttribute(
      'aria-pressed',
      'false',
    );
    expect(screen.getByText(/^Getränk:/)).toBeInTheDocument();
    const { profile, drinkId } = submitted(add);
    expect(profile.designatedDriver).toBe(false);
    expect(profile.alcoholFree).toBe(false);
    expect(drinkId).toBe('beer-pils');
  });
});

describe('Wer mitspielt, steht einmal', () => {
  const mia: GamePlayer = {
    id: 'p1',
    name: 'Mia',
    color: 'pink',
    online: true,
    local: {
      profile: { ...defaultProfile(), name: 'Mia' },
      drinkId: 'wine-red',
      log: [makeDrinkEvent(findDrink('wine-red'), sipsPerServing(findDrink('wine-red')), 'glas')],
    },
  };

  beforeEach(() => {
    usePlayer.setState({ profile: { ...defaultProfile(), name: 'Paul' }, onboarded: true, log: [], customDrinks: [] });
  });

  it('zeigt die Gläser in der Spielerzeile statt in einem zweiten Tisch', () => {
    // Rückmeldung aus dem Test: „Das muss nicht zweimal stehen, wer mitspielt."
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <PartyCtx.Provider value={party({ players: [me, mia] })}>
          <LobbyScreen />
        </PartyCtx.Provider>
      </MemoryRouter>,
    );
    expect(screen.queryByText('Der Tisch')).toBeNull();
    expect(screen.getAllByText('Mia')).toHaveLength(1);
    expect(screen.getByText(/1 Glas · Rotwein/)).toBeTruthy();
  });

  it('öffnet über den Glas-Knopf das Eintragen für diese Person', () => {
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <PartyCtx.Provider value={party({ players: [me, mia] })}>
          <LobbyScreen />
        </PartyCtx.Provider>
      </MemoryRouter>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Getränk für Mia eintragen' }));
    expect(screen.getByRole('button', { name: 'Mia' })).toHaveAttribute('aria-pressed', 'true');
  });

  it('trägt über den Glas-Knopf je Zeile ein, ein Knopf unter der Liste fehlt', () => {
    // Rückmeldung: „Getränk eintragen" unter der Liste sah aus wie „Person hinzufügen".
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <PartyCtx.Provider value={party({ players: [me, mia] })}>
          <LobbyScreen />
        </PartyCtx.Provider>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: /^Getränk eintragen$/ })).toBeNull();
    expect(screen.getByRole('button', { name: 'Getränk für Paul eintragen' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Mitspieler hinzufügen' })).toBeTruthy();
  });

  it('öffnet das Bearbeiten antippbar über die Gastzeile und fragt vor dem Entfernen nach', () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const removeLocalPlayer = vi.fn();
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <PartyCtx.Provider value={party({ players: [me, mia], removeLocalPlayer })}>
          <LobbyScreen />
        </PartyCtx.Provider>
      </MemoryRouter>,
    );
    expect(screen.queryByRole('button', { name: 'Entfernen' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Mia/ }));
    const edit = screen.getByRole('dialog', { name: 'Mia ändern' });
    const remove = within(edit).getByRole('button', { name: 'Entfernen' });
    fireEvent.click(remove);
    expect(ask).toHaveBeenCalledExactlyOnceWith('Mia entfernen? Dabei gehen alle für Mia eingetragenen Getränke verloren.');
    expect(removeLocalPlayer).not.toHaveBeenCalled();
    expect(edit).toBeInTheDocument();
    fireEvent.click(remove);
    expect(removeLocalPlayer).toHaveBeenCalledWith('p1');
    expect(edit).not.toBeInTheDocument();
    ask.mockRestore();
  });
});

describe('Spieler in einer Online-Lobby entfernen', () => {
  const anna: GamePlayer = { id: 'p1', name: 'Anna', color: 'pink', online: true };

  beforeEach(() => {
    usePlayer.setState({ profile: { ...defaultProfile(), alcoholFree: true }, log: [] });
  });

  function lobby(value: PartyValue) {
    return (
      <MemoryRouter initialEntries={['/lobby']}>
        <PartyCtx.Provider value={value}>
          <LobbyScreen />
        </PartyCtx.Provider>
      </MemoryRouter>
    );
  }

  it('öffnet das Entfernen nur über eine fremde Zeile und wartet auf Bestätigung', () => {
    const ask = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    const value = party({ mode: 'online', code: 'ABC123', players: [me, anna] });
    render(lobby(value));
    fireEvent.click(screen.getByRole('button', { name: /^Paul \(du\)/ }));
    const log = screen.getByRole('dialog', { name: 'Getränk eintragen' });
    fireEvent.click(within(log).getByRole('button', { name: 'Abbrechen' }));

    const annaRow = screen.getByRole('button', { name: 'Anna' });
    annaRow.focus();
    fireEvent.click(annaRow);
    const removalDialog = () => screen.getByRole('dialog', { name: 'Anna' });
    const remove = () => within(removalDialog()).getByRole('button', { name: 'Aus der Runde nehmen' });
    fireEvent.click(remove());
    expect(ask).toHaveBeenCalledExactlyOnceWith('Anna aus der Runde nehmen? Mit dem Code kann Anna wieder beitreten.');
    expect(value.removePlayer).not.toHaveBeenCalled();
    fireEvent.click(within(removalDialog()).getByRole('button', { name: 'Fertig' }));
    expect(screen.queryByRole('dialog', { name: 'Anna' })).toBeNull();
    expect(annaRow).toHaveFocus();
    fireEvent.click(annaRow);
    fireEvent.click(remove());
    expect(value.removePlayer).toHaveBeenCalledExactlyOnceWith(anna.id);
    expect(screen.queryByRole('dialog', { name: 'Anna' })).toBeNull();
    ask.mockRestore();
  });

  it('zeigt Mitspielern keine antippbare fremde Spielerzeile', () => {
    render(lobby(party({ mode: 'online', code: 'ABC123', isHost: false, players: [me, anna] })));
    expect(screen.getByText('Anna')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Anna' })).toBeNull();
  });

  it('öffnet das Entfernen beim Wiederbeitritt erst nach einem neuen Tipp', () => {
    const value = party({ mode: 'online', code: 'ABC123', players: [me, anna] });
    const view = render(lobby(value));
    fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
    expect(screen.getByRole('dialog', { name: 'Anna' })).toBeInTheDocument();
    view.rerender(lobby({ ...value, players: [me] }));
    expect(screen.queryByRole('dialog', { name: 'Anna' })).toBeNull();
    view.rerender(lobby(value));
    expect(screen.queryByRole('dialog', { name: 'Anna' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
    expect(screen.getByRole('dialog', { name: 'Anna' })).toBeInTheDocument();
  });

  it('zeigt die Spieleinladung beim normalen Lobby-Aufruf und gibt die Spielerliste beim Verwalten frei', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
    usePlayer.setState({ onboarded: true });
    await loadGame('most-likely');
    const value = party({
      mode: 'online', code: 'ABC123', players: [me, anna], gamePlayers: [me, anna],
      status: 'playing', gameId: 'most-likely', startedBy: anna.id, joinRound: vi.fn(),
      gameState: { phase: 'vote', prompt: 0, deck: [1], votes: {}, round: 1, goal: 6, tally: {} },
    });
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <PartyCtx.Provider value={value}><Router /></PartyCtx.Provider>
      </MemoryRouter>,
    );
    const invite = screen.getByRole('dialog', { name: 'Spieleinladung' });
    fireEvent.click(within(invite).getByRole('button', { name: 'Mitspielen' }));
    const prompt = 'Wer aus der Runde verpasst am ehesten den Flug?';
    expect(screen.getByText(prompt)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Mehr' }));
    fireEvent.click(screen.getByRole('menuitem', { name: 'Spieler verwalten' }));
    expect(screen.queryByRole('dialog', { name: 'Spieleinladung' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Anna' }));
    fireEvent.click(screen.getByRole('button', { name: 'Aus der Runde nehmen' }));
    expect(value.removePlayer).toHaveBeenCalledExactlyOnceWith(anna.id);
    fireEvent.click(screen.getByRole('button', { name: /Zurück zu/ }));
    expect(screen.getByRole('button', { name: 'Mehr' })).toBeInTheDocument();
    expect(screen.getByText(prompt)).toBeInTheDocument();
    expect(value.endGame).not.toHaveBeenCalled();
  });
});

describe('Gast-Formular: Abbrechen und Fertig', () => {
  it('Abbrechen ändert nichts', () => {
    const update = openGuestSheet();
    fireEvent.click(screen.getByRole('button', { name: 'Leer' }));
    fireEvent.click(screen.getByRole('button', { name: 'Abbrechen' }));
    expect(update).not.toHaveBeenCalled();
    expect(screen.queryByPlaceholderText('Name')).toBeNull();
  });

  it('Fertig speichert und schließt', () => {
    const update = openGuestSheet();
    expect(submitted(update).name).toBe('Anna');
    expect(screen.queryByPlaceholderText('Name')).toBeNull();
  });
});


function CurrentPath() {
  return <p>{useLocation().pathname}</p>;
}

describe('Spielweise und Spieleauswahl', () => {
  function mount(value = party()) {
    render(
      <MemoryRouter initialEntries={['/lobby']}>
        <PartyCtx.Provider value={value}>
          <Routes>
            <Route path="/lobby" element={<LobbyScreen />} />
            <Route path="/spiele/:id" element={<CurrentPath />} />
          </Routes>
        </PartyCtx.Provider>
      </MemoryRouter>,
    );
  }

  it('zeigt das geteilte Handy als aktiv und bietet Mitspieler nur einmal an', () => {
    const value = party();
    mount(value);
    // Der laufende Zustand ist kein Knopf, sondern als aktuell markiert.
    expect(screen.queryByRole('button', { name: /Ein Handy für alle/ })).toBeNull();
    const shared = screen.getByText('Ein Handy für alle').closest('.lobbychoice');
    expect(shared).toHaveAttribute('aria-current', 'true');
    fireEvent.click(shared!);
    expect(value.createOnline).not.toHaveBeenCalled();
    expect(screen.getAllByRole('button', { name: 'Mitspieler hinzufügen' })).toHaveLength(1);
    expect(screen.queryByText(/Für diese Gruppengröße/)).toBeNull();
    expect(screen.queryByRole('button', { name: /Zurück zu/ })).toBeNull();
  });

  it('erstellt mit eigenen Handys eine Lobby und zeigt den Wartezustand', async () => {
    let finish!: (code: string) => void;
    const createOnline = vi.fn(() => new Promise<string>((resolve) => { finish = resolve; }));
    mount(party({ createOnline }));
    fireEvent.click(screen.getByRole('button', { name: /Eigene Handys/ }));
    expect(createOnline).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: /Lobby wird erstellt …/ })).toBeDisabled();
    finish('ABC123');
    await waitFor(() => expect(screen.getByRole('button', { name: /Eigene Handys/ })).toBeEnabled());
  });

  it('zeigt Fehler beim Erstellen und gibt den Knopf wieder frei', async () => {
    mount(party({ createOnline: vi.fn().mockRejectedValue(new Error()), error: 'Keine Verbindung' }));
    fireEvent.click(screen.getByRole('button', { name: /Eigene Handys/ }));
    await waitFor(() => expect(screen.getByRole('button', { name: /Eigene Handys/ })).toBeEnabled());
    expect(screen.getByText('Keine Verbindung')).toBeInTheDocument();
  });

  it('öffnet das Beitreten über den Textknopf', () => {
    mount();
    fireEvent.click(screen.getByRole('button', { name: /^Mit Code beitreten/ }));
    expect(screen.getByPlaceholderText('CODE')).toBeInTheDocument();
  });

  it('zeigt einen Beitrittsfehler im offenen Sheet und behält den Code', async () => {
    let fail!: () => void;
    const joinOnline = vi.fn(() => new Promise<void>((_, reject) => { fail = () => reject(new Error()); }));
    mount(party({ joinOnline, error: 'Lobby nicht gefunden' }));
    fireEvent.click(screen.getByRole('button', { name: /^Mit Code beitreten/ }));
    fireEvent.change(screen.getByPlaceholderText('CODE'), { target: { value: 'abc123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Beitreten' }));
    expect(screen.getByRole('button', { name: 'Beitreten …' })).toBeDisabled();
    fireEvent.click(screen.getByRole('button', { name: 'Beitreten …' }));
    expect(joinOnline).toHaveBeenCalledTimes(1);
    fail();
    const sheet = await screen.findByRole('dialog');
    await waitFor(() => expect(within(sheet).getByRole('alert')).toHaveTextContent('Lobby nicht gefunden'));
    expect(screen.getByPlaceholderText('CODE')).toHaveValue('ABC123');
    expect(within(sheet).getByRole('button', { name: 'Beitreten' })).toBeEnabled();
  });

  it.each([
    [true, /übernimmt die Runde/],
    [false, /spielen ohne dich weiter/],
  ])('fragt vor dem Verlassen nach (Host: %s) und bleibt beim Abbrechen', (isHost, folge) => {
    const leave = vi.fn();
    const ask = vi.spyOn(window, 'confirm').mockReturnValue(false);
    mount(party({ mode: 'online', code: 'ABC123', isHost, leave, connection: 'online' }));
    fireEvent.click(screen.getByRole('button', { name: 'Verlassen' }));
    expect(ask).toHaveBeenCalledExactlyOnceWith(expect.stringMatching(folge));
    expect(leave).not.toHaveBeenCalled();
    ask.mockReturnValue(true);
    fireEvent.click(screen.getByRole('button', { name: 'Verlassen' }));
    expect(leave).toHaveBeenCalledTimes(1);
    ask.mockRestore();
  });

  it.each([
    ['ok', () => Promise.resolve(), /^Einladung kopiert$/],
    ['fehler', () => Promise.reject(new Error()), /Kopieren ging nicht.*#\/lobby\?code=ABC123&von=Paul/],
  ])('meldet das Kopieren der Einladung (%s)', async (_fall, writeText, meldung) => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(writeText) }, configurable: true });
    mount(party({ mode: 'online', code: 'ABC123', connection: 'online' }));
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Einladung teilen/ }));
    expect(await screen.findByRole('status')).toHaveTextContent(meldung);
  });

  it('lässt den Ersatzlink markieren, obwohl die App sonst nichts markieren lässt', async () => {
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: vi.fn(() => Promise.reject(new Error())) }, configurable: true });
    mount(party({ mode: 'online', code: 'ABC123', connection: 'online' }));
    fireEvent.click(screen.getByRole('button', { name: /Einladung teilen/ }));
    const link = await screen.findByText(/#\/lobby\?code=ABC123&von=Paul$/, { selector: '.markierbar' });
    expect(link).toBeInTheDocument();
  });

  it('öffnet passende Spiele zur Ansicht ohne sie zu starten', () => {
    const value = party({ players: [me, { ...me, id: 'other', name: 'Anna' }] });
    mount(value);
    const card = document.querySelector('.gametile')!;
    const game = gamesForGroup(2, false)[0];
    fireEvent.click(card);
    expect(screen.getByText(`/spiele/${game.id}`)).toBeInTheDocument();
    expect(value.startGame).not.toHaveBeenCalled();
  });
});
