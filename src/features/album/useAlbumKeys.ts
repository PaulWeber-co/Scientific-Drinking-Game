import { useEffect, useRef, useState } from 'react';
import { get, ref, runTransaction, set, update } from 'firebase/database';
import { getDb, withTimeout } from '../../lib/firebase';
import { useAlbums } from '../../store/albums';
import { newAlbumKey, pubTag, unwrapAlbumKey, wrapAlbumKey, type DeviceKeys, type WrappedKey } from './crypto';
import { ALBUM_ID_RE, newAlbumId } from './ids';
import { checkKey, ensureAlbumMeta, ensureDevice } from './server';

/**
 * Schlüsseltausch für das gemeinsame Album – nur in einer Online-Runde.
 *
 * Ablauf, ohne dass jemand etwas tun muss:
 *
 * 1. Jedes Gerät zeigt in der Lobby seinen öffentlichen Schlüssel (`pub`).
 * 2. Der Host legt das Album an: Kennung in `meta/album`, Schlüssel nur bei
 *    sich. Ist er ein älterer App-Stand, übernimmt es nach zehn Sekunden
 *    irgendein anderes Gerät – die Transaktion lässt nur eines gewinnen.
 * 3. Wer den Schlüssel hat, legt jedem anderen eine verpackte Kopie in
 *    `keys/<gerät>`. Der Host sofort, alle anderen erst, wenn nach sechs
 *    Sekunden noch keine da ist – so bekommt man ihn auch, wenn der Host
 *    gerade weg ist, ohne dass jedes Gerät jedes Mal mitschreibt.
 * 4. Jeder packt seine Kopie aus und prüft sie gegen die Schlüsselprobe.
 */

export interface AlbumLobbyInput {
  /** Online, Verbindung steht, und dieses Gerät steht in der Spielerliste. */
  active: boolean;
  code: string | null;
  myId: string;
  isHost: boolean;
  albumId?: string;
  players: Record<string, { pub?: string }>;
  keys?: Record<string, WrappedKey>;
}

/** So lange darf der Host das Album anlegen, bevor ein anderes Gerät es tut. */
const CREATE_FALLBACK_MS = 10_000;
/** So lange wartet ein Nicht-Host, bevor er selbst einen Schlüssel weitergibt. */
const SHARE_FALLBACK_MS = 6_000;
/** Nach einem abgelehnten Anlegen (ältere Regeln) nicht sofort wieder. */
const CREATE_RETRY_MS = 60_000;

const tags = new Map<string, Promise<string>>();
function tagOf(pub: string): Promise<string> {
  let t = tags.get(pub);
  if (!t) {
    t = pubTag(pub);
    tags.set(pub, t);
  }
  return t;
}

const createTried = new Map<string, number>();

/**
 * Legt das Album der Lobby an. Gibt die Kennung zurück, wenn DIESES Gerät
 * gewann. Wer nicht (mehr) in der Spielerliste steht, legt nichts an – ein
 * gerade entferntes Gerät soll in der Lobby nichts mehr schreiben.
 */
export async function createAlbum(code: string, myId: string): Promise<string | null> {
  const last = createTried.get(code);
  if (last !== undefined && Date.now() - last < CREATE_RETRY_MS) return null;
  const id = newAlbumId();
  const key = newAlbumKey();
  const albumRef = ref(getDb(), `lobbies/${code}/meta/album`);
  let now: unknown;
  try {
    const me = await withTimeout(get(ref(getDb(), `lobbies/${code}/players/${myId}/id`)), 'Album: keine Verbindung');
    if (me.val() !== myId) return null;
    await withTimeout(
      runTransaction(albumRef, (cur) => (cur === null || cur === undefined ? id : undefined)),
      'Album: keine Verbindung',
    );
    now = (await withTimeout(get(albumRef), 'Album: keine Verbindung')).val();
  } catch (e) {
    // Abgelehnt (ältere Regeln) oder kein Netz: eine Minute Ruhe für diese Lobby.
    createTried.set(code, Date.now());
    throw e;
  }
  if (now !== id) return null;
  const albums = useAlbums.getState();
  albums.note(id, code);
  albums.setKey(id, key);
  // Die Probe darf scheitern (Netz) – das Hochladen holt sie nach.
  await ensureAlbumMeta(id, key)
    .then((expiresAt) => useAlbums.getState().setExpires(id, expiresAt))
    .catch(() => {});
  return id;
}

