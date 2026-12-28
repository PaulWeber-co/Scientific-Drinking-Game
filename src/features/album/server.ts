import { get, ref, set, update } from 'firebase/database';
import { getDb, withTimeout } from '../../lib/firebase';
import { deviceId } from '../../lib/id';
import { useAlbums, type AlbumEntry } from '../../store/albums';
import { useAvatar } from '../../store/avatar';
import { usePlayer } from '../../store/player';
import { shareFiles, useFilm, type Photo } from '../../store/film';
import { deletePhotos, readPhotoBytes } from '../camera/photoStore';
import { newDeviceKeys, open, openJson, seal, sealJson, type DeviceKeys } from './crypto';
import { cleanTone } from './tone';
import { ALBUM_TTL_MS, PHOTO_ID_RE, bindFor } from './ids';

/**
 * Das gemeinsame Album in der Datenbank.
 *
 * Aufbau unter `albums/<album>` – jede Art in einem eigenen Zweig, damit
 * niemand mehr lädt als nötig:
 *
 * - `i/<bild>`: Verzeichnis. Aufnahmezeit und Entwicklungszeit im Klartext
 *   (die braucht das Album, um zu sperren und zu sortieren), alles andere
 *   – Name des Fotografen, Qualitätswert, Format – verschlüsselt.
 * - `t/<bild>`: Vorschau, verschlüsselt, rund 20 KB.
 * - `f/<bild>`: volle Fassung, verschlüsselt, meist 150–400 KB. Wird erst
 *   geladen, wenn jemand das Bild öffnet oder speichert.
 * - `o/<bild>` / `x/<bild>`: Besitznachweis zum Zurücknehmen, unlesbar.
 *
 * `albumMeta/<album>` trägt nur Ablaufdatum und Schlüsselprobe. Nach einer
 * Woche löscht der Aufräumjob beides (siehe `functions/index.js`).
 */

const NO_NET = 'Album: keine Verbindung';
/** Ein volles Bild über Mobilfunk braucht länger als die üblichen zwölf Sekunden. */
const UPLOAD_TIMEOUT_MS = 90_000;

const isDenied = (e: unknown) => /permission_denied/i.test(e instanceof Error ? e.message : String(e));

function slow<T>(promise: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const timeout = new Promise<T>((_, reject) => {
    timer = setTimeout(() => reject(new Error(NO_NET)), UPLOAD_TIMEOUT_MS);
  });
  return Promise.race([promise, timeout]).finally(() => clearTimeout(timer));
}

// ---------- Geräteschlüssel ----------

let devicePending: Promise<DeviceKeys> | null = null;

/** Das Schlüsselpaar dieses Geräts – beim ersten Bedarf erzeugt. */
export function ensureDevice(): Promise<DeviceKeys> {
  const known = useAlbums.getState().device;
  if (known) return Promise.resolve(known);
  devicePending ??= newDeviceKeys().then((keys) => {
    useAlbums.getState().setDevice(keys);
    devicePending = null;
    return useAlbums.getState().device ?? keys;
  });
  return devicePending;
}

// ---------- Album anlegen und prüfen ----------

interface AlbumMeta {
  createdAt: number;
  expiresAt: number;
  /** Schlüsselprobe: ein fester Text, mit dem Album-Schlüssel verschlüsselt. */
  kc: string;
}

const KEY_CHECK = 'pegel';

/**
 * Legt `albumMeta/<album>` an, falls es noch fehlt, und gibt das
 * Ablaufdatum zurück. Ohne diesen Eintrag lassen die Regeln keine Bilder zu.
 */
export async function ensureAlbumMeta(id: string, key: string): Promise<number> {
  const metaRef = ref(getDb(), `albumMeta/${id}`);
  const snap = await withTimeout(get(metaRef), NO_NET);
  const known = snap.val() as AlbumMeta | null;
  if (known?.expiresAt) return known.expiresAt;
  const now = Date.now();
  const meta: AlbumMeta = {
    createdAt: now,
    expiresAt: now + ALBUM_TTL_MS,
    kc: await sealJson(key, KEY_CHECK, bindFor(id, 'kc')),
  };
  try {
    await withTimeout(set(metaRef, meta), NO_NET);
    return meta.expiresAt;
  } catch (e) {
    // Jemand war schneller – dann gilt seiner.
    if (!isDenied(e)) throw e;
    const again = (await withTimeout(get(metaRef), NO_NET)).val() as AlbumMeta | null;
    if (!again?.expiresAt) throw e;
    return again.expiresAt;
  }
}

