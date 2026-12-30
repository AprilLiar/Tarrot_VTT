import { SCRIPTS, SCRIPT_LABELS } from '../../../../shared/scripts.js';
import { useBackdropClose } from '../../lib/outsideClose.js';
import { ListSkeleton } from '../Skeleton.jsx';
import { useEffect, useRef, useState } from 'react';
import { socket } from '../../socket.js';
import { call, useApp } from '../../AppContext.jsx';
import Dialog, { btn, btnDanger, btnPrimary, input } from '../Dialog.jsx';
import { ActionDialog, FolderSelect, NameField, OPEN_FOLDER } from '../folderUi.jsx';
import { imageUrl, prepareImage, prepareImageInfo } from '../../lib/image.js';
import { LibraryTree } from './LibraryTree.jsx';
import { uploadPicture, usePictures } from './Pictures.jsx';
import { setPlacing, usePlacing } from '../../lib/placing.js';
import { useT } from '../../i18n.jsx';
import { T } from '../../../../shared/localization.js';
import { BATTLE_FITS, DEFAULT_FIT, FIT_LABELS, SCENE_FITS } from '../../../../shared/fits.js';
import { Glyph } from '../Glyph.jsx';
import { useConfirm } from '../Confirm.jsx';
import { useEscape } from '../../lib/useEscape.js';

// GM-only side panels over the scene: Scenes (right) and Cast (left).

// `modal` false (the Cast list): nothing dims or covers the stage beside the list, so figures can still be dragged while it is open; on a phone the
// list takes about 60% of the width to leave some of the stage.
function Drawer({ title, side, onClose, children, testId, modal = true }) {
  const t = useT();
  const backdrop = useBackdropClose(onClose);
  useEscape(onClose);
  return (
    <>
      {modal && <div className="absolute inset-0 z-40 bg-black/30" data-no-pan data-testid="drawer-backdrop" {...backdrop} />}
      <aside
        data-no-pan
        data-testid={testId}
        aria-label={title}
        className={`grim-dialog absolute inset-y-0 z-50 flex max-w-sm flex-col !border-[var(--orn-soft)] shadow-xl ${modal ? 'w-full' : 'w-3/5 min-w-[13.5rem] sm:w-full'} ${
          side === 'left' ? 'left-0 border-r' : 'right-0 border-l'
        }`}
      >
        <header className="flex items-center gap-2 border-b border-[var(--orn-faint)] p-3">
          <h2 className="grim-dialog-title flex-1">{title}</h2>
          <button className={btn} onClick={onClose}>
            {t('Close')}
          </button>
        </header>
        <div className="flex-1 overflow-y-auto p-3">{children}</div>
      </aside>
    </>
  );
}

// Choose an image file: resizes it in the browser before it is sent.
function useImagePicker(kind) {
  const ref = useRef(null);
  const [file, setFile] = useState(null);
  const input = (
    <input ref={ref} type="file" accept="image/*" hidden data-testid="scene-file" onChange={(e) => setFile(e.target.files[0] ?? null)} />
  );
  return {
    file,
    input,
    open: () => ref.current?.click(),
    prepare: () => prepareImage(file, kind),
  };
}

// How a picture of another shape than the screen is shown (shared/fits.js). `inline`: a small select for a list row.
function FitSelect({ value, onChange, fits, testId, inline = false }) {
  const t = useT();
  const select = (
    <select className={inline ? `${btn} px-2` : input} data-testid={testId} aria-label={t('Fit')} value={value} onChange={(e) => onChange(e.target.value)}>
      {fits.map((f) => (
        <option key={f} value={f}>
          {t(FIT_LABELS[f])}
        </option>
      ))}
    </select>
  );
  if (inline) return select;
  return (
    <label className="flex flex-col gap-1 text-sm">
      {t('Fit')}
      {select}
      <span className="text-xs opacity-60">{t('Best Fit shows the whole picture with black bars; Fill covers the screen and cuts off the edges; Stretch takes the shape of the screen.')}</span>
    </label>
  );
}

