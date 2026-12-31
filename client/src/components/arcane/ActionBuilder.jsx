import { useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Backpack, Box, ChevronDown, Crosshair, Droplet, Heart, X } from 'lucide-react';
import { call, useApp } from '../../AppContext.jsx';
import { btn, btnPrimary } from '../Dialog.jsx';
import { IntInput } from '../sheet/fields.jsx';
import { TargetPicker, useTargets } from '../sheet/TargetPicker.jsx';
import { StatusIcon } from '../scene/StatusIcon.jsx';
import { DamageIcon } from './DamageIcon.jsx';
import { autoName, usePresetContext } from './AttackPresets.jsx';
import { useAttackRunner } from './useAttackRunner.jsx';
import { useStore } from './Stored.jsx';
import { draftPlan, rollLine } from './draftPlan.js';
import { bandParts, enhancementEffect, weaponSummary } from './summaries.js';
import { BANDS, groupTable } from '../../../../shared/stances.js';
import { combatMods } from '../../../../shared/effects.js';
import { damageColor } from './DamageIcon.jsx';
import { spellUsable, MAX_COUNT } from '../../../../shared/arcane.js';
import { isHeld } from '../../../../shared/body.js';
import { castImbalance, extraOxidization } from '../../../../shared/fineTuning.js';
import { MAX_MANUAL_LEVELS } from '../../../../shared/roll-plan.js';
import { presetFromDraft, presetKey, normalizePreset } from '../../../../shared/presets.js';
import { StainedGlass } from './StainedGlass.jsx';
import { useT } from '../../i18n.jsx';
import { useOnce } from '../../lib/useOnce.js';
import { useEscape } from '../../lib/useEscape.js';
import { usePlainName } from '../../lib/names.js';
import { useEffectLibrary } from '../effects/useEffectLibrary.js';
import { Glyph } from '../Glyph.jsx';

// The Action Builder (see the README): one screen to put together what a character does, as Actions (one: a weapon, a weapon spell, an
// action Stance or a weapon Manifestation) and Enhancements (any: Enhancements, Enhancement spells and Manifestations, one attack Stance),
// with each card's cost as icons. A bottom bar sums the costs, shows the roll, takes Advantage and a modifier, and makes it at once or
// saves it as a preset. On a phone the two parts are collapsible sections; on a computer they sit side by side (2 : 3).

// The tint of each group, in the colours of the Arcane tabs.
const TINTS = {
  weapon: 'border-slate-400/40 bg-slate-500/10',
  spell: 'border-blue-400/45 bg-blue-500/10',
  stance: 'border-red-400/45 bg-red-500/10',
  manifestation: 'border-yellow-400/45 bg-yellow-500/10',
  enhancement: 'border-violet-400/45 bg-violet-500/10',
};
const RINGS = { weapon: 'ring-slate-200', spell: 'ring-blue-300', stance: 'ring-red-300', manifestation: 'ring-yellow-300', enhancement: 'ring-violet-300' };
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);

