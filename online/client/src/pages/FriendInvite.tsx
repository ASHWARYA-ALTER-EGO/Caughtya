import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { call, useAccount } from '../lib/account';

const NAME_RE = /^[A-Za-z0-9_]{3,16}$/;

/** A friend's invite link: /friend/<username>. Signed in, one tap sends the request; signed out, it waits until you are. */
export default function FriendInvite() {
  const { username = '' } = useParams();
  const nav = useNavigate();
  const { token, account } = useAccount();
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const valid = NAME_RE.test(username);
  const self = !!account && account.username.toLowerCase() === username.toLowerCase();

  const send = async () => {
    setBusy(true);
    const r = await call<{ state?: string }>('/api/friends/request', { username }, token);
    setBusy(false);
    if (!r.ok) return setMsg(r.error);
    setMsg(r.state === 'friends' ? 'You are now friends.' : r.state === 'already' ? 'You are already friends.' : 'Request sent. They will see it in their Friends tab.');
  };
  const later = () => {
    try {
      sessionStorage.setItem('sy.pendingFriend', username);
    } catch {
      /* storage blocked */
    }
    nav('/account');
  };

  return (
    <div className="pop pop-page host-page">
      <div className="pop-content mx-auto flex min-h-dvh w-full max-w-md flex-col px-4 pb-24 pt-5">
        <Link to="/" className="back-chip"><span aria-hidden>&#8249;</span> Home</Link>
        <h1 className="display mt-6 text-4xl text-white">{valid ? `${username} invited you` : 'Invite link not valid'}</h1>
        <p className="mt-2 text-[15px] leading-snug text-white/75">{valid ? 'Friends can chat in games and see each other in the Friends tab.' : 'That link does not look right. Ask your friend to share it again.'}</p>
        {valid && (
          <section className="hp-card mt-6">
            {self ? (
              <p className="text-[15px]">This is your own link. Send it to a friend.</p>
            ) : account ? (
              <button type="button" className="btn btn-primary w-full" disabled={busy || !!msg} onClick={send}>Add {username} as a friend</button>
            ) : (
              <>
                <p className="text-[15px] leading-snug">Sign in or make a player card, then the request goes out automatically.</p>
                <button type="button" className="btn btn-primary mt-3 w-full" onClick={later}>Sign in to add {username}</button>
              </>
            )}
            {msg && <p role="status" className="mt-3 text-sm font-bold">{msg}</p>}
          </section>
        )}
      </div>
    </div>
  );
}
