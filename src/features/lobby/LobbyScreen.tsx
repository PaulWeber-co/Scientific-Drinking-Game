import { GroupLevel } from './GroupLevel';
import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  DEFAULT_TARGET_BAC,
  MAX_TARGET_BAC,
  MIN_AGE_ALCOHOL,
  MIN_AGE_APP,
  MIN_TARGET_BAC,
} from '../../engine/constants';
import { DRINK_CATALOG, findDrink } from '../../engine/drinks';
import type { Profile, Sex, StomachState } from '../../engine/types';
import { ColorPicker, NavBar, OptionalStepper, Segmented, Sheet, Stepper } from '../../components/ui';
import { AVATAR_COLORS, Avatar, type AvatarColor } from '../../components/ui/Avatar';
import { Icon } from '../../components/icons';
import { QrCode } from '../../components/ui/QrCode';
import { haptic } from '../../lib/haptics';
import { isNativeApp } from '../../lib/platform';
import { LEGAL } from '../../legal/site';
import { formatBac } from '../../lib/format';
import { GAMES, gamesForGroup } from '../../games/registry';
import type { GamePlayer } from '../../games/types';
import { GameCard } from '../games/GameCard';
import { useParty } from '../party/PartyContext';
import { useApp } from '../../store/app';
import { usePlayer } from '../../store/player';
import { PreloadSheet } from '../drinks/PreloadSheet';
import { LogDrinkSheet } from '../../games/shared/LogDrinkSheet';
import { formatGlassCount, tally } from '../../engine/tally';
import { useGoBack } from '../../app/navigation';
import { useSwipeBack } from '../../lib/gestures';
import { DrinkPhoto } from '../../components/ui/DrinkPhoto';

