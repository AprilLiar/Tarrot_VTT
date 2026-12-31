import { useState } from 'react';
import { btn, input } from '../Dialog.jsx';
import { IntInput } from '../sheet/fields.jsx';
import { statusesValid } from '../StatusSetup.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { AutoCrit, DiceList, StatusList, isNum, label, select, box } from '../arcane/editors.jsx';
import * as D from '../../../../shared/rules-data.js';
import { DURATIONS, DURATION_LABELS, PART_TYPES, PART_LABELS, MAX_PARTS, MAX_USES, allScopes } from '../../../../shared/effects.js';
import { EFFECT_ICONS } from '../scene/effectIconData.js';
import { effectCatalog } from './useEffectLibrary.js';
import { effectSummary, scopeText } from './effectText.js';
import { useT } from '../../i18n.jsx';
import { Glyph } from '../Glyph.jsx';

// The editor of an Effect (the monolith system of shared/effects.js): a name, how long it lasts, optional uses and a list of parts, each
// a lever.

const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const n0 = '0';

export const blankPart = (type) => {
  switch (type) {
    case 'roll': return { type, scope: 'all', adv: n0, bonus: n0, dice: [] };
    case 'against': return { type, adv: n0, bonus: n0 };
    case 'defence': return { type, physical: n0, mental: n0 };
    case 'stats': return { type, movement: n0, maxAp: n0, maxHp: n0 };
    case 'combat': return { type, damageDealt: n0, damageTaken: n0, crit: n0, dc: n0 };
    case 'resist': return { type, kind: D.DAMAGE_TYPES[0], mode: 'flat', flat: '1' };
    case 'saves': return { type, status: 'dazed', adv: n0, bonus: n0, immune: false };
    case 'grant': return { type, statuses: [], temp: n0 };
    default: return { type: 'text', text: '' };
  }
};

const numFields = { roll: [['adv', -10, 10], ['bonus', -99, 99]], against: [['adv', -10, 10], ['bonus', -99, 99]], defence: [['physical', -99, 99], ['mental', -99, 99]], stats: [['movement', -99, 99], ['maxAp', -10, 10], ['maxHp', -999, 999]], combat: [['damageDealt', -99, 99], ['damageTaken', -99, 99], ['crit', -19, 19], ['dc', -99, 99]], resist: [], saves: [['adv', -10, 10], ['bonus', -99, 99]], grant: [['temp', 0, 999]], text: [] };

export const partToForm = (p) => {
  const f = { ...p };
  for (const [k] of numFields[p.type] ?? []) f[k] = String(p[k]);
  if (p.type === 'resist') f.flat = String(p.flat);
  return f;
};
export const formToPart = (f) => {
  const p = { ...f };
  for (const [k] of numFields[f.type] ?? []) p[k] = Number(f[k]);
  if (f.type === 'resist') p.flat = f.mode === 'flat' ? Number(f.flat) : 0;
  return p;
};
export const partValid = (f) => (numFields[f.type] ?? []).every(([k, lo, hi]) => isNum(f[k], lo, hi)) && (f.type !== 'resist' || f.mode !== 'flat' || isNum(f.flat, -99, 99)) && statusesValid(f.statuses);

export const effectToForm = (e) => ({
  name: e?.name ?? '',
  description: e?.description ?? '',
  icon: e?.icon ?? '',
  duration: e?.duration ?? 'long',
  usesOn: e?.uses != null,
  uses: String(e?.uses ?? 1),
  once: !!e?.once,
  parts: (e?.parts ?? []).map(partToForm),
});
export const formToEffect = (f) => ({
  name: f.name.trim(),
  description: f.description,
  icon: f.icon,
  duration: f.duration,
  uses: f.usesOn ? Number(f.uses) : null,
  once: !!f.once,
  parts: f.parts.map(formToPart),
});
const effectValid = (f) => f.name.trim().length > 0 && (!f.usesOn || isNum(f.uses, 1, MAX_USES)) && f.parts.every(partValid);

function Num({ f, k, up, text }) {
  const t = useT();
  return (
    <label className={label}>
      {t(text)}
      <IntInput label={t(text)} value={f[k]} onChange={(v) => up({ [k]: v })} />
    </label>
  );
}

