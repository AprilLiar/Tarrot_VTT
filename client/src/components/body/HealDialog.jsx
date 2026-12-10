import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { socket } from '../../socket.js';
import { call, useApp } from '../../AppContext.jsx';
import Dialog, { btn, btnPrimary } from '../Dialog.jsx';
import { useIsTouch } from '../../lib/useMedia.js';
import { effectiveMaxHp } from '../../../../shared/effects.js';
import { BodyFigure, partAnchor } from './BodyFigure.jsx';
import { woundColour } from './Wounds.jsx';
import { useSheet } from '../sheet/useSheet.js';
import { PARTS, PART_LABELS, partDamage, placeAllHeal, placeHeal, woundMaxHp } from '../../../../shared/body.js';
import { useT } from '../../i18n.jsx';

// The healing popup (see the README, "Damage, wounds and healing"): the points healed wait to be placed on the body. It shows HP now (with
// what wounds hold), a faint glow of HP once every point is placed and a bright one for the point being picked; the figure with each
// part's damage; and every wound and each part's plain damage in a list beside it, a line drawn from the one hovered or picked to its
// part. A mouse places with a click; a touch screen picks with the first tap and places with the second. "Place all" places every
// point by the usual rule (the worst wound first); "Undo last point" takes the last placing back.
export function HealDialog({ characterId, onClose }) {
  const t = useT();
  const { toast } = useApp();
  const touch = useIsTouch();
  const { data } = useSheet(characterId);
  const [focus, setFocus] = useState(null); // the key of the list entry hovered or picked
  const [canUndo, setCanUndo] = useState(false);
  const [line, setLine] = useState(null); // { x1, y1, x2, y2 } in the box's pixels
  const box = useRef(null);
  const rows = useRef({});
  const sheet = data?.sheet;
  const body = sheet?.body;
  const pool = body?.heal ?? 0;
  useEffect(() => {
    if (!sheet) return;
    call('body:heal_can_undo', { characterId }).then((r) => setCanUndo(!!r.ok && r.canUndo));
  }, [sheet, characterId]);

  // Every place a point can go: each wound, and each part's plain damage.
  const entries = !body
    ? []
    : PARTS.flatMap((part) => {
        const d = partDamage(body, part);
        return [
          ...d.wounds.map((w) => ({ key: w.id, part, choice: w.id, wound: w })),
          ...(d.plain > 0 ? [{ key: `plain:${part}`, part, choice: 'plain', plain: d.plain }] : []),
        ];
      });
  const focused = entries.find((e) => e.key === focus) ?? null;

  // The leader line from the focused entry to its part on the figure.
  useLayoutEffect(() => {
    const el = focused && rows.current[focused.key];
    const fig = box.current?.querySelector('[data-testid="heal-figure"]');
    if (!el || !fig || !box.current) return setLine(null);
    const b = box.current.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    const f = fig.getBoundingClientRect();
    const [ax, ay] = partAnchor(focused.part);
    const vb = fig.viewBox.baseVal;
    setLine({ x1: r.left - b.left, y1: r.top + r.height / 2 - b.top, x2: f.left - b.left + ((ax - vb.x) / vb.width) * f.width, y2: f.top - b.top + ((ay - vb.y) / vb.height) * f.height });
  }, [focused?.key, focused?.part, sheet]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!sheet) return null;
  const maxNow = effectiveMaxHp(sheet);
  // What HP and the maximum come to after `fn` places points on a copy (a wound that closes gives its maximum back).
  const sim = (fn) => {
    const copy = structuredClone(sheet);
    const closed = fn(copy);
    return { hp: copy.hp.current, max: maxNow + closed.reduce((n, w) => n + woundMaxHp(w), 0), held: copy.body.heldHp ?? 0 };
  };
  const all = pool > 0 ? sim(placeAllHeal) : null;
  const one =
    focused && pool > 0
      ? sim((c) => {
          const r = placeHeal(c, focused.part, focused.choice);
          return r.closed ? [r.closed] : [];
        })
      : null;
  const scale = Math.max(1, maxNow, all?.max ?? 0, one?.max ?? 0);
  const pct = (n) => `${(Math.max(0, Math.min(scale, n)) / scale) * 100}%`;
  const hp = sheet.hp.current;
  // The bar fills as points are placed: solid up to HP less the points still waiting, a faint glow up to HP once all are placed, a
  // bright one for the point being picked (one more, and what a wound that closes gives back).
  const placed = Math.max(0, hp - pool);
  const allEnd = all ? Math.max(hp, all.hp) : hp;
  const oneEnd = one ? Math.min(allEnd, placed + 1 + Math.max(0, one.hp - hp)) : null;

  const place = async (e) => {
    const r = await call('body:heal', { characterId, part: e.part, wound: e.choice });
    if (!r.ok) toast(r.error);
  };
  const run = async (event) => {
    const r = await call(event, { characterId });
    if (!r.ok) toast(r.error);
  };
  const pick = (e) => {
    if (!touch || focus === e.key) {
      if (pool > 0) place(e);
      setFocus(e.key);
    } else setFocus(e.key);
  };
  const tapPart = (part) => {
    const first = entries.find((e) => e.part === part);
    if (first) pick(focused?.part === part ? focused : first);
  };
  const states = Object.fromEntries(PARTS.map((p) => [p, { tint: Math.min(1, (partDamage(body, p).total * 2) / Math.max(1, maxNow)), dim: partDamage(body, p).total === 0 }]));
  const labels = Object.fromEntries(PARTS.map((p) => [p, partDamage(body, p).total || null]));

  return (
    <Dialog title={t('Healing to place on {name}', { name: data.character.name })} onClose={onClose} wide>
      <div className="flex flex-col gap-3" data-testid="heal-dialog" data-pool={pool}>
        {/* HP now, the faint glow of HP once all is placed and the bright one for the point being picked. */}
        <div data-testid="heal-hp">
          <div className="mb-1 flex flex-wrap items-baseline gap-x-3 text-sm">
            <span className="font-semibold" data-testid="heal-hp-now">
              {t('HP {hp} / {max}', { hp: placed, max: maxNow })}
            </span>
            {(body.heldHp ?? 0) > 0 && <span className="text-xs text-amber-300">{t('+{n} held by wounds', { n: body.heldHp })}</span>}
            {all && (
              <span className="text-xs text-emerald-300/80" data-testid="heal-hp-all">
                {t('All placed: {hp} / {max}', { hp: allEnd, max: all.max })}
              </span>
            )}
            {one && (
              <span className="text-xs font-semibold text-emerald-200" data-testid="heal-hp-one">
                {t('This point: {hp} / {max}', { hp: oneEnd, max: one.max })}
              </span>
            )}
          </div>
          <div className="relative h-5 overflow-hidden rounded-md bg-red-950/70">
            {allEnd > placed && <div className="absolute inset-y-0 bg-emerald-400/25" style={{ left: pct(placed), width: `calc(${pct(allEnd)} - ${pct(placed)})` }} data-testid="heal-glow-all" />}
            {oneEnd != null && oneEnd > placed && <div className="absolute inset-y-0 bg-emerald-300/70 shadow-[0_0_10px_2px_rgba(110,231,183,0.7)]" style={{ left: pct(placed), width: `calc(${pct(oneEnd)} - ${pct(placed)})` }} data-testid="heal-glow" />}
            <div className="absolute inset-y-0 left-0 bg-red-600 transition-[width] duration-300" style={{ width: pct(placed) }} data-testid="heal-bar-placed" data-value={placed} />
            {/* The maximum now, and where it goes once the wounds that lower it close. */}
            <div className="absolute inset-y-0 w-0.5 bg-white/80" style={{ left: pct(maxNow) }} />
            {all && all.max > maxNow && <div className="absolute inset-y-0 w-0.5 bg-emerald-300/70" style={{ left: `calc(${pct(all.max)} - 2px)` }} />}
          </div>
        </div>

        <div className="text-center text-lg font-semibold text-emerald-300" data-testid="heal-pool">
          {pool > 0 ? t('{n} healing to place', { n: pool }) : t('All healing is placed.')}
        </div>
        <p className="text-xs opacity-60">{touch ? t('Tap a wound or a part to see where it goes, tap it again to place 1 point there.') : t('Hover a wound or a part to see where it goes, click to place 1 point there.')}</p>

        <div ref={box} className="relative flex items-start gap-3">
          <BodyFigure states={states} labels={labels} selected={focused?.part ?? null} onPart={tapPart} onHover={(p) => p && !touch && setFocus(entries.find((e) => e.part === p)?.key ?? null)} size="h-72" testId="heal-figure" />
          <div className="flex min-w-0 flex-1 flex-col gap-1" data-testid="heal-list">
            {entries.length === 0 && <p className="text-sm opacity-60">{t('Nothing left to heal.')}</p>}
            {entries.map((e) => (
              <button
                key={e.key}
                ref={(el) => (rows.current[e.key] = el)}
                type="button"
                className={`rounded-lg px-2 py-1.5 text-left text-xs ${focus === e.key ? 'bg-emerald-500/20 ring-1 ring-emerald-400' : 'bg-white/5'}`}
                data-testid={e.wound ? 'heal-wound' : 'heal-plain'}
                data-name={e.wound?.name}
                data-part={e.part}
                onPointerEnter={(ev) => ev.pointerType === 'mouse' && setFocus(e.key)}
                onClick={() => pick(e)}
              >
                <div className="flex items-center gap-1.5">
                  {e.wound ? <span className={`inline-block h-2 w-2 shrink-0 rounded-full ${woundColour(e.wound.index)}`} /> : <span className="inline-block h-2 w-2 shrink-0 rounded-full bg-white/40" />}
                  <span className="min-w-0 flex-1 truncate font-medium">{e.wound ? t(e.wound.name) : t('Plain damage')}</span>
                  <span className="shrink-0 opacity-70">{t(PART_LABELS[e.part])}</span>
                </div>
                <div className="opacity-70">
                  {e.wound ? t('Healed {done} / {need}', { done: e.wound.healed, need: e.wound.need }) : t('{n} damage', { n: e.plain })}
                  {e.wound && woundMaxHp(e.wound) > 0 ? ` · ${t('Max HP -{n}', { n: woundMaxHp(e.wound) })}` : ''}
                </div>
                {focus === e.key && e.wound?.text && <div className="mt-0.5 opacity-80">{t(e.wound.text)}</div>}
              </button>
            ))}
          </div>
          {line && (
            <svg className="pointer-events-none absolute inset-0 h-full w-full overflow-visible" aria-hidden="true" data-testid="heal-line">
              <line x1={line.x1} y1={line.y1} x2={line.x2} y2={line.y2} stroke="rgb(110,231,183)" strokeWidth="2" strokeDasharray="4 3" />
              <circle cx={line.x2} cy={line.y2} r="5" fill="rgb(110,231,183)" />
            </svg>
          )}
        </div>

        <div className="flex flex-wrap justify-end gap-2">
          <button className={btn} data-testid="heal-undo" disabled={!canUndo} onClick={() => run('body:heal_undo')}>
            {t('Undo last point')}
          </button>
          <button className={btnPrimary} data-testid="heal-all" disabled={pool === 0} onClick={() => run('body:heal_all')}>
            {t('Place all')}
          </button>
          <button className={btn} data-testid="heal-later" onClick={onClose}>
            {pool > 0 ? t('Later') : t('Done')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

// Mounted once in the shell: the popup opens when new healing waits (for a player, on their PC; for the GM, on an NPC).
export function HealInbox() {
  const [open, setOpen] = useState(null);
  useEffect(() => {
    const on = (p) => setOpen((cur) => cur ?? p.characterId);
    socket.on('body:heal_pending', on);
    return () => socket.off('body:heal_pending', on);
  }, []);
  return open != null ? <HealDialog key={open} characterId={open} onClose={() => setOpen(null)} /> : null;
}
