import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  get,
  onDisconnect,
  onValue,
  push,
  ref,
  remove,
  runTransaction,
  set,
  update,
} from 'firebase/database';
import {
  getDb,
  HEARTBEAT_MS,
  HOST_TAKEOVER_MS,
  LOBBY_TTL_MS,
  PLAYER_STALE_MS,
  withTimeout,
} from '../../lib/firebase';
import { deviceId, lobbyCode, uid } from '../../lib/id';
import type { IconName } from '../../components/icons';
import { colorFor, isAvatarColor, type AvatarColor } from '../../components/ui/Avatar';
import { bacZone, estimateBac } from '../../engine/bac';
import { findDrink } from '../../engine/drinks';
import { makeDrinkEvent } from '../../engine/sips';
import { knownAvatarId, retireIfReplaced, syncOwnAvatar, useAvatarImages } from './avatars';
import { useAlbumKeys } from '../album/useAlbumKeys';
import type { WrappedKey } from '../album/crypto';
import type { BacZone, DrinkEvent, Profile } from '../../engine/types';
import type { GameAction, GameActionInput, GamePlayer } from '../../games/types';
import { getLoadedGame, loadGame } from '../../games/registry';
import { createQueue } from './hostQueue';
import { gamePlayersForRound } from './roundPlayers';
import { remainingHistory, useBacEvents, usePlayer } from '../../store/player';
import { useFilm } from '../../store/film';
import { useApp } from '../../store/app';

export type PartyMode = 'local' | 'online';
export type PartyStatus = 'lobby' | 'playing';
export type Connection = 'idle' | 'connecting' | 'online' | 'offline' | 'error';

interface RemotePlayer {
  id: string;
  name: string;
  color: AvatarColor;
  drinkIcon?: IconName;
  joinedAt: number;
  lastSeen: number;
  online?: boolean;
  ready?: boolean;
  /** Übernimmt heute den Heimweg. */
  driver?: boolean;
  /** Nur die grobe Pegel-Zone – nie ein Zahlenwert. */
  zone?: BacZone;
  /** Verbrauchte Bilder des gemeinsamen Films – eine Zahl, nie ein Bild. */
  shots?: number;
  /** Kennung des Profilbilds unter `avatars/` – das Bild selbst liegt nicht in der Lobby. */
  avatar?: string;
  /** Öffentlicher Schlüssel des Geräts – für die Weitergabe des Album-Schlüssels. */
  pub?: string;
}

interface LobbySnapshot {
  meta?: {
    code: string;
    host: string;
    status?: PartyStatus;
    gameId?: string;
    /** Wer die aktuelle Runde gestartet hat – für die Einladung an die anderen. */
    startedBy?: string;
    startedAt?: number;
    /** Einstellungen des gemeinsamen Films – nur Zahlen, nie ein Bild. */
    film?: { rolls: number; developAfterH: number };
    /** Kennung des gemeinsamen Albums – siehe `features/album`. */
    album?: string;
    createdAt: number;
    updatedAt?: number;
    expiresAt: number;
  };
  players: Record<string, RemotePlayer>;
  /**
   * Profilbilder älterer App-Stände: kleine JPEG-Data-URL je Gerät, direkt in
   * der Lobby. Neue Stände schreiben hier nichts mehr, lesen es aber weiter,
   * damit gemischte Runden niemanden verlieren.
   */
  avatars?: Record<string, string>;
  /** Verpackte Album-Schlüssel je Gerät – nur der Empfänger kann sie öffnen. */
  keys?: Record<string, WrappedKey>;
  /** Der Spielstand liegt als JSON-String in der Datenbank – siehe encodeState(). */
  /** `build`: Fingerabdruck der Spiellogik des Hosts. Fehlt bei älteren Ständen. */
  game?: { id: string; startedAt: number; state: string; build?: string };
}

type IncomingLobbySnapshot = Omit<LobbySnapshot, 'players'> & { players?: Record<string, unknown> };

/** Kennung einer laufenden Runde – Spiel plus Startzeit. */
type RoundKey = { id: string; startedAt: number } | null;
const sameRound = (a: RoundKey, b: RoundKey) =>
  !!a && !!b && a.id === b.id && a.startedAt === b.startedAt;

interface InboxMsg {
  by: string;
  at: number;
  action: string;
}

const KICK_WINDOW_MS = 120_000;
const NO_PLAYERS: Record<string, RemotePlayer> = {};

export interface PartyValue {
  mode: PartyMode;
  code: string | null;
  status: PartyStatus;
  connection: Connection;
  error: string | null;
  notice: string | null;
  players: GamePlayer[];
  gamePlayers: GamePlayer[];
  me: GamePlayer;
  isHost: boolean;
  gameId: string | null;
  gameState: unknown;
  /** Wer die laufende Runde gestartet hat (nur im Online-Modus gesetzt). */
  startedBy: string | null;
  startedAt: number;
  /** Film-Einstellungen der Runde; `null`, solange niemand etwas gesetzt hat. */
  film: { rolls: number; developAfterH: number } | null;
  /**
   * Das gemeinsame Album dieser Runde – nur online und erst, wenn es angelegt
   * ist. Fotos, die jetzt entstehen, gehen verschlüsselt dorthin.
   */
  albumId: string | null;
  /**
   * Der Host spielt mit anderer Spiellogik als dieses Handy. Dann kann der
   * Spielstand Felder haben, die dieser Stand nicht kennt – die Runde zeigt
   * einen Hinweis statt still Unsinn.
   */
  otherBuild: boolean;

