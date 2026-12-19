import { describe, expect, it } from 'vitest';
import {
  fromB64,
  newAlbumKey,
  newDeviceKeys,
  open,
  openJson,
  pubTag,
  seal,
  sealJson,
  toB64,
  unwrapAlbumKey,
  wrapAlbumKey,
} from './crypto';

const bytes = (...n: number[]) => new Uint8Array(n);

describe('Base64 für die Datenbank', () => {
  it('kommt unverändert zurück, auch bei großen Bildern', () => {
    const big = Uint8Array.from({ length: 200_000 }, (_, i) => (i * 7919) % 256);
    expect(fromB64(toB64(big))).toEqual(big);
  });

  it('benutzt nur Zeichen, die Firebase als Wert ohne Weiteres nimmt', () => {
    expect(toB64(bytes(251, 255, 191, 62, 63))).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe('Album-Verschlüsselung', () => {
  it('entschlüsselt mit demselben Schlüssel am selben Platz', async () => {
    const key = newAlbumKey();
    const data = crypto.getRandomValues(new Uint8Array(5000));
    const sealed = await seal(key, data, 'al_x/f/ph_1');
    expect(await open(key, sealed, 'al_x/f/ph_1')).toEqual(data);
  });

  it('verrät nichts: zweimal dasselbe Bild ergibt verschiedenen Geheimtext', async () => {
    const key = newAlbumKey();
    const data = bytes(1, 2, 3, 4);
    expect(await seal(key, data, 'p')).not.toBe(await seal(key, data, 'p'));
  });

  it('lehnt einen falschen Schlüssel ab', async () => {
    const sealed = await seal(newAlbumKey(), bytes(1, 2, 3), 'p');
    await expect(open(newAlbumKey(), sealed, 'p')).rejects.toThrow();
  });

  it('lehnt einen vertauschten Platz ab', async () => {
    const key = newAlbumKey();
    const sealed = await seal(key, bytes(1, 2, 3), 'al_x/t/ph_1');
    await expect(open(key, sealed, 'al_x/t/ph_2')).rejects.toThrow();
  });

  it('lehnt einen veränderten Geheimtext ab', async () => {
    const key = newAlbumKey();
    const raw = fromB64(await seal(key, bytes(1, 2, 3, 4, 5, 6), 'p'));
    raw[raw.length - 1] ^= 1;
    await expect(open(key, toB64(raw), 'p')).rejects.toThrow();
  });

  it('verschlüsselt auch die Angaben zum Bild', async () => {
    const key = newAlbumKey();
    const meta = { n: 'Anna', c: 'pink', by: 'd_1' };
    const sealed = await sealJson(key, meta, 'al_x/m/ph_1');
    expect(sealed).not.toContain('Anna');
    expect(await openJson(key, sealed, 'al_x/m/ph_1')).toEqual(meta);
  });
});

describe('Weitergabe des Album-Schlüssels', () => {
  it('kommt beim Empfänger als derselbe Schlüssel an', async () => {
    const anna = await newDeviceKeys();
    const ben = await newDeviceKeys();
    const albumKey = newAlbumKey();
    const wrapped = await wrapAlbumKey(albumKey, 'al_1', anna, ben.pub);
    expect(wrapped.w).not.toContain(albumKey);
    expect(wrapped.r).toBe(await pubTag(ben.pub));
    expect(await unwrapAlbumKey(wrapped, 'al_1', ben)).toBe(albumKey);
  });

  it('kann von niemand Drittem ausgepackt werden', async () => {
    const anna = await newDeviceKeys();
    const ben = await newDeviceKeys();
    const mallory = await newDeviceKeys();
    const wrapped = await wrapAlbumKey(newAlbumKey(), 'al_1', anna, ben.pub);
    await expect(unwrapAlbumKey(wrapped, 'al_1', mallory)).rejects.toThrow();
  });

  it('gilt nur für das Album, für das sie gedacht war', async () => {
    const anna = await newDeviceKeys();
    const ben = await newDeviceKeys();
    const wrapped = await wrapAlbumKey(newAlbumKey(), 'al_1', anna, ben.pub);
    await expect(unwrapAlbumKey(wrapped, 'al_2', ben)).rejects.toThrow();
  });

  it('hat einen öffentlichen Schlüssel, der in die Lobby passt', async () => {
    const keys = await newDeviceKeys();
    expect(keys.pub).toMatch(/^[A-Za-z0-9_-]{87}$/);
    expect(await pubTag(keys.pub)).toMatch(/^[A-Za-z0-9_-]{12}$/);
  });
});
