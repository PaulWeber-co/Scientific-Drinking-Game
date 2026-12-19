import { useEffect, useState } from 'react';
import { get, ref, serverTimestamp, set, update } from 'firebase/database';
import { getDb, withTimeout } from '../../lib/firebase';
import { makeShareCopy } from '../profile/portrait';
import { photoHash, useAvatar, type SharedAvatar } from '../../store/avatar';

/**
 * Profilbilder in der Runde.
 *
 * Früher ging jedes Bild pro Lobby in die Datenbank – nur nach einem
 * Schalter, und beim ersten Verbindungsabbruch war es wieder weg. Die
 * anderen sahen deshalb fast nie ein Gesicht. Jetzt liegt jedes Bild
 * einmal unter `avatars/<id>`, eine Runde trägt nur die Kennung, und jedes
 * Gerät lädt ein Bild genau einmal herunter und hebt es auf.
 *
 * Sparsam heißt hier: 128 × 128 Pixel JPEG, meist 4–10 KB. Eine Lobby mit
 * 16 Leuten kostet beim ersten Mal rund 100 KB, danach nur noch Kennungen.
 */

export const AVATAR_ID_RE = /^a_[a-z0-9]{16,32}$/;

const ALPHABET = 'abcdefghijklmnopqrstuvwxyz0123456789';
function randomString(length: number): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  return Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]).join('');
}

/** Rund 80 Bit Zufall: nicht zu erraten, nur über eine gemeinsame Runde zu erfahren. */
export const newAvatarId = () => `a_${randomString(16)}`;

/**
 * Nachweis für eine Änderung am eigenen Bild.
 *
 * Er muss mit dem Schlüssel beginnen und sich bei jedem Schreiben ändern:
 * Die Regeln vergleichen gegen den gespeicherten Stand, und ein alter
 * Nachweis darf nicht reichen, um später unbemerkt mitzuschreiben.
 */
const proof = (key: string) => `${key}.${Date.now().toString(36)}${randomString(4)}`;

/** So oft meldet das Gerät höchstens, dass das Bild noch gebraucht wird. */
const SEEN_EVERY_MS = 24 * 60 * 60 * 1000;

const NO_NET = 'Profilbild: keine Verbindung';

const isDenied = (e: unknown) => /permission_denied/i.test(e instanceof Error ? e.message : String(e));

/** Kennung des eigenen Bildes, falls genau dieses Bild schon hochgeladen ist. */
export function knownAvatarId(photo: string | undefined): string | null {
  const cur = useAvatar.getState().current;
  return photo && cur && cur.hash === photoHash(photo) ? cur.id : null;
}

let queue: Promise<unknown> = Promise.resolve();

/**
 * Sorgt dafür, dass genau das aktuelle Bild in der Datenbank liegt, und
 * gibt seine Kennung zurück – `null` ohne Bild.
 *
 * Läufe stehen hintereinander an: zwei Effekte, die gleichzeitig feuern,
 * dürfen nicht zwei Kopien desselben Bildes hochladen.
 */
export function syncOwnAvatar(photo: string | undefined): Promise<string | null> {
  const run = queue.then(() => doSync(photo));
  queue = run.catch(() => {});
  return run;
}

async function doSync(photo: string | undefined): Promise<string | null> {
  const state = useAvatar.getState();
  if (state.current && (!photo || state.current.hash !== photoHash(photo))) state.retireCurrent();
  await flushClears();
  if (!photo) return null;

  const cur = useAvatar.getState().current;
  if (cur) {
    if (Date.now() - cur.seenAt < SEEN_EVERY_MS) return cur.id;
    try {
      await withTimeout(
        update(ref(getDb(), `avatars/${cur.id}`), { seen: serverTimestamp(), p: proof(cur.key) }),
        NO_NET,
      );
      useAvatar.getState().touch(Date.now());
      return cur.id;
    } catch (e) {
      // Nach langer Pause hat der Aufräumer das Bild schon gelöscht:
      // dann wird es eben neu hochgeladen.
      if (!isDenied(e)) return cur.id;
      useAvatar.getState().setCurrent(null);
    }
  }

  const copy = await makeShareCopy(photo);
  if (!copy) return null;
  const avatar: SharedAvatar = {
    id: newAvatarId(),
    key: randomString(32),
    hash: photoHash(photo),
    seenAt: Date.now(),
  };
  await withTimeout(
    set(ref(getDb(), `avatars/${avatar.id}`), {
      img: copy,
      key: avatar.key,
      at: serverTimestamp(),
      seen: serverTimestamp(),
    }),
    NO_NET,
  );
  useAvatar.getState().setCurrent(avatar);
  return avatar.id;
}

/** Nimmt ersetzte und entfernte Bilder aus der Datenbank. */
async function flushClears(): Promise<void> {
  for (const c of [...useAvatar.getState().pendingClear]) {
    try {
      await withTimeout(
        update(ref(getDb(), `avatars/${c.id}`), { img: null, p: proof(c.key) }),
        NO_NET,
      );
      useAvatar.getState().cleared(c.id);
    } catch (e) {
      // Abgelehnt heißt hier: der Eintrag ist schon weg. Ohne Netz bleibt die
      // Löschung vorgemerkt und geht beim nächsten Mal raus.
      if (isDenied(e)) useAvatar.getState().cleared(c.id);
    }
  }
}

