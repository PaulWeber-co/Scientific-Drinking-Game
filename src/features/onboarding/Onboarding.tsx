import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { AGE_GATE_TEXT, ageGate } from '../../engine/age';
import { bodyWaterLiters, widmarkFactor } from '../../engine/bac';
import { MAX_TARGET_BAC, MIN_TARGET_BAC } from '../../engine/constants';
import { DRINK_CATALOG, alcoholPerSip, sipUnit } from '../../engine/drinks';
import { sipsToTarget } from '../../engine/sips';
import type { Profile, Sex, StomachState } from '../../engine/types';
import { OptionalStepper, Segmented, Slider, Stepper } from '../../components/ui';
import type { AvatarColor } from '../../components/ui/Avatar';
import { AvatarPicker } from '../profile/AvatarPicker';
import { Icon } from '../../components/icons';
import { haptic } from '../../lib/haptics';
import { formatBac } from '../../lib/format';
import { defaultProfile, usePlayer } from '../../store/player';
import { useApp } from '../../store/app';
import { useSwipeBack } from '../../lib/gestures';
import { DrinkPhoto } from '../../components/ui/DrinkPhoto';
import { readInvite } from '../lobby/invite';
import { InviteStart } from './InviteStart';

const STEPS = ['start', 'name', 'alter', 'modus', 'koerper', 'magen', 'drink', 'ziel'] as const;
type Step = (typeof STEPS)[number];
type PlayMode = 'alcohol' | 'alcoholFree' | 'driver';
const PLAY_MODES = [
  { value: 'alcohol', label: 'Mit Alkohol', description: 'Ansagen passend zu dir und deinem Getränk', icon: 'beerMug' },
  { value: 'alcoholFree', label: 'Alkoholfrei', description: 'Ansagen ohne Alkohol mittrinken · ohne Körperdaten', icon: 'water' },
  { value: 'driver', label: 'Ich fahre', description: 'Alkoholfrei · für deine Runde sichtbar', icon: 'steering' },
] as const;

/** Mit Einladung reicht der kurze Weg, sonst geht es Schritt für Schritt. */
export function Onboarding() {
  const nav = useNavigate();
  const returnTo = useLocation().state?.returnTo;
  const invite = useMemo(() => readInvite(returnTo), [returnTo]);
  const complete = usePlayer((s) => s.completeOnboarding);
  const acceptDisclaimer = useApp((s) => s.acceptDisclaimer);
  const [full, setFull] = useState(false);
  if (!invite || full) return <OnboardingSteps />;
  return (
    <InviteStart
      invite={invite}
      onFull={() => setFull(true)}
      onJoin={(profile, drinkId, bodyGuess) => {
        acceptDisclaimer();
        complete(profile, drinkId, bodyGuess);
        nav(returnTo, { replace: true });
      }}
    />
  );
}

