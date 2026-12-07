import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { defaultRules, juniorRules, TWISTS, type ClientView, type HostAction, type MoveOption, type PlayerPublic, type Rules, type Role, type Ticket } from '@sy/shared';
import { detectiveColor, playerName, TICKET_LABEL } from '../lib/format';
import { chosenVoiceName, narratorVoices, setNarratorVoice, speak, speakNow, speechSupported, voiceScore } from '../lib/speech';
import { noise, sfx, tone } from '../lib/sound';
import { Avatar, Icon, type IconName } from './icons';
import { Stamp } from './Stamp';
import { DecoyPicker } from './Extras';

type Act = (a: HostAction) => Promise<boolean>;
type Game = NonNullable<ClientView['room']['game']>;

/** "The Bakers" stays as it is; an empty name becomes "The detectives". */
export function squadLabel(name: string | undefined): string {
  return name?.trim() || 'The detectives';
}

// ------------------------------------------------------------------ narrator
/** Reads the game out on the TV in plain words: whose turn, who went where, twists, sightings, the result. */
export function useNarrator(view: ClientView) {
  const room = view.room;
  const game = room.game;
  const seenEvents = useRef(game?.events.length ?? 0);
  const lastTurn = useRef('');
  useEffect(() => {
    if (!game) return;
    if (game.events.length < seenEvents.current) seenEvents.current = game.events.length;
    const fresh = game.events.slice(seenEvents.current);
    seenEvents.current = game.events.length;
    const name = (id: string) => playerName(room.players, id);
    const how = (t: Ticket) => (t === 'black' ? 'using a secret black ticket' : t === 'underground' ? 'on the underground' : `by ${t}`);
    const lines: string[] = [];
    for (const e of fresh) {
      if (e.type === 'game_started') lines.push(`${squadLabel(room.squadName)}, you are on the case. Mr. X is somewhere in London.`);
      else if (e.type === 'twist') lines.push(`Twist! ${TWISTS[e.kind].title}. ${TWISTS[e.kind].text}`);
      else if (e.type === 'mrx_double_move') lines.push('Mr. X is making a double move!');
      else if (e.type === 'mrx_moved' && !e.revealed) {
        const fog = game.mrx.log.find((l) => l.round === e.round)?.fog;
        lines.push(fog ? 'Mr. X slipped away in the fog.' : `Mr. X travelled ${how(e.ticket)}.`);
      } else if (e.type === 'mrx_revealed') lines.push(`Mr. X has been spotted! He was at station ${e.station}.`);
      else if (e.type === 'sighting') lines.push(`A witness says Mr. X was seen at station ${e.station}. True, or a trick?`);
      else if (e.type === 'detective_moved') lines.push(`${name(e.playerId)} took the ${TICKET_LABEL[e.ticket].toLowerCase()} to station ${e.to}.`);
      else if (e.type === 'detective_stuck') lines.push(`${name(e.playerId)} is stuck and sits this round out.`);
      else if (e.type === 'paused') lines.push('The game is paused.');
      else if (e.type === 'resumed') lines.push("And we're back.");
      else if (e.type === 'game_over')
        lines.push(e.winner === 'detectives' ? `Caught! ${squadLabel(room.squadName)} win! Hip hip hooray!` : 'Mr. X escapes! Better luck next time, detectives.');
    }
    // Whose turn it is, once per turn.
    if (game.phase === 'playing' && game.activePlayerId) {
      const key = `${game.round}:${game.activePlayerId}:${game.turn}`;
      if (key !== lastTurn.current) {
        lastTurn.current = key;
        const who = name(game.activePlayerId);
        if (game.turn === 'mrx') lines.push(room.oneDevice ? `Round ${game.round}. Pass ${room.mainDevice ? "the phone" : "the TV"} to ${who}. Everyone else, look away.` : `Round ${game.round}. Mr. X's turn.`);
        else lines.push(room.oneDevice ? `Pass ${room.mainDevice ? "the phone" : "the TV"} to ${who}.` : `${who}, your turn.`);
      }
    }
    if (lines.length) speak(lines.join(' '));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [game?.version, game?.events.length]);
}

// ------------------------------------------------------------------ squad chant
/** A short stadium chant: three claps and a rising "hoo-ray" in tones (no recorded clip needed). */
export function playChant() {
  const claps = [0, 0.28, 0.56, 1.2, 1.48, 1.76];
  claps.forEach((t) => noise(0.08, t, 0.18, 1800, 900, 1.2, 'bandpass'));
  [523, 523, 659, 784, 1047].forEach((f, i) => tone(f, i === 4 ? 0.6 : 0.22, 'square', 0.035, 2.1 + i * 0.2));
  [392, 494, 587].forEach((f) => tone(f, 0.9, 'triangle', 0.03, 2.9));
}

// ------------------------------------------------------------------ the TV plays a turn
/** Pass-and-play: hand the TV to the player, then they pick a destination and a ticket here. */
export function SeatPanel({ view, act, onOptions }: { view: ClientView; act: Act; onOptions: (o: { from: number; options: MoveOption[] } | null) => void }) {
  const seat = view.seat!;
  const room = view.room;
  const game = room.game!;
  const p = room.players.find((x) => x.id === seat.playerId);
  const isX = seat.playerId === game.mrxPlayerId;
  const dev = view.you.kind === "player" ? "phone" : "TV";
  const [stage, setStage] = useState<'handoff' | 'pick'>('handoff');
  const [dest, setDest] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const myStation = isX ? seat.mrxPrivate?.station ?? null : game.detectives[seat.playerId]?.station ?? null;
  const groups = group(seat.legalMoves);
  const color = isX ? '#11100f' : detectiveColor(game.detectiveOrder, seat.playerId);

  // Detectives' choices are public, so the big map lights them up. Mr. X's never are.
  useEffect(() => {
    if (stage === 'pick' && !isX && myStation !== null) onOptions({ from: myStation, options: seat.legalMoves });
    else onOptions(null);
    return () => onOptions(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stage, isX, myStation, seat.legalMoves.length, game.version]);

  const go = async (to: number, ticket: Ticket) => {
    setBusy(true);
    const ok = await act({ type: 'seatMove', playerId: seat.playerId, version: game.version, to, ticket });
    setBusy(false);
    if (ok) {
      sfx.move();
      setDest(null);
    }
  };
  const chosen = dest !== null ? groups.find((g) => g.to === dest) : null;

  return (
    <AnimatePresence mode="wait">
      {stage === 'handoff' ? (
        <motion.div key="handoff" className="seat-handoff" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <motion.div className="seat-card" style={{ ['--me' as string]: color }} initial={{ y: 40, scale: 0.85, rotate: -3 }} animate={{ y: 0, scale: 1, rotate: -1 }} transition={{ type: 'spring', stiffness: 240, damping: 16 }}>
            <div className="seat-kicker">{room.oneDevice ? "One device" : "Plays on the TV"} · Round {game.round}</div>
            <div className="seat-face">{p ? <Avatar id={p.avatar} photo={p.photo} size={120} tone={isX ? 'dark' : 'brass'} /> : null}</div>
            <h2>Pass the {dev} to {p?.name ?? 'the next player'}</h2>
            {isX ? <p className="seat-warn"><Icon name="eye" size={22} /> Everyone else, look away! This screen shows Mr. X&apos;s secret.</p> : <p>Detective {game.detectiveOrder.indexOf(seat.playerId) + 1}: your turn.</p>}
            <button type="button" className="seat-go" onClick={() => setStage('pick')}>
              <Icon name="play" size={26} /> I&apos;m {p?.name ?? 'ready'}: show my turn
            </button>
          </motion.div>
        </motion.div>
      ) : (
        <motion.div key="pick" className={`seat-pick ${isX ? 'is-x' : ''}`} style={{ ['--me' as string]: color }} initial={{ y: 80, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 60, opacity: 0 }} transition={{ type: 'spring', stiffness: 300, damping: 28 }}>
          <div className="seat-head">
            {p && <Avatar id={p.avatar} photo={p.photo} size={44} tone={isX ? 'dark' : 'brass'} />}
            <div className="min-w-0 flex-1">
              <b>{p?.name}{isX ? ' (Mr. X)' : ''}</b>
              <span>{isX ? <>You are hiding at <strong>{myStation}</strong>. Pick where to go.</> : <>You are at <strong>{myStation}</strong>. Pick a glowing station.</>}</span>
            </div>
            {isX && (
              <button type="button" className="seat-hide" onClick={() => setStage('handoff')}>
                <Icon name="eye" size={18} /> Hide
              </button>
            )}
          </div>
          {chosen ? (
            <div className="seat-tickets">
              <div className="seat-dest">Go to <b>{chosen.to}</b> by…</div>
              <div className="flex flex-wrap gap-2">
                {chosen.tickets.map((t) => (
                  <button key={t} type="button" disabled={busy} className="seat-ticket" onClick={() => void go(chosen.to, t)}>
                    <Stamp kind={t} size={30} /> {TICKET_LABEL[t]}
                    {(isX ? seat.mrxPrivate?.tickets : game.detectives[seat.playerId]?.tickets) && <small>{(isX ? seat.mrxPrivate!.tickets : game.detectives[seat.playerId].tickets!)[t]} left</small>}
                  </button>
                ))}
                <button type="button" className="seat-back" onClick={() => setDest(null)}>Back</button>
              </div>
            </div>
          ) : (
            <div className="seat-grid">
              {groups.map((g, i) => (
                <motion.button key={g.to} type="button" initial={{ opacity: 0, y: 12, scale: 0.9 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ type: 'spring', stiffness: 420, damping: 24, delay: i * 0.04 }} whileTap={{ scale: 0.94 }} className="seat-opt" onClick={() => (g.tickets.length === 1 ? void go(g.to, g.tickets[0]) : setDest(g.to))} disabled={busy}>
                  <span className="display">{g.to}</span>
                  <span className="flex gap-1">{g.tickets.map((t) => <Stamp key={t} kind={t} size={20} />)}</span>
                  {g.cost !== undefined && <small>{g.cost === 0 ? 'Free' : `Costs ${g.cost}`}</small>}
                </motion.button>
              ))}
              {groups.length === 0 && <p className="text-sm">No legal moves. Use Skip on the TV.</p>}
            </div>
          )}
          {isX && !chosen && (
            <div className="mt-2 flex flex-wrap gap-2">
              {seat.canDoubleMove && (
                <button type="button" className="seat-ticket" disabled={busy} onClick={() => void act({ type: 'seatDouble', playerId: seat.playerId, version: game.version })}>
                  <Stamp kind="double" size={26} /> Double move ({seat.mrxPrivate?.tickets.double ?? 0})
                </button>
              )}
              {seat.mrxPrivate?.decoyAvailable && myStation !== null && (
                <DecoyPicker compact myStation={myStation} blocked={game.detectiveOrder.map((id) => game.detectives[id].station)} zone={game.zone} onPlant={(station) => act({ type: 'seatDecoy', playerId: seat.playerId, station })} />
              )}
            </div>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function group(options: MoveOption[]) {
  const m = new Map<number, { to: number; tickets: Ticket[]; cost?: number }>();
  for (const o of options) {
    const g = m.get(o.to) ?? { to: o.to, tickets: [] };
    for (const t of o.tickets) if (!g.tickets.includes(t)) g.tickets.push(t);
    if (o.cost !== undefined && o.cost !== 1) g.cost = o.cost;
    m.set(o.to, g);
  }
  return [...m.values()].sort((a, b) => a.to - b.to);
}

// ------------------------------------------------------------------ lobby: game variety
function Switch({ on, onClick, icon, title, text, disabled }: { on: boolean; onClick: () => void; icon: IconName; title: string; text: string; disabled?: boolean }) {
  return (
    <button type="button" role="switch" aria-checked={on} disabled={disabled} className={`gv-row ${on ? 'is-on' : ''}`} onClick={onClick}>
      <span className="gv-icon"><Icon name={icon} size={26} /></span>
      <span className="gv-text">
        <b>{title}</b>
        <small>{text}</small>
      </span>
      <span className="gv-switch" aria-hidden><motion.span layout transition={{ type: 'spring', stiffness: 600, damping: 32 }} /></span>
      <span className="gv-state">{on ? 'On' : 'Off'}</span>
    </button>
  );
}

export function VarietyPanel({ view, act, isHost }: { view: ClientView; act: Act; isHost: boolean }) {
  const room = view.room;
  const rules = room.rules;
  const v = rules.variety ?? { twists: false, decoy: false, junior: false };
  const [squad, setSquad] = useState(room.squadName);
  useEffect(() => setSquad(room.squadName), [room.squadName]);
  const set = (patch: Partial<Rules>) => act({ type: 'updateRules', rules: patch });
  const junior = (on: boolean) => {
    if (on) return set(juniorRules(rules));
    const d = defaultRules();
    return set({ rounds: d.rounds, revealRounds: d.revealRounds, detectiveTickets: d.detectiveTickets, mrxTickets: d.mrxTickets, blackTicketsPerDetective: d.blackTicketsPerDetective, timer: { ...rules.timer, enabled: true }, variety: { ...v, junior: false } });
  };
  return (
    <section className="lb-card gv-card">
      <div className="gv-head">
        <h2>Game variety</h2>
        <span className="gv-tag">Make every game different</span>
      </div>
      <div className="gv-list">
        <Switch disabled={!isHost} on={v.twists} onClick={() => void set({ variety: { ...v, twists: !v.twists } })} icon="wheel" title="Twist cards" text="About one round in three brings a surprise: tube strike, rush hour, free taxis, fog or a spotlight." />
        <Switch disabled={!isHost} on={v.decoy} onClick={() => void set({ variety: { ...v, decoy: !v.decoy } })} icon="mask" title="Mr. X decoy" text="Witnesses report sightings now and then. Once a game, Mr. X can plant a fake one." />
        <Switch disabled={!isHost} on={v.junior} onClick={() => void junior(!v.junior)} icon="hat" title="Junior mode" text="A smaller part of the map, 12 rounds, Mr. X shown every other round, extra tickets, no clock. Great for kids." />
      </div>
      <form className="gv-squad" onSubmit={(e) => { e.preventDefault(); void act({ type: 'setSquad', name: squad }); }}>
        <label>
          <span>Squad name</span>
          <input className="input" maxLength={30} value={squad} placeholder="The Bakers" disabled={!isHost} onChange={(e) => setSquad(e.target.value)} />
        </label>
        <button className="lb-btn lb-yellow" disabled={!isHost}>Save</button>
        <button type="button" className="lb-btn" onClick={playChant} title="Hear the chant played when the detectives win">
          <Icon name="sound" size={16} /> Chant
        </button>
      </form>
      <p className="lb-note">Detectives can name the squad from their phones too. The TV cheers it when they win.</p>
      <NarratorPicker />
    </section>
  );
}

// ------------------------------------------------------------------ one device only
export function OneDevicePanel({ view, act, isHost, inGame = false }: { view: ClientView; act: Act; isHost: boolean; inGame?: boolean }) {
  const room = view.room;
  const [name, setName] = useState('');
  const [role, setRole] = useState<Role>('detective');
  const phones = room.players.filter((p) => p.approved && !p.bot && !p.tvSeat);
  const main = room.mainDevice ? room.players.find((p) => p.id === room.mainDevice) : undefined;
  const mainName = main ? `${main.name}'s phone` : 'this TV';
  const add = async () => {
    if (await act({ type: 'addTvPlayer', name, role })) setName('');
  };
  return (
    <section className={inGame ? 'od-card is-dark' : 'lb-card od-card'}>
      <Switch
        disabled={!isHost}
        on={room.oneDevice}
        onClick={() => void act({ type: 'setOneDevice', on: !room.oneDevice })}
        icon="tv"
        title="One device only"
        text={room.oneDevice ? `Every turn is played on ${mainName}. The other phones show a screensaver. Turn off to hand turns back to everyone's phone.` : 'Play every turn on one screen and pass it round. The other phones rest with a screensaver.'}
      />
      <div className="od-device">
        <div className="lb-label">Which device is passed round?</div>
        <div className="od-choices" role="radiogroup" aria-label="Main device">
          <button type="button" role="radio" aria-checked={!room.mainDevice} disabled={!isHost} className="od-choice" onClick={() => void act({ type: 'setOneDevice', on: room.oneDevice, device: null })}>
            <Icon name="tv" size={20} /> This TV
          </button>
          {phones.map((p) => (
            <button key={p.id} type="button" role="radio" aria-checked={room.mainDevice === p.id} disabled={!isHost || !p.connected} className="od-choice" onClick={() => void act({ type: 'setOneDevice', on: room.oneDevice, device: p.id })} title={p.connected ? '' : 'This phone is not connected'}>
              <Avatar id={p.avatar} photo={p.photo} size={24} /> {p.name}&apos;s phone
              {!p.connected && <small className="od-off">not connected</small>}
            </button>
          ))}
        </div>
        {phones.some((p) => !p.connected) && <p className="od-note">A greyed-out phone has gone to sleep or lost Wi-Fi. Ask that player to open the game on their phone again, then pick it.</p>}
      </div>
      {!inGame && (
        <form className="od-add" onSubmit={(e) => { e.preventDefault(); void add(); }}>
          <div className="lb-label">Someone without a phone?</div>
          <div className="flex flex-wrap gap-2">
            <input className="input min-w-0 flex-1" maxLength={24} placeholder="Their name (e.g. Grandpa)" value={name} onChange={(e) => setName(e.target.value)} disabled={!isHost} />
            <select className="lb-select" value={role} onChange={(e) => setRole(e.target.value as Role)} disabled={!isHost}>
              <option value="detective">Detective</option>
              <option value="mrx">Mr. X</option>
            </select>
            <button className="lb-btn lb-yellow" disabled={!isHost || !name.trim()}>
              <Icon name="tv" size={16} /> Add, plays on the TV
            </button>
          </div>
        </form>
      )}
    </section>
  );
}

export function SeatBadge({ p }: { p: PlayerPublic }) {
  return p.tvSeat ? <span className="lb-bot" title="Plays on the TV">TV</span> : null;
}

// ------------------------------------------------------------------ narrator voice picker
/** Lets the host hear and choose the narrator's voice. The sweetest female voice is chosen until they pick. */
export function NarratorPicker({ dark = false }: { dark?: boolean }) {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>(() => narratorVoices());
  const [name, setName] = useState<string>(() => chosenVoiceName() ?? '');
  useEffect(() => {
    if (!speechSupported()) return;
    const on = () => setVoices(narratorVoices());
    on();
    speechSynthesis.addEventListener?.('voiceschanged', on);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', on);
  }, []);
  if (!speechSupported() || !voices.length) return null;
  const female = voices.filter((v) => voiceScore(v) >= 8);
  const others = voices.filter((v) => voiceScore(v) < 8);
  const pretty = (v: SpeechSynthesisVoice) => v.name.replace(/^(Microsoft|Google|Apple)\s+/i, '').replace(/\s*-\s*English.*$/i, '').replace(/\(Natural\)/i, '(natural)');
  return (
    <div className={`np ${dark ? 'is-dark' : ''}`}>
      <label className="np-label" htmlFor="np-voice">Narrator voice</label>
      <div className="flex flex-wrap gap-2">
        <select id="np-voice" className="lb-select np-select" value={name} onChange={(e) => { setName(e.target.value); setNarratorVoice(e.target.value || null); speakNow('Hello! I will tell you everything that happens on the case.'); }}>
          <option value="">Sweetest voice (automatic)</option>
          {female.length > 0 && (
            <optgroup label="Female voices">
              {female.map((v) => <option key={v.name} value={v.name}>{pretty(v)}</option>)}
            </optgroup>
          )}
          {others.length > 0 && (
            <optgroup label="Other voices">
              {others.map((v) => <option key={v.name} value={v.name}>{pretty(v)}</option>)}
            </optgroup>
          )}
        </select>
        <button type="button" className="lb-btn" onClick={() => speakNow('Round five. Mr. X travelled by bus. Nana, your turn.')}>
          <Icon name="sound" size={16} /> Test
        </button>
      </div>
    </div>
  );
}
