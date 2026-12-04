import { useState } from 'react';
import { T } from '../../../shared/localization.js';
import { ListSkeleton } from './Skeleton.jsx';
import { useNavigate } from 'react-router-dom';
import { call, useApp } from '../AppContext.jsx';
import { btn, btnDanger, btnPrimary, input } from './Dialog.jsx';
import { ActionDialog, FolderSelect, NameField, OPEN_FOLDER, descendantIds } from './folderUi.jsx';
import { Avatar } from './Avatar.jsx';
import { useT } from '../i18n.jsx';

function CreateCharacterDialog({ folders, folderId, onClose }) {
  const t = useT();
  const [name, setName] = useState('');
  const [type, setType] = useState('pc');
  const [folder, setFolder] = useState(folderId);
  return (
    <ActionDialog
      title={t('New character')}
      submitLabel={t('Create')}
      onClose={onClose}
      canSubmit={name.trim().length > 0}
      run={() => call('character:create', { name, type, folderId: folder })}
    >
      <NameField label={t('Name')} value={name} onChange={setName} />
      <div className="flex gap-2" role="radiogroup" aria-label={t('Type')}>
        {[
          ['pc', t('PC')],
          ['npc', t('NPC')],
        ].map(([v, text]) => (
          <button
            type="button"
            key={v}
            role="radio"
            aria-checked={type === v}
            className={`${btn} flex-1 ${type === v ? 'ring-2 ring-violet-500' : ''}`}
            onClick={() => setType(v)}
          >
            {text}
          </button>
        ))}
      </div>
      <FolderSelect label={t('Folder')} folders={folders} value={folder} onChange={setFolder} />
    </ActionDialog>
  );
}

function CreateFolderDialog({ folders, parentId, onClose }) {
  const t = useT();
  const [name, setName] = useState('');
  const [parent, setParent] = useState(parentId);
  return (
    <ActionDialog
      title={t('New folder')}
      submitLabel={t('Create')}
      onClose={onClose}
      canSubmit={name.trim().length > 0}
      run={() => call('folder:create', { name, parentId: parent })}
    >
      <NameField label={t('Name')} value={name} onChange={setName} />
      <FolderSelect label={t('Inside')} folders={folders} value={parent} onChange={setParent} />
    </ActionDialog>
  );
}

function RenameDialog({ target, onClose }) {
  const t = useT();
  const [name, setName] = useState(target.name);
  return (
    <ActionDialog
      title={target.kind === 'folder' ? t('Rename folder') : t('Rename character')}
      submitLabel={t('Rename')}
      onClose={onClose}
      canSubmit={name.trim().length > 0}
      run={() => call(`${target.kind}:rename`, { id: target.id, name })}
    >
      <NameField label={t('Name')} value={name} onChange={setName} />
    </ActionDialog>
  );
}

function MoveDialog({ target, folders, onClose }) {
  const t = useT();
  const [dest, setDest] = useState(target.parentId);
  const exclude = target.kind === 'folder' ? descendantIds(folders, target.id) : undefined;
  const payload =
    target.kind === 'folder'
      ? { id: target.id, parentId: dest }
      : { id: target.id, folderId: dest };
  return (
    <ActionDialog
      title={t('Move {name}', { name: target.name })}
      submitLabel={t('Move')}
      onClose={onClose}
      run={() => call(`${target.kind}:move`, payload)}
    >
      <FolderSelect label={t('Move to')} folders={folders} value={dest} onChange={setDest} exclude={exclude} />
    </ActionDialog>
  );
}

function DeleteCharacterDialog({ target, onClose }) {
  const t = useT();
  const [typed, setTyped] = useState('');
  return (
    <ActionDialog
      title={t('Delete character')}
      submitLabel={t('Delete forever')}
      danger
      onClose={onClose}
      canSubmit={typed.trim() === target.name}
      run={() => call('character:delete', { id: target.id, confirmName: typed })}
    >
      <p className="text-sm">
        {t('This permanently deletes {name} and cannot be undone. Type the name to confirm.', { name: target.name })}
      </p>
      <input
        className={input}
        aria-label={t('Type the name to confirm')}
        value={typed}
        autoFocus
        onChange={(e) => setTyped(e.target.value)}
      />
    </ActionDialog>
  );
}

