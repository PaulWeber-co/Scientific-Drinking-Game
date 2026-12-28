import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { Router } from './Router';
import { usePlayer } from '../store/player';
import { useApp } from '../store/app';

const { joinOnline } = vi.hoisted(() => ({ joinOnline: vi.fn(async () => {}) }));
vi.mock('../features/party/PartyContext', () => ({
  useParty: () => ({ code: null, joinOnline }),
}));
vi.mock('./Layout', async () => {
  const { Outlet } = await import('react-router-dom');
  return { Layout: Outlet, FullLayout: Outlet };
});
vi.mock('../features/lobby/LobbyScreen', () => ({ LobbyScreen: () => <p>Einladungsrunde</p> }));
vi.mock('../lib/haptics', () => ({ haptic: vi.fn(), setHapticsEnabled: vi.fn() }));

beforeEach(() => {
  joinOnline.mockClear();
  usePlayer.setState({ profile: null, onboarded: false, log: [] });
});

it('bringt Eingeladene mit drei Angaben in die Runde', async () => {
  render(<MemoryRouter initialEntries={['/lobby?code=ab12&von=Paul']}><Router /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Paul lädt dich ein' })).toBeInTheDocument();
  const join = () => fireEvent.click(screen.getByRole('button', { name: 'Mitspielen' }));
  join();
  expect(screen.getByRole('alert')).toHaveTextContent('Es fehlt noch: dein Name, dein Alter, wie du mitspielst');
  fireEvent.change(screen.getByRole('textbox', { name: 'Spitzname' }), { target: { value: 'Lea' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ab 18' }));
  fireEvent.click(screen.getByRole('button', { name: 'Mit Alkohol' }));
  join();
  await waitFor(() => expect(joinOnline).toHaveBeenCalledWith('ab12'));
  expect(screen.getByText('Einladungsrunde')).toBeInTheDocument();
  // Unbekannter Körper heißt leichter Körper: lieber zu wenig angesagt.
  expect(usePlayer.getState()).toMatchObject({
    onboarded: true, bodyGuess: true, currentDrinkId: 'beer-pils',
    profile: { name: 'Lea', alcoholFree: false, weightKg: 55 },
  });
  expect(useApp.getState().disclaimerAccepted).toBe(true);
});

it('lässt unter 16 nicht hinein und unter 18 nur alkoholfrei', async () => {
  render(<MemoryRouter initialEntries={['/lobby?code=AB12']}><Router /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Du bist eingeladen' })).toBeInTheDocument();
  fireEvent.change(screen.getByRole('textbox', { name: 'Spitzname' }), { target: { value: 'Lea' } });
  fireEvent.click(screen.getByRole('button', { name: 'Ab 18' }));
  fireEvent.click(screen.getByRole('button', { name: 'Mit Alkohol' }));
  fireEvent.click(screen.getByRole('button', { name: 'Unter 16' }));
  expect(screen.getByRole('button', { name: 'Mitspielen' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: '16 bis 17' }));
  expect(screen.queryByRole('button', { name: 'Mit Alkohol' })).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Mitspielen' }));
  expect(usePlayer.getState().onboarded).toBe(false);
  fireEvent.click(screen.getByRole('button', { name: 'Alkoholfrei' }));
  fireEvent.click(screen.getByRole('button', { name: 'Mitspielen' }));
  await waitFor(() => expect(joinOnline).toHaveBeenCalled());
  expect(usePlayer.getState()).toMatchObject({ bodyGuess: false, currentDrinkId: 'soft', profile: { age: 16, alcoholFree: true } });
});

it('behält einen geteilten Lobby-Code auch über das vollständige Erst-Onboarding', async () => {
  render(<MemoryRouter initialEntries={['/lobby?code=AB12']}><Router /></MemoryRouter>);
  fireEvent.click(screen.getByRole('button', { name: 'Lieber gleich alles einstellen' }));
  fireEvent.click(screen.getByRole('button', { name: 'Verstanden' }));
  fireEvent.change(screen.getByPlaceholderText('Spitzname'), { target: { value: 'Lea' } });
  fireEvent.click(screen.getByRole('button', { name: 'Weiter' })); // Alter
  fireEvent.click(screen.getByRole('button', { name: 'Weiter' })); // Spielweise
  fireEvent.click(screen.getByRole('button', { name: /^Alkoholfrei/ }));
  fireEvent.click(screen.getByRole('button', { name: "Los geht's" }));
  await waitFor(() => expect(joinOnline).toHaveBeenCalledWith('AB12'));
  expect(screen.getByText('Einladungsrunde')).toBeInTheDocument();
});
