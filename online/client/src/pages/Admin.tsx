import { useEffect, useState } from 'react';

interface Stats {
  now: number;
  online: { connections: number; inRooms: number; rooms: number; playing: number; publicRooms: number };
  profiles: { total: number; active24h: number; active7d: number; newToday: number };
  games: { total: number; withFriends: number; today: number };
  flags?: { classicMap: boolean };
  totals: { rooms: number; visitors: number; peakOnline: number; peakAt: number; since: number };
  days: Record<string, { games: number; signups: number; rooms: number; peakOnline: number; visitors: number }>;
  server: { memoryMb: number; uptimeSec: number };
}

const KEY = 'sy.admin';

function Card({ label, value, hint }: { label: string; value: string | number; hint?: string }) {
  return (
    <div className="panel p-4">
      <div className="eyebrow">{label}</div>
      <div className="display mt-1 text-4xl text-brass-2">{value}</div>
      {hint && <div className="mt-1 text-xs text-slate">{hint}</div>}
    </div>
  );
}

function Bars({ days, field, title }: { days: Stats['days']; field: 'games' | 'signups' | 'peakOnline'; title: string }) {
  const keys = Object.keys(days).sort().slice(-14);
  const max = Math.max(1, ...keys.map((k) => days[k][field]));
  return (
    <div className="panel p-4">
      <div className="eyebrow">{title}</div>
      <div className="mt-3 flex h-28 items-end gap-1">
        {keys.length === 0 && <span className="text-sm text-slate">Nothing yet.</span>}
        {keys.map((k) => (
          <div key={k} className="flex flex-1 flex-col items-center justify-end" title={`${k}: ${days[k][field]}`}>
            <span className="mb-0.5 font-mono text-[10px] text-slate">{days[k][field]}</span>
            <div className="w-full rounded-t bg-brass" style={{ height: `${Math.max(4, (days[k][field] / max) * 84)}px` }} />
          </div>
        ))}
      </div>
      <div className="mt-1 flex justify-between font-mono text-[10px] text-slate">
        <span>{keys[0]?.slice(5)}</span>
        <span>{keys[keys.length - 1]?.slice(5)}</span>
      </div>
    </div>
  );
}