  createOnline: () => Promise<string>;
  joinOnline: (code: string) => Promise<void>;
  startLocal: () => void;
  leave: () => void;
  removePlayer: (id: string) => void;
  addLocalPlayer: (input: { name: string; color: AvatarColor; profile: Profile; drinkId: string }) => void;
  updateLocalPlayer: (id: string, patch: Partial<GamePlayer['local']> & { name?: string; color?: AvatarColor }) => void;
  removeLocalPlayer: (id: string) => void;
  /** Entfernt alle Gäste dieses Geräts samt ihrer Körperdaten und Logs. */
  clearLocalPlayers: () => void;
  /**
   * Lädt das Spielmodul und startet dann – erst danach ist `status` 'playing'.
   * `false`, wenn der Start scheitert (Grund in `error`). Online gilt das
   * Abschicken als Start: der Schreibvorgang wartet offline auf das Netz,
   * die Runde läuft lokal trotzdem schon.
   */
  startGame: (gameId: string) => Promise<boolean>;
  /** Online nur beim Host wirksam: die Runde gehört ihm. */
  endGame: () => void;
  /** Aus der laufenden Runde in die Lobby; die anderen spielen weiter. */
  leaveRound: () => void;
  joinRound: () => void;
  /** Dieses Gerät hat die laufende Runde verlassen – Einladung nur als Leiste. */
  leftRound: boolean;
  /** Setzt Filmlänge und Entwicklungszeit für die ganze Runde (nur der Host). */
  setFilm: (patch: { rolls?: number; developAfterH?: number }) => void;
  dispatch: (action: GameActionInput) => void;
  /**
   * `at` datiert zurück (Nachtrag „ich hatte schon zwei"), `drinkId` bucht
   * auf ein anderes Getränk als das eingestellte (halbes Glas, Shot
   * zwischendurch). `volumeMl` bewahrt die exakte manuelle Menge unabhängig
   * von gerundeten Schluckzahlen. Ohne Optionen bleibt es der Weg der Spiele.
   * Gibt die Eintrags-ID zurück, damit Rückgängig genau diese Buchung trifft.
   */
  logSipsFor: (
    playerId: string,
    sips: number,
    source?: string,
    opts?: { at?: number; drinkId?: string; volumeMl?: number },
  ) => string | void;
  /** Nimmt den letzten Eintrag dieser Person zurück – auch bei Gästen. */
  undoLastFor: (playerId: string) => void;
  /** Nimmt einen bestimmten Eintrag dieser Person heraus – auch bei Gästen. */
  removeEventFor: (playerId: string, eventId: string) => void;
}

/** Exportiert, damit Tests eine Runde ohne Firebase nachstellen können. */
export const PartyCtx = createContext<PartyValue | null>(null);

export function useParty(): PartyValue {
  const ctx = useContext(PartyCtx);
  if (!ctx) throw new Error('useParty muss innerhalb von <PartyProvider> benutzt werden');
  return ctx;
}

/** Wie `useParty`, aber ohne Provider `null` statt eines Fehlers. */
export function usePartyOptional(): PartyValue | null {
  return useContext(PartyCtx);
}

