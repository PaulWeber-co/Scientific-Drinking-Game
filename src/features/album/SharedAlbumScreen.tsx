import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useNavigate, useParams } from 'react-router-dom';
import { NavBar, Sheet } from '../../components/ui';
import { Avatar, colorFor, isAvatarColor } from '../../components/ui/Avatar';
import { Icon } from '../../components/icons';
import { useGoBack } from '../../app/navigation';
import { formatNightDate, formatTime, plural } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { deviceId } from '../../lib/id';
import { isNativeApp } from '../../lib/platform';
import { useReducedMotion } from '../../lib/motion';
import { shareFiles, type NamedFile } from '../../lib/shareFile';
import { useAlbums } from '../../store/albums';
import { useFilm } from '../../store/film';
import { useAvatarImages } from '../party/avatars';
import { AlbumPrint, useAlbumImage, type AlbumSource } from './AlbumImage';
import { pickBestOf } from './bestOf';
import { DEMO_ID, DEMO_LAB_ID, demoImage, demoIndex, isDemoId } from './demo';
import { Canister, DarkroomLab, FilmReveal, GreaseCircle, LightTable } from './film';
import { preparePrints } from './save';
import { loadExpiry, loadImage, loadIndex, removeShared, type SharedPhoto } from './server';
import './album.css';

const NONE: SharedPhoto[] = [];

/** Das Beispielalbum rollt einmal je Sitzung ab; echte Alben merken es sich im Speicher. */
const demoRevealed = new Set<string>();

type Load =
  | { status: 'loading' }
  | { status: 'error' }
  | { status: 'gone' }
  | { status: 'ready'; photos: SharedPhoto[]; expiresAt: number | null };

type Saver =
  | { phase: 'idle'; note?: string }
  | { phase: 'preparing'; done: number; total: number }
  | { phase: 'ready'; files: NamedFile[] }
  | { phase: 'error' };

/**
 * Das gemeinsame Album eines Abends – als Film.
 *
 * Bis zur Entwicklung liegt der Film im Labor. Danach rollt er sich einmal
 * ab, dann kommt das Beste vom Abend auf dem Leuchttisch und darunter alles
 * als Kontaktbogen, einer je Person. Bilder lassen sich einzeln oder
 * gesammelt speichern. Was nach einer Woche nicht gesichert ist, ist weg:
 * Das sagt die Seite auch.
 */
