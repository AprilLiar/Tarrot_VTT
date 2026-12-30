import { useState } from 'react';
import Dialog, { btn, btnDanger } from './Dialog.jsx';
import { useApp } from '../AppContext.jsx';
import { useT } from '../i18n.jsx';

// Asks before something is deleted for good. `ask({ title, text, label?, run })`: `run` (async, -> the server's answer) is called on Yes.
// Render `dialog` somewhere.
export function useConfirm() {
  const t = useT();
  const { toast } = useApp();
  const [asked, setAsked] = useState(null);
  const [busy, setBusy] = useState(false);
  const close = () => setAsked(null);
  async function yes() {
    setBusy(true);
    const r = await asked.run();
    setBusy(false);
    if (r?.ok === false) toast(r.error);
    close();
  }
  const dialog = asked ? (
    <Dialog title={asked.title ?? t('Delete')} onClose={close}>
      <p className="mb-3 text-sm" data-testid="confirm-text">
        {asked.text}
      </p>
      <div className="flex justify-end gap-2">
        <button type="button" className={btn} data-testid="confirm-no" onClick={close}>
          {t('Cancel')}
        </button>
        <button type="button" className={btnDanger} data-testid="confirm-yes" disabled={busy} onClick={yes}>
          {asked.label ?? t('Delete')}
        </button>
      </div>
    </Dialog>
  ) : null;
  return { ask: setAsked, dialog };
}