export function LobbyScreen() {
  const party = useParty();
  const nav = useNavigate();
  const { state } = useLocation();
  const returnGame = GAMES.find((game) => game.id === state?.from);
  const [joinOpen, setJoinOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);
  const [editing, setEditing] = useState<GamePlayer | null>(null);
  const [removingId, setRemovingId] = useState<string | null>(null);
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [joining, setJoining] = useState(false);
  const [copied, setCopied] = useState<'ok' | 'fehler' | null>(null);
  const [preloadMode, setPreloadMode] = useState<'local' | 'online' | null>(null);
  const [logFor, setLogFor] = useState<string | null>(null);
  const preloadAskedAt = usePlayer((s) => s.preloadAskedAt);
  const alcoholFree = usePlayer((s) => s.profile?.alcoholFree ?? false);
  const myLog = usePlayer((s) => s.log);
  const customDrinks = usePlayer((s) => s.customDrinks);
  const lastCode = useApp((s) => s.lastLobbyCode);
  // Aus einem Spiel hierher geschickt: dann ist die Runde eine Ebene über dem
  // Spiel, und Zurück – Knopf wie Wisch – führt wieder dorthin.
  const backToGame = useGoBack(returnGame ? `/spiele/${returnGame.id}` : '/');
  const swipeRef = useSwipeBack<HTMLDivElement>(backToGame, { enabled: !!returnGame });

  const online = party.mode === 'online' && !!party.code;
  const players = party.players;
  const removing = online && party.isHost && removingId !== party.me.id
    ? players.find((p) => p.id === removingId)
    : undefined;
  // Beim Wiederbeitritt soll sich das Sheet erst nach einem neuen Tipp öffnen.
  useEffect(() => {
    if (removingId !== null && !removing) setRemovingId(null);
  }, [removingId, removing]);

  // Von selbst fragt die App nur beim Beitreten einer ONLINE-Lobby – das ist
  // der eine klare Moment, an dem der Abend für diese Person beginnt.
  //
  // Im Pass-&-Play-Modus gibt es diesen Moment nicht: dort ist das Anlegen der
  // Gäste der Einstieg, und ein Sheet, das nach dem ersten Gast aufspringt,
  // unterbricht genau dabei. Deshalb steht die Frage dort als Zeile in der
  // Lobby statt als Fenster davor.
  // Ist das Online-Sheet beim Entfernen offen, gibt es beim Wechsel in den
  // lokalen Modus den Hinweis frei.
  const fragenOffen = preloadAskedAt === null && !alcoholFree;
  useEffect(() => {
    if (online && fragenOffen) setPreloadMode('online');
  }, [online, fragenOffen]);
  const suitable = gamesForGroup(players.length, online);

  // Wer wartet, schaut nicht dauernd aufs Display. Ein Beitritt ist die
  // einzige Nachricht dieses Bildschirms – und darf sich melden.
  const zuletzt = useRef(players.length);
  useEffect(() => {
    if (players.length > zuletzt.current) haptic('success');
    zuletzt.current = players.length;
  }, [players.length]);

  // In der nativen Hülle ist `location.origin` capacitor://localhost bzw.
  // http://localhost – ein Link oder QR-Code dorthin führt beim Empfänger ins
  // Nichts (siehe `lib/platform.ts`). Dann gilt die öffentliche Adresse.
  const appUrl = isNativeApp() ? LEGAL.url : `${location.origin}${location.pathname}`;
  const inviteUrl = `${appUrl}#/lobby?code=${party.code}`;

  const shareLink = () => {
    const url = inviteUrl;
    const text = `Komm in unsere Runde! Lobby-Code: ${party.code}`;
    haptic('select');
    if (navigator.share) {
      navigator.share({ title: 'Pegel', text, url }).catch(() => {});
      return;
    }
    // Ohne Teilen-Menü landet die Einladung in der Zwischenablage. Ob das
    // geklappt hat, sieht man ihr nicht an – darum steht es danach da.
    const copy = navigator.clipboard?.writeText(`${text}\n${url}`) ?? Promise.reject(new Error('keine Zwischenablage'));
    copy.then(
      () => setCopied('ok'),
      () => setCopied('fehler'),
    );
  };

  return (
    <div className="screen" ref={swipeRef}>
      <NavBar
        title="Runde"
        right={
          online ? (
            <button
              className="btn btn--plain"
              style={{ color: 'var(--red)' }}
              onClick={() => {
                haptic('warn');
                const folge = party.isHost
                  ? 'Die Person, die am längsten dabei ist, übernimmt die Runde.'
                  : 'Die anderen spielen ohne dich weiter.';
                if (confirm(`Runde ${party.code} verlassen? ${folge}`)) party.leave();
              }}
            >
              Verlassen
            </button>
          ) : null
        }
      />

      <div className="stack-6">
        {returnGame && (
          <button
            className="btn btn--plain btn--block"
            onClick={() => {
              haptic('tap');
              backToGame();
            }}
          >
            Zurück zu {returnGame.name} ›
          </button>
        )}
        {online ? (
          <section className="card card--pad-lg stack-3">
            <div className="t-upper t-center">Lobby-Code</div>
            <button className="lobbycode" onClick={shareLink} aria-label="Lobby-Code teilen">
              {party.code?.split('').map((c, i) => (
                <span key={i} className="lobbycode__char">
                  {c}
                </span>
              ))}
            </button>
            <div className="qrwrap">
              <QrCode value={inviteUrl} size={168} />
              <div className="t-caption t-center">Scannen statt tippen</div>
            </div>
            <div className={`connstate connstate--${party.connection}`}>
              <span className="connstate__dot" />
              {party.connection === 'online'
                ? 'Live verbunden · Code weitergeben'
                : party.connection === 'connecting'
                  ? 'Verbinde …'
                  : 'Offline – die App holt auf, sobald das Netz zurück ist'}
            </div>
            <button className="btn btn--glass btn--block" onClick={shareLink}>
              <Icon name="share" size={18} /> Einladung teilen
            </button>
            {copied === 'ok' && (
              <p className="t-caption t-center" role="status">
                Einladung kopiert
              </p>
            )}
            {copied === 'fehler' && (
              <p className="t-caption t-center" role="status">
                Kopieren ging nicht. Link zum Markieren: <span className="markierbar">{inviteUrl}</span>
              </p>
            )}
          </section>
        ) : (
          <section className="stack-3">
            <h1 className="t-large t-balance">Wie spielt ihr?</h1>
            <div className="lobbychoices">
              {/* Ohne Lobby ist das der laufende Zustand, keine Aktion: darum
                  kein Knopf, nur als aktuell markiert. */}
              <div className="lobbychoice lobbychoice--aktiv" aria-current="true">
                <Icon name="phone" size={24} />
                <span className="t-headline">Ein Handy für alle</span>
                <span className="t-caption">Reihum weitergeben</span>
              </div>
              <button
                className="lobbychoice pressable"
                disabled={busy}
                onClick={async () => {
                  setBusy(true);
                  try {
                    await party.createOnline();
                    haptic('success');
                  } catch {
                    /* Fehler steht in party.error */
                  } finally {
                    setBusy(false);
                  }
                }}
              >
                <Icon name="people" size={24} />
                <span className="t-headline">{busy ? 'Lobby wird erstellt …' : 'Eigene Handys'}</span>
                <span className="t-caption">Code teilen, jeder spielt mit</span>
              </button>
            </div>
            {/* gleiche Kachel wie die beiden Zustände oben – als eigener Block
                darunter, damit er als Handlungsschritt sofort ins Auge fällt. */}
            <div className="lobbychoices lobbychoices--eins">
              <button
                className="lobbychoice lobbychoice--beitreten pressable"
                disabled={busy}
                onClick={() => setJoinOpen(true)}
              >
                <Icon name="qr" size={24} />
                <span className="t-headline">Mit Code beitreten</span>
                <span className="t-caption">Du hast schon einen Code?</span>
              </button>
            </div>
            {lastCode && (
              <button
                className="btn btn--plain btn--block"
                onClick={() => party.joinOnline(lastCode).catch(() => {})}
              >
                Zurück in Lobby {lastCode}
              </button>
            )}
          </section>
        )}

        {party.notice && <div className="notice notice--neutral" role="status">{party.notice}</div>}
        {party.error && !joinOpen && <div className="notice notice--red" role="alert">{party.error}</div>}

        <GroupLevel players={players} />

        {!online && fragenOffen && players.length > 1 && (
          <button
            className="notice notice--mint row"
            style={{ textAlign: 'left', width: '100%' }}
            onClick={() => setPreloadMode('local')}
          >
            <span className="grow">Schon was getrunken, bevor es losging?</span>
            <Icon name="chevronRight" size={17} />
          </button>
        )}

        <section className="stack-3">
          <h2 className="t-title2">{players.length} Spieler</h2>
          <div className="list">
            {players.map((p) => {
              const own = p.id === party.me.id;
              // Gläser stehen in der Spielerliste, damit „wer mitspielt“ nur
              // einmal auf der Seite steht. Online gehört jedes Handy einer
              // Person: Eintragen geht dort nur für sich selbst.
              const log = own ? myLog : p.local?.log;
              const t = log?.length ? tally(log, customDrinks) : null;
              const content = (
                <>
                  <Avatar name={p.name} color={p.color} photo={p.photo} size="sm" />
                  <span className="grow">
                    <span className="t-headline" style={{ display: 'block' }}>
                      {p.name} {own && <span className="t-caption">(du)</span>}
                    </span>
                    <span className="t-caption row wrap" style={{ gap: 5 }}>
                      {p.isHost && <>Host ·</>}
                      <Icon
                        name={p.driver ? 'steering' : (p.drinkIcon ?? 'water')}
                        size={13}
                        className={p.driver ? 'drivertag' : undefined}
                      />
                      {p.driver && <span className="drivertag">Fährt heute</span>}
                      {t && (
                        <span style={{ whiteSpace: 'nowrap' }}>
                          {formatGlassCount(t.glasses)}
                          {t.rows.length === 1 && ` · ${t.rows[0].name}`}
                        </span>
                      )}
                      {p.online === false && <>· offline</>}
                    </span>
                  </span>
                </>
              );
              if (online && party.isHost && !own) {
                return (
                  <button
                    key={p.id}
                    className="list__item pressable"
                    aria-haspopup="dialog"
                    onClick={() => setRemovingId(p.id)}
                  >
                    {content}
                    <Icon name="chevronRight" className="list__chevron" size={17} />
                  </button>
                );
              }
              // Tester suchten das Eintragen beim Tipp auf den eigenen Namen.
              const openLog = () => {
                haptic('tap');
                setLogFor(p.id);
              };
              return (
                <div key={p.id} className={`list__item${p.local ? ' lobby-player-row--guest' : ''}`}>
                  {p.local ? (
                    <button
                      className="row grow pressable lobby-player-row__guest"
                      aria-haspopup="dialog"
                      onClick={() => setEditing(p)}
                    >
                      {content}
                      <Icon name="chevronRight" className="list__chevron" size={17} />
                    </button>
                  ) : own ? (
                    <button className="row grow pressable" style={{ textAlign: 'left' }} onClick={openLog}>
                      {content}
                    </button>
                  ) : (
                    <span className="row grow">{content}</span>
                  )}
                  {/* Als letztes Element steht der Glas-Knopf in allen Zeilen
                      am rechten Rand, auch neben dem Bearbeiten für Gäste. */}
                  {log && (
                    <button
                      className="btn btn--tinted btn--sm"
                      aria-label={`Getränk für ${p.name} eintragen`}
                      onClick={openLog}
                    >
                      <Icon name="plus" size={14} />
                      <Icon name={p.drinkIcon ?? 'tallGlass'} size={17} />
                    </button>
                  )}
                </div>
              );
            })}
            {/* Wie „Telefon hinzufügen" in iOS-Kontakte: das Anlegen ist die
                letzte Zeile der Liste, nicht ein Knopf darunter, der wie
                „Getränk eintragen" aussah (und umgekehrt). */}
            {!online && (
              <button
                className="list__item pressable"
                style={{ color: 'var(--brand)', width: '100%' }}
                onClick={() => setAddOpen(true)}
              >
                <Icon name="plus" size={17} /> Mitspieler hinzufügen
              </button>
            )}
          </div>
          {players.length < 2 && (
            <div className="notice notice--neutral">
              Allein geht noch nichts. Ab zwei Personen sind Spiele dabei, die volle Auswahl
              gibt es ab vier.
            </div>
          )}
        </section>

        {/* Allein steht der Hinweis schon über der Liste – eine leere
            Überschrift darunter sagte dasselbe noch einmal. */}
        {players.length >= 2 && (
          <section className="stack-3">
            <h2 className="t-title2">Passt zu euch</h2>
            {suitable.length ? (
              // Dasselbe Raster wie auf der Spielewand: Die Kachel ist 3:4 hoch,
              // untereinander gestapelt fuellt schon eine den halben Bildschirm.
              <div className="wandraster wandraster--flach">
                {/* Nur zwei Reihen: Die vollstaendige Auswahl steht einen Tab
                    weiter, hier geht es um den schnellen Einstieg. */}
                {suitable.slice(0, 6).map((g) => (
                  <GameCard
                    key={g.id}
                    game={g}
                    onClick={() => nav(`/spiele/${g.id}`)}
                  />
                ))}
              </div>
            ) : (
              <div className="notice notice--neutral">
                Für diese Gruppengröße ist noch nichts dabei. Trag mehr Spieler ein.
              </div>
            )}
          </section>
        )}
      </div>

      <JoinSheet
        open={joinOpen}
        code={code}
        setCode={setCode}
        busy={joining}
        error={party.error}
        onClose={() => setJoinOpen(false)}
        onJoin={async () => {
          if (joining) return;
          setJoining(true);
          try {
            await party.joinOnline(code);
            haptic('success');
            setJoinOpen(false);
          } catch {
            /* Fehler steht in party.error und damit im Sheet */
          } finally {
            setJoining(false);
          }
        }}
      />
      <AddPlayerSheet open={addOpen} onClose={() => setAddOpen(false)} />
      <AddPlayerSheet open={editing !== null} onClose={() => setEditing(null)} edit={editing} />
      <Sheet
        open={!!removing}
        onClose={() => setRemovingId(null)}
        title={removing && (
          <span className="row">
            <Avatar name={removing.name} color={removing.color} photo={removing.photo} />
            {removing.name}
          </span>
        )}
      >
        {removing && (
          <button
            className="btn btn--danger btn--block"
            onClick={() => {
              haptic('warn');
              if (!confirm(`${removing.name} aus der Runde nehmen? Mit dem Code kann ${removing.name} wieder beitreten.`)) return;
              party.removePlayer(removing.id);
              setRemovingId(null);
            }}
          >
            Aus der Runde nehmen
          </button>
        )}
      </Sheet>
      <PreloadSheet open={preloadMode === party.mode} onClose={() => setPreloadMode(null)} />
      <LogDrinkSheet
        open={logFor !== null}
        onClose={() => setLogFor(null)}
        players={online ? [party.me] : players}
        meId={party.me.id}
        initialPlayerId={logFor ?? undefined}
        onLog={(playerId, d, sips, at, volumeMl) =>
          party.logSipsFor(playerId, sips, 'manuell', { drinkId: d.id, at, volumeMl })
        }
      />
    </div>
  );
}

