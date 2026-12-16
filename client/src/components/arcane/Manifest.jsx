import { useState } from 'react';
import { call, useApp } from '../../AppContext.jsx';
import { btn, btnDanger, btnPrimary, input } from '../Dialog.jsx';
import { FormDialog } from '../sheet/SheetLists.jsx';
import { EffectEditor, enhancementToForm, enhancementValid, formToEnhancement, formToWeapon, weaponToForm, weaponValid } from './editors.jsx';
import { Lockable } from './Locks.jsx';
import { weaponSummary, enhancementSummary } from './summaries.js';
import { defaultWeapon } from '../../../../shared/arcane.js';
import * as D from '../../../../shared/rules-data.js';
import { useT } from '../../i18n.jsx';
import { roman } from '../../lib/roman.js';

// The Manifest tab: Tarot Cards and Manifestations. Players can only read and make a few choices; the GM makes
// everything. It has the gold background of the Manifest Mastery.

const card = 'group-card p-3';
const label = 'flex flex-col gap-1 text-sm';
const heading = 'grim-heading mb-2 text-sm';

export default function Manifest({ s, draft, setDraft }) {
  const t = useT();
  const [sub, setSub] = useState('tarot');
  return (
    <div className="flex flex-col gap-3" data-testid="manifest">
      <div className="grid grid-cols-2 gap-1" role="tablist" aria-label={t('Manifest')}>
        {[['tarot', t('Tarot Cards')], ['manifestations', t('Manifestations')]].map(([id, text]) => (
          <button key={id} role="tab" aria-selected={sub === id} data-testid={`manifest-${id}`} className="grim-ribbon" onClick={() => setSub(id)}>
            {text}
          </button>
        ))}
      </div>
      {sub === 'tarot' && (
        <Lockable id="tarot">
          <Tarot s={s} />
        </Lockable>
      )}
      {sub === 'manifestations' && (
        <Lockable id="manifestations">
          <Manifestations s={s} draft={draft} setDraft={setDraft} />
        </Lockable>
      )}
    </div>
  );
}

// ---- Tarot Cards -----------------------------------------------------------------------------------------

// Cards: a tap selects one (golden frame), a tap on the selected one unselects it, and a tap on another card while one is selected does
// nothing. A character with a selected card gets a gold star beside its name on the maps. The GM can hide a card from the other players.
function Tarot({ s }) {
  const t = useT();
  const { identity, toast } = useApp();
  const gm = identity.role === 'gm';
  const { cards, active } = s.sheet.tarot;
  const [dialog, setDialog] = useState(null); // { edit: card | null } | { transfer: card } | { remove: card }
  const send = (event, payload) => call(event, { characterId: s.characterId, ...payload });

  async function tap(c) {
    if (active != null && active !== c.id) return; // another card is selected: nothing happens
    const r = await send('tarot:select', { id: c.id });
    if (!r.ok) toast(r.error);
  }

  return (
    <section aria-label={t('Tarot Cards')} className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
      <h3 className={`${heading} col-span-full`}>{t('Tarot Cards')}</h3>
      {cards.length === 0 && <p className="col-span-full text-sm opacity-60">{t('No Tarot Cards yet.')}</p>}
      {cards.map((c, i) => (
        // A tall tarot card: an arched gold frame, its number in Roman numerals on top, a star in the middle, the name on a banner.
        <div
          key={c.id}
          className={`tarot ${active === c.id ? 'active' : ''}`}
          data-testid="tarot-card"
          data-search-id={`tarot:${c.id}`}
          data-name={c.name}
          data-active={active === c.id ? 'true' : 'false'}
          data-hidden={c.hidden ? 'true' : 'false'}
        >
          <button type="button" className="tarot-face" aria-pressed={active === c.id} data-testid="tarot-tap" onClick={() => tap(c)}>
            <span className="tarot-num" aria-hidden="true">{roman(i + 1)}</span>
            <svg className="tarot-star" viewBox="0 0 40 40" aria-hidden="true">
              <circle cx="20" cy="20" r="17" fill="none" strokeWidth="0.8" />
              <path d="M20 4l3.2 12.8L36 20l-12.8 3.2L20 36l-3.2-12.8L4 20l12.8-3.2z" strokeWidth="0.9" />
              <circle cx="20" cy="20" r="3" />
            </svg>
            {c.description && <span className="tarot-text">{c.description}</span>}
            <span className="tarot-banner">
              <span className="tarot-name">{c.name}</span>
            </span>
            {gm && c.hidden && <span className="tarot-hidden">{t('Hidden')}</span>}
          </button>
          {gm && (
            <div className="mt-2 flex flex-wrap justify-center gap-1.5">
              <button className={`${btn} grim-btn !min-h-9 !px-2.5 text-xs`} data-testid="tarot-edit" onClick={() => setDialog({ edit: c })}>
                {t('Edit')}
              </button>
              <button className={`${btn} grim-btn !min-h-9 !px-2.5 text-xs ${c.hidden ? 'grim-chosen' : ''}`} aria-pressed={c.hidden} data-testid="tarot-hide" title={t('Hide this card from the other players')} onClick={() => send('tarot:update', { id: c.id, card: { ...c, hidden: !c.hidden } })}>
                {c.hidden ? t('Show') : t('Hide')}
              </button>
              <button className={`${btn} grim-btn !min-h-9 !px-2.5 text-xs`} data-testid="tarot-transfer" onClick={() => setDialog({ transfer: c })}>
                {t('Transfer')}
              </button>
              <button className={`${btnDanger} !min-h-9 !px-2.5 text-xs`} onClick={() => setDialog({ remove: c })}>
                {t('Delete')}
              </button>
            </div>
          )}
        </div>
      ))}
      {gm && (
        <div className="col-span-full flex flex-wrap gap-2">
          <button className={`${btn} grim-btn`} data-testid="tarot-add" onClick={() => setDialog({ edit: null })}>
            {t('Add Tarot Card')}
          </button>
        </div>
      )}
      {dialog && 'edit' in dialog && <CardDialog card={dialog.edit} onClose={() => setDialog(null)} onSave={(body) => (dialog.edit ? send('tarot:update', { id: dialog.edit.id, card: body }) : send('tarot:add', { card: body }))} />}
      {dialog?.transfer && <TransferDialog s={s} card={dialog.transfer} onClose={() => setDialog(null)} />}
      {dialog?.remove && (
        <FormDialog title={t('Delete Tarot Card')} submitLabel={t('Delete')} danger onClose={() => setDialog(null)} run={() => send('tarot:remove', { id: dialog.remove.id })}>
          <p className="text-sm">{t('Delete {name}? This cannot be undone.', { name: dialog.remove.name })}</p>
        </FormDialog>
      )}
    </section>
  );
}