function DeleteFolderDialog({ target, onClose }) {
  const t = useT();
  return (
    <ActionDialog
      title={t('Delete folder')}
      submitLabel={t('Delete')}
      danger
      onClose={onClose}
      run={() => call('folder:delete', { id: target.id })}
    >
      <p className="text-sm">
        {t('Delete the folder {name}? Only empty folders can be deleted.', { name: target.name })}
      </p>
    </ActionDialog>
  );
}

function RowActions({ onOpen, onRename, onMove, onDelete }) {
  const t = useT();
  return (
    <div className="flex flex-wrap gap-2 pb-2">
      {onOpen && (
        <button className={btnPrimary} data-testid="open-sheet" onClick={onOpen}>
          {t('Open sheet')}
        </button>
      )}
      <button className={btn} onClick={onRename}>
        {t('Rename')}
      </button>
      <button className={btn} onClick={onMove}>
        {t('Move')}
      </button>
      <button className={btnDanger} onClick={onDelete}>
        {t('Delete')}
      </button>
    </div>
  );
}

// One character as a card in the grid. Tapping it shows its actions under it.
function CharacterCard({ c, open, onToggle, folderName, actions }) {
  const t = useT();
  return (
    <li className={`rounded-xl border ${open ? 'border-violet-500/60 bg-white/10' : 'border-white/10 bg-white/5'}`}>
      <button data-testid="character-row" aria-expanded={open} className="flex min-h-16 w-full items-center gap-3 rounded-xl p-2 text-left active:bg-white/10" onClick={onToggle}>
        <Avatar name={c.name} imageId={c.portraitImageId} crop={c.portraitCrop} size="h-12 w-12 text-lg" testId="roster-portrait" />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{c.name}</span>
          <span className="flex items-center gap-1.5 text-xs">
            <span className={`rounded px-1.5 py-0.5 ${c.type === 'pc' ? 'bg-emerald-800' : 'bg-slate-700'}`}>{c.type === 'pc' ? t('PC') : t('NPC')}</span>
            {folderName && <span className="truncate opacity-70">{folderName}</span>}
          </span>
        </span>
      </button>
      {open && <div className="px-2">{actions}</div>}
    </li>
  );
}

const grid = 'grid gap-2 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 items-start';

