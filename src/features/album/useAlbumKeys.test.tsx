import { beforeEach, describe, expect, it, vi } from 'vitest';
import { renderHook, waitFor } from '@testing-library/react';
import { fake, getAt, setAt } from '../../test/fakeDb';
import { useAlbums } from '../../store/albums';
import { newAlbumKey, newDeviceKeys, sealJson, unwrapAlbumKey, wrapAlbumKey, type DeviceKeys, type WrappedKey } from './crypto';
import { bindFor } from './ids';
import { createAlbum, receiveKey, useAlbumKeys, type AlbumLobbyInput } from './useAlbumKeys';

vi.mock('firebase/database', async () => (await import('../../test/fakeDb')).firebaseMock);
vi.mock('../../lib/firebase', async (original) => ({
  ...(await original<typeof import('../../lib/firebase')>()),
  getDb: () => ({}),
}));
vi.mock('../camera/photoStore', () => ({ readPhotoBytes: async () => null, deletePhotos: async () => {} }));

const CODE = 'ABCDEF';
const AL = 'al_' + 'b'.repeat(16);
let anna: DeviceKeys;
let ben: DeviceKeys;

function lobby(meta: Record<string, unknown> = {}) {
  setAt(`lobbies/${CODE}`, {
    meta: { code: CODE, host: 'd_anna', createdAt: 1, expiresAt: Date.now() + 3_600_000, ...meta },
    players: { d_anna: { id: 'd_anna', name: 'Anna' }, d_ben: { id: 'd_ben', name: 'Ben' } },
  });
}

beforeEach(async () => {
  fake.reset();
  anna ??= await newDeviceKeys();
  ben ??= await newDeviceKeys();
  useAlbums.setState({ albums: [], device: anna });
});

describe('Album anlegen', () => {
  it('trägt die Kennung in die Lobby ein, behält den Schlüssel und legt die Probe an', async () => {
    lobby();
    const id = await createAlbum(CODE, 'd_anna');
    expect(id).toMatch(/^al_[a-z0-9]{16}$/);
    expect(getAt(`lobbies/${CODE}/meta/album`)).toBe(id);
    const entry = useAlbums.getState().albums[0];
    expect(entry).toMatchObject({ id, code: CODE });
    expect(entry.key).toBeTruthy();
    expect(getAt(`albumMeta/${id}/kc`)).toEqual(expect.any(String));
    // Der Schlüssel selbst steht nirgends in der Datenbank.
    expect(JSON.stringify(fake.root)).not.toContain(entry.key!);
  });

  it('lässt ein schon angelegtes Album in Ruhe', async () => {
    lobby({ album: AL });
    const vorher = fake.writes.length;
    expect(await createAlbum(CODE, 'd_anna')).toBeNull();
    expect(getAt(`lobbies/${CODE}/meta/album`)).toBe(AL);
    expect(useAlbums.getState().albums).toEqual([]);
    expect(fake.writes.length).toBe(vorher);
  });

  it('legt nichts an, wenn das eigene Gerät nicht mehr in der Runde steht', async () => {
    lobby();
    setAt(`lobbies/${CODE}/players/d_anna`, null);
    expect(await createAlbum(CODE, 'd_anna')).toBeNull();
    expect(getAt(`lobbies/${CODE}/meta/album`)).toBeNull();
  });
});

describe('Schlüssel weitergeben', () => {
  const input = (over: Partial<AlbumLobbyInput> = {}): AlbumLobbyInput => ({
    active: true,
    code: CODE,
    myId: 'd_anna',
    isHost: true,
    albumId: AL,
    players: { d_anna: { pub: anna.pub }, d_ben: { pub: ben.pub } },
    keys: {},
    ...over,
  });

  it('gibt als Host jedem eine Kopie, die nur der Empfänger öffnen kann', async () => {
    lobby({ album: AL });
    const key = newAlbumKey();
    useAlbums.setState({ albums: [{ id: AL, key, code: CODE, joinedAt: Date.now() }] });
    renderHook(() => useAlbumKeys(input()));
    await waitFor(() => expect(getAt(`lobbies/${CODE}/keys/d_ben`)).not.toBeNull());
    const wrapped = getAt(`lobbies/${CODE}/keys/d_ben`) as WrappedKey;
    expect(await unwrapAlbumKey(wrapped, AL, ben)).toBe(key);
    await expect(unwrapAlbumKey(wrapped, AL, await newDeviceKeys())).rejects.toThrow();
    // Sich selbst gibt man nichts.
    expect(getAt(`lobbies/${CODE}/keys/d_anna`)).toBeNull();
  });

  it('wartet als Mitspieler erst ab, ob der Host es tut', async () => {
    lobby({ album: AL });
    useAlbums.setState({ albums: [{ id: AL, key: newAlbumKey(), code: CODE, joinedAt: Date.now() }] });
    renderHook(() => useAlbumKeys(input({ isHost: false })));
    await new Promise((r) => setTimeout(r, 300));
    expect(getAt(`lobbies/${CODE}/keys/d_ben`)).toBeNull();
  });

  it('zeigt den eigenen öffentlichen Schlüssel in der Lobby', async () => {
    lobby({ album: AL });
    renderHook(() => useAlbumKeys(input({ players: { d_anna: {}, d_ben: { pub: ben.pub } } })));
    await waitFor(() => expect(getAt(`lobbies/${CODE}/players/d_anna/pub`)).toBe(anna.pub));
  });

  it('packt die eigene Kopie aus, sobald sie da ist', async () => {
    lobby({ album: AL });
    const key = newAlbumKey();
    setAt(`albumMeta/${AL}`, { createdAt: 1, expiresAt: Date.now() + 5_000, kc: await sealJson(key, 'pegel', bindFor(AL, 'kc')) });
    const forAnna = await wrapAlbumKey(key, AL, ben, anna.pub);
    renderHook(() => useAlbumKeys(input({ isHost: false, keys: { d_anna: forAnna } })));
    await waitFor(() => expect(useAlbums.getState().albums.find((a) => a.id === AL)?.key).toBe(key));
    expect(useAlbums.getState().albums[0].expiresAt).toBeGreaterThan(Date.now());
  });
});

describe('Kopie auspacken', () => {
  it('lehnt eine Kopie ab, die zur Schlüsselprobe nicht passt', async () => {
    const echt = newAlbumKey();
    setAt(`albumMeta/${AL}`, { createdAt: 1, expiresAt: Date.now() + 5_000, kc: await sealJson(echt, 'pegel', bindFor(AL, 'kc')) });
    useAlbums.setState({ albums: [{ id: AL, key: null, code: CODE, joinedAt: Date.now() }] });
    const falsch = await wrapAlbumKey(newAlbumKey(), AL, ben, anna.pub);
    expect(await receiveKey(AL, falsch, anna)).toBeNull();
    expect(useAlbums.getState().albums[0].key).toBeNull();
  });

  it('ignoriert eine Kopie für einen anderen Schlüssel', async () => {
    const fremd = await wrapAlbumKey(newAlbumKey(), AL, anna, ben.pub);
    expect(await receiveKey(AL, fremd, anna)).toBeNull();
  });
});
