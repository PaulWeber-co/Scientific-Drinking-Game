/**
 * Verschlüsselung des gemeinsamen Albums.
 *
 * Die Bilder eines Abends liegen eine Woche in der Datenbank – länger als
 * jede Lobby. Deshalb verschlüsselt jedes Gerät sie selbst, bevor sie das
 * Telefon verlassen, und der Schlüssel liegt NIE lesbar in der Datenbank:
 *
 * - Jedes Album hat einen eigenen Zufallsschlüssel (AES-256-GCM).
 * - Jedes Gerät hat ein eigenes Schlüsselpaar (ECDH P-256). Den öffentlichen
 *   Teil zeigt es in der Lobby.
 * - Wer den Album-Schlüssel hat, gibt ihn jedem neuen Mitspieler „verpackt"
 *   weiter: verschlüsselt mit einem Schlüssel, den nur die beiden Geräte aus
 *   ihren Paaren ableiten können. In der Datenbank steht nur die Verpackung.
 *
 * Wer die Datenbank liest – Google, der Betreiber, jemand mit einem
 * erratenen Code –, sieht Zufallszeichen. Sobald die Lobby gelöscht ist,
 * gibt es den Schlüssel nur noch auf den Telefonen der Runde.
 *
 * Bewusst nur WebCrypto: kein zusätzliches Paket, und alle Browser, auf denen
 * die App läuft, können AES-GCM und ECDH P-256.
 */

const subtle = () => globalThis.crypto.subtle;

// ---------- Base64 (URL-sicher, ohne Auffüllung) ----------

export function toB64(bytes: Uint8Array): string {
  let bin = '';
  const CHUNK = 0x8000;
  for (let i = 0; i < bytes.length; i += CHUNK) {
    bin += String.fromCharCode(...bytes.subarray(i, i + CHUNK));
  }
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export function fromB64(text: string): Uint8Array<ArrayBuffer> {
  const norm = text.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(norm + '='.repeat((4 - (norm.length % 4)) % 4));
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

const utf8 = new TextEncoder();
const fromUtf8 = new TextDecoder();

// ---------- Album-Schlüssel ----------

/** Neuer Album-Schlüssel als Text – so wird er auf dem Gerät gespeichert. */
export function newAlbumKey(): string {
  return toB64(crypto.getRandomValues(new Uint8Array(32)));
}

const imported = new Map<string, Promise<CryptoKey>>();

function aesKey(albumKey: string): Promise<CryptoKey> {
  let key = imported.get(albumKey);
  if (!key) {
    key = subtle().importKey('raw', fromB64(albumKey), 'AES-GCM', false, ['encrypt', 'decrypt']);
    imported.set(albumKey, key);
  }
  return key;
}

/**
 * Verschlüsselt Bytes. Ergebnis: IV (12 Byte) und Geheimtext in einem Text.
 *
 * `bind` hängt den Geheimtext an seinen Platz (Album, Bild, Art): Wer in der
 * Datenbank zwei Einträge vertauscht, bekommt beim Entschlüsseln einen
 * Fehler statt eines falschen Bildes.
 */
export async function seal(albumKey: string, data: Uint8Array<ArrayBuffer>, bind: string): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await subtle().encrypt({ name: 'AES-GCM', iv, additionalData: utf8.encode(bind) }, await aesKey(albumKey), data),
  );
  const out = new Uint8Array(12 + ct.length);
  out.set(iv);
  out.set(ct, 12);
  return toB64(out);
}

/** Gegenstück zu `seal`. Wirft, wenn Schlüssel, Platz oder Inhalt nicht passen. */
export async function open(albumKey: string, sealed: string, bind: string): Promise<Uint8Array<ArrayBuffer>> {
  const raw = fromB64(sealed);
  if (raw.length < 12 + 16) throw new Error('Album: Eintrag zu kurz');
  const pt = await subtle().decrypt(
    { name: 'AES-GCM', iv: raw.subarray(0, 12), additionalData: utf8.encode(bind) },
    await aesKey(albumKey),
    raw.subarray(12),
  );
  return new Uint8Array(pt);
}