export function PartyProvider({ children }: { children: ReactNode }) {
  const profile = usePlayer((s) => s.profile);
  const currentDrinkId = usePlayer((s) => s.currentDrinkId);
  const customDrinks = usePlayer((s) => s.customDrinks);
  const logEvent = usePlayer((s) => s.logEvent);
  const undoLast = usePlayer((s) => s.undoLast);
  const removeEvent = usePlayer((s) => s.removeEvent);
  const log = useBacEvents();
  const setLastLobbyCode = useApp((s) => s.setLastLobbyCode);

  const myId = useMemo(() => deviceId(), []);
  const [mode, setMode] = useState<PartyMode>('local');
  const [code, setCode] = useState<string | null>(null);
  const [connection, setConnection] = useState<Connection>('idle');
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [snapshot, setSnapshot] = useState<LobbySnapshot | null>(null);

  // --- Lokaler Modus (Pass & Play auf einem Gerät) ---
  // Die Runde überlebt ein Neuladen, aber nicht das Schließen des Tabs:
  // Gastdaten gehören niemandem dauerhaft auf dieses Gerät.
  const [localPlayers, setLocalPlayers] = useState<GamePlayer[]>(loadLocalPlayers);
  const [localGameId, setLocalGameId] = useState<string | null>(null);
  const [localGameState, setLocalGameState] = useState<unknown>(null);
  const [localStatus, setLocalStatus] = useState<PartyStatus>('lobby');

  useEffect(() => usePlayer.subscribe((state, previous) => {
    if (previous.nightStartedAt === null || state.nightStartedAt !== null) return;
    // Der Abschluss betrifft das ganze geteilte Handy. Die Tischübersicht
    // beginnt frisch; die Dosierung muss alten Alkohol weiter berücksichtigen.
    setLocalPlayers((players) => players.map((p) => {
      if (!p.local) return p;
      return {
        ...p,
        local: {
          ...p.local,
          log: [],
          carryoverLog: remainingHistory(
            [...(p.local.carryoverLog ?? []), ...p.local.log],
            p.local.profile,
          ),
        },
      };
    }));
  }), []);

  const myDrink = findDrink(currentDrinkId, customDrinks);
  // Nur die ZAHL der verbrauchten Bilder geht in die Runde, nie ein Bild.
  const myShots = useFilm((s) => s.mine);

  // Für den Heartbeat: aktuelle Werte ohne das Abo neu aufzubauen.
  const liveRef = useRef({ profile, log, drink: myDrink, shots: myShots });
  liveRef.current = { profile, log, drink: myDrink, shots: myShots };

  const me: GamePlayer = useMemo(
    () => ({
      id: myId,
      name: profile?.name || 'Du',
      color: profile?.color ?? 'indigo',
      // Auf dem eigenen Gerät immer das Original; die anderen bekommen eine
      // kleine Kopie über `avatars/` – siehe `./avatars.ts`.
      photo: profile?.photo,
      drinkIcon: myDrink.icon,
      driver: profile?.designatedDriver ?? false,
      online: true,
      isHost: mode === 'local' ? true : snapshot?.meta?.host === myId,
    }),
    [
      myId,
      profile?.name,
      profile?.color,
      profile?.photo,
      profile?.designatedDriver,
      myDrink.icon,
      mode,
      snapshot?.meta?.host,
    ],
  );

  const isHost = mode === 'local' ? true : snapshot?.meta?.host === myId;

  // Bilder der anderen: nur Kennungen in der Lobby, jedes Bild wird einmal
  // geladen und auf dem Gerät aufgehoben.
  const avatarIds = useMemo(
    () => Object.values(snapshot?.players ?? {})
      .filter((p) => p.id !== myId && typeof p.avatar === 'string')
      .map((p) => p.avatar as string),
    [snapshot?.players, myId],
  );
  const avatarImages = useAvatarImages(avatarIds, connection);

  const players = useMemo(
    () => mode === 'local'
      ? [me, ...localPlayers]
      : onlinePlayers(snapshot, myId, profile?.photo, avatarImages),
    [mode, me, localPlayers, snapshot, myId, profile?.photo, avatarImages],
  );

  const gamePlayers = useMemo(
    () => (mode === 'local' ? players : gamePlayersForRound(players, snapshot?.players ?? {})),
    [mode, players, snapshot],
  );

  const status: PartyStatus =
    mode === 'local' ? localStatus : (snapshot?.meta?.status ?? 'lobby');
  const gameId = mode === 'local' ? localGameId : (snapshot?.meta?.gameId ?? null);
  // Sobald eine Runde ein Spiel zeigt, das Modul holen – auch auf Geräten,
  // die nicht gestartet haben, und nach einer Host-Übernahme.
  useEffect(() => {
    if (gameId) loadGame(gameId).catch(() => {});
  }, [gameId]);
  const startedBy = mode === 'local' ? null : (snapshot?.meta?.startedBy ?? null);
  const startedAt = mode === 'local' ? 0 : (snapshot?.meta?.startedAt ?? 0);
  const film = mode === 'local' ? null : (snapshot?.meta?.film ?? null);
  const remoteStateRaw = snapshot?.game?.state ?? null;
  const remoteState = useMemo(() => decodeState(remoteStateRaw), [remoteStateRaw]);
  const gameState = mode === 'local' ? localGameState : remoteState;

  // ---------- Online: Verbindung ----------
  const lobbyRef = useCallback((c: string, path = '') => ref(getDb(), `lobbies/${c}${path}`), []);
  const snapshotRef = useRef<LobbySnapshot | null>(null);
  const presenceRef = useRef<{
    code: string;
    lastSeen: number;
    listed: boolean;
  } | null>(null);

  const deletePlayer = useCallback(
    (c: string, id: string) =>
      update(lobbyRef(c), { [`players/${id}`]: null, [`avatars/${id}`]: null }),
    [lobbyRef],
  );

  const cancelPresenceDisconnect = useCallback((c: string) => {
    // Sonst meldet der Server beim nächsten Verbindungsabbruch noch
    // die alte Anwesenheit ab, obwohl das Gerät die Lobby verlassen hat.
    onDisconnect(lobbyRef(c, `/players/${myId}`)).cancel().catch(() => {});
  }, [lobbyRef, myId]);

  const startLocal = useCallback(() => {
    presenceRef.current = null;
    snapshotRef.current = null;
    setMode('local');
    setCode(null);
    setSnapshot(null);
    setConnection('idle');
    setError(null);
  }, []);

  const resetLobby = useCallback((lastCode: string | null) => {
    startLocal();
    setLocalStatus('lobby');
    setLocalGameId(null);
    setLocalGameState(null);
    setLastLobbyCode(lastCode);
  }, [startLocal, setLastLobbyCode]);

  const enterOnline = useCallback((c: string, lastSeen: number) => {
    const presence = presenceRef.current;
    if (presence?.code === c && snapshotRef.current) {
      presence.lastSeen = Math.max(presence.lastSeen, lastSeen);
    } else {
      presenceRef.current = { code: c, lastSeen, listed: false };
      snapshotRef.current = null;
      setSnapshot(null);
    }
    setMode('online');
    setCode(c);
    setLastLobbyCode(c);
    setNotice(null);
  }, [setLastLobbyCode]);

  const writeMe = useCallback(
    async (c: string, lastSeen: number, joinedAt?: number) => {
      await update(lobbyRef(c, `/players/${myId}`), {
        id: myId,
        name: (profile?.name || 'Spieler').slice(0, 24),
        color: profile?.color ?? 'indigo',
        drinkIcon: myDrink.icon,
        driver: profile?.designatedDriver ?? false,
        lastSeen,
        online: true,
        // Liegt das Bild schon in der Datenbank, steht es sofort in der Runde.
        avatar: knownAvatarId(profile?.photo),
        ...(joinedAt === undefined ? {} : { joinedAt }),
      });
    },
    [lobbyRef, myId, profile?.name, profile?.color, profile?.designatedDriver, profile?.photo, myDrink.icon],
  );

  const createOnline = useCallback(async (): Promise<string> => {
    setConnection('connecting');
    setError(null);
    try {
      let c = lobbyCode();
      let free = false;
      for (let attempt = 0; attempt < 6 && !free; attempt++) {
        if (attempt > 0) c = lobbyCode();
        const existing = await withTimeout(get(lobbyRef(c, '/meta')), OFFLINE_MSG);
        // Auch eine abgelaufene Lobby ist belegt: die Security Rules sperren
        // jeden Schreibzugriff auf sie, ein `set` darauf endete in
        // permission_denied. Nach sechs belegten Codes wurde vorher außerdem
        // ein siebter ungeprüft benutzt.
        free = !existing.exists();
      }
      if (!free) throw new Error('Gerade ist kein freier Lobby-Code zu finden. Versuch es gleich noch einmal.');
      const now = Date.now();
      await withTimeout(set(lobbyRef(c), {
        meta: {
          code: c,
          host: myId,
          status: 'lobby',
          createdAt: now,
          updatedAt: now,
          expiresAt: now + LOBBY_TTL_MS,
        },
        players: {
          [myId]: {
            id: myId,
            name: (profile?.name || 'Spieler').slice(0, 24),
            color: profile?.color ?? 'indigo',
            drinkIcon: myDrink.icon,
            driver: profile?.designatedDriver ?? false,
            joinedAt: now,
            lastSeen: now,
            online: true,
            ...(knownAvatarId(profile?.photo) ? { avatar: knownAvatarId(profile?.photo) } : {}),
          },
        },
      }), OFFLINE_MSG);
      enterOnline(c, now);
      return c;
    } catch (e) {
      setConnection('error');
      setError(describe(e));
      throw e;
    }
  }, [
    lobbyRef,
    myId,
    profile?.name,
    profile?.color,
    profile?.designatedDriver,
    profile?.photo,
    myDrink.icon,
    enterOnline,
  ]);

  const joinOnline = useCallback(
    async (raw: string) => {
      const c = raw.trim().toUpperCase();
      setConnection('connecting');
      setError(null);
      try {
        // Der Code landet im Datenbankpfad. Ohne diese Prüfung liefe ein
        // kaputter Einladungslink in einen Pfadfehler des SDK oder in die
        // irreführende Meldung, die Security Rules fehlten.
        if (!LOBBY_CODE_RE.test(c)) throw new Error('Diese Lobby gibt es nicht (mehr).');
        const metaSnap = await withTimeout(get(lobbyRef(c, '/meta')), OFFLINE_MSG);
        if (!metaSnap.exists()) throw new Error('Diese Lobby gibt es nicht (mehr).');
        if ((metaSnap.val()?.expiresAt ?? 0) < Date.now())
          throw new Error('Diese Lobby ist abgelaufen.');
        const existing = await withTimeout(get(lobbyRef(c, `/players/${myId}`)), OFFLINE_MSG);
        const now = Date.now();
        await withTimeout(writeMe(c, now, isCompleteRemotePlayer(existing.val()) ? undefined : now), OFFLINE_MSG);
        enterOnline(c, now);
      } catch (e) {
        setConnection('error');
        setError(describe(e));
        throw e;
      }
    },
    [lobbyRef, myId, writeMe, enterOnline],
  );

  // Verbindungsstatus der Datenbank beobachten – auf Partys bricht WLAN staendig weg.
  useEffect(() => {
    if (mode !== 'online') return;
    const unsub = onValue(ref(getDb(), '.info/connected'), (snap) => {
      setConnection(snap.val() === true ? 'online' : 'offline');
    });
    return () => unsub();
  }, [mode, code]);

  // Live-Abo auf die Lobby
  useEffect(() => {
    if (mode !== 'online' || !code) return;
    const unsub = onValue(
      lobbyRef(code),
      (snap) => {
        const presence = presenceRef.current;
        if (presence?.code !== code) return;
        const val = snap.val() as IncomingLobbySnapshot | null;
        if (!val || !val.meta) {
          snapshotRef.current = null;
          setSnapshot(null);
          setError('Die Lobby wurde geschlossen.');
          setConnection('error');
          return;
        }
        // Ein lokales Teil-Update kann nach dem Löschen kurz ohne Identität auftauchen.
        const players = Object.fromEntries(Object.entries(val.players ?? {}).filter(
          (entry): entry is [string, RemotePlayer] => isCompleteRemotePlayer(entry[1]),
        ));
        if (players[myId]) {
          presence.listed = true;
        } else if (presence.listed) {
          // Das Aufräumen greift erst nach 270 Sekunden. Nach längerer Stille
          // kann das Gerät den Grund für den fehlenden Eintrag nicht erkennen.
          const kicked = Date.now() - presence.lastSeen < KICK_WINDOW_MS;
          resetLobby(kicked ? null : code);
          cancelPresenceDisconnect(code);
          setNotice(kicked
            ? 'Der Host hat dich aus der Runde genommen. Mit dem Code kannst du wieder beitreten.'
            : 'Du warst eine Weile weg und bist nicht mehr in der Runde.');
          return;
        }
        // Die Inbox kann ankommen, bevor React die neue Spielerliste rendert.
        const next = { ...val, players };
        snapshotRef.current = next;
        setSnapshot(next);
        setError(null);
      },
      (err) => {
        setConnection('error');
        setError(describe(err));
      },
    );
    return () => unsub();
  }, [mode, code, lobbyRef, myId, resetLobby, cancelPresenceDisconnect]);

  // Firebase vergisst eine onDisconnect-Anweisung, sobald sie einmal
  // gefeuert hat. Deshalb nach JEDEM Wiederverbinden neu anmelden.
  useEffect(() => {
    if (mode !== 'online' || !code || connection !== 'online') return;
    onDisconnect(lobbyRef(code, `/players/${myId}`)).update({ online: false }).catch(() => {});
  }, [mode, code, connection, myId, lobbyRef]);

  // Profilbild für Mitspieler: einmal hochladen, danach steht in jeder Runde
  // nur noch die Kennung. Wer sein Bild ersetzt oder entfernt, dessen alte
  // Kopie verschwindet sofort aus der Datenbank – auch ohne Lobby.
  const myPhoto = profile?.photo;
  useEffect(() => retireIfReplaced(myPhoto), [myPhoto]);

  const listedAvatar = snapshot?.players[myId]?.avatar ?? null;
  const listed = !!snapshot?.players[myId];
  useEffect(() => {
    if (mode !== 'online' || !code || connection !== 'online' || !listed) return;
    let aktiv = true;
    syncOwnAvatar(myPhoto)
      .then((id) => {
        if (!aktiv || presenceRef.current?.code !== code || id === listedAvatar) return;
        return update(lobbyRef(code, `/players/${myId}`), { avatar: id });
      })
      .catch(() => {});
    return () => {
      aktiv = false;
    };
  }, [mode, code, connection, listed, myId, lobbyRef, myPhoto, listedAvatar]);

  // Gemeinsames Album: Kennung in der Lobby, Schlüssel nur auf den Geräten.
  useAlbumKeys({
    active: mode === 'online' && !!code && connection === 'online' && listed,
    code,
    myId,
    isHost,
    albumId: snapshot?.meta?.album,
    players: snapshot?.players ?? NO_PLAYERS,
    keys: snapshot?.keys,
  });
  const albumId = mode === 'online' ? (snapshot?.meta?.album ?? null) : null;

  // Wer die Runde verlässt, bekommt die Einladung dazu nur noch als Leiste.
  const roundTag = gameId ? `${gameId}-${startedAt}` : null;
  const [leftTag, setLeftTag] = useState<string | null>(null);
  const leaveRound = useCallback(() => {
    setLeftTag(roundTag);
    if (mode === 'online' && code) {
      update(lobbyRef(code, `/players/${myId}`), { ready: false }).catch(() => {});
    }
  }, [roundTag, mode, code, lobbyRef, myId]);
  const joinRound = useCallback(() => {
    setLeftTag(null);
    if (mode === 'online' && code) {
      update(lobbyRef(code, `/players/${myId}`), { ready: null }).catch(() => {});
    }
  }, [mode, code, lobbyRef, myId]);
  const leftRound = roundTag !== null && leftTag === roundTag;

  // Heartbeat
  useEffect(() => {
    if (mode !== 'online' || !code) return;
    const meRef = lobbyRef(code, `/players/${myId}`);
    const beat = () => {
      const presence = presenceRef.current;
      // Beitreten und Eröffnen legen den Eintrag an. Fehlt er im aktuellen
      // Abbild, schreibt der Herzschlag nichts. Nach längerer Abwesenheit
      // kann man über den gemerkten Code bewusst wieder beitreten.
      if (presence?.code !== code || !snapshotRef.current?.players[myId]) return;
      const now = Date.now();
      const { profile: p, log: l, drink, shots } = liveRef.current;
      // Es geht nur die grobe Zone raus – kein Promillewert, kein Gewicht.
      const zone = p ? bacZone(estimateBac(l, p).bac) : 'sober';
      update(meRef, {
        lastSeen: now,
        online: true,
        zone,
        driver: p?.designatedDriver ?? false,
        drinkIcon: drink.icon,
        shots,
      }).then(() => {
        // Lokale Firebase-Ereignisse kommen schon beim Senden, vor der Bestätigung.
        presence.lastSeen = Math.max(presence.lastSeen, now);
      }).catch(() => {});
    };
    beat();
    const t = setInterval(beat, HEARTBEAT_MS);
    const onVis = () => document.visibilityState === 'visible' && beat();
    document.addEventListener('visibilitychange', onVis);
    return () => {
      clearInterval(t);
      document.removeEventListener('visibilitychange', onVis);
    };
  }, [mode, code, myId, lobbyRef]);

  // Host-Pflichten: Lobby am Leben halten, tote Spieler entfernen
  useEffect(() => {
    if (mode !== 'online' || !code || !isHost) return;
    const tick = () => {
      if (presenceRef.current?.code !== code) return;
      const now = Date.now();
      update(lobbyRef(code, '/meta'), { updatedAt: now, expiresAt: now + LOBBY_TTL_MS }).catch(
        () => {},
      );
      const ps = snapshotRef.current?.players ?? {};
      for (const p of Object.values(ps)) {
        if (p.id !== myId && now - p.lastSeen > PLAYER_STALE_MS * 3) {
          deletePlayer(code, p.id).catch(() => {});
        }
      }
    };
    tick();
    const t = setInterval(tick, HEARTBEAT_MS * 2);
    return () => clearInterval(t);
  }, [mode, code, isHost, myId, lobbyRef, deletePlayer]);

  // Host-Uebernahme, wenn der Host verschwunden ist.
  //
  // Abhängig nur davon, OB es Metadaten gibt – nicht vom Objekt selbst. Jeder
  // Herzschlag irgendeines Geräts liefert ein neues Abbild und damit ein neues
  // `meta`-Objekt; als Abhängigkeit setzte das den 20-Sekunden-Takt bei jedem
  // Herzschlag zurück, und ab zwei verbliebenen Geräten kam er nie zum Zug.
  // Gelesen wird ohnehin frisch aus `snapshotRef`.
  const hasMeta = Boolean(snapshot?.meta);
  useEffect(() => {
    if (mode !== 'online' || !code || isHost || !hasMeta) return;
    const t = setInterval(() => {
      const snap = snapshotRef.current;
      if (!snap?.meta) return;
      const host = snap.players[snap.meta.host];
      const hostGone = !host || Date.now() - host.lastSeen > HOST_TAKEOVER_MS;
      if (!hostGone) return;
      const alive = Object.values(snap.players)
        .filter((p) => Date.now() - p.lastSeen < HOST_TAKEOVER_MS)
        .sort((a, b) => a.joinedAt - b.joinedAt);
      if (alive[0]?.id !== myId) return;
      runTransaction(lobbyRef(code, '/meta/host'), (cur) =>
        cur === snap.meta!.host ? myId : cur,
      ).catch(() => {});
    }, HEARTBEAT_MS);
    return () => clearInterval(t);
  }, [mode, code, isHost, myId, lobbyRef, hasMeta]);

  const playersRef = useRef<GamePlayer[]>(players);
  playersRef.current = players;
  const avatarImagesRef = useRef(avatarImages);
  avatarImagesRef.current = avatarImages;

  // Der Host schreibt den Spielstand exklusiv – und nacheinander (Queue).
  // Zwischen Einreihen und Ausführen kann eine neue Runde starten; deshalb
  // trägt jeder Job die Runde, für die er gedacht war, und verfällt sonst.
  const hostQueue = useRef(createQueue());
  const roundKey = (): RoundKey => {
    const g = snapshotRef.current?.game;
    return g ? { id: g.id, startedAt: g.startedAt } : null;
  };

  /** Wendet Aktionen auf den aktuellen Stand an und schreibt ihn. false = nichts geschrieben. */
  const applyOnHost = useCallback(
    async (actions: GameAction[], round: RoundKey): Promise<boolean> => {
      const before = snapshotRef.current;
      if (!code || !before?.meta?.gameId || !before.game || !sameRound(round, roundKey())) {
        return false;
      }
      // Nach Host-Übernahme oder Reload kann das Modul noch fehlen – nachladen.
      const def =
        getLoadedGame(before.meta.gameId) ??
        (await loadGame(before.meta.gameId).catch(() => null));
      if (!def) return false;
      // Während des Ladens kann die Runde gewechselt haben: Snapshot und
      // Runde nach dem await erneut prüfen, sonst landet ein alter Zustand
      // in der neuen Runde.
      const cur = snapshotRef.current;
      if (!cur?.game || !sameRound(round, roundKey())) return false;
      const allowed = actions.filter((action) => isLobbySender(action.by, cur));
      if (!allowed.length) return true;
      const roster = gamePlayersForRound(
        onlinePlayers(cur, myId, liveRef.current.profile?.photo, avatarImagesRef.current), cur.players,
      );
      // Immer frisch aus dem Snapshot: die Queue garantiert, dass der vorige
      // Lauf fertig geschrieben hat, und Firebase meldet eigene Schreibungen
      // sofort lokal – so überschreibt ein zurückgekehrter Host nie, was ein
      // anderer inzwischen geschrieben hat.
      let next = decodeState(cur.game.state);
      for (const action of allowed) {
        try {
          next = def.reduce(next, action, roster);
        } catch (e) {
          console.error('Spielaktion fehlgeschlagen', e);
        }
      }
      await set(lobbyRef(code, '/game/state'), encodeState(next));
      return true;
    },
    [code, lobbyRef, myId],
  );

  // Host verarbeitet die Aktionen aller Spieler (autoritativer Reducer)
  useEffect(() => {
    if (mode !== 'online' || !code || !isHost) return;
    const inbox = lobbyRef(code, '/inbox');
    // Was schon angewendet ist, kommt in einem späteren Snapshot noch einmal
    // vorbei, bis das remove() durch ist – nicht doppelt anwenden.
    const seen = new Set<string>();
    const clearEntries = async (keys: string[]) => {
      if (presenceRef.current?.code !== code) return;
      keys.forEach((key) => seen.add(key));
      await Promise.all(keys.map((key) => remove(lobbyRef(code, `/inbox/${key}`))));
    };
    const unsub = onValue(inbox, (snap) => {
      const val = snap.val() as Record<string, InboxMsg> | null;
      if (!val) return;
      const round = roundKey();
      hostQueue.current(async () => {
        const entries = Object.entries(val)
          .filter(([k]) => !seen.has(k))
          .sort((a, b) => a[1].at - b[1].at);
        if (!entries.length) return;
        if (!round || !sameRound(round, roundKey())) {
          // Keine Runde, oder inzwischen eine andere: die Aktionen verfallen.
          await clearEntries(entries.map(([k]) => k));
          return;
        }
        const actions: GameAction[] = [];
        const rejected: string[] = [];
        const accepted: string[] = [];
        const current = snapshotRef.current;
        for (const [key, msg] of entries) {
          if (!isLobbySender(msg.by, current)) {
            rejected.push(key);
            continue;
          }
          accepted.push(key);
          try {
            const action = decodeState(msg.action) as GameAction | null;
            if (action) actions.push({ ...action, by: msg.by });
          } catch (e) {
            console.error('Spielaktion unlesbar', e);
          }
        }
        if (rejected.length) await clearEntries(rejected);
        // Klappt das Nachladen nicht, bleiben die Einträge liegen und kommen
        // beim nächsten Snapshot erneut dran.
        if (actions.length && !(await applyOnHost(actions, round))) return;
        await clearEntries(accepted);
      });
    });
    return () => unsub();
  }, [mode, code, isHost, lobbyRef, applyOnHost]);

  // ---------- Aktionen ----------
  const removePlayer = useCallback((id: string) => {
    if (mode !== 'online' || !code || id === myId || snapshotRef.current?.meta?.host !== myId) return;
    deletePlayer(code, id).catch((e) => setError(describe(e)));
  }, [mode, code, myId, deletePlayer]);

  const leave = useCallback(() => {
    presenceRef.current = null;
    if (mode === 'online' && code) {
      cancelPresenceDisconnect(code);
      // Wer als Letzter geht, nimmt die Lobby mit: sonst bliebe sie samt
      // Namen und Spielstand in der Datenbank liegen. Als „noch da" zählt,
      // wen auch der Host noch nicht als inaktiv entfernen würde.
      const now = Date.now();
      const othersLeft = Object.values(snapshotRef.current?.players ?? {}).some(
        (p) => p.id !== myId && now - p.lastSeen <= PLAYER_STALE_MS * 3,
      );
      const gone = othersLeft
        ? deletePlayer(code, myId)
        : remove(lobbyRef(code));
      gone.catch(() => {});
    }
    resetLobby(null);
  }, [mode, code, lobbyRef, myId, deletePlayer, resetLobby, cancelPresenceDisconnect]);

  const addLocalPlayer: PartyValue['addLocalPlayer'] = useCallback((input) => {
    setNotice(null);
    setLocalPlayers((prev) => [
      ...prev,
      {
        id: uid('l_'),
        name: input.name,
        color: input.color,
        drinkIcon: findDrink(input.drinkId).icon,
        driver: input.profile.designatedDriver,
        online: true,
        local: { profile: input.profile, drinkId: input.drinkId, log: [] },
      },
    ]);
  }, []);

  const updateLocalPlayer: PartyValue['updateLocalPlayer'] = useCallback((id, patch) => {
    setLocalPlayers((prev) =>
      prev.map((p) => {
        if (p.id !== id || !p.local) return p;
        const { name, color, ...localPatch } = patch as Record<string, unknown>;
        const local = { ...p.local, ...(localPatch as Partial<NonNullable<GamePlayer['local']>>) };
        return {
          ...p,
          name: (name as string) ?? p.name,
          color: (color as AvatarColor) ?? p.color,
          drinkIcon: findDrink(local.drinkId).icon,
          // Muss mitwandern: die Lobby und die Spiele lesen den Fahrer-Status
          // von hier, nicht aus dem Profil darunter.
          driver: local.profile.designatedDriver,
          local,
        };
      }),
    );
  }, []);

  const removeLocalPlayer = useCallback((id: string) => {
    setLocalPlayers((prev) => prev.filter((p) => p.id !== id));
  }, []);

  const clearLocalPlayers = useCallback(() => setLocalPlayers([]), []);

  const startGame = useCallback(
    async (id: string) => {
      // Eine laufende Online-Runde gehört dem Host: ein neues Spiel würde sie
      // für alle ersetzen. Alle anderen landen beim Aufrufer in der Runde.
      if (mode === 'online' && status === 'playing' && !isHost) return true;
      // Erst das Modul, dann der Zustand: der Host-Reducer läuft synchron und
      // darf nie auf ein Spiel treffen, das noch nicht geladen ist.
      const def = await loadGame(id).catch((e) => {
        setError(describe(e));
        return null;
      });
      if (!def || (mode === 'online' && presenceRef.current?.code !== code)) return false;
      const roster = playersRef.current;
      if (roster.length < def.minPlayers || roster.length > def.maxPlayers) {
        setError(`${def.name} ist für ${def.minPlayers} bis ${def.maxPlayers} Spieler ausgelegt.`);
        return false;
      }
      if (def.requiresOwnDevice && mode !== 'online') {
        setError(`${def.name} braucht eine Online-Lobby mit einem eigenen Handy pro Person.`);
        return false;
      }
      setError(null);
      const state = def.createState(roster);
      if (mode === 'local') {
        setNotice(null);
        setLocalGameId(id);
        setLocalGameState(state);
        setLocalStatus('playing');
        return true;
      }
      if (!code) return false;
      const now = Date.now();
      update(lobbyRef(code), {
        'meta/status': 'playing',
        'meta/gameId': id,
        'meta/startedBy': myId,
        'meta/startedAt': now,
        'meta/updatedAt': now,
        game: { id, startedAt: now, state: encodeState(state), build: __GAME_BUILD__ },
        inbox: null,
        ...Object.fromEntries(roster.map((p) => [`players/${p.id}/ready`, null])),
      }).catch((e) => setError(describe(e)));
      return true;
    },
    [mode, code, status, isHost, lobbyRef, myId],
  );

  /**
   * Filmlänge und Entwicklungszeit gelten für die ganze Runde.
   *
   * Nur der Host schreibt: sonst überschreiben sich zwei Geräte gegenseitig,
   * und die Bilder eines Abends entwickelten zu verschiedenen Zeiten.
   */
  const setFilm = useCallback(
    (patch: { rolls?: number; developAfterH?: number }) => {
      if (mode !== 'online' || !code || !isHost) return;
      const next = {
        rolls: patch.rolls ?? film?.rolls ?? 1,
        developAfterH: patch.developAfterH ?? film?.developAfterH ?? 0,
      };
      update(lobbyRef(code), { 'meta/film': next, 'meta/updatedAt': Date.now() }).catch((e) =>
        setError(describe(e)),
      );
    },
    [mode, code, isHost, film, lobbyRef],
  );

  const endGame = useCallback(() => {
    if (mode === 'local') {
      setLocalStatus('lobby');
      setLocalGameId(null);
      setLocalGameState(null);
      return;
    }
    if (!code || !isHost) return;
    update(lobbyRef(code), {
      'meta/status': 'lobby',
      'meta/gameId': null,
      'meta/startedBy': null,
      'meta/startedAt': null,
      'meta/updatedAt': Date.now(),
      game: null,
      inbox: null,
    }).catch(() => {});
  }, [mode, code, isHost, lobbyRef]);

  const dispatch = useCallback(
    (action: GameActionInput) => {
      const full: GameAction = { ...action, by: myId, at: Date.now() };
      if (mode === 'local') {
        setLocalGameState((cur: unknown) => {
          const def = localGameIdRef.current ? getLoadedGame(localGameIdRef.current) : null;
          if (!def) return cur;
          try {
            return def.reduce(cur, full, playersRef.current);
          } catch (e) {
            console.error('Spielaktion fehlgeschlagen', e);
            return cur;
          }
        });
        return;
      }
      if (!code) return;
      if (isHost) {
        // Host rechnet direkt – spart eine Rundreise. Über dieselbe
        // Warteschlange wie die Inbox, damit sich zwei Läufe nie überschreiben.
        const round = roundKey();
        hostQueue.current(() => applyOnHost([full], round).then(() => undefined));
        return;
      }
      push(lobbyRef(code, '/inbox'), {
        by: myId,
        at: Date.now(),
        action: encodeState(full),
      }).catch(() => {});
    },
    [mode, code, isHost, myId, lobbyRef, applyOnHost],
  );

  const localGameIdRef = useRef<string | null>(null);
  localGameIdRef.current = localGameId;

  useEffect(() => {
    saveLocalPlayers(localPlayers);
  }, [localPlayers]);

  const logSipsFor = useCallback(
    (
      playerId: string,
      sips: number,
      source?: string,
      opts?: { at?: number; drinkId?: string; volumeMl?: number },
    ) => {
      if (!Number.isFinite(sips) || sips <= 0) return;
      if (opts?.volumeMl !== undefined && (!Number.isFinite(opts.volumeMl) || opts.volumeMl <= 0)) {
        return;
      }
      if (playerId === myId) {
        const drink = findDrink(opts?.drinkId ?? currentDrinkId, customDrinks);
        const event = makeDrinkEvent(drink, sips, source, opts?.at, opts?.volumeMl);
        logEvent(event);
        return event.id;
      }
      const guest = playersRef.current.find((p) => p.id === playerId && p.local);
      if (!guest?.local) return;
      // Pass & Play ist EIN Gerät: die eigenen Getränke gelten auch für Gäste.
      const drink = findDrink(opts?.drinkId ?? guest.local.drinkId, customDrinks);
      const ev: DrinkEvent = makeDrinkEvent(drink, sips, source, opts?.at, opts?.volumeMl);
      usePlayer.getState().beginNight();
      setLocalPlayers((prev) =>
        prev.map((p) => {
          if (p.id !== playerId || !p.local) return p;
          return {
            ...p,
            local: {
              ...p.local,
              log: [...p.local.log, ev],
              carryoverLog: p.local.log.length
                ? p.local.carryoverLog
                : remainingHistory(p.local.carryoverLog ?? [], p.local.profile, Math.min(Date.now(), ev.at)),
            },
          };
        }),
      );
      return ev.id;
    },
    [myId, logEvent, currentDrinkId, customDrinks],
  );

  // Gäste hatten bisher keinen Rückweg: `undoLast` im Store kennt nur das
  // eigene Log. Ohne diesen Zweig ist ein Fehlgriff bei einem Gast nicht
  // mehr zu korrigieren.
  const undoLastFor = useCallback(
    (playerId: string) => {
      if (playerId === myId) {
        undoLast();
        return;
      }
      setLocalPlayers((prev) =>
        prev.map((p) =>
          p.id === playerId && p.local
            ? { ...p, local: { ...p.local, log: p.local.log.slice(0, -1) } }
            : p,
        ),
      );
    },
    [myId, undoLast],
  );

  const removeEventFor = useCallback(
    (playerId: string, eventId: string) => {
      if (playerId === myId) {
        removeEvent(eventId);
        return;
      }
      setLocalPlayers((prev) =>
        prev.map((p) =>
          p.id === playerId && p.local
            ? { ...p, local: { ...p.local, log: p.local.log.filter((e) => e.id !== eventId) } }
            : p,
        ),
      );
    },
    [myId, removeEvent],
  );

  // Ältere Hosts schreiben keinen Abdruck – dann lässt sich nichts sagen.
  const hostBuild = snapshot?.game?.build;
  const otherBuild = mode === 'online' && !!hostBuild && hostBuild !== __GAME_BUILD__;

  const value: PartyValue = {
    mode,
    code,
    status,
    connection,
    error,
    notice,
    players,
    gamePlayers,
    me,
    isHost,
    gameId,
    gameState,
    startedBy,
    startedAt,
    film,
    albumId,
    otherBuild,
    createOnline,
    joinOnline,
    startLocal,
    leave,
    removePlayer,
    addLocalPlayer,
    updateLocalPlayer,
    removeLocalPlayer,
    clearLocalPlayers,
    startGame,
    endGame,
    leaveRound,
    joinRound,
    leftRound,
    setFilm,
    dispatch,
    logSipsFor,
    undoLastFor,
    removeEventFor,
  };

  return <PartyCtx.Provider value={value}>{children}</PartyCtx.Provider>;
}

