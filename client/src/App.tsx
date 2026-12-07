import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ComfortButton } from './components/Comfort';
import { GameContext, useGameProvider } from './socket';
import { lazy, Suspense, useEffect, useState } from 'react';
import { Toasts } from './components/ui';
import { CrashGuard } from './components/Crash';
import { installGlobalSfx } from './lib/fun';
import Landing from './pages/Landing';
const Menu = lazy(() => import('./pages/Menu'));
const Host = lazy(() => import('./pages/Host'));
const TV = lazy(() => import('./pages/TV'));
const Join = lazy(() => import('./pages/Join'));
const Play = lazy(() => import('./pages/Play'));
const Practice = lazy(() => import('./pages/Practice'));
const About = lazy(() => import('./pages/About'));

export default function App() {
  const game = useGameProvider();
  const { pathname } = useLocation();
  const showComfort = pathname.startsWith('/join');
  useEffect(() => {
    installGlobalSfx();
  }, []);
  // Only warn after 2 seconds offline, so a tiny Wi-Fi blip does not flash a scary banner.
  const [offline, setOffline] = useState(false);
  useEffect(() => {
    if (game.connected) return setOffline(false);
    const t = setTimeout(() => setOffline(true), 2000);
    return () => clearTimeout(t);
  }, [game.connected]);
  return (
    <GameContext.Provider value={game}>
      {showComfort && (
        <div className="pop comfort-dock fixed right-3 top-3 z-30">
          <ComfortButton />
        </div>
      )}
      {offline && game.session && (
        <div role="status" className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center gap-2 border-b-[3px] border-black bg-[#ffd600] px-3 py-2 text-center text-sm font-extrabold uppercase text-black">
          Connection lost. Reconnecting, your seat is safe.
        </div>
      )}
      <Toasts toasts={game.toasts} />
      <Suspense fallback={<div className="flex h-dvh items-center justify-center bg-[#0b3a26] text-lg font-black uppercase tracking-widest text-[#ffd600]">Loading…</div>}>
      <CrashGuard resetKey={pathname}>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/menu" element={<Menu />} />
        <Route path="/host" element={<Host />} />
        <Route path="/tv/:code" element={<TV />} />
        <Route path="/join/:code?" element={<Join />} />
        <Route path="/play" element={<Play />} />
        <Route path="/learn" element={<Practice />} />
        <Route path="/about" element={<About />} />
        <Route path="/watch/:code" element={<TV spectator />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
      </CrashGuard>
      </Suspense>
    </GameContext.Provider>
  );
}
