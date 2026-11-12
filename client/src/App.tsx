import { Navigate, Route, Routes } from 'react-router-dom';
import { GameContext, useGameProvider } from './socket';
import { Toasts } from './components/ui';
import Landing from './pages/Landing';
import Host from './pages/Host';
import TV from './pages/TV';
import Join from './pages/Join';
import Play from './pages/Play';

export default function App() {
  const game = useGameProvider();
  return (
    <GameContext.Provider value={game}>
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
