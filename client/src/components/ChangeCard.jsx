import { useEffect, useMemo, useState } from 'react';
import { socket } from '../socket.js';
import { call, useApp } from '../AppContext.jsx';
import Dialog, { btn, btnPrimary } from './Dialog.jsx';
import { IntInput, NumInput, isWholeNumber } from './sheet/fields.jsx';
import { computeTarget, hitLabel, DAMAGE_KINDS, DEFAULT_CRIT } from '../../../shared/damage.js';
import { takeDamage } from '../../../shared/hp.js';
import { useT } from '../i18n.jsx';
import { STATUSES } from '../../../shared/rules-data.js';
import { StatusSetup, statusesValid } from './StatusSetup.jsx';
import { PARTS, PART_LABELS } from '../../../shared/body.js';
import { Glyph } from './Glyph.jsx';

const cap = (t) => t.charAt(0).toUpperCase() + t.slice(1);
const field = 'flex flex-col gap-1 text-sm';
const select = 'min-h-11 w-full rounded-lg border border-white/20 bg-black/30 px-2 text-base';

const signed = (n) => (n > 0 ? `+${n}` : String(n));

// GM only: the Change window of a chat card (see the README, "Revert and Change"). It shows the action as it stands; nothing changes until
// Apply, which takes the card back and makes it again with the new numbers and the same dice. A reverted card can be applied again here.
export function ChangeDialog({ messageId, onClose }) {
  const { toast } = useApp();
  const [menu, setMenu] = useState(null);
  useEffect(() => {
    let alive = true;
    call('effects:edit', { messageId }).then((r) => {
      if (!alive) return;
      if (r.ok) setMenu(r.menu);
      else {
        toast(r.error);
        onClose();
      }
    });
    return () => {
      alive = false;
    };
  }, [messageId]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!menu) return null;
  const Card = menu.type === 'attack' ? AttackChange : RollChange;
  return <Card menu={menu} messageId={messageId} onClose={onClose} />;
}

// The roll of a card while the GM changes it: Advantage levels (the joining d20s are the same every time, server/tune.js) and the total.
function useTunedRoll(menu, messageId) {
  const { toast } = useApp();
  const [roll, setRoll] = useState(menu.roll);
  const [levels, setLevelsNow] = useState(menu.levels);
  const [total, setTotal] = useState(String(menu.roll?.total ?? ''));
  async function setLevels(n) {
    const r = await call('effects:preview', { messageId, levels: n });
    if (!r.ok) return toast(r.error);
    // The total moves with the die that counts now; what the GM typed on top of it stays.
    if (isWholeNumber(total)) setTotal(String(Number(total) + r.roll.total - roll.total));
    setRoll(r.roll);
    return setLevelsNow(n);
  }
  return { roll, levels, setLevels, total, setTotal };
}

function AdvantageField({ tune }) {
  const t = useT();
  const { roll, levels, setLevels } = tune;
  return (
    <div className="flex flex-col gap-1 text-sm" data-testid="change-advantage">
      {t('Advantage (+) or Disadvantage (-)')}
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={`${btn} w-11 !px-0`} aria-label={t('Less Advantage')} data-testid="change-levels-down" disabled={levels <= -10} onClick={() => setLevels(levels - 1)}>
          <Glyph name="minus" />
        </button>
        <span className="w-8 text-center text-lg font-semibold tabular-nums" data-testid="change-levels">
          {signed(levels)}
        </span>
        <button type="button" className={`${btn} w-11 !px-0`} aria-label={t('More Advantage')} data-testid="change-levels-up" disabled={levels >= 10} onClick={() => setLevels(levels + 1)}>
          <Glyph name="plus" />
        </button>
        {roll.dice.length > 1 && (
          <span className="text-xs opacity-70" data-testid="attack-dice">
            {t('Dice: {list}', { list: roll.dice.join(', ') })}
          </span>
        )}
      </div>
    </div>
  );
}

function Buttons({ applied, valid, busy, onApply, onClose }) {
  const t = useT();
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <span className="min-w-0 flex-1 text-xs opacity-60">{t('The dice stay as they were rolled.')}</span>
      <button type="button" className={btn} data-testid="change-cancel" onClick={onClose}>
        {t('Cancel')}
      </button>
      <button type="button" className={btnPrimary} data-testid="attack-apply" disabled={!valid || busy} onClick={onApply}>
        {applied ? t('Apply') : t('Apply again')}
      </button>
    </div>
  );
}

const num = (v) => (isWholeNumber(v) ? Number(v) : null);

