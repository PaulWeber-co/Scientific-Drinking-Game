import { beforeEach, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { defaultProfile, usePlayer } from '../../store/player';
import { DriverCard } from './DriverCard';

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn(), setHapticsEnabled: vi.fn() }));

beforeEach(() => {
  usePlayer.setState({ profile: { ...defaultProfile(), name: 'Paul', designatedDriver: true, alcoholFree: true }, waterCount: 0, log: [] });
});

it('zählt Wasser vor und zurück, aber nie unter null', () => {
  render(<DriverCard />);
  expect(screen.getByText('0 Gläser heute')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Ein Glas weniger' })).toBeDisabled();
  fireEvent.click(screen.getByRole('button', { name: 'Ein Glas Wasser mehr' }));
  expect(screen.getByText('1 Glas heute')).toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: 'Ein Glas weniger' }));
  expect(usePlayer.getState().waterCount).toBe(0);
  usePlayer.getState().removeWater();
  expect(usePlayer.getState().waterCount).toBe(0);
});

it('erscheint nur, wenn man fährt', () => {
  usePlayer.setState({ profile: { ...defaultProfile(), name: 'Paul' } });
  const { container } = render(<DriverCard />);
  expect(container).toBeEmptyDOMElement();
});