function isCompleteRemotePlayer(player: unknown): player is RemotePlayer {
  return typeof player === 'object' && player !== null
    && 'id' in player && typeof player.id === 'string'
    && 'name' in player && typeof player.name === 'string';
}

function onlinePlayers(
  snapshot: LobbySnapshot | null,
  myId: string,
  myPhoto?: string,
  images: Record<string, string> = {},
): GamePlayer[] {
  return Object.values(snapshot?.players ?? {})
    .sort((a, b) => a.joinedAt - b.joinedAt)
    .map((p) => ({
      id: p.id,
      name: p.name,
      color: isAvatarColor(p.color) ? p.color : colorFor(p.id),
      // Die EIGENE Zeile zeigt immer das lokale Original, alle anderen die
      // geladene Kopie – oder, bei älteren App-Ständen, das Bild aus der Lobby.
      photo: p.id === myId
        ? myPhoto
        : (p.avatar ? images[p.avatar] : undefined) ?? snapshot?.avatars?.[p.id],
      drinkIcon: p.drinkIcon,
      driver: p.driver === true,
      zone: p.zone,
      shots: p.shots ?? 0,
      online: p.online !== false && Date.now() - p.lastSeen < PLAYER_STALE_MS,
      isHost: snapshot?.meta?.host === p.id,
    }));
}