export default function Roster() {
  const t = useT();
  const { roster } = useApp();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  const [openRow, setOpenRow] = useState(null);
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all'); // 'all' | 'pc' | 'npc'
  const close = () => setDialog(null);

  if (!roster) return <ListSkeleton rows={6} label={T('Loading roster...')} className="p-4" />;
  const { folders, characters } = roster;

  const toggle = (key) => setOpenRow((cur) => (cur === key ? null : key));
  const card = (c, folderName = null) => {
    const key = `c${c.id}`;
    return (
      <CharacterCard
        key={key}
        c={c}
        folderName={folderName}
        open={openRow === key}
        onToggle={() => toggle(key)}
        actions={
          <RowActions
            onOpen={() => navigate(`/character/${c.id}`)}
            onRename={() => setDialog({ kind: 'rename', target: { kind: 'character', id: c.id, name: c.name } })}
            onMove={() => setDialog({ kind: 'move', target: { kind: 'character', id: c.id, name: c.name, parentId: c.folderId } })}
            onDelete={() => setDialog({ kind: 'delete-character', target: c })}
          />
        }
      />
    );
  };

  function characterCards(folderId) {
    const list = characters.filter((c) => c.folderId === folderId);
    return list.length ? <ul className={grid}>{list.map((c) => card(c))}</ul> : null;
  }

  function tree(parentId) {
    return folders
      .filter((f) => f.parentId === parentId)
      .map((f) => {
        const key = `f${f.id}`;
        return (
          <li key={key}>
            <div className={`rounded-lg ${openRow === key ? OPEN_FOLDER : ''}`} data-testid="folder-box" data-open={openRow === key ? 'true' : 'false'}>
              <button data-testid="folder-row" aria-expanded={openRow === key} className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left font-medium active:bg-white/10" onClick={() => toggle(key)}>
                <span aria-hidden>{openRow === key ? '[-]' : '[+]'}</span>
                <span className="flex-1 truncate">{f.name}</span>
              </button>
              {openRow === key && (
                <div className="flex flex-wrap gap-2 px-2 pb-2">
                  <button className={btn} onClick={() => setDialog({ kind: 'new-character', folderId: f.id })}>
                    {t('Add character')}
                  </button>
                  <button className={btn} onClick={() => setDialog({ kind: 'new-folder', parentId: f.id })}>
                    {t('Add subfolder')}
                  </button>
                  <RowActions
                    onRename={() => setDialog({ kind: 'rename', target: { kind: 'folder', id: f.id, name: f.name } })}
                    onMove={() => setDialog({ kind: 'move', target: { kind: 'folder', id: f.id, name: f.name, parentId: f.parentId } })}
                    onDelete={() => setDialog({ kind: 'delete-folder', target: f })}
                  />
                </div>
              )}
            </div>
            <div className="ml-3 flex flex-col gap-2 border-l border-white/10 py-1 pl-3">
              <ul className="flex flex-col gap-1">{tree(f.id)}</ul>
              {characterCards(f.id)}
            </div>
          </li>
        );
      });
  }

  // Searching or filtering shows one flat grid of the matches, each with its folder.
  const q = query.trim().toLowerCase();
  const filtering = q !== '' || kind !== 'all';
  const folderName = (id) => folders.find((f) => f.id === id)?.name ?? null;
  const matches = filtering ? characters.filter((c) => (kind === 'all' || c.type === kind) && (!q || c.name.toLowerCase().includes(q))) : [];

  return (
    <main className="mx-auto w-full max-w-[2000px] p-4">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <button className={btnPrimary} data-testid="new-character" onClick={() => setDialog({ kind: 'new-character', folderId: null })}>
          {t('New character')}
        </button>
        <button className={btn} data-testid="new-folder" onClick={() => setDialog({ kind: 'new-folder', parentId: null })}>
          {t('New folder')}
        </button>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <input type="search" className={`${input} min-w-0 flex-1 sm:w-64`} placeholder={t('Search characters')} aria-label={t('Search characters')} data-testid="roster-search" value={query} onChange={(e) => setQuery(e.target.value)} />
          <div className="flex gap-1" role="radiogroup" aria-label={t('Show')}>
            {[
              ['all', t('All')],
              ['pc', t('PCs')],
              ['npc', t('NPCs')],
            ].map(([id, text]) => (
              <button key={id} role="radio" aria-checked={kind === id} data-testid={`roster-filter-${id}`} className={`min-h-11 rounded-full px-3 text-sm ${kind === id ? 'bg-violet-700' : 'bg-white/10 active:bg-white/20'}`} onClick={() => setKind(id)}>
                {text}
              </button>
            ))}
          </div>
        </div>
      </div>

      {folders.length === 0 && characters.length === 0 && <p className="text-sm opacity-60">{t('Nothing here yet. Create your first character.')}</p>}
      {filtering ? (
        matches.length ? (
          <ul className={grid} data-testid="roster-results">
            {matches.map((c) => card(c, folderName(c.folderId)))}
          </ul>
        ) : (
          <p className="text-sm opacity-60">{t('No character matches.')}</p>
        )
      ) : (
        <div className="flex flex-col gap-2">
          <ul className="flex flex-col gap-1">{tree(null)}</ul>
          {characterCards(null)}
        </div>
      )}

      {dialog?.kind === 'new-character' && (
        <CreateCharacterDialog folders={folders} folderId={dialog.folderId} onClose={close} />
      )}
      {dialog?.kind === 'new-folder' && (
        <CreateFolderDialog folders={folders} parentId={dialog.parentId} onClose={close} />
      )}
      {dialog?.kind === 'rename' && <RenameDialog target={dialog.target} onClose={close} />}
      {dialog?.kind === 'move' && <MoveDialog target={dialog.target} folders={folders} onClose={close} />}
      {dialog?.kind === 'delete-character' && <DeleteCharacterDialog target={dialog.target} onClose={close} />}
      {dialog?.kind === 'delete-folder' && <DeleteFolderDialog target={dialog.target} onClose={close} />}
    </main>
  );
}