// Sends the change; the window closes when the card was made again.
function useApply(messageId, onClose) {
  const { toast } = useApp();
  const [busy, setBusy] = useState(false);
  async function apply(p) {
    setBusy(true);
    const r = await call('effects:change', { messageId, ...p });
    setBusy(false);
    if (!r.ok) toast(r.error);
    else onClose();
  }
  return { busy, apply };
}

// The small window of every other action: its roll and the AP it cost.
function RollChange({ menu, messageId, onClose }) {
  const t = useT();
  const tune = useTunedRoll(menu, messageId);
  const [ap, setAp] = useState(String(menu.ap ?? ''));
  const { busy, apply } = useApply(messageId, onClose);
  const valid = (!menu.roll || num(tune.total) != null) && (menu.ap == null || num(ap) != null);
  return (
    <Dialog title={t('Change: {what}', { what: menu.title.key ? t(menu.title.key, menu.title.params) : typeof menu.title === 'string' ? t(menu.title) : menu.title.t ? t(menu.title.t) : menu.title.v })} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="change-roll">
        <div className="text-sm opacity-80">
          {menu.name}
          {tune.roll ? `: ${t(tune.roll.title)}, ${t('natural {n}', { n: tune.roll.natural })}` : ''}
        </div>
        {tune.roll && <AdvantageField tune={tune} />}
        <div className="grid grid-cols-2 gap-2">
          {tune.roll && (
            <label className={field}>
              {t('Total')}
              <IntInput label={t('Total')} testId="change-total" value={tune.total} onChange={tune.setTotal} />
            </label>
          )}
          {menu.ap != null && (
            <label className={field}>
              {t('AP cost')}
              <IntInput label={t('AP cost')} testId="change-ap" value={ap} onChange={setAp} />
            </label>
          )}
        </div>
        <Buttons applied={menu.applied} valid={valid} busy={busy} onClose={onClose} onApply={() => apply({ ...(tune.roll ? { total: num(tune.total), levels: tune.levels } : {}), ...(menu.ap == null ? {} : { ap: num(ap) }) })} />
      </div>
    </Dialog>
  );
}

