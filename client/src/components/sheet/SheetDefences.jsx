import { useState } from 'react';
import { ShieldHalf, Activity } from 'lucide-react';
import { SectionHeading } from '../Heading.jsx';
import { btn, btnDanger, btnPrimary, input } from '../Dialog.jsx';
import { FormDialog } from './SheetLists.jsx';
import { IntInput, NumInput, isSet, isWholeNumber } from './fields.jsx';
import * as D from '../../../../shared/rules-data.js';
import { call, useApp } from '../../AppContext.jsx';
import { SOURCED_STATUSES } from '../../../../shared/status-effects.js';
import { EXHAUSTION_DEATH } from '../../../../shared/status-rules.js';
import { DurationPicker } from '../StatusSetup.jsx';
import { DURATION_LABELS, statusSave } from '../../../../shared/statuses.js';
import { useT } from '../../i18n.jsx';
import { Glyph } from '../Glyph.jsx';
import { DamageIcon } from '../arcane/DamageIcon.jsx';
import { useFighting } from '../../lib/useFighting.js';
import { useOnce } from '../../lib/useOnce.js';
import { usePlainName } from '../../lib/names.js';

const card = 'group-card p-3';
const heading = 'grim-h mb-2 text-sm uppercase tracking-wide opacity-60';

const label = (type) => type[0].toUpperCase() + type.slice(1);

// Column 2 text, for example "Resistance (3), Resistance (Half)".
// Flat modifiers are listed first because they apply first.
export function describeResistance(r, t = (x) => x) {
  const parts = [];
  if (r.immunity) parts.push(t('Immunity'));
  if (r.consumption) parts.push(t('Consumption'));
  if (r.flat !== 0) parts.push(t('Resistance ({n})', { n: r.flat }));
  if (r.half) parts.push(t('Resistance (Half)'));
  if (r.double) parts.push(t('Resistance (Double)'));
  return parts.join(', ');
}

function ResistanceDialog({ s, initialType, onClose }) {
  const t = useT();
  const existing = s.sheet.resistances[initialType];
  const [type, setType] = useState(initialType ?? D.DAMAGE_TYPES[0]);
  const current = s.sheet.resistances[type];
  const [flat, setFlat] = useState(String(existing?.flat ?? 0));
  const [flags, setFlags] = useState({
    half: existing?.half ?? false,
    double: existing?.double ?? false,
    immunity: existing?.immunity ?? false,
    consumption: existing?.consumption ?? false,
  });
  const n = Number(flat);
  const valid = isWholeNumber(flat) && Math.abs(n) <= 99;

  function pickType(next) {
    const r = s.sheet.resistances[next];
    setType(next);
    setFlat(String(r?.flat ?? 0));
    setFlags({
      half: r?.half ?? false,
      double: r?.double ?? false,
      immunity: r?.immunity ?? false,
      consumption: r?.consumption ?? false,
    });
  }

  return (
    <FormDialog
      title={t('Resistance')}
      submitLabel={t('Save')}
      onClose={onClose}
      canSubmit={valid}
      run={() => s.set(`resistances.${type}`, { flat: n, ...flags })}
    >
      <label className="flex flex-col gap-1 text-sm">
        {t('Damage type')}
        <select className={input} value={type} onChange={(e) => pickType(e.target.value)}>
          {D.DAMAGE_TYPES.map((dt) => (
            <option key={dt} value={dt}>
              {t(label(dt))}
            </option>
          ))}
        </select>
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Resistance (X): positive takes less damage, negative takes more')}
        <IntInput label={t('Resistance value')} value={flat} onChange={setFlat} />
      </label>
      {[
        ['half', t('Half (x0.5)')],
        ['double', t('Double (x2)')],
        ['immunity', t('Immunity: takes 0 damage')],
        ['consumption', t('Consumption: takes 0 and heals half of the raw damage')],
      ].map(([key, text]) => (
        <label key={key} className="flex min-h-10 items-center gap-3 text-sm">
          <input
            type="checkbox"
            className="h-5 w-5"
            checked={flags[key]}
            onChange={(e) => setFlags({ ...flags, [key]: e.target.checked })}
          />
          {text}
        </label>
      ))}
      <p className="text-xs opacity-60">{t('Flat (X) modifiers apply first, then Half or Double. Clear everything to remove the row.')}</p>
      {current && (
        <button
          type="button"
          className={btnDanger}
          onClick={async () => {
            await s.set(`resistances.${type}`, { flat: 0, half: false, double: false, immunity: false, consumption: false });
            onClose();
          }}
        >
          {t('Remove this row')}
        </button>
      )}
    </FormDialog>
  );
}