export function SharedAlbumScreen() {
  const { id = '' } = useParams();
  const goBack = useGoBack('/album');
  const isDemo = isDemoId(id);
  const nav = useNavigate();
  const entry = useAlbums((s) => s.albums.find((a) => a.id === id));
  const reduced = useReducedMotion();
  const key = entry?.key ?? null;

  const source = useMemo<AlbumSource | null>(() => {
    if (isDemo) return { id, thumb: (ph) => demoImage(ph, 't'), full: (ph) => demoImage(ph, 'f') };
    if (!key) return null;
    const album = { id, key };
    return { id, thumb: (ph) => loadImage(album, ph, 't'), full: (ph) => loadImage(album, ph, 'f') };
  }, [isDemo, id, key]);

  const [load, setLoad] = useState<Load>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    let alive = true;
    if (isDemo) {
      setLoad({ status: 'ready', photos: demoIndex(Date.now(), id === DEMO_LAB_ID), expiresAt: Date.now() + 6 * 86_400_000 + 3_600_000 });
      return;
    }
    if (!key) return;
    setLoad({ status: 'loading' });
    Promise.all([loadIndex({ id, key }), loadExpiry(id)])
      .then(([photos, expiresAt]) => {
        if (!alive) return;
        if (expiresAt === null && !photos.length) {
          setLoad({ status: 'gone' });
          return;
        }
        if (expiresAt) useAlbums.getState().setExpires(id, expiresAt);
        setLoad({ status: 'ready', photos, expiresAt });
      })
      .catch(() => alive && setLoad({ status: 'error' }));
    return () => {
      alive = false;
    };
  }, [isDemo, id, key, attempt]);

  const photos = useMemo(() => (load.status === 'ready' ? load.photos : NONE), [load]);
  const now = useTicker(photos);
  const developed = useMemo(() => photos.filter((p) => p.developAt <= now), [photos, now]);
  const latent = photos.length - developed.length;
  const best = useMemo(() => pickBestOf(developed), [developed]);
  const groups = useMemo(() => byPerson(developed), [developed]);
  const people = useMemo(() => byPerson(photos).length, [photos]);

  const revealed = isDemo ? demoRevealed.has(id) : !!entry?.revealed;
  const [introOpen, setIntroOpen] = useState(false);
  useEffect(() => {
    if (!reduced && developed.length && !revealed) setIntroOpen(true);
  }, [reduced, developed.length, revealed]);
  const closeIntro = useCallback(() => {
    if (isDemo) demoRevealed.add(id);
    else useAlbums.getState().markRevealed(id);
    setIntroOpen(false);
  }, [isDemo, id]);

  const [open, setOpen] = useState<SharedPhoto | null>(null);
  const [selecting, setSelecting] = useState(false);
  const [selected, setSelected] = useState<Set<string>>(() => new Set());
  const [saver, setSaver] = useState<Saver>({ phase: 'idle' });

  const toggle = (ph: string) => {
    haptic('select');
    setSelected((cur) => {
      const next = new Set(cur);
      if (next.has(ph)) next.delete(ph);
      else next.add(ph);
      return next;
    });
  };

  const startSave = async (list: readonly SharedPhoto[]) => {
    if (!source || !list.length || saver.phase === 'preparing') return;
    haptic('press');
    setSaver({ phase: 'preparing', done: 0, total: list.length });
    try {
      const files = await preparePrints(list, source.full, (done) =>
        setSaver({ phase: 'preparing', done, total: list.length }),
      );
      // Nativ braucht das Teilen-Menü keinen frischen Fingertipp – im
      // Browser schon. Dort wartet der fertige Stapel auf einen zweiten.
      if (isNativeApp()) await deliver(files);
      else setSaver({ phase: 'ready', files });
    } catch {
      setSaver({ phase: 'error' });
    }
  };

  const deliver = async (files: NamedFile[]) => {
    const how = await shareFiles(files, 'Euer Abend', `pegel-album-${new Date(photos[0]?.at ?? Date.now()).toISOString().slice(0, 10)}.zip`);
    setSaver({ phase: 'idle', note: how === 'downloaded' ? 'Als ZIP heruntergeladen.' : undefined });
    setSelecting(false);
    setSelected(new Set());
  };

  if (!isDemo && !entry) {
    return (
      <Shell onBack={goBack}>
        <div className="notice notice--neutral">Dieses Album kennt dein Gerät nicht (mehr).</div>
      </Shell>
    );
  }

  if (!source) {
    return (
      <Shell onBack={goBack}>
        <div className="notice notice--neutral">
          Der Schlüssel für dieses Album ist noch nicht angekommen. Sobald jemand aus der Runde online ist, kommt er
          von allein.
        </div>
      </Shell>
    );
  }

  const dateLabel = formatNightDate(photos[0]?.at ?? entry?.joinedAt ?? Date.now());
  const expiresAt = load.status === 'ready' ? load.expiresAt : (entry?.expiresAt ?? null);
  const selectedPhotos = developed.filter((p) => selected.has(p.id));
  const opensAt = photos.length ? Math.min(...photos.map((p) => p.developAt)) : null;
  const shortDate = new Date(photos[0]?.at ?? entry?.joinedAt ?? Date.now()).toLocaleDateString('de-DE', {
    weekday: 'short',
    day: '2-digit',
    month: '2-digit',
  });

  return (
    <Shell
      onBack={goBack}
      right={
        developed.length > 0 && (
          <button
            className="btn btn--plain"
            onClick={() => {
              haptic('tap');
              setSelecting((s) => !s);
              setSelected(new Set());
            }}
          >
            {selecting ? 'Fertig' : 'Auswählen'}
          </button>
        )
      }
    >
      {/* Ins <body>: Die Seite selbst schwebt mit einer Transformation herein,
          und daran klebten feste Ebenen sonst fest. */}
      {introOpen && developed.length > 0 && createPortal(
        <FilmReveal
          source={source}
          photos={best.length ? best : developed}
          total={developed.length}
          people={byPerson(developed).length}
          dateLabel={shortDate}
          onDone={closeIntro}
        />,
        document.body,
      )}

      <header className="salbum__kopf">
        <p className="salbum__datum">
          {load.status === 'ready' && photos.length > 0 && (
            <span className={developed.length ? 'salbum__stand' : 'salbum__stand salbum__stand--labor'}>
              {developed.length ? 'Entwickelt' : 'Im Labor'}
            </span>
          )}
          {dateLabel}
        </p>
        <h1 className="salbum__titel">Euer Abend</h1>
        {load.status === 'ready' && (
          <p className="salbum__zahlen">
            {photos.length} {plural(photos.length, 'Bild', 'Bilder')} · {people} {plural(people, 'Person', 'Leute')}
            {expiresAt ? ` · ${leftLabel(expiresAt, now)}` : ''}
          </p>
        )}
        {isDemo && <p className="salbum__demo">Beispielalbum mit gezeichneten Bildern</p>}
      </header>

      {load.status === 'loading' && <p className="t-sub" role="status">Album wird geladen …</p>}
      {load.status === 'error' && (
        <div className="stack-3">
          <div className="notice notice--red" role="alert">Das Album ließ sich gerade nicht laden. Prüf dein Netz.</div>
          <button className="btn btn--glass btn--block" onClick={() => setAttempt((n) => n + 1)}>
            Erneut versuchen
          </button>
        </div>
      )}
      {load.status === 'gone' && (
        <div className="notice notice--neutral">Dieses Album ist abgelaufen und wurde gelöscht.</div>
      )}

      {load.status === 'ready' && developed.length === 0 && (
        <section className="salbum__zu stack-4">
          {photos.length && opensAt ? (
            <>
              <DarkroomLab total={photos.length} developAt={opensAt} />
              <div className="stack-2">
                <h2 className="t-title2">Euer Film ist im Labor</h2>
                <p className="t-sub">
                  {photos.length} {plural(photos.length, 'Bild', 'Bilder')} von {people}{' '}
                  {plural(people, 'Person', 'Leuten')}. Um {formatTime(opensAt)} Uhr
                  {sameDay(opensAt, now) ? '' : ' morgen'} geht das Album für alle auf – vorher spickt niemand.
                </p>
              </div>
              {id === DEMO_LAB_ID && (
                <button
                  className="btn btn--glass"
                  onClick={() => {
                    demoRevealed.delete(DEMO_ID);
                    nav(`/album/geteilt/${DEMO_ID}`, { replace: true });
                  }}
                >
                  Vorschau: Film jetzt entwickeln
                </button>
              )}
            </>
          ) : (
            <>
              <Canister className="salbum__leer-dose" />
              <div className="stack-2">
                <h2 className="t-title2">Noch kein Bild auf dem Film</h2>
                <p className="t-sub">Jedes Foto aus eurer Runde landet hier – entwickelt am nächsten Morgen.</p>
              </div>
            </>
          )}
        </section>
      )}

      {developed.length > 0 && (
        <>
          {!selecting && (
            <LightTable
              source={source}
              photos={best}
              total={developed.length}
              onOpen={setOpen}
              onReplay={reduced ? undefined : () => setIntroOpen(true)}
            />
          )}

          <div className="salbum__alle row-between">
            <h2 className="t-title2">Alle Bilder</h2>
            <button className="btn btn--plain" onClick={() => void startSave(developed)}>
              <Icon name="download" size={18} /> Alle sichern
            </button>
          </div>
          {latent > 0 && (
            <p className="salbum__nachzuegler t-caption">
              <span className="salbum__punkt" aria-hidden="true" />
              {latent} {plural(latent, 'weiteres Bild liegt', 'weitere Bilder liegen')} noch im Labor.
            </p>
          )}

          {groups.map((g) => (
            <PersonGroup
              key={g.pid}
              group={g}
              source={source}
              selecting={selecting}
              selected={selected}
              onToggle={toggle}
              onSelectAll={() =>
                setSelected((cur) => {
                  const next = new Set(cur);
                  const all = g.photos.every((p) => next.has(p.id));
                  for (const p of g.photos) {
                    if (all) next.delete(p.id);
                    else next.add(p.id);
                  }
                  return next;
                })
              }
              onOpen={(p) => {
                haptic('tap');
                if (selecting) toggle(p.id);
                else setOpen(p);
              }}
            />
          ))}

          {expiresAt && (
            <p className="salbum__ablauf t-caption">
              Am {new Date(expiresAt).toLocaleDateString('de-DE', { day: 'numeric', month: 'long' })} wird das Album
              gelöscht. Sichere, was du behalten willst – deine eigenen Bilder bleiben ohnehin auf deinem Gerät.
            </p>
          )}
        </>
      )}

      {createPortal(<SaveBar
        selecting={selecting}
        count={selectedPhotos.length}
        saver={saver}
        onSave={() => void startSave(selectedPhotos)}
        onDeliver={(files) => void deliver(files)}
        onDismiss={() => setSaver({ phase: 'idle' })}
      />, document.body)}

      <Viewer
        photo={open}
        photos={developed}
        source={source}
        onSelect={setOpen}
        onClose={() => setOpen(null)}
        onSave={(p) => void startSave([p])}
        onRemoved={() => {
          setOpen(null);
          setAttempt((n) => n + 1);
        }}
      />
    </Shell>
  );
}

