import { Icon } from '../../components/icons';
import { BodyCheck } from '../profile/BodyCheck';
import { DriverCard } from './DriverCard';
import { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BETA_CONSERVATIVE,
  BETA_TYPICAL,
} from '../../engine/constants';
import { ZONE_META, bacZone, drivingLight, estimateBac, residualBac, soberAt } from '../../engine/bac';
import { eventDrink, formatEntry } from '../../engine/tally';
import { formatBac, formatDuration, formatTime } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { useReducedMotion } from '../../lib/motion';
import { NavBar, Stepper } from '../../components/ui';
import { Glass } from './glass/Glass';
import { useLiveBac } from './useLiveBac';
import { DrinkPicker } from '../drinks/DrinkPicker';
import { TableTally } from '../drinks/TableTally';
import { LogDrinkSheet } from '../../games/shared/LogDrinkSheet';
import { useParty } from '../party/PartyContext';
import { NightReview } from './NightReview';
import { NightsList } from './NightsList';
import { Stat } from './Stat';
import { gameName } from '../../games/registry';
import { useBacEvents, useCurrentDrink, usePlayer } from '../../store/player';

const HOUR = 3_600_000;
/** Wie beim Glas-Knopf im Spiel: im Dunkeln erst hinsehen, dann treffen. */
const NOTE_MS = 8000;

