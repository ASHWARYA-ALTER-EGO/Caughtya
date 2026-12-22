/**
 * Everything to do with the player's own account: making one, signing in, getting back in with a recovery
 * code, and the wardrobe of things they have unlocked.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { CardSticker, cardClass } from '../components/Unlockables';
import { ACHIEVEMENTS, rarityOf, DEEDS, UNLOCKS, levelProgress, unlockProgress, type Unlock, type UnlockKind } from '@sy/shared';
import { call, useAccount, useNameFree } from '../lib/account';
import { PopBackdrop } from '../components/Pop';
import { Spinner } from '../components/ui';
import { haptic } from '../lib/haptics';
import { sfx } from '../lib/sound';
import { HatMark, FrameRing, TrailMark } from '../components/Unlockables';

const rise = { initial: { opacity: 0, y: 16 }, animate: { opacity: 1, y: 0 }, transition: { type: 'spring' as const, stiffness: 320, damping: 26 } };

export default function Account() {
  const { account, loading } = useAccount();
  /**
   * The recovery code lives here, above the signed-in / signed-out split. Signing up makes the player
   * signed in straight away, so if this sat inside the sign-up form it would be swapped out for the
   * profile before anybody could read it, and the one way back into the account would be lost.
   */
  const [given, setGiven] = useState<string | null>(null);
  if (given) return <RecoveryCodeShown code={given} onDone={() => setGiven(null)} />;
  if (loading)
    return (
      <div className="pop pop-page grid min-h-dvh place-items-center">
        <Spinner />
      </div>
    );
  return account ? <Profile /> : <SignedOut onCode={setGiven} />;
}

// ------------------------------------------------------------------ signed out
type Tab = 'in' | 'up' | 'lost';

