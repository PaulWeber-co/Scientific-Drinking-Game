import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AvatarPicker } from './AvatarPicker';

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn() }));

const FOTO = 'data:image/jpeg;base64,AAAA';
const picker = (photo: string | undefined) => {
  const onPhoto = vi.fn();
  const onColor = vi.fn();
  render(<AvatarPicker name="Anna" color="blue" photo={photo} onColor={onColor} onPhoto={onPhoto} />);
  return { onPhoto, onColor };
};

describe('Profilbild', () => {
  it('fragt ohne Bild nach der Farbe', () => {
    const { onColor } = picker(undefined);
    const farben = screen.getByRole('group', { name: 'Avatarfarbe' });
    expect(farben).toBeInTheDocument();
    fireEvent.click(farben.querySelectorAll('button')[1]);
    expect(onColor).toHaveBeenCalled();
    expect(screen.getByText('Ohne Bild sieht die Runde deine Initialen in deiner Farbe.')).toBeInTheDocument();
  });

  it('fragt mit Bild nicht mehr nach der Farbe', () => {
    picker(FOTO);
    expect(screen.queryByRole('group', { name: 'Avatarfarbe' })).toBeNull();
    expect(screen.getByRole('img', { name: 'Dein Profilbild' })).toHaveAttribute('src', FOTO);
  });

  it('sagt ohne Schalter, wer das Bild sieht', () => {
    picker(FOTO);
    expect(screen.queryByRole('switch')).toBeNull();
    expect(screen.getByText(/Alle in deiner Runde sehen dein Bild als kleine Kopie/)).toBeInTheDocument();
  });

  it('entfernt das Bild und bietet danach wieder die Farbe an', () => {
    const { onPhoto } = picker(FOTO);
    fireEvent.click(screen.getByRole('button', { name: 'Entfernen' }));
    expect(onPhoto).toHaveBeenCalledWith(undefined);
  });
});
