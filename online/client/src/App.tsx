import { BusyIndicator } from './components/BusyIndicator';
import { SiteNav } from './components/SiteNav';
import { Route, Routes, useLocation } from 'react-router-dom';
import { ComfortButton } from './components/Comfort';
import { GameContext, useGameProvider } from './socket';
import { lazy, Suspense, useEffect } from 'react';
import { Toasts } from './components/ui';
import { installGlobalSfx } from './lib/fun';
import Landing from './pages/Landing';
import { PrivacyNotice, Welcome } from './components/Notice';
import { AccountProvider } from './lib/account';
import { CrashGuard, ErrorScreen, NotFound } from './pages/ErrorPage';
const Privacy = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Privacy })));
const Terms = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Terms })));
const Safety = lazy(() => import('./pages/Legal').then((m) => ({ default: m.Safety })));
const Support = lazy(() => import('./pages/Support'));
const Quick = lazy(() => import('./pages/Quick'));
const Host = lazy(() => import('./pages/Host'));
const TV = lazy(() => import('./pages/TV'));
const Join = lazy(() => import('./pages/Join'));
const Play = lazy(() => import('./pages/Play'));
const Practice = lazy(() => import('./pages/Practice'));
const Daily = lazy(() => import('./pages/Daily'));
const FriendInvite = lazy(() => import('./pages/FriendInvite'));
const Account = lazy(() => import('./pages/Account'));
const Admin = lazy(() => import('./pages/Admin'));
const About = lazy(() => import('./pages/About'));
const Crew = lazy(() => import('./pages/Crew'));

export default function App() {
  const game = useGameProvider();
  const { pathname } = useLocation();
  const showComfort = pathname.startsWith('/join');
  useEffect(() => {
    installGlobalSfx();
  }, []);
  return (
    <GameContext.Provider value={game}>
      <AccountProvider>
      {showComfort && (
        <div className="fixed right-3 top-3 z-[60]">
          <ComfortButton />
        </div>
      )}
      {game.offline && game.session && (
        <div role="status" className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center gap-2 border-b-[3px] border-black bg-[#ffd600] px-3 py-2 text-center text-sm font-extrabold uppercase text-black">
          Connection lost. Reconnecting, your seat is safe.
        </div>
      )}
      <Toasts toasts={game.toasts} />
      <PrivacyNotice />
      <Welcome />
      <CrashGuard>
      <Suspense fallback={<div className="page-spin"><span className="busy-ring" aria-label="Loading" /></div>}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/host" element={<Host />} />
        <Route path="/privacy" element={<Privacy />} />
        <Route path="/terms" element={<Terms />} />
        <Route path="/safety" element={<Safety />} />
        <Route path="/support" element={<Support />} />
        <Route path="/quick" element={<Quick />} />
        <Route path="/join/:code?" element={<Join />} />
        <Route path="/play" element={<Play />} />
        <Route path="/learn" element={<Practice />} />
        <Route path="/daily" element={<Daily />} />
        <Route path="/friend/:username" element={<FriendInvite />} />
        <Route path="/account" element={<Account />} />
        <Route path="/admin" element={<Admin />} />
        <Route path="/about" element={<About />} />
        <Route path="/crew" element={<Crew />} />
        <Route path="/watch/:code" element={<TV spectator />} />
        <Route path="/oops" element={<ErrorScreen code="Error" title="Something went wrong" text="The game hit a problem drawing this screen. Your seat in a room is kept, so reloading usually puts you back." onRetry={() => window.location.assign('/')} />} />
        <Route path="*" element={<NotFound />} />
      </Routes>
      <SiteNav />
      <BusyIndicator />
      </Suspense>
      </CrashGuard>
      </AccountProvider>
    </GameContext.Provider>
  );
}
