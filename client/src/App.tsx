import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ComfortButton } from './components/Comfort';
import { GameContext, useGameProvider } from './socket';
import { useEffect } from 'react';
import Practice from './pages/Practice';
import { Toasts } from './components/ui';
import { installGlobalSfx } from './lib/fun';
import Landing from './pages/Landing';
import Host from './pages/Host';
import TV from './pages/TV';
import Join from './pages/Join';
import Play from './pages/Play';

export default function App() {
  const game = useGameProvider();
  const { pathname } = useLocation();
  const showComfort = pathname.startsWith('/join');
  useEffect(() => {
    installGlobalSfx();
  }, []);
  return (
    <GameContext.Provider value={game}>
      {showComfort && (
        <div className="fixed right-3 top-3 z-30">
          <ComfortButton />
        </div>
      )}
      {!game.connected && game.session && (
        <div role="status" className="fixed inset-x-0 top-0 z-[90] flex items-center justify-center gap-2 border-b-[3px] border-black bg-[#ffd600] px-3 py-2 text-center text-sm font-extrabold uppercase text-black">
          Connection lost. Reconnecting, your seat is safe.
        </div>
      )}
      <Toasts toasts={game.toasts} />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/host" element={<Host />} />
        <Route path="/tv/:code" element={<TV />} />
        <Route path="/join/:code?" element={<Join />} />
        <Route path="/play" element={<Play />} />
        <Route path="/learn" element={<Practice />} />
        <Route path="/watch/:code" element={<TV spectator />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </GameContext.Provider>
  );
}
