import { useT } from '../../i18n.jsx';

// Pop-out (see the README, "Pop-out"): a character sheet in a browser window of its own (the /popout/<id> page: only the sheet, live and
// editable, no top bar or chat), to keep it beside the map. A player pops out their own PC, the GM any character. Each character has
// its own window (popping out again brings it back with the sheet reloaded).
export const isPopout = () => window.location.pathname.startsWith('/popout');
export function popOut(characterId) {
  const w = Math.min(1200, Math.round(window.screen.availWidth * 0.6));
  const h = Math.min(1000, Math.round(window.screen.availHeight * 0.9));
  window.open(characterId != null ? `/popout/${characterId}` : '/popout', `tarrot-sheet-${characterId ?? 'mine'}`, `popup,width=${w},height=${h}`);
}

export function PopOutButton({ characterId = null, className = 'flex min-h-10 items-center justify-center rounded-lg bg-white/10 px-3 active:bg-white/20', testId = 'pop-out' }) {
  const t = useT();
  return (
    <button className={className} data-testid={testId} aria-label={t('Pop out the character sheet')} title={t('Pop out the character sheet (a window of its own)')} onClick={() => popOut(characterId)}>
      <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M14 4h6v6M20 4l-9 9" />
        <path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" />
      </svg>
    </button>
  );
}

// A player's tool bar on the left of the Scene in Scene mode (in Battle mode the button is in the map's tool bar).
export function PlayerSceneTools() {
  return (
    <div className="ui-chrome absolute left-2 top-1/2 z-20 flex w-14 -translate-y-1/2 flex-col gap-1 rounded-xl bg-black/55 p-1 backdrop-blur" data-no-pan data-testid="player-tools">
      <PopOutButton />
    </div>
  );
}