// The music player's playlists, for choosing a scene's track (GM).
function useMusicLibrary() {
  const [playlists, setPlaylists] = useState(null);
  useEffect(() => {
    let live = true;
    call('music:get').then((r) => live && r.ok && setPlaylists(r.playlists));
    const onUpdated = (u) => setPlaylists(u.playlists);
    socket.on('music:updated', onUpdated);
    return () => {
      live = false;
      socket.off('music:updated', onUpdated);
    };
  }, []);
  return playlists;
}

// A scene's track for one mode: any track of the music player's playlists, or none.
function MusicSelect({ value, playlists, onChange, testId, label }) {
  const t = useT();
  return (
    <select className={`${btn} max-w-full px-2`} data-testid={testId} aria-label={label} title={label} value={value ?? ''} onChange={(e) => onChange(e.target.value ? Number(e.target.value) : null)}>
      <option value="">{t('No music')}</option>
      {(playlists ?? []).map((pl) => (
        <optgroup key={pl.id} label={pl.name}>
          {pl.tracks.map((tr) => (
            <option key={tr.id} value={tr.id}>
              {tr.name}
            </option>
          ))}
        </optgroup>
      ))}
    </select>
  );
}

function NewSceneDialog({ folders, folderId, onClose }) {
  const t = useT();
  const [name, setName] = useState('');
  const [folder, setFolder] = useState(folderId);
  const [fit, setFit] = useState(DEFAULT_FIT);
  const pick = useImagePicker('background');
  return (
    <ActionDialog
      title={t('New scene')}
      submitLabel={t('Create')}
      onClose={onClose}
      canSubmit={name.trim().length > 0}
      run={async () => {
        let data;
        if (pick.file) {
          try {
            data = await pick.prepare();
          } catch (err) {
            return { ok: false, error: t(err.message) };
          }
        }
        return call('scene:create', { name, folderId: folder, data, fit });
      }}
    >
      <NameField label={t('Name')} value={name} onChange={setName} />
      <FolderSelect label={t('Folder')} folders={folders} value={folder} onChange={setFolder} />
      {pick.input}
      <button type="button" className={btn} data-testid="choose-background" onClick={pick.open}>
        {pick.file ? t('Background: {name}', { name: pick.file.name }) : t('Choose a background picture')}
      </button>
      <FitSelect value={fit} onChange={setFit} fits={SCENE_FITS} testId="scene-fit-new" />
    </ActionDialog>
  );
}

function RenameSceneDialog({ scene, onClose }) {
  const t = useT();
  const [name, setName] = useState(scene.name);
  return (
    <ActionDialog
      title={t('Rename scene')}
      submitLabel={t('Rename')}
      onClose={onClose}
      canSubmit={name.trim().length > 0}
      run={() => call('scene:rename', { id: scene.id, name })}
    >
      <NameField label={t('Name')} value={name} onChange={setName} />
    </ActionDialog>
  );
}

function MoveDialog({ title, folders, current, run, onClose }) {
  const t = useT();
  const [dest, setDest] = useState(current);
  return (
    <ActionDialog title={title} submitLabel={t('Move')} onClose={onClose} run={() => run(dest)}>
      <FolderSelect label={t('Move to')} folders={folders} value={dest} onChange={setDest} />
    </ActionDialog>
  );
}

function BackgroundDialog({ scene, onClose }) {
  const t = useT();
  const pick = useImagePicker('background');
  const [fit, setFit] = useState(scene.fit ?? DEFAULT_FIT);
  return (
    <ActionDialog
      title={t('Background: {name}', { name: scene.name })}
      submitLabel={t('Replace')}
      onClose={onClose}
      canSubmit={!!pick.file}
      run={async () => {
        try {
          return call('scene:set_image', { id: scene.id, data: await pick.prepare(), fit });
        } catch (err) {
          return { ok: false, error: t(err.message) };
        }
      }}
    >
      {pick.input}
      <button type="button" className={btn} onClick={pick.open}>
        {pick.file ? pick.file.name : t('Choose a new background picture')}
      </button>
      <FitSelect value={fit} onChange={setFit} fits={SCENE_FITS} testId="scene-fit-upload" />
    </ActionDialog>
  );
}