function isLobbySender(by: string, snapshot: LobbySnapshot | null) {
  return snapshot !== null && Object.hasOwn(snapshot.players, by);
}

const LOCAL_PLAYERS_KEY = 'sdg.local-players';

function loadLocalPlayers(): GamePlayer[] {
  try {
    const raw = sessionStorage.getItem(LOCAL_PLAYERS_KEY);
    const parsed = raw ? (JSON.parse(raw) as GamePlayer[]) : [];
    const players = Array.isArray(parsed) ? parsed.filter((p) => p?.id && p?.local) : [];
    if (usePlayer.getState().nightStartedAt !== null) return players;
    // Die 14-Stunden-Automatik läuft schon beim Laden des Spieler-Stores,
    // bevor der Provider den Abschluss abonnieren kann.
    return players.map((p) => ({
      ...p,
      local: {
        ...p.local!,
        log: [],
        carryoverLog: remainingHistory(
          [...(p.local!.carryoverLog ?? []), ...p.local!.log], p.local!.profile,
        ),
      },
    }));
  } catch {
    return [];
  }
}

function saveLocalPlayers(players: GamePlayer[]) {
  try {
    if (players.length) sessionStorage.setItem(LOCAL_PLAYERS_KEY, JSON.stringify(players));
    else sessionStorage.removeItem(LOCAL_PLAYERS_KEY);
  } catch {
    /* Privater Modus ohne Speicher – dann eben nur im Arbeitsspeicher. */
  }
}

