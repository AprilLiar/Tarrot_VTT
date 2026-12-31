import { useState } from 'react';
import { call } from '../../AppContext.jsx';
import { btn, input } from '../Dialog.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { IntInput, NumInput } from '../sheet/fields.jsx';
import { AutoCrit, DamageKindSelect, isNum } from './editors.jsx';
import { RestoreFields, blankRestore, formToRestore, restoreValid } from './RestoreFields.jsx';
import { DiceIcon } from '../DiceIcon.jsx';
import { useHelpPrompt } from '../HelpDice.jsx';
import { useMeleePrompt } from './MeleePrompt.jsx';
import { useTargets } from '../sheet/TargetPicker.jsx';
import { HELP_SIDES } from '../../../../shared/help.js';
import { StatusSetup, statusesValid } from '../StatusSetup.jsx';
import { effectCatalog, useEffectLibrary } from '../effects/useEffectLibrary.js';
import { statusSave } from '../../../../shared/statuses.js';
import * as D from '../../../../shared/rules-data.js';
import { T } from '../../../../shared/localization.js';
import { useT } from '../../i18n.jsx';

// An Improvised Action (a core rule; `spontaneous` in the code): made up on the spot, for the character whose Arcane tab this is.
// It is not stored anywhere. 1 or 2 AP, no target / one / several, and any mix of Damage, a Help Die, a Status, Heal, Temp HP and an
// Effect. Damage and Status are rolled (the picked roll against a Defence) and confirmed on the usual card; the rest alone is given at
// once (a Heal or Temp HP may roll for its amount, see RestoreFields). It goes to the selected targets, or the actor.
const ROLLS = [
  ['weapon', T('Weapon attack (Prime + Experience)')],
  ['magic', 'Magic'],
  ['stances', 'Stances'],
  ['manifestation', 'Manifest'],
];
const label = 'flex flex-col gap-1 text-sm';
const box = 'flex flex-col gap-2 rounded-lg border border-white/10 p-2';