// A cost as icons with numbers: AP, HP (with the damage type), statuses (their own icons), item uses, Blood Oxidization.
// `cost` = { ap, damage, statuses, item }; `ox` = Blood Oxidization added.
export function CostIcons({ cost, ox = 0, items = [], testId = 'cost-icons' }) {
  const t = useT();
  if (!cost && !ox) return null;
  const c = cost ?? {};
  const pieces = [];
  if (c.ap) {
    pieces.push(
      <span key="ap" className="flex items-center gap-0.5 text-violet-300" title={t('{n} AP', { n: c.ap })} data-cost="ap">
        <Box size={14} aria-hidden="true" />
        {c.ap}
      </span>,
    );
  }
  if (c.damage) {
    const kind = c.damage.kind === 'true' ? 'True' : cap(c.damage.kind);
    pieces.push(
      <span key="hp" className="flex items-center gap-0.5 text-rose-300" title={t('{n} {kind} damage to you', { n: c.damage.amount, kind: { t: kind } })} data-cost="hp">
        <Heart size={14} aria-hidden="true" />
        {c.damage.amount}
        {c.damage.kind !== 'true' && <DamageIcon kind={c.damage.kind} size={13} title={t(kind)} />}
      </span>,
    );
  }
  for (const st of c.statuses ?? []) {
    pieces.push(
      <span key={`st-${st.key}`} className="inline-block h-5 w-5" data-cost="status" data-status={st.key}>
        <StatusIcon statusKey={st.key} stacks={st.stacks} style={{ width: '100%', height: '100%' }} />
      </span>,
    );
  }
  if (c.item) {
    const name = items.find((i) => i.id === c.item.itemId)?.name ?? '?';
    pieces.push(
      <span key="item" className="flex items-center gap-0.5 text-orange-300" title={t('{n} uses of {item}', { n: c.item.uses, item: name })} data-cost="item">
        <Backpack size={14} aria-hidden="true" />
        {c.item.uses}
      </span>,
    );
  }
  // Costs on the attack itself, as short text.
  const onAttack = [
    c.roll && ['roll', t('Attack roll -{n}', { n: c.roll })],
    c.disadvantage && ['disadvantage', t('Disadvantage {n}', { n: c.disadvantage })],
    c.lessDamage && ['less-damage', t('Damage -{n}', { n: c.lessDamage })],
    c.lessRange && ['less-range', t('Range -{n}', { n: c.lessRange })],
    c.effects?.length && ['effects', t('Effects on you: {n}', { n: c.effects.length })],
  ].filter(Boolean);
  for (const [k, text] of onAttack) {
    pieces.push(
      <span key={k} className="text-amber-300" data-cost={k}>
        {text}
      </span>,
    );
  }
  if (ox) {
    pieces.push(
      <span key="ox" className="flex items-center gap-0.5 text-lime-300" title={t('{n} Blood Oxidization', { n: ox })} data-cost="ox">
        <Droplet size={14} aria-hidden="true" />
        {ox}
      </span>,
    );
  }
  if (!pieces.length) return null;
  return (
    <span className="flex shrink-0 flex-wrap items-center justify-end gap-x-2 gap-y-0.5 text-xs font-semibold tabular-nums" data-testid={testId}>
      {pieces}
    </span>
  );
}

// A learned spell adds Blood Oxidization each cast: its Circles plus the Imbalance's extra.
const spellOx = (sp) => (sp?.learned ? sp.circles + extraOxidization(castImbalance(sp)) : 0);

