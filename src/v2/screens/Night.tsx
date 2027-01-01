import { useMemo, useState } from 'react';
import { useNight } from '../store';
import { findings } from '../logic/findings';
import { inkOn, INK, PAPER, zoneOf } from '../logic/zones';
import { clearPhotos } from '../photos';
import { Block, Dock, QUIET, Screen, Top } from '../ui/kit';
import { Polaroid } from '../ui/Polaroid';
import { Fit } from '../ui/Fit';
import { protocolImage, shareImage } from '../logic/share';

/** Das Protokoll: was heute gemessen wurde. Ersetzt das Album auf dem Server. */
export function NightScreen() {
  const { players, points, facts, photos, played, pegel, go, endNight } = useNight();
  const [sheet, setSheet] = useState<'end' | null>(null);
  const [image, setImage] = useState<string | null>(null);
  const ranked = useMemo(
    () => [...players].sort((a, b) => (points[b.id] ?? 0) - (points[a.id] ?? 0)),
    [players, points],
  );
  const top = Math.max(1, ...ranked.map((p) => points[p.id] ?? 0));
  const found = useMemo(() => findings(facts, players), [facts, players]);
  const zone = zoneOf(pegel);

  return (
    <Screen air={PAPER} on={INK} label="Protokoll">
      <div className="night">
        <Top onBack={() => go('home')} right={<span className="chip chip--still">{zone.name}</span>} />
        <Fit as="h1" max={104}>
          Protokoll
        </Fit>
        <p className="night__sum">
          {played.length === 1 ? 'Eine Runde' : `${played.length} Runden`}, höchster Wert {ranked[0] ? `bei ${ranked[0].name}` : 'offen'}.
        </p>
        <ol className="tubes" aria-label="Punkte">
          {ranked.map((p, i) => (
            <li key={p.id}>
              <div className="tube">
                <i style={{ height: `${Math.max(4, ((points[p.id] ?? 0) / top) * 100)}%`, background: p.color, color: inkOn(p.color), animationDelay: `${i * 90}ms` }}>
                  <b>{points[p.id] ?? 0}</b>
                </i>
              </div>
              <span>{p.name}</span>
            </li>
          ))}
        </ol>

        <h2>Befunde</h2>
        {found.length ? (
          <ul className="finds">
            {found.map((f) => (
              <li key={f.head} style={{ background: f.color, color: inkOn(f.color) }}>
                <b>{f.head}</b>
                <span>{f.body}</span>
              </li>
            ))}
          </ul>
        ) : (
          <p className="night__sum">Noch nichts gemessen. Spielt eine Runde, dann steht hier mehr, als euch lieb ist.</p>
        )}

        <h2>Sofortbilder</h2>
        {photos.length ? (
          <div className="wall">
            {photos.map((p, i) => (
              <Polaroid key={p.id} caption={p.caption} turn={[-3, 2, 4, -2][i % 4]}>
                <img src={p.src} alt={p.caption} />
              </Polaroid>
            ))}
          </div>
        ) : (
          <p className="night__sum">Entstehen beim Spiel Halbscharf und bleiben auf diesem Handy.</p>
        )}
      </div>
      <Dock>
        <Block {...QUIET} onClick={() => setSheet('end')}>
          Abend beenden
        </Block>
        <Block
          onClick={async () => {
            const canvas = await protocolImage(ranked, points, found, photos);
            if (!(await shareImage(canvas))) setImage(canvas.toDataURL('image/png'));
          }}
        >
          Als Bild teilen
        </Block>
      </Dock>
      {image && (
        <div className="ask18 ask18--image" role="dialog" aria-modal="true" aria-label="Protokoll als Bild">
          <div>
            <img src={image} alt="Protokoll des Abends" />
            <p>Bild gedrückt halten, um es zu sichern.</p>
          </div>
          <Dock>
            <Block onClick={() => setImage(null)}>Fertig</Block>
          </Dock>
        </div>
      )}
      {sheet === 'end' && (
        <div className="ask18" role="dialog" aria-modal="true" aria-labelledby="ende">
          <div>
            <h2 id="ende">Abend beenden?</h2>
            <p>Punkte, Befunde und Sofortbilder werden von diesem Handy gelöscht. Teilt vorher, was ihr behalten wollt.</p>
          </div>
          <Dock>
            <Block {...QUIET} onClick={() => setSheet(null)}>
              Doch nicht
            </Block>
            <Block
              onClick={() => {
                void clearPhotos();
                endNight();
              }}
            >
              Beenden
            </Block>
          </Dock>
        </div>
      )}
    </Screen>
  );
}
