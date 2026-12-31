import { useMemo, useState } from 'react';
import { RestoreList, formToRestore, restoreToForm, restoreValid } from './RestoreFields.jsx';
import { ListSkeleton } from '../Skeleton.jsx';
import { call, useApp } from '../../AppContext.jsx';
import { btn, btnDanger, btnPrimary, input } from '../Dialog.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { IntInput } from '../sheet/fields.jsx';
import { statusesValid } from '../StatusSetup.jsx';
import { AutoCrit, CostFields, DiceList, StatusList, UniqueList, costToForm, costValid, formToCost, isNum } from './editors.jsx';
import { bandParts, costParts } from './summaries.js';
import { EffectRefs, ToWhom } from '../effects/EffectRefs.jsx';
import { EffectDialog, effectSummary } from '../effects/EffectEditor.jsx';
import { useEffectLibrary } from '../effects/useEffectLibrary.js';
import { useOwnEffects } from '../effects/ownEffects.js';
import { useStances } from './useStances.js';
import { Blurred, LockIcon, useLocks } from './Locks.jsx';
import { ZODIAC, BANDS, SIGN_VIBES, blankEffect, groupTable } from '../../../../shared/stances.js';
import { canUseStance, isIarch } from '../../../../shared/races.js';
import { STONES, stoneInfo } from '../../../../shared/spells.js';
import * as D from '../../../../shared/rules-data.js';
import { useT } from '../../i18n.jsx';
import { useOnce } from '../../lib/useOnce.js';
import { useIsPhone } from '../../lib/useMedia.js';
import { useStore } from './Stored.jsx';
import { Segmented } from '../Segmented.jsx';
import { T } from '../../../../shared/localization.js';

// The Stances tab: the twelve signs, and for each a tree of Stances with a table of what each Stance roll does.
// `s` is the character (its attack draft picks a Stance here); without it (the GM's general tab) it only edits.

const card = 'group-card p-3';
const label = 'flex flex-col gap-1 text-sm';
const RING = 84; // distance between rings of the tree
const NODE = 27; // radius of a circle in the tree
const signOf = (sign) => STONES.find((x) => x.sign === sign);

// The circle of a Stance: the sign in its colour.
function Glyph({ sign, color, size = 56 }) {
  return (
    <span className="flex shrink-0 items-center justify-center rounded-full bg-[#14111d] text-3xl" style={{ width: size, height: size, border: `3px solid ${color}`, color }}>
      {signOf(sign).glyph}
    </span>
  );
}

export default function Stances({ s, draft, setDraft }) {
  const t = useT();
  const { identity } = useApp();
  const gm = identity.role === 'gm';
  const { stances, vibes, ready } = useStances();
  const { has, locking, toggle } = useLocks();
  const [open, setOpen] = useState(null); // the sign whose tree is shown
  const phone = useIsPhone();
  if (!ready) return <ListSkeleton rows={3} />;
  // A locked Zodiac is a blur for players (the server does not even send its Stances).
  if (open && !gm && has(`stances:${open}`)) {
    return (
      <div className="flex flex-col gap-3">
        <button className={`${btn} self-start`} data-testid="stance-back" onClick={() => setOpen(null)}>
          {t('Back')}
        </button>
        <Blurred />
      </div>
    );
  }
  if (open) return <Tree sign={open} all={stances.filter((x) => x.sign === open)} vibes={vibes} s={s} draft={draft} setDraft={setDraft} gm={gm} onBack={() => setOpen(null)} />;

  const info = (x) => {
    const base = stances.find((st) => st.id === `base:${x.sign}`);
    return { color: base?.color ?? '#ffffff', count: stances.filter((st) => st.sign === x.sign && st.parentId).length, vibe: vibes[x.sign] ?? t(SIGN_VIBES[x.sign]) };
  };
  const pick = (sign) => (locking ? toggle(`stances:${sign}`) : setOpen(sign));
  return <ZodiacWheel info={info} pick={pick} has={has} locking={locking} phone={phone} own={s?.sheet.zodiac ?? null} />;
}

