import { useCallback, useState } from 'react';
import Dialog, { btn } from '../Dialog.jsx';
import { useT } from '../../i18n.jsx';

// Asked before an attack with no weapon Range (or an Improvised Action) when a target is Prone, Paralyzed or Unconscious: is it melee
// (Advantage on a Prone target, a Critical Hit on a helpless one within 1 Space) or ranged (Disadvantage on a Prone target)?
// `ask()` resolves to true (melee), false (ranged) or null (cancelled). Render `dialog` somewhere.
export function useMeleePrompt() {
  const t = useT();
  const [pending, setPending] = useState(null);
  const ask = useCallback(() => new Promise((resolve) => setPending({ resolve })), []);
  const finish = (value) => {
    pending?.resolve(value);
    setPending(null);
  };
  const dialog = pending ? (
    <Dialog title={t('Melee or ranged?')} onClose={() => finish(null)}>
      <p className="mb-3 text-sm" data-testid="melee-question">
        {t('A target is Prone, Paralyzed or Unconscious, and this attack has no Range. Is it a melee or a ranged attack?')}
      </p>
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={btn} data-testid="melee-yes" onClick={() => finish(true)}>
          <div className="font-medium">{t('Melee')}</div>
          <div className="text-xs opacity-70">{t('Advantage against Prone')}</div>
        </button>
        <button type="button" className={btn} data-testid="melee-no" onClick={() => finish(false)}>
          <div className="font-medium">{t('Ranged')}</div>
          <div className="text-xs opacity-70">{t('Disadvantage against Prone')}</div>
        </button>
      </div>
    </Dialog>
  ) : null;
  return { ask, dialog };
}
