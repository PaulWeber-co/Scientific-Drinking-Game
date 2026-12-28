import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import type { AlbumSource } from './AlbumImage';
import { FilmReveal, LightTable, REVEAL_MS } from './film';
import { NightLine } from './NightLine';
import type { SharedPhoto } from './server';
import { useAlbums } from '../../store/albums';
import { SharedAlbumScreen } from './SharedAlbumScreen';

vi.mock('../../lib/haptics', () => ({ haptic: vi.fn(), setHapticsEnabled: vi.fn() }));

const blob = () => Promise.resolve(new Blob(['x'], { type: 'image/jpeg' }));
const source: AlbumSource = { id: 'al_test', thumb: blob, full: blob };

function photo(i: number, by = 'Anna'): SharedPhoto {
  return { id: `ph_${String(i).padStart(16, '0')}`, at: 1_000 + i, developAt: 0, by, pid: `d_${by}`, q: 0.5 };
}

afterEach(() => {
  vi.useRealTimers();
});

describe('Über Nacht', () => {
  const nine = new Date('2026-12-20T09:00:00').getTime();
  const evening = new Date('2026-12-19T21:00:00').getTime();
  const wet = (i: number): SharedPhoto => ({ ...photo(i), at: evening + i * 60_000, developAt: nine });

  it('sagt, wann das Album aufgeht, und zählt mit', () => {
    vi.useFakeTimers({ now: new Date('2026-12-19T23:00:00') });
    render(<NightLine photos={[wet(1), wet(2)]} opensAt={nine} nav={null} />);
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Morgen früh um neun');
    expect(screen.getByText('Eure 2 Bilder trocknen über Nacht. Noch 10:00 Stunden.')).toBeInTheDocument();
    // Das Handy lag über Nacht gesperrt auf dem Tisch.
    vi.setSystemTime(new Date('2026-12-20T08:30:00'));
    fireEvent(document, new Event('visibilitychange'));
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Heute früh um neun');
    expect(screen.getByText(/Noch 30 Minuten\./)).toBeInTheDocument();
    for (let i = 0; i < 4; i++) {
      act(() => {
        vi.advanceTimersByTime(20_000);
      });
    }
    expect(screen.getByText(/Noch 29 Minuten\./)).toBeInTheDocument();
  });

  it('hängt höchstens sechs Abzüge auf und zeigt kein echtes Bild', () => {
    const { container } = render(
      <NightLine photos={Array.from({ length: 27 }, (_, i) => wet(i))} opensAt={nine} nav={null} />,
    );
    expect(container.querySelectorAll('.haengt')).toHaveLength(6);
    expect(container.querySelector('img')).toBeNull();
  });
});

describe('Abrollen', () => {
  it('rollt erst los, wenn die Bilder da sind, und endet von selbst', async () => {
    vi.useFakeTimers();
    const onDone = vi.fn();
    const { container } = render(
      <FilmReveal source={source} photos={[photo(1), photo(2)]} total={2} people={1} dateLabel="Sa., 20.12." onDone={onDone} />,
    );
    expect(container.querySelector('.fintro')).not.toHaveClass('is-ready');
    await act(async () => {
      await vi.runOnlyPendingTimersAsync();
    });
    expect(container.querySelector('.fintro')).toHaveClass('is-ready');
    // Das erste Bild liegt unten auf dem Streifen – es kam zuerst heraus.
    expect([...container.querySelectorAll('.fbild__nr')].map((n) => n.textContent)).toEqual(['2', '1']);
    expect(onDone).not.toHaveBeenCalled();
    act(() => {
      vi.advanceTimersByTime(REVEAL_MS);
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('lässt sich mit einem Tippen überspringen', () => {
    const onDone = vi.fn();
    render(<FilmReveal source={source} photos={[photo(1)]} total={1} people={1} dateLabel="heute" onDone={onDone} />);
    fireEvent.click(screen.getByRole('dialog', { name: 'Euer Film wird abgerollt' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });
});

describe('Leuchttisch', () => {
  it('legt das angetippte Bild unter die Lupe und streicht es rot an', () => {
    const photos = [photo(1, 'Anna'), photo(2, 'Ben'), photo(3, 'Chris')];
    const onOpen = vi.fn();
    const { container } = render(<LightTable source={source} photos={photos} total={27} onOpen={onOpen} />);
    expect(screen.getByText('3 von 27, rot angestrichen')).toBeInTheDocument();
    expect(screen.getByRole('option', { name: /Bild 1: Anna/ })).toHaveAttribute('aria-selected', 'true');
    fireEvent.click(screen.getByRole('option', { name: /Bild 2: Ben/ }));
    expect(screen.getByRole('option', { name: /Bild 2: Ben/ })).toHaveAttribute('aria-selected', 'true');
    expect(container.querySelectorAll('.kstreifen .fettstift')).toHaveLength(1);
    fireEvent.click(screen.getByRole('button', { name: /Ben, .* groß öffnen/ }));
    expect(onOpen).toHaveBeenCalledWith(photos[1]);
  });

  it('bietet Nochmal abrollen nur an, wenn es etwas abzuspielen gibt', () => {
    const { rerender } = render(<LightTable source={source} photos={[photo(1)]} total={1} onOpen={vi.fn()} />);
    expect(screen.queryByRole('button', { name: 'Nochmal abrollen' })).toBeNull();
    const replay = vi.fn();
    rerender(<LightTable source={source} photos={[photo(1)]} total={1} onOpen={vi.fn()} onReplay={replay} />);
    fireEvent.click(screen.getByRole('button', { name: 'Nochmal abrollen' }));
    expect(replay).toHaveBeenCalled();
  });
});

describe('Beispielalbum', () => {
  const mount = (id: string) =>
    render(
      <MemoryRouter initialEntries={[`/album/geteilt/${id}`]}>
        <Routes>
          <Route path="/album/geteilt/:id" element={<SharedAlbumScreen />} />
        </Routes>
      </MemoryRouter>,
    );

  it('hängt vor dem Entwickeln auf der Leine statt Bilder zu zeigen', () => {
    mount('demo-labor');
    expect(screen.getByText(/Eure 27 Bilder trocknen über Nacht/)).toBeInTheDocument();
    expect(screen.queryByText('Alle Bilder')).toBeNull();
    expect(screen.getByRole('button', { name: 'Vorschau: Film jetzt entwickeln' })).toBeInTheDocument();
  });

  it('zeigt entwickelt Leuchttisch und Kontaktbögen je Person', () => {
    useAlbums.setState({ albums: [] });
    const { container } = mount('demo');
    expect(container.querySelector('.salbum__stand')).toHaveTextContent('Entwickelt');
    expect(screen.getByRole('heading', { name: 'Das Beste vom Abend' })).toBeInTheDocument();
    for (const name of ['Anna', 'Ben', 'Chris', 'Dana', 'Emre']) {
      expect(screen.getByRole('region', { name: `Bilder von ${name}` })).toBeInTheDocument();
    }
  });
});
