import { PopOutButton, isPopout } from '../scene/PopOut.jsx';
import { Images, CircleUserRound, Clapperboard } from 'lucide-react';
import { SectionHeading } from '../Heading.jsx';
import { useRef, useState } from 'react';
import { call, useApp } from '../../AppContext.jsx';
import Dialog, { btn, btnPrimary } from '../Dialog.jsx';
import { imageUrl, prepareImage } from '../../lib/image.js';
import { PicturesManager, usePictures } from '../scene/Pictures.jsx';
import { TokenFace } from '../scene/TokenFace.jsx';
import { useT } from '../../i18n.jsx';
import { CropDialog } from '../Crop.jsx';
import { Avatar } from '../Avatar.jsx';

const heading = 'grim-h mb-2 text-sm uppercase tracking-wide opacity-60';

// The character's picture collection (Scene art, later Battle tokens).
export function PicturesSection({ s }) {
  const t = useT();
  return (
    <section aria-label={t('Pictures')}>
      <SectionHeading as="h2" icon={Images}>{t('Pictures')}</SectionHeading>
      <div className="group-card p-3">
        <PicturesManager owner={{ characterId: s.characterId }} portrait={s.character.portraitImageId ?? null} />
      </div>
    </section>
  );
}

// The character's Portrait (PC or NPC), the first thing on the sheet: the whole picture, about 12rem tall, with one small button over its corner to upload or change it.
// It is also shown in the roster, on the picker and in the combat order.
export function PortraitSection({ s }) {
  const t = useT();
  const { toast } = useApp();
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [cropping, setCropping] = useState(false);
  const imageId = s.character.portraitImageId;

  async function onFile(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    let r;
    try {
      r = await call('portrait:set', { characterId: s.characterId, data: await prepareImage(file, 'character') });
    } catch (err) {
      r = { ok: false, error: t(err.message) };
    }
    setBusy(false);
    if (!r.ok) toast(r.error ?? t('Upload failed.'));
  }

  return (
    <section aria-label={t('Portrait')} data-testid="portrait">
      <div className={`relative flex items-center justify-center overflow-hidden rounded-xl border border-white/10 bg-black/30 ${imageId ? 'h-48' : 'h-20'}`}>
        {imageId ? <img src={imageUrl(imageId)} alt={t('Portrait')} className="max-h-full max-w-full object-contain" data-testid="portrait-image" /> : <p className="mr-auto w-1/2 pl-4 text-sm opacity-60">{t('No Portrait yet.')}</p>}
        <input ref={fileRef} type="file" accept="image/*" hidden data-testid="portrait-file" onChange={onFile} />
        {/* Pop out this sheet into a window of its own (not in the pop-out window itself). */}
        {!isPopout() && <PopOutButton characterId={s.characterId} testId="sheet-pop-out" className="absolute right-2 top-2 flex min-h-8 items-center rounded-lg bg-black/70 px-2 active:bg-black/90" />}
        <button className="absolute bottom-2 right-2 min-h-8 rounded-lg bg-black/70 px-2.5 text-xs active:bg-black/90" disabled={busy} data-testid="portrait-set" onClick={() => fileRef.current?.click()}>
          {busy ? t('Uploading...') : imageId ? t('Change Portrait') : t('Set Portrait')}
        </button>
        {imageId && (
          // The round thumbnail (roster, picker, combat order) and its Crop editor.
          <button className="absolute bottom-2 left-2 flex items-center gap-2 rounded-lg bg-black/70 py-1 pl-1 pr-2.5 text-xs active:bg-black/90" data-testid="portrait-crop" onClick={() => setCropping(true)}>
            <Avatar name={s.character.name} imageId={imageId} crop={s.character.portraitCrop} size="h-7 w-7 text-xs" testId="portrait-thumb" />
            {t('Crop')}
          </button>
        )}
      </div>
      {cropping && <CropDialog characterId={s.characterId} which="portrait" imageId={imageId} crop={s.character.portraitCrop} onClose={() => setCropping(false)} />}
    </section>
  );
}

