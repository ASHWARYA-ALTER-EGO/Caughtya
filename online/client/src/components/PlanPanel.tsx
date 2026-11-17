import { board, type Transport } from '@sy/shared';
import { Icon } from './icons';
import { Stamp } from './Stamp';
import { TRANSPORT_COLOR } from '../lib/format';

const NAMES: Record<Transport, { title: string; hint: string }> = {
  taxi: { title: 'Taxi', hint: 'next stop along a yellow line' },
  bus: { title: 'Bus', hint: 'follow the red dashed line' },
  underground: { title: 'Underground', hint: 'long jump along a blue line' },
  ferry: { title: 'Ferry', hint: 'black ticket only, Mr. X only' },
};

/**
 * "Plan ahead": shows every connection out of any station the player taps, in plain words.
 * Works for everyone, on every phone, whether or not it is their turn.
 */
export function PlanPanel({ station, myStation, canGo, onPick, onGo, onPing, onMark, mark, onClose }: { station: number | null; myStation: number | null; canGo: boolean; onPick: (s: number) => void; onGo?: () => void; onPing?: () => void; onMark?: (m: 'maybe' | 'out' | null) => void; mark?: 'maybe' | 'out'; onClose: () => void }) {
  const groups: Array<[Transport, number[]]> = [];
  if (station !== null) {
    for (const t of ['taxi', 'bus', 'underground', 'ferry'] as Transport[]) {
      const list = [...new Set(board.neighbours(station).filter((n) => n.transport === t).map((n) => n.to))].sort((a, b) => a - b);
      if (list.length) groups.push([t, list]);
    }
  }
  const total = new Set(groups.flatMap(([, l]) => l)).size;
  return (
    <div className="rounded-t-2xl border-t border-line-dark bg-night-2 px-3 pb-2 pt-2 shadow-[0_-12px_30px_-12px_rgba(0,0,0,0.8)]">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <div className="eyebrow">Plan ahead</div>
        <button className="btn btn-outline !min-h-0 !px-3 !py-1.5 text-xs" onClick={onClose}>
          <Icon name="cancel" size={14} /> Close planner
        </button>
      </div>
      {station === null ? (
        <p className="text-sm text-ivory">
          <b>Tap any station</b> on the map to see everywhere you could go from it. Nothing is sent to the game.
        </p>
      ) : (
        <>
          <p className="text-sm">
            From station <b className="display text-xl text-brass-2">{station}</b> you can reach <b>{total}</b> stations{myStation === station ? ' (that is where you are now)' : ''}. Tap a number to hop on and plan further.
          </p>
          <div className="scrollbar-thin mt-2 max-h-[30vh] space-y-2 overflow-y-auto">
            {groups.map(([t, list]) => (
              <div key={t} className="rounded-lg border border-line-dark bg-night-3 p-2">
                <div className="mb-1 flex items-center gap-2 text-xs font-bold">
                  <Stamp kind={t} size={26} />
                  {NAMES[t].title}
                  <span className="font-medium text-slate">{NAMES[t].hint}</span>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {list.map((n) => (
                    <button key={n} className="min-w-[2.6rem] rounded-md border-2 px-2 py-1 text-base font-bold active:scale-95" style={{ borderColor: TRANSPORT_COLOR[t] }} onClick={() => onPick(n)}>
                      {n}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </div>
          <div className="mt-2 flex flex-wrap gap-2">
            {canGo && onGo && (
              <button className="btn btn-primary" onClick={onGo}>
                <Icon name="confirm" /> Go to station {station}
              </button>
            )}
            {onMark && (
              <>
                <button className={`btn ${mark === 'maybe' ? 'btn-primary' : 'btn-outline'}`} onClick={() => onMark(mark === 'maybe' ? null : 'maybe')}>
                  <Icon name="eye" /> Mr. X could be here
                </button>
                <button className={`btn ${mark === 'out' ? 'btn-primary' : 'btn-outline'}`} onClick={() => onMark(mark === 'out' ? null : 'out')}>
                  <Icon name="cancel" /> Ruled out
                </button>
              </>
            )}
            {onPing && (
              <button className="btn btn-brass" onClick={onPing}>
                <Icon name="locate" /> Ping team here
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}
