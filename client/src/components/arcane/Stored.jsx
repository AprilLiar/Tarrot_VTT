import { useCallback, useState } from 'react';
import { call, useApp } from '../../AppContext.jsx';
import Dialog, { btn, btnDanger, btnPrimary, input } from '../Dialog.jsx';
import { useAttackRunner } from './useAttackRunner.jsx';
import { useMeleePrompt } from './MeleePrompt.jsx';
import { useT } from '../../i18n.jsx';

// Stored (readied) actions (server/stored.js): Store asks for the trigger ("when the door opens") and pays the AP now; the stored action
// waits on the sheet and the combat card with Release (done now, at whoever is targeted, no AP again) and Cancel (the AP stays spent).

// The trigger question. `ask(name)` resolves to the trigger text, or null when cancelled. Render `dialog` somewhere.
export function useStorePrompt() {
  const t = useT();
  const [pending, setPending] = useState(null); // { name, resolve }
  const [text, setText] = useState('');
  const ask = useCallback((name) => new Promise((resolve) => (setText(''), setPending({ name, resolve }))), []);
  const finish = (value) => {
    pending?.resolve(value);
    setPending(null);
  };
  const dialog = pending ? (
    <Dialog title={t('Store {name}', { name: pending.name })} onClose={() => finish(null)}>
      <div className="flex flex-col gap-3" data-testid="store-prompt">
        <p className="text-sm opacity-80">{t('Its AP is paid now. Release it later, before your next turn starts; unused, it is lost.')}</p>
        <label className="flex flex-col gap-1 text-sm">
          {t('When? (the trigger)')}
          <input className={input} data-testid="store-trigger" autoFocus maxLength={300} value={text} placeholder={t('When an enemy comes through the door')} onChange={(e) => setText(e.target.value)} />
        </label>
        <div className="flex justify-end gap-2">
          <button className={btn} onClick={() => finish(null)}>
            {t('Cancel')}
          </button>
          <button className={btnPrimary} data-testid="store-confirm" onClick={() => finish(text.trim())}>
            {t('Store')}
          </button>
        </div>
      </div>
    </Dialog>
  ) : null;
  return { ask, dialog };
}

// Stores an action of a character: asks the trigger, then `stored:set`. -> true when stored
export function useStore(characterId) {
  const { toast } = useApp();
  const prompt = useStorePrompt();
  const store = async (kind, request, name) => {
    const trigger = await prompt.ask(name);
    if (trigger === null) return false;
    const r = await call('stored:set', { characterId, kind, request, name, trigger });
    if (!r.ok) toast(r.error);
    return r.ok;
  };
  return { store, dialog: prompt.dialog };
}

// The stored action of a character, with Release and Cancel (on the sheet's Battle section and the combat card).
export function StoredBox({ s }) {
  const t = useT();
  const { toast } = useApp();
  const runner = useAttackRunner(s);
  const melee = useMeleePrompt();
  const [busy, setBusy] = useState(false);
  const stored = s.sheet.stored;
  if (!stored) return null;

  async function release() {
    setBusy(true);
    try {
      const req = { ...stored.request, characterId: s.characterId, fromStore: true };
      if (stored.kind === 'attack') return void (await runner.run(req));
      const event = { improvised: 'spontaneous:do', basic: 'basic:use', stance: 'stance:act' }[stored.kind];
      let r = await call(event, req);
      if (r.ok && r.needsMelee) {
        const m = await melee.ask();
        if (m === null) return;
        r = await call(event, { ...req, melee: m });
      }
      if (!r.ok) toast(r.error);
    } finally {
      setBusy(false);
    }
  }
  async function cancel() {
    const r = await call('stored:cancel', { characterId: s.characterId });
    if (!r.ok) toast(r.error);
  }

  return (
    <div className="grim-frame rounded-lg p-3" data-testid="stored-box">
      <div className="grim-h !text-sm">{t('Stored action')}</div>
      <div className="grim-name mt-1" data-testid="stored-name">
        {stored.name}
      </div>
      {stored.trigger && <p className="text-sm opacity-80" data-testid="stored-trigger">{t('When: {trigger}', { trigger: stored.trigger })}</p>}
      <p className="text-xs opacity-60">{t('{n} AP already paid. Release it at whoever is targeted now.', { n: stored.ap })}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <button className={btnPrimary} data-testid="stored-release" disabled={busy || runner.busy} onClick={release}>
          {t('Release now')}
        </button>
        <button className={btnDanger} data-testid="stored-cancel" onClick={cancel}>
          {t('Cancel')}
        </button>
      </div>
      {runner.dialogs}
      {melee.dialog}
    </div>
  );
}