// A card: the name and what it does on the left, the cost on the right; `more` (the full text) folds out from the small chevron.
function Card({ group, name, sub, detail, more, cost, ox, items, selected, disabled, onPick, testId, art, children }) {
  const t = useT();
  const [open, setOpen] = useState(false);
  return (
    <div
      className={`builder-card ${art ? 'relative overflow-hidden' : ''} rounded-lg border px-3 py-2 ${TINTS[group]} ${selected ? `ring-2 ${RINGS[group]}` : ''} ${disabled ? 'opacity-50' : ''}`}
      data-testid={testId}
      data-name={name}
      data-group={group}
      data-selected={selected ? 'true' : 'false'}
    >
      {art}
      <div className="relative flex items-center gap-2">
        <button type="button" className="flex min-h-9 min-w-0 flex-1 items-center gap-2 text-left disabled:cursor-not-allowed" disabled={disabled} aria-pressed={selected} onClick={onPick}>
          <span className="min-w-0 flex-1">
            <span className="grim-name block truncate !text-[1.05rem]">{name}</span>
            {detail && (
              <span className="line-clamp-2 block text-[11px] leading-snug opacity-75" data-testid="builder-detail">
                {detail}
              </span>
            )}
            {sub && <span className="block truncate text-[11px] opacity-50">{sub}</span>}
          </span>
          <CostIcons cost={cost} ox={ox} items={items} />
        </button>
        {more && (
          <button type="button" className="flex h-8 w-7 shrink-0 items-center justify-center rounded-md opacity-70 active:bg-white/10" aria-expanded={open} aria-label={open ? t('Less') : t('More about it')} data-testid="builder-more" onClick={() => setOpen(!open)}>
            <ChevronDown size={16} className={`transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
          </button>
        )}
        {children}
      </div>
      {open && more && (
        <div className="mt-1 whitespace-pre-wrap border-t border-white/10 pt-1 text-xs leading-snug opacity-80" data-testid="builder-more-text">
          {more}
        </div>
      )}
    </div>
  );
}

function Group({ title, children }) {
  if (!children.length) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <div className="grim-h !text-[0.95rem]">{title}</div>
      {children}
    </div>
  );
}

// One of the two parts. On a phone it folds; on a computer it is always open.
function Part({ title, open, onToggle, testId, children }) {
  return (
    <section className="flex min-h-0 flex-col lg:overflow-hidden" data-testid={testId} data-open={open ? 'true' : 'false'}>
      <button type="button" className="grim-dialog-title flex min-h-11 items-center gap-2 px-1 text-left !text-[1.15rem] lg:pointer-events-none" aria-expanded={open} onClick={onToggle} data-testid={`${testId}-toggle`}>
        <span>{title}</span>
        <ChevronDown size={18} className={`order-last transition-transform lg:hidden ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
      </button>
      <div className={`${open ? 'flex' : 'hidden'} flex-col gap-3 py-3 lg:flex lg:min-h-0 lg:flex-1 lg:overflow-y-auto lg:pr-1`}>{children}</div>
    </section>
  );
}

// `reaction`: the Opportunity Attack offer this attack answers (server/reactions.js), sent with the attack.
// `release`: the Manifestation (sheet.cast) that is ready: it is the Action, and Enhancements, a Stance and the targets are chosen now.
export default function ActionBuilder({ s, onClose, reaction = null, release = null }) {
  const t = useT();
  const { toast, colors } = useApp();
  const { sheet, characterId } = s;
  const ctx = usePresetContext(s);
  const info = useTargets(characterId);
  const runner = useAttackRunner(s);
  const storer = useStore(s.characterId);
  const [action, setAction] = useState(release ? `manifest:${release.id}` : null); // 'unarmed' | itemId | 'spell:<id>' | 'manifest:<id>' | 'stance:<id>'
  const [counts, setCounts] = useState({});
  const [stance, setStance] = useState(null); // the attack Stance
  const [advantage, setAdvantage] = useState(0);
  const [modifier, setModifier] = useState('0');
  const [open, setOpen] = useState({ actions: !release, enhancements: !!release });
  const [aiming, setAiming] = useState(false);
  const [busy, setBusy] = useState(false);
  const once = useOnce(); // a double click acts once
  useEscape(onClose);

  const usable = (st) => ctx.canUse(st);
  // The name of an Effect a Stance band puts on: from the global library or the character's own (as in the Stances tab).
  const library = useEffectLibrary();
  const effectName = (id) => [...library, ...(sheet.effectDefs ?? [])].find((e) => e.id === id)?.name ?? t('(missing Effect)');
  // A Stance's bands, one line each: "15-19: Roll +3; Bleeding 1".
  const bandsText = (st, action) =>
    groupTable(st.table)
      .map((g) => `${g.span === 1 ? t(BANDS[g.from].label) : `${t(BANDS[g.from].label)} - ${t(BANDS[g.from + g.span - 1].label)}`}: ${bandParts(st.table[g.from].effect, t, effectName, action).join('; ') || '-'}`)
      .join('\n');
  const actionStance = action?.startsWith('stance:') ? ctx.stances.find((x) => x.id === action.slice('stance:'.length)) : null;

  // ---- What can be picked -----------------------------------------------------------------------
  const weapons = [{ id: 'unarmed', name: t('Unarmed Attack'), cfg: sheet.unarmed }, ...sheet.items.filter((i) => i.weapon).map((i) => ({ id: i.id, name: i.name, cfg: i.weapon, item: i }))];
  const weaponSpells = sheet.spells.filter((sp) => sp.effect.kind === 'weapon' && spellUsable(sp));
  const actionStances = ctx.stances.filter((st) => st.kind === 'action' && usable(st));
  const manifests = reaction != null ? [] : sheet.manifestations.filter((m) => !release || m.id === release.id); // never a Reaction
  const enh = ctx.catalog.filter((e) => e.origin === 'default' || e.origin === 'global' || e.origin === 'character');
  const enhSpells = ctx.catalog.filter((e) => e.origin === 'spell');
  const attackStances = ctx.stances.filter((st) => st.kind !== 'action' && usable(st));

  const pickAction = (id) => {
    setAction(id);
    // On a phone the Actions fold away and the Enhancements open (an action Stance has none).
    setOpen({ actions: false, enhancements: !id.startsWith('stance:') });
  };
  const setCount = (id, n) => setCounts({ ...counts, [id]: Math.max(0, Math.min(MAX_COUNT, n)) });

  // ---- The plan ------------------------------------------------------------------------------------
  const draft = { weapon: action && !actionStance ? action : 'unarmed', counts, stance, advantage, modifier };
  const planned = draftPlan({ sheet, draft, ctx, info, t, release });
  const casting = !!action && !actionStance && planned.casting;
  const totalCost = !action || casting
    ? null
    : actionStance
    ? actionStance.cost
    : planned.plan.ok
      ? { ap: planned.plan.ap, damage: planned.plan.costs.damage.length ? { amount: planned.plan.costs.damage.reduce((n, d) => n + d.amount, 0), kind: planned.plan.costs.damage.length === 1 ? planned.plan.costs.damage[0].kind : 'true' } : null, statuses: planned.plan.costs.statuses, item: planned.plan.costs.items[0] ?? null }
      : null;
  const weaponSpell = action?.startsWith('spell:') ? sheet.spells.find((x) => x.id === action.slice('spell:'.length)) : null;
  const totalOx = !action || actionStance ? 0 : spellOx(weaponSpell) + Object.entries(counts).filter(([id, n]) => n > 0 && id.startsWith('spell:')).reduce((n, [id]) => n + spellOx(sheet.spells.find((x) => `spell:${x.id}` === id)), 0);

  const fighting = !!info?.fighting; // AP is only spent in a fight
  let blocked = null;
  if (!action) blocked = t('Choose an Action.');
  else if (actionStance) {
    if (fighting && sheet.ap.current < (actionStance.cost?.ap ?? 0)) blocked = t('Not enough AP: this costs {cost} and you have {have}.', { cost: actionStance.cost.ap, have: sheet.ap.current });
  } else blocked = planned.blocked;
  const note = actionStance || !action ? blocked : planned.note;

  // ---- Saving as a preset ----------------------------------------------------------------------------
  const preset = useMemo(() => {
    if (!action) return null;
    if (actionStance) return normalizePreset({ name: actionStance.name, weapon: { kind: 'stance', name: actionStance.name } }, 'new');
    if (!planned.plan.ok || !planned.modifierOk) return null;
    const p = presetFromDraft(draft, ctx);
    return p && { ...p, name: autoName(p, t) };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [action, actionStance, counts, stance, advantage, modifier, ctx, planned.plan.ok, planned.modifierOk, t]);
  const saved = !!preset && sheet.attackPresets.some((p) => presetKey(p) === presetKey(preset));
  async function save() {
    if (!preset || saved) return;
    setBusy(true);
    const r = await s.list('attackPresets', 'add', { preset });
    setBusy(false);
    if (r && r.ok === false) toast(r.error);
  }

  // ---- Making it ----------------------------------------------------------------------------------------
  async function storeIt() {
    const ok = actionStance
      ? await storer.store('stance', { stanceId: actionStance.id }, actionStance.name)
      : await storer.store('attack', planned.request, [planned.plan.weapon.name, ...planned.plan.chosen.map((e) => (e.count > 1 ? `${e.name} x${e.count}` : e.name)), ...(planned.stance ? [planned.stance.name] : [])].join(' + '));
    if (ok) onClose();
  }
  async function go() {
    if (actionStance) {
      return once(async () => {
        setBusy(true);
        const r = await call('stance:act', { characterId, stanceId: actionStance.id });
        setBusy(false);
        if (!r.ok) return toast(r.error);
        return onClose();
      });
    }
    runner.run(reaction != null ? { ...planned.request, reaction } : planned.request, onClose);
  }

  const plainName = usePlainName();
  const aimColor = (info && colors?.[info.key]) || '#f59e0b';
  const targets = info?.targets ?? [];
  const actionName = !action ? null : actionStance ? actionStance.name : planned.plan.ok ? planned.plan.weapon.name : (weapons.find((w) => w.id === action)?.name ?? weaponSpells.find((x) => `spell:${x.id}` === action)?.name ?? manifests.find((m) => `manifest:${m.id}` === action)?.name ?? null);
  const noEnh = !!actionStance || !!casting;

  return createPortal(
    <div className="grim-dialog fixed inset-0 z-[70] flex flex-col" role="dialog" aria-label={t('Action Builder')} data-testid="action-builder">
      <div className="flex items-center gap-2 border-b border-[var(--orn-soft)] px-3 py-2 pt-[max(0.5rem,env(safe-area-inset-top))]">
        <h2 className="grim-dialog-title flex-1">{t('Action Builder')}</h2>
        <button type="button" className={`${btn} !px-3`} aria-label={t('Close')} data-testid="builder-close" onClick={onClose}>
          <X size={18} aria-hidden="true" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-3 lg:grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-4 lg:overflow-hidden lg:py-2">
        <Part title={t('Actions')} open={open.actions} onToggle={() => setOpen({ ...open, actions: !open.actions })} testId="builder-actions">
          <Group title={t('Weapons')}>
            {(release ? [] : weapons).map((w) => (
              <Card
                key={w.id}
                group="weapon"
                testId="builder-action"
                name={w.name}
                sub={w.item && !isHeld(w.item) ? t('Not held') : null}
                detail={weaponSummary(w.cfg, t)}
                more={w.item?.description || null}
                cost={{ ap: w.cfg.ap }}
                selected={action === w.id}
                disabled={!!w.item && !isHeld(w.item)}
                onPick={() => pickAction(w.id)}
              />
            ))}
          </Group>
          <Group title={t('Spells')}>
            {(release ? [] : weaponSpells).map((sp) => (
              <Card key={sp.id} group="spell" testId="builder-action" name={sp.name} detail={weaponSummary(sp.effect.weapon, t)} more={sp.description || null} cost={{ ap: sp.effect.weapon.ap }} ox={spellOx(sp)} selected={action === `spell:${sp.id}`} onPick={() => pickAction(`spell:${sp.id}`)} />
            ))}
          </Group>
          <Group title={t('Stances')}>
            {(release ? [] : actionStances).map((st) => (
              <Card key={st.id} group="stance" testId="builder-action" name={st.name} sub={t('Used on its own')} detail={st.description || t('The Stance roll picks a band.')} more={bandsText(st, true)} cost={st.cost} items={sheet.items} selected={action === `stance:${st.id}`} onPick={() => pickAction(`stance:${st.id}`)} />
            ))}
          </Group>
          <Group title={t('Manifestations')}>
            {manifests.map((m) => (
              <Card key={m.id} group="manifestation" art={<StainedGlass kind={m.effect.weapon.kind} seed={m.id} className="glass-behind" />} testId="builder-action" name={m.name} sub={t('{n} Turn(s) to cast', { n: m.turns })} detail={weaponSummary(m.effect.weapon, t, { ap: false })} more={m.description || null} selected={action === `manifest:${m.id}`} onPick={() => pickAction(`manifest:${m.id}`)} />
            ))}
          </Group>
        </Part>

        <Part title={t('Enhancements')} open={open.enhancements} onToggle={() => setOpen({ ...open, enhancements: !open.enhancements })} testId="builder-enhancements">
          {noEnh && (
            <p className="text-sm opacity-70" data-testid="builder-no-enhancements">
              {casting ? t('Enhancements, a Stance and the targets are chosen when the Manifestation is released.') : t('An action Stance is used on its own: it takes no Enhancements.')}
            </p>
          )}
          {[
            [t('Enhancements'), 'enhancement', enh],
            [t('Spells'), 'spell', enhSpells],
          ].map(([title, group, list]) => (
            <Group key={group} title={title}>
              {list.map((e) => {
                const n = counts[e.id] ?? 0;
                const name = e.origin === 'default' ? t(e.name) : e.name;
                const sp = e.spellId ? sheet.spells.find((x) => x.id === e.spellId) : null;
                return (
                  <Card key={e.id} group={group} testId="builder-enhancement" name={name} detail={enhancementEffect(e, t)} more={(e.origin === 'default' ? t(e.description) : e.description) || null} cost={e.cost} ox={spellOx(sp)} items={sheet.items} selected={n > 0} disabled={noEnh} onPick={() => (n > 0 ? !e.repeatable && setCount(e.id, 0) : setCount(e.id, 1))}>
                    {e.repeatable && n > 0 && !noEnh && (
                      <span className="flex shrink-0 items-center gap-1">
                        <button type="button" className={`${btn} min-h-8 !px-2.5 py-0`} aria-label={t('Fewer')} data-testid="builder-minus" onClick={() => setCount(e.id, n - 1)}>
                          <Glyph name="minus" />
                        </button>
                        <span className="w-5 text-center text-sm" data-testid="builder-count">
                          {n}
                        </span>
                        <button type="button" className={`${btn} min-h-8 !px-2.5 py-0`} aria-label={t('More')} data-testid="builder-plus" onClick={() => setCount(e.id, n + 1)}>
                          <Glyph name="plus" />
                        </button>
                      </span>
                    )}
                  </Card>
                );
              })}
            </Group>
          ))}
          <Group title={t('Stances')}>
            {attackStances.map((st) => (
              <Card key={st.id} group="stance" testId="builder-enhancement" name={st.name} sub={t('One Stance per attack')} detail={st.description || t('The Stance roll picks a band.')} more={bandsText(st, false)} cost={st.cost} items={sheet.items} selected={stance === st.id} disabled={noEnh} onPick={() => setStance(stance === st.id ? null : st.id)} />
            ))}
          </Group>
        </Part>
      </div>

      {/* The bar: what it all costs, the roll, Advantage and a modifier, the targets, and the two ways out. */}
      <div className="grim-footer border-t px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]" data-testid="builder-bar">
        {info && !noEnh && (
          <div className="mb-2 overflow-hidden rounded-xl border" style={{ borderColor: `${aimColor}66`, background: `color-mix(in srgb, ${aimColor} 14%, #14111d)` }}>
            <button type="button" className="flex min-h-10 w-full items-center gap-2 px-3 text-left text-sm" aria-expanded={aiming} data-testid="builder-targets-toggle" onClick={() => setAiming(!aiming)}>
              <Crosshair className="h-4 w-4 shrink-0" style={{ color: aimColor }} aria-hidden="true" />
              <span className="shrink-0 font-medium" style={{ color: aimColor }}>{t('Targets')}</span>
              <span className="min-w-0 flex-1 truncate" data-testid="builder-targets">{targets.length ? targets.map(plainName).join(', ') : t('None')}</span>
            </button>
            {aiming && (
              <div className="max-h-[35vh] overflow-y-auto border-t px-3 pb-3 pt-2" style={{ borderColor: `${aimColor}33` }}>
                <TargetPicker characterId={characterId} info={info} />
              </div>
            )}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
          <div className="min-w-0 basis-full lg:basis-auto lg:flex-1">
            {/* The main Action chosen (a weapon, Spell, Manifestation or action Stance), by name. */}
            {actionName && (
              <div className="grim-name truncate !text-base" data-testid="builder-chosen">
                {actionName}
              </div>
            )}
            <div className="flex items-center gap-2 text-sm">
              <span className="opacity-70">{t('Total')}</span>
              {casting ? <span>{t('all AP')}</span> : totalCost || totalOx ? <CostIcons cost={totalCost} ox={totalOx} items={sheet.items} testId="builder-total" /> : <span className="opacity-50">-</span>}
            </div>
            {/* The attack roll and the damage of a regular hit, each with its own label and a little larger, so they read apart. */}
            {casting && (
              <div className="mt-0.5 text-sm" data-testid="builder-cast">
                {rollLine(planned, t)}
              </div>
            )}
            {!noEnh && action && planned.plan.ok && (
              <div className="mt-0.5 flex flex-wrap items-center gap-x-4 gap-y-0.5">
                <span className="text-sm" data-testid="builder-roll">
                  <span className="text-xs uppercase tracking-wide opacity-60">{t('Attack')} </span>
                  <span className="font-semibold">{rollLine(planned, t)}</span>
                </span>
                <span className="flex items-center gap-1 text-sm" data-testid="builder-damage" data-kind={planned.plan.kind}>
                  <span className="text-xs uppercase tracking-wide opacity-60">{t('Damage')}</span>
                  <span className="text-base font-bold tabular-nums" style={{ color: damageColor(planned.plan.kind) }}>
                    {Math.max(0, planned.plan.base + combatMods(sheet).damageDealt)}
                  </span>
                  {planned.plan.kind === 'true' ? <span className="text-xs opacity-80">{t('True')}</span> : <DamageIcon kind={planned.plan.kind} size={16} title={t(planned.plan.kind.charAt(0).toUpperCase() + planned.plan.kind.slice(1))} />}
                </span>
              </div>
            )}
          </div>
          {!noEnh && (
            <div className="flex items-center gap-1 text-xs">
              <span className="opacity-70">{t('Advantage')}</span>
              <button type="button" className={`${btn} min-h-9 !px-2.5 py-0`} aria-label={t('Fewer levels')} data-testid="builder-adv-minus" onClick={() => setAdvantage(Math.max(-MAX_MANUAL_LEVELS, advantage - 1))}>
                <Glyph name="minus" />
              </button>
              <span className="w-6 text-center text-sm" data-testid="builder-advantage">{advantage}</span>
              <button type="button" className={`${btn} min-h-9 !px-2.5 py-0`} aria-label={t('More levels')} data-testid="builder-adv-plus" onClick={() => setAdvantage(Math.min(MAX_MANUAL_LEVELS, advantage + 1))}>
                <Glyph name="plus" />
              </button>
              <span className="ml-2 opacity-70">{t('Modifier')}</span>
              <div className="w-16">
                <IntInput label={t('Custom modifier')} value={modifier} onChange={setModifier} />
              </div>
            </div>
          )}
          <div className="ml-auto flex items-center gap-2">
            {!release && <button type="button" className={`${btn} !px-3 text-yellow-400`} data-testid="builder-save" data-saved={saved ? 'true' : 'false'} disabled={!preset || busy} aria-label={saved ? t('Saved as a preset') : t('Save as a preset')} title={saved ? t('Saved as a preset') : t('Save as a preset')} onClick={save}>
              <svg viewBox="0 0 24 24" width="20" height="20" fill={saved ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="2" strokeLinejoin="round" aria-hidden="true">
                <path d="M12 2.8l2.9 5.9 6.5.9-4.7 4.6 1.1 6.5L12 17.6l-5.8 3.1 1.1-6.5L2.6 9.6l6.5-.9z" />
              </svg>
            </button>}
            {/* Store it for later (server/stored.js): its AP is paid now, it is released later at whoever is targeted then. */}
            {reaction == null && !release && !action?.startsWith('manifest:') && (
              <button type="button" className={btn} data-testid="builder-store" disabled={!action || busy || (!actionStance && !planned.plan.ok)} onClick={storeIt}>
                {t('Store')}
              </button>
            )}
            <button type="button" className={btnPrimary} data-testid="builder-go" disabled={!!blocked || busy || runner.busy || (!actionStance && !planned.rp.ok)} onClick={go}>
              {actionStance ? t('Use') : release ? t('Release it') : casting ? t('Cast it') : t('Attack')}
            </button>
          </div>
        </div>
        {note && (
          <p className="mt-1 text-xs opacity-60" data-testid="builder-blocked">
            {note}
          </p>
        )}
      </div>
      {runner.dialogs}
      {storer.dialog}
    </div>,
    document.body,
  );
}