function CardDialog({ card: existing, onClose, onSave }) {
  const t = useT();
  const [name, setName] = useState(existing?.name ?? '');
  const [description, setDescription] = useState(existing?.description ?? '');
  const [hidden, setHidden] = useState(existing?.hidden ?? false);
  return (
    <FormDialog title={existing ? t('Edit Tarot Card') : t('Add Tarot Card')} submitLabel={existing ? t('Save') : t('Add')} onClose={onClose} canSubmit={name.trim().length > 0} run={() => onSave({ name: name.trim(), description, hidden })}>
      <label className={label}>
        {t('Name')}
        <input className={input} data-testid="tarot-name" value={name} maxLength={D.NAME_MAX} autoFocus onChange={(e) => setName(e.target.value)} />
      </label>
      <label className={label}>
        {t('Effect')}
        <textarea className={`${input} min-h-24`} data-testid="tarot-text" value={description} maxLength={D.TEXT_MAX} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <label className="flex min-h-10 items-center gap-2 text-sm">
        <input type="checkbox" className="h-5 w-5" data-testid="tarot-hidden" checked={hidden} onChange={(e) => setHidden(e.target.checked)} />
        {t('Hide this card from the other players (they only see that the character has an unknown card)')}
      </label>
    </FormDialog>
  );
}

// The GM moves a card to another character.
function TransferDialog({ s, card: moving, onClose }) {
  const t = useT();
  const { roster } = useApp();
  const [to, setTo] = useState(null);
  const others = (roster?.characters ?? []).filter((c) => c.id !== s.characterId);
  return (
    <FormDialog title={t('Transfer {name}', { name: moving.name })} submitLabel={t('Transfer')} onClose={onClose} canSubmit={to != null} run={() => call('tarot:transfer', { fromId: s.characterId, toId: to, id: moving.id })}>
      {others.length === 0 && <p className="text-sm opacity-60">{t('Nobody to send it to.')}</p>}
      <div className="flex max-h-64 flex-col gap-2 overflow-y-auto" role="radiogroup" aria-label={t('Send to')}>
        {others.map((c) => (
          <button type="button" key={c.id} role="radio" aria-checked={to === c.id} data-testid="transfer-target" data-name={c.name} className={`${btn} flex justify-between ${to === c.id ? 'ring-2 ring-violet-500' : ''}`} onClick={() => setTo(c.id)}>
            <span className="truncate">{c.name}</span>
            <span className="text-xs opacity-60">{c.type === 'pc' ? t('PC') : t('NPC')}</span>
          </button>
        ))}
      </div>
    </FormDialog>
  );
}

// ---- Manifestations --------------------------------------------------------------------------------------

