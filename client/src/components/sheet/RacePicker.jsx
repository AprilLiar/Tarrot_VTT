import { useT } from '../../i18n.jsx';
import { stoneInfo } from '../../../../shared/spells.js';
import { RACES, RACE_LABELS, isIarch } from '../../../../shared/races.js';
import { ZODIAC } from '../../../../shared/stances.js';

const select = 'g-input min-h-9 rounded-lg border border-white/20 bg-black/30 px-2 py-1 text-sm';

// An NPC's race, and the Zodiac of an Iarch (see the README, "Races"). Only the GM opens an NPC's sheet, so players never see it.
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
      {isIarch(sheet) && (
        <select className={`${select} ${sheet.iarchSign ? '' : 'border-amber-400'}`} aria-label={t('Zodiac')} data-testid="race-sign" value={sheet.iarchSign ?? ''} onChange={(e) => set('iarchSign', e.target.value || null)}>
          <option value="">{t('Choose a Zodiac')}</option>
          {ZODIAC.map((sign) => (
            <option key={sign} value={sign}>
              {t(stoneInfo(sign).name)}
            </option>
          ))}
        </select>
      )}
    </div>
  );
}