function OnboardingSteps() {
  const nav = useNavigate();
  const location = useLocation();
  const complete = usePlayer((s) => s.completeOnboarding);
  const acceptDisclaimer = useApp((s) => s.acceptDisclaimer);
  const [step, setStep] = useState(0);
  const [p, setP] = useState<Profile>(defaultProfile);
  const [drinkId, setDrinkId] = useState('beer-pils');
  // Woher der Schritt kommt: vor gleitet von rechts herein, zurück von links.
  const [richtung, setRichtung] = useState<'vor' | 'zurueck'>('vor');

  const gate = ageGate(p.age);
  const alcoholFree = p.alcoholFree || p.designatedDriver || gate !== 'full';
  const mode: PlayMode = p.designatedDriver ? 'driver' : alcoholFree ? 'alcoholFree' : 'alcohol';
  // Körperdaten und die Pegelplanung braucht nur, wer mit Alkohol mitspielt.
  // Auch unter 18 bleiben deshalb alle vier Fragen vollständig aus.
  const steps: readonly Step[] =
    alcoholFree ? STEPS.filter((s) => !['koerper', 'magen', 'drink', 'ziel'].includes(s)) : STEPS;
  const last = steps.length - 1;
  const current: Step = steps[Math.min(step, last)];
  const bodyRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const heading = bodyRef.current?.querySelector('h1');
    heading?.setAttribute('tabindex', '-1');
    heading?.focus();
  }, [current]);
  const patch = (v: Partial<Profile>) => setP((prev) => ({ ...prev, ...v }));

  const next = () => {
    if (current === 'alter' && gate === 'blocked') {
      // Der Knopf ist nicht gesperrt, er tut nur nichts. Ohne Impuls sieht das
      // aus wie ein verschluckter Tap statt wie eine Absage.
      haptic('warn');
      return;
    }
    if (step >= last) {
      // Der letzte Schritt schliesst etwas ab – das ist eine andere Ansage
      // als „einen Schritt weiter“ und bekommt darum das Erfolgsmuster.
      haptic('success');
      acceptDisclaimer();
      complete(
        { ...p, alcoholFree },
        alcoholFree ? 'soft' : drinkId,
      );
      // Einladungen behalten ihr Ziel, auch wenn zuerst ein Profil fehlt.
      const returnTo = location.state?.returnTo;
      nav(typeof returnTo === 'string' && /^\/(?!\/)/.test(returnTo) ? returnTo : '/', {
        replace: true,
      });
      return;
    }
    haptic('press');
    setRichtung('vor');
    setStep((s) => s + 1);
  };
  const back = () => {
    haptic('tap');
    setRichtung('zurueck');
    setStep((s) => Math.max(0, s - 1));
  };
  // Ein Schritt zurück per Wisch wie in jedem iOS-Assistenten. Der Bildschirm
  // bleibt derselbe, nur sein Inhalt wechselt.
  const swipeRef = useSwipeBack<HTMLDivElement>(back, { enabled: step > 0, stay: true });

  const canContinue =
    current !== 'name' ? current !== 'alter' || gate !== 'blocked' : p.name.trim().length >= 2;

  return (
    <div className="screen screen--full onboarding" ref={swipeRef}>
      <div className="onboarding__progress" aria-hidden>
        <span style={{ width: `${((Math.min(step, last) + 1) / steps.length) * 100}%` }} />
      </div>

      <p className="t-caption" aria-live="polite">Schritt {Math.min(step, last) + 1} von {steps.length}</p>
      <div ref={bodyRef} key={current} className={`onboarding__body onboarding__body--${richtung}`}>
        {current === 'start' && <StepStart />}
        {current === 'name' && (
          <StepShell title="Wie heißt du?" sub="Mitspieler sehen deinen Spitznamen und dein Bild – nie Alter oder Gewicht.">
            <label htmlFor="onboarding-name" className="field__label">Spitzname</label>
            <input
              id="onboarding-name"
              className="input input--center"
              placeholder="Spitzname"
              maxLength={16}
              value={p.name}
              onChange={(e) => patch({ name: e.target.value })}
            />
            <AvatarPicker
              name={p.name}
              color={p.color}
              photo={p.photo}
              onColor={(color: AvatarColor) => patch({ color })}
              onPhoto={(photo) => patch({ photo })}
            />
          </StepShell>
        )}
        {current === 'alter' && (
          <StepShell title="Wie alt bist du?" sub="Ehrlich. Die App rechnet damit.">
            <Stepper label="Alter" value={p.age} onChange={(age) => patch({ age })} min={12} max={99} unit="Jahre" />
            {gate !== 'full' && (
              <div className={`notice notice--${gate === 'blocked' ? 'red' : 'orange'}`}>
                {AGE_GATE_TEXT[gate]}
              </div>
            )}
          </StepShell>
        )}
        {current === 'modus' && (
          <StepShell title="Wie spielst du heute?" sub="Kannst du später im Profil ändern.">
            <div className="list">
              {PLAY_MODES.filter((option) => gate === 'full' || option.value !== 'alcohol').map((option) => (
                <button
                  key={option.value}
                  className={`list__item pressable ${mode === option.value ? 'list__item--active' : ''}`}
                  aria-pressed={mode === option.value}
                  onClick={() => {
                    haptic('select');
                    patch({
                      alcoholFree: option.value !== 'alcohol',
                      designatedDriver: option.value === 'driver',
                    });
                  }}
                >
                  <span className="listicon"><Icon name={option.icon} size={22} /></span>
                  <span className="grow" style={{ textAlign: 'left' }}>
                    <span className="t-headline" style={{ display: 'block' }}>{option.label}</span>
                    <span className="t-caption">{option.description}</span>
                  </span>
                  {mode === option.value && <Icon name="check" size={22} />}
                </button>
              ))}
            </div>
            {gate !== 'full' && <div className="notice notice--orange">{AGE_GATE_TEXT[gate]}</div>}
          </StepShell>
        )}
        {current === 'koerper' && (
          <StepShell
            title="Körperdaten"
            sub="Bleiben auf diesem Gerät. Sie gehen nie an einen Server."
          >
            <Segmented<Sex>
              value={p.sex}
              onChange={(sex) => patch({ sex })}
              options={[
                { value: 'male', label: 'Männlich' },
                { value: 'female', label: 'Weiblich' },
                { value: 'diverse', label: 'Divers' },
              ]}
            />
            <div className="field">
              <span className="field__label">Gewicht</span>
              <Stepper label="Gewicht" value={p.weightKg} onChange={(weightKg) => patch({ weightKg })} min={35} max={200} unit="kg" />
            </div>
            <div className="field">
              <span className="field__label">Körpergröße (optional)</span>
              <OptionalStepper
                label="Körpergröße"
                value={p.heightCm}
                onChange={(heightCm) => patch({ heightCm })}
                defaultValue={175}
                addLabel="+ Körpergröße angeben (genauer)"
                removeLabel="Ohne Körpergröße rechnen"
                min={140}
                max={215}
                unit="cm"
              />
            </div>
            <ScienceNote profile={p} />
          </StepShell>
        )}
        {current === 'magen' && (
          <StepShell title="Schon was gegessen?" sub="Auf leerem Magen wirkt Alkohol deutlich schneller.">
            <Segmented<StomachState>
              value={p.stomach}
              onChange={(stomach) => patch({ stomach })}
              options={[
                { value: 'empty', label: 'Leer' },
                { value: 'light', label: 'Snack' },
                { value: 'full', label: 'Satt' },
              ]}
            />
            <p className="t-sub t-center t-balance">
              {p.stomach === 'empty'
                ? 'Voller Effekt nach ca. 20 Minuten. Die App dosiert entsprechend vorsichtig.'
                : p.stomach === 'light'
                  ? 'Ausgewogen – der Standardfall auf einer Party.'
                  : 'Alkohol braucht länger. Du bekommst am Anfang etwas mehr.'}
            </p>
          </StepShell>
        )}
        {current === 'drink' && (
          <StepShell title="Was trinkst du heute?" sub="Kannst du jederzeit wechseln.">
            <div className="drinkgrid" role="radiogroup" aria-label="Getränk">
              {DRINK_CATALOG.filter((d) => d.abvPercent > 0).map((d) => (
                <button
                  key={d.id}
                  role="radio"
                  aria-checked={drinkId === d.id}
                  tabIndex={drinkId === d.id ? 0 : -1}
                  onKeyDown={(event) => {
                    const options = DRINK_CATALOG.filter((drink) => drink.abvPercent > 0);
                    if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
                    event.preventDefault();
                    const offset = ['ArrowLeft', 'ArrowUp'].includes(event.key) ? -1 : 1;
                    const index = (options.findIndex((drink) => drink.id === d.id) + offset + options.length) % options.length;
                    setDrinkId(options[index].id);
                    (event.currentTarget.parentElement?.children[index] as HTMLElement)?.focus();
                  }}
                  className={`drinktile pressable ${drinkId === d.id ? 'drinktile--on' : ''}`}
                  aria-pressed={drinkId === d.id}
                  onClick={() => {
                    haptic('select');
                    setDrinkId(d.id);
                  }}
                >
                  <DrinkPhoto id={d.id} fallback={d.icon} />
                  <span className="drinktile__name">{d.name}</span>
                  <span className="t-caption">{d.abvPercent} %</span>
                </button>
              ))}
            </div>
          </StepShell>
        )}
        {current === 'ziel' && (
          <StepShell
            title="Dein Zielpegel"
            sub="0,4 Promille ist der Sweet Spot: locker, aber klar im Kopf."
          >
            <div className="targetpick">
              <div className="targetpick__value t-mono-num">{formatBac(p.targetBac)}</div>
              <Slider
                min={MIN_TARGET_BAC * 100}
                max={MAX_TARGET_BAC * 100}
                step={5}
                value={p.targetBac * 100}
                onChange={(v) => patch({ targetBac: v / 100 })}
                label="Zielpegel"
              />
              <div className="row-between t-caption">
                <span>vorsichtig</span>
                <span>locker</span>
                <span>Grenzbereich</span>
              </div>
            </div>
            <Preview profile={p} drinkId={drinkId} />
          </StepShell>
        )}
      </div>

      <div className="onboarding__actions">
        {step > 0 && (
          <button className="btn btn--plain" onClick={back}>
            Zurück
          </button>
        )}
        <button className="btn btn--brand btn--block btn--lg" disabled={!canContinue} onClick={next}>
          {step >= last ? "Los geht's" : step === 0 ? 'Verstanden' : 'Weiter'}
        </button>
      </div>
    </div>
  );
}

