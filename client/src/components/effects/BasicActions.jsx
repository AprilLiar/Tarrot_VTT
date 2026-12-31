import { Glyph } from '../Glyph.jsx';
import { useEffect, useState } from 'react';
import { socket } from '../../socket.js';
import { call, useApp } from '../../AppContext.jsx';
import Dialog, { btn, btnDanger, btnPrimary, input } from '../Dialog.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { IntInput } from '../sheet/fields.jsx';
import { statusesValid } from '../StatusSetup.jsx';
import { AutoCrit, StatusList, isNum, label, select } from '../arcane/editors.jsx';
import { EffectRefs } from './EffectRefs.jsx';
import { useEffectLibrary } from './useEffectLibrary.js';
import * as D from '../../../../shared/rules-data.js';
import { HELP_SIDES } from '../../../../shared/help.js';
import { MAX_AP_COST } from '../../../../shared/arcane.js';
import { ACTION_ICON_KEYS, DEFAULT_ACTION_PREFIX, TOLD_ONLY } from '../../../../shared/basicActions.js';
import { ActionIcon } from './ActionIcon.jsx';
import { useT } from '../../i18n.jsx';
import { useStore } from '../arcane/Stored.jsx';
import { useOnce } from '../../lib/useOnce.js';
import { useFighting } from '../../lib/useFighting.js';


// The Basic Actions the GM keeps for everyone; kept up to date while the GM edits them.
export function useBasicActions() {
  const [list, setList] = useState([]);
  useEffect(() => {
    let alive = true;
    const load = () =>
      call('basic:list').then((r) => {
        if (alive && r.ok) setList(r.actions);
      });
    const onList = (m) => setList(m.actions);
    load();
    socket.on('connect', load);
    socket.on('basic:actions', onList);
    return () => {
      alive = false;
      socket.off('connect', load);
      socket.off('basic:actions', onList);
    };
  }, []);
  return list;
}

// What an action rolls, as a pair of a kind and a key in the dialog.
const rollKinds = ['none', 'weapon', 'attribute', 'skill', 'mastery'];
const rollKeys = {
  attribute: () => D.STATS.map((k) => [k, D.STAT_LABELS[k]]),
  skill: () => D.SKILLS.map((s) => [s.key, s.label]),
  mastery: () => D.MASTERIES.map((m) => [m, D.MASTERY_LABELS[m]]),
};

