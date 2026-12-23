import { useEffect, useMemo, useRef, useState } from 'react';
import { Gem, SlidersHorizontal } from 'lucide-react';
import { SectionHeading } from '../Heading.jsx';
import { call, useApp } from '../../AppContext.jsx';
import { btn, btnDanger, btnPrimary, input } from '../Dialog.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { NumField } from '../sheet/fields.jsx';
import { SchemeView } from './SchemeView.jsx';
import { DamageIcon, ICON_KEYS } from './DamageIcon.jsx';
import { EffectEditor, enhancementToForm, enhancementValid, formToEnhancement, formToWeapon, isNum, weaponToForm, weaponValid } from './editors.jsx';
import { weaponSummary, enhancementSummary } from './summaries.js';
import { KINDS, KIND_COLORS, MAX_CIRCLES, MAX_NOTE, MAX_STONE_COUNT, MAX_STONES_IN_SCHEME, STONES, circleOf, normalizeRows, normalizeScheme, stoneInfo, stonesNeeded, validateScheme, totalCoverage } from '../../../../shared/spells.js';
import * as D from '../../../../shared/rules-data.js';
import { LockIcon, Lockable, useLocks } from './Locks.jsx';
import { BalanceMeter, RuneChain, RuneEditor, RuneRows, SpellBalance } from './Runes.jsx';
import { BACKLASH_FROM, castImbalance, extraOxidization, spellBalance } from '../../../../shared/fineTuning.js';
import { draftEther, etherLeft, etherMissing } from '../../../../shared/ether.js';
import { EtherLeft, EtherOrb, EtherStream, useEtherPour } from './Ether.jsx';
import { SpellZoom } from './SpellZoom.jsx';
import { useStoneTip } from './StoneTip.jsx';
import { useT } from '../../i18n.jsx';
import { roman } from '../../lib/roman.js';

// The Magic tab: Spell Stones, the scheme editor, the compendium of saved drafts, and finished spells.

const card = 'group-card p-3';
const heading = 'grim-h mb-2 text-sm uppercase tracking-wide opacity-60';
const label = 'flex flex-col gap-1 text-sm';
const newId = () => crypto.randomUUID().slice(0, 8);
// `circle` is the Circle the Editor is working on (the stones added go there, and its row of runes is the one typed).
export const emptyWork = () => ({ id: null, name: '', description: '', scheme: { circles: 1, stones: [], arrows: [] }, runes: [[]], circle: 1 });

// A saved draft as the Editor's work, with `circle` the Circle to work on.
export const workOf = (d, circle = 1) => ({ id: d.id, name: d.name, description: d.description, scheme: d.scheme, runes: d.runes, etherKept: d.etherKept, circle });

// The draft with one more, empty Circle (not saved until the Editor saves it).
export const withNewCircle = (d) => {
  const circles = Math.min(MAX_CIRCLES, d.scheme.circles + 1);
  return workOf({ ...d, scheme: normalizeScheme({ ...d.scheme, circles }), runes: normalizeRows(d.runes, circles) }, circles);
};

// A stone as a small round button with its ring, used in the palette and the filters. A mouse over it shows what the stone does.
function StoneChip({ sign, size = 44, ...rest }) {
  const t = useT();
  const [tip, over] = useStoneTip();
  const info = stoneInfo(sign);
  return (
    <>
      <button
        type="button"
        className="grim-stone flex shrink-0 items-center justify-center rounded-full text-2xl"
        style={{ width: size, height: size, '--kind': KIND_COLORS[info.kind] }}
        aria-label={t(info.name)}
        {...over(sign)}
        {...rest}
      >
        {info.glyph}
      </button>
      {tip}
    </>
  );
}

const SUBS = ['stones', 'editor', 'drafts', 'spells', 'learned'];

export default function Magic({ s, draft, setDraft, work, setWork }) {
  const t = useT();
  const [sub, setSub] = useState('editor');
  const names = { stones: t('Stones'), editor: t('Editor'), drafts: t('Spell Drafts'), spells: t('Created Spells'), learned: t('Learned Spells') };
  return (
    <div className="flex flex-col gap-3" data-testid="magic">
      <div className="flex gap-1" role="tablist" aria-label={t('Magic')}>
        {SUBS.map((id) => (
          <button key={id} role="tab" aria-selected={sub === id} data-testid={`magic-${id}`} className="grim-ribbon min-w-min flex-[1_1_auto] sm:flex-1" onClick={() => setSub(id)}>
            {names[id]}
          </button>
        ))}
      </div>
      {sub === 'stones' && (
        <Lockable id="stones">
          <Stones s={s} />
        </Lockable>
      )}
      {sub === 'editor' && (
        <Lockable id="combinations">
          <Editor s={s} work={work} setWork={setWork} />
        </Lockable>
      )}
      {sub === 'drafts' && (
        <Lockable id="combinations">
          <Drafts s={s} setWork={setWork} goEditor={() => setSub('editor')} goSpells={() => setSub('spells')} />
        </Lockable>
      )}
      {sub === 'spells' && <Spells s={s} draft={draft} setDraft={setDraft} learnedTab={false} />}
      {sub === 'learned' && <Spells s={s} draft={draft} setDraft={setDraft} learnedTab />}
    </div>
  );
}

// ---- Spell Stones the character owns ------------------------------------------------------------------------

