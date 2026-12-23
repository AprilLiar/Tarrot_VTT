import { useState } from 'react';
import { btn } from '../Dialog.jsx';
import { Segmented } from '../Segmented.jsx';
import { MAX_LIST } from '../../../../shared/arcane.js';
import { useEffectLibrary } from './useEffectLibrary.js';
import { useOwnEffects } from './ownEffects.js';
import { useT } from '../../i18n.jsx';
import { Glyph } from '../Glyph.jsx';

const select = 'min-h-11 w-full rounded-lg border border-white/20 bg-black/30 px-2 text-base';

// Effects that a weapon, an Enhancement or a Stance band puts on somebody: [{ id, to: 'target' | 'self' }].
// `cycle`: instead of the user/targets switch, a button that steps each reference through `cycle.options` ([{ value, label }]) in its
// `cycle.key` field (the trigger of an item's Effects while equipped).
export function EffectRefs({ value, onChange, title, selfOnly = false, cycle = null, testId = 'effect-refs' }) {
  const t = useT();
  const globals = useEffectLibrary();
  const own = useOwnEffects();
  const lib = [...globals.map((e) => ({ ...e, origin: 'global' })), ...own.map((e) => ({ ...e, origin: 'character' }))];
  const [pick, setPick] = useState('');
  const chosen = pick || lib[0]?.id || '';
  return (
    <div className="flex flex-col gap-1 text-sm" data-testid={testId}>
      {title}
      <div className="flex flex-col gap-2">
        {value.map((r, i) => {
          const e = lib.find((x) => x.id === r.id);
          return (
            <div key={`${r.id}:${r.to}`} className="flex items-center gap-2 rounded-lg bg-white/5 p-2" data-testid="effect-ref" data-id={r.id}>
              <span className="min-w-0 flex-1 truncate font-medium">{e?.name ?? t('(missing Effect)')}</span>
              {cycle && (
                <button
                  type="button"
                  className={`${btn} min-h-9 px-3 text-xs`}
                  data-testid="effect-ref-cycle"
                  data-value={r[cycle.key]}
                  onClick={() => {
                    const i0 = cycle.options.findIndex((o) => o.value === r[cycle.key]);
                    const nextValue = cycle.options[(i0 + 1) % cycle.options.length].value;
                    onChange(value.map((x, j) => (j === i ? { ...x, [cycle.key]: nextValue } : x)));
                  }}
                >
                  {cycle.options.find((o) => o.value === r[cycle.key])?.label ?? cycle.options[0].label}
                </button>
              )}
              {!selfOnly && !cycle && (
                <ToWhom value={r.to} onChange={(to) => onChange(value.map((x, j) => (j === i ? { ...x, to } : x)))} testPrefix="effect-ref-to" />
              )}
              <button type="button" className="h-8 w-8 rounded-full bg-white/10" aria-label={t('Remove')} onClick={() => onChange(value.filter((_, j) => j !== i))}>
                <Glyph name="x" />
              </button>
            </div>
          );
        })}
      </div>
      {value.length < MAX_LIST && lib.length > 0 && (
        <div className="flex gap-2">
          <select className={select} aria-label={t('Effect')} data-testid="effect-ref-pick" value={chosen} onChange={(e) => setPick(e.target.value)}>
            {lib.map((e) => (
              <option key={e.id} value={e.id}>
                {e.name}
              </option>
            ))}
          </select>
          <button type="button" className={btn} data-testid="effect-ref-add" onClick={() => !value.some((r) => r.id === chosen) && onChange([...value, cycle ? { id: chosen, [cycle.key]: cycle.options[0].value } : { id: chosen, to: selfOnly ? 'self' : 'target' }])}>
            {t('Add Effect')}
          </button>
        </div>
      )}
      {lib.length === 0 && <p className="text-xs opacity-50">{t('No Effects exist yet. Make some in the Effects section of the General tab.')}</p>}
    </div>
  );
}

// Who an Effect goes on: the targets or the user, as two choices side by side.
export function ToWhom({ value, onChange, testPrefix }) {
  const t = useT();
  return (
    <Segmented
      className="w-52 shrink-0"
      options={[
        ['target', t('On the targets')],
        ['self', t('On the user')],
      ]}
      value={value === 'self' ? 'self' : 'target'}
      onChange={onChange}
      label={t('Put it on')}
      testPrefix={testPrefix}
    />
  );
}
