import { T } from '../../../../shared/localization.js';
import { useEffect, useMemo, useState } from 'react';
import { Sword, Zap, Feather, Hammer, ScrollText, ChevronDown } from 'lucide-react';
import { DamageIcon, damageColor } from './DamageIcon.jsx';
import { roman } from '../../lib/roman.js';
import { ChevronUp, Crosshair } from 'lucide-react';
import { SectionHeading } from '../Heading.jsx';
import { isHeld, PART_LABELS } from '../../../../shared/body.js';
import { useFocusRequest } from '../../lib/searchFocus.js';
import { call, useApp } from '../../AppContext.jsx';
import Dialog, { btn, btnDanger, btnPrimary } from '../Dialog.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { IntInput } from '../sheet/fields.jsx';
import { TargetPicker, useTargets } from '../sheet/TargetPicker.jsx';
import Magic, { emptyWork } from './Magic.jsx';
import Stances from './Stances.jsx';
import Spontaneous from './Spontaneous.jsx';
import ActionBuilder from './ActionBuilder.jsx';
import Manifest from './Manifest.jsx';
import { LockProvider, Lockable, LockIcon, LockTile, useLocks } from './Locks.jsx';
import { EnhancementDialog, WeaponFields, weaponToForm, weaponValid, formToWeapon } from './editors.jsx';
import { useGlobalEnhancements } from './useGlobalEnhancements.js';
import { weaponSummary, enhancementSummary } from './summaries.js';
import { enhancementCatalog, MAX_COUNT } from '../../../../shared/arcane.js';
import { MAX_MANUAL_LEVELS } from '../../../../shared/roll-plan.js';
import * as D from '../../../../shared/rules-data.js';
import { setChatSlot } from '../../lib/chatSlot.js';
import { AttackPresets, PresetStar, usePresetContext } from './AttackPresets.jsx';
import { useAttackRunner } from './useAttackRunner.jsx';
import { useStore } from './Stored.jsx';
import { draftPlan, rollLine } from './draftPlan.js';
import { EffectsLibrary } from '../effects/EffectsLibrary.jsx';
import { WoundLibrary } from '../body/WoundLibrary.jsx';
import { BasicActions } from '../effects/BasicActions.jsx';
import { OwnEffectsContext } from '../effects/ownEffects.js';
import { useT } from '../../i18n.jsx';
import { usePlainName } from '../../lib/names.js';
import { Glyph } from '../Glyph.jsx';

// The Arcane tab: everything a character attacks with. This part has the General sub-tab (weapons and
// Enhancements), Magic (stones, schemes, spells), Stances, Manifest (Tarot Cards and Manifestations) and the
// footer that makes the attack. The GM can lock tabs and parts of them for the players (see Locks).
// Without a character (the GM's general Arcane tab) it edits what is shared by every character.

const card = 'group-card p-3';
const heading = 'grim-h mb-2 text-sm uppercase tracking-wide opacity-60';
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const readFlag = (k) => {
  try {
    return localStorage.getItem(k) === '1';
  } catch {
    return false;
  }
};
const writeFlag = (k, on) => {
  try {
    localStorage.setItem(k, on ? '1' : '0');
  } catch {
    /* storage blocked: the choice lasts for this visit only */
  }
};
// Keeps the CSS variable --footer-h equal to the footer's height, so the page leaves that much room at its bottom and the chat
// opens above it.
function useFooterHeight() {
  const [el, setEl] = useState(null);
  useEffect(() => {
    if (!el) return undefined;
    const root = document.documentElement;
    const update = () => root.style.setProperty('--footer-h', `${el.offsetHeight}px`);
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => {
      ro.disconnect();
      root.style.removeProperty('--footer-h');
    };
  }, [el]);
  return setEl;
}

// The tabs, engraved plaques (grimoire.css): General is grey and narrower (2 parts of 11); the other three share the rest, in the colours
// of the Combat Masteries on the sheet.
const TABS = [
  { id: 'general', label: T('General'), grow: 2, color: '#64748b' },
  { id: 'magic', label: 'Magic', grow: 3, color: '#1d4ed8' },
  { id: 'stances', label: 'Stances', grow: 3, color: '#b91c1c' },
  { id: 'manifest', label: 'Manifest', grow: 3, color: '#b45309' },
];

