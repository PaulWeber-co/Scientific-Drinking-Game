import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { formatNightDate, formatTime, plural } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { motionReduced } from '../../lib/motion';
import { readable, useAlbums, type AlbumEntry } from '../../store/albums';
import { useAlbumImage, useNearView } from './AlbumImage';
import { LatentImage } from './NightLine';
import { loadImage, loadIndex, type SharedPhoto } from './server';
import { developProgress } from './sky';
import { useTicker } from './useTicker';
import './album.css';

type OpenAlbum = AlbumEntry & { key: string };

/** So lange fächert sich der Stapel auf, bevor das Album aufgeht. */
const FAN_MS = 260;
const DAY_MS = 86_400_000;
const NONE: SharedPhoto[] = [];

/**
 * Die gemeinsamen Alben im Album-Tab – über den eigenen Bildern.
 *
 * Jeder Abend ist ein Stapel Abzüge. Geladen werden das Verzeichnis und
 * höchstens drei Vorschaubilder; solange der Film entwickelt, reichen die
 * Farbflächen aus dem Verzeichnis.
 */
export function SharedAlbums() {
  const albums = useAlbums((s) => s.albums);
  const list = albums.filter((a) => readable(a)).sort((a, b) => b.joinedAt - a.joinedAt);
  if (!list.length) return null;
  return (
    <section className="stack-4" aria-label="Gemeinsame Alben">
      <h2 className="t-title2">Eure Abende</h2>
      <div className="stapelwand">
        {list.map((a, i) => (
          <AlbumStack key={a.id} album={a as OpenAlbum} turn={i} />
        ))}
      </div>
    </section>
  );
}

/** Jeder Stapel liegt ein bisschen anders. */
const TILT: [number, number][] = [[-8, 7], [-10, 5], [-6, 9], [-11, 7]];

function AlbumStack({ album, turn }: { album: OpenAlbum; turn: number }) {
  const nav = useNavigate();
  const [photos, setPhotos] = useState<SharedPhoto[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [fanned, setFanned] = useState(false);
  const leaving = useRef<ReturnType<typeof setTimeout>>(undefined);
  const now = useTicker(photos ?? NONE);
  useEffect(() => {
    let alive = true;
    loadIndex(album)
      .then((p) => alive && setPhotos(p))
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
  }, [album]);
  useEffect(() => () => clearTimeout(leaving.current), []);

  const developed = useMemo(() => photos?.filter((p) => p.developAt <= now) ?? [], [photos, now]);
  const latent = !!photos?.length && !developed.length;
  // Das beste Bild liegt oben, also zuletzt.
  const top = useMemo(
    () => (latent ? photos!.slice(0, 3) : [...developed].sort((a, b) => b.q - a.q).slice(0, 3).reverse()),
    [latent, photos, developed],
  );
  const progress = latent
    ? developProgress(Math.min(...photos!.map((p) => p.at)), Math.min(...photos!.map((p) => p.developAt)), now)
    : 1;

  const title = formatNightDate(album.joinedAt, now);
  let status = 'Wird geladen …';
  if (photos) {
    const people = new Set(photos.map((p) => p.pid)).size;
    if (!photos.length) status = 'Noch kein Bild';
    else if (latent) status = `Fertig um ${formatTime(Math.min(...photos.map((p) => p.developAt)))} Uhr`;
    else status = `${photos.length} ${plural(photos.length, 'Bild', 'Bilder')}, ${people} ${plural(people, 'Person', 'Leute')}`;
  } else if (failed) status = 'Gerade kein Netz';
  const days = album.expiresAt ? Math.ceil((album.expiresAt - now) / DAY_MS) : null;
  const ending = days !== null && days <= 2 && !!photos?.length;

  const open = () => {
    haptic('select');
    const go = () => nav(`/album/geteilt/${album.id}`);
    if (motionReduced()) return go();
    if (fanned) return;
    setFanned(true);
    leaving.current = setTimeout(go, FAN_MS);
  };

  const [a, b] = TILT[turn % TILT.length];
  // Fehlende Bilder sind leere Abzüge: ein Stapel bleibt ein Stapel.
  const sheets = [...Array<null>(3 - top.length).fill(null), ...top];
  return (
    <button
      className={`stapel${fanned ? ' is-offen' : ''}`}
      style={{ ['--a' as string]: `${a}deg`, ['--b' as string]: `${b}deg` }}
      onClick={open}
    >
      <span className="stapel__bilder" aria-hidden="true">
        {sheets.map((p, i) => (
          <span key={p?.id ?? `leer-${i}`} className="stapel__abzug">
            {p ? latent ? <LatentImage photo={p} progress={progress} /> : <StackPhoto album={album} photo={p} /> : <span className="latent" />}
          </span>
        ))}
      </span>
      <span className="stapel__titel">{title}</span>
      <span className="stapel__zeile">{status}</span>
      {ending && (
        <span className="stapel__zeile stapel__zeile--bald">{days <= 1 ? 'Nur noch heute online' : 'Noch 2 Tage online'}</span>
      )}
    </button>
  );
}

function StackPhoto({ album, photo }: { album: OpenAlbum; photo: SharedPhoto }) {
  const [ref, near] = useNearView<HTMLSpanElement>();
  const image = useAlbumImage(near ? () => loadImage(album, photo.id, 't') : null, `${album.id}/t/${photo.id}`);
  return (
    <span ref={ref} className="stapel__foto">
      <LatentImage photo={photo} progress={0.6} />
      {image.url && <img src={image.url} alt="" draggable={false} />}
    </span>
  );
}
