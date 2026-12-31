import { Fragment, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ArrowLeft, ArrowRight, GripVertical } from 'lucide-react';
import { useIsPhone } from '../../lib/useMedia.js';
import { btn, btnDanger } from '../Dialog.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { ALL_CATEGORIES, MAX_CHAIN, runeInfo, runeSentence } from '../../../../shared/runes.js';
import { stoneInfo } from '../../../../shared/spells.js';
import { BACKLASH_FROM, RUNE_RULES, backlashDamage, circleBalance, extraOxidization, runeKind, runeValue, spellBalance } from '../../../../shared/fineTuning.js';
import { useT } from '../../i18n.jsx';
import { useValuesHidden } from './Locks.jsx';

// The rune drawings (runeGlyphs.js, about 110 kB) are fetched the first time a rune is drawn (0.2.48), not with the page; until they
// arrive a rune keeps its place, empty.
const RUNE_VIEWBOX = '-20 -20 40 40';
let GLYPHS = null;
let loading = null;
const glyphWaiters = new Set();
function useGlyphs() {
  return useSyncExternalStore(
    (fn) => {
      glyphWaiters.add(fn);
      loading ??= import('./runeGlyphs.js').then((m) => {
        GLYPHS = m.GLYPHS;
        glyphWaiters.forEach((f) => f());
      });
      return () => glyphWaiters.delete(fn);
    },
    () => GLYPHS,
  );
}

// The brackets [ and ] are not runes but marks that group runes: drawn as thin plain lines, narrower than a rune, with no tile.
const isBracket = (id) => id === 'open_bracket' || id === 'close_bracket';
const signed = (n) => (n > 0 ? `+${n}` : `${n}`);

// The picture of one rune, drawn in the current text colour. A Spell Stone rune is the stone's symbol.
export function RuneGlyph({ id, size = 40 }) {
  const glyphs = useGlyphs();
  const info = runeInfo(id);
  if (!info) return null;
  if (isBracket(id)) {
    const open = id === 'open_bracket';
    return (
      <svg width={size * 0.4} height={size} viewBox="0 0 16 40" aria-hidden="true" className="shrink-0 opacity-80" data-rune={id}>
        <path d={open ? 'M11 5H6V35H11' : 'M5 5H10V35H5'} fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    );
  }
  if (info.sign) {
    return (
      <svg width={size} height={size} viewBox={RUNE_VIEWBOX} aria-hidden="true" className="shrink-0" data-rune={id}>
        <text x="0" y="1" textAnchor="middle" dominantBaseline="central" fontSize="30" fill="currentColor">
          {stoneInfo(info.sign).glyph}
        </text>
      </svg>
    );
  }
  const g = glyphs?.[id];
  return (
    <svg width={size} height={size} viewBox={RUNE_VIEWBOX} aria-hidden="true" className="shrink-0" data-rune={id}>
      {g && <path d={g.d} fill="currentColor" fillRule={g.eo ? 'evenodd' : 'nonzero'} />}
    </svg>
  );
}

// The name of a rune in the reader's language (a Spell Stone rune is named after the stone).
export function useRuneName() {
  const t = useT();
  return (id) => {
    const info = runeInfo(id);
    if (!info) return '';
    return t(info.sign ? stoneInfo(info.sign).name : info.name);
  };
}

