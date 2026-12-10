import { btn, btnDanger, input } from '../Dialog.jsx';
import { IntInput, isWholeNumber } from '../sheet/fields.jsx';
import { RESTORE_LABELS, MAX_RESTORES } from '../../../../shared/restore.js';
import * as D from '../../../../shared/rules-data.js';
import { useT } from '../../i18n.jsx';

// Heal and Temp HP in the editors (shared/restore.js): on the targets or the user; a fixed amount, or a roll against a DC with what a
// fail gives, what a pass gives and what every 5 over the DC adds. Edited as a form (numbers as text) and turned back with formToRestore.

const ROLL_KINDS = ['none', 'weapon', 'attribute', 'skill', 'mastery'];
const ROLL_KEYS = {
  attribute: () => D.STATS.map((k) => [k, D.STAT_LABELS[k]]),
  skill: () => D.SKILLS.map((s) => [s.key, s.label]),
  mastery: () => D.MASTERIES.map((m) => [m, D.MASTERY_LABELS[m]]),
};
const label = 'flex flex-col gap-1 text-xs';

export const restoreToForm = (r) => ({
  kind: r.kind,
  to: r.to ?? 'target',
  rollKind: r.roll?.kind ?? 'none',
  rollKey: r.roll?.key ?? '',
  dc: r.dc === 'auto' ? 'auto' : String(r.dc ?? 10),
  fail: String(r.fail ?? 0),
  pass: String(r.pass ?? 0),
  per5: String(r.per5 ?? 0),
});
export const blankRestore = (kind) => restoreToForm({ kind, to: 'target', roll: null, dc: 10, fail: 0, pass: kind === 'heal' ? 5 : 5, per5: 0 });

const keysOf = (kind) => ROLL_KEYS[kind]?.() ?? [];
const keyOf = (f) => (keysOf(f.rollKind).some(([k]) => k === f.rollKey) ? f.rollKey : keysOf(f.rollKind)[0]?.[0]);
const num = (v) => (isWholeNumber(v) ? Number(v) : 0);

export function formToRestore(f) {
  const roll = f.rollKind === 'none' ? null : f.rollKind === 'weapon' ? { kind: 'weapon', key: 'prime' } : { kind: f.rollKind, key: keyOf(f) };
  return { kind: f.kind, to: f.to, roll, dc: f.dc === 'auto' ? 'auto' : num(f.dc), fail: num(f.fail), pass: num(f.pass), per5: num(f.per5) };
}

// Whether the form gives anything (the server refuses a Heal or Temp HP of nothing).
export function restoreValid(f) {
  const ok = (v) => isWholeNumber(v) && Number(v) >= 0 && Number(v) <= 999;
  if (f.rollKind === 'none') return ok(f.pass) && Number(f.pass) > 0;
  return ok(f.fail) && ok(f.pass) && ok(f.per5) && (f.dc === 'auto' || (isWholeNumber(f.dc) && Number(f.dc) >= 0 && Number(f.dc) <= 99)) && Number(f.fail) + Number(f.pass) + Number(f.per5) > 0;
}

