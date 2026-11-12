import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../components/icons';
import { Logo, Spinner } from '../components/ui';
import { emitAck, useGame } from '../socket';

/** Creates a room and hands the browser to the TV screen. */
export default function Host() {
  const nav = useNavigate();
  const { setSession, connected, toast } = useGame();
  const [name, setName] = useState('Friday night chase');
  const [busy, setBusy] = useState(false);

  const create = async () => {
    if (busy) return;
    setBusy(true);
    const r = await emitAck('host:create', { roomName: name });
    setBusy(false);
    if (!r.ok) return toast('error', r.error);
    const code = String(r.code);
    setSession({ kind: 'host', code, hostToken: String(r.hostToken) });
    nav(`/tv/${code}`, { replace: true });
  };

  return (
    <div className="flex min-h-full items-center justify-center px-5">
      <div className="panel w-full max-w-md p-6">
        <Logo />
        <h1 className="display mt-4 text-2xl text-forest">Set up the television</h1>
        <p className="mt-1 text-sm text-slate">Open this page on the laptop connected to the TV. Players join from their phones by scanning a QR code.</p>
        <label className="eyebrow mt-5 block">Game name</label>
        <input className="input mt-2" value={name} onChange={(e) => setName(e.target.value)} maxLength={40} />
        <button className="btn btn-primary mt-5 w-full text-base" onClick={create} disabled={!connected || busy}>
          {busy ? <Spinner /> : <><Icon name="qr" /> Create room</>}
        </button>
        {!connected && <p className="mt-3 text-center text-xs text-bus">Connecting to the game server</p>}
      </div>
    </div>
  );
}
