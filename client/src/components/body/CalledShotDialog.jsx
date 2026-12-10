import { useCallback, useState } from 'react';
import Dialog, { btn, btnPrimary } from '../Dialog.jsx';
import { BodyFigure } from './BodyFigure.jsx';
import { PARTS, PART_LABELS } from '../../../../shared/body.js';
import { useT } from '../../i18n.jsx';

// The called-shot popup (see the README, "Attacks and hit location"): with one target that has a body, the attacker picks a part
// (a called shot, -2 to hit) or makes a generic attack (no bonus, a random part). Armored parts are shaded gold; only the GM sees the
// numbers.
function CalledShotDialog({ aim, onPick, onCancel }) {
  const t = useT();
  const [part, setPart] = useState(null);
  const states = Object.fromEntries(PARTS.map((p) => [p, { armored: aim.armored.includes(p) }]));
  const armor = part && aim.armor ? aim.armor[part] : null;
  return (
    <Dialog title={t('Where do you strike {name}?', { name: aim.name })} onClose={onCancel}>
      <div className="flex flex-col gap-3" data-testid="called-shot-dialog">
        <p className="text-sm opacity-70">{t('Pick a part for a called shot (-2 to hit), or make a generic attack: no bonus, it lands on a random part. Armor on a part makes it harder to hit.')}</p>
        <div className="flex items-center justify-center gap-4">
          <BodyFigure states={states} selected={part} onPart={(p) => setPart(part === p ? null : p)} size="h-72" testId="called-shot-figure" />
          <div className="w-32 text-sm" data-testid="called-shot-part">
            {part ? (
              <>
                <div className="font-semibold">{t(PART_LABELS[part])}</div>
                <div className="text-xs opacity-70">{aim.armored.includes(part) ? t('Armored') : t('No armor')}</div>
                {armor && <div className="text-xs text-amber-300">{t('P {p} / M {m}', { p: armor.physical, m: armor.mental })}</div>}
              </>
            ) : (
              <span className="opacity-50">{t('Tap a part')}</span>
            )}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2">
          <button className={btn} data-testid="called-shot-cancel" onClick={onCancel}>
            {t('Cancel')}
          </button>
          <button className={btn} data-testid="called-shot-generic" onClick={() => onPick(null)}>
            {t('Generic attack')}
          </button>
          <button className={btnPrimary} data-testid="called-shot-strike" disabled={!part} onClick={() => onPick({ part })}>
            {part ? t('Strike the {part}', { part: t(PART_LABELS[part]) }) : t('Strike')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

// `const { ask, dialog } = useCalledShot()`: `await ask(aim)` is { part } (a called shot), null (a generic attack) or undefined (cancelled).
export function useCalledShot() {
  const [pending, setPending] = useState(null);
  const ask = useCallback((aim) => new Promise((resolve) => setPending({ aim, resolve })), []);
  const finish = (value) => {
    pending?.resolve(value);
    setPending(null);
  };
  const dialog = pending ? <CalledShotDialog aim={pending.aim} onPick={finish} onCancel={() => finish(undefined)} /> : null;
  return { ask, dialog };
}
