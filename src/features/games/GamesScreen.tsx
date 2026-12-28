import { useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { getGame, visibleGames } from '../../games/registry';
import { TAG_LABEL, type GameTag } from '../../games/types';
import { HeatIcons, Icon } from '../../components/icons';
import { GameCard } from './GameCard';
import { CustomCards } from './CustomCards';
import { SpicyToggle } from './SpicyToggle';
import { LENGTH_LABEL, baseFor, roundGoal } from '../../games/shared/rounds';
import { haptic } from '../../lib/haptics';
import { Segmented, Sheet, Stepper, Toggle } from '../../components/ui';
import { Avatar } from '../../components/ui/Avatar';
import { ZONE_META, bacZone } from '../../engine/bac';
import { formatBac } from '../../lib/format';
import { useLiveBac } from '../bac/useLiveBac';
import { usePlayer } from '../../store/player';
import { useParty } from '../party/PartyContext';
import { effectiveUndercoverCount } from '../../games/undercover/meta';
import { defaultUndercoverRules, useApp, type GameLength } from '../../store/app';
import { Link } from 'react-router-dom';
import { useGoBack } from '../../app/navigation';
import { useSwipeBack } from '../../lib/gestures';
import { QuickGuests } from '../lobby/QuickGuests';

/**
 * Abschnitte statt Filterzeile: Ein Filter kann angeschaltet bleiben, dann
 * fehlen scheinbar Spiele. Hier ist immer alles da, man scrollt nur.
 *
 * Zwei getrennte Reihenfolgen, weil sie Verschiedenes leisten:
 *
 * ZUORDNUNG geht von speziell nach allgemein. Die Tags überlappen stark –
 * `reden` und `handy-weg` treffen auf über die Hälfte der Spiele zu. Stünde
 * einer davon vorn, sammelte er fast alles ein und die kleinen Gruppen
 * blieben leer (Ring of Fire landete unter „Handy weg" statt bei „Karten").
 * `handy-weg` und `schnell` tauchen gar nicht auf: Sie beschreiben fast
 * jedes Spiel und trennen darum nichts.
 *
 * ANZEIGE stellt die bekannten Klassiker nach oben – wer die App öffnet,
 * sucht meist „Wahrheit oder Pflicht", nicht „Meme-Duell".
 */
const SICHTBAR = visibleGames();
const ZUORDNUNG: GameTag[] = ['karten', 'bewegung', 'kreativ', 'geheim', 'reden'];
const ANZEIGE: GameTag[] = ['reden', 'geheim', 'karten', 'bewegung', 'kreativ'];
const GRUPPEN_TITEL: Partial<Record<GameTag, string>> = {
  reden: 'Klassiker zum Reden',
  geheim: 'Geheime Rollen',
  karten: 'Mit Karten',
  bewegung: 'Schnell und laut',
  kreativ: 'Kreativ',
};

export function GamesScreen() {
  const nav = useNavigate();
  const party = useParty();
  const profile = usePlayer((s) => s.profile);
  const recent = useApp((s) => s.recentGames);
  const { estimate } = useLiveBac();
  const count = party.players.length;

  const abschnitte = useMemo(() => {
    const zuletzt = recent.map((id) => SICHTBAR.find((g) => g.id === id)).filter((g) => !!g);
    // Jedes Spiel erscheint genau einmal – sonst scrollt man an denselben
    // Kacheln mehrfach vorbei und verliert den Überblick, was es überhaupt
    // gibt. Einzige Ausnahme ist "Zuletzt gespielt".
    const vergeben = new Set<string>();
    const proTag = new Map<GameTag, typeof SICHTBAR>();
    for (const tag of ZUORDNUNG) {
      const spiele = SICHTBAR.filter((g) => g.tags.includes(tag) && !vergeben.has(g.id));
      // Ein Abschnitt mit einer einzigen Kachel wirkt wie ein Rest. Das
      // Spiel wandert dann in die nächste Gruppe, zu der es passt.
      if (spiele.length < 2) continue;
      spiele.forEach((g) => vergeben.add(g.id));
      if (spiele.length) proTag.set(tag, spiele);
    }
    const gruppen = ANZEIGE.filter((t) => proTag.has(t)).map((tag) => ({
      titel: GRUPPEN_TITEL[tag] ?? TAG_LABEL[tag],
      spiele: proTag.get(tag)!,
    }));
    const rest = SICHTBAR.filter((g) => !vergeben.has(g.id));
    return [
      ...(zuletzt.length ? [{ titel: 'Zuletzt gespielt', spiele: zuletzt }] : []),
      ...gruppen,
      ...(rest.length ? [{ titel: 'Außerdem', spiele: rest }] : []),
    ];
  }, [recent]);

  const zone = ZONE_META[bacZone(estimate?.bac ?? 0)];
  // Suche nur im Namen: wer tippt, weiß, welches Spiel er will. Ohne
  // Suchtext bleibt die Wand mit ihren Abschnitten unverändert.
  const [suche, setSuche] = useState('');
  const begriff = suche.trim().toLocaleLowerCase('de');
  const treffer = begriff ? SICHTBAR.filter((g) => g.name.toLocaleLowerCase('de').includes(begriff)) : null;
  const dimReason = (g: (typeof SICHTBAR)[number]) =>
    // Wer allein stöbert, soll alles ungedimmt sehen. Erst wenn eine Runde
    // zusammensteht, zeigen wir zu große Spiele an.
    count > g.maxPlayers ? `Max. ${g.maxPlayers}` : count > 1 && count < g.minPlayers ? `Ab ${g.minPlayers}` : undefined;

  return (
    <div className="screen screen--wand">
      <header className="wandkopf">
        <Link
          to="/pegel"
          className="pegelzeile pressable"
          aria-label={`Dein Pegel: ${zone.label}, ${formatBac(estimate?.bac ?? 0)} Promille`}
        >
          <span className="pegelzeile__punkt" style={{ background: zone.color }} />
          <span className="pegelzeile__text">
            {zone.label} · {formatBac(estimate?.bac ?? 0)} ‰
          </span>
          <Icon name="chevronRight" size={14} className="pegelzeile__pfeil" />
        </Link>
        <div className="row-between">
          <h1 className="t-display wandkopf__titel">Spiele</h1>
          {profile && (
            <Link to="/profil" className="pressable hit" aria-label="Profil">
              <Avatar name={profile.name} color={profile.color} photo={profile.photo} />
            </Link>
          )}
        </div>
        <label className="wandsuche">
          <Icon name="search" size={16} className="wandsuche__lupe" />
          <span className="sr-only">Spiel suchen</span>
          <input
            className="wandsuche__feld"
            type="search"
            enterKeyHint="search"
            placeholder="Spiel suchen"
            value={suche}
            onChange={(e) => setSuche(e.target.value)}
          />
          {suche && (
            <button className="wandsuche__leeren pressable" aria-label="Suche löschen" onClick={() => setSuche('')}>
              <Icon name="close" size={14} />
            </button>
          )}
        </label>
        <p className="wandkopf__sub">
          {treffer
            ? `${treffer.length} von ${SICHTBAR.length} Spielen`
            : `${SICHTBAR.length} Spiele · ${Math.min(...SICHTBAR.map((g) => g.minPlayers))}–${Math.max(...SICHTBAR.map((g) => g.maxPlayers))} Personen`}
        </p>
      </header>

      {treffer && treffer.length === 0 && (
        <div className="wandleer">
          <p className="t-headline">Kein Spiel zu „{suche.trim()}"</p>
          <p className="t-sub">Gesucht wird im Spielnamen.</p>
          <button className="btn btn--gray" onClick={() => setSuche('')}>
            Suche löschen
          </button>
        </div>
      )}
      {treffer && treffer.length > 0 && (
        <div className="wandraster">
          {treffer.map((g) => (
            <GameCard key={g.id} game={g} onClick={() => nav(`/spiele/${g.id}`)} dimReason={dimReason(g)} />
          ))}
        </div>
      )}

      {!treffer && abschnitte.map((a) => (
        <section key={a.titel} className="wandteil">
          <h2 className="wandteil__titel">{a.titel}</h2>
          <div className="wandraster">
            {a.spiele.map((g) => (
              <GameCard
                key={g.id}
                game={g}
                onClick={() => nav(`/spiele/${g.id}`)}
                dimReason={dimReason(g)}
              />
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

/** „Lisa", „Lisa und Tobi", „Lisa, Tobi und Mia" – ab vier Namen gekürzt. */
function nameList(names: string[]): string {
  if (names.length > 3) return `${names.slice(0, 2).join(', ')} und ${names.length - 2} weitere`;
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} und ${names.at(-1)}`;
}

export function GameDetail() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const party = useParty();
  const markGamePlayed = useApp((s) => s.markGamePlayed);
  const blanksOn = useApp((s) => s.blanks[id] === true);
  const toggleBlanks = useApp((s) => s.toggleBlanks);
  const gameLength = useApp((s) => s.gameLength);
  const rules = useApp((s) => s.undercoverRules);
  const setRules = useApp((s) => s.setUndercoverRules);
  const undercoverCount = useApp((s) => s.undercoverCount);
  const setUndercoverCount = useApp((s) => s.setUndercoverCount);
  const game = getGame(id);
  const [sheet, setSheet] = useState<null | 'laenge' | 'karten' | 'regeln' | 'undercover' | 'leute'>(null);
  const [lobby, setLobby] = useState<'nein' | 'laeuft' | 'fehler'>('nein');
  const [startet, setStartet] = useState<'nein' | 'laeuft' | 'fehler'>('nein');
  const goBack = useGoBack('/');
  // Wisch nach rechts führt zurück zur Spielewand – der Knopf oben links
  // ist mit einer Hand am Tisch kaum zu erreichen.
  const swipeRef = useSwipeBack<HTMLDivElement>(goBack);

  if (!game) {
    return (
      <div className="screen" ref={swipeRef}>
        <p className="t-sub">Dieses Spiel gibt es nicht.</p>
        <button className="btn btn--glass" onClick={() => nav('/')}>
          Zu den Spielen
        </button>
      </div>
    );
  }

  const isUndercover = game.id === 'undercover';
  const limit = effectiveUndercoverCount(undercoverCount, party.players.filter((p) => p.online !== false).length);
  const settings = [
    ['hint', 'Hilfswort', 'Wer Undercover ist, sieht einen Hinweis zum Wort.'],
    ['countKnown', 'Anzahl bekannt', `Alle wissen vor dem Start, wie viele Undercover mitspielen. Aus: bis zu ${limit}, die App lost.`],
    ['showRemaining', 'Restzahl zeigen', 'Nach jeder Abstimmung steht da, wie viele noch im Spiel sind.'],
    ['revealRole', 'Rolle beim Rauswurf', 'Wer rausfliegt, wird aufgedeckt. Aus: erst am Rundenende.'],
    ['knowEachOther', 'Undercover kennen sich', 'Bei mehreren Undercover sieht jeder, wer die anderen sind.'],
  ] as const;
  const undercoverGuest = isUndercover && party.mode === 'online' && !party.isHost;
  const canJoinUndercover = undercoverGuest && party.status === 'playing' && party.gameId === game.id;
  const count = party.players.length;
  const tooFew = count < game.minPlayers;
  const tooMany = count > game.maxPlayers;
  const needsDevices = game.requiresOwnDevice && party.mode !== 'online';
  // Manche Spiele rechnen ihre Runden aus der Gruppengröße (Stichmagie: das
  // Deck gibt sie vor). Die fragen wir selbst, alle anderen wie bisher.
  const rounds = game.rounds
    ? game.rounds(Math.min(game.maxPlayers, Math.max(count, game.minPlayers)), gameLength)
    : roundGoal(baseFor(game.id), gameLength);
  const endless = gameLength === 'endlos' && !game.rounds;

  const start = async () => {
    if (undercoverGuest || tooFew || tooMany || needsDevices || startet === 'laeuft') return;
    // Online lädt erst das Spielmodul und schreibt dann die Runde: das
    // dauert spürbar. Ohne Rückmeldung tippt man nochmal.
    setStartet('laeuft');
    // Scheitert der Start (Modul lädt offline nicht, Runde passt nicht mehr),
    // bleibt man hier und erfährt warum – statt in einer leeren Runde.
    if (!(await party.startGame(game.id))) {
      setStartet('fehler');
      return;
    }
    markGamePlayed(game.id);
    nav('/spiel');
  };

  const toLobby = () => nav('/lobby', { state: { from: game.id } });
  // An einem Handy trägt man die Leute gleich hier ein und bleibt beim Spiel.
  const managePeople = () => {
    haptic('tap');
    if (party.mode === 'online' || needsDevices || tooMany) toLobby();
    else setSheet('leute');
  };
  const localGuests = party.players.filter((p) => p.local).map((p) => p.name);

  // Der Knopf hält, was er sagt: Er legt die Lobby an und zeigt dann Code
  // und QR. Vorher führte er nur auf eine Seite, auf der man den richtigen
  // Schalter erst noch finden musste.
  const openLobby = async () => {
    if (lobby === 'laeuft') return;
    haptic('press');
    setLobby('laeuft');
    try {
      await party.createOnline();
      haptic('success');
      toLobby();
    } catch {
      setLobby('fehler');
    }
  };

  return (
    <div
      ref={swipeRef}
      className="screen screen--detail"
      style={{
        ['--accent' as string]: game.accent,
        ['--welt' as string]: game.world,
        ['--ax' as string]: `${(game.ambient?.x ?? 0.5) * 100}%`,
        ['--ay' as string]: `${(game.ambient?.y ?? 0.5) * 100}%`,
      }}
    >
      {/* Jedes Spiel hat seinen Farbraum: Das Foto füllt den oberen Rand und
          läuft in einen dunklen Ton aus dem Motiv aus. Der Abzug von der
          Wand hebt sich dabei an und wird zur Bühne. */}
      <div className="detailwelt" aria-hidden />
      <div className="detailbuehne lebt">
        <div className="detailbuehne__foto">
          {game.image ? (
            <img src={game.image} alt="" />
          ) : (
            <Icon className="detailbild__mark" name={game.icon} size={120} strokeWidth={1.2} />
          )}
          {game.ambient && <span className={`licht licht--${game.ambient.kind}`} aria-hidden />}
        </div>
        <button
          className="detailbuehne__knopf detailbuehne__knopf--zurueck pressable"
          aria-label="Zurück zu den Spielen"
          onClick={() => {
            haptic('tap');
            goBack();
          }}
        >
          <Icon name="chevronLeft" size={20} />
        </button>
        <button
          className="detailbuehne__knopf detailbuehne__knopf--hilfe pressable"
          onClick={() => setSheet('regeln')}
        >
          Regeln
        </button>
      </div>
      <h1 className="t-display detailtitel">{game.name}</h1>
      <p className="t-sub">{game.tagline}</p>
      <p className="detailmeta">
        <Icon name="clock" size={13} /> {game.duration} · {game.minPlayers}–{game.maxPlayers} Personen
      </p>

      {/* Chips sind Anzeige UND Knopf: Was eingestellt ist, steht da – ohne
          Erklärsatz daneben. Wer nichts ändern will, tippt nur den Startknopf. */}
      <div className="detailchips">
        <button
          className={`chip pressable ${tooFew || tooMany ? 'chip--warn' : ''}`}
          onClick={managePeople}
        >
          <Icon name="people" size={13} />
          {tooFew ? `${count} von ${game.minPlayers} Spielern` : tooMany ? `${count} Spieler · maximal ${game.maxPlayers}` : `${count} Spieler`}
        </button>
        <button className="chip pressable" onClick={() => setSheet('laenge')}>
          {endless ? 'Endlos' : `${rounds} Runden`}
          <Icon name="chevronDown" size={13} />
        </button>
        {game.allowSpicy && <SpicyToggle game={game} />}
        {isUndercover && (undercoverGuest ? (
          <span className="chip chip--outline">
            <Icon name="lock" size={13} /> Host legt die Anzahl fest
          </span>
        ) : (
          <button className="chip pressable" onClick={() => setSheet('undercover')}>
            {rules.countKnown ? `${limit} Undercover` : `bis zu ${limit}`}
            {settings.some(([key]) => rules[key] !== defaultUndercoverRules[key]) && <span aria-hidden="true">•</span>}
            <Icon name="chevronDown" size={13} />
          </button>
        ))}
        {game.allowBlanks && (
          <button
            className={`chip pressable ${blanksOn ? 'chip--on' : ''}`}
            aria-pressed={blanksOn}
            onClick={() => {
              haptic('tap');
              toggleBlanks(game.id);
            }}
          >
            <Icon name="cards" size={13} /> {blanksOn ? 'Mit Blankokarten' : 'Ohne Blankokarten'}
          </button>
        )}
        {game.allowCustomCards && (
          <button className="chip pressable" onClick={() => setSheet('karten')}>
            <Icon name="plus" size={13} /> Eigene Karten
          </button>
        )}
      </div>

      {/* Kein gesperrter Knopf: Er sagt stattdessen, was als Nächstes fehlt. */}
      <div className="detailstart">
        {/* Der Grund steht direkt über dem Knopf, nicht irgendwo darunter
            versteckt: Er erklärt, warum dort nicht „Los geht's" steht. */}
        {needsDevices && !tooMany && (
          <p className="detailhinweis" role={lobby === 'fehler' ? 'alert' : undefined}>
            {lobby === 'fehler'
              ? `${party.error ?? 'Die Lobby ließ sich nicht erstellen.'} Versuch es nochmal.`
              : localGuests.length
                ? `Hier hat jeder etwas Geheimes auf dem Schirm. ${nameList(localGuests)} ${localGuests.length === 1 ? 'braucht' : 'brauchen'} dafür das eigene Handy.`
                : 'Hier hat jeder etwas Geheimes auf dem Schirm, also braucht jeder das eigene Handy.'}
          </p>
        )}
        {tooFew && !needsDevices && (
          <p className="detailhinweis">
            {game.name} braucht mindestens {game.minPlayers} Leute.
          </p>
        )}
        {tooMany && (
          <p className="detailhinweis">
            {game.name} ist für höchstens {game.maxPlayers} Leute ausgelegt. Passt eure Runde an oder wählt ein anderes Spiel.
          </p>
        )}
        {undercoverGuest ? (
          <button
            className="btn btn--brand btn--block btn--lg"
            onClick={() => {
              if (canJoinUndercover) markGamePlayed(game.id);
              nav(canJoinUndercover ? '/spiel' : '/lobby');
            }}
          >
            {canJoinUndercover ? 'Mitspielen' : 'Zur Lobby'}
          </button>
        ) : tooMany ? (
          <button className="btn btn--brand btn--block btn--lg" onClick={toLobby}>
            Runde anpassen
          </button>
        ) : needsDevices ? (
          <button
            className="btn btn--brand btn--block btn--lg"
            onClick={() => void openLobby()}
            disabled={lobby === 'laeuft'}
            aria-busy={lobby === 'laeuft'}
          >
            {lobby === 'laeuft' ? 'Lobby wird erstellt …' : 'Lobby starten und einladen'}
          </button>
        ) : tooFew ? (
          <button className="btn btn--brand btn--block btn--lg" onClick={managePeople}>
            Leute hinzufügen
          </button>
        ) : (
          <>
            {startet === 'fehler' && (
              <p className="detailhinweis" role="alert">
                {party.error ?? 'Das Spiel ließ sich nicht starten.'} Versuch es nochmal.
              </p>
            )}
            <button
              className="btn btn--brand btn--block btn--lg"
              onClick={start}
              disabled={startet === 'laeuft'}
              aria-busy={startet === 'laeuft'}
            >
              {startet === 'laeuft' ? 'Spiel startet …' : startet === 'fehler' ? 'Nochmal versuchen' : "Los geht's"}
            </button>
          </>
        )}
      </div>

      <QuickGuests
        open={sheet === 'leute'}
        onClose={() => setSheet(null)}
        need={game.minPlayers}
        onOwnDevices={toLobby}
      />

      <Sheet open={sheet === 'regeln'} onClose={() => setSheet(null)} title={game.name}>
        <div className="stack-3">
          <p className="t-sub">{game.tagline}</p>
          <ol className="howto">
            {game.howTo.map((h, i) => (
              <li key={i}>{h}</li>
            ))}
          </ol>
          <div className="row wrap" style={{ gap: 6 }}>
            <span className="chip chip--outline">
              <Icon name="people" size={13} />
              {game.minPlayers}–{game.maxPlayers}
            </span>
            <span className="chip chip--outline">
              <Icon name="clock" size={13} />
              {game.duration}
            </span>
            <span className="chip chip--outline">
              <HeatIcons level={game.intensity} size={13} />
            </span>
          </div>
        </div>
      </Sheet>

      <Sheet open={sheet === 'laenge'} onClose={() => setSheet(null)} title="Spiellänge">
        <LengthPicker gameId={game.id} deckRounds={game.rounds ? rounds : null} />
      </Sheet>

      <Sheet open={sheet === 'karten'} onClose={() => setSheet(null)} title="Eigene Karten">
        <CustomCards game={game} />
      </Sheet>

      <Sheet
        open={isUndercover && !undercoverGuest && sheet === 'undercover'}
        onClose={() => setSheet(null)}
        title="Undercover"
      >
        <div className="stack-3">
          <Stepper
            label="Anzahl Undercover"
            min={1}
            max={3}
            value={undercoverCount}
            onChange={setUndercoverCount}
          />
          <p className="t-caption">
            Ab 6 Leuten 2, ab 9 Leuten 3 – bei weniger zählt automatisch weniger.
          </p>
          {settings.map(([key, label, description]) => {
            const disabled = key === 'showRemaining' && (!rules.countKnown || !rules.revealRole);
            return (
              <div key={key} className="row" style={{ opacity: disabled ? 0.5 : 1 }}>
                <div className="grow">
                  {label}
                  <p id={key} className="t-caption">{description}</p>
                </div>
                <Toggle
                  label={label}
                  describedBy={key}
                  checked={!disabled && rules[key]}
                  disabled={disabled}
                  onChange={(value) => setRules({ [key]: value })}
                />
              </div>
            );
          })}
        </div>
      </Sheet>
    </div>
  );
}

/**
 * Wie lang die Partie laufen soll. Bewusst eine Einstellung für alle Spiele:
 * Wer einen kurzen Abend hat, will nicht in jedem Spiel neu entscheiden.
 * Jedes Spiel rechnet die Stufe in seine eigene Rundenzahl um.
 */
function LengthPicker({ gameId, deckRounds }: { gameId: string; deckRounds: number | null }) {
  const value = useApp((s) => s.gameLength);
  const setValue = useApp((s) => s.setGameLength);
  const basis = baseFor(gameId);
  const rounds = roundGoal(basis, value);
  return (
    <div className="stack-3">
      <div className="row-between">
        <span className="t-headline">Spiellänge</span>
        <span className="t-caption">{LENGTH_LABEL[value]}</span>
      </div>
      <Segmented<GameLength>
        value={value}
        onChange={(l) => {
          haptic('select');
          setValue(l);
        }}
        options={[
          { value: 'kurz', label: 'Kurz' },
          { value: 'mittel', label: 'Mittel' },
          { value: 'lang', label: 'Lang' },
          // Ein Unendlich-Zeichen allein liest sich weder betrunken noch mit
          // Screenreader – die anderen drei Optionen sind auch Wörter.
          { value: 'endlos', label: 'Endlos' },
        ]}
      />
      <span className="t-caption">
        {deckRounds !== null
          ? value === 'kurz'
            ? `Hier sind das ${deckRounds} Runden – bis zur Hälfte des Decks. Die Einstellung gilt für alle Spiele.`
            : `Hier sind das ${deckRounds} Runden, mehr Karten gibt das Deck nicht her. Am Tisch lässt sich auch „rauf und runter" wählen.`
          : value === 'endlos'
          ? basis === 0
            ? 'Auch der vierte König beendet dieses Spiel dann nicht mehr. Läuft, bis ihr selbst Schluss macht.'
            : 'Läuft, bis ihr selbst Schluss macht. Gilt für alle Spiele.'
          : basis === 0
            ? 'Dieses Spiel endet, wenn der vierte König gezogen ist. Die Einstellung gilt für die anderen Spiele.'
            : `Hier sind das ${rounds} Runden, danach kommt der Abschluss. Die Einstellung gilt für alle Spiele.`}
      </span>
    </div>
  );
}