function StepShell({ title, sub, children }: { title: string; sub?: string; children: React.ReactNode }) {
  return (
    <div className="stack-6">
      <div className="stack-2">
        <h1 className="t-large t-balance">{title}</h1>
        {sub && <p className="t-sub t-balance">{sub}</p>}
      </div>
      <div className="stack">{children}</div>
    </div>
  );
}

function StepStart() {
  return (
    <div className="stack-6">
      <div className="hero-mark">
        <Icon name="logo" size={72} strokeWidth={1.15} />
      </div>
      <div className="stack-3">
        <h1 className="t-large t-balance">
          Trinkspiele,
          <br />
          die mitdenken.
        </h1>
        <p className="t-body t-dim t-balance">
          Mit Alkohol, alkoholfrei oder als Fahrer: Du entscheidest, wie du mitspielst.
          Wenn du Alkohol trinkst, passen wir die Ansagen an dich und dein Getränk an.
        </p>
      </div>
      <div className="notice notice--neutral">
        <strong>Kurz vorab:</strong> Alle Berechnungen sind Schätzungen nach der Widmark-Formel und
        ersetzen keine medizinische Beratung. Medikamente, Müdigkeit und Tagesform verändern die
        Wirkung erheblich. Fahre nie unter Alkoholeinfluss. Im Zweifel: weniger trinken.
      </div>
      {/* Impressum und Datenschutz muessen erreichbar sein, bevor irgendetwas
          ausgefuellt wurde – hier unauffaellig, aber ohne Umweg. */}
      <div className="legal-links t-caption">
        <Link to="/impressum">Impressum</Link>
        <span aria-hidden>·</span>
        <Link to="/datenschutz">Datenschutz</Link>
      </div>
    </div>
  );
}