// The whole menu of an attack (and of an Improvised Action that rolls): the total, the damage, its type, the AP cost, the statuses and where
// each target is hit. The targets, chosen by the attacker, and their Defences are automatic; the outcome is shown as it will be applied.
function AttackChange({ menu: attack, messageId, onClose }) {
  const t = useT();
  const tune = useTunedRoll(attack, messageId);
  const { total, setTotal, levels, roll } = tune;
  const { busy, apply } = useApply(messageId, onClose);
  const [base, setBase] = useState(String(attack.base));
  const [kind, setKind] = useState(attack.kind);
  const [ap, setAp] = useState(String(attack.ap));
  const [statuses, setStatuses] = useState(() => attack.statuses.map((x) => ({ key: x.key, stacks: x.stacks, duration: x.duration ?? 'long', dc: x.dc ?? 'auto' })));
  const [info, setInfo] = useState([]); // what the server knows about each target
  // Where each target is hit: [{ tokenId, part, called }] (the GM can move it to another part, or switch called and generic).
  const [hits, setHits] = useState(() => attack.targets.map((id) => (attack.hits ?? []).find((h) => h.tokenId === id) ?? { tokenId: id, part: null, called: false }));
  const partsKey = hits.map((h) => `${h.tokenId}:${h.part}`).join(',');

  useEffect(() => {
    let alive = true;
    const parts = Object.fromEntries(hits.filter((h) => h.part).map((h) => [h.tokenId, h.part]));
    call('attack:targets', { tokenIds: attack.targets, parts, messageId }).then((r) => {
      if (alive && r.ok) setInfo(r.targets);
    });
    return () => {
      alive = false;
    };
  }, [messageId, partsKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const hitOf = (tokenId) => hits.find((h) => h.tokenId === tokenId) ?? { tokenId, part: null, called: false };
  const setHit = (tokenId, change) => setHits(hits.map((h) => (h.tokenId === tokenId ? { ...h, ...change } : h)));
  // A called shot has -2 to hit: a target switched from how the roll was made moves its total by 2.
  const shiftOf = (tokenId) => (hitOf(tokenId).called ? -2 : 0) - (attack.generic ? 0 : -2);

  const valid = num(total) != null && num(base) != null && num(ap) != null && info.length > 0 && statusesValid(statuses);

  // A natural 1 misses until the GM sets another total (shared/damage.js).
  const fumble = roll.natural === 1 && !roll.shifted && num(total) === roll.total;
  const results = useMemo(
    () =>
      info.map((tg) => {
        if (num(total) == null || num(base) == null) return null;
        return computeTarget({
          total: num(total) + shiftOf(tg.tokenId),
          natural: roll.natural,
          critThreshold: attack.critThreshold ?? DEFAULT_CRIT,
          fumble,
          defence: tg.defence[attack.defenceKind],
          base: num(base),
          kind,
          resistance: tg.resistances?.[kind],
          override: null,
        });
      }),
    [info, hits, total, base, kind, roll.natural, attack.defenceKind], // eslint-disable-line react-hooks/exhaustive-deps
  );

  return (
    <Dialog title={t('Change: {name} attacks with {weapon}', { name: attack.characterName, weapon: attack.weaponName })} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="attack-card">
        <div className="text-sm opacity-80" data-testid="attack-roll-info">
          {t('Rolled {total} (natural {natural}) against {label}', { total: roll.total, natural: roll.natural, label: { t: attack.roll.against?.label } })}
        </div>

        {attack.enhancements.length > 0 && (
          <div className="text-sm opacity-80" data-testid="attack-enhancements">
            {t('Enhancements: {list}', { list: attack.enhancements.map((e) => (e.count > 1 ? `${e.name} x${e.count}` : e.name)).join(', ') })}
          </div>
        )}
        {attack.spontaneous && (attack.spontaneous.help || attack.spontaneous.temp) && (
          <div className="text-sm opacity-80" data-testid="attack-spontaneous">
            {t('Also gives every target: {list}', {
              list: [attack.spontaneous.help ? t('a d{sides} Help Die', { sides: attack.spontaneous.help.sides }) : null, attack.spontaneous.temp ? t('{n} Temp HP', { n: attack.spontaneous.temp.value }) : null].filter(Boolean).join(', '),
            })}
          </div>
        )}
        {attack.stance && (
          <div className="text-sm opacity-80" data-testid="attack-stance">
            {attack.stance.total == null
              ? t('Stance {name}: always band {band}', { name: attack.stance.name, band: t(attack.stance.band) })
              : t('Stance {name}: rolled {total}, band {band}', { name: attack.stance.name, total: attack.stance.total, band: t(attack.stance.band) })}
          </div>
        )}
        {(attack.effectGrants ?? []).length > 0 && (
          <div className="text-sm opacity-80" data-testid="attack-effects">
            {t('Effects: {list}', { list: attack.effectGrants.map((g) => `${g.def.name} (${g.to === 'self' ? t('on the user') : t('on the targets')})`).join(', ') })}
          </div>
        )}
        {attack.unique.map((u, i) => (
          <div key={i} className="rounded-lg bg-white/5 p-2 text-sm" data-testid="attack-unique">
            <span className="font-medium">{u.name}</span> ({u.source}): {u.text}
          </div>
        ))}

        <AdvantageField tune={tune} />
        {roll.natural === 1 && <p className="text-xs text-amber-300" data-testid="change-fumble">{t('A natural 1 misses, unless you set another total.')}</p>}

        <div className="grid grid-cols-2 gap-2">
          <label className={field}>
            {t('Total')}
            <IntInput label={t('Attack total')} value={total} onChange={setTotal} />
          </label>
          <label className={field}>
            {t('Base damage')}
            <IntInput label={t('Base damage')} value={base} onChange={setBase} />
          </label>
          <label className={field}>
            {t('Damage type')}
            <select className={select} aria-label={t('Damage type')} data-testid="attack-kind" value={kind} onChange={(e) => setKind(e.target.value)}>
              {DAMAGE_KINDS.map((k) => (
                <option key={k} value={k}>
                  {k === 'true' ? t('True (ignores resistances)') : t(cap(k))}
                </option>
              ))}
            </select>
          </label>
          <label className={field}>
            {t('AP cost')}
            <IntInput label={t('AP cost')} value={ap} onChange={setAp} />
          </label>
        </div>

        <div className="flex flex-col gap-2" data-testid="attack-statuses">
          {statuses.map((st, i) => {
            const info = STATUSES.find((x) => x.key === st.key);
            return (
              <div key={st.key} className="rounded-lg bg-white/5 p-2" data-testid="attack-status" data-key={st.key}>
                <div className="flex items-center gap-2 text-sm">
                  <span className="min-w-0 flex-1 truncate font-medium">{t(info?.name)}</span>
                  {info?.stackable && (
                    <NumInput
                      min={1}
                      max={10}
                      aria-label={t('{name} stacks', { name: { t: info.name } })}
                      className="w-12 rounded bg-black/40 px-1 text-center"
                      value={st.stacks}
                      onChange={(stacks) => setStatuses((l) => l.map((x, j) => (j === i ? { ...x, stacks } : x)))}
                    />
                  )}
                  <button className="h-8 w-8 rounded-full bg-white/10" aria-label={t('Remove {name}', { name: { t: info?.name } })} onClick={() => setStatuses((l) => l.filter((_, j) => j !== i))}>
                    <Glyph name="x" />
                  </button>
                </div>
                <StatusSetup apply={st} testId="attack-status" onChange={(next) => setStatuses((l) => l.map((x, j) => (j === i ? next : x)))} />
              </div>
            );
          })}
          <select
            className="min-h-9 w-full rounded-lg border border-white/20 bg-black/30 px-2 text-sm"
            aria-label={t('Add a status')}
            data-testid="attack-add-status"
            value=""
            onChange={(e) => e.target.value && !statuses.some((s) => s.key === e.target.value) && setStatuses((l) => [...l, { key: e.target.value, stacks: 1, duration: 'long', dc: 'auto' }])}
          >
            <option value="">{t('Add status...')}</option>
            {STATUSES.map((s) => (
              <option key={s.key} value={s.key}>
                {t(s.name)}
              </option>
            ))}
          </select>
        </div>

        <ul className="flex flex-col gap-1 text-sm" data-testid="attack-targets">
          {info.map((tg, i) => {
            const res = results[i];
            return (
              <li key={tg.tokenId} className="rounded-lg bg-white/5 p-2" data-testid="attack-target" data-name={tg.name}>
                <span className="font-medium">{tg.name}</span>{' '}
                <span className="opacity-60">
                  ({t(cap(attack.defenceKind) + ' Defence')} {tg.defence[attack.defenceKind]}
                  {tg.armor?.[attack.defenceKind] ? `, ${t('armor {n}', { n: tg.armor[attack.defenceKind] > 0 ? `+${tg.armor[attack.defenceKind]}` : tg.armor[attack.defenceKind] })}` : ''}
                  {tg.sheet ? '' : `, ${t('no sheet')}`})
                </span>
                {tg.part && (
                  <div className="mt-1 flex flex-wrap items-center gap-2" data-testid="attack-hit" data-part={hitOf(tg.tokenId).part} data-called={hitOf(tg.tokenId).called ? 'true' : 'false'}>
                    <select className="min-h-9 rounded-lg border border-white/20 bg-black/30 px-2 text-sm" aria-label={t('Body part')} data-testid="attack-part" value={hitOf(tg.tokenId).part} onChange={(e) => setHit(tg.tokenId, { part: e.target.value })}>
                      {PARTS.map((p) => (
                        <option key={p} value={p}>
                          {t(PART_LABELS[p])}
                        </option>
                      ))}
                    </select>
                    <label className="flex items-center gap-1 text-xs">
                      <input type="checkbox" data-testid="attack-called" checked={hitOf(tg.tokenId).called} onChange={(e) => setHit(tg.tokenId, { called: e.target.checked })} />
                      {t('Called shot')}
                    </label>
                    <span className="text-xs opacity-60">{hitOf(tg.tokenId).called ? t('called -2') : t('generic, no bonus')}</span>
                    {shiftOf(tg.tokenId) !== 0 && <span className="text-xs text-amber-300">{t('Total {n}', { n: num(total) == null ? '-' : num(total) + shiftOf(tg.tokenId) })}</span>}
                  </div>
                )}
                {res && (
                  <div data-testid="attack-outcome">
                    <span className={res.hit ? 'text-amber-300' : 'opacity-70'}>{hitLabel(res, t)}</span>
                    {tg.part && res.hit && (res.critical || res.severity === 'heavy' || res.severity === 'brutal') && <span className="ml-1 text-xs text-red-300" data-testid="attack-wound-note">({t('opens a wound')})</span>}
                    {res.hit && (
                      <>
                        {': '}
                        {res.heal ? t('heals {n}', { n: res.heal }) : t('{n} damage', { n: res.damage })}
                        {tg.hp ? (() => {
                          const out = takeDamage(tg.hp, res.damage, res.heal);
                          return `. ${out.absorbed ? `${t('Temp HP absorbs {n}.', { n: out.absorbed })} ` : ''}${t('HP {from} to {to}', { from: tg.hp.current, to: out.current })}`;
                        })() : ''}
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
          {info.length === 0 && <li className="text-amber-300">{t('None of the targets is on the map any more.')}</li>}
        </ul>

        <Buttons applied={attack.applied} valid={valid} busy={busy} onClose={onClose} onApply={() => apply({ total: num(total), levels, base: num(base), kind, ap: num(ap), statuses, hits })} />
      </div>
    </Dialog>
  );
}