export function Resistances({ s }) {
  const t = useT();
  const [dialog, setDialog] = useState(null); // null | { type }
  const rows = D.DAMAGE_TYPES.filter((dt) => s.sheet.resistances[dt]);
  return (
    <section aria-label={t('Resistances')}>
      <SectionHeading as="h2" icon={ShieldHalf}>{t('Resistances')}</SectionHeading>
      <div className={`${card} p-0`}>
        {rows.length === 0 && <p className="p-3 text-sm opacity-60">{t('No resistances.')}</p>}
        {rows.map((dt) => (
          <button
            key={dt}
            data-testid="resistance-row"
            className="flex min-h-12 w-full items-center gap-3 border-b border-white/10 px-3 text-left last:border-b-0 active:bg-white/10"
            onClick={() => setDialog({ type: dt })}
          >
            <span aria-hidden className="flex w-7 shrink-0 justify-center">
              <DamageIcon kind={dt} size={24} />
            </span>
            <span className="w-24 shrink-0">{t(label(dt))}</span>
            <span className="text-sm opacity-80">{describeResistance(s.sheet.resistances[dt], t)}</span>
          </button>
        ))}
      </div>
      <button className={`${btn} mt-2 w-full`} data-testid="add-resistance" onClick={() => setDialog({ type: undefined })}>
        {t('Add or edit resistance')}
      </button>
      {dialog && <ResistanceDialog s={s} initialType={dialog.type} onClose={() => setDialog(null)} />}
    </section>
  );
}

// ---- Statuses ---------------------------------------------------------------

