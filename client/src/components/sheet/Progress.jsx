import { useCallback, useEffect, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { socket } from '../../socket.js';
import { call, useApp } from '../../AppContext.jsx';
import { useT } from '../../i18n.jsx';
import Dialog, { btn, btnDanger, btnPrimary, input } from '../Dialog.jsx';
import { SectionHeading } from '../Heading.jsx';
import { Glyph } from '../Glyph.jsx';
import { NumField } from './fields.jsx';
import { T } from '../../../../shared/localization.js';
import { BARS, DEFAULT_SIZE, GRANT_MAX, SIZE_MAX, barInfo, sheetValue } from '../../../../shared/progress.js';

// Progress (see the README, "Progress"): the points a player character collects toward raising its numbers. The player sees the bars with
// at least 1 point; the GM sees every bar, sets its points, size and growth, adds custom bars and grants points.
const card = 'group-card p-3';
const GROUPS = [
  ['stats', T('Stats')],
  ['defences', T('Stat Defences')],
  ['skills', T('Skills')],
  ['masteries', T('Combat Masteries')],
];

// { bars, custom } of a character (null while loading), following every change.
function useProgress(characterId) {
  const [data, setData] = useState(null);
  const load = useCallback(() => {
    if (characterId == null) return Promise.resolve();
    return call('progress:get', { characterId }).then((r) => r.ok && setData({ characterId, bars: r.bars, custom: r.custom }));
  }, [characterId]);
  useEffect(() => {
    load();
    const onUpdate = (p) => p.characterId === characterId && setData(p);
    socket.on('progress:updated', onUpdate);
    socket.on('connect', load);
    return () => {
      socket.off('progress:updated', onUpdate);
      socket.off('connect', load);
    };
  }, [load, characterId]);
  return data?.characterId === characterId ? data : null;
}

function Bar({ points, size, full }) {
  return (
    <div className="relative h-5 overflow-hidden rounded-md bg-black/40 ring-1 ring-white/10">
      <div className={`absolute inset-y-0 left-0 transition-[width] duration-500 ${full ? 'bg-amber-400' : 'bg-violet-500'}`} style={{ width: `${Math.min(100, (points / size) * 100)}%` }} />
      <div className="relative text-center text-xs font-semibold leading-5 [text-shadow:0_1px_2px_#000]" data-testid="progress-count">
        {points} / {size}
      </div>
    </div>
  );
}

export function Progress({ s }) {
  const t = useT();
  const { identity, toast } = useApp();
  const gm = identity?.role === 'gm';
  const data = useProgress(s.characterId);
  const [dialog, setDialog] = useState(null); // 'grant' | { custom } | { remove }
  const [saves, setSaves] = useState({}); // how often each number was saved: a new field then shows what the points became

  async function send(event, p) {
    const r = await call(event, { characterId: s.characterId, ...p });
    if (!r.ok) toast(r.error);
    return r.ok;
  }
  if (!data) return <p className="p-3 text-sm opacity-60">{t('Loading...')}</p>;
  const empty = !gm && !data.bars.length && !data.custom.length;

  return (
    <div className="flex flex-col gap-4" data-testid="progress">
      {gm && (
        <div className="flex flex-wrap items-center gap-2">
          <button className={btnPrimary} data-testid="progress-grant" onClick={() => setDialog('grant')}>
            {t('Grant points')}
          </button>
          <p className="min-w-0 flex-1 basis-64 text-xs opacity-60">{t('A full bar raises its number by 1 and starts again with the points left over; Growth is added to its size each time. The player sees only bars with at least 1 point.')}</p>
        </div>
      )}
      {empty && (
        <p className={`${card} text-sm opacity-70`} data-testid="progress-empty">
          {t('No progress yet.')}
        </p>
      )}
      {GROUPS.map(([group, title]) => {
        const bars = data.bars.filter((b) => barInfo(b.key)?.group === group);
        if (!bars.length) return null;
        return (
          <section key={group} aria-label={t(title)}>
            <SectionHeading as="h2" icon={TrendingUp}>
              {t(title)}
            </SectionHeading>
            <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3">
              {bars.map((b) => {
                const info = barInfo(b.key);
                const value = sheetValue(s.sheet, b.key);
                const name = t(info.label);
                const edit = async (field, n) => {
                  await send('progress:edit', { key: b.key, [field]: n });
                  const k = `${b.key}.${field}`;
                  setSaves((x) => ({ ...x, [k]: (x[k] ?? 0) + 1 }));
                };
                return (
                  <div key={b.key} className={card} data-testid="progress-bar" data-key={b.key} data-points={b.points} data-size={b.size}>
                    <div className="mb-1 flex items-baseline gap-2">
                      <span className="min-w-0 flex-1 font-medium leading-tight">{name}</span>
                      {gm && value >= info.max && <span className="text-xs text-amber-300">{t('Maximum')}</span>}
                      <span className="text-lg font-semibold" data-testid="progress-value">
                        {value}
                      </span>
                    </div>
                    <Bar points={b.points} size={b.size} />
                    {gm && (
                      <div className="mt-2 grid grid-cols-3 gap-2 text-center">
                        {[
                          ['points', t('Points'), 0],
                          ['size', t('Bar size'), 1],
                          ['step', t('Growth'), 0],
                        ].map(([field, label, min]) => (
                          <div key={field} className="rounded-lg bg-white/5 py-1">
                            <div className="text-[11px] opacity-60">{label}</div>
                            <NumField key={saves[`${b.key}.${field}`] ?? 0} label={`${label}: ${name}`} testId={`progress-${field}`} value={b[field]} min={min} max={SIZE_MAX} onCommit={(n) => edit(field, n)} />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        );
      })}
      {(gm || data.custom.length > 0) && (
        <section aria-label={t('Custom bars')}>
          <SectionHeading as="h2" icon={TrendingUp}>
            {t('Custom bars')}
          </SectionHeading>
          <div className="grid grid-cols-[minmax(0,1fr)] gap-2 sm:grid-cols-2 xl:grid-cols-3">
            {data.custom.map((c) => {
              const full = c.points >= c.size;
              return (
                <div key={c.id} className={card} data-testid="progress-custom" data-name={c.name} data-points={c.points} data-full={full ? 'true' : 'false'}>
                  <div className="mb-1 flex items-baseline gap-2">
                    <span className="min-w-0 flex-1 font-medium leading-tight [overflow-wrap:anywhere]">{c.name}</span>
                    {full && <span className="text-xs font-semibold text-amber-300">{t('Filled')}</span>}
                  </div>
                  <Bar points={c.points} size={c.size} full={full} />
                  {c.description && <p className="mt-2 whitespace-pre-wrap text-xs opacity-70">{c.description}</p>}
                  {gm && (
                    <div className="mt-2 flex flex-wrap gap-2">
                      <button className={`${btn} min-h-9 px-3`} data-testid="progress-custom-edit" onClick={() => setDialog({ custom: c })}>
                        {t('Edit')}
                      </button>
                      <button className={`${btn} min-h-9 px-3`} data-testid="progress-custom-reset" disabled={!c.points} onClick={() => send('progress:custom_save', { id: c.id, points: 0 })}>
                        {t('Reset')}
                      </button>
                      <button className={`${btnDanger} min-h-9 px-3`} data-testid="progress-custom-delete" onClick={() => setDialog({ remove: c })}>
                        {t('Delete')}
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
            {gm && (
              <button className={`${btn} col-span-full`} data-testid="progress-custom-add" onClick={() => setDialog({ custom: null })}>
                {t('Add a custom bar')}
              </button>
            )}
          </div>
        </section>
      )}
      {dialog === 'grant' && <GrantDialog characterId={s.characterId} onClose={() => setDialog(null)} />}
      {dialog?.custom !== undefined && <CustomDialog bar={dialog.custom} save={(p) => send('progress:custom_save', p)} onClose={() => setDialog(null)} />}
      {dialog?.remove && (
        <Dialog title={t('Delete {name}?', { name: dialog.remove.name })} onClose={() => setDialog(null)}>
          <div className="flex justify-end gap-2">
            <button className={btn} onClick={() => setDialog(null)}>
              {t('Cancel')}
            </button>
            <button className={btnDanger} data-testid="progress-custom-delete-yes" onClick={async () => (await send('progress:custom_delete', { id: dialog.remove.id })) && setDialog(null)}>
              {t('Delete')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function CustomDialog({ bar, save, onClose }) {
  const t = useT();
  const [name, setName] = useState(bar?.name ?? '');
  const [description, setDescription] = useState(bar?.description ?? '');
  const [size, setSize] = useState(String(bar?.size ?? DEFAULT_SIZE));
  const [points, setPoints] = useState(String(bar?.points ?? 0));
  const whole = (v) => /^\d+$/.test(v.trim());
  const ok = name.trim() && whole(size) && Number(size) >= 1 && Number(size) <= SIZE_MAX && whole(points) && Number(points) <= SIZE_MAX;
  return (
    <Dialog title={bar ? t('Edit custom bar') : t('New custom bar')} onClose={onClose}>
      <form
        className="flex flex-col gap-3 text-sm"
        onSubmit={async (e) => {
          e.preventDefault();
          if (ok && (await save({ ...(bar ? { id: bar.id, points: Number(points) } : {}), name, description, size: Number(size) }))) onClose();
        }}
      >
        <label className="flex flex-col gap-1">
          {t('Name')}
          <input autoFocus className={input} data-testid="custom-name" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} />
        </label>
        <label className="flex flex-col gap-1">
          {t('Description')}
          <textarea className={`${input} min-h-20`} data-testid="custom-description" value={description} maxLength={500} onChange={(e) => setDescription(e.target.value)} />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="flex flex-col gap-1">
            {t('Points needed')}
            <input className={input} inputMode="numeric" data-testid="custom-size" value={size} onChange={(e) => setSize(e.target.value)} />
          </label>
          {bar && (
            <label className="flex flex-col gap-1">
              {t('Points now')}
              <input className={input} inputMode="numeric" data-testid="custom-points" value={points} onChange={(e) => setPoints(e.target.value)} />
            </label>
          )}
        </div>
        <div className="flex justify-end gap-2">
          <button type="button" className={btn} onClick={onClose}>
            {t('Cancel')}
          </button>
          <button type="submit" className={btnPrimary} data-testid="custom-save" disabled={!ok}>
            {t('Save')}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

// The GM's tool: one player character, points to as many of its values as wanted, granted at once. `characterId`: that character only
// (from its Progress tab); without it the character is picked here (the GM Tools on the Scene page).
export function GrantDialog({ characterId = null, onClose }) {
  const t = useT();
  const { pcs, toast } = useApp();
  const [picked, setPicked] = useState(characterId ?? pcs[0]?.id ?? null);
  const data = useProgress(picked);
  const [sheet, setSheet] = useState(null); // the numbers beside the names
  const [gains, setGains] = useState({}); // key -> points
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    setSheet(null);
    setGains({});
    if (picked != null) call('sheet:get', { characterId: picked }).then((r) => live && r.ok && setSheet({ id: picked, ...r.sheet }));
    const onSheet = (p) => p.characterId === picked && setSheet({ id: picked, ...p.sheet });
    socket.on('sheet:updated', onSheet);
    return () => {
      live = false;
      socket.off('sheet:updated', onSheet);
    };
  }, [picked]);

  const add = (key, n) =>
    setGains((g) => {
      const next = { ...g, [key]: Math.max(0, Math.min(GRANT_MAX, n)) };
      if (!next[key]) delete next[key];
      return next;
    });
  const list = Object.entries(gains).map(([key, points]) => ({ key, points }));
  async function grant() {
    setBusy(true);
    const r = await call('progress:grant', { characterId: picked, gains: list });
    setBusy(false);
    if (!r.ok) return toast(r.error);
    setGains({});
    if (characterId != null) onClose();
    return undefined;
  }

  const ready = data && sheet?.id === picked;
  const wanted = (name) => name.toLowerCase().includes(search.trim().toLowerCase());
  const row = (key, name, value, bar, blocked) => (
    <div key={key} className="flex items-center gap-2 rounded-lg bg-white/5 px-2 py-1" data-testid="grant-row" data-key={key} data-name={name}>
      <div className="min-w-0 flex-1 leading-tight">
        <div className="text-sm font-medium [overflow-wrap:anywhere]">
          {name}
          {value != null && <span className="ml-1.5 opacity-60">{value}</span>}
        </div>
        <div className="text-xs opacity-60">{blocked ?? `${bar.points} / ${bar.size}`}</div>
      </div>
      <button type="button" className={`${btn} min-h-9 !px-2.5`} aria-label={t('Fewer points: {name}', { name })} disabled={!gains[key]} onClick={() => add(key, (gains[key] ?? 0) - 1)}>
        <Glyph name="minus" />
      </button>
      <div className="w-12 rounded-md bg-black/30">
        <NumField label={t('Points: {name}', { name })} testId="grant-points" value={gains[key] ?? 0} min={0} max={GRANT_MAX} disabled={!!blocked} onCommit={(n) => add(key, n)} />
      </div>
      <button type="button" className={`${btn} min-h-9 !px-2.5`} aria-label={t('More points: {name}', { name })} data-testid="grant-more" disabled={!!blocked} onClick={() => add(key, (gains[key] ?? 0) + 1)}>
        <Glyph name="plus" />
      </button>
    </div>
  );

  return (
    <Dialog title={t('Grant points')} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="grant">
        {characterId == null &&
          (pcs.length ? (
            <select className={input} aria-label={t('Player character')} data-testid="grant-pc" value={picked ?? ''} onChange={(e) => setPicked(Number(e.target.value))}>
              {pcs.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          ) : (
            <p className="text-sm opacity-60">{t('There are no player characters yet.')}</p>
          ))}
        {picked != null && <input className={input} placeholder={t('Search')} aria-label={t('Search')} data-testid="grant-search" value={search} onChange={(e) => setSearch(e.target.value)} />}
        {ready && (
          <div className="flex max-h-[50vh] flex-col gap-1 overflow-y-auto">
            {GROUPS.map(([group, title]) => {
              const rows = BARS.filter((b) => b.group === group && wanted(t(b.label)));
              return (
                rows.length > 0 && (
                  <div key={group} className="flex flex-col gap-1">
                    <div className="mt-1 text-xs uppercase tracking-wide opacity-60">{t(title)}</div>
                    {rows.map((b) => {
                      const value = sheetValue(sheet, b.key);
                      return row(b.key, t(b.label), value, data.bars.find((x) => x.key === b.key), value >= b.max ? t('Maximum') : null);
                    })}
                  </div>
                )
              );
            })}
            {data.custom.some((c) => wanted(c.name)) && <div className="mt-1 text-xs uppercase tracking-wide opacity-60">{t('Custom bars')}</div>}
            {data.custom.filter((c) => wanted(c.name)).map((c) => row(c.id, c.name, null, c, c.points >= c.size ? t('Filled') : null))}
          </div>
        )}
        <div className="flex items-center justify-end gap-2">
          <span className="min-w-0 flex-1 text-sm opacity-70" data-testid="grant-summary">
            {list.length > 0 && t('Points in all: {n}', { n: list.reduce((n, g) => n + g.points, 0) })}
          </span>
          <button className={btn} onClick={onClose}>
            {t('Close')}
          </button>
          <button className={btnPrimary} data-testid="grant-do" disabled={!list.length || busy} onClick={grant}>
            {t('Grant')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
