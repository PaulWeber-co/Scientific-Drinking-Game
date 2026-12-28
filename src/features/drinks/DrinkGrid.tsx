import { DrinkPhoto } from '../../components/ui/DrinkPhoto';
import { DRINK_CATALOG } from '../../engine/drinks';

const WITH_ALCOHOL = DRINK_CATALOG.filter((d) => d.abvPercent > 0);

/** Alle Getränke mit Alkohol als Kacheln, eins davon gewählt. */
export function DrinkGrid({ value, onChange }: { value: string; onChange: (id: string) => void }) {
  return (
    <div className="drinkgrid">
      {WITH_ALCOHOL.map((d) => (
        <button
          key={d.id}
          type="button"
          className={`drinktile pressable ${value === d.id ? 'drinktile--on' : ''}`}
          aria-pressed={value === d.id}
          onClick={() => onChange(d.id)}
        >
          <DrinkPhoto id={d.id} fallback={d.icon} />
          <span className="drinktile__name">{d.name}</span>
        </button>
      ))}
    </div>
  );
}