export const emptyDraft = () => ({ weapon: 'unarmed', counts: {}, stance: null, advantage: 0, modifier: '0' });

const NO_EFFECTS = [];

export default function ArcanePage({ s, draft, setDraft }) {
  const [locking, setLocking] = useState(false); // the GM's locking mode (only in the general tab, without a character)
  return (
    <LockProvider locking={locking && !s}>
      <OwnEffectsContext.Provider value={s?.sheet.effectDefs ?? NO_EFFECTS}>
        <Arcane s={s} draft={draft} setDraft={setDraft} locking={locking} setLocking={setLocking} />
      </OwnEffectsContext.Provider>
    </LockProvider>
  );
}

function Arcane({ s, draft, setDraft, locking, setLocking }) {
  const t = useT();
  const { identity } = useApp();
  const { has, toggle, gm } = useLocks();
  const [tab, setTab] = useState('general');
  // A search result opened here picks its tab.
  const focus = useFocusRequest();
  useEffect(() => {
    if (focus?.tab) setTab(focus.tab);
  }, [focus]);
  const [work, setWork] = useState(emptyWork); // the spell being built in Magic (kept while switching tabs)
  const canLock = !s && identity.role === 'gm';

  // In locking mode a tap on the tab that is already open locks it (or unlocks it).
  function pick(id) {
    if (canLock && locking && id !== 'general' && tab === id) toggle(`tab:${id}`);
    else setTab(id);
  }

  return (
    // The Grimoire look (grimoire.css): gilded frames, engraved lettering, each sub-tab in its colour with a flourish of its own.
    <div data-testid="arcane" className="grimoire flex flex-col gap-4" data-tone={tab}>
      <div className="flex items-center gap-2">
        <div className="grim-tabs flex-1" role="tablist" aria-label={t('Arcane')}>
          {TABS.map((x) => (
            <button
              key={x.id}
              role="tab"
              aria-selected={tab === x.id}
              data-testid={`arcane-tab-${x.id}`}
              data-locked={has(`tab:${x.id}`) ? 'true' : 'false'}
              style={{ flex: `${x.grow} 1 auto`, minWidth: 0, '--c': x.color }}
              className="grim-tab truncate"
              onClick={() => pick(x.id)}
            >
              {t(x.label)}
              {has(`tab:${x.id}`) && <LockIcon size={14} />}
            </button>
          ))}
        </div>
        {canLock && (
          <button className={`${locking ? btnPrimary : btn} !px-3`} data-testid="lock-mode" aria-pressed={locking} aria-label={t('Locking mode')} title={t('Locking mode')} onClick={() => setLocking(!locking)}>
            <LockIcon size={18} />
          </button>
        )}
      </div>
      {locking && canLock && (
        <p className="text-xs opacity-70" data-testid="lock-hint">
          {t('Locking mode: tap an open tab again to lock it, and tap a part to lock it. Players see a blur where something is locked; you see everything.')}
        </p>
      )}
      {tab === 'general' && (s ? <General s={s} draft={draft} setDraft={setDraft} /> : <GlobalGeneral />)}
      {tab === 'magic' && (
        <Lockable id="tab:magic">
          {s ? (
            <Magic s={s} draft={draft} setDraft={setDraft} work={work} setWork={setWork} />
          ) : (
            <LockParts note={t('Open a character\'s Arcane tab to work with its Magic. Here you can lock its parts for the players.')} parts={[['stones', t('Spell Stones')], ['combinations', t('Spell Combinations')], ['ether', t('Stone Balancing')], ['fine_tuning', t('Spell Fine Tuning')]]} hides={[['hide:spells', t('Spell details on chat cards')], ['fine_tuning_values', t('Fine Tuning values and Imbalance')]]} />
          )}
        </Lockable>
      )}
      {tab === 'stances' && canLock && <LockParts hides={[['hide:stances', t('Stance details on chat cards')]]} />}
      {tab === 'stances' && (
        <Lockable id="tab:stances">
          <Stances s={s} draft={draft} setDraft={setDraft} />
        </Lockable>
      )}
      {tab === 'manifest' && (
        <Lockable id="tab:manifest">
          {s ? <Manifest s={s} draft={draft} setDraft={setDraft} /> : <LockParts note={t('Open a character\'s Arcane tab to work with its Tarot Cards and Manifestations. Here you can lock them for the players.')} parts={[['tarot', t('Tarot Cards')], ['manifestations', t('Manifestations')]]} hides={[['hide:manifestations', t('Manifestation details on chat cards')]]} />}
        </Lockable>
      )}
      {s && !(gm === false && has(`tab:${tab}`)) && <AttackFooter s={s} draft={draft} setDraft={setDraft} />}
    </div>
  );
}

