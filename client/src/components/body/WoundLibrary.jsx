import { useEffect, useState } from 'react';
import { HeartCrack } from 'lucide-react';
import { SectionHeading } from '../Heading.jsx';
import { call } from '../../AppContext.jsx';
import { socket } from '../../socket.js';
import { btn, input } from '../Dialog.jsx';
import { IntInput } from '../sheet/fields.jsx';
import { statusesValid } from '../StatusSetup.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { StatusList, isNum, label, select } from '../arcane/editors.jsx';
import { PartEditor, blankPart, partToForm, formToPart, partValid } from '../effects/EffectEditor.jsx';
import { effectSummary } from '../effects/effectText.js';
import { PART_TYPES, PART_LABELS as EFFECT_PART_LABELS, MAX_PARTS } from '../../../../shared/effects.js';
import { PART_LISTS, PART_LIST_LABELS } from '../../../../shared/wounds.js';
import * as D from '../../../../shared/rules-data.js';
import { useT } from '../../i18n.jsx';
import { woundColour } from './Wounds.jsx';

const heading = 'grim-h mb-2 text-sm uppercase tracking-wide opacity-60';
const card = 'group-card p-3';
// The ten lists: 1-5 by body part, 6-10 by damage type.
const LISTS = [...PART_LISTS.map((l) => ({ key: l, label: PART_LIST_LABELS[l], range: [1, 2, 3, 4, 5] })), ...D.DAMAGE_TYPES.map((k) => ({ key: k, label: k.charAt(0).toUpperCase() + k.slice(1), range: [6, 7, 8, 9, 10] }))];

export function useWoundLibrary() {
  const [wounds, setWounds] = useState(null);
  useEffect(() => {
    let alive = true;
    call('wound:library').then((r) => alive && r.ok && setWounds(r.wounds));
    const on = (p) => setWounds(p.wounds);
    socket.on('wound:library', on);
    return () => {
      alive = false;
      socket.off('wound:library', on);
    };
  }, []);
  return wounds;
}

