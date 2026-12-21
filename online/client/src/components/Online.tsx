import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Wheel } from './Wheel';
import { mapLock } from '../lib/mapLock';
import { useAccount } from '../lib/account';
import { BOT_LEVELS, MAP_OPTIONS, type ClientView } from '@sy/shared';
import { Avatar, Icon } from './icons';
import { emitAck, useGame } from '../socket';
import { haptic } from '../lib/haptics';
import { fun } from '../lib/fun';
import { ModesPanel } from './Variety';

/** The room name as something that can live in a web address: lowercase words joined by dashes. */
export function slug(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40);
}

/**
 * The invite link. The room name rides along so the link reads like the game it opens
 * ("/join/ABC123?room=friday-night"); only the code is ever used to find the room, so a name in a
 * link somebody has edited changes nothing.
 */
export function inviteUrl(code: string, roomName?: string): string {
  const s = roomName ? slug(roomName) : '';
  return `${window.location.origin}/join/${code}${s ? `?room=${s}` : ''}`;
}

/** The invite link with Copy and Share buttons: the online replacement for the TV's QR code. */
export function InviteBar({ code, roomName }: { code: string; roomName: string }) {
  const { toast } = useGame();
  const url = inviteUrl(code, roomName);
  const [copied, setCopied] = useState(false);
  const message = `Join my Caughtya game "${roomName}". Room code ${code}. Up to 12 players, each on their own phone.`;
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(`${message} ${url}`);
      setCopied(true);
      haptic('success');
      fun.pop();
      toast('success', 'Invite copied. Paste it in your group chat.');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      toast('error', 'Could not copy. Use Share invite or WhatsApp instead.');
    }
  };
  const share = async () => {
    haptic('tap');
    if (typeof navigator.share === 'function') {
      try {
        await navigator.share({ title: 'Caughtya', text: message, url });
        return;
      } catch {
        /* cancelled: nothing more to do */
        return;
      }
    }
    void copy();
  };
  return (
    <div className="wr-ticket w-full text-left">
      <img className="wr-tape" src="/art/tape.webp" alt="" draggable={false} />
      <div className="wr-eyebrow">Room code · share it with your group</div>
      <div className="display mt-1 whitespace-nowrap text-3xl" aria-label={`Room code ${code.split('').join(' ')}`}>
        {code}
      </div>
      <button className="btn btn-primary mt-3 w-full !min-h-[52px] text-base" onClick={share}>
        <Icon name="share" size={20} /> Share invite
      </button>
      <div className="mt-2 grid grid-cols-2 gap-2">
        <a className="btn btn-outline" target="_blank" rel="noopener noreferrer" href={`https://wa.me/?text=${encodeURIComponent(`${message} ${url}`)}`}>
          <Icon name="chat" size={18} /> WhatsApp
        </a>
        <motion.button className="btn btn-outline" whileTap={{ scale: 0.95 }} onClick={copy} aria-live="polite">
          {copied ? <><Icon name="check" size={18} /> Copied</> : 'Copy invite'}
        </motion.button>
      </div>
    </div>
  );
}

const TURN_PRESETS = [30, 45, 60, 90];

