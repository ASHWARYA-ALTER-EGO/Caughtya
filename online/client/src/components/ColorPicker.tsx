import { PLAYER_COLORS, type PlayerPublic } from '@sy/shared';
import { emitAck, useGame } from '../socket';
import { haptic } from '../lib/haptics';

/** Pick your colour. First come, first served: a colour somebody holds is crossed out. */
export function ColorPicker({ players, meId }: { players: PlayerPublic[]; meId: string }) {
  const { toast } = useGame();
  const me = players.find((p) => p.id === meId);
  const pick = async (color: string) => {
    if (me?.color === color) return;
    const r = await emitAck('player:color', { color });
    if (!r.ok) {
      haptic('error');
      toast('error', r.error);
    } else haptic('success');
  };
  return (
    <div className="mt-4 w-full" role="radiogroup" aria-label="Your colour">
      <div className="eyebrow mb-2 text-center">Pick your colour</div>
      <div className="flex flex-wrap justify-center gap-2">
        {PLAYER_COLORS.map((c) => {
          const holder = players.find((p) => p.color === c);
          const mine = holder?.id === meId;
          const taken = !!holder && !mine;
          return (
            <button key={c} type="button" role="radio" aria-checked={mine} disabled={taken} onClick={() => void pick(c)} title={taken ? `${holder!.name} has this` : 'Take this colour'} aria-label={`${c}${taken ? `, taken by ${holder!.name}` : mine ? ', yours' : ''}`} className={`cp-dot ${mine ? 'on' : ''} ${taken ? 'taken' : ''}`} style={{ background: c }}>
              {mine ? '✓' : taken ? '×' : ''}
            </button>
          );
        })}
      </div>
    </div>
  );
}
