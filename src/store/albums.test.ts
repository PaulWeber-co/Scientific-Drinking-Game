import { beforeEach, describe, expect, it } from 'vitest';
import { KEYLESS_TTL_MS, readable, useAlbums } from './albums';
import { shareFiles, useFilm, type PhotoShare } from './film';
import { usePlayer } from './player';

const DAY = 24 * 60 * 60 * 1000;

beforeEach(() => {
  useAlbums.setState({ device: null, albums: [] });
  useFilm.setState({ photos: [], pendingDeletes: [], mine: 0, rolls: 1, usedHigh: 0 });
});

describe('Gemeinsame Alben auf dem Gerät', () => {
  it('merkt sich ein Album nur einmal', () => {
    useAlbums.getState().note('al_aaaaaaaaaaaaaaaa', 'ABCD');
    useAlbums.getState().note('al_aaaaaaaaaaaaaaaa', 'ABCD');
    expect(useAlbums.getState().albums).toHaveLength(1);
    expect(useAlbums.getState().albums[0].key).toBeNull();
  });

  it('überschreibt ein vorhandenes Geräte-Schlüsselpaar nicht', () => {
    useAlbums.getState().setDevice({ priv: { kty: 'EC' }, pub: 'erst' });
    useAlbums.getState().setDevice({ priv: { kty: 'EC' }, pub: 'zweit' });
    expect(useAlbums.getState().device?.pub).toBe('erst');
  });

  it('vergisst abgelaufene Alben und solche, deren Schlüssel nie kam', () => {
    const now = Date.now();
    useAlbums.setState({
      albums: [
        { id: 'al_abgelaufen00000', key: 'k', code: 'A', joinedAt: now - 8 * DAY, expiresAt: now - 1 },
        { id: 'al_ohneschluessel0', key: null, code: 'B', joinedAt: now - KEYLESS_TTL_MS - 1 },
        { id: 'al_wartetnoch00000', key: null, code: 'C', joinedAt: now - 1000 },
        { id: 'al_laeuftnoch00000', key: 'k', code: 'D', joinedAt: now - DAY, expiresAt: now + DAY },
      ],
    });
    const gone = useAlbums.getState().prune(now);
    expect(gone.sort()).toEqual(['al_abgelaufen00000', 'al_ohneschluessel0']);
    expect(useAlbums.getState().albums.map((a) => a.id)).toEqual([
      'al_wartetnoch00000',
      'al_laeuftnoch00000',
    ]);
    expect(useAlbums.getState().albums.filter((a) => readable(a, now)).map((a) => a.id)).toEqual([
      'al_laeuftnoch00000',
    ]);
  });

  it('„Alles zurücksetzen" vergisst die Alben, behält aber das Schlüsselpaar', () => {
    useAlbums.getState().setDevice({ priv: { kty: 'EC' }, pub: 'pub' });
    useAlbums.getState().note('al_aaaaaaaaaaaaaaaa', 'ABCD');
    usePlayer.getState().resetAll();
    expect(useAlbums.getState().albums).toEqual([]);
    expect(useAlbums.getState().device?.pub).toBe('pub');
  });
});

describe('Bilder fürs gemeinsame Album im Film', () => {
  const share = (state: PhotoShare['state']): PhotoShare => ({
    album: 'al_aaaaaaaaaaaaaaaa',
    ph: 'ph_aaaaaaaaaaaaaaaa',
    token: 't'.repeat(32),
    state,
    q: 0.5,
  });

  it('legt Hilfsdateien neben das Bild', () => {
    expect(shareFiles('photo-1.jpg')).toEqual({ full: 'photo-1.s.jpg', thumb: 'photo-1.t.jpg' });
  });

  it('setzt den Status nur bei Bildern mit Album-Kopie', () => {
    useFilm.getState().addPhoto('a.jpg', 0, share('queued'));
    useFilm.getState().addPhoto('b.jpg', 0);
    const [a, b] = useFilm.getState().photos.slice().sort((x, y) => x.file.localeCompare(y.file));
    useFilm.getState().setShareState(a.id, 'up');
    useFilm.getState().setShareState(b.id, 'up');
    const after = useFilm.getState().photos;
    expect(after.find((p) => p.id === a.id)?.share?.state).toBe('up');
    expect(after.find((p) => p.id === b.id)?.share).toBeUndefined();
  });

  it('räumt beim Löschen auch Hilfsdateien weg, die noch nicht oben sind', () => {
    useFilm.getState().addPhoto('wartet.jpg', 0, share('queued'));
    useFilm.getState().addPhoto('oben.jpg', 0, share('up'));
    useFilm.getState().addPhoto('lokal.jpg', 0);
    useFilm.getState().clearAll();
    expect(useFilm.getState().pendingDeletes.sort()).toEqual(
      ['lokal.jpg', 'oben.jpg', 'wartet.jpg', 'wartet.s.jpg', 'wartet.t.jpg'].sort(),
    );
  });
});

describe('Umzug von Version 1', () => {
  it('vergisst die frühere Entwurfswahl, behält aber Alben und Schlüssel', async () => {
    localStorage.setItem(
      'sdg.albums',
      JSON.stringify({
        state: {
          device: { priv: { kty: 'EC' }, pub: 'pub' },
          albums: [{ id: 'al_aaaaaaaaaaaaaaaa', key: 'k', code: 'ABCD', joinedAt: 1 }],
          design: 'pinnwand',
        },
        version: 1,
      }),
    );
    await useAlbums.persist.rehydrate();
    const state = useAlbums.getState() as unknown as Record<string, unknown>;
    expect(state.design).toBeUndefined();
    expect(useAlbums.getState().albums[0].key).toBe('k');
    expect(useAlbums.getState().device?.pub).toBe('pub');
  });

  it('merkt sich, dass ein Film schon abgerollt wurde', () => {
    useAlbums.getState().note('al_bbbbbbbbbbbbbbbb', 'ABCD');
    useAlbums.getState().markRevealed('al_bbbbbbbbbbbbbbbb');
    expect(useAlbums.getState().albums[0].revealed).toBe(true);
  });
});