function JoinSheet({
  open,
  onClose,
  code,
  setCode,
  busy,
  error,
  onJoin,
}: {
  open: boolean;
  onClose: () => void;
  code: string;
  setCode: (v: string) => void;
  busy: boolean;
  error: string | null;
  onJoin: () => void;
}) {
  return (
    <Sheet open={open} onClose={onClose} title="Lobby beitreten">
      <div className="stack-3">
        <input
          className="input input--center"
          style={{ letterSpacing: '10px', fontSize: 30, textTransform: 'uppercase' }}
          placeholder="CODE"
          maxLength={6}
          inputMode="text"
          autoCapitalize="characters"
          value={code}
          onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))}
        />
        {/* Der Fehler gehört dorthin, wo man den Code korrigiert – nicht auf
            die Seite unter dem offenen Sheet. */}
        {error && !busy && (
          <div className="notice notice--red" role="alert">
            {error}
          </div>
        )}
        <button
          className="btn btn--brand btn--block btn--lg"
          disabled={code.length < 6 || busy}
          aria-busy={busy}
          onClick={onJoin}
        >
          {busy ? 'Beitreten …' : 'Beitreten'}
        </button>
        <p className="t-caption t-center">
          Den Code bekommst du von der Person, die die Runde gestartet hat.
        </p>
      </div>
    </Sheet>
  );
}

