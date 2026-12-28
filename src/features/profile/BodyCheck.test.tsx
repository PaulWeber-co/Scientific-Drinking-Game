import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { defaultProfile, usePlayer } from '../../store/player';
import { BodyCheck } from './BodyCheck';

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn(), setHapticsEnabled: vi.fn() }));

beforeEach(() => {
  usePlayer.setState({ profile: { ...defaultProfile(), name: 'Lea', sex: 'female', weightKg: 55 }, currentDrinkId: 'beer-pils', bodyGuess: true });
});

it('trägt die übersprungenen Werte nach und verschwindet dann', () => {
  render(<BodyCheck />);
  fireEvent.click(screen.getByRole('button', { name: /Deine Werte fehlen noch/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Sichern' }));
  expect(screen.getByRole('alert')).toHaveTextContent('Das brauchen wir für die Rechnung.');
  expect(usePlayer.getState().bodyGuess).toBe(true);
  fireEvent.click(screen.getByRole('button', { name: 'Männlich' }));
  fireEvent.click(screen.getByRole('button', { name: /^Gewicht erhöhen/ }));
  fireEvent.click(screen.getByRole('button', { name: 'Rotwein' }));
  fireEvent.click(screen.getByRole('button', { name: 'Sichern' }));
  expect(usePlayer.getState()).toMatchObject({ bodyGuess: false, currentDrinkId: 'wine-red', profile: { sex: 'male', weightKg: 71 } });
  expect(screen.queryByText(/Deine Werte fehlen noch/)).toBeNull();
});

it('fragt nicht, wer alkoholfrei mitspielt oder schon alles angegeben hat', () => {
  usePlayer.getState().patchProfile({ alcoholFree: true });
  const { container, rerender } = render(<BodyCheck />);
  expect(container).toBeEmptyDOMElement();
  usePlayer.getState().patchProfile({ alcoholFree: false, weightKg: 80 });
  rerender(<BodyCheck />);
  expect(container).toBeEmptyDOMElement();
});