/** Everything the room's host can do, on their own phone. Lobby and in-game versions. */
export function HostControls({ view, meId, part = 'all' }: { view: ClientView; meId: string; part?: 'all' | 'start' | 'options' }) {
  const { hostAction, toast } = useGame();
  const { account } = useAccount();
  const room = view.room;
  const g = room.game;
  const inGame = !!g && g.phase !== 'finished';
  const [confirmEnd, setConfirmEnd] = useState(false);
  const [confirmStart, setConfirmStart] = useState(false);
  const act = async (a: Parameters<typeof hostAction>[0]) => {
    const r = await hostAction(a);
    if (!r.ok) toast('error', r.error);
    return r;
  };
  const humans = room.players.filter((p) => !p.bot);
  const timerSecs = room.rules.timer.detectiveSeconds;

  if (inGame) {
    return (
      <div className="grid gap-2">
        <div className="eyebrow">Host controls</div>
        <div className="grid grid-cols-2 gap-2">
          {g!.phase === 'paused' ? (
            <button className="btn btn-primary" onClick={() => act({ type: 'resume' })}>
              <Icon name="play" /> Resume
            </button>
          ) : (
            <button className="btn btn-outline" onClick={() => act({ type: 'pause' })}>
              <Icon name="pause" /> Pause
            </button>
          )}
          <button className="btn btn-outline" onClick={() => act({ type: 'skipTurn' })}>
            <Icon name="skip" /> {g!.turn === 'mrx' ? 'Auto-play Mr. X' : 'Skip this turn'}
          </button>
        </div>
        {confirmEnd ? (
          <div className="grid grid-cols-2 gap-2">
            <button className="btn btn-danger" onClick={() => { setConfirmEnd(false); void act({ type: 'end' }); }}>Yes, end the game</button>
            <button className="btn btn-outline" onClick={() => setConfirmEnd(false)}>Keep playing</button>
          </div>
        ) : (
          <button className="btn btn-danger" onClick={() => setConfirmEnd(true)}>
            <Icon name="stop" /> End game
          </button>
        )}
      </div>
    );
  }

  const enough = room.players.length >= 2;
  const seated = room.players.filter((p) => !p.bot && p.approved);
  const waiting = seated.filter((p) => !p.ready);
  const allReady = seated.length > 0 && waiting.length === 0;
  const start = () => act({ type: g ? 'restart' : 'start' }).then((r) => { if (r.ok && g) void act({ type: 'start' }); });
  return (
    <div className="grid gap-3">
      {part !== 'options' && <div className="eyebrow">Host controls</div>}
      {part !== 'options' && (
      <>
      {/*
        The button lights up once the room has readied up, but it is never locked: one person who has
        wandered off must not be able to hold the whole room hostage. Starting early asks first.
      */}
      <motion.button
        className={`btn !min-h-[56px] text-lg ${allReady ? 'btn-primary' : 'btn-outline'}`}
        animate={allReady ? { scale: [1, 1.03, 1] } : { scale: 1 }}
        transition={{ duration: 0.5 }}
        whileTap={{ scale: 0.97 }}
        disabled={!enough}
        onClick={() => {
          if (!allReady && waiting.length && !confirmStart) { setConfirmStart(true); haptic('warn'); return; }
          setConfirmStart(false);
          haptic('confirm');
          void start();
        }}
      >
        <Icon name="play" /> {!enough ? 'Need at least 2 players' : allReady ? 'Everyone is ready. Start!' : `Start (${seated.length - waiting.length} of ${seated.length} ready)`}
      </motion.button>
      {confirmStart && (
        <div role="alert" className="rounded-xl border-2 border-brass bg-brass/15 p-3 text-sm font-semibold">
          {waiting.map((p) => p.name).join(', ')} {waiting.length === 1 ? 'is' : 'are'} not ready yet. Tap Start again to go without {waiting.length === 1 ? 'them' : 'them'}.
          <button className="btn btn-outline mt-2 w-full" onClick={() => setConfirmStart(false)}>Wait for them</button>
        </div>
      )}
      <p className="-mt-1 text-xs font-semibold text-slate">Mr. X is picked at random unless the host spins the wheel. Empty seats can be filled with computer players.</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn btn-outline" onClick={() => act({ type: 'addBot', role: 'detective' })}>
          + Computer detective
        </button>
        <button className="btn btn-outline" onClick={() => act({ type: 'fillBots' })}>
          Fill the table
        </button>
      </div>
      </>
      )}
      {part !== 'start' && (
      <>


      <div>
        <div className="eyebrow mb-1">Computer difficulty</div>
        <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Computer difficulty">
          {BOT_LEVELS.map((l) => (
            <button key={l.id} role="radio" aria-checked={room.botLevel === l.id} className={`btn !px-1 text-sm ${room.botLevel === l.id ? 'btn-primary' : 'btn-outline'}`} onClick={() => act({ type: 'setBotLevel', level: l.id })}>
              {l.label}
            </button>
          ))}
        </div>
      </div>

      <ModesPanel view={view} act={act} />

      <div>
        <div className="eyebrow mb-1">Time for each move</div>
        <div className="grid grid-cols-4 gap-2" role="radiogroup" aria-label="Seconds per move">
          {TURN_PRESETS.map((s) => (
            <button key={s} role="radio" aria-checked={timerSecs === s} className={`btn !px-1 text-sm ${timerSecs === s ? 'btn-primary' : 'btn-outline'}`} onClick={() => act({ type: 'updateTimer', timer: { detectiveSeconds: s, mrxSeconds: s, doubleMoveSeconds: s } })}>
              {s}s
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button className={`btn !px-2 text-sm ${room.chatEnabled ? 'btn-primary' : 'btn-outline'}`} aria-pressed={room.chatEnabled} onClick={() => act({ type: 'setChat', enabled: !room.chatEnabled })}>
          Chat: {room.chatEnabled ? 'on' : 'off'}
        </button>
        <button className={`btn !px-2 text-sm ${room.isPublic ? 'btn-primary' : 'btn-outline'}`} aria-pressed={room.isPublic} onClick={() => act({ type: 'setPublic', enabled: !room.isPublic })}>
          {room.isPublic ? 'Public room' : 'Private room'}
        </button>
      </div>

      <div>
        <div className="eyebrow mb-1">Map</div>
        <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Map">
          {MAP_OPTIONS.map((m) => (
            <button key={m.id} role="radio" aria-checked={room.mapId === m.id} className={`btn !px-2 text-sm ${room.mapId === m.id ? 'btn-primary' : 'btn-outline'}`} title={mapLock(m.id, account?.deeds) ?? m.hint} aria-disabled={!!mapLock(m.id, account?.deeds)} onClick={() => act({ type: 'setMap', mapId: m.id })}>
              {m.label}{mapLock(m.id, account?.deeds) ? ' (locked)' : ''}
            </button>
          ))}
        </div>
      </div>

      </>
      )}
    </div>
  );
}

/** The people in the room, with remove (host) and report (everyone) buttons. */
export function PlayerList({ view, meId, isHost }: { view: ClientView; meId: string; isHost: boolean }) {
  const { hostAction, toast } = useGame();
  const [reported, setReported] = useState<Set<string>>(new Set());
  const [asked, setAsked] = useState<Set<string>>(new Set());
  const iAmCarded = !!view.room.players.find((p) => p.id === meId)?.acct;
  const addFriend = async (id: string) => {
    haptic('tap');
    const r = await emitAck('friend:request', { playerId: id });
    if (r.ok) {
      setAsked((s) => new Set(s).add(id));
      toast('success', 'Friend request sent. Once they accept you can chat.');
    } else toast('error', r.error);
  };
  // Three people in the room is the smallest table where a majority means anything.
  const canCallVote = view.room.players.filter((p) => !p.bot && p.approved).length >= 3;
  const voting = new Set(view.room.kickVotes.map((v) => v.target));
  const callVote = async (id: string) => {
    haptic('tap');
    const r = await emitAck('vote:kick', { playerId: id });
    if (!r.ok) toast('error', r.error);
  };
  const report = async (id: string) => {
    const { emitAck } = await import('../socket');
    const r = await emitAck('player:report', { playerId: id });
    if (r.ok) {
      setReported((s) => new Set(s).add(id));
      toast('success', 'Thanks. The host has been told.');
    } else toast('error', r.error);
  };
  return (
    <ul className="grid gap-1.5" aria-label="Players in this room">
      {view.room.players.map((p) => (
        <li key={p.id} className="flex items-center gap-2 border-2 border-line-dark bg-night-3 px-3 py-2 text-left">
          {p.photo ? <Avatar id={p.avatar} photo={p.photo} size={28} /> : <span className={`h-2.5 w-2.5 rounded-full ${p.connected ? 'bg-[#2ecc71]' : 'bg-slate'}`} aria-label={p.connected ? 'online' : 'away'} />}
          <span className="min-w-0 flex-1 truncate font-bold">
            {p.name}
            {p.id === meId && <span className="font-medium text-slate"> (you)</span>}
            {p.isHostPlayer && <span className="ml-1.5 text-xs font-extrabold uppercase text-brass-2">host</span>}
            {p.bot && <span className="ml-1.5 text-xs font-extrabold uppercase text-slate">computer</span>}
          </span>
          {p.ready && !p.bot && <Icon name="check" size={15} className="text-[#2ecc71]" label="ready" />}
          {canCallVote && p.id !== meId && !p.bot && !p.isHostPlayer && !voting.has(p.id) && (
            <button className="text-xs font-bold uppercase text-taxi underline" onClick={() => void callVote(p.id)} aria-label={`Start a vote to remove ${p.name}`}>
              Vote out
            </button>
          )}
          {p.id !== meId && !p.bot && p.acct && iAmCarded && (
            <button className="text-xs font-extrabold uppercase text-brass-2 underline" disabled={asked.has(p.id)} onClick={() => void addFriend(p.id)} aria-label={`Add ${p.name} as a friend`}>
              {asked.has(p.id) ? 'Asked' : 'Add friend'}
            </button>
          )}
          {p.id !== meId && !p.bot && !reported.has(p.id) && (
            <button className="text-xs font-bold underline" onClick={() => report(p.id)} aria-label={`Report ${p.name}`}>
              Report
            </button>
          )}
          {isHost && p.id !== meId && (
            <button className="text-xs font-extrabold uppercase text-bus underline" onClick={() => void hostAction({ type: 'kick', playerId: p.id }).then((r) => { if (!r.ok) toast('error', r.error); })} aria-label={`Remove ${p.name}`}>
              Remove
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}

/** A thin progress rail: how far the chase has got, with a diamond on every round Mr. X is shown. */
export function RoundRail({ game }: { game: NonNullable<ClientView['room']['game']> }) {
  const total = game.rounds;
  const pct = Math.min(100, Math.max(0, ((game.round - 1 + (game.turn === 'mrx' ? 0 : 0.5)) / total) * 100));
  const next = game.revealRounds.find((r) => r >= game.round);
  return (
    <div className="mt-2" aria-label="Round progress">
      <div className="relative h-3 rounded-full border-2 border-ivory/40 bg-black/35">
        <div className="absolute inset-y-0 left-0 rounded-full bg-brass transition-[width] duration-700" style={{ width: `${pct}%` }} />
        {game.revealRounds.map((r) => (
          <span key={r} title={`Mr. X is shown on round ${r}`} className={`absolute top-1/2 h-3.5 w-3.5 -translate-x-1/2 -translate-y-1/2 rotate-45 border-2 ${r < game.round ? 'border-ivory bg-ivory' : 'border-ivory bg-night'}`} style={{ left: `${((r - 0.5) / total) * 100}%` }} />
        ))}
      </div>
      <div className="mt-1 text-right text-[11px] font-bold uppercase tracking-wider text-slate">{next ? `Mr. X shown on round ${next}` : 'No more reveals'}</div>
    </div>
  );
}

const BLOCK_KEY = 'sy.blocked.v1';
function loadBlocked(): string[] {
  try {
    return JSON.parse(localStorage.getItem(BLOCK_KEY) ?? '[]') as string[];
  } catch {
    return [];
  }
}

/** Everybody chat. You can hide anyone's messages on your own screen ("Hide") and report them to the host. */
export function RoomChat({ view, meId }: { view: ClientView; meId: string }) {
  const { chat, sendChat, toast } = useGame();
  const [text, setText] = useState('');
  const [blocked, setBlocked] = useState<string[]>(loadBlocked);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView({ block: 'end' });
  }, [chat.length]);
  if (!view.room.chatEnabled) {
    return <p className="panel p-3 text-sm font-semibold text-slate">Chat is switched off in this room.{view.room.hostPlayerId === meId ? ' You can turn it on in Host controls.' : ''}</p>;
  }
  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setText('');
    const r = await sendChat(t);
    if (!r.ok) {
      toast('error', r.error);
      setText(t);
    }
  };
  const block = (id: string) => {
    const next = [...new Set([...blocked, id])];
    setBlocked(next);
    try {
      localStorage.setItem(BLOCK_KEY, JSON.stringify(next));
    } catch {
      /* ignore */
    }
  };
  const shown = chat.filter((m) => !blocked.includes(m.playerId));
  return (
    <div className="chat">
      <div className="chat-log" role="log" aria-live="polite">
        {shown.length === 0 && <p className="chat-empty">No messages yet</p>}
        {shown.map((m) => {
          const mine = m.playerId === meId;
          return (
            <div key={m.id} className={`chat-msg${mine ? ' me' : ''}`}>
              {!mine && (
                <span className="chat-who">
                  {m.name}
                  <button type="button" onClick={() => block(m.playerId)} aria-label={`Hide messages from ${m.name}`}>Hide</button>
                </span>
              )}
              {m.text}
            </div>
          );
        })}
        <div ref={end} />
      </div>
      <form
        className="chat-form"
        onSubmit={(e) => {
          e.preventDefault();
          void send();
        }}
      >
        <input value={text} maxLength={200} placeholder="Message your friends" onChange={(e) => setText(e.target.value)} aria-label="Chat message" />
        <button type="submit" disabled={!text.trim()} aria-label="Send">
          <span aria-hidden>↑</span>
        </button>
      </form>
      {blocked.length > 0 && (
        <button className="chat-unhide" onClick={() => { setBlocked([]); try { localStorage.removeItem(BLOCK_KEY); } catch { /* ignore */ } }}>
          Show {blocked.length} hidden {blocked.length === 1 ? 'player' : 'players'}
        </button>
      )}
    </div>
  );
}

/** Who is Mr. X: the host can spin the wheel, pick somebody, or leave it to chance. Everyone else is a detective. */
export function RolesCard({ view }: { view: ClientView }) {
  const { hostAction, toast } = useGame();
  const [wheel, setWheel] = useState(false);
  const [picking, setPicking] = useState(false);
  // Computer players can be Mr. X too, so the wheel and the picker include them.
  const humans = view.room.players.filter((p) => p.approved);
  const mrx = humans.find((p) => p.role === 'mrx');
  const act = async (a: Parameters<typeof hostAction>[0]) => {
    const r = await hostAction(a);
    if (!r.ok) toast('error', r.error);
    return r;
  };
  if (humans.length < 1) return null;
  const choose = async (id: string) => {
    await act({ type: 'assignRole', playerId: id, role: 'mrx' });
    for (const p of humans) if (p.id !== id) await act({ type: 'assignRole', playerId: p.id, role: 'detective' });
    setPicking(false);
    toast('success', 'Mr. X is chosen. Everybody else is a detective.');
  };
  return (
    <section className="rs-card" aria-label="Choose Mr. X">
      <header>
        <b>Who is Mr. X?</b>
        <span>{mrx ? `${mrx.name} (chosen)` : 'Drawn at random'}</span>
      </header>
      <div className="grid gap-2">
        <button className="btn btn-primary !min-h-[50px]" onClick={() => setWheel(true)}>
          <Icon name="wheel" /> Spin the wheel
        </button>
        <button className="btn btn-outline" onClick={() => setPicking((v) => !v)} aria-expanded={picking}>
          <Icon name="mrx" /> I will choose
        </button>
        {picking && (
          <div className="grid grid-cols-2 gap-2">
            {humans.map((p) => (
              <button key={p.id} className={`btn !px-2 text-sm ${p.role === 'mrx' ? 'btn-primary' : 'btn-outline'}`} onClick={() => void choose(p.id)}>
                {p.name}
              </button>
            ))}
          </div>
        )}
        {mrx && (
          <button className="text-sm font-bold underline" onClick={() => void act({ type: 'clearRoles' })}>
            Back to random
          </button>
        )}
      </div>
      <AnimatePresence>
        {wheel && (
          <Wheel
            players={humans}
            onClose={() => setWheel(false)}
            onResult={async (id) => {
              await act({ type: 'assignRole', playerId: id, role: 'mrx' });
              for (const p of humans) if (p.id !== id) await act({ type: 'assignRole', playerId: p.id, role: 'detective' });
            }}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