export default function Spontaneous({ s, onClose }) {
  const t = useT();
  const info = useTargets(s.characterId);
  const selected = info?.targets.length ?? 0;
  const [ap, setAp] = useState(1);
  const [on, setOn] = useState({ damage: false, help: false, status: false, heal: false, temp: false, effect: false });
  const [heal, setHeal] = useState(() => blankRestore('heal'));
  const globals = useEffectLibrary();
  const library = effectCatalog(globals, s.sheet);
  const [effectId, setEffectId] = useState('');
  const [effectTo, setEffectTo] = useState('target');
  const [damage, setDamage] = useState('1');
  const [kind, setKind] = useState('true');
  const [sides, setSides] = useState(6);
  const [statusKey, setStatusKey] = useState('bleeding');
  const [stacks, setStacks] = useState(1);
  const [duration, setDuration] = useState('long');
  const [dc, setDc] = useState('auto');
  const [temp, setTemp] = useState(() => blankRestore('temp'));
  const [roll, setRoll] = useState('weapon');
  const [defence, setDefence] = useState('physical');
  const [autoCrit, setAutoCrit] = useState(false);
  const { ask, dialog } = useHelpPrompt(s.sheet.helpDice);
  const meleePrompt = useMeleePrompt();
  const [storing, setStoring] = useState(false);
  const [trigger, setTrigger] = useState('');
  const status = D.STATUSES.find((x) => x.key === statusKey);
  const rolled = on.damage || on.status;
  const noTarget = rolled && selected === 0; // Damage and a Status need one; the rest is given to the acting character
  const noAp = !!info?.fighting && s.sheet.ap.current < ap; // AP is only spent in a fight
  const any = Object.values(on).some(Boolean);
  const valid = any && (!on.effect || library.length > 0) && (!on.damage || isNum(damage, 0, 999)) && (!on.heal || restoreValid(heal)) && (!on.temp || restoreValid(temp)) && (!on.status || statusesValid([{ stacks: status?.stackable ? stacks : 1, dc: statusSave(statusKey) ? dc : 'auto' }])) && !noAp && !(noTarget && !storing);
  const flag = (k) => (e) => setOn({ ...on, [k]: e.target.checked });

  async function run() {
    let help = [];
    if (rolled && !storing) {
      help = await ask();
      if (help === null) return { ok: false, error: t('Cancelled.') };
    }
    const effects = {};
    if (on.damage) effects.damage = { amount: Number(damage), kind };
    if (on.help) effects.help = { sides };
    if (on.status) effects.status = { key: statusKey, stacks: status?.stackable ? stacks : 1, duration, dc };
    if (on.heal) effects.heal = formToRestore(heal);
    if (on.temp) effects.temp = formToRestore(temp);
    if (on.effect) effects.effect = { id: effectId || library[0]?.id, to: effectTo };
    const body = { characterId: s.characterId, ap, effects, roll, defence, help, ...(rolled && autoCrit ? { autoCrit } : {}) };
    // Stored for later (server/stored.js): the AP is paid now; it is released from the stored box.
    if (storing) return call('stored:set', { characterId: s.characterId, kind: 'improvised', request: { ...body, help: [] }, name: t('Improvised Action'), trigger });
    const r = await call('spontaneous:do', body);
    if (!r.ok || !r.needsMelee) return r;
    // A Prone, Paralyzed or Unconscious target: is this melee or ranged?
    const melee = await meleePrompt.ask();
    if (melee === null) return { ok: false, error: t('Cancelled.') };
    return call('spontaneous:do', { ...body, melee });
  }

  return (
    <>
      <FormDialog title={t('Improvised Action')} submitLabel={storing ? t('Store') : rolled ? t('Roll') : t('Give')} onClose={onClose} canSubmit={!!valid} run={run}>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('AP cost')}>
          {[1, 2].map((n) => (
            <button type="button" key={n} role="radio" aria-checked={ap === n} data-testid={`spont-ap-${n}`} className={`${btn} ${ap === n ? 'ring-2 ring-violet-400' : ''}`} onClick={() => setAp(n)}>
              {t('{n} AP', { n })}
            </button>
          ))}
        </div>

        <p className={`text-xs ${noTarget ? 'text-amber-300' : 'opacity-60'}`} data-testid="spont-targets-note">
          {selected === 1 ? t('Goes to the selected target.') : selected > 1 ? t('Goes to the {n} selected targets.', { n: selected }) : noTarget ? t('Select a target first.') : t('Nobody is selected: it is for the acting character.')}
        </p>

        <div className={box}>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="spont-damage" checked={on.damage} onChange={flag('damage')} />
            {t('Damage')}
          </label>
          {on.damage && (
            <div className="grid grid-cols-2 gap-2">
              <IntInput label={t('Damage value')} value={damage} onChange={setDamage} />
              <DamageKindSelect value={kind} onChange={setKind} withTrue aria={t('Damage type')} testId="spont-kind" />
            </div>
          )}
        </div>

        <div className={box}>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="spont-help" checked={on.help} onChange={flag('help')} />
            {t('Help Die')}
          </label>
          {on.help && (
            <div className="flex flex-wrap gap-1" role="radiogroup" aria-label={t('Help Die')}>
              {HELP_SIDES.map((n) => (
                <button type="button" key={n} role="radio" aria-checked={sides === n} data-testid={`spont-die-${n}`} className={`rounded-lg p-1 ${sides === n ? 'bg-amber-400/25 ring-2 ring-amber-400' : 'bg-white/5'}`} onClick={() => setSides(n)}>
                  <DiceIcon sides={n} size={44} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className={box}>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="spont-status" checked={on.status} onChange={flag('status')} />
            {t('Status')}
          </label>
          {on.status && (
            <div className="grid grid-cols-2 gap-2">
              <select className={input} aria-label={t('Status')} data-testid="spont-status-key" value={statusKey} onChange={(e) => setStatusKey(e.target.value)}>
                {D.STATUSES.map((x) => (
                  <option key={x.key} value={x.key}>
                    {t(x.name)}
                  </option>
                ))}
              </select>
              {status?.stackable && (
                <NumInput min={1} max={10} aria-label={t('Stacks')} data-testid="spont-stacks" value={stacks} onChange={setStacks} />
              )}
            </div>
          )}
          {on.status && (
            <StatusSetup
              apply={{ key: statusKey, stacks, duration: !statusSave(statusKey) && duration === 'repeated' ? 'long' : duration, dc }}
              testId="spont-status-setup"
              onChange={(next) => {
                setDuration(next.duration);
                setDc(next.dc);
              }}
            />
          )}
        </div>

        <div className={box}>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="spont-heal" checked={on.heal} onChange={flag('heal')} />
            {t('Heal')}
          </label>
          {on.heal && <RestoreFields value={heal} onChange={setHeal} testId="spont-heal-fields" />}
        </div>

        <div className={box}>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="spont-temp" checked={on.temp} onChange={flag('temp')} />
            {t('Temp HP')}
          </label>
          {on.temp && <RestoreFields value={temp} onChange={setTemp} testId="spont-temp-fields" />}
        </div>

        <div className={box}>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="spont-effect" checked={on.effect} onChange={flag('effect')} />
            {t('Effect')}
          </label>
          {on.effect && (
            <div className="grid grid-cols-2 gap-2">
              <select className={input} aria-label={t('Effect')} data-testid="spont-effect-id" value={effectId || library[0]?.id || ''} onChange={(e) => setEffectId(e.target.value)}>
                {library.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.name}
                  </option>
                ))}
              </select>
              <button type="button" className={btn} data-testid="spont-effect-to" onClick={() => setEffectTo(effectTo === 'self' ? 'target' : 'self')}>
                {effectTo === 'self' ? t('On the user') : t('On the targets')}
              </button>
              {library.length === 0 && <p className="col-span-2 text-xs opacity-60">{t('No Effects exist yet. Make some in the Effects section of the General tab.')}</p>}
            </div>
          )}
        </div>

        {rolled && (
          <div className={box}>
            <div className="text-xs uppercase tracking-wide opacity-60">{t('Roll')}</div>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Roll')}>
              {ROLLS.map(([id, text]) => (
                <button type="button" key={id} role="radio" aria-checked={roll === id} data-testid={`spont-roll-${id}`} className={`${btn} ${roll === id ? 'ring-2 ring-violet-400' : ''}`} onClick={() => setRoll(id)}>
                  {t(text)}
                </button>
              ))}
            </div>
            <AutoCrit on={autoCrit} onChange={setAutoCrit} testId="spont-auto-crit" />
            {/* What is rolled (above) is set apart from what it is rolled against (below). */}
            <hr className="my-1 border-white/15" data-testid="spont-divider" />
            <div className="text-xs uppercase tracking-wide opacity-60">{t('Against')}</div>
            <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label={t('Defence it is rolled against')}>
              {[['physical', t('vs Physical Defence')], ['mental', t('vs Mental Defence')]].map(([id, text]) => (
                <button type="button" key={id} role="radio" aria-checked={defence === id} data-testid={`spont-defence-${id}`} className={`${btn} ${defence === id ? 'ring-2 ring-violet-400' : ''}`} onClick={() => setDefence(id)}>
                  {text}
                </button>
              ))}
            </div>
          </div>
        )}
        <div className={box}>
          <label className="flex min-h-9 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="spont-store" checked={storing} onChange={(e) => setStoring(e.target.checked)} />
            {t('Store it for later (AP paid now)')}
          </label>
          {storing && <input className={input} data-testid="spont-store-trigger" maxLength={300} value={trigger} placeholder={t('When an enemy comes through the door')} aria-label={t('When? (the trigger)')} onChange={(e) => setTrigger(e.target.value)} />}
        </div>
        {noAp && <p className="text-xs text-amber-300">{t('Not enough AP: this attack costs {cost} and you have {have}.', { cost: ap, have: s.sheet.ap.current })}</p>}
      </FormDialog>
      {dialog}
      {meleePrompt.dialog}
    </>
  );
}