function Stones({ s }) {
  const t = useT();
  return (
    <section aria-label={t('Spell Stones')}>
      <SectionHeading icon={Gem} as="h3" hint={t('How many of each Spell Stone this character has. Crafting a spell spends them; drafting does not.')}>{t('Spell Stones')}</SectionHeading>
      <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
        {KINDS.flatMap((kind) => STONES.filter((x) => x.kind === kind)).map((x) => (
          <div key={x.sign} className={`${card} flex flex-col items-center gap-1 p-2`} data-testid={`stone-${x.sign}`}>
            <StoneChip sign={x.sign} size={56} tabIndex={-1} />
            <div className="grim-name !text-base">{t(x.name)}</div>
            <div className="w-full text-lg">
              <NumField label={t('{name} stones', { name: { t: x.name } })} testId={`stone-count-${x.sign}`} value={s.sheet.stones[x.sign]} min={0} max={MAX_STONE_COUNT} onCommit={(n) => s.set(`stones.${x.sign}`, n)} />
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

// ---- The scheme editor -----------------------------------------------------------------------------------

function Editor({ s, work, setWork }) {
  const t = useT();
  const { toast } = useApp();
  const [sel, setSel] = useState(null); // the stone waiting for an arrow to another stone
  const [noteFor, setNoteFor] = useState(null); // stone whose note is edited
  const [shown, setShown] = useState(null); // stone whose note is shown
  const justClosed = useRef(false); // the click that closed a note must not open another one
  const [busy, setBusy] = useState(false);
  const [removingCircle, setRemovingCircle] = useState(false);
  const scheme = work.scheme;
  const circles = scheme.circles;
  const active = Math.min(Math.max(work.circle ?? 1, 1), circles); // the Circle being worked on
  const rows = normalizeRows(work.runes, circles);
  const check = useMemo(() => validateScheme(scheme), [scheme]);
  const setScheme = (next) => setWork({ ...work, scheme: normalizeScheme(next) });
  const have = s.sheet.stones;
  // Stone Balancing: the orb by the name opens Ether Dispersion, where holding a stone pours Ether into it and nothing else can be changed.
  const { has, gm } = useLocks();
  const etherLock = has('ether');
  const ethered = !etherLock || gm;
  const [dispersing, setDispersing] = useState(false);
  const pour = dispersing && ethered;
  const { live, begin, step, end, left } = useEtherPour(scheme, setScheme);
  const free = etherLeft(scheme, active);
  const ether = draftEther(work);
  const onPour = (id) => {
    // Another Circle's stone: its Circle becomes the one worked on (the orb shows it).
    const circle = circleOf(scheme.stones.find((x) => x.id === id));
    if (circle !== active) setWork({ ...work, circle });
    begin(id);
  };
  const toggleDispersing = () => {
    end();
    setSel(null);
    setShown(null);
    setDispersing(!pour);
  };

  const addStone = (sign) => {
    if (scheme.stones.filter((x) => circleOf(x) === active).length >= MAX_STONES_IN_SCHEME) return toast(t('A Circle can have at most {n} stones.', { n: MAX_STONES_IN_SCHEME }));
    setScheme({ ...scheme, stones: [...scheme.stones, { id: newId(), sign, note: '', circle: active }] });
  };

  // A new Circle goes under the others; its special Base is the Release of the Circle above it. Removing the last one takes its stones and runes.
  const addCircle = () => setWork({ ...work, scheme: normalizeScheme({ ...scheme, circles: circles + 1 }), runes: [...rows, []], circle: circles + 1 });
  const removeCircle = () => {
    setWork({ ...work, scheme: normalizeScheme({ ...scheme, circles: circles - 1, stones: scheme.stones.filter((x) => circleOf(x) < circles) }), runes: rows.slice(0, -1), circle: Math.min(active, circles - 1) });
    setSel(null);
    setShown(null);
  };

  // A shown note closes on any click on anything.
  useEffect(() => {
    if (shown == null) return undefined;
    const close = () => {
      justClosed.current = true;
      setShown(null);
      setTimeout(() => {
        justClosed.current = false;
      }, 0);
    };
    document.addEventListener('click', close, true);
    return () => document.removeEventListener('click', close, true);
  }, [shown]);

  function onStone(id) {
    const st = scheme.stones.find((x) => x.id === id);
    setShown(st?.note.trim() && !justClosed.current ? id : null);
    if (sel == null) return setSel(id);
    if (sel === id) return setSel(null);
    const exists = scheme.arrows.some((a) => a.from === sel && a.to === id);
    setScheme({ ...scheme, arrows: exists ? scheme.arrows.filter((a) => !(a.from === sel && a.to === id)) : [...scheme.arrows, { from: sel, to: id }] });
    setSel(null);
  }

  function removeStone(id) {
    setScheme({ ...scheme, stones: scheme.stones.filter((x) => x.id !== id), arrows: scheme.arrows.filter((a) => a.from !== id && a.to !== id) });
    setSel(null);
    setShown(null);
  }

  async function save() {
    setBusy(true);
    const payload = { name: work.name.trim(), description: work.description, scheme, runes: rows };
    const r = await call('sheet:list', { characterId: s.characterId, list: 'spellDrafts', action: work.id ? 'update' : 'add', id: work.id, draft: payload });
    setBusy(false);
    if (!r.ok) return toast(r.error);
    if (!work.id) setWork({ ...work, id: r.sheet.spellDrafts[r.sheet.spellDrafts.length - 1].id });
    toast(check.ok ? t('Saved to Spell Drafts.') : t('Saved to Spell Drafts, marked Illegal.'));
  }

  const palette = KINDS.flatMap((kind) => STONES.filter((x) => x.kind === kind));
  const selStone = scheme.stones.find((x) => x.id === sel);

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)] lg:items-start">
      <div className="flex flex-col gap-3 lg:col-start-2 lg:row-start-1">
      <div className="flex items-center gap-3">
        {ethered && (
          <span className="relative shrink-0">
            <EtherOrb level={() => left(active)} committed={free} open={pour} live={live} onClick={toggleDispersing} />
            {etherLock && (
              <span className="absolute right-0 top-0 rounded bg-black/70 p-1 text-amber-300" title={t('Locked for the players')} data-testid="ether-lock">
                <LockIcon />
              </span>
            )}
          </span>
        )}
        <div className="flex min-w-0 flex-1 items-end gap-3">
        <label className={`${label} min-w-0 flex-1`}>
          {t('Name')}
          <input className={input} data-testid="spell-name" value={work.name} maxLength={D.NAME_MAX} onChange={(e) => setWork({ ...work, name: e.target.value })} />
        </label>
        <button className={btn} data-testid="spell-new" disabled={busy} onClick={() => { end(); setWork(emptyWork()); setSel(null); }}>
          {t('New spell')}
        </button>
        </div>
      </div>
      <label className={label}>
        {t('Description')}
        <textarea className={`${input} min-h-16`} data-testid="spell-description" value={work.description} maxLength={D.TEXT_MAX} onChange={(e) => setWork({ ...work, description: e.target.value })} />
      </label>
      </div>

      <div className="flex flex-col gap-3 lg:col-start-1 lg:row-span-3 lg:row-start-1">
      <div className="flex flex-wrap items-center gap-1" role="tablist" aria-label={t('Circles')} data-testid="circle-bar">
        {Array.from({ length: circles }, (_, i) => (
          <button key={i} role="tab" aria-selected={active === i + 1} data-testid={`circle-tab-${i + 1}`} className={`${btn} grim-btn min-h-10 px-3 font-[var(--caps)] text-base font-bold ${active === i + 1 ? 'grim-chosen' : ''}`} onClick={() => setWork({ ...work, circle: i + 1 })}>
            {t('Circle {n}', { n: i + 1 })}
          </button>
        ))}
        <button className={`${btn} grim-btn min-h-10 px-3`} data-testid="circle-add" disabled={pour || circles >= MAX_CIRCLES} onClick={addCircle}>
          {t('Add Circle')}
        </button>
        {circles > 1 && (
          <button className={`${btnDanger} min-h-10 px-3`} data-testid="circle-remove" disabled={pour} onClick={() => setRemovingCircle(true)}>
            {t('Remove last Circle')}
          </button>
        )}
      </div>
      {circles > 1 && <p className="text-xs opacity-60" data-testid="circle-hint">{t('Stones you add go to Circle {n}. The Release of a Circle is the special Base of the Circle below it (it has a faded glow).', { n: active })}</p>}
      <div className="flex gap-2">
        <div
          className="min-w-0 flex-1"
          data-testid="scheme-table"
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            const sign = e.dataTransfer.getData('text/plain');
            if (!pour && stoneInfo(sign)) addStone(sign);
          }}
        >
          <SchemeView scheme={scheme} selected={sel} noteOpen={shown} activeCircle={active} wide={ethered} pour={pour} live={live} onPour={onPour} onStep={step} onStone={onStone} onStoneTwice={(id) => setNoteFor(id)} />
        </div>
        <div className={`flex w-16 shrink-0 flex-col items-center gap-1 ${pour ? 'pointer-events-none opacity-30' : ''}`} inert={pour} data-testid="stone-palette" aria-label={t('Spell Stones')}>
          {palette.map((x) => (
            <div key={x.sign} className="flex flex-col items-center">
              <StoneChip sign={x.sign} size={44} data-testid={`palette-${x.sign}`} aria-label={t('Add {name}', { name: { t: x.name } })} draggable onDragStart={(e) => e.dataTransfer.setData('text/plain', x.sign)} onClick={() => addStone(x.sign)} />
              {have[x.sign] > 0 && <span className="text-xs opacity-70">x{have[x.sign]}</span>}
            </div>
          ))}
        </div>
      </div>
      {/* While pouring, what is left stays in sight (the orb can be off the screen on a phone), above the footer. */}
      {pour && (
        <div className="sticky z-10 flex items-center gap-3 rounded-lg border border-[var(--orn-soft)] bg-[#1c1428]/95 px-3 py-2 text-sm" style={{ bottom: 'calc(var(--footer-h, 0px) + 0.5rem)' }} data-testid="ether-bar">
          <span className="min-w-0 flex-1">
            <span className="font-semibold text-[#e6ccff]">{circles > 1 && `${t('Circle {n}', { n: active })}: `}<EtherLeft left={left} circle={active} committed={free} /></span>
            <span className="block text-xs opacity-70">{t('Hold a stone to pour Ether into it. The arrows change it by 1%.')}</span>
          </span>
          <button className={`${btn} grim-btn-main`} data-testid="ether-done" onClick={toggleDispersing}>
            {t('Done')}
          </button>
        </div>
      )}
      {ethered && <EtherStream live={live} left={left} />}
      <p className={`text-xs opacity-50 ${pour ? 'hidden' : ''}`}>{t('Tap a stone on the right to add it. Tap a stone in the table, then another one, to draw an arrow between them (again to remove it). Tap a stone twice to write a note.')}</p>

      {selStone && (
        <div className={`${card} flex flex-wrap items-center gap-2`} data-testid="scheme-actions">
          <span className="text-sm">{t('{name} selected', { name: { t: stoneInfo(selStone.sign).name } })}</span>
          <button className={btn} data-testid="scheme-note-edit" onClick={() => setNoteFor(selStone.id)}>
            {t('Note')}
          </button>
          <button className={btnDanger} data-testid="scheme-remove-stone" onClick={() => removeStone(selStone.id)}>
            {t('Remove stone')}
          </button>
          <button className={btn} onClick={() => setSel(null)}>
            {t('Cancel')}
          </button>
        </div>
      )}

      </div>

      <div className="flex flex-col gap-3 lg:col-start-2 lg:row-start-2">
      <div className={card} data-testid="scheme-status" data-legal={check.ok ? 'true' : 'false'}>
        {check.ok ? (
          <span className="text-green-400">{t('Legal scheme')}</span>
        ) : (
          <>
            <div className="text-red-400">{t('Illegal')}</div>
            <ul className="mt-1 list-disc pl-5 text-sm opacity-80">
              {check.errors.map((e, i) => (
                <li key={i}>{t(e.key, e.params)}</li>
              ))}
            </ul>
          </>
        )}
        {/* (While pouring, the bar says what is left, as it changes.) */}
        {ethered && !pour && (
          <div className="mt-1 text-sm" data-testid="ether-status">
            {etherMissing(scheme) ? (
              Array.from({ length: circles }, (_, i) => etherLeft(scheme, i + 1)).map((n, i) => n > 0 && <p key={i} className="text-amber-200">{circles > 1 ? t('Circle {n}: {left}% of its Ether is still in the orb.', { n: i + 1, left: n }) : t('{left}% of the Ether is still in the orb.', { left: n })}</p>)
            ) : (
              <p className="text-green-400">{t('All Ether is placed.')}</p>
            )}
            {etherLock && <p className="text-xs opacity-60">{t('Stone Balancing is locked for the players: a spell can be crafted without it.')}</p>}
          </div>
        )}
      </div>

      <Lockable id="fine_tuning">
      <section aria-label={t('Spell Fine Tuning')} className={card}>
        <SectionHeading icon={SlidersHorizontal} as="h3" hint={circles > 1 ? t('One row of runes for each Circle. Tap a row to type its runes, one after another, left to right.') : t('Type the runes of the spell one after another, left to right.')}>{t('Spell Fine Tuning')}</SectionHeading>
        {circles > 1 && (
          <div className="mb-2 flex flex-col gap-1" data-testid="rune-rows">
            {rows.map((row, i) => (
              <button key={i} type="button" data-testid="rune-row" data-circle={i + 1} aria-pressed={active === i + 1} className={`flex items-center gap-2 rounded-xl bg-black/30 px-2 py-1 text-left ${active === i + 1 ? 'ring-2 ring-violet-400' : ''}`} onClick={() => setWork({ ...work, circle: i + 1 })}>
                <span className="w-16 shrink-0 text-xs opacity-60">{t('Circle {n}', { n: i + 1 })}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  {row.length ? <RuneChain runes={row} size={28} testId="rune-row-chain" sentence={false} /> : <span className="text-xs opacity-40">{t('No runes yet.')}</span>}
                  <BalanceMeter row={row} ether={ether[i]} compact />
                </span>
              </button>
            ))}
          </div>
        )}
        {circles > 1 && <p className="mb-1 text-xs">{t('Typing the runes of Circle {n}', { n: active })}</p>}
        <RuneEditor key={active} ether={ether[active - 1]} runes={rows[active - 1]} onChange={(next) => setWork({ ...work, runes: rows.map((r, i) => (i === active - 1 ? next : r)) })} />
        <div className="mt-3 border-t border-white/10 pt-2">
          <SpellBalance rows={rows} ether={ether} />
        </div>
      </section>
      </Lockable>

      <button className={`${btn} grim-btn-main disabled:opacity-50`} data-testid="spell-save" disabled={busy || !work.name.trim()} onClick={save}>
        {work.id ? t('Save changes') : t('Save to Spell Drafts')}
      </button>
      {!check.ok && <p className="text-xs opacity-60">{t('An illegal scheme is still saved as a draft, marked Illegal, but it cannot be crafted.')}</p>}
      </div>

      {removingCircle && (
        <FormDialog title={t('Remove Circle {n}', { n: circles })} submitLabel={t('Remove')} danger onClose={() => setRemovingCircle(false)} run={async () => { removeCircle(); return { ok: true }; }}>
          <p className="text-sm">{t('Remove Circle {n}? Its stones and its row of runes are deleted (until you save, nothing changes in the saved draft).', { n: circles })}</p>
        </FormDialog>
      )}
      {noteFor && <NoteDialog stone={scheme.stones.find((x) => x.id === noteFor)} onClose={() => setNoteFor(null)} onSave={(note) => { setScheme({ ...scheme, stones: scheme.stones.map((x) => (x.id === noteFor ? { ...x, note } : x)) }); setShown(note.trim() ? noteFor : null); }} />}
    </div>
  );
}

