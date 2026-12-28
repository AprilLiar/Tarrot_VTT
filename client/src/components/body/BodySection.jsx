import { useState } from 'react';
import { PersonStanding } from 'lucide-react';
import { useT } from '../../i18n.jsx';
import { BodyFigure } from './BodyFigure.jsx';
import { handGear, PARTS, PART_LABELS, armorOn, partContents, equippedItems, partDamage } from '../../../../shared/body.js';
import { DamageBar, WoundList } from './Wounds.jsx';
import { HealDialog } from './HealDialog.jsx';
import { Glyph } from '../Glyph.jsx';
import { ItemFacts } from './ItemFacts.jsx';

const heading = 'grim-h mb-2 text-sm uppercase tracking-wide opacity-60';

// The Body on the sheet (see the README, "Body, equipment and armor"): the body figure beside the details of the part that is
// hovered or picked: what is worn and held there, its armor, its damage (a bar split into its wounds and plain damage) and its
// wounds. With nothing picked, everything equipped is listed. Parts are tinted red by how hurt they are.
export function BodySection({ s, compact = false }) {
  const t = useT();
  const [part, setPart] = useState(null);
  const [healing, setHealing] = useState(false);
  const pool = s.sheet.body?.heal ?? 0;
  const max = Math.max(1, s.sheet.hp?.max ?? 1);
  // Each part: armored, how hurt it is, and on a hand what is equipped there (a badge by the palm).
  const states = Object.fromEntries(PARTS.map((p) => [p, { armored: armorOn(s.sheet, p).length > 0, tint: Math.min(1, (partDamage(s.sheet.body, p).total * 2) / max), gear: handGear(s.sheet, p) }]));
  return (
    <section aria-label={t('Body')} data-testid="body-section">
      <div className="mb-2 flex items-center gap-2">
        <h2 className={`${heading} mb-0 flex flex-1 items-center gap-1.5`}><PersonStanding className="h-4 w-4 shrink-0 text-violet-300" strokeWidth={2.2} aria-hidden="true" />{t('Body')}</h2>
        {pool > 0 && (
          <button className="rounded-full bg-emerald-600/80 px-3 py-1 text-xs font-semibold" data-testid="heal-badge" onClick={() => setHealing(true)}>
            {t('{n} healing to place', { n: pool })}
          </button>
        )}
      </div>
      {healing && <HealDialog characterId={s.characterId} onClose={() => setHealing(false)} />}
      <div className="flex gap-3 group-card p-2">
        <div className="shrink-0">
          <BodyFigure states={states} selected={part} onPart={(p) => setPart(part === p ? null : p)} size={compact ? 'h-44' : 'h-64'} testId={compact ? 'card-body-figure' : 'body-figure'} />
        </div>
        <div className="min-w-0 flex-1 text-sm" data-testid="body-details">
          {part ? <PartDetails sheet={s.sheet} part={part} onClose={() => setPart(null)} /> : <Equipped sheet={s.sheet} />}
        </div>
      </div>
    </section>
  );
}

function PartDetails({ sheet, part, onClose }) {
  const t = useT();
  const c = partContents(sheet, part);
  const row = (label, items) => (
    <div>
      <div className="text-[10px] uppercase tracking-wide opacity-50">{label}</div>
      {items.length ? (
        items.map((it) => (
          <div key={it.id} className="mb-1" data-testid="part-item">
            <div className="font-medium leading-tight [overflow-wrap:anywhere]">{it.name}</div>
            <ItemFacts item={it} sheet={sheet} />
          </div>
        ))
      ) : (
        <div className="opacity-40">-</div>
      )}
    </div>
  );
  return (
    <div className="flex flex-col gap-1.5" data-testid="part-details" data-part={part}>
      <div className="flex items-center gap-2">
        <span className="flex-1 font-semibold">{t(PART_LABELS[part])}</span>
        <button className="rounded px-1.5 text-xs opacity-60 hover:opacity-100" onClick={onClose} aria-label={t('Close')}>
          <Glyph name="x" />
        </button>
      </div>
      <div className="flex gap-2 text-xs" data-testid="part-armor" data-physical={c.armor.physical} data-mental={c.armor.mental}>
        <span className="rounded bg-amber-500/20 px-1.5 py-0.5">{t('Physical armor {n}', { n: c.armor.physical })}</span>
        <span className="rounded bg-sky-500/20 px-1.5 py-0.5">{t('Mental armor {n}', { n: c.armor.mental })}</span>
      </div>
      <DamageBar body={sheet.body} part={part} />
      <WoundList wounds={partDamage(sheet.body, part).wounds} />
      {row(t('Worn'), c.worn)}
      {(part === 'left_hand' || part === 'right_hand') && row(t('Held'), c.held ? [c.held] : [])}
      {c.noSlot.length > 0 && row(t('No slot'), c.noSlot)}
    </div>
  );
}

function Equipped({ sheet }) {
  const t = useT();
  const items = equippedItems(sheet);
  if (!items.length) return <p className="text-xs opacity-60">{t('Nothing equipped. Equip items from the Inventory; tap a part to see it.')}</p>;
  return (
    <div className="flex flex-col gap-1" data-testid="equipped-list">
      <div className="text-[10px] uppercase tracking-wide opacity-50">{t('Equipped')}</div>
      {items.map((it) => (
        <div key={it.id} className="rounded-lg bg-white/5 px-2 py-1" data-testid="equipped-item">
          <div className="font-medium leading-tight [overflow-wrap:anywhere]">{it.name}</div>
          <div className="text-[11px] opacity-60">{it.equipped.parts.map((p) => t(PART_LABELS[p])).join(', ')}</div>
          <ItemFacts item={it} sheet={sheet} />
        </div>
      ))}
    </div>
  );
}