export function AddStatusDialog({ s, onClose }) {
  const t = useT();
  const [query, setQuery] = useState('');
  const [choice, setChoice] = useState(null); // the status picked, to be set up
  const [stacks, setStacks] = useState(1);
  const [duration, setDuration] = useState('long');
  const [dc, setDc] = useState(10);
  const [by, setBy] = useState(''); // who put it on (Taunted, Frightened, Intimidated, Charmed, Terrified): a character id, or '' for nobody
  const [tetherTo, setTetherTo] = useState('here'); // Tethered: 'here' or a token id
  const [tetherDistance, setTetherDistance] = useState(3);
  const { stage } = useApp();
  const plainName = usePlainName();
  // Those who can be the source: the characters with a token in the scene (once each), not this one.
  const sources = [];
  // A tether can be any other token on the map.
  const tokens = (stage?.battle?.tokens ?? []).filter((tk) => !(tk.ownerKind === 'character' && tk.ownerId === s.characterId)).map((tk) => ({ tokenId: tk.id, name: plainName(tk) }));
  for (const tk of stage?.battle?.tokens ?? []) {
    if (tk.ownerKind === 'character' && tk.ownerId !== s.characterId && !sources.some((x) => x.id === tk.ownerId)) sources.push({ id: tk.ownerId, name: plainName(tk) });
  }
  const matches = D.STATUSES.filter(
    (st) => !s.sheet.statuses[st.key] && t(st.name).toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (choice) {
    const info = D.STATUSES.find((x) => x.key === choice);
    const save = statusSave(choice);
    const sourced = SOURCED_STATUSES.includes(choice);
    return (
      <FormDialog
        title={t(info.name)}
        submitLabel={t('Add status')}
        onClose={onClose}
        canSubmit={(!info.stackable || isSet(stacks)) && (duration !== 'repeated' || isSet(dc)) && (choice !== 'tethered' || isSet(tetherDistance))}
        run={() =>
          call('status:add', {
            characterId: s.characterId,
            key: choice,
            stacks: info.stackable ? stacks : 1,
            duration,
            dc: isSet(dc) ? dc : 10,
            by: sourced && by !== '' ? Number(by) : null,
            tether: choice === 'tethered' ? { ...(tetherTo === 'here' ? { here: true } : { tokenId: Number(tetherTo) }), distance: tetherDistance } : null,
          })
        }
      >
        <p className="text-sm opacity-70">{t(info.text)}</p>
        {/* Tethered: to the square it stands on now, or to a character in the scene, within a number of Spaces. */}
        {choice === 'tethered' && (
          <div className="grid grid-cols-[minmax(0,1fr)_6rem] gap-2">
            <label className="flex flex-col gap-1 text-sm">
              {t('Tethered to')}
              <select className={input} aria-label={t('Tethered to')} data-testid="status-add-tether" value={tetherTo} onChange={(e) => setTetherTo(e.target.value)}>
                <option value="here">{t('Where it stands now')}</option>
                {tokens.map((x) => (
                  <option key={x.tokenId} value={x.tokenId}>
                    {x.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex flex-col gap-1 text-sm">
              {t('Spaces')}
              <NumInput min={0} max={999} aria-label={t('Spaces')} data-testid="status-add-tether-distance" value={tetherDistance} onChange={setTetherDistance} />
            </label>
          </div>
        )}
        {sourced && (
          <label className="flex flex-col gap-1 text-sm">
            {t('Put on by')}
            <select className={input} aria-label={t('Put on by')} data-testid="status-add-by" value={by} onChange={(e) => setBy(e.target.value)}>
              <option value="">{t('Nobody')}</option>
              {sources.map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}
                </option>
              ))}
            </select>
            <span className="text-xs opacity-60">{t('The characters in the scene. This status works against the one who put it on.')}</span>
          </label>
        )}
        {info.stackable && (
          <label className="flex flex-col gap-1 text-sm">
            {t('Stacks')}
            <NumInput min={1} max={99} aria-label={t('Stacks')} data-testid="status-add-stacks" value={stacks} onChange={setStacks} />
          </label>
        )}
        <div className="flex flex-col gap-1 text-sm">
          {t('Duration')}
          <DurationPicker value={duration} save={save} onChange={setDuration} testId="status-add-duration" />
        </div>
        {duration === 'repeated' && (
          <label className="flex flex-col gap-1 text-sm">
            {t('DC of the Repeated Save')}
            <NumInput min={1} max={99} aria-label={t('DC')} data-testid="status-add-dc" value={dc} onChange={setDc} />
          </label>
        )}
        <p className="text-xs opacity-60">{t('A status added by hand needs no Save.')}</p>
      </FormDialog>
    );
  }
  return (
    <FormDialog title={t('Add status')} submitLabel={t('Close')} onClose={onClose} run={() => ({ ok: true })}>
      <input
        className={input}
        placeholder={t('Search')}
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="flex max-h-72 flex-col gap-2 overflow-y-auto pr-1">
        {matches.map((st) => (
          <button
            type="button"
            key={st.key}
            data-testid="status-option"
            data-key={st.key}
            className="min-h-16 w-full shrink-0 rounded-lg bg-white/10 px-3 py-2 text-left active:bg-white/20"
            onClick={() => setChoice(st.key)}
          >
            <div className="font-medium">{t(st.name)}</div>
            <div className="line-clamp-2 text-xs leading-snug opacity-60">{t(st.text)}</div>
          </button>
        ))}
        {matches.length === 0 && <p className="text-sm opacity-60">{t('No matching statuses.')}</p>}
      </div>
    </FormDialog>
  );
}

// What a status lets you do from its row (0.2.37): Grappled has Escape (0.2.61: a contest with the one grappling); Prone has Stand up (2 Movement on your turn, paid like a step); the GM marks a Blinded
// character as guided (no difficult terrain); Exhaustion 6 says the character is dead.
export function StatusControls({ s, statusKey, stacks, groups }) {
  const t = useT();
  const { identity, toast } = useApp();
  const [ask, setAsk] = useState(null); // { aps } when standing needs AP
  const fighting = useFighting(s.characterId);
  const once = useOnce();
  async function stand(confirmAp) {
    const r = await call('status:stand', { characterId: s.characterId, confirmAp });
    if (!r.ok) return toast(r.error);
    setAsk(r.needsConfirm ? { aps: r.needsConfirm.aps } : null);
  }
  if (statusKey === 'grappled') {
    return (
      <div className="mt-1">
        <button
          className={`${btn} min-h-9 px-3`}
          data-testid="status-escape"
          disabled={fighting && s.sheet.ap.current < 1}
          onClick={() =>
            once(async () => {
              const r = await call('status:escape', { characterId: s.characterId });
              if (!r.ok) toast(r.error);
            })
          }
        >
          {fighting ? t('Escape ({n} AP)', { n: 1 }) : t('Escape')}
        </button>
      </div>
    );
  }
  if (statusKey === 'prone') {
    return (
      <div className="mt-1 flex flex-wrap gap-2">
        <button className={`${btn} min-h-9 px-3`} data-testid="status-stand" onClick={() => stand(false)}>
          {t('Stand up')}
        </button>
        {ask && (
          <button className={`${btnPrimary} min-h-9 px-3`} data-testid="status-stand-confirm" onClick={() => stand(true)}>
            {t('Spend {n} AP to stand up', { n: ask.aps })}
          </button>
        )}
      </div>
    );
  }
  if (statusKey === 'blinded' && identity?.role === 'gm') {
    const guided = groups.some((g) => g.guided);
    return (
      <label className="mt-1 flex min-h-9 items-center gap-2 text-sm">
        <input type="checkbox" className="h-5 w-5" data-testid="status-guided" checked={guided} onChange={(e) => call('status:guided', { characterId: s.characterId, on: e.target.checked })} />
        {t('Guided (no difficult terrain)')}
      </label>
    );
  }
  if (statusKey === 'exhaustion' && stacks >= EXHAUSTION_DEATH) {
    return (
      <p className="mt-1 text-sm font-semibold text-red-400" data-testid="status-dead">
        {t('Dead: Exhaustion {n}.', { n: stacks })}
      </p>
    );
  }
  return null;
}

export function Statuses({ s }) {
  const t = useT();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState(null);
  const active = D.STATUSES.filter((st) => s.sheet.statuses[st.key]);

  return (
    <section aria-label={t('Statuses')}>
      <SectionHeading as="h2" icon={Activity}>{t('Statuses')}</SectionHeading>
      <div className="flex flex-col gap-2">
        {active.length === 0 && <p className="text-sm opacity-60">{t('No statuses.')}</p>}
        {active.map((st) => {
          const stacks = s.sheet.statuses[st.key];
          const groups = (s.sheet.statusGroups ?? []).filter((g) => g.key === st.key);
          return (
            <div key={st.key} className={card} data-testid="status">
              <div className="flex items-center gap-2">
                <button className="min-h-9 min-w-0 flex-1 text-left font-medium leading-tight hyphens-auto [overflow-wrap:anywhere]" onClick={() => setOpen(open === st.key ? null : st.key)}>
                  {t(st.name)}
                  {st.stackable ? ` (${stacks})` : ''}
                </button>
                {st.stackable && (
                  <>
                    <button className={`${btn} min-h-9 px-3`} aria-label={t('Decrease {name}', { name: { t: st.name } })} onClick={() => s.set(`statuses.${st.key}`, stacks - 1)}>
                      <Glyph name="minus" />
                    </button>
                    <button className={`${btn} min-h-9 px-3`} aria-label={t('Increase {name}', { name: { t: st.name } })} onClick={() => s.set(`statuses.${st.key}`, Math.min(99, stacks + 1))}>
                      <Glyph name="plus" />
                    </button>
                  </>
                )}
                <button className={`${btnDanger} min-h-9 px-3`} aria-label={t('Remove {name}', { name: { t: st.name } })} onClick={() => s.set(`statuses.${st.key}`, 0)}>
                  <Glyph name="x" />
                </button>
              </div>
              {/* How each part of it lasts (a status can come in several groups). */}
              {groups.length > 0 && (
                <div className="mt-1 flex flex-wrap gap-1" data-testid="status-groups">
                  {groups.map((g) => (
                    <span key={g.id} data-testid="status-group" data-duration={g.duration} className="rounded-full bg-white/10 px-2 py-0.5 text-xs">
                      {st.stackable ? `${g.stacks}x ` : ''}
                      {t(DURATION_LABELS[g.duration])}
                      {g.duration === 'minute' ? ` (${t('{n} rounds left', { n: g.rounds })})` : ''}
                      {g.duration === 'repeated' ? ` (${t('DC {n}', { n: g.dc })})` : ''}
                    </span>
                  ))}
                </div>
              )}
              <StatusControls s={s} statusKey={st.key} stacks={stacks} groups={groups} />
              <button
                className="mt-1 w-full text-left"
                aria-label={t('Toggle full text of {name}', { name: { t: st.name } })}
                onClick={() => setOpen(open === st.key ? null : st.key)}
              >
                <p className={`text-sm leading-snug opacity-80 ${open === st.key ? '' : 'line-clamp-2'}`}>
                  {t(st.text).replaceAll(/\bX\b/g, String(stacks))}
                </p>
              </button>
            </div>
          );
        })}
        <button className={btn} data-testid="add-status" onClick={() => setAdding(true)}>
          {t('Add status')}
        </button>
      </div>
      {adding && <AddStatusDialog s={s} onClose={() => setAdding(false)} />}
    </section>
  );
}
