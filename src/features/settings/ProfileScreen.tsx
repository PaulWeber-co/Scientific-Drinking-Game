import { useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { AGE_GATE_TEXT, ageGate } from '../../engine/age';
import { bodyWaterLiters, widmarkFactor } from '../../engine/bac';
import { MAX_TARGET_BAC, MIN_TARGET_BAC } from '../../engine/constants';
import type { Sex, StomachState } from '../../engine/types';
import { ListItem, NavBar, OptionalStepper, Segmented, Slider, Stepper, Toggle } from '../../components/ui';
import type { AvatarColor } from '../../components/ui/Avatar';
import { AvatarPicker } from '../profile/AvatarPicker';
import { Icon } from '../../components/icons';
import { formatBac } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { DATABASE_URL } from '../../lib/firebase';
import { useCurrentDrink, usePlayer } from '../../store/player';
import { useApp } from '../../store/app';
import { DrinkPicker } from '../drinks/DrinkPicker';
import { usePartyOptional } from '../party/PartyContext';
import { useGoBack } from '../../app/navigation';
import { useSwipeBack } from '../../lib/gestures';
import { askTilt, readTiltChoice, storeTiltChoice, tiltSupported } from '../bac/glass/useTilt';

export function ProfileScreen() {
  const nav = useNavigate();
  const profile = usePlayer((s) => s.profile);
  const patch = usePlayer((s) => s.patchProfile);
  const resetAll = usePlayer((s) => s.resetAll);
  const drink = useCurrentDrink();
  const app = useApp();
  const party = usePartyOptional();
  const [pickerOpen, setPickerOpen] = useState(false);
  const [tilt, setTilt] = useState(() => readTiltChoice() === 'granted');
  const goBack = useGoBack('/');
  const swipeRef = useSwipeBack<HTMLDivElement>(goBack);

  if (!profile) return null;
  const gate = ageGate(profile.age);
  const { r, source } = widmarkFactor(profile);
  const tbw = bodyWaterLiters(profile);

  return (
    <div className="screen" ref={swipeRef}>
      <NavBar
        title="Profil"
        left={
          <button
            className="btn btn--plain"
            onClick={() => {
              haptic('tap');
              goBack();
            }}
          >
            Zurück
          </button>
        }
      />
      <div className="stack-6">
        <section className="stack-3">
          <AvatarPicker
            name={profile.name}
            color={profile.color}
            photo={profile.photo}
            onColor={(color: AvatarColor) => patch({ color })}
            onPhoto={(photo) => patch({ photo })}
          />
          <label className="list-header t-upper" htmlFor="profile-name">Spitzname</label>
          <input
            id="profile-name"
            className="input input--center"
            value={profile.name}
            maxLength={16}
            onChange={(e) => patch({ name: e.target.value })}
          />
        </section>

        {(profile.alcoholFree || profile.designatedDriver || gate !== 'full') && (
          <div className="notice notice--neutral">
            Für alkoholfreies Mitspielen brauchst du keine Körperdaten. Wenn du später mit Alkohol
            mitspielst, prüfe hier zuerst Gewicht, Magenzustand, Getränk und Zielpegel.
          </div>
        )}

        <section className="stack-3">
          <div className="list-header t-upper">Trinken</div>
          <div className="list">
            <button className="list__item" onClick={() => setPickerOpen(true)}>
              <span className="listicon">
                <Icon name={drink.icon} size={19} />
              </span>
              <span className="grow">
                <span className="t-headline" style={{ display: 'block' }}>
                  {drink.name}
                </span>
                <span className="t-caption">{drink.abvPercent} Vol.-%</span>
              </span>
              <Icon name="chevronRight" size={17} className="list__chevron" />
            </button>
            <div className="list__item">
              <span className="grow">
                <span className="t-headline" style={{ display: 'block' }}>
                  Alkoholfrei mitspielen
                </span>
                <span className="t-caption">Du trinkst alkoholfrei mit</span>
              </span>
              <Toggle
                checked={profile.alcoholFree}
                onChange={(alcoholFree) =>
                  // Fahren heißt alkoholfrei – wer Alkoholfrei ausmacht, fährt auch nicht.
                  patch({ alcoholFree, designatedDriver: alcoholFree && profile.designatedDriver })
                }
                label="Alkoholfrei"
              />
            </div>
            <div className="list__item">
              <span className="grow">
                <span className="t-headline" style={{ display: 'block' }}>
                  Ich fahre heute
                </span>
                <span className="t-caption">
                  Sichtbar für die Runde, mit Wasserzähler statt Trinkansage
                </span>
              </span>
              <Toggle
                checked={profile.designatedDriver}
                onChange={(designatedDriver) =>
                  patch({ designatedDriver, alcoholFree: designatedDriver || profile.alcoholFree })
                }
                label="Ich fahre heute"
              />
            </div>
          </div>
          <div className="targetpick">
            <div className="t-upper">Zielpegel</div>
            <div className="targetpick__value t-mono-num">{formatBac(profile.targetBac)}</div>
            <Slider
              min={MIN_TARGET_BAC * 100}
              max={MAX_TARGET_BAC * 100}
              step={5}
              value={profile.targetBac * 100}
              onChange={(v) => patch({ targetBac: v / 100 })}
              label="Zielpegel"
            />
          </div>
        </section>

        <section className="stack-3">
          <div className="list-header t-upper">App</div>
          <div className="list">
            <div className="list__item">
              <span className="grow t-headline">Vibration</span>
              <Toggle checked={app.haptics} onChange={() => app.toggleHaptics()} label="Vibration" />
            </div>
            <div className="list__item">
              <span className="grow">
                <span className="t-headline" style={{ display: 'block' }}>
                  Töne
                </span>
                <span className="t-caption" id="ton-hinweis">
                  Am iPhone still, solange der Klingelschalter auf lautlos steht.
                </span>
              </span>
              <Toggle
                checked={app.sound}
                onChange={() => app.toggleSound()}
                label="Töne"
                describedBy="ton-hinweis"
              />
            </div>
            <div className="list__item">
              <span className="grow">
                <span className="t-headline" style={{ display: 'block' }}>
                  Bewegung reduzieren
                </span>
                <span className="t-caption" id="bewegung-hinweis">
                  Hält Glas, Fotos und Effekte still. Hilft auf älteren Handys.
                </span>
              </span>
              <Toggle
                checked={app.calmMotion}
                onChange={() => app.toggleCalmMotion()}
                label="Bewegung reduzieren"
                describedBy="bewegung-hinweis"
              />
            </div>
            {tiltSupported() && (
              <div className="list__item">
                <span className="grow">
                  <span className="t-headline" style={{ display: 'block' }}>
                    Glas mitneigen
                  </span>
                  <span className="t-caption" id="neigen-hinweis">
                    Das Getränk im Glas folgt, wenn du das Handy kippst.
                  </span>
                </span>
                <Toggle
                  checked={tilt}
                  onChange={(on) => {
                    if (!on) {
                      storeTiltChoice('denied');
                      setTilt(false);
                      return;
                    }
                    void askTilt().then((choice) => setTilt(choice === 'granted'));
                  }}
                  label="Glas mitneigen"
                  describedBy="neigen-hinweis"
                />
              </div>
            )}
            <div className="list__item">
              <span className="grow t-headline">Wasser-Erinnerung</span>
              <Toggle checked={app.waterReminder} onChange={() => app.toggleWaterReminder()} label="Wasser-Erinnerung" />
            </div>
            <div className="list__item">
              <span className="grow t-headline">Darstellung</span>
              <div style={{ width: 220 }}>
                <Segmented
                  value={app.theme}
                  onChange={(t) => app.setTheme(t)}
                  options={[
                    { value: 'system' as const, label: 'System' },
                    { value: 'dark' as const, label: 'Dunkel' },
                    { value: 'light' as const, label: 'Hell' },
                  ]}
                />
              </div>
            </div>
          </div>
        </section>

        <details className="stack-3" key={String(profile.alcoholFree || profile.designatedDriver || gate !== 'full')} open={!(profile.alcoholFree || profile.designatedDriver || gate !== 'full')}>
          <summary className="list-header t-upper">Körperwerte ▸</summary>
          <Segmented<Sex>
            value={profile.sex}
            onChange={(sex) => patch({ sex })}
            options={[
              { value: 'male', label: 'Männlich' },
              { value: 'female', label: 'Weiblich' },
              { value: 'diverse', label: 'Divers' },
            ]}
          />
          <div className="field">
            <span className="field__label">Gewicht</span>
            <Stepper label="Gewicht" value={profile.weightKg} onChange={(weightKg) => patch({ weightKg })} min={35} max={200} unit="kg" />
          </div>
          <div className="field">
            <span className="field__label">Körpergröße (optional)</span>
            <OptionalStepper
              label="Körpergröße"
              value={profile.heightCm}
              onChange={(heightCm) => patch({ heightCm })}
              defaultValue={175}
              addLabel="+ Körpergröße angeben (genauer)"
              removeLabel="Ohne Körpergröße rechnen"
              min={140}
              max={215}
              unit="cm"
            />
          </div>
          <div className="field">
            <span className="field__label">Alter</span>
            <Stepper label="Alter" value={profile.age} onChange={(age) => patch({ age })} min={12} max={99} unit="Jahre" />
          </div>
          {gate !== 'full' && <div className="notice notice--orange">{AGE_GATE_TEXT[gate]}</div>}
          <div className="field">
            <span className="field__label">Magen</span>
            <Segmented<StomachState>
              value={profile.stomach}
              onChange={(stomach) => patch({ stomach })}
              options={[
                { value: 'empty', label: 'Leer' },
                { value: 'light', label: 'Snack' },
                { value: 'full', label: 'Satt' },
              ]}
            />
          </div>
          <div className="notice notice--neutral">
            Verteilungsfaktor r = <strong>{r.toFixed(2).replace('.', ',')}</strong>{' '}
            {source === 'watson' ? `· aus ${tbw?.toFixed(1).replace('.', ',')} l Körperwasser (Watson)` : '· Standardwert'}
          </div>
        </details>

        <section className="stack-3">
          <div className="list-header t-upper">Daten & Recht</div>
          <div className="notice notice--neutral">
            <strong>Wo liegen deine Daten?</strong> Name, Alter, Gewicht, Getränk und dein Trink-Log
            liegen ausschließlich im Speicher dieses Browsers. Sie werden nie hochgeladen. In einer
            Online-Lobby werden nur Spitzname, Avatarfarbe, Getränke-Symbol, grobe Pegel-Zone und
            „fährt heute" geteilt, dazu eine kleine Kopie deines Profilbilds, falls du eines
            hast – über eine Firebase Realtime Database ({new URL(DATABASE_URL).host}, Region
            Europa). Eine Lobby ist spätestens 9 Stunden, nachdem alle sie verlassen haben,
            gelöscht. Dein Profilbild bleibt dort, bis du es entfernst oder es 90 Tage in keiner
            Runde mehr war. Fotos mit der Einwegkamera landen nur dann im gemeinsamen Album, wenn
            du in einer Online-Lobby bist – Ende-zu-Ende verschlüsselt und nach 7 Tagen gelöscht.
          </div>
          <div className="notice notice--neutral">
            <strong>Disclaimer.</strong> Alle Werte sind Schätzungen nach der Widmark-Formel mit
            Resorptionsmodell. Individuelle Faktoren (Medikamente, Krankheit, Müdigkeit,
            Ernährung, Tagesform) verändern die Wirkung erheblich. Diese App ersetzt keine
            medizinische Beratung und ist kein Messgerät. Fahre niemals unter Alkoholeinfluss.
          </div>
          <div className="list">
            <ListItem title="Impressum" onClick={() => nav('/impressum')} />
            <ListItem
              title="Datenschutz"
              subtitle="Was auf dem Gerät bleibt und was nicht"
              onClick={() => nav('/datenschutz')}
            />
          </div>
          <button
            className="btn btn--danger btn--block"
            onClick={() => {
              if (
                confirm(
                  'Profil, Trink-Log, Rückblicke, Fotos, eigene Karten und die Mitspieler auf diesem Handy löschen?',
                )
              ) {
                // Die Gäste im Pass-&-Play tragen Körperdaten anderer Leute.
                // Die blieben sonst bis zum Schließen des Tabs stehen – und
                // tauchten nach dem neuen Onboarding wieder in der Runde auf.
                party?.leave();
                party?.clearLocalPlayers();
                resetAll();
                nav('/onboarding', { replace: true });
              }
            }}
          >
            Alles zurücksetzen
          </button>
        </section>
      </div>
      <DrinkPicker open={pickerOpen} onClose={() => setPickerOpen(false)} />
    </div>
  );
}
