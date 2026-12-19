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

exports.removeExpiredLobbies = removeExpiredLobbies;
exports.removeStaleAvatars = removeStaleAvatars;

exports.cleanupLobbies = onSchedule(
  { schedule: 'every 60 minutes', region: 'europe-west1' },
  async () => {
    const db = getDatabase();
    const now = Date.now();
    await removeExpiredLobbies(db, now);
    await removeStaleAvatars(db, now);
  },
);