// A battle map is a picture of the place seen from above; its shape is kept so the grid fits.
export function BattleMapDialog({ scene, onClose }) {
  const t = useT();
  const [file, setFile] = useState(null);
  const [fit, setFit] = useState(scene.battleFit ?? DEFAULT_FIT);
  const ref = useRef(null);
  return (
    <ActionDialog
      title={t('Battle map: {name}', { name: scene.name })}
      submitLabel={t('Upload')}
      onClose={onClose}
      canSubmit={!!file}
      run={async () => {
        try {
          const { data, width, height } = await prepareImageInfo(file, 'background');
          return call('scene:set_battle_image', { id: scene.id, data, aspect: width / height, fit });
        } catch (err) {
          return { ok: false, error: t(err.message) };
        }
      }}
    >
      <input ref={ref} type="file" accept="image/*" hidden data-testid="battle-file" onChange={(e) => setFile(e.target.files[0] ?? null)} />
      <button type="button" className={btn} onClick={() => ref.current?.click()}>
        {file ? file.name : t('Choose the battle map picture')}
      </button>
      <FitSelect value={fit} onChange={setFit} fits={BATTLE_FITS} testId="battle-fit-upload" />
      <p className="text-xs opacity-60">{t('After uploading, switch to Battle and use Set grid to line the squares up with the map.')}</p>
    </ActionDialog>
  );
}

function ConfirmDialog({ title, text, label, run, onClose }) {
  return (
    <ActionDialog title={title} submitLabel={label} danger onClose={onClose} run={run}>
      <p className="text-sm">{text}</p>
    </ActionDialog>
  );
}

