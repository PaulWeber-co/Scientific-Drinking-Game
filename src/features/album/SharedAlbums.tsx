import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../components/icons';
import { formatNightDate, formatTime, plural } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { readable, useAlbums, type AlbumEntry } from '../../store/albums';
import { Canister } from './film';
import { loadIndex, type SharedPhoto } from './server';
import './album.css';

/**
 * Die gemeinsamen Alben im Album-Tab – über den eigenen Bildern.
 *
 * Jede Karte lädt nur das Verzeichnis (ein paar Hundert Byte je Bild), um
 * zu sagen, wie viele Bilder von wie vielen Leuten warten und wann sie
 * aufgehen. Bilder selbst lädt erst das geöffnete Album.
 */
export function SharedAlbums() {
  const albums = useAlbums((s) => s.albums);
  const list = albums.filter((a) => readable(a)).sort((a, b) => b.joinedAt - a.joinedAt);
  if (!list.length) return null;
  return (
    <section className="stack-3" aria-label="Gemeinsame Alben">
      <h2 className="t-title2">Gemeinsame Alben</h2>
      {list.map((a) => (
        <AlbumCard key={a.id} album={a as AlbumEntry & { key: string }} />
      ))}
    </section>
  );
}

function AlbumCard({ album }: { album: AlbumEntry & { key: string } }) {
  const nav = useNavigate();
  const [photos, setPhotos] = useState<SharedPhoto[] | null>(null);
  const [now] = useState(Date.now);
  useEffect(() => {
    let alive = true;
    loadIndex(album)
      .then((p) => alive && setPhotos(p))
      .catch(() => {});
    return () => {
      alive = false;
    };
  }, [album]);

  const people = photos ? new Set(photos.map((p) => p.pid)).size : 0;
  const waiting = photos?.filter((p) => p.developAt > now) ?? [];
  const opensAt = waiting.length ? Math.min(...waiting.map((p) => p.developAt)) : null;
  const days = album.expiresAt ? Math.ceil((album.expiresAt - now) / 86_400_000) : null;

  const inLab = !!photos?.length && waiting.length === photos.length && opensAt !== null;
  let status = 'Wird geladen …';
  if (photos) {
    if (!photos.length) status = 'Noch kein Bild auf dem Film – Fotos aus der Runde landen hier.';
    else if (inLab)
      status = `${photos.length} ${plural(photos.length, 'Bild', 'Bilder')} von ${people} ${plural(people, 'Person', 'Leuten')} · geht um ${formatTime(opensAt!)} Uhr auf`;
    else
      status = `${photos.length} ${plural(photos.length, 'Bild', 'Bilder')} von ${people} ${plural(people, 'Person', 'Leuten')}`;
  }

  return (
    <button
      className="card card--pad-lg salbum-karte pressable"
      onClick={() => {
        haptic('select');
        nav(`/album/geteilt/${album.id}`);
      }}
    >
      <span className="salbum-karte__dose" aria-hidden="true">
        <Canister count={photos?.length} />
      </span>
      <span className="salbum-karte__text">
        {photos && photos.length > 0 && (
          <span className={`salbum-karte__stand${inLab ? ' is-labor' : ''}`}>
            {inLab ? 'Im Labor' : album.revealed ? 'Entwickelt' : 'Frisch entwickelt'}
          </span>
        )}
        <span className="t-headline">Euer Abend · {formatNightDate(album.joinedAt, now)}</span>
        <span className="t-sub">{status}</span>
        {days !== null && days > 0 && (
          <span className="t-caption">
            Verschlüsselt · noch {days} {plural(days, 'Tag', 'Tage')} online
          </span>
        )}
      </span>
      <Icon name="chevronRight" size={18} />
    </button>
  );
}