// The Wounds library (GM, on the Arcane page): 80 fixed slots, 1-5 by body part and 6-10 by damage type. Each can be edited and put
// back to its default.
export function WoundLibrary() {
  const t = useT();
  const wounds = useWoundLibrary();
  const [list, setList] = useState('head');
  const [editing, setEditing] = useState(null); // a slot
  const current = LISTS.find((l) => l.key === list);
  return (
    <section aria-label={t('Wounds')} data-testid="wound-library">
      <SectionHeading icon={HeartCrack} as="h3" hint={t('A Heavy Hit or better opens a wound on the part it hits: 1-5 come from the part, 6-10 from the damage type (True damage uses Bludgeoning). A wound lasts until its damage is healed.')}>{t('Wounds')}</SectionHeading>
      <select className={`${select} mb-2 max-w-xs`} aria-label={t('Wound list')} data-testid="wound-list" value={list} onChange={(e) => setList(e.target.value)}>
        {LISTS.map((l) => (
          <option key={l.key} value={l.key}>
            {l.range[0] === 1 ? t('{part} (1-5)', { part: t(l.label) }) : t('{type} (6-10)', { type: t(l.label) })}
          </option>
        ))}
      </select>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {wounds &&
          current.range.map((i) => {
            const slot = `${list}:${i}`;
            const w = wounds[slot];
            return (
              <div key={slot} className={card} data-testid="wound-slot" data-slot={slot} data-name={w.name}>
                <div className="flex items-center gap-2">
                  <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-xs font-bold text-black ${woundColour(i)}`}>{i}</span>
                  <span className="min-w-0 flex-1 truncate font-medium">{t(w.name)}</span>
                  {w.edited && <span className="rounded bg-white/10 px-1.5 text-xs opacity-70">{t('Edited')}</span>}
                </div>
                <div className="mt-1 text-xs opacity-70">{t(w.text)}</div>
                {w.parts.length > 0 && <div className="mt-1 text-xs opacity-50">{effectSummary({ ...w, duration: 'long' }, t)}</div>}
                <div className="mt-2 flex flex-wrap gap-2">
                  <button className={btn} data-testid="wound-edit" onClick={() => setEditing(slot)}>
                    {t('Edit')}
                  </button>
                  {w.edited && (
                    <button className={btn} data-testid="wound-reset" onClick={() => call('wound:reset', { slot })}>
                      {t('Reset to default')}
                    </button>
                  )}
                </div>
              </div>
            );
          })}
      </div>
      {editing && wounds && <WoundDialog slot={editing} wound={wounds[editing]} onClose={() => setEditing(null)} />}
    </section>
  );
}

function WoundDialog({ slot, wound, onClose }) {
  const t = useT();
  const hand = slot.startsWith('hand:');
  const [f, setF] = useState(() => ({
    name: t(wound.name),
    text: t(wound.text),
    parts: wound.parts.map(partToForm),
    starts: wound.starts.map((s) => ({ ...s, dc: 'auto' })),
    handBonus: String(wound.hand?.bonus ?? 0),
    handAdv: String(wound.hand?.adv ?? 0),
    disable: !!wound.hand?.disable,
    noTwo: !!wound.hand?.noTwo,
    twice: wound.healFactor === 2,
  }));
  const [adding, setAdding] = useState('roll');
  const up = (patch) => setF({ ...f, ...patch });
  const valid = f.name.trim().length > 0 && f.parts.every(partValid) && statusesValid(f.starts) && (!hand || (isNum(f.handBonus, -20, 20) && isNum(f.handAdv, -5, 5)));
  const save = () =>
    call('wound:save', {
      slot,
      wound: {
        name: f.name.trim(),
        text: f.text,
        parts: f.parts.map(formToPart),
        starts: f.starts.map((s) => ({ key: s.key, stacks: s.stacks, duration: s.duration })),
        hand: hand ? { bonus: Number(f.handBonus), adv: Number(f.handAdv), disable: f.disable, noTwo: f.noTwo } : null,
        healFactor: f.twice ? 2 : 1,
      },
    });
  return (
    <FormDialog title={t('Edit wound')} submitLabel={t('Save')} onClose={onClose} canSubmit={valid} run={save}>
      <label className={label}>
        {t('Name')}
        <input className={input} data-testid="wound-name" value={f.name} maxLength={D.NAME_MAX} onChange={(e) => up({ name: e.target.value })} />
      </label>
      <label className={label}>
        {t('What it does (shown to the table)')}
        <textarea className={`${input} min-h-16`} data-testid="wound-text" value={f.text} maxLength={D.TEXT_MAX} onChange={(e) => up({ text: e.target.value })} />
      </label>
      {hand && (
        <div className="flex flex-col gap-2 rounded-lg bg-white/5 p-2 text-sm">
          {t('Attacks with what this hand holds')}
          <div className="grid grid-cols-2 gap-2">
            <IntInput label={t('Bonus')} value={f.handBonus} onChange={(v) => up({ handBonus: v })} />
            <IntInput label={t('Advantage levels')} value={f.handAdv} onChange={(v) => up({ handAdv: v })} />
          </div>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-5 w-5" checked={f.disable} onChange={(e) => up({ disable: e.target.checked })} />
            {t('Drops what it holds; the hand holds nothing until healed')}
          </label>
          <label className="flex items-center gap-2">
            <input type="checkbox" className="h-5 w-5" checked={f.noTwo} onChange={(e) => up({ noTwo: e.target.checked })} />
            {t('Cannot help hold a two-handed item')}
          </label>
        </div>
      )}
      <label className="flex items-center gap-2 text-sm">
        <input type="checkbox" className="h-5 w-5" data-testid="wound-twice" checked={f.twice} onChange={(e) => up({ twice: e.target.checked })} />
        {t('Needs twice its damage healed to close')}
      </label>
      <StatusList value={f.starts} onChange={(v) => up({ starts: v })} title={t('Statuses it starts with (no Save)')} />
      <div className="text-sm">{t('Penalties while it is open')}</div>
      {f.parts.map((p, i) => (
        <PartEditor key={i} part={p} setPart={(next) => up({ parts: f.parts.map((x, j) => (j === i ? next : x)) })} onRemove={() => up({ parts: f.parts.filter((_, j) => j !== i) })} />
      ))}
      {f.parts.length < MAX_PARTS && (
        <div className="flex gap-2">
          <select className={select} aria-label={t('Part to add')} value={adding} onChange={(e) => setAdding(e.target.value)}>
            {PART_TYPES.filter((p) => p !== 'grant').map((p) => (
              <option key={p} value={p}>
                {t(EFFECT_PART_LABELS[p])}
              </option>
            ))}
          </select>
          <button type="button" className={btn} onClick={() => up({ parts: [...f.parts, blankPart(adding)] })}>
            {t('Add part')}
          </button>
        </div>
      )}
    </FormDialog>
  );
}
