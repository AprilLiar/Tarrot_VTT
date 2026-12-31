import { isPopout } from '../scene/PopOut.jsx';
import { Segmented } from '../Segmented.jsx';
import { ChevronLeft, Dices, ListChecks, Network, ScrollText, Sparkles, TrendingUp, WandSparkles } from 'lucide-react';
import { SectionHeading } from '../Heading.jsx';
import { SheetSkeleton } from '../Skeleton.jsx';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { call, useApp } from '../../AppContext.jsx';
import * as D from '../../../../shared/rules-data.js';
import { NumField, RollButton, Ratio } from './fields.jsx';
import { Features, Inventory } from './SheetLists.jsx';
import { Resistances, Statuses } from './SheetDefences.jsx';
import { ActiveEffects } from '../effects/ActiveEffects.jsx';
import { effectiveDefence, effectiveMaxAp, effectiveMaxHp, effectiveMovement } from '../../../../shared/effects.js';
import { PicturesSection, PortraitSection, StageSection, TokenSection } from './SheetStage.jsx';
import { BattleRemote, SheetHeight } from './BattleRemote.jsx';
import ApCubes from './ApCubes.jsx';
import { ExperienceIcon, MovementIcon, SizeIcon } from './ParamIcons.jsx';
import { ShieldIcon, BrainIcon } from './DefenceIcons.jsx';
import { tint, skillTint } from './tints.js';
import { HelpTrack } from '../HelpDice.jsx';
import ArcanePage, { emptyDraft } from '../arcane/ArcanePage.jsx';
import { AttackPresets } from '../arcane/AttackPresets.jsx';
import { btn } from '../Dialog.jsx';
import { useT } from '../../i18n.jsx';
import { Counters } from './Counters.jsx';
import { useSheet } from './useSheet.js';
import { Relations } from './Relations.jsx';
import { Progress } from './Progress.jsx';
import { RacePicker } from './RacePicker.jsx';
import { ZodiacCrest } from './ZodiacCrest.jsx';
import { OxBar } from './OxBar.jsx';
import { BodySection } from '../body/BodySection.jsx';
import { RestBar } from './RestBar.jsx';
import { useFocusRequest } from '../../lib/searchFocus.js';
import { RailAnchor, SectionRail } from './SectionRail.jsx';
import { useIsDesktop } from '../../lib/useMedia.js';

const card = 'group-card p-3';
// A small block of the vitals: tight, so more of the sheet fits on the screen.
const tile = 'group-card px-3 py-2';
const heading = 'grim-h mb-2 text-sm uppercase tracking-wide opacity-60';

const MASTERY_GLOW = {
  magic: '0 0 22px 4px rgba(59,130,246,0.65)',
  stances: '0 0 22px 4px rgba(239,68,68,0.65)',
  manifestation: '0 0 22px 4px rgba(234,179,8,0.65)',
};

// Under a number the sheet holds: what the running Effects make of it, when that differs.
function FxHint({ now, base }) {
  const t = useT();
  if (now === base) return null;
  return (
    <div className="relative text-xs text-lime-300" data-testid="fx-hint">
      {t('With Effects: {n}', { n: now })}
    </div>
  );
}