export async function sealJson(albumKey: string, value: unknown, bind: string): Promise<string> {
  return seal(albumKey, utf8.encode(JSON.stringify(value)), bind);
}

export async function openJson<T>(albumKey: string, sealed: string, bind: string): Promise<T> {
  return JSON.parse(fromUtf8.decode(await open(albumKey, sealed, bind))) as T;
}

// ---------- Geräteschlüssel und Weitergabe ----------

export interface DeviceKeys {
  /** Privater Schlüssel als JWK – verlässt das Gerät nie. */
  priv: JsonWebKey;
  /** Öffentlicher Schlüssel, roh und als Text (88 Zeichen). Steht in der Lobby. */
  pub: string;
}

const ECDH = { name: 'ECDH', namedCurve: 'P-256' } as const;

export async function newDeviceKeys(): Promise<DeviceKeys> {
  const pair = await subtle().generateKey(ECDH, true, ['deriveBits']);
  const pub = new Uint8Array(await subtle().exportKey('raw', pair.publicKey));
  return { priv: await subtle().exportKey('jwk', pair.privateKey), pub: toB64(pub) };
}

/** Kurzer Fingerabdruck eines öffentlichen Schlüssels: Für wen war die Verpackung? */
export async function pubTag(pub: string): Promise<string> {
  const hash = new Uint8Array(await subtle().digest('SHA-256', fromB64(pub)));
  return toB64(hash.subarray(0, 9));
}

/**
 * Gemeinsamer Verpackungsschlüssel zweier Geräte für ein Album.
 *
 * ECDH liefert beiden Seiten dasselbe Geheimnis; HKDF macht daraus einen
 * AES-Schlüssel, der an das Album gebunden ist – dieselben zwei Geräte
 * teilen für das nächste Album einen anderen.
 */
async function wrapKey(mine: DeviceKeys, theirPub: string, albumId: string): Promise<CryptoKey> {
  const priv = await subtle().importKey('jwk', mine.priv, ECDH, false, ['deriveBits']);
  const pub = await subtle().importKey('raw', fromB64(theirPub), ECDH, false, []);
  const shared = await subtle().deriveBits({ name: 'ECDH', public: pub }, priv, 256);
  const hkdf = await subtle().importKey('raw', shared, 'HKDF', false, ['deriveKey']);
  return subtle().deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: utf8.encode(albumId), info: utf8.encode('pegel-album-schluessel') },
    hkdf,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt'],
  );
}

/** Was in `lobbies/<code>/keys/<gerät>` steht. */
export interface WrappedKey {
  /** Öffentlicher Schlüssel des Absenders. */
  p: string;
  /** Fingerabdruck des Empfängerschlüssels. */
  r: string;
  /** Verpackter Album-Schlüssel. */
  w: string;
}

export async function wrapAlbumKey(
  albumKey: string,
  albumId: string,
  mine: DeviceKeys,
  theirPub: string,
): Promise<WrappedKey> {
  const key = await wrapKey(mine, theirPub, albumId);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await subtle().encrypt({ name: 'AES-GCM', iv }, key, fromB64(albumKey)));
  const w = new Uint8Array(12 + ct.length);
  w.set(iv);
  w.set(ct, 12);
  return { p: mine.pub, r: await pubTag(theirPub), w: toB64(w) };
}

export async function unwrapAlbumKey(wrapped: WrappedKey, albumId: string, mine: DeviceKeys): Promise<string> {
  const key = await wrapKey(mine, wrapped.p, albumId);
  const raw = fromB64(wrapped.w);
  const pt = await subtle().decrypt({ name: 'AES-GCM', iv: raw.subarray(0, 12) }, key, raw.subarray(12));
  return toB64(new Uint8Array(pt));
}