function NoteDialog({ stone, onClose, onSave }) {
  const t = useT();
  const [text, setText] = useState(stone?.note ?? '');
  if (!stone) return null;
  return (
    <FormDialog title={t('Note on {name}', { name: { t: stoneInfo(stone.sign).name } })} submitLabel={t('Save')} onClose={onClose} run={async () => { onSave(text.slice(0, MAX_NOTE)); return { ok: true }; }}>
      <textarea className={`${input} min-h-24`} data-testid="stone-note-text" aria-label={t('Note')} autoFocus value={text} maxLength={MAX_NOTE} onChange={(e) => setText(e.target.value)} />
    </FormDialog>
  );
}

// ---- Compendium of saved drafts --------------------------------------------------------------------------

function Drafts({ s, setWork, goEditor, goSpells }) {
  const t = useT();
  const { toast } = useApp();
  const [query, setQuery] = useState('');
  const [signs, setSigns] = useState([]);
  const [craft, setCraft] = useState(null);
  const [remove, setRemove] = useState(null);
  const [zoom, setZoom] = useState(null); // the draft shown large
  // A stone with a note can be tapped right on the draft's card to read the note; any click closes it again.
  const [shown, setShown] = useState(null); // { draft, stone }
  const justClosed = useRef(false);
  useEffect(() => {
    if (shown == null) return undefined;
    const close = () => {
      justClosed.current = true;
      setShown(null);
      setTimeout(() => {
        justClosed.current = false;
      }, 0);
    };
    document.addEventListener('click', close, true);
    return () => document.removeEventListener('click', close, true);
  }, [shown]);
  const q = query.trim().toLowerCase();
  const list = s.sheet.spellDrafts.filter((d) => {
    if (signs.some((sign) => !d.scheme.stones.some((x) => x.sign === sign))) return false;
    return !q || d.name.toLowerCase().includes(q) || d.description.toLowerCase().includes(q);
  });
  const toggle = (sign) => setSigns(signs.includes(sign) ? signs.filter((x) => x !== sign) : [...signs, sign]);

  async function doCraft(d) {
    const r = await call('spell:craft', { characterId: s.characterId, draftId: d.id });
    if (!r.ok) return r;
    toast(t('Crafted {name}.', { name: d.name }));
    goSpells();
    return r;
  }

  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-3">
      <input className={`${input} col-span-full`} type="search" data-testid="draft-search" aria-label={t('Search')} placeholder={t('Search names and descriptions')} value={query} onChange={(e) => setQuery(e.target.value)} />
      <div className="col-span-full flex flex-wrap gap-2" aria-label={t('Stones used')}>
        {STONES.map((x) => (
          <StoneChip key={x.sign} sign={x.sign} size={38} data-testid={`filter-${x.sign}`} aria-pressed={signs.includes(x.sign)} style={{ width: 38, height: 38, border: `3px solid ${KIND_COLORS[x.kind]}`, opacity: signs.length && !signs.includes(x.sign) ? 0.45 : 1, outline: signs.includes(x.sign) ? '2px solid #fff' : 'none' }} onClick={() => toggle(x.sign)} />
        ))}
      </div>
      {list.length === 0 && <p className="col-span-full text-sm opacity-60">{s.sheet.spellDrafts.length ? t('No draft matches.') : t('No drafts yet.')}</p>}
      {list.map((d) => {
        const ok = validateScheme(d.scheme).ok;
        return (
          <div key={d.id} className={`${card} grim-scroll`} data-testid="draft" data-name={d.name}>
            {/* A wax seal with the number of Circles. */}
            <span className="grim-seal-wax" aria-hidden="true">{roman(d.scheme.circles)}</span>
            <div className="flex items-baseline gap-2 pr-10">
              <span className="grim-name min-w-0 flex-1 truncate">{d.name}</span>
              {d.scheme.circles > 1 && (
                <span className="rounded bg-white/10 px-1.5 text-xs" data-testid="draft-circles" data-circles={d.scheme.circles}>
                  {t('Circle {n}', { n: d.scheme.circles })}
                </span>
              )}
              {!ok && (
                <span className="text-sm font-semibold text-red-400" data-testid="draft-illegal">
                  {t('Illegal')}
                </span>
              )}
            </div>
            {d.description && <p className="whitespace-pre-wrap text-sm opacity-70">{d.description}</p>}
            <div className="group relative">
              <SchemeView scheme={d.scheme} mini noteOpen={shown?.draft === d.id ? shown.stone : null} onStone={(id) => setShown(justClosed.current ? null : { draft: d.id, stone: id })} />
              {/* A half-transparent magnifying glass with a plus, half as big as the picture is tall: it opens the spell large. With a mouse it
                  fades in (100 ms) only while the pointer is over the picture; a touch screen has no hover, so there it stays shown. */}
              <button type="button" className="absolute left-1/2 top-20 flex h-20 w-20 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/30 text-white opacity-0 transition-opacity duration-100 group-hover:opacity-50 hover:opacity-90 focus-visible:opacity-50 active:opacity-90 [@media(hover:none)]:opacity-50" data-testid="draft-zoom" aria-label={t('Show the spell large')} title={t('Show the spell large')} onClick={() => setZoom(d)}>
                <svg viewBox="0 0 48 48" width="56" height="56" fill="none" stroke="currentColor" strokeWidth="4" strokeLinecap="round" aria-hidden="true">
                  <circle cx="20" cy="20" r="13" />
                  <path d="M30 30l13 13" />
                  <path d="M20 14v12M14 20h12" />
                </svg>
              </button>
            </div>
            <RuneRows rows={normalizeRows(d.runes, d.scheme.circles)} size={28} testId="draft-runes" />
            <SpellBalance rows={normalizeRows(d.runes, d.scheme.circles)} ether={draftEther(d)} testId="draft-balance" />
            <div className="mt-2 flex flex-wrap gap-2">
              <button className={`${btn} grim-btn`} data-testid="draft-edit" onClick={() => { setWork(workOf(d)); goEditor(); }}>
                {t('Edit')}
              </button>
              <button className={`${btn} grim-btn-main`} data-testid="draft-craft" onClick={() => setCraft(d)}>
                {t('Craft')}
              </button>
              <button className={btnDanger} onClick={() => setRemove(d)}>
                {t('Delete')}
              </button>
            </div>
          </div>
        );
      })}
      {zoom && (
        <SpellZoom
          draft={s.sheet.spellDrafts.find((x) => x.id === zoom.id) ?? zoom}
          onClose={() => setZoom(null)}
          onEdit={(d) => { setWork(workOf(d)); setZoom(null); goEditor(); }}
          onAddCircle={(d) => { setWork(withNewCircle(d)); setZoom(null); goEditor(); }}
        />
      )}
      {craft && <CraftDialog s={s} draft={craft} onClose={() => setCraft(null)} onCraft={() => doCraft(craft)} />}
      {remove && (
        <FormDialog title={t('Delete draft')} submitLabel={t('Delete')} danger onClose={() => setRemove(null)} run={() => s.list('spellDrafts', 'remove', { id: remove.id })}>
          <p className="text-sm">{t('Delete {name}? This cannot be undone.', { name: remove.name })}</p>
        </FormDialog>
      )}
    </div>
  );
}