export default function SheetPage({ characterId }) {
  const t = useT();
  const { identity } = useApp();
  const [view, setView] = useState('sheet'); // 'sheet' | 'arcane' | 'relations' | 'progress' (the last two PCs only)
  // A search result opened here picks its view.
  const focus = useFocusRequest();
  useEffect(() => {
    if (focus?.view) setView(focus.view);
  }, [focus]);
  const [draft, setDraft] = useState(emptyDraft); // the attack being drafted in the Arcane tab

  // Loading, live updates, edits and rolls (shared with the combat card, see useSheet.js).
  const { data, error, set, list, roll, helpPrompt } = useSheet(characterId);
  const wide = useIsDesktop(); // three columns

  if (error) return <p className="p-4 text-red-400">{error}</p>;
  if (!data) return <SheetSkeleton />;

  const { character, sheet } = data;
  const s = { sheet, character, set, list, roll, characterId };
  const apMax = effectiveMaxAp(sheet);
  const maxHp = effectiveMaxHp(sheet);
  const hpFill = maxHp > 0 ? Math.max(0, Math.min(1, sheet.hp.current / maxHp)) : 0;
  // What the running Effects make of the numbers the sheet holds (shown under them when they differ).
  const withFx = { physical: effectiveDefence(sheet).physical, mental: effectiveDefence(sheet).mental, movement: effectiveMovement(sheet), maxHp };
  // Parts that change column on a computer (rendered once, in the column the screen calls for).
  const masteries = (
    <>
      <RailAnchor id="masteries" />
      <Masteries s={s} />
    </>
  );
  const defences = (
    <>
      <RailAnchor id="defences" />
      <Resistances s={s} />
      <Statuses s={s} />
      <ActiveEffects s={s} />
    </>
  );

  const viewSwitch = (
    <Segmented
      className={`w-full lg:ml-auto lg:w-auto ${character.type === 'pc' ? 'lg:min-w-[29rem]' : 'lg:min-w-[16rem]'}`}
      label={t('View')}
      value={view}
      onChange={setView}
      options={[
        ['sheet', t('Sheet'), ScrollText],
        ['arcane', t('Arcane'), WandSparkles],
        ...(character.type === 'pc' ? [['relations', t('Relations'), Network], ['progress', t('Progress'), TrendingUp]] : []),
      ]}
    />
  );

  return (
    <main className="mx-auto flex w-full max-w-[2000px] flex-col gap-3 p-3 pb-24" data-testid="sheet">
      {/* The header: the way back, the large name and the Sheet | Arcane | Relations | Progress switch. */}
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-1">
        {identity.role === 'gm' && !isPopout() && (
          <Link to="/" className="-ml-1 flex min-h-10 items-center gap-0.5 rounded-lg pr-2 text-[17px] text-violet-300 active:opacity-60 lg:ml-0 lg:bg-white/10 lg:pl-2 lg:pr-3 lg:text-sm lg:text-inherit" data-testid="back-to-roster">
            <ChevronLeft className="h-6 w-6 lg:h-4 lg:w-4" strokeWidth={2.4} aria-hidden="true" />
            {t('Back to roster')}
          </Link>
        )}
        <div className="flex w-full min-w-0 flex-wrap items-baseline gap-x-2 gap-y-1 lg:w-auto">
          <h1 className="grim-title min-w-0 truncate text-[34px] leading-tight lg:text-3xl" data-testid="sheet-name">
            {character.name}
          </h1>
          <span className="shrink-0 self-center rounded-md bg-slate-700/80 px-2 py-0.5 text-xs">{character.type === 'pc' ? t('PC') : t('NPC')}</span>
          <ZodiacCrest s={s} />
        </div>
        {character.type === 'npc' && <RacePicker s={s} />}
        {wide && viewSwitch}
      </div>
      {/* On a phone or tablet the switch is a bar of its own that stays pinned under the top bar while the page scrolls; on the Sheet
          the section rail hangs from its right end, and the two make one gilded L-shaped frame (see the README, "Sheet frame"). */}
      {!wide && (
        <div className="sheet-tabs-bar sticky top-14 z-20 -mx-3 px-3 py-1.5" data-sheet-tabs data-testid="sheet-tabs-bar">
          {viewSwitch}
        </div>
      )}

      {view === 'relations' && character.type === 'pc' ? (
        <Relations pcId={s.characterId} />
      ) : view === 'progress' && character.type === 'pc' ? (
        <Progress s={s} />
      ) : view === 'arcane' ? (
        <div style={{ paddingBottom: 'calc(var(--footer-h, 6rem) + 1.5rem)' }}>
          <ArcanePage s={s} draft={draft} setDraft={setDraft} />
        </div>
      ) : (
        <>
      <SectionRail />
      {/* Three equal columns on a computer (see the README, Layout): Combat Masteries and the Resistances, Statuses and Effects sit in the
          middle there, so the columns come out about as long as each other; on a phone everything stays in one column in the usual order. */}
      <div className="sheet-sections grid gap-3 pr-12 lg:grid-cols-3 lg:items-start lg:pr-0" data-testid="sheet-columns">
        <div className="flex min-w-0 flex-col gap-3">
          <RailAnchor id="vitals" />
          <PortraitSection s={s} />
          <section className="grid grid-cols-2 gap-2" aria-label={t('Vitals')}>
            <div className={`${tile} col-span-2`}>
              <div className="text-xs opacity-70">{t('Action Points')}</div>
              <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
                <ApCubes current={sheet.ap.current} max={apMax} onChange={(n) => set('ap.current', n)} testId="ap-current" />
                {character.type === 'npc' && (
                  <label className="flex min-h-8 items-center gap-2 text-sm">
                    <input type="checkbox" data-testid="minion" checked={sheet.ap.minion} onChange={(e) => set('ap.minion', e.target.checked)} className="h-5 w-5" />
                    {t('Minion')}
                  </label>
                )}
              </div>
            </div>
            <div className={`${tile} col-span-2`} data-testid="hp-block">
              <div className="text-xs opacity-70">{t('Hit Points')}</div>
              {/* The red HP bar with the numbers over it, and the faint blue Temp HP bar beside it, half as wide. */}
              {/* HP, Rest Points and Blood Oxidization, each with a square for its button on the right (HP has none yet). */}
              <div className="mt-1 grid grid-cols-[2fr_1fr_2.25rem] gap-2">
                <div className="relative h-11 overflow-hidden rounded-lg bg-red-950/70" data-testid="hp-bar" data-fill={Math.round(hpFill * 100)}>
                  <div className="absolute inset-y-0 left-0 bg-red-600 transition-[width] duration-300" style={{ width: `${hpFill * 100}%` }} />
                  <Ratio
                    className="text-xl font-semibold"
                    left={
                      <div className="w-14">
                        <NumField label={t('Current HP')} testId="hp-current" value={sheet.hp.current} min={-99} max={9999} onCommit={(n) => set('hp.current', n)} className="text-xl" align="right" />
                      </div>
                    }
                    right={
                      <div className="w-14">
                        <NumField label={t('Max HP')} testId="hp-max" value={sheet.hp.max} min={0} max={9999} onCommit={(n) => set('hp.max', n)} className="text-xl" align="left" />
                      </div>
                    }
                  />
                  {maxHp !== sheet.hp.max && (
                    <span className="absolute bottom-0 right-1 text-[10px] text-lime-300" data-testid="fx-hint">
                      {t('With Effects: {n}', { n: maxHp })}
                    </span>
                  )}
                  {/* HP a max-HP wound pushed out: it comes back when the wound is healed (see the README, "the held-HP rule"). */}
                  {(sheet.body?.heldHp ?? 0) > 0 && (
                    <span className="absolute bottom-0 left-1 text-[10px] text-amber-300" data-testid="held-hp" data-held={sheet.body.heldHp}>
                      {t('+{n} held by wounds', { n: sheet.body.heldHp })}
                    </span>
                  )}
                </div>
                <div className="relative h-11 overflow-hidden rounded-lg bg-sky-950/40" data-testid="temp-bar" data-active={sheet.hp.temp > 0 ? 'true' : 'false'} title={t('Temp HP: takes damage before HP. It does not stack.')}>
                  {sheet.hp.temp > 0 && <div className="absolute inset-0 bg-sky-400/30" />}
                  <div className="relative flex h-full flex-col items-center justify-center leading-none">
                    <span className="text-[11px] opacity-70">{t('Temp HP')}</span>
                    <div className="w-14 text-lg font-semibold">
                      <NumField label={t('Temp HP')} testId="temp-hp" value={sheet.hp.temp} min={0} max={9999} onCommit={(n) => set('hp.temp', n)} className="text-lg" />
                    </div>
                  </div>
                </div>
                <span aria-hidden="true" />
              </div>
              <RestBar s={s} />
              <OxBar s={s} />
              <HelpTrack dice={sheet.helpDice} onAdd={(sides) => list('helpDice', 'add', { sides })} onRemove={(index) => list('helpDice', 'remove', { index })} />
            </div>
            <div className={`${tile} relative overflow-hidden`}>
              <ShieldIcon />
              <div className="relative text-xs opacity-70">{t('Physical Defence')}</div>
              <div className="relative w-16 text-2xl">
                <NumField label={t('Physical Defence')} value={sheet.defence.physical} min={0} max={99} onCommit={(n) => set('defence.physical', n)} />
              </div>
              <FxHint now={withFx.physical} base={sheet.defence.physical} />
            </div>
            <div className={`${tile} relative overflow-hidden`}>
              <BrainIcon />
              <div className="relative text-xs opacity-70">{t('Mental Defence')}</div>
              <div className="relative w-16 text-2xl">
                <NumField label={t('Mental Defence')} value={sheet.defence.mental} min={0} max={99} onCommit={(n) => set('defence.mental', n)} />
              </div>
              <FxHint now={withFx.mental} base={sheet.defence.mental} />
            </div>
            <div className={`${tile} relative overflow-hidden`}>
              <MovementIcon />
              <div className="relative text-xs opacity-70">{t('Movement (squares per AP)')}</div>
              <div className="relative w-16 text-xl">
                <NumField label={t('Movement')} testId="movement-value" value={sheet.movement} min={0} max={D.MOVEMENT_MAX} onCommit={(n) => set('movement', n)} />
              </div>
              <FxHint now={withFx.movement} base={sheet.movement} />
            </div>
            <div className={`${tile} relative overflow-hidden`}>
              <SizeIcon />
              <div className="relative text-xs opacity-70">{t('Size (token)')}</div>
              <select
                aria-label={t('Size')}
                data-testid="size-select"
                className="relative min-h-10 rounded-lg border border-white/20 bg-black/30 px-2 text-lg"
                value={sheet.size}
                onChange={(e) => set('size', Number(e.target.value))}
              >
                {Array.from({ length: D.SIZE_MAX }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}x{n}
                  </option>
                ))}
              </select>
            </div>
            <div className={`${tile} relative overflow-hidden`}>
              <ExperienceIcon />
              <div className="relative text-xs opacity-70">{t('Experience Modifier')}</div>
              <div className="relative w-16 text-xl">
                <NumField label={t('Experience Modifier')} testId="experience-value" value={sheet.experience} min={D.EXPERIENCE_MIN} max={D.EXPERIENCE_MAX} onCommit={(n) => set('experience', n)} />
              </div>
            </div>
            <SheetHeight characterId={characterId} />
          </section>
          {!wide && masteries}
          <RailAnchor id="attacks" />
          <BattleRemote s={s} onAttack={() => setView('arcane')} />
          <AttackPresets
            s={s}
            builder
            onLoad={(d) => {
              setDraft(d);
              setView('arcane');
            }}
          />
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <RailAnchor id="stats" />
          <Stats s={s} />
          {wide && masteries}
          <RailAnchor id="skills" />
          <Skills s={s} />
          {wide && defences}
        </div>

        <div className="flex min-w-0 flex-col gap-3">
          <RailAnchor id="features" />
          <Features s={s} />
          <RailAnchor id="body" />
          <BodySection s={s} />
          <RailAnchor id="inventory" />
          <Inventory s={s} />
          {!wide && defences}
          <RailAnchor id="counters" />
          <Counters s={s} />
          <RailAnchor id="appearance" />
          <StageSection s={s} />
          <PicturesSection s={s} />
          <TokenSection s={s} />
        </div>
      </div>
        </>
      )}
      {helpPrompt.dialog}
    </main>
  );
}