// Parts of a tab that need a character to show anything: only their locks can be set here.
// `hides`: what the GM can hide from the players without locking it (chat card details, the Fine Tuning values); the sheets stay as they are.
function LockParts({ note = null, parts = [], hides = [] }) {
  const t = useT();
  return (
    <div className="flex flex-col gap-2" data-testid="lock-parts">
      {note && <p className={`${card} text-sm opacity-70`}>{note}</p>}
      {parts.map(([id, text]) => (
        <LockTile key={id} id={id} label={text} />
      ))}
      {hides.length > 0 && <p className="mt-1 text-xs opacity-70">{t('Hide from the players (in locking mode): what made a roll is blurred on the chat cards; only the roll, what it rolled against and hit or miss stay. Their sheets stay as they are.')}</p>}
      {hides.map(([id, text]) => (
        <LockTile key={id} id={id} label={text} hide />
      ))}
    </div>
  );
}

// ---- The character's General tab ---------------------------------------------------------------------

function General({ s, draft, setDraft }) {
  const t = useT();
  const { identity } = useApp();
  const { sheet, characterId } = s;
  const globals = useGlobalEnhancements();
  const info = useTargets(characterId);
  const catalog = useMemo(() => enhancementCatalog(globals, sheet), [globals, sheet]);
  const [dialog, setDialog] = useState(null); // { type: 'weapon', item } | { type: 'enhancement', enhancement } | { type: 'delete', enhancement }
  const [basicOpen, setBasicOpen] = useState(false); // the Basic Actions list under the plaques

  const weapons = [{ id: 'unarmed', name: t('Unarmed Attack'), cfg: sheet.unarmed }, ...sheet.items.filter((i) => i.weapon).map((i) => ({ id: i.id, name: i.name, cfg: i.weapon, item: i }))];
  const setCount = (id, n) => setDraft({ ...draft, counts: { ...draft.counts, [id]: Math.max(0, n) } });

  const mine = catalog.filter((e) => e.origin === 'default' || e.origin === 'global');
  const own = catalog.filter((e) => e.origin === 'character');

  // (Shared Enhancements are edited in the GM's general Arcane tab, not here.)
  const renderEnhancement = (e, i) => {
    const n = draft.counts[e.id] ?? 0;
    return (
      <div key={e.id} className={`${card} ${n > 0 ? 'grim-chosen' : ''}`} data-testid="enhancement" data-name={e.name} data-count={n}>
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <div>
              {/* Numbered like the pages of a book, before the name (in the corner it lay over the buttons). */}
              <span className="grim-numeral" aria-hidden="true">{roman(i + 1)}</span>
              <span className="grim-name">{e.origin === 'default' ? t(e.name) : e.name}</span>{' '}
              <span className="inline-block whitespace-nowrap rounded border border-[var(--orn-faint)] px-1.5 align-middle text-xs opacity-70">{e.origin === 'default' ? t('Default') : e.origin === 'global' ? t('Everyone') : t('This character')}</span>
            </div>
            <div className="text-xs opacity-70">{enhancementSummary(e, sheet.items, t)}</div>
            {e.description && <div className="mt-1 whitespace-pre-wrap text-xs opacity-60">{e.origin === 'default' ? t(e.description) : e.description}</div>}
          </div>
          {e.repeatable ? (
            // A gilded seal with the count, a small round button on each side.
            <div className="flex items-center gap-1.5">
              <button className="grim-knob" aria-label={t('Fewer')} data-testid="enh-minus" onClick={() => setCount(e.id, n - 1)}>
                <Glyph name="minus" />
              </button>
              <span className={`grim-seal ${n > 0 ? 'lit' : ''}`} data-testid="enh-count">
                {n}
              </span>
              <button className="grim-knob" aria-label={t('More')} data-testid="enh-plus" onClick={() => setCount(e.id, Math.min(MAX_COUNT, n + 1))}>
                <Glyph name="plus" />
              </button>
            </div>
          ) : (
            <button className={`${btn} ${n > 0 ? 'grim-btn-main' : 'grim-btn'}`} aria-pressed={n > 0} data-testid="enh-toggle" onClick={() => setCount(e.id, n > 0 ? 0 : 1)}>
              {n > 0 ? t('Chosen') : t('Choose')}
            </button>
          )}
        </div>
        {e.origin === 'character' && (
          <div className="mt-2 flex gap-2">
            <button className={`${btn} grim-btn`} data-testid="enh-edit" onClick={() => setDialog({ type: 'enhancement', enhancement: e })}>
              {t('Edit')}
            </button>
            <button className={btnDanger} onClick={() => setDialog({ type: 'delete', enhancement: e })}>
              {t('Delete')}
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Three engraved plaques, for the GM and the player alike: Improvised Action, the Action Builder, and the Basic Actions (which
          open their list below). */}
      <section aria-label={t('Improvised Action')} className="grid grid-cols-3 gap-2">
        <button className="grim-plaque" data-testid="spontaneous-open" onClick={() => setDialog({ type: 'spontaneous' })}>
          <Feather aria-hidden="true" />
          <span>{t('Improvised Action')}</span>
        </button>
        <button className="grim-plaque grim-plaque-main" data-testid="builder-open" onClick={() => setDialog({ type: 'builder' })}>
          <Hammer aria-hidden="true" />
          <span>{t('Action Builder')}</span>
        </button>
        <button className="grim-plaque" data-testid="basic-actions-toggle" aria-expanded={basicOpen} onClick={() => setBasicOpen(!basicOpen)}>
          <ScrollText aria-hidden="true" />
          <span>{t('Basic Actions')}</span>
          <ChevronDown className={`grim-plaque-chev ${basicOpen ? 'rotate-180' : ''}`} aria-hidden="true" />
        </button>
      </section>

      <BasicActions s={s} open={basicOpen} />

      <AttackPresets s={s} onLoad={setDraft} />

      <section aria-label={t('Weapons')}>
        <SectionHeading icon={Sword} as="h3" hint={t('Choose one weapon. Weapons are items with the Weapon switch on (see the Inventory on the sheet). A weapon is used only while held: hold it from the Inventory first.')}>{t('Weapons')}</SectionHeading>
        <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3" role="radiogroup" aria-label={t('Weapons')}>
          {weapons.map((w) => (
            <div key={w.id} className={`${card} ${draft.weapon === w.id ? 'grim-chosen' : ''} ${w.item && !isHeld(w.item) ? 'opacity-60' : ''}`}>
              <button
                role="radio"
                aria-checked={draft.weapon === w.id}
                data-testid="weapon-option"
                data-name={w.name}
                data-held={w.item ? String(isHeld(w.item)) : undefined}
                className="w-full text-left disabled:cursor-not-allowed"
                // A weapon item is used only while held (held from the Inventory on the sheet).
                disabled={!!w.item && !isHeld(w.item)}
                onClick={() => setDraft({ ...draft, weapon: w.id })}
              >
                <div className="flex items-center gap-2">
                  {/* The damage of a regular hit, big, in the colour of its type with its icon. */}
                  <span className="flex shrink-0 items-center gap-1" data-testid="weapon-damage" data-kind={w.cfg.kind}>
                    <DamageIcon kind={w.cfg.kind} size={22} title={t(cap(w.cfg.kind))} />
                    <span className="font-[var(--serif)] text-2xl font-bold leading-none tabular-nums" style={{ color: damageColor(w.cfg.kind) }}>
                      {w.cfg.base}
                    </span>
                  </span>
                  <span className="grim-name min-w-0 flex-1 truncate">{w.name}</span>
                  {w.item && (
                    <span className="shrink-0 rounded bg-white/10 px-1.5 text-[10px] font-normal" data-testid="weapon-held">
                      {isHeld(w.item) ? w.item.equipped.parts.map((p) => t(PART_LABELS[p])).join(' + ') : t('Not held')}
                    </span>
                  )}
                </div>
                <div className="text-xs opacity-70">{weaponSummary(w.cfg, t)}</div>
                {w.item?.description && <div className="mt-1 whitespace-pre-wrap text-xs opacity-60">{w.item.description}</div>}
              </button>
              {!w.item && (
                <button className={`${btn} grim-btn mt-2`} data-testid="unarmed-edit" onClick={() => setDialog({ type: 'weapon' })}>
                  {t('Edit')}
                </button>
              )}
            </div>
          ))}
        </div>
      </section>

      <section aria-label={t('Enhancements')}>
        <SectionHeading as="h3" icon={Zap}>{t('Enhancements')}</SectionHeading>
        <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {[...mine, ...own].map(renderEnhancement)}
          <button className={`${btn} grim-btn col-span-full`} data-testid="add-enhancement" onClick={() => setDialog({ type: 'enhancement', enhancement: null })}>
            {t('New Enhancement')}
          </button>
        </div>
      </section>

      {identity.role === 'gm' && <EffectsLibrary s={s} />}

      {dialog?.type === 'spontaneous' && <Spontaneous s={s} onClose={() => setDialog(null)} />}
      {dialog?.type === 'builder' && <ActionBuilder s={s} onClose={() => setDialog(null)} />}
      {dialog?.type === 'weapon' && <UnarmedDialog s={s} onClose={() => setDialog(null)} />}
      {dialog?.type === 'enhancement' && (
        <EnhancementDialog
          enhancement={dialog.enhancement}
          items={sheet.items}
          onClose={() => setDialog(null)}
          onSave={(enhancement) => (dialog.enhancement ? s.list('enhancements', 'update', { id: dialog.enhancement.id, enhancement }) : s.list('enhancements', 'add', { enhancement }))}
        />
      )}
      {dialog?.type === 'delete' && (
        <FormDialog title={t('Delete Enhancement')} submitLabel={t('Delete')} danger onClose={() => setDialog(null)} run={() => s.list('enhancements', 'remove', { id: dialog.enhancement.id })}>
          <p className="text-sm">{t('Delete {name}? This cannot be undone.', { name: dialog.enhancement.name })}</p>
        </FormDialog>
      )}
    </>
  );
}

// The footer, in every tab of a character: what this attack is made of, its total modifier, and Done.
function AttackFooter({ s, draft, setDraft }) {
  const t = useT();
  const { sheet, characterId } = s;
  const info = useTargets(characterId);
  const presetCtx = usePresetContext(s);
  const { stances } = presetCtx;
  const stance = draft.stance ? stances.find((x) => x.id === draft.stance) : null;
  const [options, setOptions] = useState(false);
  // The targets panel above the footer row: folded to one line until opened (remembered on this device).
  const [aiming, setAiming] = useState(() => readFlag('tarrot.footerTargets'));
  const toggleAiming = () => {
    writeFlag('tarrot.footerTargets', !aiming);
    setAiming(!aiming);
  };
  const footerRef = useFooterHeight();
  const { colors } = useApp();
  const plainName = usePlainName();
  const aimColor = (info && colors?.[info.key]) || '#f59e0b';
  const runner = useAttackRunner(s);
  const storer = useStore(s.characterId);
  const { busy } = runner;

  const planned = draftPlan({ sheet, draft, ctx: presetCtx, info, t });
  const { request, plan, modifierOk, rp, targets, blocked, note } = planned;

  // Done: the Help Dice question, the roll, and the range warning; the parts are cleared once the attack has gone out.
  const done = () => runner.run(request, () => setDraft({ ...draft, counts: {}, stance: null }));

  const chosenNames = plan.ok ? [plan.weapon.name, ...plan.chosen.map((e) => (e.count > 1 ? `${e.name} x${e.count}` : e.name)), ...(stance ? [t('Stance: {name}', { name: stance.name })] : []), ...(sheet.nextAttack ? [t('Next attack: {list}', { list: sheet.nextAttack.name })] : [])] : [];

  return (
    <>
      {/* The footer: what this attack is made of, and Done. */}
      <div ref={footerRef} className="grim-footer fixed inset-x-0 bottom-0 z-20 px-3 py-2" data-testid="arcane-footer">
        {/* Who the attack goes to, right beside Done: a one-line summary that opens the picker. Tinted with the viewer's own target
            colour (the colour of their target markers on the map) and marked with a crosshair, so it reads as targeting at a glance. */}
        {info && (
          <div className="mb-2 overflow-hidden rounded-xl border" style={{ borderColor: `${aimColor}66`, background: `color-mix(in srgb, ${aimColor} 14%, #14111d)` }} data-testid="footer-targets-box">
            <button type="button" className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm" aria-expanded={aiming} data-testid="footer-targets-toggle" onClick={toggleAiming}>
              <Crosshair className="h-5 w-5 shrink-0" style={{ color: aimColor }} aria-hidden="true" />
              <span className="shrink-0 font-medium" style={{ color: aimColor }}>{t('Targets')}</span>
              <span className="min-w-0 flex-1 truncate" data-testid="footer-targets">
                {targets.length ? targets.map(plainName).join(', ') : t('None')}
              </span>
              <ChevronUp className={`h-4 w-4 shrink-0 opacity-70 transition-transform ${aiming ? '' : 'rotate-180'}`} aria-hidden="true" />
            </button>
            {aiming && (
              <div className="max-h-[40vh] overflow-y-auto border-t px-3 pb-3 pt-2" style={{ borderColor: `${aimColor}33` }} data-testid="footer-targets-panel">
                <TargetPicker characterId={characterId} info={info} />
              </div>
            )}
          </div>
        )}
        {/* On a phone the buttons come first, in one row that fits the screen (the Chat button shrinks to its icon), and what the attack
            is made of reads as one line under them; on a wider screen it stands at the left of the buttons. */}
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 sm:flex-nowrap">
          <div className="order-last min-w-0 basis-full sm:order-none sm:basis-auto sm:flex-1" data-testid="arcane-summary">
            <div className="flex min-w-0 items-baseline gap-2 sm:block">
              <span className="grim-name min-w-0 truncate !text-base sm:block" data-testid="arcane-chosen">
                {chosenNames.length ? chosenNames.map((x, i) => (i === 0 && plan.weapon.unarmed ? t(x) : x)).join(' + ') : t('Nothing chosen')}
              </span>
              <span className="shrink-0 whitespace-nowrap text-xs opacity-70 sm:block" data-testid="arcane-modifier">
                {rollLine(planned, t)}
              </span>
            </div>
          </div>
          <button className={`${btn} grim-btn max-sm:!px-2 max-sm:[&:lang(ru)]:!text-[13px]`} data-testid="arcane-options" onClick={() => setOptions(true)}>
            {t('Options')}
          </button>
          {plan.ok && rp.ok && modifierOk && <PresetStar s={s} draft={draft} ctx={presetCtx} />}
          {/* Store it for later (server/stored.js): AP paid now, released later at whoever is targeted then. */}
          {plan.ok && modifierOk && request.weapon.kind !== 'manifestation' && (
            <button className={`${btn} grim-btn max-sm:!px-2 max-sm:[&:lang(ru)]:!text-[13px]`} data-testid="arcane-store" onClick={async () => (await storer.store('attack', request, chosenNames.join(' + '))) && setDraft({ ...draft, counts: {}, stance: null })}>
              {t('Store')}
            </button>
          )}
          <button className={`${btn} grim-btn-main min-w-0 flex-1 max-sm:!px-1 max-sm:[&:lang(ru)]:!text-[15px] disabled:opacity-50 sm:min-w-24 sm:flex-none`} data-testid="arcane-done" disabled={!!blocked || busy || !rp.ok} onClick={done}>
            {planned.casting ? t('Cast it') : t('Done')}
          </button>
          <div ref={setChatSlot} className="contents" data-testid="footer-chat-slot" />
        </div>
        {note && (
          <p className="mt-1 text-xs opacity-60" data-testid="attack-blocked">
            {note}
          </p>
        )}
      </div>

      {runner.dialogs}
      {storer.dialog}

      {options && (
        <Dialog title={t('Attack options')} onClose={() => setOptions(false)}>
          <div className="flex flex-col gap-3">
            <div className="flex items-center gap-2 text-sm">
              <span className="flex-1">{t('Extra Advantage levels')}</span>
              <button type="button" aria-label={t('Fewer levels')} className={`${btn} min-w-12`} onClick={() => setDraft({ ...draft, advantage: Math.max(-MAX_MANUAL_LEVELS, draft.advantage - 1) })}>
                <Glyph name="minus" />
              </button>
              <span className="w-8 text-center text-lg" data-testid="options-advantage">
                {draft.advantage}
              </span>
              <button type="button" aria-label={t('More levels')} className={`${btn} min-w-12`} onClick={() => setDraft({ ...draft, advantage: Math.min(MAX_MANUAL_LEVELS, draft.advantage + 1) })}>
                <Glyph name="plus" />
              </button>
            </div>
            <label className="flex flex-col gap-1 text-sm">
              {t('Custom modifier')}
              <IntInput label={t('Custom modifier')} value={draft.modifier} onChange={(v) => setDraft({ ...draft, modifier: v })} />
            </label>
            <div className="flex justify-end">
              <button className={btnPrimary} onClick={() => setOptions(false)}>
                {t('Close')}
              </button>
            </div>
          </div>
        </Dialog>
      )}

    </>
  );
}

function UnarmedDialog({ s, onClose }) {
  const t = useT();
  const [form, setForm] = useState(() => weaponToForm(s.sheet.unarmed));
  return (
    <FormDialog title={t('Edit Unarmed Attack')} submitLabel={t('Save')} onClose={onClose} canSubmit={weaponValid(form)} run={() => s.set('unarmed', formToWeapon(form))}>
      <WeaponFields form={form} setForm={setForm} />
    </FormDialog>
  );
}

// ---- The GM's general Arcane tab: what every character shares ---------------------------------------

function GlobalGeneral() {
  const t = useT();
  const globals = useGlobalEnhancements();
  const [dialog, setDialog] = useState(null); // { enhancement } to edit or add, or { remove }
  return (
    <section aria-label={t('Enhancements for everyone')}>
      <SectionHeading icon={Zap} as="h3" hint={t('These are available to every PC and NPC, on top of Power Attack and Precise Attack. To make one for a single character, open its own Arcane tab.')}>{t('Enhancements for everyone')}</SectionHeading>
      <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
        {globals.map((e) => (
          <div key={e.id} className={card} data-testid="global-enhancement" data-name={e.name}>
            <div className="font-medium">{e.name}</div>
            <div className="text-xs opacity-70">{enhancementSummary(e, [], t)}</div>
            {e.description && <div className="mt-1 whitespace-pre-wrap text-xs opacity-60">{e.description}</div>}
            <div className="mt-2 flex gap-2">
              <button className={`${btn} grim-btn`} data-testid="enh-edit" onClick={() => setDialog({ enhancement: e })}>
                {t('Edit')}
              </button>
              <button className={btnDanger} onClick={() => setDialog({ remove: e })}>
                {t('Delete')}
              </button>
            </div>
          </div>
        ))}
        {globals.length === 0 && <p className="col-span-full text-sm opacity-60">{t('None yet')}</p>}
        <button className={`${btn} col-span-full`} data-testid="add-enhancement" onClick={() => setDialog({ enhancement: null })}>
          {t('New Enhancement')}
        </button>
      </div>
      {dialog && 'enhancement' in dialog && (
        <EnhancementDialog
          enhancement={dialog.enhancement}
          items={[]}
          onClose={() => setDialog(null)}
          onSave={(enhancement) => call('arcane:enhancement:save', { id: dialog.enhancement?.id, enhancement })}
        />
      )}
      {dialog?.remove && (
        <FormDialog title={t('Delete Enhancement')} submitLabel={t('Delete')} danger onClose={() => setDialog(null)} run={() => call('arcane:enhancement:delete', { id: dialog.remove.id })}>
          <p className="text-sm">{t('Delete {name}? This cannot be undone.', { name: dialog.remove.name })}</p>
        </FormDialog>
      )}
      <div className="mt-6">
        <EffectsLibrary />
      </div>
      <div className="mt-6">
        <WoundLibrary />
      </div>
      <div className="mt-6">
        <BasicActions />
      </div>
    </section>
  );
}