export function PartEditor({ part, setPart, onRemove }) {
  const t = useT();
  const up = (patch) => setPart({ ...part, ...patch });
  return (
    <div className={box} data-testid="effect-part" data-type={part.type}>
      <div className="flex items-center gap-2">
        <div className="min-w-0 flex-1 text-sm font-medium">{t(PART_LABELS[part.type])}</div>
        <button type="button" className={`${btn} min-h-9 px-3`} aria-label={t('Remove part')} onClick={onRemove}>
          <Glyph name="x" />
        </button>
      </div>
      {part.type === 'roll' && (
        <>
          <label className={label}>
            {t('Which rolls')}
            <select className={select} aria-label={t('Which rolls')} data-testid="part-scope" value={part.scope} onChange={(e) => up({ scope: e.target.value })}>
              {allScopes().map((s) => (
                <option key={s} value={s}>
                  {scopeText(s, t)}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Num f={part} k="adv" up={up} text="Advantage (negative: Disadvantage)" />
            <Num f={part} k="bonus" up={up} text="Bonus" />
          </div>
          <DiceList value={part.dice} onChange={(v) => up({ dice: v })} title={t('Dice Roll Bonuses')} />
          <AutoCrit on={part.autoCrit} onChange={(v) => up({ autoCrit: v })} text={t('These rolls count as a 20 and roll no d20 (never the roll of a Stance).')} testId="part-auto-crit" />
        </>
      )}
      {part.type === 'against' && (
        <>
          <p className="text-xs opacity-60">{t('Changes the attack rolls made AGAINST the one who has the Effect.')}</p>
          <div className="grid grid-cols-2 gap-2">
            <Num f={part} k="adv" up={up} text="Advantage for the attacker (negative: Disadvantage)" />
            <Num f={part} k="bonus" up={up} text="Bonus for the attacker" />
          </div>
        </>
      )}
      {part.type === 'defence' && (
        <div className="grid grid-cols-2 gap-2">
          <Num f={part} k="physical" up={up} text="Physical Defence" />
          <Num f={part} k="mental" up={up} text="Mental Defence" />
        </div>
      )}
      {part.type === 'stats' && (
        <div className="grid grid-cols-3 gap-2">
          <Num f={part} k="movement" up={up} text="Movement" />
          <Num f={part} k="maxAp" up={up} text="Max AP" />
          <Num f={part} k="maxHp" up={up} text="Max HP" />
        </div>
      )}
      {part.type === 'combat' && (
        <div className="grid grid-cols-2 gap-2">
          <Num f={part} k="damageDealt" up={up} text="Damage it deals" />
          <Num f={part} k="damageTaken" up={up} text="Damage it takes" />
          <Num f={part} k="crit" up={up} text="Critical Hit threshold (negative lowers it)" />
          <Num f={part} k="dc" up={up} text="Save DC of its statuses" />
        </div>
      )}
      {part.type === 'resist' && (
        <div className="grid grid-cols-2 gap-2">
          <label className={label}>
            {t('Damage type')}
            <select className={select} aria-label={t('Damage type')} value={part.kind} onChange={(e) => up({ kind: e.target.value })}>
              {D.DAMAGE_TYPES.map((k) => (
                <option key={k} value={k}>
                  {t(cap(k))}
                </option>
              ))}
            </select>
          </label>
          <label className={label}>
            {t('Kind')}
            <select className={select} aria-label={t('Kind')} value={part.mode} onChange={(e) => up({ mode: e.target.value })}>
              <option value="flat">{t('Flat (X)')}</option>
              <option value="half">{t('Half')}</option>
              <option value="double">{t('Double')}</option>
              <option value="immunity">{t('Immunity')}</option>
            </select>
          </label>
          {part.mode === 'flat' && <Num f={part} k="flat" up={up} text="X (positive takes less)" />}
        </div>
      )}
      {part.type === 'saves' && (
        <>
          <label className={label}>
            {t('Status')}
            <select className={select} aria-label={t('Status')} data-testid="part-status" value={part.status} onChange={(e) => up({ status: e.target.value })}>
              {D.STATUSES.map((s) => (
                <option key={s.key} value={s.key}>
                  {t(s.name)}
                </option>
              ))}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <Num f={part} k="adv" up={up} text="Advantage (negative: Disadvantage)" />
            <Num f={part} k="bonus" up={up} text="Bonus" />
          </div>
          <label className="flex min-h-10 items-start gap-2 text-sm">
            <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" data-testid="part-immune" checked={part.immune} onChange={(e) => up({ immune: e.target.checked })} />
            <span>
              {t('Immune to it')}
              <span className="block text-xs opacity-60">{t('Nothing can put the status on, and it goes when the Effect starts. The GM can still set it by hand on the sheet.')}</span>
            </span>
          </label>
        </>
      )}
      {part.type === 'grant' && (
        <>
          <StatusList plain value={part.statuses} onChange={(v) => up({ statuses: v })} title={t('Statuses put on when it starts (they last as the Effect does)')} />
          <Num f={part} k="temp" up={up} text="Temp HP when it starts" />
        </>
      )}
      {part.type === 'text' && (
        <textarea className={`${input} min-h-16`} aria-label={t('Note')} placeholder={t('A note for the table (not automated)')} value={part.text} maxLength={D.TEXT_MAX} onChange={(e) => up({ text: e.target.value })} />
      )}
    </div>
  );
}

// The Effect dialog: for the GM's global library and for a character's own.
export function EffectDialog({ effect, onClose, onSave }) {
  const t = useT();
  const [f, setF] = useState(() => effectToForm(effect));
  const [adding, setAdding] = useState('roll');
  const up = (patch) => setF({ ...f, ...patch });
  return (
    <FormDialog title={effect ? t('Edit Effect') : t('New Effect')} submitLabel={effect ? t('Save') : t('Add')} onClose={onClose} canSubmit={effectValid(f)} run={() => onSave(formToEffect(f))}>
      <label className={label}>
        {t('Name')}
        <input className={input} data-testid="effect-name" value={f.name} maxLength={D.NAME_MAX} autoFocus onChange={(e) => up({ name: e.target.value })} />
      </label>
      <label className={label}>
        {t('Description')}
        <textarea className={`${input} min-h-16`} value={f.description} maxLength={D.TEXT_MAX} onChange={(e) => up({ description: e.target.value })} />
      </label>
      <div className="flex flex-col gap-1 text-sm">
        {t('How long it lasts')}
        <div className="grid grid-cols-2 gap-1" role="radiogroup" aria-label={t('How long it lasts')} data-testid="effect-duration">
          {DURATIONS.map((d) => (
            <button type="button" key={d} role="radio" aria-checked={f.duration === d} data-testid={`effect-duration-${d}`} className={`min-h-9 rounded-md px-2 text-xs ${f.duration === d ? 'bg-violet-700 text-white' : 'bg-white/10 active:bg-white/20'}`} onClick={() => up({ duration: d })}>
              {t(DURATION_LABELS[d])}
            </button>
          ))}
        </div>
      </div>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="h-5 w-5" data-testid="effect-uses-on" checked={f.usesOn} onChange={(e) => up({ usesOn: e.target.checked })} />
        {t('It ends after a number of attacks (Uses)')}
      </label>
      {f.usesOn && <IntInput label={t('Uses')} value={f.uses} onChange={(v) => up({ uses: v })} />}
      <label className="flex min-h-10 items-start gap-2 text-sm">
        <input type="checkbox" className="mt-0.5 h-5 w-5 shrink-0" data-testid="effect-once" checked={f.once} onChange={(e) => up({ once: e.target.checked })} />
        <span>
          {t('Applies Once')}
          <span className="block text-xs opacity-60">{t('Ends after the next attack against its bearer; when someone put it on another character, after their next attack on that character.')}</span>
        </span>
      </label>
      <label className={label}>
        {t('Icon on the token')}
        <select className={select} aria-label={t('Icon on the token')} data-testid="effect-icon" value={f.icon} onChange={(e) => up({ icon: e.target.value })}>
          <option value="">{t('Default')}</option>
          {Object.keys(EFFECT_ICONS).map((k) => (
            <option key={k} value={k}>
              {k}
            </option>
          ))}
        </select>
      </label>
      <div className="text-sm">{t('What it does')}</div>
      {f.parts.map((p, i) => (
        <PartEditor key={i} part={p} setPart={(next) => up({ parts: f.parts.map((x, j) => (j === i ? next : x)) })} onRemove={() => up({ parts: f.parts.filter((_, j) => j !== i) })} />
      ))}
      {f.parts.length < MAX_PARTS && (
        <div className="flex gap-2">
          <select className={select} aria-label={t('Part to add')} data-testid="effect-part-type" value={adding} onChange={(e) => setAdding(e.target.value)}>
            {PART_TYPES.map((p) => (
              <option key={p} value={p}>
                {t(PART_LABELS[p])}
              </option>
            ))}
          </select>
          <button type="button" className={btn} data-testid="effect-add-part" onClick={() => up({ parts: [...f.parts, blankPart(adding)] })}>
            {t('Add part')}
          </button>
        </div>
      )}
    </FormDialog>
  );
}

export { effectCatalog, effectSummary };