function CraftDialog({ s, draft, onClose, onCraft }) {
  const t = useT();
  const need = stonesNeeded(draft.scheme);
  const legal = validateScheme(draft.scheme).ok;
  const tuned = spellBalance(normalizeRows(draft.runes, draft.scheme.circles)).ok;
  const { has } = useLocks();
  const missing = has('ether') ? null : etherMissing(draft.scheme); // Ether still in an orb
  const enough = Object.entries(need).every(([sign, n]) => s.sheet.stones[sign] >= n);
  const notes = draft.scheme.stones.filter((x) => x.note.trim());
  return (
    <FormDialog title={t('Craft {name}', { name: draft.name })} submitLabel={t('Craft')} onClose={onClose} canSubmit={legal && enough && tuned && !missing} run={onCraft}>
      {!legal && <p className="text-sm text-red-400">{t('This scheme is illegal, so it cannot be crafted.')}</p>}
      {missing && <p className="text-sm font-medium text-red-400" data-testid="craft-ether">{t('Circle {n} cannot be crafted: {left}% of its Ether is still in the orb.', { n: missing.circle, left: missing.left })}</p>}
      <SpellBalance rows={normalizeRows(draft.runes, draft.scheme.circles)} ether={draftEther(draft)} testId="craft-balance" />
      <ul className="flex flex-col gap-1 text-sm" data-testid="craft-needs">
        {Object.entries(need).map(([sign, n]) => (
          <li key={sign} className={s.sheet.stones[sign] >= n ? '' : 'text-red-400'} data-testid="craft-need" data-sign={sign}>
            {t('{name}: needs {need}, you have {have}', { name: { t: stoneInfo(sign).name }, need: n, have: s.sheet.stones[sign] })}
          </li>
        ))}
      </ul>
      {notes.length > 0 && (
        <div className="flex flex-col gap-1 text-sm">
          {t('Notes')}
          {notes.map((x) => (
            <div key={x.id} className="rounded-lg bg-white/5 p-2">
              <span className="font-medium">{t(stoneInfo(x.sign).name)}:</span> {x.note}
            </div>
          ))}
        </div>
      )}
      <p className="text-xs opacity-60">
        {draft.scheme.circles > 1
          ? t('Crafting spends these stones of all {n} Circles at once and makes a Magic roll for each Circle, in order, in the chat (only for the GM to see how skilled you are).', { n: draft.scheme.circles })
          : t('Crafting spends these stones and makes a Magic roll in the chat (only for the GM to see how skilled you are).')}
      </p>
    </FormDialog>
  );
}