// A chain of runes, left to right on one line, with the chain read as a sentence in small letters right under it (`sentence={false}` leaves
// it out). It scrolls sideways only when it is wider than the screen. With `onPick` the runes are buttons (the editor selects one to remove it).
// `balance` (circleBalance of the row) shows under every rune the number it adds: a plain rune its value, a Logic or Modifier rune what it
// produced (`ether`: the Circle's Ether by sign, which raises its stones' runes). The rune the row breaks at is ringed in red.
// `at` + `onAt`: the place the next rune goes to (0 = before the first), a blinking line; a tap between two runes moves it there. What the selected
// Logic or Modifier rune works on is tinted.
export function RuneChain({ runes, size = 40, selected = null, onPick = null, testId = 'rune-chain', sentence = true, balance = null, ether = null, at = null, onAt = null }) {
  const t = useT();
  const name = useRuneName();
  const hidden = useValuesHidden();
  const box = useRef(null);
  // The line stays in sight in a row wider than its box.
  useLayoutEffect(() => {
    const el = box.current;
    const line = el?.querySelector('[data-cursor="true"]');
    if (!line) return;
    const x = line.offsetLeft - el.offsetLeft;
    if (x < el.scrollLeft + 24) el.scrollLeft = x - 48;
    else if (x > el.scrollLeft + el.clientWidth - 24) el.scrollLeft = x - el.clientWidth + 48;
  }, [at, runes.length]);
  if (!runes.length) return null;
  const acts = !hidden && selected != null ? (balance?.acts[selected] ?? []) : [];
  const gap = (i) =>
    onAt && (
      <button type="button" data-testid="rune-gap" data-at={i} data-cursor={at === i ? 'true' : 'false'} aria-label={t('Add the next rune here ({n})', { n: i + 1 })} aria-pressed={at === i} className="rune-gap" onClick={() => onAt(i)}>
        <span />
      </button>
    );
  return (
    <div className="min-w-0 max-w-full">
      <div ref={box} className={`flex max-w-full flex-nowrap items-center overflow-x-auto pt-1 ${onAt ? 'pb-1' : 'gap-1'}`} data-testid={testId} data-count={runes.length}>
        {runes.map((id, i) => {
          const kind = runeKind(id);
          const v = !balance ? null : kind === 'plain' ? runeValue(id, ether) : balance.ann[i];
          const value = balance && !hidden && (
            <span className={`block text-center text-[10px] font-semibold tabular-nums leading-none ${v == null ? 'opacity-0' : 'opacity-60'}`} data-testid="rune-value">
              {v == null ? '.' : signed(v)}
            </span>
          );
          const broken = balance && !balance.ok && balance.at === i;
          const acted = acts.some(([from, to]) => i >= from && i < to);
          return onPick ? (
            <Fragment key={i}>
            {gap(i)}
            <button
              type="button"
              data-testid="rune"
              data-rune={id}
              data-kind={kind}
              data-acted={acted ? 'true' : undefined}
              aria-pressed={selected === i}
              title={name(id)}
              aria-label={name(id)}
              className={`shrink-0 rounded-lg p-0.5 ${selected === i ? 'bg-amber-400/25 ring-2 ring-amber-400' : broken ? 'bg-red-500/20 ring-2 ring-red-400' : acted ? 'bg-sky-400/25 ring-2 ring-sky-400' : isBracket(id) ? '' : 'bg-white/5'}`}
              onClick={() => onPick(i)}
            >
              <RuneGlyph id={id} size={size} />
              {value}
            </button>
            </Fragment>
          ) : (
            <span key={i} data-testid="rune" data-rune={id} data-kind={kind} title={name(id)} className="shrink-0">
              <RuneGlyph id={id} size={size} />
              {value}
            </span>
          );
        })}
        {gap(runes.length)}
      </div>
      {sentence && (
        <p className="pb-1 text-[11px] leading-tight opacity-60" data-testid="rune-sentence">
          {runeSentence(runes.map(name))}
        </p>
      )}
    </div>
  );
}

// Spell Fine Tuning as rows, one per Circle (`rows` = [[Circle 1's runes], [Circle 2's runes], ...]). With a single Circle it is just the chain,
// as it always was; with several each row says which Circle it belongs to.
export function RuneRows({ rows, size = 40, testId = 'rune-chain' }) {
  const t = useT();
  if (rows.length <= 1) return <RuneChain runes={rows[0] ?? []} size={size} testId={testId} />;
  return (
    <div className="flex flex-col gap-1" data-testid={`${testId}-rows`}>
      {rows.map((row, i) => (
        <div key={i} className="flex items-center gap-2" data-testid="rune-row-view" data-circle={i + 1}>
          <span className="w-16 shrink-0 text-xs opacity-60">{t('Circle {n}', { n: i + 1 })}</span>
          {row.length ? <RuneChain runes={row} size={size} testId="rune-row-chain" /> : <span className="text-xs opacity-30">-</span>}
        </div>
      ))}
    </div>
  );
}