function ActionDialog({ action, onClose }) {
  const t = useT();
  const [name, setName] = useState(action?.name ?? '');
  const [description, setDescription] = useState(action?.description ?? '');
  const [ap, setAp] = useState(String(action?.ap ?? 1));
  const [kind, setKind] = useState(action?.roll?.kind ?? 'none');
  const [key, setKey] = useState(action?.roll?.key ?? '');
  const [effects, setEffects] = useState(action?.effects ?? []);
  const [selfStatuses, setSelfStatuses] = useState((action?.statuses ?? []).filter((s) => s.to === 'self'));
  const [targetStatuses, setTargetStatuses] = useState((action?.statuses ?? []).filter((s) => s.to !== 'self'));
  const [help, setHelp] = useState(action?.help?.sides ?? 0);
  const [icon, setIcon] = useState(action?.icon ?? '');
  // How the roll is judged (0.2.47): nothing (the GM), a contest (the targets defend with one of the picked rolls) or a DC.
  const [judge, setJudge] = useState(action?.contest ? 'contest' : action?.dc != null ? 'dc' : 'none');
  const [against, setAgainst] = useState(action?.contest?.against ?? []);
  const [dc, setDc] = useState(String(action?.dc ?? 10));
  const [autoCrit, setAutoCrit] = useState(action?.autoCrit === true);
  const keys = rollKeys[kind]?.() ?? [];
  const rollKey = keys.some(([k]) => k === key) ? key : keys[0]?.[0];
  const valid = name.trim() && isNum(ap, 0, MAX_AP_COST) && (judge !== 'contest' || against.length > 0) && (judge !== 'dc' || isNum(dc, 1, 99)) && statusesValid(selfStatuses) && statusesValid(targetStatuses);
  const defenceChoices = [{ kind: 'save', key: 'physical', label: 'Physical Save' }, { kind: 'save', key: 'mental', label: 'Mental Save' }, ...D.SKILLS.map((s) => ({ kind: 'skill', key: s.key, label: s.label }))];
  const has = (c) => against.some((x) => x.kind === c.kind && x.key === c.key);
  const run = () =>
    call('basic:save', {
      id: action?.id,
      action: { name: name.trim(), description, icon, ap: Number(ap), roll: kind === 'none' ? null : kind === 'weapon' ? { kind: 'weapon', key: 'prime' } : { kind, key: rollKey }, effects, statuses: [...selfStatuses.map((s) => ({ ...s, to: 'self' })), ...targetStatuses.map((s) => ({ ...s, to: 'target' }))], help: help ? { sides: help } : null,
        contest: kind !== 'none' && judge === 'contest' ? { against } : null,
        dc: kind !== 'none' && judge === 'dc' ? Number(dc) : null,
        // Kept as they are (the shipped Shove, Medicine...): not edited here.
        options: action?.options ?? [],
        success: action?.success ?? null,
        autoCrit: kind !== 'none' && autoCrit,
      },
    });
  return (
    <FormDialog title={action ? t('Edit Basic Action') : t('New Basic Action')} submitLabel={action ? t('Save') : t('Add')} onClose={onClose} canSubmit={!!valid} run={run}>
      <label className={label}>
        {t('Name')}
        <input className={input} data-testid="action-name" value={name} maxLength={D.NAME_MAX} autoFocus onChange={(e) => setName(e.target.value)} />
      </label>
      <label className={label}>
        {t('Description')}
        <textarea className={`${input} min-h-20`} value={description} maxLength={D.TEXT_MAX} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className={label}>
        {t('Icon')}
        <span className="flex items-center gap-2">
          <ActionIcon icon={icon} size={32} />
          <select className={select} aria-label={t('Icon')} data-testid="action-icon-select" value={icon} onChange={(e) => setIcon(e.target.value)}>
            <option value="">{t('None')}</option>
            {ACTION_ICON_KEYS.map((k) => (
              <option key={k} value={k}>
                {k}
              </option>
            ))}
          </select>
        </span>
      </label>
      <label className={label}>
        {t('AP cost')}
        <IntInput label={t('AP cost')} value={ap} onChange={setAp} />
      </label>
      <div className="grid grid-cols-2 gap-2">
        <label className={label}>
          {t('Roll')}
          <select className={select} aria-label={t('Roll')} data-testid="action-roll-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
            <option value="none">{t('No roll')}</option>
            <option value="weapon">{t('Weapon attack (Prime + Experience)')}</option>
            <option value="attribute">{t('An Attribute')}</option>
            <option value="skill">{t('A Skill')}</option>
            <option value="mastery">{t('A Combat Mastery')}</option>
          </select>
        </label>
        {keys.length > 0 && (
          <label className={label}>
            {t('Which one')}
            <select className={select} aria-label={t('Which one')} data-testid="action-roll-key" value={rollKey} onChange={(e) => setKey(e.target.value)}>
              {keys.map(([k, text]) => (
                <option key={k} value={k}>
                  {t(text)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {kind !== 'none' && (
        <div className="flex flex-col gap-2" data-testid="action-judge">
          <AutoCrit on={autoCrit} onChange={setAutoCrit} text={t('No d20 is rolled: the roll counts as a 20. Advantage and Disadvantage do nothing; bonuses still add.')} testId="action-auto-crit" />
          <label className={label}>
            {t('The roll is judged')}
            <select className={select} aria-label={t('The roll is judged')} data-testid="action-judge-kind" value={judge} onChange={(e) => setJudge(e.target.value)}>
              <option value="none">{t('By the GM')}</option>
              <option value="contest">{t('In a contest: each target defends')}</option>
              <option value="dc">{t('Against a DC')}</option>
            </select>
          </label>
          {judge === 'contest' && (
            <div className="flex flex-wrap gap-1.5" role="group" aria-label={t('The targets defend with')}>
              {defenceChoices.map((c) => (
                <button key={`${c.kind}:${c.key}`} type="button" aria-pressed={has(c)} data-testid="action-defence" className={`${btn} min-h-9 px-2.5 text-xs ${has(c) ? 'ring-2 ring-violet-400' : ''}`} onClick={() => setAgainst(has(c) ? against.filter((x) => !(x.kind === c.kind && x.key === c.key)) : [...against, { kind: c.kind, key: c.key }])}>
                  {t(c.label)}
                </button>
              ))}
            </div>
          )}
          {judge === 'dc' && (
            <label className={label}>
              {t('DC')}
              <IntInput label={t('DC')} value={dc} onChange={setDc} />
            </label>
          )}
          {judge !== 'none' && <p className="text-xs opacity-60">{t('The Effects and statuses below then land only on a success, with no Save.')}</p>}
        </div>
      )}
      <EffectRefs value={effects} onChange={setEffects} title={t('Effects it puts on')} />
      <StatusList value={selfStatuses} onChange={setSelfStatuses} title={t('Statuses it puts on the user')} />
      <StatusList value={targetStatuses} onChange={setTargetStatuses} title={t('Statuses it puts on the selected targets')} />
      <label className={label}>
        {t('Gives a Help Die to the selected targets')}
        <select className={select} aria-label={t('Help Die')} data-testid="action-help" value={help} onChange={(e) => setHelp(Number(e.target.value))}>
          <option value={0}>{t('None')}</option>
          {HELP_SIDES.map((n) => (
            <option key={n} value={n}>
              d{n}
            </option>
          ))}
        </select>
      </label>
    </FormDialog>
  );
}

// The Basic Actions in the General tab: a button opens a small list (closed at first). With a character (`s`) each row has a button that
// uses the action (spends the AP, rolls, puts the Effects and statuses on); tapping a name shows its text. Without one (the GM's
// general tab) each row can be edited or deleted.
// `panel`: shown in the combat card's side panel: every action as a small tile (no scrolling, see ActionTiles), without its own toggle.
// `open` (with no toggle of its own): opened and closed from outside (the action plaques of the Arcane General tab).
export function BasicActions({ s = null, panel = false, open: shownFromOutside }) {
  const t = useT();
  const { identity, toast } = useApp();
  const actions = useBasicActions();
  const globals = useEffectLibrary();
  const [opened, setOpen] = useState(false);
  const storer = useStore(s?.characterId ?? null);
  const once = useOnce();
  const fighting = useFighting(s?.characterId ?? null);
  const noAp = (a) => fighting && s.sheet.ap.current < a.ap; // AP is only spent in a fight
  const outside = shownFromOutside !== undefined;
  const open = panel || (outside ? shownFromOutside : opened);
  const [shown, setShown] = useState(null); // the action whose text is open
  const [dialog, setDialog] = useState(null); // { action } to edit or add, or { remove }
  const gm = identity.role === 'gm';
  const nameOf = (id) => globals.find((e) => e.id === id)?.name ?? t('(missing Effect)');
  const to = (w) => (w === 'self' ? t('on the user') : t('on the targets'));
  // An action with options (Shove: push, or knock Prone) asks which first; then it is used or stored with that choice.
  const [choosing, setChoosing] = useState(null); // { action, mode: 'use' | 'store' }
  async function run(a, mode, option) {
    if (mode === 'store') return storer.store('basic', { actionId: a.id, ...(option != null ? { option } : {}) }, a.name);
    return once(async () => {
      const r = await call('basic:use', { characterId: s.characterId, actionId: a.id, ...(option != null ? { option } : {}) });
      if (!r.ok) toast(r.error);
      return r.ok;
    });
  }
  const start = (a, mode = 'use') => {
    if (a.options?.length) return setChoosing({ action: a, mode });
    return run(a, mode, null);
  };
  const use = (a) => start(a, 'use');
  const gives = (a) => [
    ...(a.roll && a.autoCrit ? [t('Automatic Critical Hit')] : []),
    ...a.effects.map((r) => `${nameOf(r.id)} (${to(r.to)})`),
    ...a.statuses.map((st) => `${t(D.STATUSES.find((x) => x.key === st.key)?.name)} (${to(st.to)})`),
    ...(a.help ? [t('Help Die d{n}', { n: a.help.sides })] : []),
  ];
  return (
    <section aria-label={t('Basic Actions')}>
      {!panel && !outside && (
        <button className={`${btn} flex w-full items-center justify-between sm:w-auto sm:min-w-56`} data-testid="basic-actions-toggle" aria-expanded={open} onClick={() => setOpen(!open)}>
          <span>{t('Basic Actions')}</span>
          <span aria-hidden className="ml-3 opacity-60">
            <Glyph name={open ? 'minus' : 'plus'} />
          </span>
        </button>
      )}
      {panel && s && <ActionTiles actions={actions} noAp={noAp} gives={gives} use={use} store={(a) => start(a, 'store')} />}
      {choosing && (
        <Dialog title={t('{action}: how?', { action: choosing.action.id.startsWith(DEFAULT_ACTION_PREFIX) ? t(choosing.action.name) : choosing.action.name })} onClose={() => setChoosing(null)}>
          <div className="flex flex-col gap-2" data-testid="action-options">
            {choosing.action.options.map((o, i) => (
              <button
                key={i}
                className={btnPrimary}
                data-testid="action-option"
                onClick={async () => {
                  const { action, mode } = choosing;
                  setChoosing(null);
                  await run(action, mode, i);
                }}
              >
                {choosing.action.id.startsWith(DEFAULT_ACTION_PREFIX) ? t(o.name) : o.name}
              </button>
            ))}
          </div>
        </Dialog>
      )}
      {open && !panel && (
        <div className="mt-2 grid gap-2 sm:grid-cols-2 lg:grid-cols-3" data-testid="basic-actions">
          {!s && <p className="col-span-full text-xs opacity-50">{t('The Basic Actions every character has (from DC20). Edit them, delete them or add your own.')}</p>}
          {actions.map((a) => {
            const isDefault = a.id.startsWith(DEFAULT_ACTION_PREFIX);
            const extra = gives(a);
            return (
              <div key={a.id} className="self-start group-card px-2 py-1" data-testid="basic-action" data-name={a.name}>
                <div className="flex min-h-9 flex-wrap items-center gap-x-2 gap-y-1">
                  <ActionIcon icon={a.icon} />
                  <button className="min-w-0 flex-[1_0_auto] max-w-[calc(100%-2.25rem)] text-left text-sm font-medium" aria-expanded={shown === a.id} data-testid="action-name-toggle" onClick={() => setShown(shown === a.id ? null : a.id)}>
                    {isDefault ? t(a.name) : a.name}
                  </button>
                  {/* The cost and the buttons stay together: on one line with the name, or all under it when it is long. */}
                  <span className="ml-auto flex items-center gap-2">
                  <span className="rounded bg-white/10 px-1.5 text-xs">{t('{n} AP', { n: a.ap })}</span>
                  {s && (
                    <>
                      {a.ap > 0 && (
                        <button className={`${btn} min-h-9 px-3`} data-testid="action-store" disabled={noAp(a)} onClick={() => start(a, 'store')}>
                          {t('Store')}
                        </button>
                      )}
                      {!TOLD_ONLY.includes(a.id) && (
                        <button className={`${btnPrimary} min-h-9 px-3`} data-testid="action-use" disabled={noAp(a)} onClick={() => use(a)}>
                          {t('Use')}
                        </button>
                      )}
                    </>
                  )}
                  {!s && gm && (
                    <>
                      <button className={`${btn} min-h-9 px-3`} data-testid="action-edit" onClick={() => setDialog({ action: a })}>
                        {t('Edit')}
                      </button>
                      <button className={`${btnDanger} min-h-9 px-3`} onClick={() => setDialog({ remove: a })}>
                        {t('Delete')}
                      </button>
                    </>
                  )}
                  </span>
                </div>
                {shown === a.id && (
                  <div className="pb-1 text-xs" data-testid="action-text">
                    {a.description && <p className="whitespace-pre-wrap opacity-70">{isDefault ? t(a.description) : a.description}</p>}
                    {extra.length > 0 && <p className="mt-1 text-lime-300">{extra.join(', ')}</p>}
                  </div>
                )}
              </div>
            );
          })}
          {!s && gm && (
            <div className="col-span-full">
              <button className={`${btn} w-full`} data-testid="add-action" onClick={() => setDialog({ action: null })}>
                {t('New Basic Action')}
              </button>
            </div>
          )}
        </div>
      )}
      {dialog && 'action' in dialog && <ActionDialog action={dialog.action} onClose={() => setDialog(null)} />}
      {dialog?.remove && (
        <FormDialog title={t('Delete Basic Action')} submitLabel={t('Delete')} danger onClose={() => setDialog(null)} run={() => call('basic:delete', { id: dialog.remove.id })}>
          <p className="text-sm">{t('Delete {name}? This cannot be undone.', { name: dialog.remove.name })}</p>
        </FormDialog>
      )}
      {storer.dialog}
    </section>
  );
}

// The combat card's panel (0.2.46, decided): all the Basic Actions at once as small tiles, three to a row (icon, name, AP), so the
// panel never scrolls. Tapping a tile picks it: its text, Store and Use show in a strip over the bottom of the panel; tapping it again
// (or Close) lets it go.
function ActionTiles({ actions, noAp, gives, use, store }) {
  const t = useT();
  const [picked, setPicked] = useState(null);
  const a = actions.find((x) => x.id === picked) ?? null;
  const label = (x) => (x.id.startsWith(DEFAULT_ACTION_PREFIX) ? t(x.name) : x.name);
  return (
    <>
      <div className="grid grid-cols-3 gap-1.5" data-testid="basic-actions">
        {actions.map((x) => (
          <button
            key={x.id}
            type="button"
            className={`group-card flex min-h-[3.6rem] flex-col items-center justify-center gap-0.5 px-1 py-1 text-center ${picked === x.id ? 'ring-2 ring-[var(--orn)]' : ''} ${noAp(x) ? 'opacity-50' : ''}`}
            data-testid="basic-action"
            data-name={x.name}
            aria-pressed={picked === x.id}
            onClick={() => setPicked(picked === x.id ? null : x.id)}
          >
            <span className="flex items-center gap-1">
              <ActionIcon icon={x.icon} size={18} keepSpace={false} />
              <span className="text-[10px] tabular-nums opacity-70">{t('{n} AP', { n: x.ap })}</span>
            </span>
            <span className="line-clamp-2 text-[11px] font-medium leading-tight">{label(x)}</span>
          </button>
        ))}
      </div>
      {a && (
        <div className="grim-dialog absolute inset-x-2 bottom-2 z-10 rounded-xl border border-[var(--orn-soft)] p-2 text-xs shadow-2xl" data-testid="action-picked" data-name={a.name}>
          <div className="mb-1 flex items-center gap-2">
            <ActionIcon icon={a.icon} size={20} keepSpace={false} />
            <span className="grim-name min-w-0 flex-1 truncate !text-sm">{label(a)}</span>
            <span className="rounded bg-white/10 px-1.5">{t('{n} AP', { n: a.ap })}</span>
          </div>
          {a.description && <p className="max-h-32 overflow-y-auto whitespace-pre-wrap opacity-75" data-testid="action-text">{a.id.startsWith(DEFAULT_ACTION_PREFIX) ? t(a.description) : a.description}</p>}
          {gives(a).length > 0 && <p className="mt-1 text-lime-300">{gives(a).join(', ')}</p>}
          <div className="mt-2 flex justify-end gap-2">
            <button className={`${btn} min-h-9 px-3`} onClick={() => setPicked(null)}>
              {t('Close')}
            </button>
            {a.ap > 0 && (
              <button className={`${btn} min-h-9 px-3`} data-testid="action-store" disabled={noAp(a)} onClick={() => {
                  setPicked(null);
                  store(a);
                }}>
                {t('Store')}
              </button>
            )}
            {!TOLD_ONLY.includes(a.id) && (
              <button className={`${btnPrimary} min-h-9 px-3`} data-testid="action-use" disabled={noAp(a)} onClick={() => {
                  setPicked(null);
                  use(a);
                }}>
                {t('Use')}
              </button>
            )}
          </div>
        </div>
      )}
    </>
  );
}