function Shell({
  children,
  onBack,
  right,
}: {
  children: React.ReactNode;
  onBack: () => void;
  right?: React.ReactNode;
}) {
  return (
    <div className="screen salbum">
      <NavBar
        left={
          <button className="btn btn--plain" onClick={onBack} aria-label="Zurück zum Album">
            <Icon name="chevronLeft" size={20} /> Album
          </button>
        }
        right={right}
      />
      <div className="stack-6">{children}</div>
    </div>
  );
}

interface Group {
  pid: string;
  name: string;
  color: string;
  av?: string;
  photos: SharedPhoto[];
}

/** Nach Gerät, nicht nach Name: zwei Leute namens Max bleiben zwei. */
function byPerson(photos: readonly SharedPhoto[]): Group[] {
  const map = new Map<string, Group>();
  for (const p of photos) {
    const g = map.get(p.pid);
    if (g) {
      g.photos.push(p);
      g.name = p.by;
      if (p.av) g.av = p.av;
    } else {
      map.set(p.pid, { pid: p.pid, name: p.by, color: p.c ?? '', av: p.av, photos: [p] });
    }
  }
  return [...map.values()].sort((a, b) => a.name.localeCompare(b.name, 'de'));
}

function PersonGroup({
  group,
  source,
  selecting,
  selected,
  onToggle,
  onSelectAll,
  onOpen,
}: {
  group: Group;
  source: AlbumSource;
  selecting: boolean;
  selected: Set<string>;
  onToggle: (ph: string) => void;
  onSelectAll: () => void;
  onOpen: (p: SharedPhoto) => void;
}) {
  const avatars = useAvatarImages(group.av ? [group.av] : [], null);
  const mine = group.pid === myDevice();
  const color = isAvatarColor(group.color) ? group.color : colorFor(group.pid);
  const all = group.photos.every((p) => selected.has(p.id));
  return (
    <section className="aperson stack-3" aria-label={`Bilder von ${group.name}`}>
      <div className="aperson__kopf">
        <Avatar name={group.name} color={color} photo={group.av ? avatars[group.av] : undefined} />
        <div className="aperson__name">
          <span className="t-headline">{mine ? `${group.name} (du)` : group.name}</span>
          <span className="t-caption">
            Film von {mine ? 'dir' : group.name} · {group.photos.length} {plural(group.photos.length, 'Bild', 'Bilder')}
          </span>
        </div>
        {selecting && (
          <button className="btn btn--plain" onClick={onSelectAll}>
            {all ? 'Keins' : 'Alle'}
          </button>
        )}
      </div>
      <div className="kontakt">
        {group.photos.map((p, i) => {
          const on = selected.has(p.id);
          return (
            <button
              key={p.id}
              className={`kontakt__feld pressable${on ? ' is-on' : ''}`}
              aria-pressed={selecting ? on : undefined}
              aria-label={selecting ? `Bild von ${formatTime(p.at)} Uhr auswählen` : `Bild von ${group.name}, ${formatTime(p.at)} Uhr öffnen`}
              onClick={() => (selecting ? onToggle(p.id) : onOpen(p))}
            >
              <AlbumPrint source={source} ph={p.id} alt="" className="aprint--nackt" />
              <span className="kontakt__nr" aria-hidden="true">
                {i + 1}
              </span>
              {on && <GreaseCircle />}
              {selecting && (
                <span className="kontakt__haken" aria-hidden="true">
                  {on && <Icon name="check" size={14} />}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </section>
  );
}

function SaveBar({
  selecting,
  count,
  saver,
  onSave,
  onDeliver,
  onDismiss,
}: {
  selecting: boolean;
  count: number;
  saver: Saver;
  onSave: () => void;
  onDeliver: (files: NamedFile[]) => void;
  onDismiss: () => void;
}) {
  if (saver.phase === 'preparing') {
    return (
      <div className="asave" role="status">
        <span>
          Abzüge werden gemacht … {saver.done} von {saver.total}
        </span>
        <span className="asave__balken" style={{ ['--p' as string]: saver.done / saver.total }} />
      </div>
    );
  }
  if (saver.phase === 'ready') {
    return (
      <div className="asave">
        <span>
          {saver.files.length} {plural(saver.files.length, 'Abzug ist', 'Abzüge sind')} fertig.
        </span>
        <button className="btn btn--accent" onClick={() => onDeliver(saver.files)}>
          <Icon name="download" size={18} /> Jetzt sichern
        </button>
      </div>
    );
  }
  if (saver.phase === 'error') {
    return (
      <div className="asave" role="alert">
        <span>Speichern ging gerade nicht. Prüf dein Netz.</span>
        <button className="btn btn--plain" onClick={onDismiss}>OK</button>
      </div>
    );
  }
  if (saver.note) {
    return (
      <div className="asave" role="status">
        <span>{saver.note}</span>
        <button className="btn btn--plain" onClick={onDismiss}>OK</button>
      </div>
    );
  }
  if (!selecting) return null;
  return (
    <div className="asave">
      <span>{count ? `${count} ausgewählt` : 'Tippe Bilder an'}</span>
      <button className="btn btn--accent" disabled={!count} onClick={onSave}>
        <Icon name="download" size={18} /> Sichern
      </button>
    </div>
  );
}

function Viewer({
  photo,
  photos,
  source,
  onSelect,
  onClose,
  onSave,
  onRemoved,
}: {
  photo: SharedPhoto | null;
  photos: SharedPhoto[];
  source: AlbumSource;
  onSelect: (p: SharedPhoto) => void;
  onClose: () => void;
  onSave: (p: SharedPhoto) => void;
  onRemoved: () => void;
}) {
  const image = useAlbumImage(photo ? () => source.full(photo.id) : null, `${source.id}/f/${photo?.id ?? ''}`);
  const index = photos.findIndex((p) => p.id === photo?.id);
  const start = useRef<{ x: number; y: number } | null>(null);
  const own = useFilm((s) => (photo ? s.photos.find((p) => p.share?.ph === photo.id && p.share.state === 'up') : undefined));
  const [confirm, setConfirm] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [removeError, setRemoveError] = useState(false);
  useEffect(() => {
    setConfirm(false);
    setRemoveError(false);
  }, [photo?.id]);

  const move = (offset: number) => {
    const next = photos[index + offset];
    if (next) onSelect(next);
  };

  return (
    <Sheet open={!!photo} onClose={onClose} title={photo ? `${photo.by} · ${formatTime(photo.at)} Uhr` : ''}>
      {photo && (
        <div className="stack">
          <div
            className="album-viewer"
            onTouchStart={(e) => {
              const t = e.touches[0];
              start.current = e.touches.length === 1 ? { x: t.clientX, y: t.clientY } : null;
            }}
            onTouchEnd={(e) => {
              const o = start.current;
              start.current = null;
              if (!o) return;
              const t = e.changedTouches[0];
              const dx = t.clientX - o.x;
              if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(t.clientY - o.y)) move(dx < 0 ? 1 : -1);
            }}
          >
            {image.status === 'loading' && <p role="status">Bild wird geladen …</p>}
            {image.status === 'error' && (
              <button className="btn btn--glass btn--block" onClick={image.reload}>
                Bild gerade nicht verfügbar – erneut laden
              </button>
            )}
            {image.url && (
              <figure className="abzug abzug--album salbum__voll">
                <img className="photofull" src={image.url} alt={`Bild von ${photo.by}, ${formatTime(photo.at)} Uhr`} />
                <figcaption className="abzug__stempel">PEGEL</figcaption>
              </figure>
            )}
          </div>
          <div className="row-between">
            <button className="btn btn--plain" disabled={index <= 0} onClick={() => move(-1)}>Zurück</button>
            <span aria-live="polite">Bild {index + 1} von {photos.length}</span>
            <button className="btn btn--plain" disabled={index >= photos.length - 1} onClick={() => move(1)}>Vor</button>
          </div>
          <button className="btn btn--accent btn--block" disabled={!image.url} onClick={() => onSave(photo)}>
            <Icon name="download" size={18} /> Sichern
          </button>
          {own && (
            <button
              className="btn btn--glass btn--block"
              disabled={removing}
              onClick={async () => {
                if (!confirm) {
                  haptic('warn');
                  setConfirm(true);
                  return;
                }
                setRemoving(true);
                try {
                  await removeShared(own);
                  onRemoved();
                } catch {
                  setRemoveError(true);
                } finally {
                  setRemoving(false);
                }
              }}
            >
              <Icon name="trash" size={18} /> {confirm ? 'Wirklich für alle entfernen?' : 'Aus dem gemeinsamen Album nehmen'}
            </button>
          )}
          {removeError && <div className="notice notice--red" role="alert">Entfernen ging gerade nicht. Prüf dein Netz.</div>}
        </div>
      )}
    </Sheet>
  );
}

let device: string | null = null;
function myDevice(): string {
  device ??= deviceId();
  return device;
}

/** Aktuelle Zeit, die zur nächsten Entwicklungszeit von selbst weiterspringt. */
function useTicker(photos: readonly SharedPhoto[]): number {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const next = Math.min(...photos.filter((p) => p.developAt > now).map((p) => p.developAt));
    if (!Number.isFinite(next)) return;
    const t = setTimeout(() => setNow(Date.now()), Math.min(2_147_483_647, Math.max(0, next - Date.now())));
    return () => clearTimeout(t);
  }, [photos, now]);
  useEffect(() => {
    const on = () => document.visibilityState === 'visible' && setNow(Date.now());
    document.addEventListener('visibilitychange', on);
    return () => document.removeEventListener('visibilitychange', on);
  }, []);
  return now;
}

function leftLabel(expiresAt: number, now: number): string {
  const days = Math.ceil((expiresAt - now) / 86_400_000);
  if (days <= 0) return 'läuft heute ab';
  return days === 1 ? 'noch 1 Tag online' : `noch ${days} Tage online`;
}

function sameDay(a: number, b: number): boolean {
  return new Date(a).toDateString() === new Date(b).toDateString();
}