// A scene with a combat, open or waiting, has a small red C by its name and an End combat button (0.2.61, decided), so a forgotten one
// gets closed.
export function ScenesDrawer({ onClose }) {
  const t = useT();
  const { library, stage, toast } = useApp();
  const [dialog, setDialog] = useState(null);
  const done = () => setDialog(null);
  const playlists = useMusicLibrary();
  if (!library) return <Drawer title={t('Scenes')} side="right" onClose={onClose}><ListSkeleton /></Drawer>;
  const activeId = stage.scene?.id ?? null;
  // A scene's row shows only the settings of the mode the table is in: the Scene picture in Scene mode, the Battle map in Battle mode.
  const battleMode = stage.mode === 'battle';

  return (
    <Drawer title={t('Scenes')} side="right" onClose={onClose} testId="scenes-drawer">
      <button className={`${btnPrimary} mb-3 w-full`} data-testid="new-scene" onClick={() => setDialog({ kind: 'new', folderId: null })}>
        {t('New scene')}
      </button>
      <LibraryTree
        folders={library.sceneFolders}
        items={library.scenes}
        folderEvent="scene_folder"
        emptyText={t('No scenes yet.')}
        onAddItem={(folderId) => setDialog({ kind: 'new', folderId })}
        renderItem={(scene, { open, toggle }) => (
          <div data-testid="scene-row">
            <button className="flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left active:bg-white/10" onClick={toggle}>
              <span className="min-w-0 truncate">{scene.name}</span>
              {scene.fight && (
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-red-700 text-xs font-bold" data-testid="scene-fight" title={scene.fight.phase === 'active' ? t('A combat is going on here (round {n}).', { n: scene.fight.round }) : t('A combat is being set up here.')} aria-label={t('Combat')}>
                  {t('C')}
                </span>
              )}
              <span className="flex-1" />
              {scene.id === activeId && <span className="rounded bg-emerald-800 px-1.5 py-0.5 text-xs">{t('Active')}</span>}
            </button>
            {open && (
              <div className="flex flex-wrap gap-2 pb-2">
                {scene.id === activeId ? (
                  <button className={btn} data-testid="deactivate-scene" onClick={() => call('scene:activate', { id: null })}>
                    {t('Deactivate')}
                  </button>
                ) : (
                  <button className={btnPrimary} data-testid="activate-scene" onClick={() => call('scene:activate', { id: scene.id })}>
                    {t('Activate')}
                  </button>
                )}
                {scene.fight && (
                  <button
                    className={btnDanger}
                    data-testid="scene-end-combat"
                    onClick={async () => {
                      const r = await call('combat:end', { sceneId: scene.id });
                      if (!r.ok) toast(r.error);
                    }}
                  >
                    {scene.fight.phase === 'active' ? t('End combat') : t('Cancel combat')}
                  </button>
                )}
                <button className={btn} onClick={() => setDialog({ kind: 'rename', scene })}>
                  {t('Rename')}
                </button>
                {battleMode ? (
                  <>
                    <button className={btn} data-testid="battle-map-button" onClick={() => setDialog({ kind: 'battle-map', scene })}>
                      {scene.battleImageId ? t('Battle map (set)') : t('Battle map')}
                    </button>
                    <FitSelect inline value={scene.battleFit ?? DEFAULT_FIT} fits={BATTLE_FITS} testId="battle-fit" onChange={(fit) => call('scene:set_fit', { id: scene.id, which: 'battle', fit })} />
                    <MusicSelect value={scene.battleMusicTrackId} playlists={playlists} testId="battle-music" label={t('Battle music')} onChange={(trackId) => call('scene:set_music', { id: scene.id, which: 'battle', trackId })} />
                  </>
                ) : (
                  <>
                    <button className={btn} data-testid="background-button" onClick={() => setDialog({ kind: 'background', scene })}>
                      {t('Background')}
                    </button>
                    <FitSelect inline value={scene.fit ?? DEFAULT_FIT} fits={SCENE_FITS} testId="scene-fit" onChange={(fit) => call('scene:set_fit', { id: scene.id, which: 'scene', fit })} />
                    <MusicSelect value={scene.musicTrackId} playlists={playlists} testId="scene-music" label={t('Scene music')} onChange={(trackId) => call('scene:set_music', { id: scene.id, which: 'scene', trackId })} />
                  </>
                )}
                <button className={btn} onClick={() => setDialog({ kind: 'move', scene })}>
                  {t('Move')}
                </button>
                <button
                  className={btn}
                  data-testid="copy-scene"
                  onClick={async () => {
                    const r = await call('scene:copy', { id: scene.id });
                    if (!r.ok) toast(r.error);
                  }}
                >
                  {t('Copy')}
                </button>
                <button className={btnDanger} onClick={() => setDialog({ kind: 'delete', scene })}>
                  {t('Delete')}
                </button>
              </div>
            )}
          </div>
        )}
      />
      {dialog?.kind === 'new' && <NewSceneDialog folders={library.sceneFolders} folderId={dialog.folderId} onClose={done} />}
      {dialog?.kind === 'rename' && <RenameSceneDialog scene={dialog.scene} onClose={done} />}
      {dialog?.kind === 'background' && <BackgroundDialog scene={dialog.scene} onClose={done} />}
      {dialog?.kind === 'battle-map' && <BattleMapDialog scene={dialog.scene} onClose={done} />}
      {dialog?.kind === 'move' && (
        <MoveDialog
          title={t('Move {name}', { name: dialog.scene.name })}
          folders={library.sceneFolders}
          current={dialog.scene.folderId}
          run={(folderId) => call('scene:move', { id: dialog.scene.id, folderId })}
          onClose={done}
        />
      )}
      {dialog?.kind === 'delete' && (
        <ConfirmDialog
          title={t('Delete scene')}
          text={t('Delete {name} and everyone standing on it? This cannot be undone.', { name: dialog.scene.name })}
          label={t('Delete')}
          run={() => call('scene:delete', { id: dialog.scene.id })}
          onClose={done}
        />
      )}
    </Drawer>
  );
}

// ---- Cast -----------------------------------------------------------------------