// ---- Finished spells ------------------------------------------------------------------------------------------

// Created Spells (`learnedTab` false: the spells that are objects, each also an Inventory item) or Learned Spells (tattooed, used at will).
function Spells({ s, draft, setDraft, learnedTab }) {
  const t = useT();
  const { identity } = useApp();
  const gm = identity.role === 'gm';
  const [dialog, setDialog] = useState(null); // { spell } to edit, { spell: null } to grant
  const [remove, setRemove] = useState(null);
  const [learning, setLearning] = useState(null);
  const chosenWeapon = draft.weapon;
  const shown = s.sheet.spells.filter((sp) => !!sp.learned === learnedTab);
  const coverage = totalCoverage(s.sheet.spells);
  const mine = (sp) => sp.authorId === s.characterId || sp.authorSelf === true;
  return (
    <div className="grid grid-cols-[minmax(0,1fr)] gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {learnedTab && (
        <p className="col-span-full text-sm" data-testid="coverage-total" data-coverage={coverage}>
          {t('Spell tattoos cover {n}% of the body (at most 100%).', { n: coverage })}
        </p>
      )}
      {shown.length === 0 && <p className="col-span-full text-sm opacity-60">{learnedTab ? t('No Learned Spells. The maker of a spell can learn it at full uses, from Created Spells.') : t('No spells yet. Craft one from a draft.')}</p>}
      {shown.map((sp) => {
        const isWeapon = sp.effect.kind === 'weapon';
        const enhId = `spell:${sp.id}`;
        return (
          <div key={sp.id} className={`${card} grim-scroll ${sp.destroyed ? 'opacity-50' : ''} ${chosenWeapon === `spell:${sp.id}` || (draft.counts[enhId] ?? 0) > 0 ? 'grim-chosen' : ''}`} data-testid="spell" data-search-id={`spell:${sp.id}`} data-name={sp.name} data-destroyed={sp.destroyed ? 'true' : 'false'}>
            <span className="grim-seal-wax" aria-hidden="true">{roman(sp.circles)}</span>
            <div className="flex items-center gap-2 pr-10">
              <DamageIcon kind={sp.icon} size={30} />
              <div className="min-w-0 flex-1">
                <div className="truncate">
                  <span className="grim-name">{sp.name}</span>{' '}
                  {sp.circles > 1 && (
                    <span className="rounded bg-white/10 px-1.5 text-xs" data-testid="spell-circles" data-circles={sp.circles}>
                      {t('Circle {n}', { n: sp.circles })}
                    </span>
                  )}{' '}
                  {sp.learned && (
                    <span className="rounded bg-red-900/60 px-1.5 text-xs" data-testid="spell-coverage" data-coverage={sp.coverage}>
                      {t('Coverage {n}%', { n: sp.coverage })}
                    </span>
                  )}
                </div>
                <div className="text-xs opacity-70">
                  {sp.learned
                    ? t('At will; Blood Oxidization +{n} per cast', { n: sp.circles + extraOxidization(castImbalance(sp)) })
                    : `${sp.destroyed ? t('Destroyed') : t('Uses {cur}/{max}', { cur: sp.uses.current, max: sp.uses.max })} | ${t('Stabilization {n}', { n: sp.stabilization })}`}
                  {castImbalance(sp) > 0 && (
                    <span data-testid="spell-imbalance" className={castImbalance(sp) >= BACKLASH_FROM ? 'text-red-300' : ''}>
                      {' | '}
                      {t('Imbalance {n}', { n: castImbalance(sp) })}
                    </span>
                  )}
                </div>
                <div className="text-xs italic text-sky-300/80" data-testid="spell-signature">
                  {sp.authorName ? t('Made by {name}', { name: sp.authorName }) : t('Unknown author')}
                  {gm && sp.authorHidden && <span className="not-italic opacity-70"> ({t('hidden from players')})</span>}
                </div>
              </div>
            </div>
            {sp.description && <p className="mt-1 whitespace-pre-wrap text-sm opacity-70">{sp.description}</p>}
            {sp.runes.some((row) => row.length > 0) && (
              <div className="mt-2 rounded-xl bg-black/30 px-2" data-testid="spell-runes">
                <RuneRows rows={normalizeRows(sp.runes, sp.circles ?? 1)} size={44} />
              </div>
            )}
            <p className="mt-1 text-xs opacity-70">{isWeapon ? `${t('Weapon')}: ${weaponSummary(sp.effect.weapon, t)}` : `${t('Enhancement')}: ${enhancementSummary(sp.effect.enhancement, s.sheet.items, t)}`}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {!sp.destroyed &&
                (isWeapon ? (
                  <button className={`${btn} ${chosenWeapon === `spell:${sp.id}` ? 'grim-btn-main' : 'grim-btn'}`} data-testid="spell-use" aria-pressed={chosenWeapon === `spell:${sp.id}`} onClick={() => setDraft({ ...draft, weapon: `spell:${sp.id}` })}>
                    {chosenWeapon === `spell:${sp.id}` ? t('Chosen as weapon') : t('Use as weapon')}
                  </button>
                ) : (
                  <button className={`${btn} ${(draft.counts[enhId] ?? 0) > 0 ? 'grim-btn-main' : 'grim-btn'}`} data-testid="spell-use" aria-pressed={(draft.counts[enhId] ?? 0) > 0} onClick={() => setDraft({ ...draft, counts: { ...draft.counts, [enhId]: (draft.counts[enhId] ?? 0) > 0 ? 0 : 1 } })}>
                    {(draft.counts[enhId] ?? 0) > 0 ? t('Chosen') : t('Add to attack')}
                  </button>
                ))}
              {!sp.learned && mine(sp) && (
                <button
                  className={btn}
                  data-testid="spell-learn"
                  disabled={sp.destroyed || sp.uses.current < sp.uses.max}
                  title={sp.uses.current < sp.uses.max ? t('A spell can only be learned at full uses.') : undefined}
                  onClick={() => setLearning(sp)}
                >
                  {t('Learn')}
                </button>
              )}
              {(!sp.destroyed || gm) && (
                <button className={btn} data-testid="spell-edit" onClick={() => setDialog({ spell: sp })}>
                  {t('Edit')}
                </button>
              )}
              {(!sp.learned || gm) && (
                <button className={btnDanger} data-testid="spell-delete" onClick={() => setRemove(sp)}>
                  {t('Delete')}
                </button>
              )}
            </div>
          </div>
        );
      })}
      {gm && !learnedTab && (
        <button className={`${btn} col-span-full`} data-testid="spell-grant" onClick={() => setDialog({ spell: null })}>
          {t('Grant a spell')}
        </button>
      )}
      {learning && (
        <FormDialog title={t('Learn {name}', { name: learning.name })} submitLabel={t('Learn')} onClose={() => setLearning(null)} run={() => call('spell:learn', { characterId: s.characterId, id: learning.id })}>
          <p className="text-sm" data-testid="learn-text">
            {t('The spell is used up and tattooed on you: from now on it is cast at will, and every cast adds {n} Blood Oxidization. The tattoo covers about {c}% of the body (give or take 1 to 5%); all tattoos together may cover at most 100%.', { n: learning.circles, c: learning.circles * 10 })}
          </p>
        </FormDialog>
      )}
      {dialog && <SpellDialog s={s} spell={dialog.spell} gm={gm} onClose={() => setDialog(null)} />}
      {remove && (
        <FormDialog title={t('Delete spell')} submitLabel={t('Delete')} danger onClose={() => setRemove(null)} run={() => call('spell:remove', { characterId: s.characterId, id: remove.id })}>
          <p className="text-sm">{t('Delete {name}? This cannot be undone.', { name: remove.name })}</p>
        </FormDialog>
      )}
    </div>
  );
}

