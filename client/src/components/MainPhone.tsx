import { useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import type { ClientView, MoveOption, PlayerPublic } from '@sy/shared';
import { emitAuthed } from '../socket';
import { detectiveColor, playerName } from '../lib/format';
import { Board, type BoardHandle, type TokenSpec } from './Board';
import { SeatPanel } from './TvExtras';
import { Screensaver, TwistFlash } from './Extras';
import { Icon } from './icons';
import { Logo } from './ui';
import { useGame } from '../socket';

/** One device only, with this phone picked as the one passed round: it plays every person's turn. */
export function MainPhone({ view, me }: { view: ClientView; me: PlayerPublic }) {
  const { toast } = useGame();
  const room = view.room;
  const game = room.game;
  const boardRef = useRef<BoardHandle>(null);
  const [opts, setOpts] = useState<{ from: number; options: MoveOption[] } | null>(null);
  if (!game || game.phase === 'finished') return <Screensaver me={me} />;
  const act = async (a: Parameters<typeof SeatPanel>[0]['act'] extends (x: infer A) => unknown ? A : never) => {
    if (a.type !== 'seatMove' && a.type !== 'seatDouble' && a.type !== 'seatDecoy') return false;
    const r = await emitAuthed('device:act', a);
    if (!r.ok) toast('error', r.error);
    return r.ok;
  };
  const tokens: TokenSpec[] = game.detectiveOrder.map((id, i) => ({
    id,
    station: game.detectives[id].station,
    color: detectiveColor(game.detectiveOrder, id),
    label: String(i + 1),
    kind: 'detective',
    active: game.activePlayerId === id,
    name: playerName(room.players, id),
    photo: room.players.find((p) => p.id === id)?.photo,
  }));
  if (game.mrx.lastRevealed) tokens.push({ id: 'ghost', station: game.mrx.lastRevealed.station, color: '#0a0a0a', label: 'X', kind: 'ghost' });
  if (game.mrx.sighting) tokens.push({ id: 'sighting', station: game.mrx.sighting.station, color: '#0a0a0a', label: '?', kind: 'ghost', callout: 'WITNESS?' });
  const active = game.activePlayerId ? playerName(room.players, game.activePlayerId) : '';
  return (
    <div className="main-phone flex h-dvh flex-col bg-night">
      <TwistFlash twist={game.twist} />
      <header className="main-phone-head">
        <Logo size="sm" />
        <span className="chip"><Icon name="phone" size={16} /> Pass this phone round</span>
      </header>
      <div className="relative min-h-0 flex-1">
        <Board ref={boardRef} touch bare tokens={tokens} zone={game.zone} options={opts?.options} from={opts?.from ?? null} className="h-full w-full" display={{ names: true }} />
      </div>
      <AnimatePresence>
        {view.seat && game.phase === 'playing' ? (
          <SeatPanel key={`${view.seat.playerId}:${game.turn}`} view={view} act={act} onOptions={setOpts} />
        ) : (
          <motion.div key="wait" initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }} className="main-phone-wait">
            {game.phase === 'paused' ? 'The host paused the game.' : `Waiting for ${active || 'the next player'}…`}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
