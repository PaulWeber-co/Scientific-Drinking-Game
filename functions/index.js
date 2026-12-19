const { onSchedule } = require('firebase-functions/scheduler');
const { initializeApp } = require('firebase-admin/app');
const { getDatabase } = require('firebase-admin/database');

initializeApp();

/**
 * Löscht jede Lobby, deren `meta/expiresAt` vorbei ist. Die Realtime
 * Database kennt kein Ablaufdatum: ohne diesen Job blieben Namen und
 * Spielstände abgelaufener Lobbys für immer liegen. Lobbys ohne
 * `expiresAt` sortiert die Abfrage zuerst ein – sie gehen mit.
 */
async function removeExpiredLobbies(db, now) {
  const snap = await db.ref('lobbies').orderByChild('meta/expiresAt').endAt(now).get();
  const gone = {};
  snap.forEach((lobby) => {
    gone[lobby.key] = null;
  });
  if (Object.keys(gone).length > 0) await db.ref('lobbies').update(gone);
  return Object.keys(gone).length;
}

/** So lange darf ein Profilbild in keiner Runde auftauchen, bevor es geht. */
const AVATAR_IDLE_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * Löscht Profilbilder, die 90 Tage in keiner Runde mehr waren. Jedes Gerät
 * meldet sein Bild höchstens einmal am Tag als benutzt (`seen`); wer die App
 * nicht mehr öffnet, verschwindet so von selbst. Geleerte Einträge (Bild
 * entfernt oder ersetzt) haben kein Bild mehr und gehen auf demselben Weg.
 */
async function removeStaleAvatars(db, now) {
  const snap = await db.ref('avatars').orderByChild('seen').endAt(now - AVATAR_IDLE_MS).get();
  const gone = {};
  snap.forEach((avatar) => {
    gone[avatar.key] = null;
  });
  if (Object.keys(gone).length > 0) await db.ref('avatars').update(gone);
  return Object.keys(gone).length;
}

/** So viele Alben räumt ein Lauf höchstens ab; der Rest kommt eine Stunde später. */
const ALBUMS_PER_RUN = 50;

/**
 * Löscht gemeinsame Alben, deren `albumMeta/<id>/expiresAt` vorbei ist –
 * also spätestens eine Woche nach dem Abend. Erst die Bilder, dann der
 * Eintrag in `albumMeta`: Bricht der Lauf mittendrin ab, findet der
 * nächste das Album wieder. Ohne `albumMeta` lässt sich in ein Album nichts
 * mehr schreiben (siehe Regeln), es kann also nicht nachwachsen.
 */
async function removeExpiredAlbums(db, now) {
  const snap = await db
    .ref('albumMeta')
    .orderByChild('expiresAt')
    .endAt(now)
    .limitToFirst(ALBUMS_PER_RUN)
    .get();
  const ids = [];
  snap.forEach((album) => {
    ids.push(album.key);
  });
  for (const id of ids) {
    // Einzeln: ein Album kann ein paar MB groß sein.
    await db.ref(`albums/${id}`).remove();
    await db.ref(`albumMeta/${id}`).remove();
  }
  return ids.length;
}

exports.removeExpiredLobbies = removeExpiredLobbies;
exports.removeStaleAvatars = removeStaleAvatars;
exports.removeExpiredAlbums = removeExpiredAlbums;

exports.cleanupLobbies = onSchedule(
  { schedule: 'every 60 minutes', region: 'europe-west1' },
  async () => {
    const db = getDatabase();
    const now = Date.now();
    await removeExpiredLobbies(db, now);
    await removeStaleAvatars(db, now);
    await removeExpiredAlbums(db, now);
  },
);