function NewTempNpcDialog({ folders, folderId, onClose }) {
  const t = useT();
  const [name, setName] = useState('');
  const [folder, setFolder] = useState(folderId);
  const [isProp, setIsProp] = useState(false);
  const [size, setSize] = useState(1);
  const fileRef = useRef(null);
  const [file, setFile] = useState(null);
  return (
    <ActionDialog
      title={t('New temp NPC')}
      submitLabel={t('Create')}
      onClose={onClose}
      canSubmit={name.trim().length > 0}
      run={async () => {
        const r = await call('temp_npc:create', { name, folderId: folder, isProp, size });
        if (r.ok && file) return uploadPicture({ tempNpcId: r.id }, file, name, t);
        return r;
      }}
    >
      <p className="text-xs opacity-60">{t('A quick, sheet-less extra for the story. It only needs a name and a picture.')}</p>
      <NameField label={t('Name')} value={name} onChange={setName} />
      <FolderSelect label={t('Folder')} folders={folders} value={folder} onChange={setFolder} />
      <label className="flex min-h-10 items-center gap-3 text-sm">
        <input type="checkbox" className="h-5 w-5" data-testid="temp-npc-prop" checked={isProp} onChange={(e) => setIsProp(e.target.checked)} />
        {t('A prop or terrain (a crate, a tree, a wall) rather than a creature')}
      </label>
      <label className="flex flex-col gap-1 text-sm">
        {t('Token size on the battle map')}
        <select className={input} data-testid="temp-npc-size" value={size} onChange={(e) => setSize(Number(e.target.value))}>
          {[1, 2, 3, 4, 5, 6].map((n) => (
            <option key={n} value={n}>
              {n}x{n}
            </option>
          ))}
        </select>
      </label>
      <input ref={fileRef} type="file" accept="image/*" hidden data-testid="temp-npc-file" onChange={(e) => setFile(e.target.files[0] ?? null)} />
      <button type="button" className={btn} onClick={() => fileRef.current?.click()}>
        {file ? t('Picture: {name}', { name: file.name }) : t('Choose a first picture (optional)')}
      </button>
    </ActionDialog>
  );
}

// One summonable row: a character or a temp NPC.
//  - A character's row is one button: in Scene mode it opens the Summon dialog, in Battle mode it places the token (or takes it off). Its
//    pictures are added on its sheet; a figure is taken off the stage with its own menu (Remove).
//  - A temp NPC keeps its buttons (Summon or Place/Remove token, size, Rename, Move, Delete); its pictures are added in the Summon dialog.
function CastRow({ owner, name, badge, stage, extra }) {
  const t = useT();
  const { toast } = useApp();
  const battleMode = stage.mode === 'battle';
  const temp = owner.kind === 'temp_npc';
  const onStage = battleMode
    ? stage.battle?.tokens.find((tk) => tk.ownerKind === owner.kind && tk.ownerId === owner.id)
    : stage.summons.find((s) => s.ownerKind === owner.kind && s.ownerId === owner.id);
  const key = temp ? { tempNpcId: owner.id } : { characterId: owner.id };
  const [choosing, setChoosing] = useState(false);

  // In Battle mode the same list places tokens on the map instead of summoning to the stage.
  // Placing is two taps: this row, then the square on the map (BattleView). A token already on the map is taken off at once.
  const placing = usePlacing();
  const waiting = placing && placing.owner.kind === owner.kind && placing.owner.id === owner.id;
  async function toggleToken() {
    if (onStage) {
      const r = await call('battle:remove', { id: onStage.id });
      if (!r.ok) toast(r.error);
      return;
    }
    setPlacing(waiting ? null : { owner, key, name });
  }

  const badgeTag = badge && <span className={`rounded px-1.5 py-0.5 text-xs ${badge === 'PC' ? 'bg-emerald-800' : 'bg-slate-700'}`}>{t(badge)}</span>;
  const where = onStage ? (
    <span className="text-xs opacity-60" data-testid="cast-where">
      {onStage.hidden ? t('hidden') : battleMode ? t('on map') : t('on stage')}
    </span>
  ) : (
    battleMode &&
    waiting && (
      <span className="text-xs text-amber-300" data-testid="cast-placing">
        {t('tap the map')}
      </span>
    )
  );
  const dialog = choosing && <SummonDialog owner={owner} name={name} onClose={() => setChoosing(false)} />;

  if (!temp) {
    return (
      <div data-testid="cast-row" data-name={name}>
        <button
          data-testid="summon-cast"
          data-on={onStage ? 'true' : 'false'}
          className="flex min-h-11 w-full items-center gap-2 rounded-lg bg-white/5 px-2 text-left active:bg-white/15"
          onClick={battleMode ? toggleToken : () => setChoosing(true)}
        >
          {badgeTag}
          <span className="flex-1 truncate">{name}</span>
          {where}
        </button>
        {dialog}
      </div>
    );
  }

  return (
    <div data-testid="cast-row" data-name={name} className="rounded-lg bg-white/5 p-2">
      <div className="flex items-center gap-2">
        {badgeTag}
        <span className="flex-1 truncate">{name}</span>
        {where}
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
        {battleMode ? (
          <button className={onStage ? btn : btnPrimary} data-testid={onStage ? 'dismiss-cast' : 'summon-cast'} onClick={toggleToken}>
            {onStage ? t('Remove token') : t('Place token')}
          </button>
        ) : (
          <button className={btnPrimary} data-testid="summon-cast" onClick={() => setChoosing(true)}>
            {t('Summon')}
          </button>
        )}
        {extra}
      </div>
      {dialog}
    </div>
  );
}

