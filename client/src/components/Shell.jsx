import { NavLink } from 'react-router-dom';
import { ArrowLeftRight, CalendarDays, Map as MapIcon, ScrollText, SlidersHorizontal, Sparkles, Users } from 'lucide-react';
import { useApp } from '../AppContext.jsx';
import { useIsDesktop } from '../lib/useMedia.js';
import { Initial } from './Picker.jsx';
import ChatPanel from './ChatPanel.jsx';
import { TarotInfo } from './TarotStar.jsx';
import { AttackInbox } from './AttackCard.jsx';
import { SaveInbox } from './SavePrompt.jsx';
import { ContestInbox } from './ContestPrompt.jsx';
import { ReactionInbox } from './ReactionPrompt.jsx';
import { HealInbox } from './body/HealDialog.jsx';
import MusicBar from '../music/MusicBar.jsx';
import Dialog, { btn, btnPrimary } from './Dialog.jsx';
import { useT } from '../i18n.jsx';
import { SettingsBody } from './Settings.jsx';
import { useState } from 'react';
import { SearchBox } from './SearchBox.jsx';
import { CombatCardHost } from './sheet/CombatCard.jsx';

// Top bar shown once an identity is chosen: who you are, connection state,
// and the way back to the picker. Also hosts the chat, toasts and incoming
// trade offers, which must be reachable from every page.
export default function Shell({ children }) {
  const t = useT();
  const { identity, pcs, connected, switchIdentity, toasts, offers, respondTrade } = useApp();
  const isGm = identity.role === 'gm';
  const pc = pcs.find((c) => c.id === identity.characterId);
  const label = isGm ? t('Game Master') : (pc?.name ?? '...');
  const offer = offers[0];
  const desktop = useIsDesktop();
  const [settingsOpen, setSettingsOpen] = useState(false);
  // The GM can view the scene on any device; players only on a desktop (phones stay on the controls).
  // The Events board is for everyone, on every device.
  // Each section has an icon; on a phone only the icon shows (the name stays for screen readers), so the top bar fits.
  const links = isGm
    ? [['/', 'Characters', t('Characters'), Users], ['/scene', 'Scene', t('Scene'), MapIcon], ['/arcane', 'Arcane', t('Arcane'), Sparkles], ['/events', 'Events', t('Events'), CalendarDays]]
    : desktop
      ? [['/', 'Sheet', t('Sheet'), ScrollText], ['/scene', 'Scene', t('Scene'), MapIcon], ['/events', 'Events', t('Events'), CalendarDays]]
      : [['/', 'Sheet', t('Sheet'), ScrollText], ['/events', 'Events', t('Events'), CalendarDays]];

  return (
    <div className="flex min-h-full flex-col">
      <header data-app-header className="glass-bar sticky top-0 z-20 flex h-14 items-center gap-1.5 px-2 sm:gap-3 sm:px-4">
        {isGm ? (
          <span className="grim-crest flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-sm">
            {t('GM')}
          </span>
        ) : (
          <Initial name={label} size="h-9 w-9 text-base" />
        )}
        <span data-testid="whoami" className={`grim-title min-w-0 flex-1 truncate text-lg ${isGm ? 'max-sm:text-[0px]' : ''}`}>
          {label}
        </span>
        <MusicBar />
        {links.length > 0 && (
          <nav className="flex min-w-0 shrink gap-1 overflow-x-auto [scrollbar-width:none]" aria-label={t('Sections')}>
            {links.map(([to, id, text, Icon]) => (
              <NavLink
                key={to}
                to={to}
                end
                data-testid={`nav-${id.toLowerCase()}`}
                title={text}
                className={({ isActive }) =>
                  `nav-plaque flex min-h-10 min-w-10 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3 ${isActive ? 'active' : ''}`
                }
              >
                <Icon className="h-[18px] w-[18px] shrink-0" aria-hidden="true" />
                <span className="sr-only sm:not-sr-only">{text}</span>
              </NavLink>
            ))}
          </nav>
        )}
        {!connected && (
          <span data-testid="offline" className="text-xs text-amber-400">
            {t('Reconnecting...')}
          </span>
        )}
        <SearchBox />
        {/* The GM and players: Settings (a player's own colour is set there; the Display has none). */}
        {(isGm || identity.role === 'player') && (
          <button data-testid="open-settings-gm" aria-label={t('Settings')} title={t('Settings')} className="nav-plaque flex min-h-11 shrink-0 items-center rounded-lg px-2.5 sm:px-3" onClick={() => setSettingsOpen(true)}>
            <SlidersHorizontal className="h-[18px] w-[18px] sm:hidden" aria-hidden="true" />
            <span className="hidden sm:inline">{t('Settings')}</span>
          </button>
        )}
        <button
          data-testid="switch-identity"
          title={t('Switch')}
          className="nav-plaque flex min-h-11 min-w-11 items-center justify-center gap-1.5 rounded-lg px-2.5 sm:px-3"
          onClick={switchIdentity}
        >
          <ArrowLeftRight className="h-[18px] w-[18px] sm:hidden" aria-hidden="true" />
          <span className="sr-only sm:not-sr-only">{t('Switch')}</span>
        </button>
      </header>
      <div className="flex-1">{children}</div>

      {settingsOpen && (
        <Dialog title={t('Settings')} onClose={() => setSettingsOpen(false)}>
          <SettingsBody />
          <button className={`${btn} mt-4 w-full`} data-testid="settings-close" onClick={() => setSettingsOpen(false)}>
            {t('Close')}
          </button>
        </Dialog>
      )}

      <ChatPanel />
      <CombatCardHost />
      <TarotInfo />
      {isGm && <AttackInbox />}
      <SaveInbox />
      <ContestInbox />
      <ReactionInbox />
      <HealInbox />

      <div className="pointer-events-none fixed inset-x-0 top-16 z-50 flex flex-col items-center gap-2 px-4">
        {toasts.map((t) => (
          <div key={t.id} role="status" className="grim-dialog pointer-events-auto rounded-lg px-4 py-2 text-sm shadow-lg">
            {t.text}
          </div>
        ))}
      </div>

      {offer && (
        <Dialog title={t('Item offered')} onClose={() => {}}>
          <p className="mb-3 text-sm" data-testid="trade-offer">
            {t('{from} wants to give you {item}.', { from: offer.fromName, item: offer.itemName })}
          </p>
          <div className="flex justify-end gap-2">
            <button className={btn} data-testid="trade-decline" onClick={() => respondTrade(offer.offerId, false)}>
              {t('Decline')}
            </button>
            <button className={btnPrimary} data-testid="trade-accept" onClick={() => respondTrade(offer.offerId, true)}>
              {t('Accept')}
            </button>
          </div>
        </Dialog>
      )}
    </div>
  );
}