/**
 * Passt ein empfangener Schlüssel zum Album? Ein Gerät mit einem kaputten
 * oder falschen Schlüssel würde sonst stumm Bilder hochladen, die niemand
 * öffnen kann. `null`: Das Album hat noch keine Probe – dann gilt er.
 */
export async function checkKey(id: string, key: string): Promise<{ ok: boolean; expiresAt?: number }> {
  const snap = await withTimeout(get(ref(getDb(), `albumMeta/${id}`)), NO_NET);
  const meta = snap.val() as AlbumMeta | null;
  if (!meta?.kc) return { ok: true };
  try {
    const text = await openJson<string>(key, meta.kc, bindFor(id, 'kc'));
    return { ok: text === KEY_CHECK, expiresAt: meta.expiresAt };
  } catch {
    return { ok: false, expiresAt: meta.expiresAt };
  }
}

// ---------- Hochladen ----------

/** Was verschlüsselt im Verzeichnis steht. */
export interface PhotoMeta {
  /** Name des Fotografen zum Zeitpunkt des Hochladens. */
  by: string;
  /** Gerät des Fotografen – trennt zwei Leute gleichen Namens. */
  pid: string;
  /** Kennung seines Profilbilds unter `avatars/`, falls es eins gibt. */
  av?: string;
  /** Farbe seines Monogramms. */
  c?: string;
  /** Qualitätswert fürs Best-of. */
  q: number;
  /** 24 Farbflächen für die Wartezeit, sonst nichts vom Bild. */
  tone?: string;
}

let uploading: Promise<void> | null = null;
let again = false;

/**
 * Lädt alle wartenden Bilder hoch, für die der Schlüssel da ist.
 *
 * Läuft höchstens einmal gleichzeitig; ein Anstoß während eines Laufs
 * sorgt für eine weitere Runde danach – sonst bliebe das Bild liegen, das
 * während des Hochladens geschossen wurde. Beim ersten Netzfehler ist
 * Schluss: der nächste Anlass (Verbindung zurück, App wieder vorn, neuer
 * Schlüssel) versucht es von vorn. Was schon oben ist, geht nicht noch
 * einmal raus.
 */
export function flushUploads(): Promise<void> {
  if (uploading) {
    again = true;
    return uploading;
  }
  uploading = (async () => {
    do {
      again = false;
      await runUploads();
    } while (again);
  })().finally(() => {
    uploading = null;
  });
  return uploading;
}

async function runUploads(): Promise<void> {
  const now = Date.now();
  for (const photo of useFilm.getState().photos) {
    const share = photo.share;
    if (share?.state !== 'queued') continue;
    const album = useAlbums.getState().albums.find((a) => a.id === share.album);
    if (!album) {
      // Das Album ist vergessen (Schlüssel kam nie, oder es ist abgelaufen).
      await dropShare(photo);
      continue;
    }
    if (!album.key) continue;
    if (album.expiresAt !== undefined && album.expiresAt <= now) {
      await dropShare(photo);
      continue;
    }
    await uploadOne(photo, album as AlbumEntry & { key: string });
  }
}

async function dropShare(photo: Photo): Promise<void> {
  useFilm.getState().setShareState(photo.id, 'removed');
  await deletePhotos(Object.values(shareFiles(photo.file)));
}

async function uploadOne(photo: Photo, album: AlbumEntry & { key: string }): Promise<void> {
  const share = photo.share!;
  if (!PHOTO_ID_RE.test(share.ph)) return dropShare(photo);
  const files = shareFiles(photo.file);
  const [full, thumb] = await Promise.all([readPhotoBytes(files.full), readPhotoBytes(files.thumb)]);
  if (!full || !thumb) return dropShare(photo);

  const expiresAt = await ensureAlbumMeta(album.id, album.key);
  useAlbums.getState().setExpires(album.id, expiresAt);

  const profile = usePlayer.getState().profile;
  const meta: PhotoMeta = {
    by: (profile?.name || 'Jemand').slice(0, 24),
    pid: deviceId(),
    q: share.q,
    ...(share.tone ? { tone: share.tone } : {}),
    ...(profile?.color ? { c: profile.color } : {}),
    ...(useAvatar.getState().current && profile?.photo ? { av: useAvatar.getState().current!.id } : {}),
  };
  const id = album.id;
  const ph = share.ph;
  const payload = {
    [`i/${ph}`]: { at: photo.at, d: photo.developAt, m: await sealJson(album.key, meta, bindFor(id, 'm', ph)) },
    [`t/${ph}`]: await seal(album.key, thumb, bindFor(id, 't', ph)),
    [`f/${ph}`]: await seal(album.key, full, bindFor(id, 'f', ph)),
    [`o/${ph}`]: share.token,
  };
  try {
    await slow(update(ref(getDb(), `albums/${id}`), payload));
  } catch (e) {
    if (!isDenied(e)) throw e;
    // Abgelehnt: entweder ist das Bild schon oben (ein früherer Versuch kam
    // an, nur die Antwort nicht), oder das Album ist zu.
    const there = await withTimeout(get(ref(getDb(), `albums/${id}/i/${ph}`)), NO_NET).catch(() => null);
    if (!there?.exists()) return dropShare(photo);
  }
  useFilm.getState().setShareState(photo.id, 'up');
  await deletePhotos(Object.values(files));
}

