import { useEffect, useState } from 'react';
import { call } from '../../AppContext.jsx';
import { useT } from '../../i18n.jsx';
import { usePlainName } from '../../lib/names.js';
import { EffectIcon, StatusIcon } from './StatusIcon.jsx';
import { statusInfo, DURATION_LABELS } from '../../../../shared/statuses.js';
import { effectSummary } from '../effects/effectText.js';

// What is on the clicked token (see the README, "Reading a token"), for everybody and on anybody's token: a column of small squares at the top
// right of the map, one per status, running Effect, Effect of an equipped item and open wound. Hovering a square, or a tap on it, shows its text.
const full = { position: 'absolute', inset: '6%', width: '88%', height: '88%' };
const RIM = { status: 'border-amber-400/70', effect: 'border-lime-400/70', item: 'border-sky-400/70', wound: 'border-red-500/80' };

// `shift`: the turn order stands at the right edge, so the column goes beside it. `low`: under the GM's buttons of that corner.
export function TokenInfo({ token, shift, low }) {
  const t = useT();
  const plainName = usePlainName();
  const [info, setInfo] = useState(null);
  const [hover, setHover] = useState(null); // the square under the mouse
  const [pinned, setPinned] = useState(null); // the square tapped or clicked
  const signature = JSON.stringify([token.statuses, token.effects]);

  useEffect(() => {
    let alive = true;
    call('token:info', { tokenId: token.id }).then((r) => alive && setInfo(r.ok ? { id: token.id, ...r.info } : null));
    return () => {
      alive = false;
    };
  }, [token.id, signature]);
  useEffect(() => {
    setHover(null);
    setPinned(null);
  }, [token.id]);

  if (info?.id !== token.id) return null;
  const items = [
    ...info.statuses.map((s) => ({ key: `s:${s.key}`, kind: 'status', s })),
    ...info.effects.map((e) => ({ key: `e:${e.id}`, kind: e.wound ? 'wound' : e.item ? 'item' : 'effect', e })),
  ];
  const shown = items.find((x) => x.key === (hover ?? pinned)) ?? null;

  return (
    <div className={`pointer-events-none absolute z-[45] flex items-start gap-2 ${shift ? 'right-[17rem]' : 'right-2'} ${low ? 'top-28' : 'top-16'}`} data-testid="token-info" data-name={token.name} data-no-pan>
      {shown && <InfoText item={shown} />}
      <div className="pointer-events-auto flex max-h-[60dvh] w-14 flex-col items-center gap-1 overflow-y-auto rounded-xl bg-black/60 p-1.5 backdrop-blur [scrollbar-width:thin]" role="group" aria-label={t('Effects on {name}', { name: token.name })}>
        <span className="line-clamp-2 w-full text-center text-[10px] leading-tight opacity-80 [overflow-wrap:anywhere]">{plainName(token)}</span>
        {items.map((x) => (
          <button
            key={x.key}
            type="button"
            className={`relative h-10 w-10 shrink-0 rounded-md border-2 bg-white/15 ${RIM[x.kind]} ${shown === x ? 'ring-2 ring-white' : ''}`}
            data-testid="token-info-square"
            data-kind={x.kind}
            data-pinned={pinned === x.key ? 'true' : 'false'}
            onPointerEnter={(e) => e.pointerType === 'mouse' && setHover(x.key)}
            onPointerLeave={() => setHover(null)}
            onClick={() => setPinned(pinned === x.key ? null : x.key)}
          >
            {x.kind === 'status' ? <StatusIcon statusKey={x.s.key} stacks={x.s.stacks} style={full} /> : <EffectIcon effect={{ name: x.kind === 'wound' ? t(x.e.name) : x.e.name, icon: x.kind === 'wound' ? 'crossed-bones' : x.e.icon }} style={full} />}
          </button>
        ))}
        {!items.length && <span className="px-0.5 pb-1 text-center text-[10px] leading-tight opacity-60">{t('No effects')}</span>}
      </div>
    </div>
  );
}

function InfoText({ item }) {
  const t = useT();
  const KIND = { status: t('Status'), effect: t('Effect'), item: t('Effect of an equipped item'), wound: t('Wound') };
  let title;
  let text;
  let notes;
  if (item.kind === 'status') {
    const info = statusInfo(item.s.key);
    title = info.stackable ? `${t(info.name)} ${item.s.stacks}` : t(info.name);
    text = t(info.text).replaceAll(/\bX\b/g, String(item.s.stacks));
    notes = item.s.groups.map((g) =>
      [g.stacks > 1 && item.s.groups.length > 1 ? `${g.stacks}x` : null, t(DURATION_LABELS[g.duration]), g.duration === 'minute' && g.rounds != null ? t('{n} rounds left', { n: g.rounds }) : null, g.duration === 'repeated' && g.dc != null ? t('Save DC {n} at the end of each turn', { n: g.dc }) : null].filter(Boolean).join(', '),
    );
  } else {
    const e = item.e;
    title = item.kind === 'wound' ? t(e.name) : e.name;
    text = item.kind === 'wound' ? t(e.description) : e.description;
    notes = [effectSummary(e, t), e.duration === 'minute' && e.rounds != null ? t('{n} rounds left', { n: e.rounds }) : null].filter(Boolean);
  }
  return (
    <div className="grim-dialog pointer-events-auto max-h-[60dvh] w-64 overflow-y-auto rounded-xl p-3 text-sm shadow-xl max-sm:fixed max-sm:inset-x-3 max-sm:bottom-20 max-sm:w-auto" data-testid="token-info-text">
      <div className="font-semibold leading-tight">{title}</div>
      <div className="mb-1 text-[11px] uppercase tracking-wide opacity-60">{KIND[item.kind]}</div>
      {text && <p className="whitespace-pre-wrap">{text}</p>}
      {notes.map((n, i) => (
        <p key={i} className="mt-1 text-xs opacity-75">
          {n}
        </p>
      ))}
    </div>
  );
}
