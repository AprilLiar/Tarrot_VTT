import { useState } from 'react';
import { call, useApp } from '../../AppContext.jsx';
import { btnDanger, btnPrimary } from '../Dialog.jsx';
import ActionBuilder from './ActionBuilder.jsx';
import { StainedGlass, glassTint } from './StainedGlass.jsx';
import { useT } from '../../i18n.jsx';

// Casting a Manifestation (server/casting.js; see the README, "Casting a Manifestation"): the box on the sheet and the combat card.

export function CastBox({ s }) {
  const t = useT();
  const { toast } = useApp();
  const [open, setOpen] = useState(false);
  const { cast } = s.sheet;
  if (!cast) return null;
  const kind = s.sheet.manifestations.find((m) => m.id === cast.id)?.effect.weapon.kind;
  async function stop() {
    const r = await call('manifest:stop', { characterId: s.characterId });
    if (!r.ok) toast(r.error);
  }
  return (
    <div className="glass-card col-span-full w-full max-w-md" style={glassTint(kind)} data-testid="cast-box" data-ready={cast.ready ? 'true' : 'false'}>
      {kind && <StainedGlass kind={kind} seed={cast.id} className="h-20" />}
      <div className="border-t border-[#d9b866] p-3">
        <div className="grim-h !text-sm">{cast.ready ? t('Manifestation ready') : t('Casting a Manifestation')}</div>
        <div className="grim-name mt-1" data-testid="cast-name">
          {cast.name}
        </div>
        <p className="text-sm opacity-80" data-testid="cast-progress">
          {cast.ready ? t('Release it before this turn ends, or it is lost.') : t('Turn {n} of {turns}. No actions and no Reactions until it is ready.', { n: cast.done, turns: cast.turns })}
        </p>
        {cast.short > 0 && (
          <p className="text-xs opacity-60" data-testid="cast-short">
            {t('Cast with {n} AP less: Disadvantage {n} on its roll.', { n: cast.short })}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-2">
          {cast.ready && (
            <button className={btnPrimary} data-testid="cast-release" onClick={() => setOpen(true)}>
              {t('Release it')}
            </button>
          )}
          <button className={btnDanger} data-testid="cast-stop" onClick={stop}>
            {t('Stop casting')}
          </button>
        </div>
        {open && cast.ready && <ActionBuilder s={s} release={cast} onClose={() => setOpen(false)} />}
      </div>
    </div>
  );
}
