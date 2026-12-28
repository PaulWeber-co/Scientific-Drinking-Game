import { formatTime, plural } from '../../lib/format';
import { haptic } from '../../lib/haptics';
import { Icon } from '../../components/icons';
import { useBacEvents, usePlayer } from '../../store/player';

/**
 * Eigene Bühne für die Person, die heute fährt: sichtbar, mit Wasserzähler
 * statt Trinkansage. Der alkoholfreie Modus allein reicht nicht – er ist
 * unsichtbar, und genau deshalb wird trotzdem nachgeschenkt.
 *
 * Aufgebaut wie eine Liste in den iOS-Einstellungen: ein Zeichen, zwei
 * Zeilen, rechts der Zähler – mit Minus, denn vertippt hat man sich schnell.
 */
export function DriverCard() {
  const profile = usePlayer((s) => s.profile);
  const water = usePlayer((s) => s.waterCount);
  const addWater = usePlayer((s) => s.addWater);
  const removeWater = usePlayer((s) => s.removeWater);
  const log = useBacEvents();

  if (!profile?.designatedDriver) return null;
  const lastDrink = log.length ? Math.max(...log.map((e) => e.at)) : null;

  return (
    <div className="list fahrer">
      <div className="list__item">
        <span className="fahrer__zeichen">
          <Icon name="steering" size={24} />
        </span>
        <span className="grow">
          <span className="t-headline" style={{ display: 'block' }}>
            Du fährst heute
          </span>
          <span className="t-caption">
            {lastDrink
              ? `Letzter Drink um ${formatTime(lastDrink)}, ab jetzt nur noch Wasser`
              : 'Trinkansagen gelten für dich alkoholfrei'}
          </span>
        </span>
      </div>
      <div className="list__item">
        <span className="fahrer__zeichen fahrer__zeichen--wasser">
          <Icon name="droplet" size={21} />
        </span>
        <span className="grow">
          <span className="t-headline" style={{ display: 'block' }}>
            Wasser
          </span>
          <span className="t-caption" aria-live="polite">
            {water} {plural(water, 'Glas', 'Gläser')} heute
          </span>
        </span>
        <span className="fahrer__zaehler">
          <button
            aria-label="Ein Glas weniger"
            disabled={water === 0}
            onClick={() => {
              haptic('tap');
              removeWater();
            }}
          >
            <Icon name="minus" size={18} strokeWidth={2.2} />
          </button>
          <button
            aria-label="Ein Glas Wasser mehr"
            onClick={() => {
              haptic('success');
              addWater();
            }}
          >
            <Icon name="plus" size={18} strokeWidth={2.2} />
          </button>
        </span>
      </div>
    </div>
  );
}
