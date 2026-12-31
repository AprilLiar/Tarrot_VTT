import { call, useApp } from '../AppContext.jsx';
import { useConfirm } from '../components/Confirm.jsx';
import { useT } from '../i18n.jsx';

// Ends the active turn. A Manifestation that is ready and not released is lost with it, so that is asked first. Render `dialog` somewhere.
export function useEndTurn() {
  const t = useT();
  const { toast } = useApp();
  const confirm = useConfirm();
  async function endTurn(tokenId) {
    const r = await call('combat:next', { tokenId });
    if (!r.ok) toast(r.error);
    else if (r.needsConfirm) {
      confirm.ask({
        title: t('Manifestation not released'),
        text: t('{name} is ready and will be lost when this turn ends. End it anyway?', { name: r.needsConfirm.manifestation }),
        label: t('End turn'),
        run: () => call('combat:next', { tokenId, confirmLost: true }),
      });
    }
  }
  return { endTurn, dialog: confirm.dialog };
}
