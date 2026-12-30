import { useEffect, useState } from 'react';
import { socket } from '../socket.js';
import { call, useApp } from '../AppContext.jsx';
import Dialog, { btn, btnPrimary } from './Dialog.jsx';
import ActionBuilder from './arcane/ActionBuilder.jsx';
import { useSheet } from './sheet/useSheet.js';
import { useT } from '../i18n.jsx';
import { personName } from '../lib/outcome.js';

// Opportunity Attacks (server/reactions.js): when a character leaves the reach of a character of the other side on its own turn, each
// one who may react is asked. A player sees the prompt of their own character, the GM every prompt (they answer for the NPCs and can
// pass for a player who is away). Attack opens the Action Builder aimed at the one leaving; the attack, or Pass, answers it, and the
// move goes on once everyone answered. Mounted once, in the shell.
export function ReactionInbox() {
  const t = useT();
  const { identity, toast } = useApp();
  const gm = identity?.role === 'gm';
  const mine = identity?.role === 'player' ? identity.characterId : null;
  const [offers, setOffers] = useState([]);
  const [attacking, setAttacking] = useState(null); // { offer, characterId }

  useEffect(() => {
    let alive = true;
    const load = () => call('reaction:list').then((r) => alive && r.ok && setOffers(r.reactions));
    const onOffer = (o) => setOffers((list) => [...list.filter((x) => x.id !== o.id), o]);
    const onDone = ({ id }) => setOffers((list) => list.filter((x) => x.id !== id));
    load();
    socket.on('connect', load);
    socket.on('reaction:offer', onOffer);
    socket.on('reaction:done', onDone);
    return () => {
      alive = false;
      socket.off('connect', load);
      socket.off('reaction:offer', onOffer);
      socket.off('reaction:done', onDone);
    };
  }, []);

  // One row per character still to answer that this viewer answers for.
  const rows = offers.flatMap((o) => o.waiting.filter((w) => gm || w.characterId === mine).map((w) => ({ offer: o, ...w })));
  async function pass(row) {
    const r = await call('reaction:answer', { id: row.offer.id, characterId: row.characterId });
    if (!r.ok) toast(r.error);
  }
  async function attack(row) {
    // Aim at the one leaving, then build the attack.
    await call('battle:target', { characterId: row.characterId, tokenId: row.offer.tokenId, only: true });
    setAttacking({ offer: row.offer, characterId: row.characterId });
  }

  return (
    <>
      {rows.length > 0 && !attacking && (
        <Dialog title={t('Opportunity Attack')} onClose={() => {}}>
          <div className="flex flex-col gap-3" data-testid="reaction-prompt">
            {rows.map((row) => (
              <div key={`${row.offer.id}:${row.characterId}`} className="group-card p-3" data-testid="reaction-row" data-character={row.characterId}>
                <p className="text-sm">
                  {t('{target} leaves the reach of {name}. Make an Opportunity Attack?', { target: personName(row.offer.targetName, t), name: row.name })}
                </p>
                {row.offer.disengage && <p className="mt-1 text-xs opacity-70">{t('It Disengaged: the attack has Disadvantage.')}</p>}
                <div className="mt-2 flex justify-end gap-2">
                  <button className={btn} data-testid="reaction-pass" onClick={() => pass(row)}>
                    {gm && row.characterId !== mine ? t('Pass for {name}', { name: row.name }) : t('Pass')}
                  </button>
                  <button className={btnPrimary} data-testid="reaction-attack" onClick={() => attack(row)}>
                    {t('Attack')}
                  </button>
                </div>
              </div>
            ))}
          </div>
        </Dialog>
      )}
      {attacking && <ReactionAttack {...attacking} onClose={() => setAttacking(null)} />}
    </>
  );
}

function ReactionAttack({ offer, characterId, onClose }) {
  const sheet = useSheet(characterId);
  if (!sheet.data) return null;
  const s = { sheet: sheet.data.sheet, character: sheet.data.character, set: sheet.set, list: sheet.list, roll: sheet.roll, characterId };
  return <ActionBuilder s={s} reaction={offer.id} onClose={onClose} />;
}