export function PegelScreen() {
  const profile = usePlayer((s) => s.profile);
  const log = usePlayer((s) => s.log);
  const carryoverLog = usePlayer((s) => s.carryoverLog);
  const events = useBacEvents();
  const customs = usePlayer((s) => s.customDrinks);
  const removeEvent = usePlayer((s) => s.removeEvent);
  const logEvent = usePlayer((s) => s.logEvent);
  const party = useParty();
  const endNight = usePlayer((s) => s.endNight);
  const nightStartedAt = usePlayer((s) => s.nightStartedAt);
  const drink = useCurrentDrink();
  const { estimate, now } = useLiveBac();
  const still = useReducedMotion();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [addFor, setAddFor] = useState<string | null>(null);
  const [driveOpen, setDriveOpen] = useState(false);
  const [entriesOpen, setEntriesOpen] = useState(false);
  const [calculationOpen, setCalculationOpen] = useState(false);
  const [driveHour, setDriveHour] = useState(8);
  const [reviewOpen, setReviewOpen] = useState(false);
  // Statt eines Dauerknopfs „Rückgängig": eine Meldung nach jeder Änderung,
  // die genau diese zurücknimmt (Eintragen → entfernen, Entfernen → zurück).
  const [note, setNote] = useState<{ text: string; action: string; undo: () => void } | null>(null);
  const noteTimer = useRef<number | undefined>(undefined);
  useEffect(() => () => window.clearTimeout(noteTimer.current), []);
  const showNote = (next: { text: string; action: string; undo: () => void }) => {
    window.clearTimeout(noteTimer.current);
    setNote(next);
    noteTimer.current = window.setTimeout(() => setNote(null), NOTE_MS);
  };

  const sober = useMemo(
    () => (profile && events.length ? soberAt(events, profile, now) : null),
    [events, profile, now],
  );

  const series = useMemo(() => {
    if (!profile || !events.length) return [];
    const start = Math.min(...events.map((e) => e.at)) - 15 * 60_000;
    // Bis kurz hinter die Nüchternzeit – sonst wäre der halbe Chart eine
    // flache Null-Linie und die eigentliche Kurve zusammengedrückt.
    const horizon = sober ? sober + 20 * 60_000 : now + HOUR;
    const end = Math.min(Math.max(horizon, now + 45 * 60_000), now + 5 * HOUR);
    const points: { t: number; bac: number }[] = [];
    for (let i = 0; i <= 36; i++) {
      const t = start + ((end - start) * i) / 36;
      points.push({ t, bac: estimateBac(events, profile, t).bac });
    }
    return points;
  }, [events, profile, now, sober]);

  const driveTarget = useMemo(() => {
    const d = new Date(now);
    d.setHours(driveHour, 0, 0, 0);
    if (d.getTime() <= now) d.setDate(d.getDate() + 1);
    return d.getTime();
  }, [now, driveHour]);

  const driveBac = useMemo(
    () => (driveOpen && profile && events.length ? residualBac(events, profile, driveTarget) : 0),
    [driveOpen, events, profile, driveTarget],
  );

  if (!profile) return null;

  const zoneKey = bacZone(estimate?.bac ?? 0);
  const zone = ZONE_META[zoneKey];
  const totalG = log.reduce((s, e) => s + e.alcoholGrams, 0);
  const standardDrinks = totalG / 12; // 1 Standardglas = 12 g reiner Alkohol
  const light = drivingLight(driveBac);

  return (
    <div className="screen">
      <NavBar title="Pegel" />
      <div className="stack-6">
        <section className="stack-3">
          {/* Der Pegel als Abzug aus der Bar: das eigene Glas, darauf der
              Wert als Datumsstempel, im Rand Getränk und Zone. */}
          <figure className="pegelabzug">
            <div className="pegelabzug__bild">
              <Glass
                bac={estimate?.bac ?? 0}
                pending={estimate?.pending ?? 0}
                target={profile.targetBac}
                drink={drink}
                showTarget={!profile.designatedDriver}
                still={still}
              />
              <span className={`pegelabzug__stempel ${zoneKey === 'over' ? 'pegelabzug__stempel--rot' : ''}`}>
                {formatBac(estimate?.bac ?? 0)} ‰
              </span>
            </div>
            <figcaption className="pegelabzug__rand">
              <span className="pegelabzug__getraenk">{drink.name}</span>
              <span className="pegelabzug__zone">
                <span className="pegelabzug__punkt" style={{ background: zone.color }} />
                {zone.label}
              </span>
            </figcaption>
          </figure>
          <p className="t-sub t-center">
            Schätzung ·{' '}
            {estimate && estimate.pending > 0.01
              ? `+${formatBac(estimate.pending)} ‰ noch im Magen`
              : profile.designatedDriver
                ? 'Du fährst heute'
                : `Ziel ${formatBac(profile.targetBac)} ‰`}
          </p>
          {/* Die Zonen-Sprüche nur dort, wo sie etwas zu tun geben. */}
          {(zoneKey === 'edge' || zoneKey === 'over') && (
            <p className="t-headline t-center t-balance">{zone.note}</p>
          )}
          {carryoverLog.length > 0 && (estimate?.effective ?? 0) > 0.01 && (
            <p className="t-caption t-center">
              Restalkohol aus abgeschlossenen Abenden wird weiter berücksichtigt.
            </p>
          )}
          <button
            className="btn btn--brand btn--block"
            onClick={() => {
              haptic('tap');
              setAddFor(party.me.id);
            }}
          >
            <Icon name="plus" size={17} /> Getränk eintragen
          </button>
        </section>

        <BodyCheck />

        <section className="stack-3">
          <div className="row-between">
            <h2 className="t-title2">Heute</h2>
            <button
              className="chip chip--shrink pressable"
              onClick={() => {
                haptic('tap');
                setPickerOpen(true);
              }}
            >
              <Icon name={drink.icon} size={15} />
              <span className="chip__text">{drink.name}</span>
            </button>
          </div>
          <DriverCard />
          {log.length ? (
            <div className="list">
              {/* Nach Uhrzeit, nicht nach Eingabe: ein nachgetragener
                  Eintrag von vorhin gehört nach unten, nicht nach oben. */}
              {[...log]
                .sort((a, b) => b.at - a.at)
                .slice(0, entriesOpen ? log.length : 3)
                .map((e) => (
                  <div key={e.id} className="list__item">
                    <span className="grow">
                      <span className="t-headline" style={{ display: 'block' }}>
                        {formatEntry(eventDrink(e, customs), e.sips, e.drinkName, e.volumeMl)}
                      </span>
                      <span className="t-caption">
                        {formatTime(e.at)} · {e.alcoholGrams.toFixed(1)} g
                        {sourceLabel(e.source) ? ` · ${sourceLabel(e.source)}` : ''}
                      </span>
                    </span>
                    {/* Jeder Eintrag einzeln, nicht nur der letzte: der
                        Fehlgriff von vor einer Stunde ist sonst nicht mehr
                        zu korrigieren. */}
                    <button
                      className="btn btn--plain"
                      aria-label={`Eintrag ${formatTime(e.at)} entfernen`}
                      onClick={() => {
                        haptic('warn');
                        removeEvent(e.id);
                        showNote({
                          text: `${formatEntry(eventDrink(e, customs), e.sips, e.drinkName, e.volumeMl)} entfernt`,
                          action: 'Wiederherstellen',
                          undo: () => logEvent(e),
                        });
                      }}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </div>
                ))}
            </div>
          ) : profile.designatedDriver ? null : (
            <div className="notice notice--neutral">
              Noch nichts getrunken. Trinkansagen aus den Spielen landen automatisch hier.
            </div>
          )}
          {log.length > 3 && (
            <button
              className="btn btn--plain"
              aria-expanded={entriesOpen}
              onClick={() => {
                haptic('tap');
                setEntriesOpen((o) => !o);
              }}
            >
              {entriesOpen ? 'Weniger zeigen' : `Alle Einträge (${log.length})`}
            </button>
          )}
          {(log.length > 0 || nightStartedAt) && (
            <button
              className="btn btn--glass btn--block"
              onClick={() => {
                haptic('press');
                setReviewOpen(true);
              }}
            >
              <Icon name="trophy" size={18} /> Abend abschließen
            </button>
          )}
        </section>

        {series.length > 1 && (
          <section className="card stack-3">
            <div className="row-between">
              <div className="t-upper">Verlauf & Prognose</div>
              <div className="t-caption">bis {formatTime(series[series.length - 1].t)}</div>
            </div>
            <BacChart points={series} now={now} target={profile.targetBac} />
          </section>
        )}

        {/* Eingeklappt, bis jemand fahren muss: sonst nimmt die Rechnung
            jedem den Platz, der heute gar nicht fährt. */}
        <section className="card stack-3">
          <button
            className="row-between pressable"
            style={{ width: '100%', textAlign: 'left' }}
            aria-expanded={driveOpen}
            onClick={() => {
              haptic('tap');
              setDriveOpen((o) => !o);
            }}
          >
            <span className="t-upper">Fahrtauglichkeit</span>
            <Icon name={driveOpen ? 'chevronDown' : 'chevronRight'} size={17} />
          </button>
          {driveOpen && (
            <>
              <p className="t-sub">Ich muss fahren um …</p>
              <Stepper
                label="Abfahrt"
                value={driveHour}
                onChange={setDriveHour}
                min={0}
                max={23}
                unit=":00 Uhr"
              />
              <div className={`lightbox lightbox--${light}`}>
                <div className="lightbox__dot" />
                <div className="grow">
                  <div className="t-headline">
                    {light === 'green'
                      ? 'Rechnerisch nüchtern'
                      : light === 'yellow'
                        ? 'Noch Restalkohol'
                        : 'Auf keinen Fall fahren'}
                  </div>
                  <div className="t-caption">
                    Geschätzt {formatBac(driveBac)} ‰ um {String(driveHour).padStart(2, '0')}:00
                    Uhr · konservativ mit {de(BETA_CONSERVATIVE, 2)} ‰/h gerechnet
                  </div>
                </div>
              </div>
              {sober && (
                <div className="t-caption">
                  Voraussichtlich nüchtern gegen <strong>{formatTime(sober)}</strong> (in{' '}
                  {formatDuration(sober - now)}). Der Durchschnittswert liegt bei{' '}
                  {de(BETA_TYPICAL, 2)} ‰/h – wir rechnen absichtlich langsamer.
                </div>
              )}
              <div className="notice notice--red">
                Auch bei „grün" gilt: Die Rechnung ist eine Schätzung. Wer getrunken hat, fährt nicht.
              </div>
            </>
          )}
        </section>

        <TableTally onAdd={setAddFor} />

        <section className="card stack-3">
          <button
            className="row-between pressable"
            style={{ width: '100%', textAlign: 'left' }}
            aria-expanded={calculationOpen}
            onClick={() => {
              haptic('tap');
              setCalculationOpen((o) => !o);
            }}
          >
            <span className="t-upper">So rechnet Pegel</span>
            <Icon name={calculationOpen ? 'chevronDown' : 'chevronRight'} size={17} />
          </button>
          {calculationOpen && (
            <div className="statgrid">
              <Stat label="Reiner Alkohol" value={`${totalG.toFixed(0)} g`} />
              <Stat label="Standardgläser" value={de(standardDrinks, 1)} />
              <Stat
                label="Körperwasser-Anteil"
                value={estimate ? de(estimate.r, 2) : '–'}
                hint={`Widmark-Faktor · ${estimate?.rSource === 'watson' ? 'Watson' : 'Standard'} · bleibt auf diesem Handy`}
              />
            </div>
          )}
        </section>

        <NightsList />
      </div>

      <NightReview open={reviewOpen} onClose={() => setReviewOpen(false)} onEnd={endNight} />
      <DrinkPicker open={pickerOpen} onClose={() => setPickerOpen(false)} />
      {/* Auf einem geteilten Handy kann hier auch für die Gäste eingetragen
          werden – online gehört das Handy genau einer Person. */}
      <LogDrinkSheet
        open={addFor !== null}
        onClose={() => setAddFor(null)}
        players={party.mode === 'local' ? party.players : [party.me]}
        meId={party.me.id}
        initialPlayerId={addFor ?? undefined}
        onLog={(playerId, d, sips, at, volumeMl) => {
          const eventId = party.logSipsFor(playerId, sips, 'manuell', {
            drinkId: d.id,
            at,
            volumeMl,
          });
          if (!eventId) return;
          const who =
            playerId === party.me.id
              ? ''
              : ` für ${party.players.find((p) => p.id === playerId)?.name}`;
          showNote({
            text: `${d.name} eingetragen${who}`,
            action: 'Rückgängig',
            undo: () => party.removeEventFor(playerId, eventId),
          });
        }}
      />
      {/* Ins body: `.screen` trägt ein transform für den Seitenübergang, darin
          bezöge sich `fixed` auf die ganze Seite statt auf den Bildschirm. */}
      {note &&
        createPortal(
          <div className="pegelnote" role="status">
            <span className="grow">{note.text}</span>
            <button
              className="btn btn--plain pegelnote__action"
              onClick={() => {
                haptic('warn');
                note.undo();
                window.clearTimeout(noteTimer.current);
                setNote(null);
              }}
            >
              {note.action}
            </button>
          </div>,
          document.body,
        )}
    </div>
  );
}

