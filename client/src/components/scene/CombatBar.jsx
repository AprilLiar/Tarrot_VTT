import { CroppedImage } from '../Crop.jsx';
import { mayOpenCard, openCombatCard } from '../sheet/CombatCard.jsx';
import { useLayoutEffect, useRef, useState } from 'react';
import { useSetting } from '../../lib/settings.js';
import { RewindButton } from './Rewind.jsx';
import { call, useApp } from '../../AppContext.jsx';
import { imageUrl } from '../../lib/image.js';
import { btn, btnPrimary } from '../Dialog.jsx';
import { useEndTurn } from '../../lib/useEndTurn.jsx';
import { useT } from '../../i18n.jsx';
import { Glyph } from '../Glyph.jsx';
import { ScriptName } from '../names/ScriptName.jsx';

const RING = { pc: '#34d399', npc: '#f87171' };
const small = 'min-h-8 rounded-lg border border-white/20 bg-black/40 px-2 text-xs active:bg-white/20';

// The turn order over the Battle map (right edge): everyone sees the order, the round and whose
// turn it is. The GM also runs the combat: start, roll NPCs, begin, next turn, reorder, edit, end.
export function CombatBar({ battle }) {
  const t = useT();
  const { identity, toast } = useApp();
  const isGm = identity.role === 'gm';
  const combat = battle.combat;
  const [editing, setEditing] = useState(null); // tokenId whose initiative is being typed
  const [motion] = useSetting('motion');
  const ending = useEndTurn();
  const listRef = useRef(null);
  const tops = useRef(new Map()); // tokenId -> where its entry stood at the last render
  const lastActive = useRef(null);

  // The order slides (0.2.41): an entry that moved (reordered, someone added or removed) glides from where it stood; the entry whose turn
  // begins scrolls into view. Off (the Motion setting): no sliding.
  useLayoutEffect(() => {
    const list = listRef.current;
    if (!list) return;
    const next = new Map();
    for (const el of list.querySelectorAll('[data-entry-id]')) {
      const id = el.dataset.entryId;
      const top = el.offsetTop;
      next.set(id, top);
      const before = tops.current.get(id);
      if (motion !== 'off' && before != null && before !== top && el.animate) {
        el.animate([{ transform: `translateY(${before - top}px)` }, { transform: 'translateY(0)' }], { duration: motion === 'theatrical' ? 450 : 250, easing: 'ease-out' });
      }
    }
    tops.current = next;
    const active = combat?.activeTokenId ?? null;
    if (active != null && active !== lastActive.current) list.querySelector(`[data-entry-id="${active}"]`)?.scrollIntoView?.({ block: 'nearest', behavior: motion === 'off' ? 'auto' : 'smooth' });
    lastActive.current = active;
  });

  async function run(event, payload) {
    const r = await call(event, payload);
    if (!r.ok) toast(r.error);
    return r;
  }

  if (!combat) {
    if (!isGm) return null;
    return (
      <div className="ui-chrome absolute right-2 top-16 z-20" data-no-pan>
        <button className={`${btn} bg-black/55 backdrop-blur`} data-testid="combat-start" onClick={() => run('combat:start')}>
          {t('Start combat')}
        </button>
      </div>
    );
  }

  const { order } = combat;
  const inCombat = new Set(order.map((e) => e.tokenId));
  const addable = battle.tokens.filter((tk) => tk.kind !== 'prop' && !tk.excluded && !inCombat.has(tk.id));
  const move = (i, d) => {
    const ids = order.map((e) => e.tokenId);
    const j = i + d;
    if (j < 0 || j >= ids.length) return;
    [ids[i], ids[j]] = [ids[j], ids[i]];
    run('combat:reorder', { ids });
  };

  return (
    <div
      className="ui-chrome absolute right-2 top-16 z-20 flex max-h-[70%] w-64 max-sm:top-32 max-sm:max-h-[60%] flex-col gap-1 overflow-y-auto rounded-xl bg-black/60 p-2 text-sm backdrop-blur"
      data-no-pan
      data-testid="combat-bar"
      data-phase={combat.phase}
    >
      {ending.dialog}
      <div className="flex items-center justify-between">
        <span className="font-semibold" data-testid="combat-round">
          {combat.phase === 'active' ? t('Round {n}', { n: combat.round }) : t('Rolling Initiative')}
        </span>
      </div>

      <ol ref={listRef} className="relative flex flex-col gap-1" data-testid="combat-order">
        {order.map((e, i) => {
          const active = e.tokenId === combat.activeTokenId;
          return (
            <li
              key={e.tokenId}
              data-entry-id={e.tokenId}
              data-testid="combat-entry"
              data-name={e.name}
              onDoubleClick={() => e.ownerKind === 'character' && mayOpenCard(identity, e.ownerId) && openCombatCard(e.ownerId)}
              data-active={active}
              className={`relative flex items-center gap-2 overflow-hidden rounded-lg p-1 transition-colors duration-500 ${active ? 'bg-amber-500/30 ring-2 ring-amber-400' : 'bg-white/5'}`}
            >
              {active && <span key={`${combat.round}-${e.tokenId}`} className="turn-sweep" data-testid="turn-sweep" aria-hidden="true" />}
              <span className="relative h-9 w-9 shrink-0 overflow-hidden rounded-full border-2 bg-black/40" style={{ borderColor: RING[e.kind] ?? '#94a3b8' }}>
                {e.imageId && (e.portrait ? <CroppedImage imageId={e.imageId} kind="portrait" crop={e.crop} /> : <img src={imageUrl(e.imageId)} alt="" className="h-full w-full object-cover" draggable={false} />)}
              </span>
              <span className="line-clamp-2 min-w-0 flex-1 leading-tight [overflow-wrap:anywhere]">
                <ScriptName name={e.name} script={e.script} />
                {e.cast && (
                  <span className="block text-[11px] text-amber-300" data-testid="combat-casting" title={e.cast.name ?? undefined}>
                    {e.cast.ready ? t('Manifestation ready') : t('Casting {n}/{turns}', { n: e.cast.done, turns: e.cast.turns })}
                  </span>
                )}
              </span>
              {isGm && editing === e.tokenId ? (
                <input
                  autoFocus
                  type="number"
                  inputMode="numeric"
                  className="w-12 rounded bg-black/60 px-1 text-center"
                  data-testid="initiative-input"
                  defaultValue={e.initiative ?? ''}
                  onBlur={(ev) => {
                    const v = ev.target.value.trim();
                    setEditing(null);
                    if (v !== '' && Number(v) !== e.initiative) run('combat:set_initiative', { tokenId: e.tokenId, value: Number(v) });
                  }}
                  onKeyDown={(ev) => ev.key === 'Enter' && ev.currentTarget.blur()}
                />
              ) : (
                <button
                  className="min-w-8 rounded px-1 text-center text-base"
                  data-testid="initiative"
                  disabled={!isGm}
                  onClick={() => setEditing(e.tokenId)}
                  aria-label={isGm ? t('Edit initiative of {name}', { name: e.name }) : undefined}
                >
                  {e.initiative ?? '?'}
                </button>
              )}
              {isGm && (
                <span className="flex flex-col">
                  <button className="h-4 text-[10px] leading-none opacity-70" aria-label={t('Move {name} up', { name: e.name })} onClick={() => move(i, -1)}>
                    <Glyph name="up" />
                  </button>
                  <button className="h-4 text-[10px] leading-none opacity-70" aria-label={t('Move {name} down', { name: e.name })} onClick={() => move(i, 1)}>
                    <Glyph name="down" />
                  </button>
                </span>
              )}
              {isGm && (
                <button className="h-6 w-6 text-xs opacity-60" aria-label={t('Remove {name} from combat', { name: e.name })} data-testid="combat-remove" onClick={() => run('combat:remove', { tokenId: e.tokenId })}>
                  <Glyph name="x" />
                </button>
              )}
            </li>
          );
        })}
      </ol>

      {isGm && (
        <div className="mt-1 flex flex-col gap-1">
          {addable.length > 0 && (
            <select
              className={small}
              aria-label={t('Add to combat')}
              data-testid="combat-add"
              value=""
              onChange={(ev) => ev.target.value && run('combat:add', { tokenId: Number(ev.target.value) })}
            >
              <option value="">{t('Add to combat...')}</option>
              {addable.map((tk) => (
                <option key={tk.id} value={tk.id}>
                  {tk.name}
                </option>
              ))}
            </select>
          )}
          {combat.phase === 'rolling' ? (
            <>
              <button className={small} data-testid="combat-roll-npcs" onClick={() => run('combat:roll_npcs')}>
                {t('Roll for NPCs')}
              </button>
              <button className={`${btnPrimary} min-h-9 text-sm`} data-testid="combat-begin" onClick={() => run('combat:begin')}>
                {t('Begin combat')}
              </button>
            </>
          ) : (
            <div className="flex gap-1">
              <button className={`${btnPrimary} min-h-9 flex-1 text-sm`} data-testid="combat-next" onClick={() => ending.endTurn(combat.activeTokenId ?? undefined)}>
                {t('Next turn')}
              </button>
              <RewindButton />
            </div>
          )}
          <button className={small} data-testid="combat-end" onClick={() => run('combat:end')}>
            {combat.phase === 'active' ? t('End combat') : t('Cancel combat')}
          </button>
        </div>
      )}
    </div>
  );
}
