import { useT } from '../../i18n.jsx';
import { RACES, RACE_LABELS } from '../../../../shared/races.js';

const select = 'g-input min-h-9 rounded-lg border border-white/20 bg-black/30 px-2 py-1 text-sm';

// An NPC's race (see the README, "Races"; the Zodiac of an Iarch is its own sign, ZodiacCrest.jsx). Only the GM opens an NPC's sheet, so players never see it.
export function RacePicker({ s }) {
  const t = useT();
  const { sheet, set } = s;
  return (
    <div className="flex flex-wrap items-center gap-2" data-testid="race" data-race={sheet.race}>
      <select className={select} aria-label={t('Race')} data-testid="race-pick" value={sheet.race} onChange={(e) => set('race', e.target.value)}>
        {RACES.map((r) => (
          <option key={r} value={r}>
            {t(RACE_LABELS[r])}
          </option>
        ))}
      </select>
    </div>
  );
}
