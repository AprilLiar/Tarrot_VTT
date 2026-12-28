import { useT } from '../../i18n.jsx';
import { DamageIcon, damageColor } from '../arcane/DamageIcon.jsx';
import { restoreText } from '../arcane/RestoreFields.jsx';
import { useEffectLibrary, effectCatalog } from '../effects/useEffectLibrary.js';
import * as D from '../../../../shared/rules-data.js';

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// What a worn or held item does, under its name in the Body section: a weapon's damage and type, the Defence it is rolled against, its AP and
// Range, its dice, statuses and Unique Effects; armor's scores; the Effects it gives while equipped; its uses and State.
export function ItemFacts({ item, sheet }) {
  const t = useT();
  const globals = useEffectLibrary();
  const w = item.weapon;
  const chip = 'rounded bg-white/10 px-1.5 py-0.5 leading-tight';
  const statuses = (w?.statuses ?? []).map((st) => {
    const info = D.STATUSES.find((x) => x.key === st.key);
    return info?.stackable ? `${t(info.name)} ${st.stacks}` : t(info?.name);
  });
  const effects = [...(item.equipEffects ?? []), ...(w?.effects ?? [])].map((r) => effectCatalog(globals, sheet).find((e) => e.id === r.id)?.name).filter(Boolean);
  const facts = [
    w && (w.defence === 'mental' ? t('Mental Defence') : t('Physical Defence')),
    w && t('{n} AP', { n: w.ap }),
    w && w.range != null && t('Range {n}', { n: w.range }),
    ...(w?.dice ?? []).map((d) => `${d.sign < 0 ? '-' : '+'}d${d.sides}`),
    ...statuses,
    ...(w?.unique ?? []).map((u) => u.name),
    ...(w?.restores ?? []).map((r) => restoreText(r, t)),
    ...effects,
    item.uses && t('Uses {n} / {max}', { n: item.uses.current, max: item.uses.max }),
    item.state || null,
  ].filter(Boolean);
  if (!w && !item.armor && !facts.length) return null;
  return (
    <div className="mt-0.5 flex flex-wrap items-center gap-1 text-[11px]" data-testid="item-facts">
      {w && (
        <span className={`${chip} flex items-center gap-1 text-xs font-semibold`} style={{ color: damageColor(w.kind) }} data-testid="item-damage">
          {w.kind !== 'true' && <DamageIcon kind={w.kind} size={14} title={t(cap(w.kind))} />}
          {w.base} {t(cap(w.kind))}
        </span>
      )}
      {item.armor && <span className={`${chip} !bg-amber-500/20`}>{t('Armor: P {p} / M {m}', { p: item.armor.physical, m: item.armor.mental })}</span>}
      {facts.map((f, i) => (
        <span key={i} className={chip}>
          {f}
        </span>
      ))}
    </div>
  );
}