// The twelve signs around a gilded wheel: a medallion for each in the order of the zodiac, starting with Aries at the top. The centre
// tells the sign under the pointer (or the keyboard focus): its glyph, name, vibe and how many variations it has. The sign opposite to it is marked
// red, its two neighbours lightly. On a phone (0.2.63) the first tap shows a sign and a second tap on it opens it.
function ZodiacWheel({ info, pick, has, locking, phone, own }) {
  const t = useT();
  const [hover, setHover] = useState(null);
  const resting = hover ? null : own; // the character's own sign is marked while no other is, in a look of its own
  const shown = hover || resting ? signOf(hover ?? resting) : null;
  const about = shown ? info(shown) : null;
  const at = ZODIAC.indexOf(hover);
  const across = (i) => (at < 0 ? undefined : { 6: 'strong', 5: 'near', 7: 'near' }[(i - at + 12) % 12]);
  const tap = (sign) => {
    if (phone && !locking && hover !== sign) return setHover(sign);
    if (phone) setHover(sign);
    pick(sign);
  };
  return (
    <div className="zodiac-wheel" data-testid="stances-list">
      <svg className="zodiac-rings" viewBox="0 0 200 200" aria-hidden="true">
        <circle cx="100" cy="100" r="98" strokeWidth="0.8" />
        <circle cx="100" cy="100" r="95.5" strokeWidth="0.35" />
        <circle cx="100" cy="100" r="58" strokeWidth="0.8" />
        <circle cx="100" cy="100" r="55.5" strokeWidth="0.35" />
        <circle cx="100" cy="100" r="77" strokeWidth="0.25" strokeDasharray="0.6 2.2" />
        {ZODIAC.map((_, i) => {
          const a = ((i * 30 - 75) * Math.PI) / 180; // between two signs
          return <line key={i} x1={100 + Math.cos(a) * 58} y1={100 + Math.sin(a) * 58} x2={100 + Math.cos(a) * 95.5} y2={100 + Math.sin(a) * 95.5} strokeWidth="0.35" />;
        })}
        {Array.from({ length: 72 }, (_, i) => {
          const a = (i * 5 * Math.PI) / 180;
          const long = i % 6 === 0;
          return <line key={`t${i}`} x1={100 + Math.cos(a) * 95.5} y1={100 + Math.sin(a) * 95.5} x2={100 + Math.cos(a) * (long ? 92.5 : 94)} y2={100 + Math.sin(a) * (long ? 92.5 : 94)} strokeWidth="0.3" />;
        })}
      </svg>
      <div className="zodiac-centre" aria-live="polite">
        {shown ? (
          <>
            <span className="zodiac-centre-glyph" style={{ color: resting ? '#f1d78a' : about.color }}>{shown.glyph}</span>
            <span className="grim-name !text-2xl">{t(shown.name)}</span>
            <span className="text-sm opacity-75">{about.vibe}</span>
            {about.count > 0 && <span className="text-xs opacity-60">{t('Variations: {n}', { n: about.count })}</span>}
            {resting && <span className="zodiac-own-note" data-testid="zodiac-own">{t('Own sign')}</span>}
            {phone && !locking && !resting && <span className="text-[11px] font-semibold text-amber-200" data-testid="zodiac-again">{t('Tap again to open')}</span>}
          </>
        ) : (
          <>
            <span className="grim-heading !text-xl justify-center after:!hidden">{t('Stances')}</span>
            <span className="text-sm opacity-70">{t('Choose a sign to see its Stances.')}</span>
          </>
        )}
      </div>
      {ZODIAC.map(signOf).map((x, i) => {
        const a = ((i * 30 - 90) * Math.PI) / 180;
        const { color } = info(x);
        return (
          <button
            key={x.sign}
            className={`zodiac-sign ${locking ? 'locking' : ''}`}
            style={{ left: `${50 + Math.cos(a) * 38.5}%`, top: `${50 + Math.sin(a) * 38.5}%`, '--sign': color }}
            data-testid={`stance-sign-${x.sign}`}
            data-locked={has(`stances:${x.sign}`) ? 'true' : 'false'}
            data-shown={hover === x.sign ? 'true' : undefined}
            data-across={across(i)}
            data-own={resting === x.sign ? 'true' : undefined}
            aria-label={t(x.name)}
            {...(phone ? {} : { onPointerEnter: () => setHover(x.sign), onPointerLeave: () => setHover(null), onFocus: () => setHover(x.sign), onBlur: () => setHover(null) })}
            onClick={() => tap(x.sign)}
          >
            <span className="zodiac-medal">{x.glyph}</span>
            <span className="zodiac-label">{t(x.name)}</span>
            {has(`stances:${x.sign}`) && (
              <span className="zodiac-lock">
                <LockIcon size={14} />
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ---- The tree of one sign ------------------------------------------------------------------------------

// Positions the Stances in rings around the base: every Stance gets a slice of the circle in proportion to how
// many Stances hang under it. A Stance whose parent is hidden from this viewer hangs from the base.
function layout(all) {
  const root = all.find((x) => !x.parentId);
  if (!root) return { pos: new Map(), size: 0 };
  const ids = new Set(all.map((x) => x.id));
  const kids = new Map(all.map((x) => [x.id, []]));
  for (const x of all) if (x.parentId) kids.get(ids.has(x.parentId) ? x.parentId : root.id).push(x);
  const leaves = (id) => (kids.get(id).length ? kids.get(id).reduce((n, k) => n + leaves(k.id), 0) : 1);
  const pos = new Map();
  let depth = 0;
  const place = (node, a0, a1, d) => {
    depth = Math.max(depth, d);
    const mid = (a0 + a1) / 2;
    pos.set(node.id, d === 0 ? { x: 0, y: 0 } : { x: Math.cos(mid) * d * RING, y: Math.sin(mid) * d * RING });
    let from = a0;
    for (const k of kids.get(node.id)) {
      const span = ((a1 - a0) * leaves(k.id)) / leaves(node.id);
      place(k, from, from + span, d + 1);
      from += span;
    }
  };
  place(root, -Math.PI / 2, (3 * Math.PI) / 2, 0);
  return { pos, root, size: depth * RING + NODE + 14 };
}

function Tree({ sign, all, vibes, s, draft, setDraft, gm, onBack }) {
  const t = useT();
  const once = useOnce(); // a double click acts once
  const { toast } = useApp();
  const [picked, setPicked] = useState(`base:${sign}`);
  const [dialog, setDialog] = useState(null); // { edit } | { add: parent } | { remove } | { vibe: true }
  const storer = useStore(s?.characterId ?? null);
  const { pos, size } = useMemo(() => layout(all), [all]);
  const byId = new Map(all.map((x) => [x.id, x]));
  const current = byId.get(picked) ?? byId.get(`base:${sign}`);
  const characterId = s?.characterId;
  // For a character: the Stance can be used once learned (a GM looks at the full list of who learned it).
  const learned = (st) => (s ? (gm ? canUseStance(st, characterId, s.sheet) : st.usable) : true);
  const vibe = vibes[sign] ?? t(SIGN_VIBES[sign]);
  const chosen = current && draft?.stance === current.id;

  return (
    <div className="flex flex-col gap-3" data-testid="stance-tree">
      {storer.dialog}
      <div className="flex items-center gap-2">
        <button className={btn} data-testid="stance-back" onClick={onBack}>
          {t('Back')}
        </button>
        <div className="min-w-0 flex-1">
          <div className="grim-name !text-2xl">{t(stoneInfo(sign).name)}</div>
          <div className="text-sm opacity-70" data-testid="stance-vibe">
            {vibe}
          </div>
        </div>
        {gm && (
          <button className={btn} data-testid="stance-vibe-edit" onClick={() => setDialog({ vibe: true })}>
            {t('Edit vibe')}
          </button>
        )}
      </div>

      {!current ? (
        <p className={`${card} text-sm opacity-70`}>{t('You have not seen this Stance yet.')}</p>
      ) : (
        <div className="grid gap-3 lg:grid-cols-2 lg:items-start">
          <svg viewBox={`${-size} ${-size} ${size * 2} ${size * 2}`} className="mx-auto w-full" style={{ maxHeight: '26rem' }} role="img" aria-label={t('Stance tree')}>
            {all.map((x) => {
              const p = pos.get(x.id);
              const parent = x.parentId ? (pos.get(x.parentId) ?? pos.get(`base:${sign}`)) : null;
              return parent ? <line key={`l-${x.id}`} x1={parent.x} y1={parent.y} x2={p.x} y2={p.y} stroke="#e2e8f0" strokeOpacity="0.5" strokeWidth="2" /> : null;
            })}
            {all.map((x) => {
              const p = pos.get(x.id);
              const dim = s ? !learned(x) : false; // known but not learned: greyed out and half transparent
              return (
                <g key={x.id} transform={`translate(${p.x} ${p.y})`} data-testid="stance-node" data-id={x.id} data-name={x.name} data-dim={dim ? 'true' : 'false'} style={{ cursor: 'pointer', opacity: dim ? 0.45 : 1 }} onClick={() => setPicked(x.id)}>
                  <circle r={NODE} fill="#14111d" stroke={dim ? '#94a3b8' : x.color} strokeWidth="4" />
                  {picked === x.id && <circle r={NODE + 6} fill="none" stroke="#fff" strokeWidth="2.5" strokeDasharray="5 4" />}
                  <text textAnchor="middle" dominantBaseline="central" fontSize="30" fill={dim ? '#94a3b8' : x.color}>
                    {signOf(x.sign).glyph}
                  </text>
                </g>
              );
            })}
          </svg>

          <div className={card} data-testid="stance-detail" data-id={current.id}>
            <div className="flex items-center gap-2">
              <Glyph sign={sign} color={current.color} size={44} />
              <div className="min-w-0 flex-1">
                <div className="grim-name truncate !text-xl" data-testid="stance-name">
                  {current.name}
                </div>
                <div className="text-xs opacity-70" data-testid="stance-state">
                  {s ? (learned(current) ? (isIarch(s.sheet) ? t('Iarch: always the last band, no roll') : t('Learned')) : isIarch(s.sheet) ? t('Not the Zodiac of this Iarch') : t('Known, not learned')) : current.known ? t('Known by characters') : t('Hidden from players')}
                </div>
              </div>
            </div>
            {current.description && <p className="mt-2 whitespace-pre-wrap text-sm opacity-80">{current.description}</p>}
            {costParts(current.cost, t).length > 0 && (
              <p className="mt-2 text-sm" data-testid="stance-cost">
                {t('Cost: {list}', { list: costParts(current.cost, t).join(', ') })}
              </p>
            )}
            <p className="mt-2 text-xs opacity-70" data-testid="stance-kind" data-kind={current.kind}>
              {current.kind === 'action' ? t('An action on its own: roll, then the band reached applies.') : t('Used with an attack: the band reached joins the attack.')}
            </p>
            <BandTable table={current.table} action={current.kind === 'action'} />
            <div className="mt-3 flex flex-wrap gap-2">
              {s && learned(current) && current.kind !== 'action' && (
                <button className={`${btn} ${chosen ? 'grim-btn-main' : 'grim-btn'}`} data-testid="stance-use" aria-pressed={chosen} onClick={() => setDraft({ ...draft, stance: chosen ? null : current.id })}>
                  {chosen ? t('Chosen for the attack') : t('Use in attack')}
                </button>
              )}
              {s && learned(current) && current.kind === 'action' && (
                <button
                  className={`${btn} grim-btn-main`}
                  data-testid="stance-act"
                  onClick={() =>
                    once(async () => {
                      const r = await call('stance:act', { characterId, stanceId: current.id });
                      if (!r.ok) toast(r.error);
                    })
                  }
                >
                  {costParts(current.cost, t).length ? t('Use ({cost})', { cost: costParts(current.cost, t).join(', ') }) : t('Use')}
                </button>
              )}
              {s && learned(current) && current.kind === 'action' && (
                <button className={`${btn} grim-btn`} data-testid="stance-store" onClick={() => storer.store('stance', { stanceId: current.id }, current.name)}>
                  {t('Store')}
                </button>
              )}
              {gm && (
                <>
                  <button className={btn} data-testid="stance-edit" onClick={() => setDialog({ edit: current })}>
                    {t('Edit')}
                  </button>
                  <button className={btn} data-testid="stance-add" onClick={() => setDialog({ add: current })}>
                    {t('Add variation')}
                  </button>
                  {current.parentId && (
                    <button className={btnDanger} data-testid="stance-delete" onClick={() => setDialog({ remove: current })}>
                      {t('Delete')}
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {dialog?.vibe && <VibeDialog sign={sign} current={vibes[sign] ?? ''} onClose={() => setDialog(null)} />}
      {dialog?.edit && <StanceDialog sign={sign} stance={dialog.edit} onClose={() => setDialog(null)} />}
      {dialog?.add && <StanceDialog sign={sign} parent={dialog.add} stance={null} onClose={() => setDialog(null)} onDone={(st) => setPicked(st.id)} />}
      {dialog?.remove && (
        <FormDialog
          title={t('Delete Stance')}
          submitLabel={t('Delete')}
          danger
          onClose={() => setDialog(null)}
          run={async () => {
            const r = await call('stance:delete', { id: dialog.remove.id });
            if (r.ok) setPicked(`base:${sign}`);
            else toast(r.error);
            return r;
          }}
        >
          <p className="text-sm">{t('Delete {name} and every variation hanging from it? This cannot be undone.', { name: dialog.remove.name })}</p>
        </FormDialog>
      )}
    </div>
  );
}

// The table of a Stance: one row per band; a "-" row is merged into the cell above it.
function BandTable({ table, action = false }) {
  const t = useT();
  const globals = useEffectLibrary();
  const own = useOwnEffects();
  const nameOf = (id) => [...globals, ...own].find((e) => e.id === id)?.name ?? t('(missing Effect)');
  const groups = groupTable(table);
  return (
    <table className="grim-table mt-3 w-full border-collapse text-sm" data-testid="band-table">
      <thead>
        <tr className="text-left text-xs uppercase tracking-wide opacity-60">
          <th className="w-28 py-1 pr-2">{t('Stance roll')}</th>
          <th className="py-1">{t('Effect')}</th>
        </tr>
      </thead>
      <tbody>
        {groups.flatMap((g) =>
          Array.from({ length: g.span }, (_, k) => {
            const i = g.from + k;
            const parts = bandParts(g.effect, t, nameOf, action);
            return (
              <tr key={i} className="border-t border-white/10" data-testid="band-row" data-band={BANDS[i].id}>
                <td className="py-1 pr-2 align-top opacity-80">{t(BANDS[i].label)}</td>
                {k === 0 && (
                  <td className="border-l border-white/10 py-1 pl-2 align-middle" rowSpan={g.span} data-testid="band-effect" data-span={g.span}>
                    {parts.length ? parts.join('; ') : <span className="opacity-50">{t('No effect')}</span>}
                    {g.effect.unique.map((u, j) =>
                      u.text ? (
                        <div key={j} className="mt-1 text-xs opacity-70">
                          {u.text}
                        </div>
                      ) : null,
                    )}
                  </td>
                )}
              </tr>
            );
          }),
        )}
      </tbody>
    </table>
  );
}

function VibeDialog({ sign, current, onClose }) {
  const t = useT();
  const [text, setText] = useState(current);
  return (
    <FormDialog title={t('Vibe of {name}', { name: { t: stoneInfo(sign).name } })} submitLabel={t('Save')} onClose={onClose} run={() => call('stance:vibe', { sign, vibe: text })}>
      <textarea className={`${input} min-h-20`} data-testid="stance-vibe-text" aria-label={t('Vibe')} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} />
      <p className="text-xs opacity-60">{t('Empty brings back the default text.')}</p>
    </FormDialog>
  );
}

// ---- The GM's editor for one Stance ------------------------------------------------------------------------

const rowToForm = (r) => ({
  same: !!r.same,
  bonus: String(r.effect?.bonus ?? 0),
  advantage: String(r.effect?.advantage ?? 0),
  range: String(r.effect?.range ?? 0),
  damage: String(r.effect?.damage ?? 0),
  statuses: r.effect?.statuses ?? [],
  selfStatuses: r.effect?.selfStatuses ?? [],
  dice: r.effect?.dice ?? [],
  unique: r.effect?.unique ?? [],
  effects: r.effect?.effects ?? [],
  inline: r.effect?.inline ?? [],
  restores: (r.effect?.restores ?? []).map(restoreToForm),
  autoCrit: r.effect?.autoCrit === true,
});
const rowValid = (r) => r.same || (isNum(r.bonus, -99, 99) && isNum(r.advantage, -10, 10) && isNum(r.range, -99, 99) && isNum(r.damage, -99, 99) && (r.restores ?? []).every(restoreValid) && statusesValid(r.statuses) && statusesValid(r.selfStatuses));
const formToRow = (r) =>
  r.same
    ? { same: true }
    : { same: false, effect: { bonus: Number(r.bonus), advantage: Number(r.advantage), range: Number(r.range), damage: Number(r.damage), statuses: r.statuses, selfStatuses: r.selfStatuses, dice: r.dice, unique: r.unique.filter((u) => u.name.trim()), effects: r.effects, inline: r.inline, restores: (r.restores ?? []).map(formToRestore), autoCrit: r.autoCrit } };

const STEPS = [
  ['basics', T('Basics')],
  ['knows', T('Known by')],
  ['cost', T('Cost')],
  ['bands', T('Bands')],
];

// The GM's Stance editor (see the README, "Stance editor"): a wide dialog in four steps, so each part has room: Basics (name, description,
// colour, kind) | Known by | Cost | Bands (a chip per band, one band edited at a time, with "Same as above" and "Copy from").
function StanceDialog({ sign, stance, parent, onClose, onDone }) {
  const t = useT();
  const { roster } = useApp();
  const [step, setStep] = useState('basics');
  const [name, setName] = useState(stance?.name ?? '');
  const [description, setDescription] = useState(stance?.description ?? '');
  const [color, setColor] = useState(stance?.color ?? '#ffffff');
  const [kind, setKind] = useState(stance?.kind ?? 'attack');
  const [known, setKnown] = useState(stance?.known ?? false);
  const [learned, setLearned] = useState(stance?.learned ?? []);
  const [find, setFind] = useState('');
  const [cost, setCost] = useState(() => costToForm(stance?.cost));
  const [rows, setRows] = useState(() => (stance?.table ?? BANDS.map(() => ({ same: false, effect: blankEffect() }))).map(rowToForm));
  const [band, setBand] = useState(0);
  const people = (roster?.characters ?? []).filter((c) => !find.trim() || c.name.toLowerCase().includes(find.trim().toLowerCase()));
  const setRow = (i, patch) => setRows(rows.map((r, j) => (j === i ? { ...r, ...patch } : r)));
  const valid = name.trim() && costValid(cost) && rows.every(rowValid);
  const action = kind === 'action';
  const r = rows[band];

  async function run() {
    const body = { name: name.trim(), description, color, kind, known, learned: known ? learned : [], cost: formToCost(cost, { attack: kind !== 'action' }), table: rows.map(formToRow) };
    const res = stance ? await call('stance:save', { id: stance.id, stance: body }) : await call('stance:save', { sign, parentId: parent.id, stance: body });
    if (res.ok && !stance) onDone?.(res.stance);
    return res;
  }

  return (
    <FormDialog wide title={stance ? t('Edit Stance') : t('New variation of {name}', { name: parent.name })} submitLabel={stance ? t('Save') : t('Add')} onClose={onClose} canSubmit={!!valid} run={run}>
      <Segmented options={STEPS.map(([id, text]) => [id, t(text)])} value={step} onChange={setStep} label={t('Stance editor')} testPrefix="stance-step" />

      {step === 'basics' && (
        <div className="grid gap-4 md:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
          <div className="flex flex-col gap-3">
            <label className={label}>
              {t('Name')}
              <input className={input} data-testid="stance-edit-name" value={name} maxLength={D.NAME_MAX} autoFocus onChange={(e) => setName(e.target.value)} />
            </label>
            <label className={label}>
              {t('Description')}
              <textarea className={`${input} min-h-32`} value={description} maxLength={D.TEXT_MAX} onChange={(e) => setDescription(e.target.value)} />
            </label>
          </div>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-2 text-sm">
              {t('How it is used')}
              <Segmented
                options={[
                  ['attack', t('With an attack')],
                  ['action', t('An action on its own')],
                ]}
                value={kind}
                onChange={setKind}
                label={t('How it is used')}
                testPrefix="stance-kind"
              />
              <p className="text-xs opacity-60">{action ? t('Used from the Stances tab: its Cost is paid, the Stance roll picks a band, and the band puts its statuses and Effects on the user or the targets.') : t('Chosen for an attack: its Cost is paid with the attack, and the band the Stance roll reaches joins the attack.')}</p>
            </div>
            <label className="flex items-center gap-3 text-sm">
              <Glyph sign={sign} color={color} size={44} />
              <span className="flex-1">{t('Colour of the circle')}</span>
              <input type="color" data-testid="stance-color" aria-label={t('Colour of the circle')} value={color} onChange={(e) => setColor(e.target.value)} className="h-10 w-16 rounded" />
            </label>
          </div>
        </div>
      )}

      {step === 'knows' && (
        <div className="flex flex-col gap-3">
          <label className="flex min-h-11 items-center gap-2 text-sm">
            <input type="checkbox" className="h-5 w-5" data-testid="stance-known" checked={known} onChange={(e) => setKnown(e.target.checked)} />
            {t('Character-Known (characters have seen it and can read it)')}
          </label>
          {known ? (
            <div className="flex flex-col gap-2">
              <div className="flex flex-wrap items-center gap-2 text-sm">
                <span className="flex-1">{t('Learned by (can use it)')}</span>
                <span className="text-xs opacity-60">{t('{n} chosen', { n: learned.length })}</span>
              </div>
              <input className={input} type="search" aria-label={t('Search')} placeholder={t('Search')} value={find} onChange={(e) => setFind(e.target.value)} />
              <div className="grid max-h-[50vh] gap-1 overflow-y-auto sm:grid-cols-2" data-testid="stance-learned">
                {people.map((c) => (
                  <label key={c.id} className="flex min-h-11 items-center gap-2 rounded-lg bg-white/5 px-2 text-sm">
                    <input type="checkbox" className="h-5 w-5" data-testid="stance-learned-check" data-name={c.name} checked={learned.includes(c.id)} onChange={(e) => setLearned(e.target.checked ? [...learned, c.id] : learned.filter((x) => x !== c.id))} />
                    <span className="min-w-0 flex-1 truncate">{c.name}</span>
                    <span className="text-xs opacity-60">{c.type === 'pc' ? t('PC') : t('NPC')}</span>
                  </label>
                ))}
                {people.length === 0 && <span className="text-sm opacity-60">{t('Nobody found.')}</span>}
              </div>
            </div>
          ) : (
            <p className="text-sm opacity-60">{t('Hidden from every character until it is Character-Known.')}</p>
          )}
        </div>
      )}

      {step === 'cost' && (
        <div className="flex flex-col gap-3">
          <CostFields f={cost} up={(patch) => setCost({ ...cost, ...patch })} items={[]} attack={!action} />
          <p className="text-xs opacity-60">{action ? t('Paid when the Stance is used.') : t("This Stance's Cost is paid with the attack, like an Enhancement's (not for the whole Zodiac).")}</p>
        </div>
      )}

      {step === 'bands' && (
        <div className="flex flex-col gap-3">
          <p className="text-sm opacity-70">{t('What each Stance roll does')}. {t('A natural 20 on it is just a 20: only the total picks the band.')}</p>
          <div className="flex flex-wrap gap-1.5" role="tablist" aria-label={t('Bands')}>
            {BANDS.map((b, i) => (
              <button key={b.id} type="button" role="tab" aria-selected={band === i} data-testid="band-chip" data-band={b.id} className={`min-h-10 rounded-full px-3 text-sm ${band === i ? 'bg-violet-700' : 'bg-white/10 active:bg-white/20'}`} onClick={() => setBand(i)}>
                {t(b.label)}
                {rows[i].same ? ' (-)' : ''}
              </button>
            ))}
          </div>
          <div className="flex flex-col gap-3 rounded-xl border border-white/10 p-3" data-testid="band-edit" data-band={BANDS[band].id}>
            <div className="flex flex-wrap items-center gap-3">
              {band > 0 && (
                <label className="flex min-h-10 items-center gap-2 text-sm">
                  <input type="checkbox" className="h-5 w-5" data-testid="band-same" checked={r.same} onChange={(e) => setRow(band, { same: e.target.checked })} />
                  {t('Same as the band above (-)')}
                </label>
              )}
              {!r.same && (
                <label className="ml-auto flex items-center gap-2 text-sm">
                  {t('Copy from')}
                  <select
                    className="min-h-10 rounded-lg border border-white/20 bg-black/30 px-2"
                    data-testid="band-copy"
                    value=""
                    onChange={(e) => {
                      const from = rows[Number(e.target.value)];
                      if (from) setRow(band, { ...from, same: false });
                    }}
                  >
                    <option value="">-</option>
                    {BANDS.map((b, i) => (i !== band && !rows[i].same ? <option key={b.id} value={i}>{t(b.label)}</option> : null))}
                  </select>
                </label>
              )}
            </div>
            {r.same ? (
              <p className="text-sm opacity-60">{t('The effect of the band above continues here.')}</p>
            ) : (
              <div className="flex flex-col gap-4">
                {/* The attack numbers: with an attack they join it; on an action Stance they wait for the user's next attack this turn. */}
                <div className="flex flex-col gap-2 rounded-lg bg-white/5 p-2">
                  <div className="text-sm font-medium">{action ? t('For the next attack this turn') : t('On the attack')}</div>
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    {[
                      ['bonus', t('Roll bonus')],
                      ['advantage', t('Advantage')],
                      ['range', t('Range')],
                      ['damage', t('Damage')],
                    ].map(([k, text]) => (
                      <label key={k} className={label}>
                        {text}
                        <IntInput label={text} value={r[k]} onChange={(v) => setRow(band, { [k]: v })} />
                      </label>
                    ))}
                  </div>
                  <DiceList value={r.dice} onChange={(v) => setRow(band, { dice: v })} title={t('Dice Roll Bonuses')} />
                  <AutoCrit on={r.autoCrit} onChange={(v) => setRow(band, { autoCrit: v })} text={t('The attack counts as a 20 and rolls no d20. The Stance roll itself is always rolled.')} testId="band-auto-crit" />
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <StatusList value={r.statuses} onChange={(v) => setRow(band, { statuses: v })} title={action ? t('Statuses on the targets') : t('Adds these statuses to targets that are hit')} />
                  <StatusList value={r.selfStatuses} onChange={(v) => setRow(band, { selfStatuses: v })} title={t('Statuses on the user')} />
                </div>
                <BandEffects value={r.inline} onChange={(v) => setRow(band, { inline: v })} attack={!action} />
                <div className="flex flex-col gap-1">
                  <div className="text-sm font-medium">{action ? t('Heal and Temp HP') : t('Heal and Temp HP (whether or not it hits)')}</div>
                  <RestoreList value={r.restores ?? []} onChange={(v) => setRow(band, { restores: v })} testId="band-restores" />
                </div>
                <div className="grid gap-4 lg:grid-cols-2">
                  <EffectRefs value={r.effects} onChange={(v) => setRow(band, { effects: v })} title={action ? t('Effects from the library') : t('Effects from the library (whether or not it hits)')} />
                  <UniqueList value={r.unique} onChange={(v) => setRow(band, { unique: v })} title={t('Unique Effects')} />
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </FormDialog>
  );
}

// Effects made inside a band with the full Effect editor (like the Custom Effects): each goes on the user or on the targets.
function BandEffects({ value, onChange, attack }) {
  const t = useT();
  const [editing, setEditing] = useState(null); // { index } (-1: a new one)
  const [newTo, setNewTo] = useState('target'); // who a new Effect goes on
  const save = (def) => {
    if (editing.index < 0) onChange([...value, { id: `inline-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`, to: newTo, def }]);
    else onChange(value.map((x, i) => (i === editing.index ? { ...x, def: { ...def, id: x.id } } : x)));
    return { ok: true };
  };
  return (
    <div className="flex flex-col gap-2 text-sm" data-testid="band-effects">
      <div className="font-medium">{attack ? t('Effects made here (put on whether or not it hits)') : t('Effects made here')}</div>
      {value.map((g, i) => (
        <div key={g.id} className="flex flex-wrap items-center gap-2 rounded-lg bg-white/5 p-2" data-testid="band-effect-item">
          <div className="min-w-0 flex-1">
            <div className="truncate font-medium">{g.def.name}</div>
            <div className="text-xs opacity-70">{effectSummary(g.def, t)}</div>
          </div>
          <ToWhom value={g.to} onChange={(to) => onChange(value.map((x, j) => (j === i ? { ...x, to } : x)))} testPrefix="band-effect-to" />
          <button type="button" className={`${btn} min-h-9 px-3 text-xs`} data-testid="band-effect-edit" onClick={() => setEditing({ index: i })}>
            {t('Edit')}
          </button>
          <button type="button" className={`${btnDanger} min-h-9 px-3 text-xs`} onClick={() => onChange(value.filter((_, j) => j !== i))}>
            {t('Remove')}
          </button>
        </div>
      ))}
      {value.length < 10 && (
        <div className="flex flex-wrap items-center gap-2">
          <button type="button" className={btn} data-testid="band-effect-new" onClick={() => setEditing({ index: -1 })}>
            {t('New Effect')}
          </button>
          <ToWhom value={newTo} onChange={setNewTo} testPrefix="band-effect-new-to" />
        </div>
      )}
      {editing && <EffectDialog effect={editing.index < 0 ? null : value[editing.index].def} onClose={() => setEditing(null)} onSave={save} />}
    </div>
  );
}
