import { useApplyAccent } from './lib/accent.js';
import { Navigate, Route, Routes, useParams } from 'react-router-dom';
import { AppProvider, useApp } from './AppContext.jsx';
import { Suspense, lazy, useEffect, useState } from 'react';
import Picker from './components/Picker.jsx';
import Settings from './components/Settings.jsx';
import { useT } from './i18n.jsx';
import { useIsDesktop } from './lib/useMedia.js';
import { MusicProvider } from './music/MusicContext.jsx';

// Faster first load (0.2.48, see the README, "Loading"): the picker comes in the first download; the top bar and every page are fetched
// when they are first needed (and the top bar is fetched in the background while the picker is shown).
// A page opened before a new deploy asks for a file the new build no longer has: the page then reloads once to get the new build.
const fresh = (load) => () =>
  load()
    .then((m) => {
      try {
        sessionStorage.removeItem('tarrot.reloaded');
      } catch {}
      return m;
    })
    .catch((err) => {
    try {
      if (!sessionStorage.getItem('tarrot.reloaded')) {
        sessionStorage.setItem('tarrot.reloaded', '1');
        window.location.reload();
        return new Promise(() => {});
      }
    } catch {}
    throw err;
  });
const loadShell = fresh(() => import('./components/Shell.jsx'));
const Shell = lazy(loadShell);
const Roster = lazy(fresh(() => import('./components/Roster.jsx')));
const SheetPage = lazy(fresh(() => import('./components/sheet/SheetPage.jsx')));
const ScenePage = lazy(fresh(() => import('./components/scene/ScenePage.jsx')));
const ArcanePage = lazy(fresh(() => import('./components/arcane/ArcanePage.jsx')));
const EventsPage = lazy(fresh(() => import('./components/EventsPage.jsx')));
const MusicBar = lazy(fresh(() => import('./music/MusicBar.jsx')));
const TarotInfo = lazy(fresh(() => import('./components/TarotStar.jsx').then((m) => ({ default: m.TarotInfo }))));

// What shows while a page's code is on its way: the page's own space, quietly.
function Loading() {
  const t = useT();
  return (
    <main className="flex h-full min-h-[50vh] items-center justify-center" data-testid="page-loading">
      <p className="text-sm opacity-60">{t('Loading...')}</p>
    </main>
  );
}
import { CrashScreen } from './components/CrashScreen.jsx';
import { CardCutscene } from './components/CardCutscene.jsx';

function GmSheetRoute() {
  const { id } = useParams();
  const characterId = Number(id);
  return Number.isInteger(characterId) ? <SheetPage characterId={characterId} /> : <Navigate to="/" replace />;
}

// The scene fills the space under the top bar.
const SceneFrame = () => (
  <div className="h-[calc(100dvh-3.5rem)]">
    <ScenePage />
  </div>
);

function Screen() {
  const { ready, identity, switchIdentity } = useApp();
  const desktop = useIsDesktop();
  const t = useT();
  const [settingsOpen, setSettingsOpen] = useState(false);

  if (!ready) {
    return (
      <main className="flex h-full items-center justify-center">
        <p data-testid="status" className="text-sm opacity-70">
          {t('Connecting...')}
        </p>
      </main>
    );
  }
  if (!identity) return settingsOpen ? <Settings onBack={() => setSettingsOpen(false)} /> : <PickerScreen onSettings={() => setSettingsOpen(true)} />;
  return (
    <Suspense fallback={<Loading />}>
      <Chosen identity={identity} desktop={desktop} switchIdentity={switchIdentity} />
    </Suspense>
  );
}

// The picker, and the top bar's code fetched in the background meanwhile (so choosing is quick too).
function PickerScreen({ onSettings }) {
  useEffect(() => {
    const id = setTimeout(() => loadShell().catch(() => {}), 1500);
    return () => clearTimeout(id);
  }, []);
  return <Picker onSettings={onSettings} />;
}

function Chosen({ identity, desktop, switchIdentity }) {
  // The Display Screen: only the scene, no menus, no chat.
  if (identity.role === 'display') {
    return (
      <div className="h-[100dvh]">
        <ScenePage chrome={false} onExit={switchIdentity} />
        <TarotInfo />
        {/* Top right, and see-through everywhere else so it never blocks the scene. */}
        <div className="ui-chrome pointer-events-none fixed inset-x-0 top-0 z-40 flex justify-end p-2">
          <MusicBar />
        </div>
      </div>
    );
  }

  // The pop-out window (/popout, /popout/<id>) is a sheet alone: no top bar, no chat. A player's is always their own PC; the GM's the
  // character in the address.
  const popoutId = window.location.pathname.match(/^\/popout(?:\/(\d+))?\/?$/);
  if (popoutId && (identity.role === 'player' || identity.role === 'gm')) {
    const id = identity.role === 'player' ? identity.characterId : Number(popoutId[1]);
    if (id) {
      return (
        <main className="min-h-full p-3" data-testid="popout">
          <SheetPage characterId={id} />
        </main>
      );
    }
  }
  if (identity.role === 'player') {
    return (
      <Shell>
        <Suspense fallback={<Loading />}>
        <Routes>
          <Route path="/" element={<SheetPage characterId={identity.characterId} />} />
          {desktop && <Route path="/scene" element={<SceneFrame />} />}
          <Route path="/events" element={<EventsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
        </Suspense>
      </Shell>
    );
  }
  return (
    <Shell>
      <Suspense fallback={<Loading />}>
      <Routes>
        <Route path="/" element={<Roster />} />
        <Route path="/character/:id" element={<GmSheetRoute />} />
        <Route path="/scene" element={<SceneFrame />} />
        <Route path="/events" element={<EventsPage />} />
        <Route path="/arcane" element={<main className="w-full p-3"><ArcanePage s={null} /></main>} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </Suspense>
    </Shell>
  );
}

// Applies the device's accent colour (Settings) to the whole page.
function Accent() {
  useApplyAccent();
  return null;
}

export default function App() {
  return (
    <AppProvider>
      <MusicProvider>
        <CrashScreen>
          <Accent />
          <Screen />
          <CardCutscene />
        </CrashScreen>
      </MusicProvider>
    </AppProvider>
  );
}