/** Packt die eigene Kopie aus. `null`, wenn sie nicht für dieses Gerät ist oder nicht passt. */
export async function receiveKey(albumId: string, wrapped: WrappedKey, device: DeviceKeys): Promise<string | null> {
  if (wrapped.r !== (await tagOf(device.pub))) return null;
  let key: string;
  try {
    key = await unwrapAlbumKey(wrapped, albumId, device);
  } catch {
    return null;
  }
  const check = await checkKey(albumId, key);
  if (!check.ok) return null;
  const albums = useAlbums.getState();
  albums.setKey(albumId, key);
  if (check.expiresAt) albums.setExpires(albumId, check.expiresAt);
  return key;
}

export function useAlbumKeys(input: AlbumLobbyInput): void {
  const { active, code, myId, isHost, albumId, players, keys } = input;
  const validId = albumId && ALBUM_ID_RE.test(albumId) ? albumId : undefined;
  const device = useAlbums((s) => s.device);
  const myKey = useAlbums((s) => (validId ? (s.albums.find((a) => a.id === validId)?.key ?? null) : null));
  const myPub = players[myId]?.pub;

  useEffect(() => {
    if (active) ensureDevice().catch(() => {});
  }, [active]);

  // 1. Den eigenen öffentlichen Schlüssel zeigen.
  useEffect(() => {
    if (!active || !code || !device || myPub === device.pub) return;
    update(ref(getDb(), `lobbies/${code}/players/${myId}`), { pub: device.pub }).catch(() => {});
  }, [active, code, device, myPub, myId]);

  // 2. Album merken, sobald seine Kennung bekannt ist.
  useEffect(() => {
    if (active && code && validId) useAlbums.getState().note(validId, code);
  }, [active, code, validId]);

  // 3. Fehlt es, anlegen – der Host sofort, sonst mit Verzögerung.
  useEffect(() => {
    if (!active || !code || albumId) return;
    const timer = setTimeout(() => {
      createAlbum(code, myId).catch(() => {});
    }, isHost ? 0 : CREATE_FALLBACK_MS);
    return () => clearTimeout(timer);
  }, [active, code, albumId, isHost, myId]);

  // 4. Die eigene Kopie auspacken.
  const forMe = keys?.[myId];
  const forMeSig = forMe ? `${forMe.p}|${forMe.r}|${forMe.w}` : '';
  useEffect(() => {
    if (!active || !validId || myKey || !device || !forMe) return;
    receiveKey(validId, forMe, device).catch(() => {});
    // forMe ist über die Signatur abgedeckt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, validId, myKey, device, forMeSig]);

  // 5. Allen anderen eine Kopie geben.
  const waiting = useRef(new Map<string, number>());
  const busy = useRef(false);
  const pending = useRef(false);
  const [tick, setTick] = useState(0);
  const pubSig = Object.entries(players).map(([id, p]) => `${id}:${p.pub ?? ''}`).join(',');
  const keySig = Object.entries(keys ?? {}).map(([id, k]) => `${id}:${k.r}`).join(',');
  useEffect(() => {
    if (!active || !code || !validId || !myKey || !device) return;
    if (busy.current) {
      // Läuft schon – danach mit dem neuen Stand noch einmal.
      pending.current = true;
      return;
    }
    busy.current = true;
    let retry: ReturnType<typeof setTimeout> | undefined;
    (async () => {
      const now = Date.now();
      let later = Infinity;
      for (const [pid, p] of Object.entries(players)) {
        if (pid === myId || !p.pub) continue;
        const tag = await tagOf(p.pub).catch(() => null);
        if (!tag) continue;
        if (keys?.[pid]?.r === tag) {
          waiting.current.delete(pid);
          continue;
        }
        if (!isHost) {
          const since = waiting.current.get(pid) ?? now;
          waiting.current.set(pid, since);
          if (now - since < SHARE_FALLBACK_MS) {
            later = Math.min(later, since + SHARE_FALLBACK_MS - now);
            continue;
          }
        }
        const wrapped = await wrapAlbumKey(myKey, validId, device, p.pub);
        await withTimeout(set(ref(getDb(), `lobbies/${code}/keys/${pid}`), wrapped), 'Album: keine Verbindung');
        waiting.current.delete(pid);
      }
      if (Number.isFinite(later)) retry = setTimeout(() => setTick((n) => n + 1), later + 50);
    })()
      .catch(() => {})
      .finally(() => {
        busy.current = false;
        if (pending.current) {
          pending.current = false;
          setTick((n) => n + 1);
        }
      });
    return () => clearTimeout(retry);
    // players/keys sind über die Signaturen abgedeckt.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, code, validId, myKey, device, isHost, myId, pubSig, keySig, tick]);
}
