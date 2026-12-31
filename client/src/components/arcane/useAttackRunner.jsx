import { useRef, useState } from 'react';
import { useOnce } from '../../lib/useOnce.js';
import { call, useApp } from '../../AppContext.jsx';
import Dialog, { btn, btnPrimary } from '../Dialog.jsx';
import { useHelpPrompt } from '../HelpDice.jsx';
import { useCalledShot } from '../body/CalledShotDialog.jsx';
import { useMeleePrompt } from './MeleePrompt.jsx';
import { useT } from '../../i18n.jsx';

// Makes an attack for a character: the Help Dice question, the called-shot popup (one target with a body), `attack:roll`, and the warning when a target is out of range.
// Shared by the Arcane footer (Done) and the Attack Presets. `run(request, onSent)` takes the body of `attack:roll` (see
// attackDraft.js); `onSent` is called once the attack was made. Render `dialogs` somewhere.
export function useAttackRunner(s) {
  const t = useT();
  const { toast } = useApp();
  const helpPrompt = useHelpPrompt(s.sheet.helpDice);
  const calledShot = useCalledShot();
  const meleePrompt = useMeleePrompt();
  const once = useOnce(); // a double click makes one attack
  const onceMore = useOnce(); // and one on "Attack anyway" too
  const [busy, setBusy] = useState(false);
  const [far, setFar] = useState(null); // { range, targets: [{ name, distance }] }
  const held = useRef(null); // { request, help, onSent }, kept while a range warning is answered

  async function send(confirmRange) {
    const { request, help, onSent } = held.current;
    const r = await call('attack:roll', { characterId: s.characterId, ...request, help, confirmRange });
    if (!r.ok) return toast(r.error);
    if (r.needsMelee) {
      // No weapon Range and a Prone, Paralyzed or Unconscious target: melee or ranged?
      const melee = await meleePrompt.ask();
      if (melee === null) return (held.current = null);
      held.current.request = { ...request, melee };
      return send(confirmRange);
    }
    if (r.needsConfirm) return setFar(r.needsConfirm);
    held.current = null;
    setFar(null);
    onSent?.();
  }

  const run = (request, onSent) =>
    once(async () => {
      setBusy(true);
      try {
        await prepare(request, onSent);
      } finally {
        setBusy(false);
      }
    });
  async function prepare(request, onSent) {
    // In a fight a Manifestation is cast first and released later (server/casting.js); outside one it is used now.
    if (request.weapon?.kind === 'manifestation' && !request.release) {
      const r = await call('manifest:cast', { characterId: s.characterId, manifestationId: request.weapon.manifestationId });
      if (!r.ok) return toast(r.error);
      if (!r.now) return onSent?.();
    }
    const help = await helpPrompt.ask();
    if (help === null) return; // cancelled: no attack
    // One target with a body: where to strike it (a called shot) or a generic attack.
    const r = await call('body:aim', { characterId: s.characterId });
    let aimed = null;
    if (r.ok && r.aim) {
      aimed = await calledShot.ask(r.aim);
      if (aimed === undefined) return; // cancelled
    }
    held.current = { request: { ...request, calledShot: aimed }, help, onSent };
    await send(false);
  }

  const dialogs = (
    <>
      {helpPrompt.dialog}
      {calledShot.dialog}
      {meleePrompt.dialog}
      {far && (
        <Dialog title={t('Out of range')} onClose={() => setFar(null)}>
          <p className="mb-3 text-sm" data-testid="range-warning">
            {t('Some targets are farther than the weapon\'s range of {range} Spaces: {list}. The range is only a suggestion. Attack anyway?', {
              range: far.range,
              list: far.targets.map((x) => t('{name} ({n} Spaces)', { name: x.name, n: x.distance })).join(', '),
            })}
          </p>
          <div className="flex justify-end gap-2">
            <button className={btn} onClick={() => setFar(null)}>
              {t('No')}
            </button>
            <button className={btnPrimary} data-testid="range-yes" onClick={() => onceMore(() => send(true))}>
              {t('Attack anyway')}
            </button>
          </div>
        </Dialog>
      )}
    </>
  );

  return { run, busy, dialogs };
}
