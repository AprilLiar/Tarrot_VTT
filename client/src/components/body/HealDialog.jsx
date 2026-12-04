import { useEffect, useState } from 'react';
import { socket } from '../../socket.js';
import { call, useApp } from '../../AppContext.jsx';
import Dialog, { btn } from '../Dialog.jsx';
import { BodyFigure } from './BodyFigure.jsx';
import { DamageBar, woundColour } from './Wounds.jsx';
import { useSheet } from '../sheet/useSheet.js';
import { PARTS, PART_LABELS, partDamage, healTarget, woundLeft } from '../../../../shared/body.js';
import { useT } from '../../i18n.jsx';

// The healing popup (see the README, "Damage, wounds and healing"): the points healed wait to be placed on the body, one tap = 1
// point. A part with only plain damage or one wound heals at once (plain damage and one wound: the wound first); with two or more
// wounds a small menu shows the part's bar split by wound: hovering a segment shows that wound, tapping it places the point there.
export function HealDialog({ characterId, onClose }) {
  const t = useT();
  const { toast } = useApp();
  const { data } = useSheet(characterId);
  const [menu, setMenu] = useState(null); // the part whose wounds to choose from
  const [hover, setHover] = useState(null); // a wound id (or 'plain') in the menu
  const sheet = data?.sheet;
  const body = sheet?.body;
  const pool = body?.heal ?? 0;
  useEffect(() => {
    if (data && pool === 0) onClose();
  }, [data, pool]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!sheet) return null;
  const max = Math.max(1, sheet.hp?.max ?? 1);
  const states = Object.fromEntries(PARTS.map((p) => [p, { tint: Math.min(1, (partDamage(body, p).total * 2) / max), dim: partDamage(body, p).total === 0 }]));
  const place = async (part, wound = null) => {
    const r = await call('body:heal', { characterId, part, wound });
    if (!r.ok) toast(r.error);
  };
  const tapPart = (part) => {
    const target = healTarget(body, part);
    if (target.problem === 'choose') return setMenu(part);
    if (target.problem) return;
    setMenu(null);
    place(part);
  };
  const d = menu ? partDamage(body, menu) : null;
  const shown = d && hover ? (hover === 'plain' ? null : d.wounds.find((w) => w.id === hover)) : null;
  return (
    <Dialog title={t('Healing to place on {name}', { name: data.character.name })} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="heal-dialog" data-pool={pool}>
        <p className="text-sm opacity-70">{t('Tap a hurt part to place 1 point of healing there. A wound closes when all its damage is healed.')}</p>
        <div className="text-center text-lg font-semibold text-emerald-300" data-testid="heal-pool">
          {t('{n} healing to place', { n: pool })}
        </div>
        <div className="flex items-start justify-center gap-4">
          <BodyFigure states={states} selected={menu} onPart={tapPart} size="h-72" testId="heal-figure" />
          {menu && (
            <div className="w-44 text-sm" data-testid="heal-menu" data-part={menu}>
              <div className="mb-1 font-semibold">{t(PART_LABELS[menu])}</div>
              <p className="mb-1 text-xs opacity-60">{t('Which wound? Tap its part of the bar.')}</p>
              <DamageBar body={body} part={menu} selected={hover} onSegment={(id) => place(menu, id ?? 'plain')} />
              <div className="mt-2 flex flex-col gap-1">
                {d.wounds.map((w) => (
                  <button
                    key={w.id}
                    type="button"
                    className={`rounded-lg px-2 py-1 text-left text-xs ${hover === w.id ? 'bg-white/20' : 'bg-white/5'}`}
                    data-testid="heal-wound"
                    data-name={w.name}
                    onPointerEnter={() => setHover(w.id)}
                    onPointerLeave={() => setHover(null)}
                    onClick={() => place(menu, w.id)}
                  >
                    <span className={`mr-1 inline-block h-2 w-2 rounded-full ${woundColour(w.index)}`} />
                    {t(w.name)} <span className="opacity-60">({woundLeft(w)})</span>
                  </button>
                ))}
                {d.plain > 0 && (
                  <button type="button" className="rounded-lg bg-white/5 px-2 py-1 text-left text-xs" data-testid="heal-plain" onPointerEnter={() => setHover('plain')} onPointerLeave={() => setHover(null)} onClick={() => place(menu, 'plain')}>
                    {t('Plain damage')} <span className="opacity-60">({d.plain})</span>
                  </button>
                )}
              </div>
              {shown && <p className="mt-2 text-xs opacity-75">{t(shown.text)}</p>}
            </div>
          )}
        </div>
        <div className="flex justify-end">
          <button className={btn} data-testid="heal-later" onClick={onClose}>
            {t('Later')}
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