// Summon, or change the picture of a figure that is already on the stage: the pictures to choose from, and the Silhouette switch.
// The switch is never remembered: it is off every time the dialog opens, so choosing a picture with it off also reveals a silhouette.
// A temp NPC's pictures are managed here too (it has no sheet): Add pictures, and a delete on each.
function SummonDialog({ owner, name, onClose }) {
  const t = useT();
  const { toast, stage } = useApp();
  const temp = owner.kind === 'temp_npc';
  const key = temp ? { tempNpcId: owner.id } : { characterId: owner.id };
  const pictures = usePictures(key);
  const [silhouette, setSilhouette] = useState(false);
  const confirm = useConfirm();
  // The script the name is shown in (shared/scripts.js): Regular every time the dialog opens, like the Silhouette switch.
  const [script, setScript] = useState('regular');
  const [busy, setBusy] = useState(false);
  const fileRef = useRef(null);
  const onStage = stage.summons.find((s) => s.ownerKind === owner.kind && s.ownerId === owner.id);

  async function choose(p) {
    const r = onStage ? await call('stage:update', { id: onStage.id, pictureId: p.id, silhouette, script }) : await call('stage:summon', { ...key, pictureId: p.id, silhouette, script });
    if (!r.ok) toast(r.error);
    onClose();
  }

  async function addFiles(e) {
    const files = [...e.target.files];
    e.target.value = '';
    setBusy(true);
    for (const file of files) {
      const r = await uploadPicture(key, file, file.name.replace(/\.[^.]+$/, ''), t);
      if (!r.ok) toast(r.error ?? t('Upload failed.'));
    }
    setBusy(false);
  }

  return (
    <Dialog title={onStage ? t('Change picture: {name}', { name }) : t('Summon: {name}', { name })} onClose={onClose}>
      <div className="flex flex-col gap-3" data-testid="summon-dialog">
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-0.5 h-5 w-5" data-testid="silhouette-toggle" checked={silhouette} onChange={(e) => setSilhouette(e.target.checked)} />
          <span>
            {t('Silhouette')}
            <span className="block text-xs opacity-60">{t('Shows only a black shape and the name ???, to reveal the character later.')}</span>
          </span>
        </label>
        <label className="flex flex-col gap-1 text-sm">
          {t('Name written in')}
          <select className="min-h-11 rounded-lg border border-white/20 bg-black/30 px-2 text-base" data-testid="script-select" value={script} onChange={(e) => setScript(e.target.value)}>
            {SCRIPTS.map((sc) => (
              <option key={sc} value={sc}>
                {t(SCRIPT_LABELS[sc])}
              </option>
            ))}
          </select>
          <span className="text-xs opacity-60">{t('Regular shows the name as typed. A race script hides it from the players until they can read it (you see the script and the real name).')}</span>
        </label>
        <div>
          <div className="mb-1 text-sm opacity-70">{t('Choose a picture')}</div>
          {pictures === null && <ListSkeleton rows={3} />}
          {pictures?.length === 0 && <p className="text-sm opacity-60">{temp ? t('No pictures yet. Add one below.') : t('No pictures yet. Add them on the character sheet.')}</p>}
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {pictures?.map((p) => (
              <div key={p.id} className="relative">
                <button
                  data-testid="summon-pick"
                  aria-label={p.name || t('Picture')}
                  aria-pressed={p.id === onStage?.pictureId}
                  className={`flex h-24 w-full items-center justify-center overflow-hidden rounded bg-white/5 active:bg-white/15 ${p.id === onStage?.pictureId ? 'ring-2 ring-violet-500' : ''}`}
                  onClick={() => choose(p)}
                >
                  <img src={imageUrl(p.imageId)} alt="" className="max-h-full max-w-full object-contain" />
                </button>
                {temp && (
                  <button
                    data-testid="summon-delete-picture"
                    aria-label={t('Delete {name}', { name: p.name || t('picture') })}
                    className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-black/70 text-sm active:bg-red-800"
                    onClick={() => confirm.ask({ title: t('Delete picture'), text: t('Delete {name}? This cannot be undone.', { name: p.name || t('picture') }), run: () => call('picture:delete', { id: p.id }) })}
                  >
                    <Glyph name="x" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
        {temp && (
          <>
            <input ref={fileRef} type="file" accept="image/*" multiple hidden data-testid="picture-file" onChange={addFiles} />
            <button className={btn} disabled={busy} data-testid="add-picture" onClick={() => fileRef.current?.click()}>
              {busy ? t('Uploading...') : t('Add pictures')}
            </button>
          </>
        )}
        {confirm.dialog}
        <div className="flex justify-end">
          <button className={btn} data-testid="summon-cancel" onClick={onClose}>
            {t('Close')}
          </button>
        </div>
      </div>
    </Dialog>
  );
}

// The characters in their folders (as on the Characters page). Folders are collapsed until opened; a search opens
// every folder that holds a match.
function CharacterTree({ folders, characters, searching, renderRow }) {
  const t = useT();
  const [open, setOpen] = useState(() => new Set());
  const inside = (folderId) => characters.filter((c) => c.folderId === folderId);
  const total = (folderId) => inside(folderId).length + folders.filter((f) => f.parentId === folderId).reduce((n, f) => n + total(f.id), 0);
  const toggle = (id) =>
    setOpen((cur) => {
      const next = new Set(cur);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  function branch(parentId, depth) {
    return (
      <>
        {folders
          .filter((f) => f.parentId === parentId && (!searching || total(f.id) > 0))
          .map((f) => {
            const shown = searching || open.has(f.id);
            return (
              <li key={`f${f.id}`} style={{ paddingLeft: depth ? 12 : 0 }} data-testid="cast-folder-item">
                <button
                  data-testid="cast-folder"
                  data-name={f.name}
                  aria-expanded={shown}
                  className={`flex min-h-11 w-full items-center gap-2 rounded-lg px-2 text-left font-medium active:bg-white/10 ${shown ? OPEN_FOLDER : ''}`}
                  onClick={() => toggle(f.id)}
                >
                  <span aria-hidden>{shown ? '[-]' : '[+]'}</span>
                  <span className="flex-1 truncate">{f.name}</span>
                  <span className="text-xs opacity-60" aria-label={t('{n} characters', { n: total(f.id) })}>
                    {total(f.id)}
                  </span>
                </button>
                {shown && <ul className="flex flex-col gap-2 pb-2">{branch(f.id, depth + 1)}</ul>}
              </li>
            );
          })}
        {inside(parentId).map((c) => (
          <li key={`c${c.id}`} style={{ paddingLeft: depth ? 12 : 0 }}>
            {renderRow(c)}
          </li>
        ))}
      </>
    );
  }
  return <ul className="flex flex-col gap-2">{branch(null, 0)}</ul>;
}

export function CastDrawer({ onClose }) {
  const t = useT();
  const { roster, library, stage } = useApp();
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(null);
  const done = () => setDialog(null);
  const q = query.trim().toLowerCase();
  const characters = (roster?.characters ?? []).filter((c) => c.name.toLowerCase().includes(q));

  if (!library) return <Drawer title={t('Cast')} side="left" onClose={onClose} modal={false}><ListSkeleton /></Drawer>;

  return (
    <Drawer title={t('Cast')} side="left" onClose={onClose} testId="cast-drawer" modal={false}>
      <input className={`${input} mb-3`} placeholder={t('Search')} value={query} onChange={(e) => setQuery(e.target.value)} />

      <h3 className="mb-2 text-sm uppercase tracking-wide opacity-60">{t('Characters')}</h3>
      <div className="mb-4">
        {characters.length === 0 && <p className="text-sm opacity-60">{t('No characters.')}</p>}
        <CharacterTree
          folders={roster?.folders ?? []}
          characters={characters}
          searching={q.length > 0}
          renderRow={(c) => (
            <CastRow
              owner={{ kind: 'character', id: c.id }}
              name={c.name}
              badge={c.type === 'pc' ? T('PC') : T('NPC')}
              stage={stage}
            />
          )}
        />
      </div>

      <h3 className="mb-2 text-sm uppercase tracking-wide opacity-60">{t('Temp NPCs')}</h3>
      <button className={`${btn} mb-2 w-full`} data-testid="new-temp-npc" onClick={() => setDialog({ kind: 'new-npc', folderId: null })}>
        {t('New temp NPC')}
      </button>
      <LibraryTree
        folders={library.tempNpcFolders}
        items={library.tempNpcs.filter((n) => n.name.toLowerCase().includes(q))}
        folderEvent="temp_npc_folder"
        emptyText={t('No temp NPCs yet.')}
        onAddItem={(folderId) => setDialog({ kind: 'new-npc', folderId })}
        renderItem={(n) => (
          <div className="mb-2">
            <CastRow
              owner={{ kind: 'temp_npc', id: n.id }}
              name={n.name}
              badge={n.isProp ? T('PROP') : T('TEMP')}
              stage={stage}
              extra={
                <>
                  <select
                    className={`${btn} px-2`}
                    aria-label={t('Token size of {name}', { name: n.name })}
                    value={n.size}
                    onChange={(e) => call('temp_npc:set_size', { id: n.id, size: Number(e.target.value) })}
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n}x{n}
                      </option>
                    ))}
                  </select>
                  <button className={btn} onClick={() => setDialog({ kind: 'rename-npc', npc: n })}>
                    {t('Rename')}
                  </button>
                  <button className={btn} onClick={() => setDialog({ kind: 'move-npc', npc: n })}>
                    {t('Move')}
                  </button>
                  <button className={btnDanger} onClick={() => setDialog({ kind: 'delete-npc', npc: n })}>
                    {t('Delete')}
                  </button>
                </>
              }
            />
          </div>
        )}
      />

      {dialog?.kind === 'new-npc' && <NewTempNpcDialog folders={library.tempNpcFolders} folderId={dialog.folderId} onClose={done} />}
      {dialog?.kind === 'rename-npc' && <RenameNpc npc={dialog.npc} onClose={done} />}
      {dialog?.kind === 'move-npc' && (
        <MoveDialog
          title={t('Move {name}', { name: dialog.npc.name })}
          folders={library.tempNpcFolders}
          current={dialog.npc.folderId}
          run={(folderId) => call('temp_npc:move', { id: dialog.npc.id, folderId })}
          onClose={done}
        />
      )}
      {dialog?.kind === 'delete-npc' && (
        <ConfirmDialog
          title={t('Delete temp NPC')}
          text={t('Delete {name} and its pictures? This cannot be undone.', { name: dialog.npc.name })}
          label={t('Delete')}
          run={() => call('temp_npc:delete', { id: dialog.npc.id })}
          onClose={done}
        />
      )}
    </Drawer>
  );
}

function RenameNpc({ npc, onClose }) {
  const t = useT();
  const [name, setName] = useState(npc.name);
  return (
    <ActionDialog
      title={t('Rename temp NPC')}
      submitLabel={t('Rename')}
      onClose={onClose}
      canSubmit={name.trim().length > 0}
      run={() => call('temp_npc:rename', { id: npc.id, name })}
    >
      <NameField label={t('Name')} value={name} onChange={setName} />
    </ActionDialog>
  );
}
