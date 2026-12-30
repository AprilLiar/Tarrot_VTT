import { useEffect, useState } from 'react';
import { socket } from '../socket.js';
import { call, useApp } from '../AppContext.jsx';
import Dialog, { btn, btnPrimary } from './Dialog.jsx';
import { useT } from '../i18n.jsx';
import { personName } from '../lib/outcome.js';

// Contested Basic Actions (server/contests.js, 0.2.47): the player of a character someone uses a contested action on (Shove, Grapple,
// Taunt...) is asked which roll to defend with; the user's total is shown, and the user must beat the defence (a tie goes to the
// defender). The GM sees what is waiting and can roll for a player who is not there. Mounted once, in the top bar's shell.
export function ContestInbox() {
  const t = useT();
  const { identity, toast } = useApp();
  const gm = identity?.role === 'gm';
  const [list, setList] = useState([]);
  const [open, setOpen] = useState(null);

  useEffect(() => {
    let alive = true;
    const load = () =>
      call('contest:list').then((r) => {
        if (alive && r.ok) setList(r.contests);
      });
    const onAsk = (a) => {
      setList((l) => [...l.filter((x) => x.id !== a.id), a]);
      if (!gm) setOpen(a.id); // a player's prompt pops up at once
    };
    const onResolved = ({ id }) => {
      setList((l) => l.filter((x) => x.id !== id));
      setOpen((cur) => (cur === id ? null : cur));
    };
    load();
    socket.on('connect', load);
    socket.on('contest:ask', onAsk);
    if (gm) socket.on('contest:pending', onAsk);
    socket.on('contest:resolved', onResolved);
    return () => {
      alive = false;
      socket.off('connect', load);
      socket.off('contest:ask', onAsk);
      socket.off('contest:pending', onAsk);
      socket.off('contest:resolved', onResolved);
    };
  }, [gm]);

  const current = list.find((x) => x.id === open);
  async function answer(choice) {
    const r = await call('contest:answer', { id: current.id, choice });
    if (!r.ok) toast(r.error);
  }
  return (
    <>
      {list.length > 0 && !current && (
        <button className="fixed bottom-44 left-3 z-40 rounded-full bg-amber-700 px-4 py-2 text-sm font-medium shadow-lg" data-testid="contest-badge" onClick={() => setOpen(list[0].id)}>
          {t('Contests waiting: {n}', { n: list.length })}
        </button>
      )}
      {current && (
        <Dialog title={gm ? t('Contest for {name}', { name: current.name }) : t('Contest')} onClose={() => setOpen(null)}>
          <div className="flex flex-col gap-3" data-testid="contest-prompt">
            <p className="text-sm">
              {t('{user} uses {action} on {name}: {total}.', { user: personName(current.userName, t), action: current.actionName, name: current.name, total: current.userTotal })}
            </p>
            <p className="text-xs opacity-70">{t('Defend with one of these. {user} must beat your total; a tie is yours.', { user: personName(current.userName, t) })}</p>
            <div className="flex flex-col gap-2">
              {current.choices.map((c, i) => (
                <button key={`${c.kind}:${c.key}`} className={`${btnPrimary} flex items-center justify-between gap-3`} data-testid="contest-choice" onClick={() => answer(i)}>
                  <span>{t(c.label)}</span>
                  <span className="text-xs opacity-80">{c.expression}</span>
                </button>
              ))}
            </div>
            <div className="flex justify-end">
              <button className={btn} data-testid="contest-later" onClick={() => setOpen(null)}>
                {t('Later')}
              </button>
            </div>
          </div>
        </Dialog>
      )}
    </>
  );
}
