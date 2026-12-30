import { useApp } from '../AppContext.jsx';
import { useT } from '../i18n.jsx';
import { Avatar } from './Avatar.jsx';
import { PATCH } from '../lib/patchNotes.js';
import { Glyph } from './Glyph.jsx';

// Deterministic color per name so the initial badge is stable.
function hue(name) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.codePointAt(0)) % 360;
  return h;
}

export function Initial({ name, size = 'h-12 w-12 text-xl', square = false }) {
  return (
    <span
      className={`flex shrink-0 items-center justify-center ${square ? '' : 'rounded-full'} font-semibold ${size}`}
      style={{ background: `radial-gradient(circle at 35% 30%, hsl(${hue(name)} 40% 42%), hsl(${hue(name)} 45% 22%))`, boxShadow: 'inset 0 0 0 1px var(--orn), inset 0 0 0 3px rgba(0,0,0,.35)', fontFamily: 'var(--caps)', color: '#fff7dc' }}
    >
      {(name.trim()[0] || '?').toUpperCase()}
    </span>
  );
}

const card =
  'flex min-h-16 w-full items-center gap-3 group-card p-3 text-left active:bg-white/15';

export default function Picker({ onSettings }) {
  const t = useT();
  const { pcs, pcsLoaded, notice, dismissNotice, choose } = useApp();

  return (
    <main className="mx-auto flex min-h-full max-w-md flex-col gap-3 p-4">
      <div className="flex justify-end">
        <button className="min-h-10 rounded-lg bg-white/10 px-3 text-sm active:bg-white/20" data-testid="open-settings" onClick={onSettings}>
          {t('Settings')}
        </button>
      </div>
      <h1 className="grim-dialog-title !justify-center text-center !text-4xl after:!hidden">Tarrot VTT</h1>
      <p className="text-center text-xs opacity-60" data-testid="patch-note">
        <span className="font-semibold" data-testid="patch-version">
          v{PATCH.version}
        </span>
        {' · '}
        {t(PATCH.note)}
      </p>
      <p className="grim-title text-center text-lg opacity-90">{t('Who are you?')}</p>

      {notice && (
        <div
          role="status"
          data-testid="notice"
          className="flex items-start justify-between gap-2 rounded-lg bg-amber-900/60 p-3 text-sm"
        >
          <span>{notice}</span>
          <button className="min-h-8 px-2" aria-label={t('Dismiss')} onClick={dismissNotice}>
            <Glyph name="x" />
          </button>
        </div>
      )}

      <button className={card} data-testid="pick-gm" onClick={() => choose({ role: 'gm' })}>
        <span className="grim-crest flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-lg">
          GM
        </span>
        <span className="grim-title text-xl">{t('Game Master')}</span>
      </button>

      <button className={card} data-testid="pick-display" onClick={() => choose({ role: 'display' })}>
        <span className="grim-crest flex h-12 w-12 shrink-0 items-center justify-center rounded-full text-sm" style={{ '--tone': '#475569', '--tone-deep': '#1e293b' }}>
          TV
        </span>
        <span className="flex flex-col">
          <span className="grim-title text-xl">{t('Display Screen')}</span>
          <span className="text-xs opacity-60">{t('Shows the current scene on the table screen')}</span>
        </span>
      </button>

      <h2 className="grim-h mt-2 text-sm uppercase tracking-wide">{t('Player characters')}</h2>
      {pcs.length === 0 && <p className="text-sm opacity-60">{pcsLoaded ? t('No characters yet. Ask the GM to create one.') : t('Loading...')}</p>}
      {pcs.map((pc) => (
        <button
          key={pc.id}
          className={card}
          data-testid="pick-pc"
          onClick={() => choose({ role: 'player', characterId: pc.id })}
        >
          <Avatar name={pc.name} imageId={pc.portraitImageId} crop={pc.portraitCrop} testId="picker-portrait" />
          <span className="grim-title text-xl">{pc.name}</span>
        </button>
      ))}
    </main>
  );
}