function ScienceNote({ profile }: { profile: Profile }) {
  const { r, source } = widmarkFactor(profile);
  const tbw = bodyWaterLiters(profile);
  return (
    <div className="notice notice--neutral">
      <div className="t-upper">So rechnet die App</div>
      Verteilungsfaktor r = <strong>{r.toFixed(2).replace('.', ',')}</strong>{' '}
      {source === 'watson'
        ? `(aus ca. ${tbw?.toFixed(1).replace('.', ',')} l Körperwasser nach Watson)`
        : '(Standardwert – mit Körpergröße wird es genauer)'}
      .
    </div>
  );
}

function Preview({ profile, drinkId }: { profile: Profile; drinkId: string }) {
  const drink = useMemo(() => DRINK_CATALOG.find((d) => d.id === drinkId)!, [drinkId]);
  // Dieselbe Rechnung wie später im Spiel – inklusive Resorptionsdefizit.
  // Sonst verspricht das Onboarding rund 10 % weniger, als der Abend kostet.
  const sips = Math.max(1, sipsToTarget({ profile, drink, events: [] }));
  const grams = sips * alcoholPerSip(drink);
  return (
    <div className="card">
      <div className="t-upper">Was das heißt</div>
      <p className="t-body" style={{ marginTop: 6 }}>
        Bis zu deinem Pegel sind es etwa <strong>{sips}</strong>{' '}
        {drink.sipIsUnit ? drink.name : `${sipUnit(drink, sips)} ${drink.name}`} (
        {grams.toFixed(0)} g reiner Alkohol) – verteilt über den Abend, nicht auf einmal.
      </p>
    </div>
  );
}