/** Deutsche Zahlenschreibweise mit Komma. */
function de(value: number, digits: number): string {
  return value.toFixed(digits).replace('.', ',');
}

/** Aus der Spiel-ID den lesbaren Namen machen – "kings-cup" sagt niemandem etwas. */
function sourceLabel(source?: string): string | null {
  if (!source) return null;
  if (source === 'manuell') return 'Selbst eingetragen';
  if (source === 'glas') return 'Glas ausgetrunken';
  if (source === 'vorher') return 'Vor dem Start';
  return gameName(source);
}

function BacChart({
  points,
  now,
  target,
}: {
  points: { t: number; bac: number }[];
  now: number;
  target: number;
}) {
  const W = 320;
  const H = 110;
  // Die Ziellinie bleibt immer im Bild, drückt die Kurve aber nicht mehr platt.
  const peak = Math.max(0, ...points.map((p) => p.bac));
  const maxBac = Math.max(target * 1.25, peak * 1.15) || 0.5;
  const t0 = points[0].t;
  const t1 = points[points.length - 1].t;
  const x = (t: number) => ((t - t0) / (t1 - t0)) * W;
  const y = (b: number) => H - (b / maxBac) * (H - 8) - 4;
  const path = points.map((p, i) => `${i ? 'L' : 'M'} ${x(p.t).toFixed(1)} ${y(p.bac).toFixed(1)}`).join(' ');
  const area = `${path} L ${W} ${H} L 0 ${H} Z`;
  const current = points.reduce((a, p) => (Math.abs(p.t - now) < Math.abs(a.t - now) ? p : a));
  const top = points.reduce((a, p) => (p.bac > a.bac ? p : a));
  // Wer die Kurve nicht sieht, bekommt ihre Eckwerte vorgelesen.
  const summary =
    `Promilleverlauf: jetzt ${formatBac(current.bac)} Promille, ` +
    `höchster Wert ${formatBac(top.bac)} Promille um ${formatTime(top.t)}`;

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="chart" role="img" aria-label={summary}>
      <defs>
        <linearGradient id="bacfill" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stopColor="var(--brand)" stopOpacity="0.45" />
          <stop offset="100%" stopColor="var(--brand)" stopOpacity="0" />
        </linearGradient>
      </defs>
      <line x1="0" y1={y(target)} x2={W} y2={y(target)} stroke="var(--green)" strokeWidth="1" strokeDasharray="4 4" opacity="0.8" />
      <path d={area} fill="url(#bacfill)" />
      <path d={path} fill="none" stroke="var(--brand)" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
      <line x1={x(now)} y1="0" x2={x(now)} y2={H} stroke="var(--label-3)" strokeWidth="1" />
      <circle cx={x(now)} cy={y(current.bac)} r="4" fill="var(--label)" />
    </svg>
  );
}
