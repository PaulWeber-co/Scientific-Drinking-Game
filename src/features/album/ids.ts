import { randomString } from '../../lib/id';

/** So stehen sie in den Security Rules – siehe `albums` in database.rules.json. */
export const ALBUM_ID_RE = /^al_[a-z0-9]{16}$/;
export const PHOTO_ID_RE = /^ph_[a-z0-9]{16}$/;

/** Rund 80 Bit Zufall: Wer die Kennung nicht aus der Runde kennt, findet das Album nicht. */
export const newAlbumId = () => `al_${randomString(16)}`;
export const newPhotoId = () => `ph_${randomString(16)}`;
/**
 * Beweis, dass ein Gerät ein Bild hochgeladen hat. Die Datenbank liest ihn
 * niemandem vor; wer ihn nennen kann, darf das Bild wieder herausnehmen.
 */
export const newOwnerToken = () => randomString(32);

/** Eine Woche – danach löscht der Aufräumjob das Album mit allen Bildern. */
export const ALBUM_TTL_MS = 7 * 24 * 60 * 60 * 1000;

/** Woran ein verschlüsselter Eintrag hängt: Album, Art und Bild. */
export const bindFor = (albumId: string, kind: 'm' | 't' | 'f' | 'kc', photoId = '') =>
  `${albumId}/${kind}/${photoId}`;