function SpellDialog({ s, spell, gm, onClose }) {
  const t = useT();
  const items = s.sheet.items;
  const [name, setName] = useState(spell?.name ?? '');
  const [description, setDescription] = useState(spell?.description ?? '');
  const [icon, setIcon] = useState(spell?.icon ?? 'fire');
  const [kind, setKind] = useState(spell?.effect.kind ?? 'weapon');
  const [weapon, setWeapon] = useState(() => weaponToForm(spell?.effect.weapon ?? { base: 1, kind: 'fire', defence: 'physical', ap: 1, range: null, statuses: [], dice: [], unique: [] }));
  const [enh, setEnh] = useState(() => enhancementToForm(spell?.effect.kind === 'enhancement' ? spell.effect.enhancement : null, items));
  const [hidden, setHidden] = useState(spell?.authorHidden ?? false);
  const learned = !!spell?.learned;
  const [max, setMax] = useState(String(spell?.uses.max ?? 1));
  const [cur, setCur] = useState(String(spell?.uses.current ?? 1));
  const [stab, setStab] = useState(String(spell?.stabilization ?? 10));
  // The Fine Tuning of a granted spell is the GM's to type (one row per Circle, a Spell Stone in each); a crafted spell's follows its draft.
  const tuning = gm && !spell?.draftId;
  const [circles, setCircles] = useState(spell?.circles ?? 1);
  const [rows, setRows] = useState(() => normalizeRows(spell?.runes ?? [[]], spell?.circles ?? 1));
  const [active, setActive] = useState(1);
  const setCircleCount = (n) => {
    setCircles(n);
    setRows(normalizeRows(rows, n));
    setActive(Math.min(active, n));
  };
  const tuned = !tuning || spellBalance(rows).ok;
  const valid = tuned && name.trim() && (kind === 'weapon' ? weaponValid(weapon) : enhancementValid({ ...enh, name: name.trim() })) && (!gm || (isNum(max, 1, D.ITEM_USES_MAX) && isNum(cur, 0, D.ITEM_USES_MAX) && isNum(stab, 0, 999)));

  function run() {
    const effect = kind === 'weapon' ? { kind, weapon: formToWeapon(weapon) } : { kind, enhancement: formToEnhancement({ ...enh, name: name.trim() }) };
    const base = { name: name.trim(), description, icon, effect };
    const extra = gm ? { authorHidden: hidden, ...(learned ? {} : { uses: { max: Number(max), current: Math.min(Number(cur), Number(max)) }, stabilization: Number(stab) }), ...(tuning ? { runes: rows } : {}) } : {};
    return spell ? call('spell:update', { characterId: s.characterId, id: spell.id, patch: { ...base, ...extra } }) : call('spell:grant', { characterId: s.characterId, spell: { ...base, ...extra, circles } });
  }

  return (
    <FormDialog title={spell ? t('Edit spell') : t('Grant a spell')} submitLabel={spell ? t('Save') : t('Grant')} onClose={onClose} canSubmit={!!valid} run={run}>
      <label className={label}>
        {t('Name')}
        <input className={input} data-testid="spell-edit-name" value={name} maxLength={D.NAME_MAX} autoFocus onChange={(e) => setName(e.target.value)} />
      </label>
      <label className={label}>
        {t('Description')}
        <textarea className={`${input} min-h-16`} value={description} maxLength={D.TEXT_MAX} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <div className="flex flex-col gap-1 text-sm">
        {t('Icon')}
        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label={t('Icon')}>
          {ICON_KEYS.map((k) => (
            <button type="button" key={k} role="radio" aria-checked={icon === k} data-testid={`icon-${k}`} title={t(k.charAt(0).toUpperCase() + k.slice(1))} className={`rounded-lg p-1.5 ${icon === k ? 'bg-white/25 ring-2 ring-white' : 'bg-white/10'}`} onClick={() => setIcon(k)}>
              <DamageIcon kind={k} size={26} />
            </button>
          ))}
        </div>
      </div>
      <EffectEditor kind={kind} setKind={setKind} weapon={weapon} setWeapon={setWeapon} enh={enh} setEnh={setEnh} items={items} />
      {gm && (
        <div className="flex flex-col gap-2 rounded-lg border border-white/10 p-2">
          <div className="text-xs uppercase tracking-wide opacity-60">{t('Set by the GM')}</div>
          <label className="flex min-h-10 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="spell-hide-author" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
            {t('Hide who made it from the players')}
          </label>
          {!learned && (
            <div className="grid grid-cols-2 gap-2">
              <label className={label}>
                {t('Uses left')}
                <input className={input} aria-label={t('Uses left')} value={cur} onChange={(e) => setCur(e.target.value)} />
              </label>
              <label className={label}>
                {t('Max uses')}
                <input className={input} aria-label={t('Max uses')} value={max} onChange={(e) => setMax(e.target.value)} />
              </label>
            </div>
          )}
          {!learned && (
            <label className={label}>
              {t('Stabilization')}
              <input className={input} aria-label={t('Stabilization')} value={stab} onChange={(e) => setStab(e.target.value)} />
            </label>
          )}
        </div>
      )}
      {tuning && (
        <div className="flex flex-col gap-2 rounded-lg border border-white/10 p-2" data-testid="grant-tuning">
          <div className="text-xs uppercase tracking-wide opacity-60">{t('Spell Fine Tuning')}</div>
          {!spell && (
            <label className="flex items-center gap-2 text-sm">
              {t('Circles')}
              <select className="min-h-10 rounded-lg border border-white/20 bg-black/30 px-2" data-testid="grant-circles" value={circles} onChange={(e) => setCircleCount(Number(e.target.value))}>
                {Array.from({ length: MAX_CIRCLES }, (_, i) => i + 1).map((n) => (
                  <option key={n} value={n}>
                    {n}
                  </option>
                ))}
              </select>
            </label>
          )}
          {circles > 1 && (
            <div className="flex flex-wrap gap-1" role="tablist" aria-label={t('Circles')}>
              {rows.map((row, i) => (
                <button key={i} type="button" role="tab" aria-selected={active === i + 1} data-testid="grant-circle" className={`${btn} min-h-9 px-3 text-xs ${active === i + 1 ? 'ring-2 ring-violet-400' : ''}`} onClick={() => setActive(i + 1)}>
                  {t('Circle {n}', { n: i + 1 })}
                </button>
              ))}
            </div>
          )}
          <RuneEditor key={active} runes={rows[active - 1] ?? []} onChange={(next) => setRows(rows.map((r, i) => (i === active - 1 ? next : r)))} />
          <SpellBalance rows={rows} testId="grant-balance" />
        </div>
      )}
    </FormDialog>
  );
}