// One Heal or Temp HP.
export function RestoreFields({ value: f, onChange, testId = 'restore' }) {
  const t = useT();
  const set = (patch) => onChange({ ...f, ...patch });
  const keys = keysOf(f.rollKind);
  return (
    <div className="flex flex-col gap-2" data-testid={testId} data-kind={f.kind}>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={`${btn} min-h-9 py-1 text-xs`} data-testid={`${testId}-to`} onClick={() => set({ to: f.to === 'self' ? 'target' : 'self' })}>
          {f.to === 'self' ? t('On the user') : t('On the targets')}
        </button>
        <select className={`${input} min-h-9 py-1 text-sm`} aria-label={t('Roll')} data-testid={`${testId}-roll`} value={f.rollKind} onChange={(e) => set({ rollKind: e.target.value })}>
          {ROLL_KINDS.map((k) => (
            <option key={k} value={k}>
              {k === 'none' ? t('A fixed amount') : k === 'weapon' ? t('Weapon attack (Prime + Experience)') : k === 'attribute' ? t('An Attribute') : k === 'skill' ? t('A Skill') : t('A Combat Mastery')}
            </option>
          ))}
        </select>
      </div>
      {f.rollKind === 'none' ? (
        <label className={label}>
          {t('Amount')}
          <IntInput label={t('Amount')} value={f.pass} onChange={(v) => set({ pass: v })} />
        </label>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-2">
            {keys.length > 0 && (
              <select className={`${input} min-h-9 py-1 text-sm`} aria-label={t('Which one')} data-testid={`${testId}-key`} value={keyOf(f)} onChange={(e) => set({ rollKey: e.target.value })}>
                {keys.map(([k, text]) => (
                  <option key={k} value={k}>
                    {t(text)}
                  </option>
                ))}
              </select>
            )}
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1 text-xs">
                <input type="checkbox" className="h-4 w-4" data-testid={`${testId}-auto`} checked={f.dc === 'auto'} onChange={(e) => set({ dc: e.target.checked ? 'auto' : '10' })} />
                {t('Automatic DC')}
              </label>
              {f.dc !== 'auto' && (
                <div className="w-16">
                  <IntInput label={t('DC')} value={f.dc} onChange={(v) => set({ dc: v })} />
                </div>
              )}
            </div>
          </div>
          <div className="grid grid-cols-3 gap-2">
            <label className={label}>
              {t('On a fail')}
              <IntInput label={t('On a fail')} value={f.fail} onChange={(v) => set({ fail: v })} />
            </label>
            <label className={label}>
              {t('On a pass')}
              <IntInput label={t('On a pass')} value={f.pass} onChange={(v) => set({ pass: v })} />
            </label>
            <label className={label}>
              {t('Per 5 over')}
              <IntInput label={t('Per 5 over')} value={f.per5} onChange={(v) => set({ per5: v })} />
            </label>
          </div>
        </>
      )}
    </div>
  );
}

// A list of Heals and Temp HPs (weapons, Enhancements, Stance bands). `value`: forms (restoreToForm).
export function RestoreList({ value, onChange, testId = 'restores' }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2" data-testid={testId}>
      {value.map((f, i) => (
        <div key={i} className="flex flex-col gap-2 rounded-lg border border-white/10 p-2" data-testid={`${testId}-item`}>
          <div className="flex items-center gap-2">
            <span className={`flex-1 text-sm font-medium ${f.kind === 'heal' ? 'text-green-300' : 'text-sky-300'}`}>{t(RESTORE_LABELS[f.kind])}</span>
            <button type="button" className={`${btnDanger} min-h-8 px-3 py-0 text-xs`} data-testid={`${testId}-remove`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
              {t('Remove')}
            </button>
          </div>
          <RestoreFields value={f} onChange={(next) => onChange(value.map((x, j) => (j === i ? next : x)))} testId={`${testId}-fields`} />
        </div>
      ))}
      {value.length < MAX_RESTORES && (
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className={`${btn} min-h-9 py-1 text-xs`} data-testid={`${testId}-add-heal`} onClick={() => onChange([...value, blankRestore('heal')])}>
            {t('Add Heal')}
          </button>
          <button type="button" className={`${btn} min-h-9 py-1 text-xs`} data-testid={`${testId}-add-temp`} onClick={() => onChange([...value, blankRestore('temp')])}>
            {t('Add Temp HP')}
          </button>
        </div>
      )}
    </div>
  );
}

// A restore in a summary line: "Heal 5 (targets)", "Temp HP 2/6 +3 per 5 (Symbolism DC 12, user)".
export function restoreText(r, t) {
  const who = r.to === 'self' ? t('user') : t('targets');
  if (!r.roll) return t('{what} {n} ({who})', { what: { t: RESTORE_LABELS[r.kind] }, n: r.pass, who });
  return t('{what} {fail}/{pass} +{per5} per 5 (DC {dc}, {who})', { what: { t: RESTORE_LABELS[r.kind] }, fail: r.fail, pass: r.pass, per5: r.per5, dc: r.dc === 'auto' ? t('Automatic') : r.dc, who });
}
