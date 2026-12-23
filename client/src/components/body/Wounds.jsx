import { useState } from 'react';
import { useT } from '../../i18n.jsx';
import { partDamage, woundLeft } from '../../../../shared/body.js';

// A wound's colour by how bad it is (its index, 1 to 10).
export const woundColour = (index) => (index <= 3 ? 'bg-amber-400' : index <= 6 ? 'bg-orange-500' : index <= 8 ? 'bg-red-500' : 'bg-rose-700');

// The damage on a part as one bar: a segment per open wound (what is still to heal on it) and one for plain damage.
export function DamageBar({ body, part, onSegment, selected = null }) {
  const t = useT();
  const d = partDamage(body, part);
  if (!d.total) return <div className="text-xs opacity-50" data-testid="part-damage" data-total="0">{t('No damage')}</div>;
  const segs = [...d.wounds.map((w) => ({ id: w.id, n: woundLeft(w), cls: woundColour(w.index), title: t(w.name) })), ...(d.plain ? [{ id: null, n: d.plain, cls: 'bg-slate-400', title: t('Plain damage') }] : [])];
  return (
    <div data-testid="part-damage" data-total={d.total} data-plain={d.plain}>
      <div className="mb-0.5 flex text-[10px] uppercase tracking-wide opacity-50">
        <span className="flex-1">{t('Damage')}</span>
        <span>{d.total}</span>
      </div>
      <div className="flex h-3 w-full overflow-hidden rounded-full bg-white/10">
        {segs.map((s, i) => (
          <button
            key={s.id ?? 'plain'}
            type="button"
            title={`${s.title}: ${s.n}`}
            data-testid="damage-segment"
            data-wound={s.id ?? ''}
            className={`${s.cls} h-full ${i ? 'border-l border-black/40' : ''} ${selected && selected === s.id ? 'ring-2 ring-white' : ''}`}
            style={{ width: `${(s.n / d.total) * 100}%` }}
            onClick={onSegment ? () => onSegment(s.id) : undefined}
          />
        ))}
      </div>
    </div>
  );
}

// The open wounds of a part: name, how much is healed, and (tapped) what it does.
export function WoundList({ wounds }) {
  const t = useT();
  const [open, setOpen] = useState(null);
  if (!wounds.length) return null;
  return (
    <div className="flex flex-col gap-1" data-testid="part-wounds">
      {wounds.map((w) => (
        <button key={w.id} type="button" className="rounded-lg bg-white/5 px-2 py-1 text-left text-xs" data-testid="part-wound" data-name={w.name} onClick={() => setOpen(open === w.id ? null : w.id)}>
          <div className="flex flex-wrap items-center gap-x-1.5">
            <span className={`h-2 w-2 shrink-0 rounded-full ${woundColour(w.index)}`} />
            <span className="min-w-[60%] flex-1 font-medium">{t(w.name)}</span>
            <span className="shrink-0 opacity-60">{t('healed {n} of {need}', { n: w.healed, need: w.need })}</span>
          </div>
          {open === w.id && <p className="mt-1 whitespace-pre-wrap opacity-75">{t(w.text)}</p>}
        </button>
      ))}
    </div>
  );
}