function SignedOut({ onCode }: { onCode: (code: string) => void }) {
  const nav = useNavigate();
  const { signUp, signIn, recover } = useAccount();
  const [tab, setTab] = useState<Tab>('up');
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [code, setCode] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const free = useNameFree(tab === 'up' ? username : '');

  const go = async () => {
    if (busy) return;
    // Say exactly what is missing, in red, instead of leaving the button dead.
    const missing =
      username.trim().length < 3 ? 'You did not enter a username. It needs at least 3 characters.' : tab === 'lost' && code.replace(/[^a-z0-9]/gi, '').length < 8 ? 'You did not enter your recovery code.' : password.length < 8 ? 'You did not enter a password. It needs at least 8 characters.' : '';
    if (missing) {
      haptic('error');
      return setErr(missing);
    }
    setBusy(true);
    setErr('');
    const r = tab === 'up' ? await signUp(username, password) : tab === 'in' ? await signIn(username, password) : await recover(username, code, password);
    setBusy(false);
    if (!r.ok) {
      haptic('error');
      setErr(r.error);
      return;
    }
    sfx.join();
    haptic('success');
    const fresh = (r as { recoveryCode?: string }).recoveryCode;
    if (fresh) onCode(fresh);
    else nav('/account', { replace: true });
  };

  return (
    <div className="pop pop-page min-h-dvh">
      <PopBackdrop />
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 py-6">
        <Link to="/" className="text-sm font-extrabold uppercase text-white/90 underline">
          Back
        </Link>
        <motion.h1 {...rise} className="display mt-4 text-4xl text-white" style={{ textShadow: '4px 4px 0 var(--pop-pink)' }}>
          {tab === 'up' ? 'Make a player card' : tab === 'in' ? 'Welcome back' : 'Get back in'}
        </motion.h1>
        <motion.p {...rise} transition={{ ...rise.transition, delay: 0.05 }} className="mt-2 text-sm font-semibold text-white/90">
          {tab === 'up'
            ? 'A name and a password, nothing else. No email, no ads. Your level, your record and the things you unlock all live here.'
            : tab === 'in'
              ? 'Sign in once on this device and you stay signed in.'
              : 'Type the recovery code you saved when you made the account, and pick a new password.'}
        </motion.p>

        <div className="mt-5 flex gap-2" role="tablist">
          {(
            [
              ['up', 'New player'],
              ['in', 'Sign in'],
              ['lost', 'Forgot'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              role="tab"
              aria-selected={tab === id}
              className={`flex-1 border-[3px] border-black px-2 py-2 text-xs font-extrabold uppercase tracking-wide transition ${tab === id ? 'bg-[#ffd600] text-black shadow-[4px_4px_0_#11100f]' : 'bg-white/90 text-black/70'}`}
              onClick={() => {
                setTab(id);
                setErr('');
              }}
            >
              {label}
            </button>
          ))}
        </div>

        <motion.div layout className="panel mt-4 p-5">
          <label className="eyebrow block" htmlFor="ac-user">
            Username
          </label>
          <input
            id="ac-user"
            className="input mt-1 text-lg"
            value={username}
            maxLength={16}
            autoCapitalize="none"
            autoCorrect="off"
            spellCheck={false}
            autoComplete="username"
            placeholder="inspector_nana"
            onChange={(e) => setUsername(e.target.value.replace(/[^A-Za-z0-9_]/g, ''))}
          />
          {tab === 'up' && (
            <p className={`mt-1 text-xs font-bold ${free === 'taken' ? 'text-[#c01f2f]' : free === 'free' ? 'text-[#1a7a4a]' : 'text-slate'}`}>
              {free === 'checking' ? 'Checking…' : free === 'free' ? 'That one is free.' : free === 'taken' ? 'Somebody has that one.' : '3 to 16 letters, numbers or underscores.'}
            </p>
          )}

          {tab === 'lost' && (
            <>
              <label className="eyebrow mt-4 block" htmlFor="ac-code">
                Recovery code
              </label>
              <input
                id="ac-code"
                className="input mt-1 font-mono text-lg uppercase tracking-widest"
                value={code}
                maxLength={24}
                autoCapitalize="characters"
                autoCorrect="off"
                spellCheck={false}
                placeholder="ABCD-EFGH-JKLM-NPQR"
                onChange={(e) => setCode(e.target.value)}
              />
            </>
          )}

          <label className="eyebrow mt-4 block" htmlFor="ac-pass">
            {tab === 'lost' ? 'New password' : 'Password'}
          </label>
          <div className="relative mt-1">
            <input
              id="ac-pass"
              className="input w-full pr-20 text-lg"
              type={show ? 'text' : 'password'}
              value={password}
              maxLength={200}
              autoComplete={tab === 'in' ? 'current-password' : 'new-password'}
              onChange={(e) => setPassword(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && void go()}
            />
            <button type="button" className="absolute right-2 top-1/2 -translate-y-1/2 text-xs font-extrabold uppercase underline" onClick={() => setShow((s) => !s)}>
              {show ? 'Hide' : 'Show'}
            </button>
          </div>
          {tab !== 'in' && <Strength value={password} />}

          <AnimatePresence>
            {err && (
              <motion.p initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} className="mt-3 border-[3px] border-[#c01f2f] bg-[#ffe9e9] px-3 py-2 text-sm font-bold text-[#8a1220]">
                {err}
              </motion.p>
            )}
          </AnimatePresence>

          <button className="pop-cta yellow mt-5 w-full justify-center" disabled={busy} onClick={() => void go()}>
            {busy ? <Spinner /> : tab === 'up' ? 'Make my player card' : tab === 'in' ? 'Sign in and play' : 'Set a new password'}
          </button>

          {tab === 'up' && <p className="mt-3 text-xs font-semibold text-slate">There is no email, so there is no reset link. You get a recovery code on the next screen. Save it.</p>}
        </motion.div>

        <p className="mt-6 text-center text-xs font-semibold text-white/80">
          You can play private rooms with friends without an account. One is only needed for public rooms, levels and unlocks.
        </p>
      </div>
    </div>
  );
}

/** A plain, honest strength hint. Length matters most, so that is what it says. */
function Strength({ value }: { value: string }) {
  const score = useMemo(() => {
    let s = Math.min(3, Math.floor(value.length / 6));
    if (/[a-z]/.test(value) && /[A-Z0-9]/.test(value)) s++;
    if (/[^A-Za-z0-9]/.test(value)) s++;
    return Math.min(4, s);
  }, [value]);
  if (!value) return <p className="mt-1 text-xs font-bold text-slate">At least 8 characters. A short sentence works well.</p>;
  const labels = ['Too short', 'Weak', 'All right', 'Good', 'Strong'];
  const colors = ['#c01f2f', '#e07a1c', '#c9a227', '#1a7a4a', '#0b6e3a'];
  return (
    <div className="mt-2">
      <div className="flex gap-1">
        {[0, 1, 2, 3].map((i) => (
          <motion.span key={i} layout className="h-[6px] flex-1 border-2 border-black" style={{ background: i < score ? colors[score] : '#fff' }} />
        ))}
      </div>
      <p className="mt-1 text-xs font-bold" style={{ color: colors[score] }}>
        {value.length < 8 ? 'Too short' : labels[score]}
      </p>
    </div>
  );
}

function RecoveryCodeShown({ code, onDone }: { code: string; onDone: () => void }) {
  const [copied, setCopied] = useState(false);
  const [saved, setSaved] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      haptic('success');
      setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };
  return (
    <div className="pop pop-page min-h-dvh">
      <PopBackdrop />
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col justify-center px-4 py-6">
        <motion.div initial={{ scale: 0.86, opacity: 0, rotate: -2 }} animate={{ scale: 1, opacity: 1, rotate: 0 }} transition={{ type: 'spring', stiffness: 260, damping: 18 }} className="panel p-6">
          <div className="text-4xl" aria-hidden>
            🔑
          </div>
          <h1 className="display mt-2 text-3xl">Save this code</h1>
          <p className="mt-2 text-sm font-semibold leading-relaxed">
            This is the only way back into your account if you forget your password. We did not take an email address, so nobody can send you a reset link. Write it down, or put it in your notes app.
          </p>
          <div className="mt-4 select-all border-[4px] border-black bg-[#ffd600] px-3 py-4 text-center font-mono text-xl font-black tracking-[0.2em] shadow-[6px_6px_0_#11100f]">{code}</div>
          <button className="btn btn-outline mt-3 w-full justify-center" onClick={() => void copy()}>
            {copied ? 'Copied' : 'Copy the code'}
          </button>
          <label className="mt-5 flex items-start gap-3 text-sm font-bold">
            <input type="checkbox" className="mt-1 h-5 w-5 shrink-0 accent-[#11100f]" checked={saved} onChange={(e) => setSaved(e.target.checked)} />
            <span>I have saved it somewhere I can find again.</span>
          </label>
          <button className="pop-cta yellow mt-4 w-full justify-center" disabled={!saved} onClick={onDone}>
            Start playing
          </button>
        </motion.div>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ signed in
function Profile() {
  const { account, signOut, setLoadout, refresh } = useAccount();
  const nav = useNavigate();
  const [tab, setTab] = useState<'wardrobe' | 'friends' | 'record' | 'settings'>('wardrobe');
  useEffect(() => {
    void refresh();
  }, [refresh]);
  if (!account) return null;
  const p = levelProgress(account.xp);

  return (
    <div className="pop pop-page min-h-dvh">
      <PopBackdrop />
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 py-6">
        <div className="flex items-center justify-between">
          <Link to="/" className="text-sm font-extrabold uppercase text-white/90 underline">
            Back
          </Link>
          <button
            className="text-sm font-extrabold uppercase text-white/90 underline"
            onClick={async () => {
              await signOut();
              nav('/', { replace: true });
            }}
          >
            Sign out
          </button>
        </div>

        <motion.div {...rise} className={`panel pcard mt-4 flex items-center gap-4 p-5 ${cardClass(account.loadout.card)}`}>
          <CardSticker id={account.loadout.card} />
          <FrameRing frame={account.loadout.frame} size={74}>
            <HatMark hat={account.loadout.hat} size={44} />
          </FrameRing>
          <div className="min-w-0 flex-1">
            <h1 className="display truncate text-3xl leading-none">{account.display}</h1>
            <TitleLine id={account.loadout.title} />
            <div className="mt-2 flex items-center gap-2">
              <span className="shrink-0 border-[3px] border-black bg-[#11100f] px-2 py-[2px] text-xs font-black uppercase text-[#ffd600]">Level {p.level}</span>
              <div className="h-[10px] flex-1 border-2 border-black bg-white">
                <motion.div initial={{ width: 0 }} animate={{ width: `${Math.round((p.into / p.need) * 100)}%` }} transition={{ type: 'spring', stiffness: 120, damping: 20 }} className="h-full bg-[#ff3d7f]" />
              </div>
            </div>
            <p className="mt-1 text-xs font-bold text-slate">
              {p.into} / {p.need} towards level {p.level + 1}
            </p>
          </div>
        </motion.div>

        <div className="mt-4 flex gap-2">
          {(
            [
              ['wardrobe', 'Wardrobe'],
              ['friends', 'Friends'],
              ['record', 'Record'],
              ['settings', 'Account'],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              className={`flex-1 border-[3px] border-black px-2 py-2 text-xs font-extrabold uppercase transition ${tab === id ? 'bg-[#ffd600] text-black shadow-[4px_4px_0_#11100f]' : 'bg-white/90 text-black/70'}`}
              onClick={() => setTab(id)}
            >
              {label}
            </button>
          ))}
        </div>

        <AnimatePresence mode="wait">
          <motion.div key={tab} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.18 }} className="mt-4 flex-1">
            {tab === 'wardrobe' && <Wardrobe onWear={(w) => void setLoadout(w)} />}
            {tab === 'friends' && <Friends />}
            {tab === 'record' && (
              <div className="grid gap-4">
                <Record />
                <Achievements />
              </div>
            )}
            {tab === 'settings' && <Settings />}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

function TitleLine({ id }: { id: string }) {
  const u = UNLOCKS.find((x) => x.id === id);
  if (!u || id === 'title_none') return null;
  return <p className="text-sm font-black uppercase tracking-wide text-[#ff3d7f]">{u.name}</p>;
}

const KINDS: Array<{ kind: UnlockKind; label: string; slot: keyof typeof slotKey }> = [
  { kind: 'hat', label: 'Hats', slot: 'hat' },
  { kind: 'frame', label: 'Frames', slot: 'frame' },
  { kind: 'trail', label: 'Trails', slot: 'trail' },
  { kind: 'title', label: 'Titles', slot: 'title' },
  { kind: 'card', label: 'Card styles', slot: 'card' },
  { kind: 'badge', label: 'Badges', slot: 'badge' },
];
const slotKey = { hat: 1, frame: 1, trail: 1, title: 1, card: 1, badge: 0 };

function Wardrobe({ onWear }: { onWear: (w: Record<string, string>) => void }) {
  const { account } = useAccount();
  if (!account) return null;
  const has = new Set(account.unlocked);
  const worn = account.loadout as unknown as Record<string, string>;
  return (
    <div className="space-y-4">
      <OwnerAccess />
      {KINDS.map(({ kind, label }) => {
        const items = UNLOCKS.filter((u) => u.kind === kind);
        if (!items.length) return null;
        return (
          <div key={kind} className="panel p-4">
            <h2 className="eyebrow">{label}</h2>
            <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
              {items.map((u) => (
                <UnlockCard
                  key={u.id}
                  u={u}
                  locked={!has.has(u.id)}
                  worn={worn[kind] === u.id}
                  onWear={() => {
                    if (!has.has(u.id) || kind === 'badge') return;
                    sfx.move();
                    haptic('select');
                    onWear({ [kind]: u.id });
                  }}
                />
              ))}
            </div>
          </div>
        );
      })}
    </div>
  );
}

function UnlockCard({ u, locked, worn, onWear }: { u: Unlock; locked: boolean; worn: boolean; onWear: () => void }) {
  const { account } = useAccount();
  const prog = account && locked ? unlockProgress(u, account.xp, account.deeds) : null;
  return (
    <motion.button
      type="button"
      whileTap={locked ? undefined : { scale: 0.95 }}
      disabled={locked}
      onClick={onWear}
      className={`relative flex flex-col items-center gap-1 border-[3px] border-black p-2 text-center transition ${worn ? 'bg-[#ffd600] shadow-[4px_4px_0_#11100f]' : locked ? 'bg-black/5' : 'bg-white hover:shadow-[3px_3px_0_#11100f]'}`}
    >
      <span className={locked ? 'opacity-30 grayscale' : ''}>
        <UnlockArt u={u} />
      </span>
      <span className="text-[11px] font-black uppercase leading-tight">{u.name}</span>
      {locked ? (
        <span className="text-[10px] font-bold leading-tight text-slate">
          {u.how}
          {prog ? ` · ${Math.min(prog.have, prog.need)}/${prog.need}` : ''}
        </span>
      ) : worn ? (
        <span className="text-[10px] font-black uppercase text-[#1a7a4a]">Worn</span>
      ) : (
        <span className="text-[10px] font-bold text-slate">Tap to wear</span>
      )}
      {locked && (
        <span className="absolute right-1 top-1 text-xs" aria-label="Locked">
          🔒
        </span>
      )}
    </motion.button>
  );
}

function UnlockArt({ u }: { u: Unlock }) {
  if (u.kind === 'hat') return <HatMark hat={u.id} size={34} />;
  if (u.kind === 'frame')
    return (
      <FrameRing frame={u.id} size={38}>
        <HatMark hat="hat_classic" size={20} />
      </FrameRing>
    );
  if (u.kind === 'trail') return <TrailMark trail={u.id} />;
  if (u.kind === 'card') return <span className={`pcard pcard-swatch ${cardClass(u.id)}`} aria-hidden />;
  if (u.kind === 'badge') return <span className="text-2xl">{({ badge_coffee: '☕', badge_party: '🎉', badge_week: '📅', badge_century: '💯', badge_arrow: '🎯' } as Record<string, string>)[u.id] ?? '⭐'}</span>;
  return <span className="text-lg font-black">“ ”</span>;
}

function Achievements() {
  const { account } = useAccount();
  if (!account) return null;
  const done = new Set(account.achieved ?? []);
  return (
    <div className="panel p-4">
      <div className="flex items-baseline justify-between">
        <h2 className="eyebrow">Achievements</h2>
        <span className="font-mono text-sm font-bold">{done.size} / {ACHIEVEMENTS.length}</span>
      </div>
      <ul className="mt-3 grid gap-2">
        {ACHIEVEMENTS.map((a) => {
          const have = Math.min(a.need, account.deeds[a.deed] ?? 0);
          const ok = done.has(a.id);
          return (
            <li key={a.id} className={`rounded-xl border px-3 py-2 ${ok ? 'border-brass/60 bg-brass/10' : 'border-line bg-black/10 opacity-80'}`}>
              <div className="flex items-center gap-2">
                <span aria-hidden>{ok ? '🏆' : '🔒'}</span>
                <span className="flex flex-1 items-center gap-2 text-sm font-bold">{a.name}<span className={`rar rar-${rarityOf(a)}`}>{rarityOf(a)}</span></span>
                <span className="font-mono text-xs text-brass-2">+{a.xp} xp</span>
              </div>
              <div className="mt-0.5 text-xs text-slate">{a.how}</div>
              {!ok && (
                <div className="mt-1.5 flex items-center gap-2">
                  <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-black/30"><div className="h-full bg-brass" style={{ width: `${(have / a.need) * 100}%` }} /></div>
                  <span className="font-mono text-[11px] text-slate">{have}/{a.need}</span>
                </div>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

interface FriendCard {
  id: string;
  display: string;
  username: string;
  level: number;
}
interface FriendData {
  friends: FriendCard[];
  requests: FriendCard[];
  sent: FriendCard[];
}

/** Your friends: add by username, answer requests, remove people. Only friends can chat with you in games. */
function Friends() {
  const { token, account } = useAccount();
  const [data, setData] = useState<FriendData | null>(null);
  const [shared, setShared] = useState('');
  const link = account ? `${window.location.origin}/friend/${account.username}` : '';
  const shareLink = async () => {
    try {
      if (navigator.share) await navigator.share({ title: 'Be my friend on Caughtya', url: link });
      else {
        await navigator.clipboard.writeText(link);
        setShared('Link copied');
      }
    } catch {
      /* cancelled */
    }
  };
  const [name, setName] = useState('');
  const [msg, setMsg] = useState('');
  const run = async (path: string, body?: unknown) => {
    const r = await call<FriendData & { state?: string }>(path, body, token);
    if (!r.ok) {
      setMsg(r.error);
      return;
    }
    setData({ friends: r.friends, requests: r.requests, sent: r.sent });
    return r;
  };
  useEffect(() => {
    void run('/api/friends');
    // A friend link opened while signed out: send the request now that there is an account.
    let pending: string | null = null;
    try {
      pending = sessionStorage.getItem('sy.pendingFriend');
      sessionStorage.removeItem('sy.pendingFriend');
    } catch {
      /* storage blocked */
    }
    if (pending && /^[A-Za-z0-9_]{3,16}$/.test(pending)) void run('/api/friends/request', { username: pending }).then((r) => r && setMsg('Request sent to ' + pending));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setMsg('');
    const r = await run('/api/friends/request', { username: name.trim() });
    if (r && 'state' in r) {
      setMsg(r.state === 'friends' ? 'You are now friends.' : r.state === 'already' ? 'Already friends.' : 'Request sent.');
      setName('');
    }
  };
  const row = (f: FriendCard, actions: React.ReactNode) => (
    <li key={f.id} className="flex items-center gap-3 border-[3px] border-black bg-white px-3 py-2 text-black">
      <span className="grid h-9 w-9 shrink-0 place-items-center border-2 border-black bg-[#ffd600] font-black">{f.display.slice(0, 1).toUpperCase()}</span>
      <span className="min-w-0 flex-1">
        <b className="block truncate">{f.display}</b>
        <small className="font-bold opacity-70">Level {f.level}</small>
      </span>
      {actions}
    </li>
  );
  return (
    <div className="grid gap-4">
      {link && (
        <section className="panel p-4">
          <h2 className="eyebrow">Your invite link</h2>
          <p className="mt-1 text-sm text-slate">Send this to a friend. One tap on their side and the request is on its way.</p>
          <div className="mt-2 flex gap-2">
            <input className="input min-w-0 flex-1" readOnly value={link} aria-label="Your invite link" onFocus={(e) => e.currentTarget.select()} />
            <button className="btn btn-primary shrink-0" type="button" onClick={shareLink}>{shared || 'Share'}</button>
          </div>
        </section>
      )}
      <form onSubmit={add} className="panel p-4">
        <h2 className="eyebrow">Add a friend</h2>
        <p className="mt-1 text-sm text-slate">Type their username. You can also tap "Add friend" next to someone in a game. Only friends can chat with each other.</p>
        <div className="mt-2 flex gap-2">
          <input className="input min-w-0 flex-1" value={name} onChange={(e) => setName(e.target.value)} placeholder="Their username" maxLength={16} autoCapitalize="none" aria-label="Friend's username" />
          <button className="btn btn-primary" type="submit" disabled={!name.trim()}>Add</button>
        </div>
        {msg && <p role="status" className="mt-2 text-sm font-bold">{msg}</p>}
      </form>
      {data && data.requests.length > 0 && (
        <section className="panel p-4">
          <h2 className="eyebrow">Wants to be your friend</h2>
          <ul className="mt-2 grid gap-2">
            {data.requests.map((f) =>
              row(
                f,
                <>
                  <button className="btn btn-primary !min-h-[36px] !px-3 text-xs" onClick={() => void run('/api/friends/accept', { id: f.id })}>Accept</button>
                  <button className="btn btn-outline !min-h-[36px] !px-3 text-xs" onClick={() => void run('/api/friends/remove', { id: f.id })}>No</button>
                </>,
              ),
            )}
          </ul>
        </section>
      )}
      <section className="panel p-4">
        <h2 className="eyebrow">Your friends{data ? ` (${data.friends.length})` : ''}</h2>
        {!data && <p className="mt-2 text-sm text-slate">Loading…</p>}
        {data && data.friends.length === 0 && <p className="mt-2 text-sm text-slate">No friends yet. Add someone above and they will show up here.</p>}
        <ul className="mt-2 grid gap-2">
          {data?.friends.map((f) => row(f, <button className="text-xs font-bold underline" onClick={() => void run('/api/friends/remove', { id: f.id })}>Remove</button>))}
        </ul>
        {data && data.sent.length > 0 && (
          <>
            <h3 className="eyebrow mt-4">Waiting for an answer</h3>
            <ul className="mt-2 grid gap-2">
              {data.sent.map((f) => row(f, <button className="text-xs font-bold underline" onClick={() => void run('/api/friends/remove', { id: f.id })}>Cancel</button>))}
            </ul>
          </>
        )}
      </section>
    </div>
  );
}

function Record() {
  const { account } = useAccount();
  if (!account) return null;
  const rows = (Object.keys(DEEDS) as Array<keyof typeof DEEDS>).map((k) => ({ k, label: DEEDS[k], n: account.deeds[k] ?? 0 }));
  return (
    <div className="panel p-4">
      <h2 className="eyebrow">Your record</h2>
      <dl className="mt-2 divide-y-2 divide-black/10">
        {rows.map(({ k, label, n }) => (
          <div key={k} className="flex items-center justify-between py-2">
            <dt className="text-sm font-bold">{label}</dt>
            <dd className="font-mono text-lg font-black">{n}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-3 text-xs font-semibold text-slate">Playing with real people is worth more than playing with bots, and finishing a game is worth most of it. Winning is a small bonus, not the whole thing.</p>
    </div>
  );
}

/** The owner's id and code. Only does anything if the server has OWNER_ID and OWNER_PASSCODE set. */
function OwnerAccess() {
  const { token, account, refresh } = useAccount();
  const [id, setId] = useState('');
  const [pass, setPass] = useState('');
  const [msg, setMsg] = useState('');
  if (!account) return null;
  if (account.owner) return <p className="text-sm font-semibold">Owner access is on for this account: every map and item is open.</p>;
  return (
    <details className="card p-4">
      <summary className="cursor-pointer font-bold">Have an access code?</summary>
      <form
        className="mt-3 grid gap-2"
        onSubmit={async (e) => {
          e.preventDefault();
          const r = await fetch('/api/owner/claim', { method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` }, body: JSON.stringify({ id, passcode: pass }) }).catch(() => null);
          const j = (await r?.json().catch(() => null)) as { ok?: boolean; error?: string } | null;
          setMsg(j?.ok ? 'Access unlocked.' : j?.error ?? 'That did not work');
          if (j?.ok) await refresh();
          setPass('');
        }}
      >
        <input className="input" autoComplete="off" placeholder="Id" value={id} onChange={(e) => setId(e.target.value)} aria-label="Access id" />
        <input className="input" type="password" autoComplete="off" placeholder="Passcode" value={pass} onChange={(e) => setPass(e.target.value)} aria-label="Passcode" />
        <button className="btn btn-primary" type="submit" disabled={!id || !pass}>Unlock</button>
        {msg && <p role="status" className="text-sm">{msg}</p>}
      </form>
    </details>
  );
}

function Settings() {
  const { account, changePassword, newRecoveryCode, deleteAccount } = useAccount();
  const nav = useNavigate();
  const [open, setOpen] = useState<'password' | 'code' | 'delete' | null>(null);
  const [a, setA] = useState('');
  const [b, setB] = useState('');
  const [msg, setMsg] = useState('');
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  if (!account) return null;

  const run = async (what: 'password' | 'code' | 'delete') => {
    setBusy(true);
    setMsg('');
    if (what === 'password') {
      const r = await changePassword(a, b);
      setMsg(r.ok ? 'Password changed. Your other devices have been signed out.' : r.error);
    } else if (what === 'code') {
      const r = await newRecoveryCode(a);
      if (r.ok) setCode(r.recoveryCode);
      else setMsg(r.error);
    } else {
      const r = await deleteAccount(a);
      if (r.ok) return nav('/', { replace: true });
      setMsg(r.error);
    }
    setBusy(false);
  };

  return (
    <div className="space-y-4">
      <div className="panel p-4">
        <h2 className="eyebrow">Signed in as</h2>
        <p className="mt-1 text-lg font-black">{account.display}</p>
        <p className="text-xs font-semibold text-slate">Player card made {new Date(account.createdAt).toLocaleDateString()}. We hold your username, your password (scrambled, never readable) and your game record. No email, no tracking.</p>
      </div>

      {(
        [
          ['password', 'Change my password', 'Your other devices will be signed out.'],
          ['code', 'Get a new recovery code', 'The old code stops working straight away.'],
          ['delete', 'Delete my account', 'Everything goes, including your level and unlocks. This cannot be undone.'],
        ] as const
      ).map(([id, label, note]) => (
        <div key={id} className="panel p-4">
          <button
            className="flex w-full items-center justify-between text-left"
            onClick={() => {
              setOpen(open === id ? null : id);
              setA('');
              setB('');
              setMsg('');
              setCode('');
            }}
          >
            <span className={`text-sm font-black uppercase ${id === 'delete' ? 'text-[#c01f2f]' : ''}`}>{label}</span>
            <span aria-hidden>{open === id ? '▴' : '▾'}</span>
          </button>
          <AnimatePresence>
            {open === id && (
              <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: 'auto', opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                <p className="mt-2 text-xs font-semibold text-slate">{note}</p>
                <input className="input mt-2 w-full" type="password" autoComplete="current-password" placeholder={id === 'password' ? 'Current password' : 'Your password'} value={a} onChange={(e) => setA(e.target.value)} />
                {id === 'password' && <input className="input mt-2 w-full" type="password" autoComplete="new-password" placeholder="New password" value={b} onChange={(e) => setB(e.target.value)} />}
                {code && <div className="mt-2 select-all border-[3px] border-black bg-[#ffd600] px-2 py-3 text-center font-mono font-black tracking-widest">{code}</div>}
                {msg && <p className="mt-2 text-xs font-bold">{msg}</p>}
                <button className={`mt-3 w-full justify-center ${id === 'delete' ? 'btn border-[3px] border-[#c01f2f] bg-[#ffe9e9] font-black uppercase text-[#8a1220]' : 'btn btn-outline'}`} disabled={busy || !a} onClick={() => void run(id)}>
                  {busy ? <Spinner /> : id === 'delete' ? 'Yes, delete everything' : 'Confirm'}
                </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}
    </div>
  );
}
