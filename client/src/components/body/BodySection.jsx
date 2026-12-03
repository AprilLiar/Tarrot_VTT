import { useState } from 'react';
import { useApp } from '../../AppContext.jsx';
import { useT } from '../../i18n.jsx';
import { BodyFigure } from './BodyFigure.jsx';
import { PARTS, PART_LABELS, armorOn, partContents, equippedItems } from '../../../../shared/body.js';

const heading = 'mb-2 text-sm uppercase tracking-wide opacity-60';

// The Body on the sheet (see the README, "Body, equipment and armor"): the vitruvian man beside the details of the part that is
// hovered or picked: what is worn and held there and its armor. With nothing picked, everything equipped is listed. The GM picks the
// figure (male or female) here; players never see that switch.
export function BodySection({ s }) {
  const t = useT();
  const { identity } = useApp();
  const gm = identity?.role === 'gm';
  const [part, setPart] = useState(null);
  const body = s.sheet.body ?? { figure: 'male' };
  const states = Object.fromEntries(PARTS.map((p) => [p, { armored: armorOn(s.sheet, p).length > 0 }]));
  return (
    <section aria-label={t('Body')} data-testid="body-section">
      <div className="mb-2 flex items-center gap-2">
        <h2 className={`${heading} mb-0 flex-1`}>{t('Body')}</h2>
        {gm && (
          <div className="flex overflow-hidden rounded-lg text-xs" role="radiogroup" aria-label={t('Figure')} data-testid="body-figure-switch">
            {[
              ['male', t('Male')],
              ['female', t('Female')],
            ].map(([f, label]) => (
              <button
                key={f}
                role="radio"
                aria-checked={body.figure === f}
                data-testid={`figure-${f}`}
                className={`min-h-8 px-2.5 ${body.figure === f ? 'bg-violet-700' : 'bg-white/10 active:bg-white/20'}`}
                onClick={() => body.figure !== f && s.set('body.figure', f)}
              >
                {label}
              </button>
            ))}
          </div>
        )}
      </div>
      <div className="flex gap-3 rounded-xl border border-white/10 bg-white/5 p-2">
        <div className="shrink-0">
          <BodyFigure figure={body.figure} states={states} selected={part} onPart={(p) => setPart(part === p ? null : p)} size="h-52" />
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
          <div key={it.id} className="truncate" data-testid="part-item">
            {it.name}
            {it.armor && <span className="ml-1 text-xs text-amber-300">{t('P {p} / M {m}', { p: it.armor.physical, m: it.armor.mental })}</span>}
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
          x
        </button>
      </div>
      <div className="flex gap-2 text-xs" data-testid="part-armor" data-physical={c.armor.physical} data-mental={c.armor.mental}>
        <span className="rounded bg-amber-500/20 px-1.5 py-0.5">{t('Physical armor {n}', { n: c.armor.physical })}</span>
        <span className="rounded bg-sky-500/20 px-1.5 py-0.5">{t('Mental armor {n}', { n: c.armor.mental })}</span>
      </div>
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
        <div key={it.id} className="flex items-baseline gap-1">
          <span className="min-w-0 flex-1 truncate">{it.name}</span>
          <span className="shrink-0 text-[11px] opacity-60">{it.equipped.parts.map((p) => t(PART_LABELS[p])).join(', ')}</span>
        </div>
      ))}
    </div>
  );
}