// The character's Battle token, as it looks on the map (round, with the ring of a PC or an NPC). By default it is cut from the picture the
// character shows on the scene (or its first picture); a custom token can be uploaded instead, and Use default brings the default back.
export function TokenSection({ s }) {
  const t = useT();
  const { toast, stage } = useApp();
  const pictures = usePictures({ characterId: s.characterId });
  const fileRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [cropping, setCropping] = useState(false);
  const custom = s.character.tokenImageId ?? null;
  const onScene = stage.summons.find((x) => x.ownerKind === 'character' && x.ownerId === s.characterId);
  const source = onScene?.imageId ?? pictures?.[0]?.imageId ?? null;
  const ring = s.character.type === 'pc' ? '#34d399' : '#f87171';

  async function onFile(e) {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    setBusy(true);
    let r;
    try {
      r = await call('token:set', { characterId: s.characterId, data: await prepareImage(file, 'character') });
    } catch (err) {
      r = { ok: false, error: t(err.message) };
    }
    setBusy(false);
    if (!r.ok) toast(r.error ?? t('Upload failed.'));
  }

  return (
    <section aria-label={t('Token')}>
      <SectionHeading as="h2" icon={CircleUserRound}>{t('Token')}</SectionHeading>
      <div className="flex items-center gap-3 group-card p-3" data-testid="token-section">
        <div className="relative h-20 w-20 shrink-0 overflow-hidden rounded-full bg-black/35" style={{ boxShadow: `0 0 0 3px ${ring}` }} data-testid="token-preview" data-kind={custom ? 'custom' : 'default'}>
          {custom || source ? <TokenFace imageId={source} tokenImageId={custom} crop={s.character.tokenCrop} alt={t('Token')} /> : null}
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <p className="text-xs opacity-60">{custom ? t('A custom token.') : source ? t('Made from the picture on the scene, or the first picture.') : t('Add a picture or a custom token.')}</p>
          <input ref={fileRef} type="file" accept="image/*" hidden data-testid="token-file" onChange={onFile} />
          <div className="flex flex-wrap gap-2">
            <button className={btn} disabled={busy} data-testid="token-set" onClick={() => fileRef.current?.click()}>
              {busy ? t('Uploading...') : custom ? t('Change token') : t('Set token')}
            </button>
            {!custom && source && (
              <button className={btn} data-testid="token-crop" onClick={() => setCropping(true)}>
                {t('Crop')}
              </button>
            )}
            {custom && (
              <button
                className={btn}
                data-testid="token-default"
                onClick={async () => {
                  const r = await call('token:clear', { characterId: s.characterId });
                  if (!r.ok) toast(r.error);
                }}
              >
                {t('Use default')}
              </button>
            )}
          </div>
        </div>
      </div>
      {cropping && <CropDialog characterId={s.characterId} which="token" imageId={source} crop={s.character.tokenCrop} onClose={() => setCropping(false)} />}
    </section>
  );
}

// A player puts their own PC on the scene, or takes it off again.
export function StageSection({ s }) {
  const t = useT();
  const { stage, toast } = useApp();
  const pictures = usePictures({ characterId: s.characterId });
  const [choosing, setChoosing] = useState(false);
  if (s.character.type !== 'pc') return null;

  const onStage = stage.summons.find((x) => x.ownerKind === 'character' && x.ownerId === s.characterId);

  async function summon(pictureId) {
    const r = await call('stage:summon', { characterId: s.characterId, pictureId });
    if (!r.ok) toast(r.error);
  }

  return (
    <section aria-label={t('Stage')}>
      <SectionHeading as="h2" icon={Clapperboard}>{t('Scene')}</SectionHeading>
      <div className="group-card p-3">
        {!stage.scene ? (
          <p className="text-sm opacity-70">{t('No scene is active right now.')}</p>
        ) : (
          <>
            <p className="mb-2 text-sm opacity-70">
              {t('Scene: {name}', { name: stage.scene.name })}
            </p>
            {onStage ? (
              <button
                className={btn}
                data-testid="leave-stage"
                onClick={async () => {
                  const r = await call('stage:dismiss', { id: onStage.id });
                  if (!r.ok) toast(r.error);
                }}
              >
                {t('Leave the stage')}
              </button>
            ) : (
              <button
                className={btnPrimary}
                data-testid="join-stage"
                disabled={!pictures}
                onClick={() => {
                  if (!pictures?.length) toast(t('Add a picture below first.'));
                  else if (pictures.length === 1) summon(pictures[0].id);
                  else setChoosing(true);
                }}
              >
                {t('Join the stage')}
              </button>
            )}
          </>
        )}
      </div>
      {choosing && (
        <Dialog title={t('Choose a picture')} onClose={() => setChoosing(false)}>
          <div className="grid grid-cols-3 gap-2">
            {pictures.map((p) => (
              <button
                key={p.id}
                className="flex h-28 items-center justify-center overflow-hidden rounded bg-white/5 active:bg-white/15"
                aria-label={p.name || t('Picture')}
                onClick={() => {
                  setChoosing(false);
                  summon(p.id);
                }}
              >
                <img src={imageUrl(p.imageId)} alt="" className="max-h-full max-w-full object-contain" />
              </button>
            ))}
          </div>
          <button className={`${btn} mt-3 w-full`} onClick={() => setChoosing(false)}>
            {t('Close')}
          </button>
        </Dialog>
      )}
    </section>
  );
}