/**
 * Spielstände gehen als JSON-String in die Datenbank.
 *
 * Die Realtime Database kennt keine leeren Arrays oder Objekte – sie speichert
 * beides als `null` und wirft `null`-Eintraege aus Arrays heraus. Ein leeres
 * Kartendeck käme also als `null` zurück und würde jedes Spiel zerlegen.
 * Als String bleibt der Zustand exakt so, wie der Reducer ihn erzeugt hat.
 */
export function encodeState(value: unknown): string {
  return JSON.stringify(value ?? null);
}

export function decodeState(raw: unknown): unknown {
  if (typeof raw !== 'string') return raw ?? null;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

/** Wie `lobbyCode()` sie erzeugt und die Security Rules sie zulassen. */
const LOBBY_CODE_RE = /^[A-Z0-9]{6}$/;

const OFFLINE_MSG =
  'Keine Verbindung zur Datenbank. Prüf dein Netz – oder spielt so lange auf einem Handy weiter.';

function describe(e: unknown): string {
  const msg = e instanceof Error ? e.message : String(e);
  if (/permission_denied/i.test(msg))
    return 'Die Datenbank verweigert den Zugriff. Sind die Security Rules aus database.rules.json hinterlegt?';
  if (/network|offline|unavailable/i.test(msg))
    return 'Keine Verbindung. Auf einer Party ist das Netz oft schlecht – kurz warten.';
  return msg;
}
