import { beforeEach, describe, expect, it, vi } from 'vitest';
import { bytesOf, fake, getAt, setAt } from '../../test/fakeDb';
import { useAlbums } from '../../store/albums';
import { shareFiles, useFilm, type Photo } from '../../store/film';
import { usePlayer } from '../../store/player';
import { newAlbumKey, open, openJson } from './crypto';
import { bindFor } from './ids';
import { flushUploads, loadImage, loadIndex, removeShared, resetAlbumCache, type PhotoMeta } from './server';

vi.mock('firebase/database', async () => (await import('../../test/fakeDb')).firebaseMock);
vi.mock('../../lib/firebase', async (original) => ({
  ...(await original<typeof import('../../lib/firebase')>()),
  getDb: () => ({}),
}));

const files = new Map<string, Uint8Array>();
vi.mock('../camera/photoStore', () => ({
  readPhotoBytes: async (name: string) => files.get(name) ?? null,
  deletePhotos: async (names: readonly string[]) => {
    for (const n of names) files.delete(n);
  },
}));

const AL = 'al_' + 'a'.repeat(16);
const PH = 'ph_' + '1'.repeat(16);
const TOKEN = 't'.repeat(32);
const KEY = newAlbumKey();
const VOLL = new Uint8Array(5000).map((_, i) => i % 256);
const VORSCHAU = new Uint8Array([9, 8, 7, 6]);

function wartendesBild(album = AL): Photo {
  const photo: Photo = {
    id: 'p_1',
    nightId: null,
    at: 1_000,
    developAt: 2_000,
    file: 'f_1.jpg',
    share: { album, ph: PH, token: TOKEN, state: 'queued', q: 0.7 },
  };
  const f = shareFiles(photo.file);
  files.set(f.full, VOLL);
  files.set(f.thumb, VORSCHAU);
  useFilm.setState({ photos: [photo] });
  return photo;
}

beforeEach(() => {
  fake.reset();
  files.clear();
  resetAlbumCache();
  localStorage.setItem('sdg.device-id', 'd_anna');
  useAlbums.setState({ albums: [{ id: AL, key: KEY, code: 'ABCDEF', joinedAt: Date.now() }], device: null });
  usePlayer.setState({ profile: { ...usePlayer.getState().profile!, name: 'Anna', color: 'pink' } as never });
  useFilm.setState({ photos: [] });
});

describe('Hochladen ins gemeinsame Album', () => {
  it('legt das Album an und lädt Verzeichnis, Vorschau und volles Bild verschlüsselt hoch', async () => {
    wartendesBild();
    await flushUploads();

    const meta = getAt(`albumMeta/${AL}`) as { expiresAt: number; kc: string };
    expect(meta.expiresAt - Date.now()).toBeGreaterThan(6.9 * 86_400_000);
    expect(await openJson(KEY, meta.kc, bindFor(AL, 'kc'))).toBe('pegel');

    const entry = getAt(`albums/${AL}/i/${PH}`) as { at: number; d: number; m: string };
    expect(entry.at).toBe(1_000);
    expect(entry.d).toBe(2_000);
    // Der Name steht nirgends im Klartext.
    expect(JSON.stringify(fake.root)).not.toContain('Anna');
    const m = await openJson<PhotoMeta>(KEY, entry.m, bindFor(AL, 'm', PH));
    expect(m).toMatchObject({ by: 'Anna', pid: 'd_anna', q: 0.7, c: 'pink' });

    expect([...await open(KEY, getAt(`albums/${AL}/t/${PH}`) as string, bindFor(AL, 't', PH))]).toEqual([...VORSCHAU]);
    expect([...await open(KEY, getAt(`albums/${AL}/f/${PH}`) as string, bindFor(AL, 'f', PH))]).toEqual([...VOLL]);
    expect(getAt(`albums/${AL}/o/${PH}`)).toBe(TOKEN);

    expect(useFilm.getState().photos[0].share?.state).toBe('up');
    expect(files.size).toBe(0);
    expect(useAlbums.getState().albums[0].expiresAt).toBe(meta.expiresAt);
  });

  it('wartet, solange der Schlüssel fehlt', async () => {
    useAlbums.setState({ albums: [{ id: AL, key: null, code: 'ABCDEF', joinedAt: Date.now() }] });
    wartendesBild();
    await flushUploads();
    expect(getAt(`albums/${AL}`)).toBeNull();
    expect(useFilm.getState().photos[0].share?.state).toBe('queued');
    expect(files.size).toBe(2);
  });

  it('bleibt ohne Netz in der Warteschlange', async () => {
    wartendesBild();
    fake.offline = true;
    await expect(flushUploads()).rejects.toThrow();
    expect(useFilm.getState().photos[0].share?.state).toBe('queued');
    expect(files.size).toBe(2);
  });

  it('gibt ein Bild auf, dessen Album vergessen ist, und räumt die Hilfsdateien weg', async () => {
    wartendesBild('al_' + 'z'.repeat(16));
    await flushUploads();
    expect(useFilm.getState().photos[0].share?.state).toBe('removed');
    expect(files.size).toBe(0);
  });

  it('nimmt eine Ablehnung als Erfolg, wenn das Bild schon oben ist', async () => {
    wartendesBild();
    setAt(`albums/${AL}/i/${PH}`, { at: 1, d: 1, m: 'x' });
    fake.denyIfExists = [`albums/${AL}/i/`];
    await flushUploads();
    expect(useFilm.getState().photos[0].share?.state).toBe('up');
  });

  it('nutzt ein schon angelegtes Album, statt es zu überschreiben', async () => {
    setAt(`albumMeta/${AL}`, { createdAt: 1, expiresAt: Date.now() + 1000, kc: 'fremd' });
    wartendesBild();
    await flushUploads();
    expect((getAt(`albumMeta/${AL}`) as { kc: string }).kc).toBe('fremd');
    expect(useFilm.getState().photos[0].share?.state).toBe('up');
  });
});

describe('Lesen und Zurücknehmen', () => {
  it('liest Verzeichnis und Bilder wieder aus und vergisst Unlesbares', async () => {
    wartendesBild();
    await flushUploads();
    setAt(`albums/${AL}/i/ph_${'9'.repeat(16)}`, { at: 5, d: 5, m: 'kaputt' });

    const index = await loadIndex({ id: AL, key: KEY });
    expect(index).toEqual([{ id: PH, at: 1_000, developAt: 2_000, by: 'Anna', pid: 'd_anna', q: 0.7, c: 'pink' }]);
    const voll = await loadImage({ id: AL, key: KEY }, PH, 'f');
    expect([...await bytesOf(voll)]).toEqual([...VOLL]);
  });

  it('nimmt ein eigenes Bild für alle heraus', async () => {
    wartendesBild();
    await flushUploads();
    await removeShared(useFilm.getState().photos[0]);
    expect(getAt(`albums/${AL}/i/${PH}`)).toBeNull();
    expect(getAt(`albums/${AL}/t/${PH}`)).toBeNull();
    expect(getAt(`albums/${AL}/f/${PH}`)).toBeNull();
    expect(getAt(`albums/${AL}/x/${PH}`)).toBe(TOKEN);
    expect(useFilm.getState().photos[0].share?.state).toBe('removed');
  });
});