// ---------- Lesen ----------

export interface SharedPhoto {
  id: string;
  at: number;
  developAt: number;
  by: string;
  pid: string;
  av?: string;
  c?: string;
  q: number;
  tone?: string;
}

/** Das Verzeichnis eines Albums. Einträge, die sich nicht öffnen lassen, fallen weg. */
export async function loadIndex(album: { id: string; key: string }): Promise<SharedPhoto[]> {
  const snap = await withTimeout(get(ref(getDb(), `albums/${album.id}/i`)), NO_NET);
  const raw = (snap.val() ?? {}) as Record<string, { at: number; d: number; m: string }>;
  const entries = await Promise.all(
    Object.entries(raw).map(async ([id, e]) => {
      try {
        const meta = await openJson<PhotoMeta>(album.key, e.m, bindFor(album.id, 'm', id));
        const tone = cleanTone(meta.tone);
        return {
          id,
          at: e.at,
          developAt: e.d,
          by: String(meta.by ?? 'Jemand'),
          pid: String(meta.pid ?? ''),
          q: typeof meta.q === 'number' ? meta.q : 0,
          ...(meta.av ? { av: meta.av } : {}),
          ...(meta.c ? { c: meta.c } : {}),
          ...(tone ? { tone } : {}),
        } satisfies SharedPhoto;
      } catch {
        return null;
      }
    }),
  );
  return entries.filter((e): e is SharedPhoto => e !== null).sort((a, b) => a.at - b.at);
}

/** Wie lange das Album noch auf dem Server liegt; `null`, wenn es weg ist. */
export async function loadExpiry(id: string): Promise<number | null> {
  const snap = await withTimeout(get(ref(getDb(), `albumMeta/${id}/expiresAt`)), NO_NET);
  const at = snap.val();
  return typeof at === 'number' ? at : null;
}

const cache = new Map<string, Promise<Blob>>();
const MAX_FULL_CACHED = 12;
const fullOrder: string[] = [];

/**
 * Ein Bild aus dem Album, entschlüsselt. Vorschauen bleiben für die ganze
 * Sitzung im Speicher; volle Bilder nur die letzten zwölf.
 */
export function loadImage(album: { id: string; key: string }, ph: string, kind: 't' | 'f'): Promise<Blob> {
  const k = `${album.id}/${kind}/${ph}`;
  let hit = cache.get(k);
  if (!hit) {
    hit = (async () => {
      const snap = await withTimeout(get(ref(getDb(), `albums/${album.id}/${kind}/${ph}`)), NO_NET);
      const sealed = snap.val();
      if (typeof sealed !== 'string') throw new Error('Album: Bild fehlt');
      const bytes = await open(album.key, sealed, bindFor(album.id, kind, ph));
      return new Blob([bytes], { type: 'image/jpeg' });
    })();
    hit.catch(() => cache.delete(k));
    cache.set(k, hit);
    if (kind === 'f') {
      fullOrder.push(k);
      while (fullOrder.length > MAX_FULL_CACHED) cache.delete(fullOrder.shift()!);
    }
  }
  return hit;
}

/** Für Tests: alles Geladene vergessen. */
export function resetAlbumCache(): void {
  cache.clear();
  fullOrder.length = 0;
}

/**
 * Nimmt ein eigenes Bild wieder aus dem Album. Vorschau und volle Fassung
 * sind danach weg; das eigene Original auf dem Gerät bleibt.
 */
export async function removeShared(photo: Photo): Promise<void> {
  const share = photo.share;
  if (!share || share.state === 'removed') return;
  if (share.state === 'queued') return dropShare(photo);
  await withTimeout(
    update(ref(getDb(), `albums/${share.album}`), {
      [`i/${share.ph}`]: null,
      [`t/${share.ph}`]: null,
      [`f/${share.ph}`]: null,
      [`x/${share.ph}`]: share.token,
    }),
    NO_NET,
  );
  useFilm.getState().setShareState(photo.id, 'removed');
  cache.delete(`${share.album}/t/${share.ph}`);
  cache.delete(`${share.album}/f/${share.ph}`);
}
