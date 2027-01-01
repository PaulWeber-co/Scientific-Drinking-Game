import { useEffect, useRef, useState } from 'react';
import { haptic } from '../../lib/haptics';
import { SCENES } from '../content/halbscharf';
import { DEVELOP_S, developPoints, sharpness } from '../logic/rules';
import { savePhoto } from '../photos';
import { useNight, usePlayerById, type Round } from '../store';
import { Block, Dock, Pass, QUIET, RoundEnd, Screen, Top } from '../ui/kit';
import { Polaroid } from '../ui/Polaroid';
import { sfx } from '../ui/sfx';
import { drawTestShot, TEST_SCENE } from './testshot';
import { GAMES } from './meta';
import { Leave } from './Leave';

const G = GAMES.halbscharf;
const SIZE = 720;

type Phase = 'away' | 'scene' | 'camera' | 'pass' | 'develop' | 'solved' | 'end';

export function Halbscharf({ round }: { round: Round }) {
  const players = useNight((s) => s.players);
  const note = useNight((s) => s.note);
  const addPhoto = useNight((s) => s.addPhoto);
  const who = usePlayerById(round.spot);
  const host = players[(players.findIndex((p) => p.id === who.id) + 1) % players.length]!;

  const [phase, setPhase] = useState<Phase>('away');
  const [scene, setScene] = useState(SCENES[round.card]!.t);
  const [shot, setShot] = useState<HTMLCanvasElement | null>(null);
  const [sec, setSec] = useState(0);
  const [won, setWon] = useState(0);
  const file = useRef<HTMLInputElement>(null);

  const take = (c: HTMLCanvasElement) => {
    setShot(c);
    setPhase('pass');
  };

  const fromFile = async (f: File | undefined) => {
    if (!f) return;
    const url = URL.createObjectURL(f);
    const img = new Image();
    img.src = url;
    try {
      await img.decode();
      take(square(img, img.naturalWidth, img.naturalHeight));
    } catch {
      // Kaputte Datei: einfach auf dem Bildschirm bleiben, der Knopf ist noch da.
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const openCamera = () => {
    if (cameraPossible()) setPhase('camera');
    else file.current?.click();
  };

  const solve = (points: number) => {
    setWon(points);
    const photo = { id: `f${Date.now()}`, src: shot!.toDataURL('image/jpeg', 0.82), caption: scene };
    addPhoto(photo);
    void savePhoto(photo);
    if (points) {
      note({ kind: 'photo', who: who.id, seconds: Math.round(sec), what: scene });
      sfx.good();
    } else sfx.bad();
    haptic(points ? 'success' : 'error');
    setPhase('solved');
  };

  if (phase === 'away')
    return (
      <Pass
        to={host}
        action={`${who.name} guckt weg`}
        line={`${who.name} dreht sich um und macht die Augen zu. Erst dann weiterdrücken.`}
        onReady={() => setPhase('scene')}
      />
    );

  if (phase === 'scene')
    return (
      <Screen air={G.water} on={G.onWater} label="Szene stellen">
        <Top right={<Leave />}>Psst, nicht vorlesen</Top>
        <div className="ask">
          <p className="ask__lead">Stellt als Standbild:</p>
          <h1 className="ask__q">{scene}</h1>
        </div>
        <p className="foot foot--flow">Alle mit aufs Bild. Kein Text, keine Schilder. Übertreibt.</p>
        <input
          ref={file}
          type="file"
          accept="image/*"
          capture="environment"
          hidden
          onChange={(e) => void fromFile(e.target.files?.[0])}
        />
        <Dock>
          <Block
            {...QUIET}
            onClick={() => {
              setScene(TEST_SCENE);
              take(drawTestShot(SIZE));
            }}
          >
            Testbild
          </Block>
          <Block grow={2} onClick={openCamera}>
            Foto machen
          </Block>
        </Dock>
      </Screen>
    );

  if (phase === 'camera')
    return <Camera onShot={take} onFail={() => setPhase('scene')} scene={scene} />;

  if (phase === 'pass')
    return (
      <Pass
        to={who}
        line="Das Bild ist noch nass. Sobald du drückst, entwickelt es sich. Rate laut, so früh du kannst."
        action="Entwickeln"
        onReady={() => {
          setSec(0);
          setPhase('develop');
        }}
      />
    );

  if (phase === 'end')
    return (
      <RoundEnd
        air={G.air}
        big={won ? Math.round(sec) : undefined}
        title={won ? `Sekunden, dann war es ${who.name} klar.` : 'Nicht erkannt. Schönes Bild trotzdem.'}
        gains={won ? players.map((p) => ({ id: p.id, n: p.id === who.id ? won : Math.ceil(won / 3) })) : []}
      >
        <p className="end__text">Wer gestellt hat, bekommt ein Drittel der Punkte. Das Bild liegt im Protokoll.</p>
      </RoundEnd>
    );

  const solved = phase === 'solved';
  return (
    <Screen air={G.air} on={G.on} label="Sofortbild">
      <Top right={<Leave />}>{solved ? '' : `${who.name} rät`}</Top>
      <div className="develop">
        <Polaroid caption={solved ? scene : ''} className="is-ejecting">
          <Developing shot={shot!} done={solved} onTime={setSec} />
        </Polaroid>
        {!solved && (
          <p className="develop__pts" aria-live="off">
            <b>{developPoints(sec)}</b> Punkte
          </p>
        )}
      </div>
      <Dock>
        {solved ? (
          <Block onClick={() => setPhase('end')}>Weiter</Block>
        ) : (
          <>
            <Block {...QUIET} onClick={() => solve(0)}>
              Auflösen
            </Block>
            <Block grow={2} onClick={() => solve(developPoints(sec))}>
              Erraten!
            </Block>
          </>
        )}
      </Dock>
    </Screen>
  );
}

function square(src: CanvasImageSource, w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = c.height = SIZE;
  const s = Math.min(w, h);
  c.getContext('2d')!.drawImage(src, (w - s) / 2, (h - s) / 2, s, s, 0, 0, SIZE, SIZE);
  return c;
}

function cameraPossible(): boolean {
  if (!navigator.mediaDevices?.getUserMedia) return false;
  const policy = (document as Document & { featurePolicy?: { allowsFeature: (f: string) => boolean } }).featurePolicy;
  return policy ? policy.allowsFeature('camera') : window.top === window.self;
}

/**
 * Entwickelt das Bild: erst ein Raster aus wenigen Farbflecken, dann immer
 * feiner, dazu hebt sich der Schleier der Chemie. Ohne CSS-Filter – die
 * bringen ältere iPhones beim Animieren zum Ruckeln.
 */
function Developing({
  shot,
  done,
  onTime,
}: {
  shot: HTMLCanvasElement;
  done: boolean;
  onTime: (s: number) => void;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  const tell = useRef(onTime);
  tell.current = onTime;

  useEffect(() => {
    const g = ref.current!.getContext('2d')!;
    const small = document.createElement('canvas');
    const sg = small.getContext('2d')!;
    const start = performance.now();
    let raf = 0;
    let told = 0;
    const draw = (sharp: number) => {
      // 5 Flecken breit bis volle Auflösung, in gleichmäßig empfundenen Schritten.
      const n = Math.max(5, Math.round(5 * (SIZE / 5) ** sharp));
      small.width = small.height = n;
      sg.imageSmoothingQuality = 'high';
      sg.drawImage(shot, 0, 0, n, n);
      g.imageSmoothingEnabled = true;
      g.imageSmoothingQuality = 'high';
      g.globalAlpha = 1;
      g.drawImage(small, 0, 0, SIZE, SIZE);
      g.globalAlpha = Math.max(0, 0.9 - sharp * 1.5);
      g.fillStyle = '#39443f';
      g.fillRect(0, 0, SIZE, SIZE);
    };
    if (done) {
      draw(1);
      return;
    }
    const tick = (t: number) => {
      const s = (t - start) / 1000;
      draw(0.04 + sharpness(s) * 0.96);
      if (s - told >= 0.25) {
        told = s;
        tell.current(Math.min(DEVELOP_S, s));
      }
      if (s < DEVELOP_S) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [shot, done]);

  return <canvas ref={ref} width={SIZE} height={SIZE} role="img" aria-label="Sofortbild, entwickelt sich" />;
}

function Camera({
  scene,
  onShot,
  onFail,
}: {
  scene: string;
  onShot: (c: HTMLCanvasElement) => void;
  onFail: () => void;
}) {
  const video = useRef<HTMLVideoElement>(null);
  const [ready, setReady] = useState(false);
  const [count, setCount] = useState<number | null>(null);
  const [front, setFront] = useState(false);
  const fail = useRef(onFail);
  fail.current = onFail;

  useEffect(() => {
    let stream: MediaStream | null = null;
    let gone = false;
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: front ? 'user' : 'environment', width: { ideal: 1280 } } })
      .then((s) => {
        if (gone) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        video.current!.srcObject = s;
        return video.current!.play().then(() => setReady(true));
      })
      .catch(() => fail.current());
    return () => {
      gone = true;
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [front]);

  const shoot = useRef(() => {});
  shoot.current = () => {
    const v = video.current!;
    sfx.shutter();
    haptic('heavy');
    onShot(square(v, v.videoWidth, v.videoHeight));
  };

  useEffect(() => {
    if (count === null) return;
    if (count === 0) {
      shoot.current();
      return;
    }
    sfx.beep(count === 1);
    const id = setTimeout(() => setCount(count - 1), 1000);
    return () => clearTimeout(id);
  }, [count]);

  return (
    <Screen air="#111014" label="Kamera">
      <Top right={<Leave />}>{scene}</Top>
      <div className="finder">
        <video ref={video} playsInline muted style={front ? { transform: 'scaleX(-1)' } : undefined} />
        {count !== null && count > 0 && <b key={count}>{count}</b>}
      </div>
      <Dock>
        <Block {...QUIET} disabled={count !== null} onClick={() => setFront(!front)}>
          Umdrehen
        </Block>
        <Block grow={2} bg="var(--on)" disabled={!ready || count !== null} onClick={() => setCount(5)}>
          Auslösen in 5
        </Block>
      </Dock>
    </Screen>
  );
}