// The categories of runes: open one to see its runes, tap a rune to add it at the line. A Logic or Modifier rune says what it does.
function RunePicker({ onAdd, full, ether }) {
  const t = useT();
  const name = useRuneName();
  const hidden = useValuesHidden();
  const [open, setOpen] = useState(null);
  const category = ALL_CATEGORIES.find((c) => c.id === open);
  return (
    <div data-testid="rune-picker">
      <div className="flex flex-wrap gap-1">
        {ALL_CATEGORIES.map((c) => (
          <button key={c.id} type="button" data-testid={`rune-category-${c.id}`} aria-expanded={open === c.id} className={`${btn} min-h-9 px-3 text-xs ${open === c.id ? 'ring-2 ring-blue-400' : ''}`} onClick={() => setOpen(open === c.id ? null : c.id)}>
            {t(c.name)}
          </button>
        ))}
      </div>
      {category && (
        <div className={`mt-2 grid gap-1 ${category.runes.some((r) => RUNE_RULES[r.id]) && !hidden ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 xl:grid-cols-3'}`} data-testid="rune-list" data-category={category.id}>
          {category.runes.map((r) => (
            <button key={r.id} type="button" data-testid={`rune-pick-${r.id}`} disabled={full} title={name(r.id)} className="flex min-h-12 items-center gap-2 rounded-lg bg-white/5 px-2 text-left text-sm active:bg-white/15 disabled:opacity-40" onClick={() => onAdd(r.id)}>
              <RuneGlyph id={r.id} size={34} />
              <span className="min-w-0 flex-1 leading-tight">
                {name(r.id)}
                {RUNE_RULES[r.id] && !hidden && (
                  <span className="block text-xs opacity-60" data-testid="rune-rule">
                    {t(RUNE_RULES[r.id])}
                  </span>
                )}
              </span>
              {runeKind(r.id) === 'plain' && !hidden && <span className="text-xs font-semibold tabular-nums opacity-60">{signed(runeValue(r.id, ether))}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// What the selected rune does, in one line, and the number it gave here.
function RuneAbout({ id, value }) {
  const t = useT();
  const name = useRuneName();
  const hidden = useValuesHidden();
  if (hidden) return null;
  const rule = RUNE_RULES[id];
  return (
    <p className="text-sm" data-testid="rune-about">
      <span className="font-semibold">{name(id)}:</span> {rule ? <span className="opacity-80">{t(rule)}</span> : null}
      {value != null && <span className="font-semibold tabular-nums"> {rule ? t('Here: {n}', { n: signed(value) }) : signed(value)}</span>}
    </p>
  );
}

// Spell Fine Tuning in the editor: a chain of runes (at most 99). The next rune goes to the blinking line, which starts at the end and is moved by
// a tap between two runes or the arrows. Backspace removes the rune before it, a tapped rune can be removed, Clear empties the chain.
export function RuneEditor({ runes, onChange, ether = null }) {
  const t = useT();
  const [selected, setSelected] = useState(null);
  const [clearing, setClearing] = useState(false);
  const [place, setPlace] = useState(runes.length);
  const at = Math.min(place, runes.length);
  const full = runes.length >= MAX_CHAIN;
  const narrow = useIsPhone(); // smaller runes on a phone, so more fit before the row scrolls
  const balance = circleBalance(runes, ether);
  const add = (id) => {
    if (full) return;
    onChange([...runes.slice(0, at), id, ...runes.slice(at)]);
    setPlace(at + 1);
    setSelected(null);
  };
  const remove = (i) => {
    onChange(runes.filter((_, k) => k !== i));
    if (i < at) setPlace(at - 1);
    setSelected(null);
  };
  return (
    <div className="flex flex-col gap-2">
      <div className="min-h-[3.5rem] rounded-xl bg-black/30 px-2" data-testid="rune-field">
        {runes.length === 0 ? <p className="py-4 text-sm opacity-50">{t('No runes yet. Open a category and tap a rune to add it.')}</p> : <RuneChain runes={runes} size={narrow ? 32 : 44} selected={selected} onPick={(i) => setSelected(selected === i ? null : i)} testId="runes" balance={balance} ether={ether} at={at} onAt={setPlace} />}
      </div>
      {selected != null && <RuneAbout id={runes[selected]} value={runeKind(runes[selected]) === 'plain' ? runeValue(runes[selected], ether) : balance.ann[selected]} />}
      <BalanceMeter row={runes} ether={ether} />
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className={btn} data-testid="rune-left" aria-label={t('Move the line left')} title={t('Move the line left')} disabled={at === 0} onClick={() => setPlace(at - 1)}>
          <ArrowLeft size={18} aria-hidden="true" />
        </button>
        <button type="button" className={btn} data-testid="rune-right" aria-label={t('Move the line right')} title={t('Move the line right')} disabled={at === runes.length} onClick={() => setPlace(at + 1)}>
          <ArrowRight size={18} aria-hidden="true" />
        </button>
        <button type="button" className={btn} data-testid="rune-backspace" disabled={at === 0} onClick={() => remove(at - 1)}>
          {t('Backspace')}
        </button>
        <button type="button" className={btn} data-testid="rune-remove" disabled={selected == null} onClick={() => remove(selected)}>
          {t('Remove selected')}
        </button>
        <button type="button" className={btnDanger} data-testid="rune-clear" disabled={!runes.length} onClick={() => setClearing(true)}>
          {t('Clear')}
        </button>
        <span className="ml-auto text-xs opacity-60" data-testid="rune-count">
          {runes.length} / {MAX_CHAIN}
        </span>
      </div>
      <RunePicker onAdd={add} full={full} ether={ether} />
      {clearing && (
        <FormDialog title={t('Clear the runes')} submitLabel={t('Clear')} danger onClose={() => setClearing(false)} run={() => { onChange([]); setSelected(null); return { ok: true }; }}>
          <p className="text-sm">{t('Remove every rune from the chain?')}</p>
        </FormDialog>
      )}
    </div>
  );
}

// The Circles of a spell, each with its row of runes: a tap chooses the one that is typed. A row dragged onto another one swaps their runes (by its
// handle; with a mouse anywhere on it), as do the up and down keys on the handle. Nothing but the runes moves.
export function RuneRowList({ rows, ether = [], active, onActive, onSwap, testId = 'rune-row' }) {
  const t = useT();
  const [drag, setDrag] = useState(null); // { from, over }
  const dragged = useRef(false); // the click after a drag chooses nothing
  const list = useRef(null);
  function start(e, from) {
    if (e.button) return;
    dragged.current = false;
    const y0 = e.clientY;
    const over = (ev) => {
      const el = document.elementFromPoint(ev.clientX, ev.clientY)?.closest('[data-rune-row]');
      return el && list.current?.contains(el) ? Number(el.dataset.runeRow) : null;
    };
    const move = (ev) => {
      if (!dragged.current && Math.abs(ev.clientY - y0) < 6) return;
      dragged.current = true;
      setDrag({ from, over: over(ev) });
    };
    const end = (ev) => {
      document.removeEventListener('pointermove', move);
      document.removeEventListener('pointerup', end);
      document.removeEventListener('pointercancel', end);
      setDrag(null);
      const to = dragged.current && ev.type === 'pointerup' ? over(ev) : null;
      if (to != null && to !== from) onSwap(from, to);
      setTimeout(() => {
        dragged.current = false;
      }, 0);
    };
    document.addEventListener('pointermove', move);
    document.addEventListener('pointerup', end);
    document.addEventListener('pointercancel', end);
  }
  const step = (e, i) => {
    const to = e.key === 'ArrowUp' ? i - 1 : e.key === 'ArrowDown' ? i + 1 : null;
    if (to == null) return;
    e.preventDefault();
    if (to >= 0 && to < rows.length) onSwap(i, to);
  };
  return (
    <div ref={list} className="mb-2 flex flex-col gap-1" data-testid="rune-rows">
      {rows.map((row, i) => (
        <div
          key={i}
          data-rune-row={i}
          data-drag={drag?.from === i ? 'from' : drag?.over === i ? 'over' : undefined}
          className={`flex select-none items-stretch rounded-xl ${drag?.over === i && drag.from !== i ? 'bg-amber-400/20 ring-2 ring-amber-400' : active === i + 1 ? 'bg-black/30 ring-2 ring-violet-400' : 'bg-black/30'} ${drag?.from === i ? 'opacity-50' : ''}`}
        >
          <button type="button" data-testid="rune-row-handle" aria-label={t('Circle {n}: drag onto another Circle to swap their runes', { n: i + 1 })} title={t('Drag onto another Circle to swap their runes')} className="flex w-9 shrink-0 cursor-grab touch-none items-center justify-center opacity-50 hover:opacity-100" onPointerDown={(e) => start(e, i)} onKeyDown={(e) => step(e, i)}>
            <GripVertical size={18} aria-hidden="true" />
          </button>
          <button type="button" data-testid={testId} data-circle={i + 1} aria-pressed={active === i + 1} className="flex min-w-0 flex-1 items-center gap-2 py-1 pr-2 text-left" onPointerDown={(e) => e.pointerType === 'mouse' && start(e, i)} onClick={() => !dragged.current && onActive(i + 1)}>
            <span className="w-14 shrink-0 text-xs opacity-60">{t('Circle {n}', { n: i + 1 })}</span>
            <span className="flex min-w-0 flex-1 flex-col">
              {row.length ? <RuneChain runes={row} size={28} testId="rune-row-chain" sentence={false} /> : <span className="text-xs opacity-40">{t('No runes yet.')}</span>}
              <BalanceMeter row={row} ether={ether[i]} compact />
            </span>
          </button>
        </div>
      ))}
    </div>
  );
}
export const swapRows = (rows, a, b) => rows.map((r, i) => (i === a ? rows[b] : i === b ? rows[a] : r));

// One Circle's balance: its value and Imbalance, or why it cannot be crafted (nothing for a row without runes).
export function BalanceMeter({ row, compact = false, ether = null }) {
  const t = useT();
  const b = circleBalance(row, ether);
  const hidden = useValuesHidden();
  if (!b.ok) {
    return (
      <p className={`${compact ? 'text-xs' : 'text-sm'} font-medium text-red-400`} data-testid="balance-meter" data-ok="false">
        {t(b.error.key, b.error.params)}
      </p>
    );
  }
  if (hidden || b.empty) return null;
  const tone = b.imbalance === 0 ? 'text-emerald-300' : b.imbalance >= BACKLASH_FROM ? 'text-red-400' : 'text-amber-200';
  return (
    <p className={`${compact ? 'text-xs' : 'text-sm'} tabular-nums`} data-testid="balance-meter" data-ok="true" data-imbalance={b.imbalance}>
      <span className="opacity-70">{t('Balance')}</span> <span className="font-semibold">{signed(b.value)}</span>
      <span className="opacity-40"> | </span>
      <span className="opacity-70">{t('Imbalance')}</span> <span className={`font-semibold ${tone}`}>{b.imbalance}</span>
    </p>
  );
}

// The whole spell: its Imbalance (all Circles) and what it costs; or that it cannot be crafted yet.
export function SpellBalance({ rows, ether = [], testId = 'spell-balance' }) {
  const t = useT();
  const b = spellBalance(rows, ether);
  const hidden = useValuesHidden();
  if (!b.ok) {
    const i = b.circles.findIndex((c) => !c.ok);
    return (
      <p className="text-sm font-medium text-red-400" data-testid={testId} data-ok="false">
        {rows.length > 1 ? t('Circle {n} cannot be crafted: {reason}', { n: i + 1, reason: b.circles[i].error }) : t('Cannot be crafted: {reason}', { reason: b.circles[i].error })}
      </p>
    );
  }
  if (hidden || b.circles.every((c) => c.empty)) return null;
  const n = b.imbalance;
  return (
    <div className="text-sm" data-testid={testId} data-ok="true" data-imbalance={n}>
      <span className="font-semibold">{t('Spell Imbalance: {n}', { n })}</span>
      {n === 0 ? (
        <span className="opacity-70"> {t('(no penalty)')}</span>
      ) : (
        <ul className="mt-1 list-disc pl-5 text-xs opacity-80">
          <li>{t('Created Spell: its Stabilization roll is {n} harder.', { n })}</li>
          {extraOxidization(n) > 0 && <li>{t('Learned Spell: +{n} Blood Oxidization per cast.', { n: extraOxidization(n) })}</li>}
          {backlashDamage(n) > 0 && <li className="text-red-300">{t('Every cast lashes back: {n} {kind} damage to a random hand, as a Heavy Hit.', { n: backlashDamage(n), kind: { t: b.kind.charAt(0).toUpperCase() + b.kind.slice(1) } })}</li>}
        </ul>
      )}
    </div>
  );
}