function Manifestations({ s, draft, setDraft }) {
  const t = useT();
  const { identity } = useApp();
  const gm = identity.role === 'gm';
  const [dialog, setDialog] = useState(null); // { edit: m | null } | { remove: m }
  const send = (event, payload) => call(event, { characterId: s.characterId, ...payload });

  return (
    <section aria-label={t('Manifestations')} className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
      <h3 className={`${heading} col-span-full`}>{t('Manifestations')}</h3>
      {s.sheet.manifestations.length === 0 && <p className="col-span-full text-sm opacity-60">{t('No Manifestations yet.')}</p>}
      {s.sheet.manifestations.map((m) => {
        const isWeapon = m.effect.kind === 'weapon';
        const key = `manifest:${m.id}`;
        const chosen = isWeapon ? draft.weapon === key : (draft.counts[key] ?? 0) > 0;
        return (
          <div key={m.id} className={`${card} ${chosen ? 'grim-chosen' : ''}`} data-testid="manifestation" data-name={m.name}>
            <div className="grim-name">{m.name}</div>
            {m.description && <p className="whitespace-pre-wrap text-sm opacity-80">{m.description}</p>}
            <p className="mt-1 text-xs opacity-70">{isWeapon ? `${t('Weapon')}: ${weaponSummary(m.effect.weapon, t)}` : `${t('Enhancement')}: ${enhancementSummary(m.effect.enhancement, s.sheet.items, t)}`}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {isWeapon ? (
                <button className={chosen ? btnPrimary : btn} data-testid="manifestation-use" aria-pressed={chosen} onClick={() => setDraft({ ...draft, weapon: key })}>
                  {chosen ? t('Chosen as weapon') : t('Use as weapon')}
                </button>
              ) : (
                <button className={chosen ? btnPrimary : btn} data-testid="manifestation-use" aria-pressed={chosen} onClick={() => setDraft({ ...draft, counts: { ...draft.counts, [key]: chosen ? 0 : 1 } })}>
                  {chosen ? t('Chosen') : t('Add to attack')}
                </button>
              )}
              {gm && (
                <>
                  <button className={btn} data-testid="manifestation-edit" onClick={() => setDialog({ edit: m })}>
                    {t('Edit')}
                  </button>
                  <button className={btnDanger} onClick={() => setDialog({ remove: m })}>
                    {t('Delete')}
                  </button>
                </>
              )}
            </div>
          </div>
        );
      })}
      {gm && (
        <button className={`${btn} grim-btn col-span-full`} data-testid="manifestation-add" onClick={() => setDialog({ edit: null })}>
          {t('Add Manifestation')}
        </button>
      )}
      {dialog && 'edit' in dialog && <ManifestationDialog s={s} m={dialog.edit} onClose={() => setDialog(null)} onSave={(body) => (dialog.edit ? send('manifestation:update', { id: dialog.edit.id, manifestation: body }) : send('manifestation:add', { manifestation: body }))} />}
      {dialog?.remove && (
        <FormDialog title={t('Delete Manifestation')} submitLabel={t('Delete')} danger onClose={() => setDialog(null)} run={() => send('manifestation:remove', { id: dialog.remove.id })}>
          <p className="text-sm">{t('Delete {name}? This cannot be undone.', { name: dialog.remove.name })}</p>
        </FormDialog>
      )}
    </section>
  );
}

function ManifestationDialog({ s, m, onClose, onSave }) {
  const t = useT();
  const items = s.sheet.items;
  const [name, setName] = useState(m?.name ?? '');
  const [description, setDescription] = useState(m?.description ?? '');
  const [kind, setKind] = useState(m?.effect.kind ?? 'weapon');
  const [weapon, setWeapon] = useState(() => weaponToForm(m?.effect.weapon ?? defaultWeapon()));
  const [enh, setEnh] = useState(() => enhancementToForm(m?.effect.kind === 'enhancement' ? m.effect.enhancement : null, items));
  const valid = name.trim() && (kind === 'weapon' ? weaponValid(weapon) : enhancementValid({ ...enh, name: name.trim() }));

  function run() {
    const effect = kind === 'weapon' ? { kind, weapon: formToWeapon(weapon) } : { kind, enhancement: formToEnhancement({ ...enh, name: name.trim() }) };
    return onSave({ name: name.trim(), description, effect });
  }

  return (
    <FormDialog title={m ? t('Edit Manifestation') : t('Add Manifestation')} submitLabel={m ? t('Save') : t('Add')} onClose={onClose} canSubmit={!!valid} run={run}>
      <label className={label}>
        {t('Name')}
        <input className={input} data-testid="manifestation-name" value={name} maxLength={D.NAME_MAX} autoFocus onChange={(e) => setName(e.target.value)} />
      </label>
      <label className={label}>
        {t('Description')}
        <textarea className={`${input} min-h-16`} value={description} maxLength={D.TEXT_MAX} onChange={(e) => setDescription(e.target.value)} />
      </label>
      <EffectEditor kind={kind} setKind={setKind} weapon={weapon} setWeapon={setWeapon} enh={enh} setEnh={setEnh} items={items} />
    </FormDialog>
  );
}
