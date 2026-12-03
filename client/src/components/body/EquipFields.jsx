import { useT } from '../../i18n.jsx';
import { input } from '../Dialog.jsx';
import { PARTS, PART_LABELS, EQUIP_MODES, EQUIP_MODE_LABELS, EQUIP_TRIGGERS, EQUIP_TRIGGER_LABELS, ARMOR_MIN, ARMOR_MAX } from '../../../../shared/body.js';
import { EffectRefs } from '../effects/EffectRefs.jsx';

// The body part of the item editor (see the README, "Body, equipment and armor"): where it equips (Worn on parts, Held in one or both
// hands, or No slot on parts), its Armor (Physical and Mental scores), and its Effects while equipped (each with a trigger).
// A weapon is always held, so only the number of hands is asked.
// `form`: { equip: { mode, parts, hands } | null, armor: { physical, mental } | null, equipEffects: [] } as strings where typed.
export function equipToForm(item) {
  return {
    equip: item?.equip ? { mode: item.equip.mode, parts: item.equip.parts ?? [], hands: item.equip.hands || 1 } : null,
    armor: item?.armor ? { physical: String(item.armor.physical), mental: String(item.armor.mental) } : null,
    equipEffects: item?.equipEffects ?? [],
  };
}

const score = (v) => Number(v);
const scoreOk = (v) => Number.isInteger(score(v)) && score(v) >= ARMOR_MIN && score(v) <= ARMOR_MAX;

export function equipValid(form, weapon) {
  if (form.armor && (!scoreOk(form.armor.physical) || !scoreOk(form.armor.mental))) return false;
  if (!weapon && form.equip?.mode === 'worn' && !form.equip.parts.length) return false;
  return true;
}

export function formToEquip(form, weapon) {
  const equip = weapon ? { mode: 'held', parts: [], hands: form.equip?.mode === 'held' ? form.equip.hands : 1 } : form.equip;
  return {
    equip,
    armor: form.armor ? { physical: score(form.armor.physical), mental: score(form.armor.mental) } : null,
    equipEffects: equip ? form.equipEffects : [],
  };
}

export function EquipFields({ form, setForm, weapon }) {
  const t = useT();
  const equip = weapon ? { mode: 'held', parts: [], hands: form.equip?.mode === 'held' ? form.equip.hands : 1 } : form.equip;
  const mode = equip?.mode ?? '';
  const setEquip = (e) => setForm({ ...form, equip: e });
  const togglePart = (p) => setEquip({ ...equip, parts: equip.parts.includes(p) ? equip.parts.filter((x) => x !== p) : [...equip.parts, p] });
  return (
    <div className="flex flex-col gap-2 rounded-lg border border-white/10 p-2 text-sm" data-testid="equip-fields">
      <label className="flex flex-col gap-1">
        {t('Equips to')}
        <select
          className={input}
          value={mode}
          disabled={weapon}
          data-testid="equip-mode"
          onChange={(e) => setEquip(e.target.value ? { mode: e.target.value, parts: e.target.value === 'held' ? [] : (equip?.parts ?? []), hands: equip?.hands || 1 } : null)}
        >
          <option value="">{t('Cannot be equipped')}</option>
          {EQUIP_MODES.map((m) => (
            <option key={m} value={m}>
              {t(EQUIP_MODE_LABELS[m])}
            </option>
          ))}
        </select>
      </label>
      {weapon && <p className="text-xs opacity-60">{t('A weapon is always held: choose one hand or both.')}</p>}
      {mode === 'held' && (
        <div className="flex gap-2" role="radiogroup" aria-label={t('Hands')}>
          {[1, 2].map((n) => (
            <button
              type="button"
              key={n}
              role="radio"
              aria-checked={equip.hands === n}
              data-testid={`equip-hands-${n}`}
              className={`min-h-9 flex-1 rounded-lg px-2 ${equip.hands === n ? 'bg-violet-700' : 'bg-white/10'}`}
              onClick={() => setEquip({ ...equip, mode: 'held', hands: n })}
            >
              {n === 1 ? t('One hand') : t('Both hands')}
            </button>
          ))}
        </div>
      )}
      {(mode === 'worn' || mode === 'none') && (
        <div className="flex flex-wrap gap-1.5" data-testid="equip-parts">
          {PARTS.map((p) => (
            <label key={p} className={`flex min-h-8 items-center gap-1.5 rounded-lg px-2 ${equip.parts.includes(p) ? 'bg-violet-700/60' : 'bg-white/10'}`}>
              <input type="checkbox" className="h-4 w-4" checked={equip.parts.includes(p)} data-testid={`equip-part-${p}`} onChange={() => togglePart(p)} />
              {t(PART_LABELS[p])}
            </label>
          ))}
          {mode === 'none' && <p className="w-full text-xs opacity-60">{t('No slot: equipped without taking a slot (rings, gloves, an undershirt). Its parts are what its armor covers.')}</p>}
        </div>
      )}
      <label className="flex min-h-9 items-center gap-2">
        <input type="checkbox" className="h-5 w-5" data-testid="item-armor" checked={!!form.armor} onChange={(e) => setForm({ ...form, armor: e.target.checked ? { physical: '0', mental: '0' } : null })} />
        {t('Armor')}
      </label>
      {form.armor && (
        <div className="grid grid-cols-2 gap-2">
          {['physical', 'mental'].map((k) => (
            <label key={k} className="flex flex-col gap-1 text-xs">
              {k === 'physical' ? t('Physical Armor Score') : t('Mental Armor Score')}
              <input
                className={input}
                inputMode="numeric"
                data-testid={`armor-${k}`}
                value={form.armor[k]}
                onChange={(e) => setForm({ ...form, armor: { ...form.armor, [k]: e.target.value } })}
              />
            </label>
          ))}
          <p className="col-span-2 text-xs opacity-60">{t('Added to the Defence of that kind when a part it is equipped to is attacked (from {min}; -2 makes it easier to hit).', { min: ARMOR_MIN })}</p>
        </div>
      )}
      {mode && (
        <EffectRefs
          value={form.equipEffects}
          onChange={(v) => setForm({ ...form, equipEffects: v })}
          title={t('Effects while equipped')}
          testId="equip-effects"
          cycle={{ key: 'trigger', options: EQUIP_TRIGGERS.map((v) => ({ value: v, label: t(EQUIP_TRIGGER_LABELS[v]) })) }}
        />
      )}
    </div>
  );
}