function AddPlayerSheet({
  open,
  onClose,
  edit,
}: {
  open: boolean;
  onClose: () => void;
  edit?: GamePlayer | null;
}) {
  const submit = useRef<(() => void) | null>(null);
  // Das Formular lebt nur, solange das Sheet offen ist: jeder neue Gast
  // startet mit frischen Standardwerten, nichts bleibt vom vorigen hängen.
  // Beim Bearbeiten sorgt der key dafür, dass die Felder zum richtigen Gast
  // gehören, auch wenn direkt danach ein anderer geöffnet wird.
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={edit ? `${edit.name} ändern` : 'Mitspieler auf diesem Handy'}
      // „Fertig" legt an – vorher schloss es nur und der Gast fehlte.
      action={{ label: 'Fertig', onClick: () => submit.current?.() }}
    >
      <GuestForm key={edit?.id ?? 'neu'} onDone={onClose} edit={edit ?? null} submitRef={submit} />
    </Sheet>
  );
}

function GuestForm({
  onDone,
  edit,
  submitRef,
}: {
  onDone: () => void;
  edit?: GamePlayer | null;
  /** Der Kopf des Sheets speichert: er ruft hierüber das Absenden auf. */
  submitRef: { current: (() => void) | null };
}) {
  const party = useParty();
  // Beim Bearbeiten stehen die gespeicherten Werte im Formular, sonst die
  // Standardwerte. Der Trink-Log des Gastes bleibt in beiden Fällen unberührt.
  const alt = edit?.local?.profile ?? null;
  const [name, setName] = useState(alt?.name ?? '');
  // Jeder neue Gast bekommt automatisch eine noch freie Avatarfarbe.
  const taken = party.players.filter((p) => p.id !== edit?.id).map((p) => p.color);
  const [color, setColor] = useState<AvatarColor>(
    () => alt?.color ?? AVATAR_COLORS.find((c) => !taken.includes(c)) ?? 'purple',
  );
  const [sex, setSex] = useState<Sex>(alt?.sex ?? 'female');
  const [weight, setWeight] = useState(alt?.weightKg ?? 65);
  const [heightCm, setHeightCm] = useState<number | undefined>(alt?.heightCm);
  const [age, setAge] = useState(alt?.age ?? 25);
  const [stomach, setStomach] = useState<StomachState>(alt?.stomach ?? 'light');
  const [targetBac, setTargetBac] = useState(alt?.targetBac ?? DEFAULT_TARGET_BAC);
  // Die Spielweise steuert die benoetigten Fragen; versteckte Eingaben
  // bleiben beim Wechsel erhalten, etwa beim Bearbeiten eines Gastes.
  const [alcoholFree, setAlcoholFree] = useState(alt?.alcoholFree ?? false);
  const [driver, setDriver] = useState(alt?.designatedDriver ?? false);
  const [drinkId, setDrinkId] = useState(edit?.local?.drinkId ?? 'beer-pils');
  const effectiveDry = alcoholFree || driver || age < MIN_AGE_ALCOHOL;
  const mode = driver ? 'driver' : effectiveDry ? 'dry' : 'alcohol';
  const setMode = (next: string) => {
    setDriver(next === 'driver');
    setAlcoholFree(next !== 'alcohol');
  };

  const submit = () => {
    // Bewusst kein Spread aus dem eigenen Profil: ein Gast erbt nichts vom
    // Host. Alles, was das Formular nicht fragt, ist ein App-Standardwert.
    const profile: Profile = {
      name: name.trim() || 'Gast',
      color,
      sex,
      age,
      weightKg: weight,
      heightCm,
      stomach,
      targetBac,
      alcoholFree: effectiveDry,
      designatedDriver: driver,
    };
    const drink = effectiveDry ? 'soft' : drinkId;
    if (edit) party.updateLocalPlayer(edit.id, { name: profile.name, color, profile, drinkId: drink });
    else party.addLocalPlayer({ name: profile.name, color, profile, drinkId: drink });
    haptic('success');
    onDone();
  };
  submitRef.current = submit;

  const who = name.trim() || 'Der Gast';

  return (
    <div className="stack">
      <p className="t-sub t-balance">
        {edit
          ? 'Änderungen gelten ab der nächsten Ansage. Was diese Person heute schon getrunken hat, bleibt erhalten.'
          : 'Für Pass-&-Play: Die App rechnet auch für diese Person die richtige Menge aus. Was du nicht angibst, rechnet sie mit Standardwerten. Alles bleibt auf diesem Gerät und wird beim Schließen der App nicht gespeichert.'}
      </p>
      <input className="input" aria-label="Name" placeholder="Name" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
      <div className="row" style={{ justifyContent: 'center' }}>
        <Avatar name={name || 'Gast'} color={color} size="lg" />
      </div>
      <ColorPicker value={color} onChange={setColor} />

      <div className="field" role="group" aria-label="Alter">
        <span className="field__label">Alter</span>
        <Stepper label="Alter" value={age} onChange={setAge} min={MIN_AGE_APP} max={99} unit="Jahre" />
      </div>
      <div className="field" role="group" aria-label="Spielweise">
        <span className="field__label">Wie spielt {name.trim() || 'die Person'} heute?</span>
        <Segmented
          value={mode}
          onChange={setMode}
          options={[
            ...(age >= MIN_AGE_ALCOHOL ? [{ value: 'alcohol', label: 'Mit Alkohol' }] : []),
            { value: 'dry', label: 'Alkoholfrei' },
            { value: 'driver', label: 'Ich fahre' },
          ]}
        />
      </div>
      {effectiveDry ? (
        <div className="notice notice--neutral">{driver ? `${who} fährt heute und trinkt alkoholfrei mit.` : age < MIN_AGE_ALCOHOL ? `Unter ${MIN_AGE_ALCOHOL}: ${who} trinkt alkoholfrei mit.` : `${who} trinkt alkoholfrei mit.`}</div>
      ) : (
        <>
          <div className="list-header t-upper">Körperdaten</div>
          <Segmented<Sex> value={sex} onChange={setSex} options={[
            { value: 'male', label: 'Männlich' }, { value: 'female', label: 'Weiblich' }, { value: 'diverse', label: 'Divers' },
          ]} />
          <div className="field" role="group" aria-label="Gewicht">
            <span className="field__label">Gewicht</span>
            <Stepper label="Gewicht" value={weight} onChange={setWeight} min={35} max={200} unit="kg" />
          </div>
          <div className="field" role="group" aria-label="Körpergröße">
            <span className="field__label">Körpergröße (optional)</span>
            <OptionalStepper label="Körpergröße" value={heightCm} onChange={setHeightCm} defaultValue={175}
              addLabel="+ Körpergröße angeben (genauer)" removeLabel="Ohne Körpergröße rechnen"
              min={140} max={215} unit="cm" />
          </div>
          <div className="field">
            <span className="field__label">Magen</span>
            <Segmented<StomachState> value={stomach} onChange={setStomach} options={[
              { value: 'empty', label: 'Leer' }, { value: 'light', label: 'Snack' }, { value: 'full', label: 'Satt' },
            ]} />
          </div>
          <div className="field">
            <span className="field__label">Getränk: {findDrink(drinkId).name}</span>
            <div className="drinkgrid">
              {DRINK_CATALOG.filter((d) => d.abvPercent > 0).map((d) => (
                <button
                  key={d.id}
                  className={`drinktile pressable ${drinkId === d.id ? 'drinktile--on' : ''}`}
                  aria-pressed={drinkId === d.id}
                  onClick={() => setDrinkId(d.id)}
                >
                  <DrinkPhoto id={d.id} fallback={d.icon} />
                  <span className="drinktile__name">{d.name}</span>
                </button>
              ))}
            </div>
          </div>
          <div className="targetpick">
            <div className="t-upper">Zielpegel</div>
            <div className="targetpick__value t-mono-num">{formatBac(targetBac)}</div>
            <input
              className="slider"
              type="range"
              aria-label="Zielpegel"
              min={MIN_TARGET_BAC * 100}
              max={MAX_TARGET_BAC * 100}
              step={5}
              value={targetBac * 100}
              onChange={(e) => setTargetBac(Number(e.target.value) / 100)}
            />
          </div>
        </>
      )}
      {edit && (
        <button
          className="btn btn--danger btn--block"
          onClick={() => {
            haptic('warn');
            if (!confirm(`${edit.name} entfernen? Dabei gehen alle für ${edit.name} eingetragenen Getränke verloren.`)) return;
            party.removeLocalPlayer(edit.id);
            onDone();
          }}
        >
          Entfernen
        </button>
      )}
    </div>
  );
}
