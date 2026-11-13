import { board, type ClientView, type PublicGameState, type Ticket } from '@sy/shared';
import { Icon } from './icons';
import { playerName, TICKET_COLOR, TICKET_ICON, TICKET_LABEL } from '../lib/format';

/** Walking distance (no ferries, as detectives cannot use them) from a station to all others. */
function distFrom(src: number): Map<number, number> {
  const d = new Map<number, number>([[src, 0]]);
  const q = [src];
  for (let i = 0; i < q.length; i++) {
    for (const n of board.neighbours(q[i])) {
      if (n.transport === 'ferry' || d.has(n.to)) continue;
      d.set(n.to, d.get(q[i])! + 1);
      q.push(n.to);
    }
  }
  return d;
}

/** Detectives who could land on this station on their very next move, with a ticket they still hold. */
export function threatsTo(station: number, game: PublicGameState): string[] {
  const out: string[] = [];
  for (const id of game.detectiveOrder) {
    const det = game.detectives[id];
    const links = board.neighbours(det.station).filter((n) => n.to === station && n.transport !== 'ferry');
    const ok = links.some((l) => !det.tickets || det.tickets[l.transport as 'taxi' | 'bus' | 'underground'] > 0);
    if (ok) out.push(id);
  }
  return out;
}

/** Mr. X's private dashboard: his trail, how long until he is seen, who is close and whether he is in danger. */
export function MrXHelper({ view }: { view: ClientView }) {
  const game = view.room.game!;
  const priv = view.mrxPrivate;
  if (!priv) return null;
  const mine = priv.station;
  const d = distFrom(mine);
  const close = game.detectiveOrder
    .map((id) => ({ id, name: playerName(view.room.players, id), steps: d.get(game.detectives[id].station) ?? 99, threat: threatsTo(mine, game).includes(id) }))
    .sort((a, b) => a.steps - b.steps);
  const rounds = priv.nextReveal !== null ? priv.nextReveal - game.round : null;
  const danger = close.filter((c) => c.threat);
  const tickets = priv.tickets;
  const kinds: Ticket[] = ['taxi', 'bus', 'underground', 'black', 'double'];

  return (
    <div className="h-full overflow-y-auto p-4 scrollbar-thin">
      <div className={`rounded-xl border-2 p-3 ${danger.length ? 'border-bus bg-bus/15' : 'border-line-dark bg-night-3'}`}>
        <div className="flex items-center gap-2 font-bold">
          <Icon name={danger.length ? 'eye' : 'mrx'} size={20} />
          {danger.length ? 'Danger' : 'You are safe for now'}
        </div>
        <p className="mt-1 text-sm">
          {danger.length ? `${danger.map((c) => c.name).join(' and ')} can reach station ${mine} on the next move. Move somewhere they cannot reach.` : `No detective can land on station ${mine} next turn.`}
        </p>
      </div>

      <h3 className="eyebrow mt-5">Surfacing</h3>
      <p className="mt-1 text-sm">
        {rounds === null ? 'No more reveals this game.' : rounds === 0 ? 'The detectives are shown where you were this round.' : `The detectives see the station you leave in ${rounds} round${rounds === 1 ? '' : 's'}, on round ${priv.nextReveal}.`}
      </p>

      <h3 className="eyebrow mt-5">Who is close (steps away)</h3>
      <ul className="mt-2 grid gap-1.5">
        {close.map((c) => (
          <li key={c.id} className={`flex items-center justify-between rounded-lg border px-3 py-2 text-sm ${c.threat ? 'border-bus bg-bus/10' : 'border-line-dark bg-night-3'}`}>
            <span className="font-semibold">{c.name}</span>
            <span className="text-slate">{c.threat ? 'can reach you next move' : c.steps >= 99 ? 'far away' : `${c.steps} step${c.steps === 1 ? '' : 's'}`}</span>
          </li>
        ))}
      </ul>

      <h3 className="eyebrow mt-5">Your trail</h3>
      <div className="mt-2 flex flex-wrap gap-1.5">
        {priv.log.length === 0 && <span className="text-sm text-slate">No moves yet.</span>}
        {priv.log.map((e) => (
          <span key={e.round} className={`inline-flex items-center gap-1 rounded-md px-2 py-1 text-xs font-bold text-[#111] ${e.revealed ? 'outline outline-2 outline-brass' : ''}`} style={{ background: TICKET_COLOR[e.ticket] }} title={e.revealed ? 'Seen by the detectives' : 'Hidden'}>
            {e.round}: <Icon name={TICKET_ICON[e.ticket]} size={13} /> {e.from} to {e.station}
          </span>
        ))}
      </div>
      <p className="mt-2 text-xs text-slate">Outlined moves are the ones where the detectives were shown the station you left.</p>

      <h3 className="eyebrow mt-5">Tickets left</h3>
      <div className="mt-2 grid grid-cols-5 gap-1.5 text-center">
        {kinds.map((t) => (
          <div key={t} className="rounded-lg border border-line-dark bg-night-3 py-2">
            <Icon name={TICKET_ICON[t]} size={18} />
            <div className="display text-xl leading-none">{tickets[t]}</div>
            <div className="text-[9px] font-bold uppercase text-slate">{TICKET_LABEL[t]}</div>
          </div>
        ))}
      </div>
    </div>
  );
}
