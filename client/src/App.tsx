import { Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { ComfortButton } from './components/Comfort';
import { GameContext, useGameProvider } from './socket';
import { useEffect } from 'react';
import { Toasts } from './components/ui';
import { MagicLayer } from './components/Magic';
import { installGlobalSfx } from './lib/fun';
import Landing from './pages/Landing';
import Host from './pages/Host';
import TV from './pages/TV';
import Join from './pages/Join';
import Play from './pages/Play';

export default function App() {
  const game = useGameProvider();
  const { pathname } = useLocation();
  const showComfort = pathname === '/' || pathname.startsWith('/host') || pathname.startsWith('/join');
  useEffect(() => {
    installGlobalSfx();
  }, []);
  return (
    <GameContext.Provider value={game}>
      <MagicLayer />
      {showComfort && (
        <div className="fixed right-3 top-3 z-30">
          <ComfortButton />
        </div>
      )}
      <Toasts toasts={game.toasts} />
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="/host" element={<Host />} />
        <Route path="/tv/:code" element={<TV />} />
        <Route path="/join/:code?" element={<Join />} />
        <Route path="/play" element={<Play />} />
        <Route path="/watch/:code" element={<TV spectator />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </GameContext.Provider>
  );
}