function Stats({ s }) {
  const t = useT();
  const { sheet, set, roll } = s;
  return (
    <section aria-label={t('Stats')}>
      <SectionHeading icon={Dices} as="h2" hint={t('On a phone, tapping opens the roll options. With a mouse, click rolls at once and right-click opens the options. Statuses apply automatically.')}>{t('Stats')}</SectionHeading>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {D.STATS.map((stat) => {
          const hasSave = D.SAVE_STATS.includes(stat);
          return (
            <div key={stat} className={`${card} flex flex-col items-center`} style={tint([stat])} data-testid={`stat-${stat}`}>
              <div className="text-xs uppercase tracking-wide opacity-70">{t(D.STAT_LABELS[stat])}</div>
              <div className="w-full text-3xl font-semibold">
                <NumField
                  label={t('{name} value', { name: { t: D.STAT_LABELS[stat] } })}
                  testId={`stat-value-${stat}`}
                  value={sheet.stats[stat]}
                  min={D.STAT_MIN}
                  max={D.STAT_MAX}
                  onCommit={(n) => set(`stats.${stat}`, n)}
                  className="text-3xl"
                />
              </div>
              <div className="flex w-full gap-1">
                <RollButton
                  label={t('Roll')}
                  title={t(D.STAT_LABELS[stat] + ' Attribute Roll')}
                  testId={`roll-attr-${stat}`}
                  className="min-h-9 w-1/2 !px-0"
                  sheet={sheet} kind="attribute" rkey={stat}
                  pure={stat === 'luck'}
                  onRoll={(o) => roll('attribute', stat, o)}
                />
                {hasSave ? (
                  <RollButton
                    label={t('Save [roll]')}
                    title={t(D.STAT_LABELS[stat] + ' Save')}
                    testId={`roll-save-${stat}`}
                    className="min-h-9 w-1/2 !px-0"
                  sheet={sheet} kind="save" rkey={stat}
                    onRoll={(o) => roll('save', stat, o)}
                  />
                ) : (
                  <div className="w-1/2" />
                )}
              </div>
              {hasSave && (
                <div className="mt-1 flex w-full items-center gap-1 text-xs opacity-80">
                  <span className="whitespace-nowrap">{t('Defence')}</span>
                  <div className="w-12">
                    <NumField
                      label={t(D.STAT_LABELS[stat] + ' Defence')}
                      testId={`xdef-${stat}`}
                      value={sheet.xDefence[stat]}
                      min={-20}
                      max={20}
                      onCommit={(n) => set(`xDefence.${stat}`, n)}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      <div className="mt-2 flex gap-2">
        {Object.entries(D.GROUP_SAVES).map(([key, g]) => (
          <RollButton
            key={key}
            label={t(g.label + ' Save')}
            testId={`roll-save-${key}`}
            className="min-h-11 flex-1 text-sm"
                  sheet={sheet} kind="save" rkey={key}
            onRoll={(o) => roll('save', key, o)}
          />
        ))}
      </div>
    </section>
  );
}

function Masteries({ s }) {
  const t = useT();
  const { sheet, set, roll } = s;
  const box = (m) => (
    <div
      key={m}
      data-testid={`mastery-${m}`}
      className="flex min-w-0 flex-col items-center gap-1 rounded-xl border border-white/10 bg-black/40 p-2"
      style={{ boxShadow: MASTERY_GLOW[m] }}
    >
      <RollButton
        label={t(D.MASTERY_LABELS[m])}
        title={t(D.MASTERY_LABELS[m] + ' (Combat Mastery Roll)')}
        testId={`roll-mastery-${m}`}
        className="min-h-10 w-full rounded-lg !px-1 text-[11px] font-semibold uppercase max-sm:[&:lang(ru)]:text-[9px] sm:text-xs sm:tracking-wide"
        sheet={sheet}
        kind="mastery"
        rkey={m}
        onRoll={(o) => roll('mastery', m, o)}
      />
      <div className="w-full text-3xl font-semibold">
        <NumField
          label={t('{name} value', { name: { t: D.MASTERY_LABELS[m] } })}
          testId={`mastery-value-${m}`}
          value={sheet.masteries[m]}
          min={D.MASTERY_MIN}
          max={D.MASTERY_MAX}
          onCommit={(n) => set(`masteries.${m}`, n)}
          className="text-3xl"
        />
      </div>
    </div>
  );
  return (
    <section aria-label={t('Combat Masteries')}>
      <SectionHeading icon={Sparkles} as="h2" hint={t('Tap a name to roll: d20 + the Mastery + your Experience Modifier.')}>{t('Combat Masteries')}</SectionHeading>
      <div className="grid grid-cols-3 gap-3 px-1 pb-2">
        {box('magic')}
        {box('stances')}
        {box('manifestation')}
      </div>
    </section>
  );
}

function Skills({ s }) {
  const t = useT();
  const { sheet, set, roll } = s;
  return (
    <section aria-label={t('Skills')}>
      <SectionHeading as="h2" icon={ListChecks}>{t('Skills')}</SectionHeading>
      <div className={`${card} divide-y divide-white/10 overflow-hidden p-0`}>
        {D.SKILLS.map((skill) => {
          const st = D.skillStat(sheet.stats, skill);
          const tier = sheet.skills[skill.key];
          return (
            <div key={skill.key} className="flex min-h-12 items-center gap-2 px-3 py-0.5" style={skillTint(skill)} data-testid={`skill-${skill.key}`}>
              <div className="min-w-0 flex-1">
                <div className="leading-tight">{t(skill.label)}</div>
                <div className="truncate text-xs opacity-60">
                  {t(st.label)} ({st.value}) {tier > 0 ? t('+ Mastery {tier}', { tier }) : tier < 0 ? t('- Mastery {tier}', { tier: -tier }) : ''}
                </div>
              </div>
              <div className="w-10 text-lg">
                <NumField
                  label={t('{name} Mastery tier', { name: { t: skill.label } })}
                  testId={`tier-${skill.key}`}
                  value={tier}
                  min={D.SKILL_TIER_MIN}
                  max={D.SKILL_TIER_MAX}
                  onCommit={(n) => set(`skills.${skill.key}`, n)}
                />
              </div>
              <RollButton
                label={t('Roll')}
                title={t(skill.label)}
                testId={`roll-skill-${skill.key}`}
                className="min-h-9 w-14 !px-0"
                  sheet={sheet} kind="skill" rkey={skill.key}
                onRoll={(o) => roll('skill', skill.key, o)}
              />
            </div>
          );
        })}
      </div>
    </section>
  );
}