/**
 * Räumt sofort auf, wenn jemand sein Bild entfernt oder ersetzt –
 * nicht erst beim nächsten Besuch einer Lobby.
 *
 * Verbindet sich nur dann mit der Datenbank, wenn dort wirklich ein altes
 * Bild liegt. Wer nie in einer Lobby war, hat nichts hochgeladen, und die
 * App baut auch keine Verbindung auf.
 */
export function retireIfReplaced(photo: string | undefined): void {
  const { current, pendingClear } = useAvatar.getState();
  const replaced = current && (!photo || current.hash !== photoHash(photo));
  if (!replaced && !pendingClear.length) return;
  void syncOwnAvatar(photo && current && current.hash === photoHash(photo) ? photo : undefined)
    .catch(() => {});
}

// ---------- Bilder der anderen ----------

const CACHE_KEY = 'sdg.avatar-cache';
/** So viele fremde Bilder hebt ein Gerät höchstens auf. */
export const CACHE_MAX = 30;
/** Ungenutzte Bilder fliegen nach 30 Tagen aus dem Speicher. */
const CACHE_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface CacheEntry {
  id: string;
  img: string;
  used: number;
}

/** `null` = es gibt kein Bild (entfernt oder abgelaufen). */
const memory = new Map<string, string | null>();
const inflight = new Map<string, Promise<string | null>>();

function readCache(): CacheEntry[] {
  try {
    const raw = localStorage.getItem(CACHE_KEY);
    const list = raw ? (JSON.parse(raw) as CacheEntry[]) : [];
    const cutoff = Date.now() - CACHE_TTL_MS;
    return Array.isArray(list)
      ? list.filter((e) => e && typeof e.img === 'string' && AVATAR_ID_RE.test(e.id) && e.used > cutoff)
      : [];
  } catch {
    return [];
  }
}

function writeCache(list: CacheEntry[]): void {
  try {
    const sorted = [...list].sort((a, b) => b.used - a.used).slice(0, CACHE_MAX);
    localStorage.setItem(CACHE_KEY, JSON.stringify(sorted));
  } catch {
    // Speicher voll oder privater Modus: dann eben nur für diese Sitzung.
  }
}

function remember(id: string, img: string): void {
  const rest = readCache().filter((e) => e.id !== id);
  writeCache([{ id, img, used: Date.now() }, ...rest]);
}

/** Bild zu einer Kennung – aus dem Speicher, sonst einmal aus der Datenbank. */
export function fetchAvatar(id: string): Promise<string | null> {
  if (!AVATAR_ID_RE.test(id)) return Promise.resolve(null);
  if (memory.has(id)) return Promise.resolve(memory.get(id) ?? null);
  const hit = readCache().find((e) => e.id === id);
  if (hit) {
    memory.set(id, hit.img);
    remember(id, hit.img);
    return Promise.resolve(hit.img);
  }
  const running = inflight.get(id);
  if (running) return running;
  const p = withTimeout(get(ref(getDb(), `avatars/${id}/img`)), NO_NET)
    .then((snap) => {
      const v = snap.val();
      const img = typeof v === 'string' && v.startsWith('data:image/jpeg;base64,') ? v : null;
      memory.set(id, img);
      if (img) remember(id, img);
      return img;
    })
    // Ohne Netz nichts merken – beim nächsten Versuch wird neu gefragt.
    .catch(() => null)
    .finally(() => inflight.delete(id));
  inflight.set(id, p);
  return p;
}

/** Schon bekannte Bilder, ohne zu warten. */
function known(ids: readonly string[]): Record<string, string> {
  const out: Record<string, string> = {};
  for (const id of ids) {
    const img = memory.get(id);
    if (img) out[id] = img;
  }
  return out;
}

/**
 * Bilder zu den Kennungen einer Runde.
 *
 * `retry` wechselt, sobald die Verbindung wieder steht: Was offline nicht
 * kam, wird dann noch einmal geholt.
 */
export function useAvatarImages(ids: readonly string[], retry: unknown): Record<string, string> {
  const key = [...new Set(ids.filter((id) => AVATAR_ID_RE.test(id)))].sort().join(',');
  const [images, setImages] = useState<Record<string, string>>(() => known(key ? key.split(',') : []));

  useEffect(() => {
    if (!key) return;
    let alive = true;
    for (const id of key.split(',')) {
      void fetchAvatar(id).then((img) => {
        if (!alive || !img) return;
        setImages((prev) => (prev[id] === img ? prev : { ...prev, [id]: img }));
      });
    }
    return () => {
      alive = false;
    };
  }, [key, retry]);

  return images;
}

/** Nur für Tests: vergisst alles, was dieses Modul im Arbeitsspeicher hält. */
export function resetAvatarMemory(): void {
  memory.clear();
  inflight.clear();
  queue = Promise.resolve();
}
