import type { Rules } from '@sy/shared';
import { Icon, type IconName } from './icons';

/** Rule pointers shown on the TV lobby and the phones. Mirrors what the engine enforces. */
export function RulesGuide({ rules, compact = false, dark = false }: { rules: Rules; compact?: boolean; dark?: boolean }) {
  const items: Array<[IconName, string, string]> = [
    ['mrx', 'Mr. X moves first, in secret', 'Only the ticket he used appears on the travel log. Detectives deduce where he could be.'],
    ['eye', `He surfaces on rounds ${rules.revealRounds.join(', ')}`, `On those rounds the board shows the station he has just left, not where he arrives. The game lasts ${rules.rounds} rounds.`],
    ['detective', 'Detectives move once each, in order', 'A detective may not enter a station another detective occupies. Land on Mr. X to catch him.'],
    ['ticket', 'Every move costs a ticket', `Detectives start with ${rules.detectiveTickets.taxi} taxi, ${rules.detectiveTickets.bus} bus, ${rules.detectiveTickets.underground} underground.${rules.detectiveTicketsToMrX ? ' Used tickets go to Mr. X.' : ''}`],
    ['black', 'Black tickets hide the transport', `Mr. X has ${rules.blackTicketsPerDetective ? 'one per detective' : String(rules.mrxTickets.black)}. They also ride the Thames ferry, which detectives cannot use.`],
    ['double', 'Double move', `Mr. X has ${rules.mrxTickets.double}: two moves in a row before the detectives respond.`],
    ['check', 'How it ends', 'Detectives win by landing on Mr. X or cornering him. Mr. X wins if he survives the final round or every detective is stuck.'],
  ];
  return (
    <ol className={`grid gap-2 ${compact ? 'text-sm' : ''}`}>
      {items.map(([icon, title, body]) => (
        <li key={title} className={`flex gap-3 rounded border px-3 py-2 ${dark ? 'border-ivory/15' : 'border-line bg-white/40'}`}>
          <span className={`mt-0.5 shrink-0 ${dark ? 'text-brass-2' : 'text-forest'}`}>
            <Icon name={icon} size={18} />
          </span>
          <div>
            <div className="font-semibold">{title}</div>
            <div className={`${compact ? 'text-xs' : 'text-sm'} ${dark ? 'text-ivory/70' : 'text-slate'}`}>{body}</div>
          </div>
        </li>
      ))}
    </ol>
  );
}

export function JoinHints({ dark }: { dark?: boolean }) {
  const steps: Array<[IconName, string]> = [
    ['wifi', 'Join the same Wi-Fi as this laptop'],
    ['camera', 'Point the phone camera at the QR code'],
    ['edit', 'Type a name, pick a badge, tap Join'],
    ['wheel', 'The host approves you, then the wheel picks Mr. X'],
  ];
  return (
    <ol className="grid gap-2 text-sm">
      {steps.map(([icon, text], i) => (
        <li key={text} className={`flex items-center gap-3 ${dark ? 'text-ivory/85' : 'text-charcoal'}`}>
          <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-bold ${dark ? 'bg-brass text-forest-2' : 'bg-forest text-ivory'}`}>{i + 1}</span>
          <Icon name={icon} size={16} className={dark ? 'text-brass-2' : 'text-slate'} />
          <span>{text}</span>
        </li>
      ))}
    </ol>
  );
}
