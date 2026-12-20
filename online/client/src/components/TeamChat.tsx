import { useEffect, useRef, useState } from 'react';
import type { PlayerPublic, TeamMessage } from '@sy/shared';
import { Icon } from './icons';
import type { PingSpec } from './Board';
import { detectiveColor, playerName } from '../lib/format';
import { fun } from '../lib/fun';

const PING_MS = 25_000;
const QUICK = ['I am on it', 'Spread out', 'Cover the underground', 'Wait for the reveal', 'He is close', 'Follow me'];

/** Pings from teammates that are still fresh, as pulsing rings for the map. Mr. X never gets any. */
export function useTeamPings(team: TeamMessage[], order: string[], players: PlayerPublic[], enabled: boolean): PingSpec[] {
  const [, tick] = useState(0);
  useEffect(() => {
    if (!enabled || !team.some((m) => m.ping !== undefined && Date.now() - m.at < PING_MS)) return;
    const t = setInterval(() => tick((n) => n + 1), 1000);
    return () => clearInterval(t);
  }, [team, enabled]);
  if (!enabled) return [];
  const now = Date.now();
  return team
    .filter((m) => m.ping !== undefined && now - m.at < PING_MS)
    .map((m) => ({ id: m.id, station: m.ping!, label: playerName(players, m.playerId), color: detectiveColor(order, m.playerId) }));
}

export function TeamChat({ team, meId, players, order, onSend, onLook, onPingMode, compact = false }: { compact?: boolean; onPingMode?: () => void; team: TeamMessage[]; meId: string; players: PlayerPublic[]; order: string[]; onSend: (text: string) => void; onLook: (station: number) => void }) {
  const [text, setText] = useState('');
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [team.length]);
  const send = (t: string) => {
    const v = t.trim();
    if (!v) return;
    fun.pop();
    onSend(v);
    setText('');
  };
  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-line bg-night-2 px-4 py-2 text-xs text-slate">
        <b className="text-ivory">Your team only.</b> Pings and messages here are shared just between the detectives.
      </div>
      <div className={`scrollbar-thin min-h-0 space-y-2 overflow-y-auto p-3 ${compact ? 'max-h-[min(40dvh,18rem)] flex-none' : 'flex-1'}`}>
        {team.length === 0 && <p className="py-1 text-center text-sm text-slate">No messages yet</p>}
        {team.map((m) => {
          const mine = m.playerId === meId;
          return (
            <div key={m.id} className={`flex ${mine ? 'justify-end' : 'justify-start'}`}>
              <div className={`max-w-[85%] rounded-xl border px-3 py-2 text-sm ${mine ? 'border-brass bg-brass/15' : 'border-line-dark bg-night-3'}`}>
                <div className="text-xs font-bold" style={{ color: detectiveColor(order, m.playerId) }}>
                  {mine ? 'You' : m.name}
                </div>
                <div className="text-ivory">{m.text}</div>
                {m.ping !== undefined && (
                  <button className="btn btn-brass mt-1.5 !min-h-0 !px-2 !py-1 text-xs" onClick={() => onLook(m.ping!)}>
                    <Icon name="locate" size={14} /> Show station {m.ping}
                  </button>
                )}
              </div>
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <div className="border-t border-line bg-night-2 p-2">
        {onPingMode && (
          <button className="btn btn-brass mb-2 w-full !min-h-[40px] text-sm" onClick={onPingMode}>
            <Icon name="locate" size={16} /> Ping a station for your team
          </button>
        )}
        <div className="no-sb mb-2 flex gap-1.5 overflow-x-auto">
          {QUICK.map((q) => (
            <button key={q} className="chip shrink-0 !py-1.5" onClick={() => send(q)}>
              {q}
            </button>
          ))}
        </div>
        <form
          className="flex gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            send(text);
          }}
        >
          <input className="input" value={text} maxLength={140} onChange={(e) => setText(e.target.value)} placeholder="Message your team" aria-label="Message your team" />
          <button className="btn btn-primary shrink-0" type="submit" disabled={!text.trim()}>
            Send
          </button>
        </form>
      </div>
    </div>
  );
}