/** The owner's numbers. Needs the ADMIN_TOKEN set on the server; shows counts only, nothing about any person. */
export default function Admin() {
  const [token, setToken] = useState(() => sessionStorage.getItem(KEY) ?? '');
  const [typed, setTyped] = useState('');
  const [stats, setStats] = useState<Stats | null>(null);
  const [err, setErr] = useState('');

  useEffect(() => {
    if (!token) return;
    let stop = false;
    const load = async () => {
      try {
        const r = await fetch('/api/admin/stats', { headers: { 'x-admin-token': token }, cache: 'no-store' });
        if (r.status === 404) {
          setErr('That token was not accepted, or ADMIN_TOKEN is not set on the server.');
          sessionStorage.removeItem(KEY);
          setToken('');
          return;
        }
        if (!r.ok) throw new Error(String(r.status));
        if (!stop) {
          setStats((await r.json()) as Stats);
          setErr('');
        }
      } catch {
        if (!stop) setErr('Could not reach the server.');
      }
    };
    void load();
    const t = setInterval(load, 10_000);
    return () => {
      stop = true;
      clearInterval(t);
    };
  }, [token]);

  if (!token) {
    return (
      <div className="grid min-h-dvh place-items-center p-6">
        <form
          className="panel w-full max-w-sm p-5"
          onSubmit={(e) => {
            e.preventDefault();
            sessionStorage.setItem(KEY, typed.trim());
            setToken(typed.trim());
            setTyped('');
          }}
        >
          <div className="eyebrow">Owner only</div>
          <h1 className="display mt-1 text-3xl">Caughtya numbers</h1>
          <input className="input mt-4" type="password" autoComplete="off" placeholder="Admin token" value={typed} onChange={(e) => setTyped(e.target.value)} />
          {err && <p className="mt-2 text-sm text-[#ff8f84]">{err}</p>}
          <button className="btn btn-primary mt-4 w-full" disabled={typed.trim().length < 12}>Open</button>
        </form>
      </div>
    );
  }
  if (!stats) return <div className="grid min-h-dvh place-items-center text-slate">{err || 'Loading'}</div>;
  const cur = stats;
  const up = stats.server.uptimeSec;
  return (
    <div className="mx-auto max-w-4xl p-4 pb-12">
      <div className="flex items-center justify-between">
        <div>
          <div className="eyebrow">Owner only · updates every 10 seconds</div>
          <h1 className="display text-4xl">Caughtya numbers</h1>
        </div>
        <button className="btn btn-outline" onClick={() => { sessionStorage.removeItem(KEY); setToken(''); setStats(null); }}>Lock</button>
      </div>
      {err && <p className="mt-2 text-sm text-[#ff8f84]">{err}</p>}

      <h2 className="eyebrow mt-6">Switches</h2>
      <div className="panel mt-2 flex items-center justify-between gap-3 p-4">
        <div>
          <b>Classic map</b>
          <p className="text-sm text-slate">Off: everyone plays the illustrated map. Games already running keep theirs.</p>
        </div>
        <button
          className={`btn ${cur.flags?.classicMap ? 'btn-primary' : 'btn-outline'}`}
          aria-pressed={!!cur.flags?.classicMap}
          onClick={async () => {
            const next = !cur.flags?.classicMap;
            await fetch('/api/admin/flags', { method: 'POST', headers: { 'x-admin-token': token, 'content-type': 'application/json' }, body: JSON.stringify({ classicMap: next }) });
            setStats({ ...cur, flags: { classicMap: next } });
          }}
        >
          {cur.flags?.classicMap ? 'On' : 'Off'}
        </button>
      </div>

      <h2 className="eyebrow mt-6">Right now</h2>
      <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="Online" value={stats.online.connections} hint="open connections" />
        <Card label="In a room" value={stats.online.inRooms} hint="real people seated" />
        <Card label="Games running" value={stats.online.playing} hint={`${stats.online.rooms} rooms, ${stats.online.publicRooms} public`} />
        <Card label="Peak online" value={stats.totals.peakOnline} hint={stats.totals.peakAt ? new Date(stats.totals.peakAt).toLocaleString() : ''} />
      </div>

      <h2 className="eyebrow mt-6">Profiles</h2>
      <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="Profiles made" value={stats.profiles.total} />
        <Card label="New today" value={stats.profiles.newToday} />
        <Card label="Seen last 24h" value={stats.profiles.active24h} />
        <Card label="Seen last 7 days" value={stats.profiles.active7d} />
      </div>

      <h2 className="eyebrow mt-6">Games</h2>
      <div className="mt-2 grid grid-cols-2 gap-3 md:grid-cols-4">
        <Card label="Games played" value={stats.games.total} hint="finished, all time" />
        <Card label="With friends" value={stats.games.withFriends} hint="two or more real players" />
        <Card label="Today" value={stats.games.today} />
        <Card label="Rooms created" value={stats.totals.rooms} />
      </div>

      <div className="mt-6 grid gap-3 md:grid-cols-3">
        <Bars days={stats.days} field="games" title="Games per day" />
        <Bars days={stats.days} field="signups" title="New profiles per day" />
        <Bars days={stats.days} field="peakOnline" title="Busiest moment per day" />
      </div>
      <p className="mt-6 text-xs text-slate">
        Counting since {new Date(stats.totals.since).toLocaleDateString()} · {stats.totals.visitors} connections in total · server up {Math.floor(up / 3600)}h {Math.floor((up % 3600) / 60)}m · {stats.server.memoryMb} MB
      </p>
    </div>
  );
}
