import { useEffect, useRef, useState } from 'react';
import { ChevronRight, Ellipsis, Folder as FolderIcon, FolderInput, FolderOpen, FolderPlus, Pencil, Search, Trash2, UserPlus } from 'lucide-react';
import { Segmented } from './Segmented.jsx';
import { T } from '../../../shared/localization.js';
import { ListSkeleton } from './Skeleton.jsx';
import { useNavigate } from 'react-router-dom';
import { call, useApp } from '../AppContext.jsx';
import { btn, btnPrimary, input } from './Dialog.jsx';
import { ActionDialog, FolderSelect, NameField, descendantIds } from './folderUi.jsx';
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

// A small menu of actions under a "..." button (a character's or a folder's). Closes on a tap elsewhere.
function MoreMenu({ label, items, testId = 'more', className = 'relative' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => !ref.current?.contains(e.target) && setOpen(false);
    document.addEventListener('pointerdown', away);
    return () => document.removeEventListener('pointerdown', away);
  }, [open]);
  return (
    <div ref={ref} className={className}>
      <button
        type="button"
        aria-label={label}
        aria-expanded={open}
        title={label}
        data-testid={testId}
        className="flex h-9 w-9 items-center justify-center rounded-full bg-black/55 text-white backdrop-blur active:bg-black/75"
        onClick={(e) => {
          e.stopPropagation();
          setOpen(!open);
        }}
      >
        <Ellipsis className="h-5 w-5" aria-hidden="true" />
      </button>
      {open && (
        <div role="menu" className="sheet-pop absolute right-0 top-10 z-30 flex min-w-44 flex-col overflow-hidden rounded-xl border border-white/10 bg-[#1f1a2e]/95 py-1 shadow-2xl backdrop-blur" data-testid={`${testId}-menu`}>
          {items.map(([text, Icon, run, danger]) => (
            <button
              key={text}
              role="menuitem"
              type="button"
              className={`flex min-h-11 items-center gap-2.5 px-3 text-left text-sm active:bg-white/10 ${danger ? 'text-red-300' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                setOpen(false);
                run();
              }}
            >
              <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
              {text}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

// One character as a square card: its Portrait large (or its coloured initial), the name and PC/NPC over a dark fade at the bottom.
// A tap opens the sheet; the "..." holds Rename, Move and Delete.
function CharacterCard({ c, folderName, onOpen, actions }) {
  const t = useT();
  return (
    <li className="group relative">
      <button data-testid="character-row" className="group-card relative block aspect-square w-full overflow-hidden p-0 text-left" onClick={onOpen} aria-label={t('Open sheet: {name}', { name: c.name })}>
        <span className="absolute inset-0 flex">
          <Avatar name={c.name} imageId={c.portraitImageId} crop={c.portraitCrop} size="h-full w-full text-5xl" testId="roster-portrait" square />
        </span>
        <span className="absolute inset-x-0 bottom-0 flex flex-col gap-0.5 bg-gradient-to-t from-black/90 via-black/60 to-transparent px-2.5 pb-2 pt-8">
          <span className="truncate text-[15px] font-semibold leading-tight">{c.name}</span>
          <span className="flex min-w-0 items-center gap-1.5 text-[11px]">
            <span className={`shrink-0 rounded px-1.5 py-0.5 font-medium ${c.type === 'pc' ? 'bg-emerald-700/90' : 'bg-slate-600/90'}`}>{c.type === 'pc' ? t('PC') : t('NPC')}</span>
            {folderName && <span className="truncate opacity-75">{folderName}</span>}
          </span>
        </span>
      </button>
      <MoreMenu className="absolute right-1.5 top-1.5 z-10" label={t('More for {name}', { name: c.name })} testId="character-more" items={actions} />
    </li>
  );
}

const grid = 'grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-8';

export default function Roster() {
  const t = useT();
  const { roster } = useApp();
  const navigate = useNavigate();
  const [dialog, setDialog] = useState(null);
  const [opened, setOpened] = useState(() => new Set()); // the folders opened now; every folder starts closed on each visit
  const [query, setQuery] = useState('');
  const [kind, setKind] = useState('all'); // 'all' | 'pc' | 'npc'
  const close = () => setDialog(null);

  if (!roster) return <ListSkeleton rows={6} label={T('Loading roster...')} className="p-4" />;
  const { folders, characters } = roster;

  const toggleFolder = (id) =>
    setOpened((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const card = (c, folderName = null) => (
    <CharacterCard
      key={`c${c.id}`}
      c={c}
      folderName={folderName}
      onOpen={() => navigate(`/character/${c.id}`)}
      actions={[
        [t('Rename'), Pencil, () => setDialog({ kind: 'rename', target: { kind: 'character', id: c.id, name: c.name } })],
        [t('Move'), FolderInput, () => setDialog({ kind: 'move', target: { kind: 'character', id: c.id, name: c.name, parentId: c.folderId } })],
        [t('Delete'), Trash2, () => setDialog({ kind: 'delete-character', target: c }), true],
      ]}
    />
  );

  function characterCards(folderId) {
    const list = characters.filter((c) => c.folderId === folderId);
    return list.length ? <ul className={grid}>{list.map((c) => card(c))}</ul> : null;
  }
  // How many characters a folder holds, with its subfolders.
  const countIn = (id) => characters.filter((c) => c.folderId === id).length + folders.filter((f) => f.parentId === id).reduce((n, f) => n + countIn(f.id), 0);

  function tree(parentId) {
    return folders
      .filter((f) => f.parentId === parentId)
      .map((f) => {
        const open = opened.has(f.id);
        const Icon = open ? FolderOpen : FolderIcon;
        return (
          <li key={`f${f.id}`} className="flex flex-col gap-2">
            <div className={`group-card flex items-center gap-1 pr-1.5 ${open ? 'ring-1 ring-violet-400/30' : ''}`} data-testid="folder-box" data-open={open ? 'true' : 'false'}>
              <button data-testid="folder-row" aria-expanded={open} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-[1.1rem] px-3 text-left" onClick={() => toggleFolder(f.id)}>
                <Icon className="h-6 w-6 shrink-0 text-violet-300" aria-hidden="true" />
                <span className="min-w-0 flex-1 truncate text-[16px] font-semibold">{f.name}</span>
                <span className="shrink-0 rounded-full bg-white/10 px-2 py-0.5 text-xs tabular-nums opacity-80" data-testid="folder-count">
                  {countIn(f.id)}
                </span>
                <ChevronRight className={`h-5 w-5 shrink-0 opacity-60 transition-transform duration-200 ${open ? 'rotate-90' : ''}`} aria-hidden="true" />
              </button>
              <MoreMenu
                label={t('More for {name}', { name: f.name })}
                testId="folder-more"
                items={[
                  [t('Add character'), UserPlus, () => setDialog({ kind: 'new-character', folderId: f.id })],
                  [t('Add subfolder'), FolderPlus, () => setDialog({ kind: 'new-folder', parentId: f.id })],
                  [t('Rename'), Pencil, () => setDialog({ kind: 'rename', target: { kind: 'folder', id: f.id, name: f.name } })],
                  [t('Move'), FolderInput, () => setDialog({ kind: 'move', target: { kind: 'folder', id: f.id, name: f.name, parentId: f.parentId } })],
                  [t('Delete'), Trash2, () => setDialog({ kind: 'delete-folder', target: f }), true],
                ]}
              />
            </div>
            {open && (
              <div className="ml-4 flex flex-col gap-2.5 border-l-2 border-violet-400/20 pb-1 pl-3" data-testid="folder-contents">
                {folders.some((x) => x.parentId === f.id) && <ul className="flex flex-col gap-2">{tree(f.id)}</ul>}
                {characterCards(f.id)}
                {countIn(f.id) === 0 && <p className="text-sm opacity-60">{t('This folder is empty.')}</p>}
              </div>
            )}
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
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <button className={`${btnPrimary} flex items-center gap-1.5`} data-testid="new-character" onClick={() => setDialog({ kind: 'new-character', folderId: null })}>
          <UserPlus className="h-4 w-4" aria-hidden="true" />
          {t('New character')}
        </button>
        <button className={`${btn} flex items-center gap-1.5`} data-testid="new-folder" onClick={() => setDialog({ kind: 'new-folder', parentId: null })}>
          <FolderPlus className="h-4 w-4" aria-hidden="true" />
          {t('New folder')}
        </button>
        <div className="flex w-full flex-wrap items-center gap-2 sm:ml-auto sm:w-auto">
          <label className="relative min-w-0 flex-1 sm:w-64 sm:flex-none">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 opacity-60" aria-hidden="true" />
            <input type="search" className={`${input} pl-9`} placeholder={t('Search characters')} aria-label={t('Search characters')} data-testid="roster-search" value={query} onChange={(e) => setQuery(e.target.value)} />
          </label>
          <Segmented
            className="w-full sm:w-64"
            label={t('Show')}
            value={kind}
            onChange={setKind}
            testPrefix="roster-filter"
            options={[
              ['all', t('All')],
              ['pc', t('PCs')],
              ['npc', t('NPCs')],
            ]}
          />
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
        <div className="flex flex-col gap-3">
          {folders.some((f) => f.parentId == null) && <ul className="flex flex-col gap-2">{tree(null)}</ul>}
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
