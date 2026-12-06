import { useState } from 'react';
import { motion } from 'framer-motion';
import { Icon, type IconName } from './icons';
import { TICKET_HELP, TRANSPORT_COLOR } from '../lib/format';

interface Slide {
  icon: IconName;
  title: string;
  body: React.ReactNode;
}

function Line({ t, text }: { t: 'taxi' | 'bus' | 'underground' | 'ferry'; text: string }) {
  return (
    <li className="flex items-center gap-3">
      <svg width="46" height="14" aria-hidden>
        <line x1="3" y1="7" x2="43" y2="7" stroke={TRANSPORT_COLOR[t]} strokeWidth={7} strokeLinecap={t === 'bus' ? 'butt' : 'round'} strokeDasharray={t === 'bus' ? '10 5' : t === 'ferry' ? '1 9' : undefined} />
      </svg>
      <span className="text-sm">{text}</span>
    </li>
  );
}

function slides(isX: boolean): Slide[] {
  const common: Slide[] = [
    {
      icon: 'map',
      title: 'The map is London',
      body: (
        <>
          <p>Each numbered circle is a station. You are the pin marked <b>YOU</b>. Drag to move the map, pinch or use the buttons to zoom. <b>Find me</b> brings you back.</p>
          <ul className="mt-3 space-y-2">
            <Line t="taxi" text="Yellow line: taxi" />
            <Line t="bus" text="Green dashed line: bus" />
            <Line t="underground" text="Blue line: underground" />
            <Line t="ferry" text="Cyan dots: ferry (Mr. X only)" />
          </ul>
        </>
      ),
    },
  ];
  const detective: Slide[] = [
    {
      icon: 'detective',
      title: 'Your goal: catch Mr. X',
      body: <p>Mr. X hides and only shows himself on certain rounds. Move onto his station to arrest him. Work together, he can slip away if you all chase the same spot.</p>,
    },
    {
      icon: 'ticket',
      title: 'Tickets are your fuel',
      body: (
        <ul className="space-y-2 text-sm">
          {(['taxi', 'bus', 'underground'] as const).map((t) => (
            <li key={t}>
              <b className="capitalize">{t}</b>: {TICKET_HELP[t].long}
            </li>
          ))}
          <li className="text-slate">Every move uses one ticket. You do not get them back, so spend them wisely.</li>
        </ul>
      ),
    },
    {
      icon: 'confirm',
      title: 'Moving takes three taps',
      body: (
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Tap a <b>glowing station</b>.</li>
          <li>Pick a <b>ticket</b> if there is a choice.</li>
          <li>Press <b>Confirm</b>. Nothing moves until you do.</li>
        </ol>
      ),
    },
  ];
  const mrx: Slide[] = [
    {
      icon: 'mrx',
      title: 'Your goal: stay hidden',
      body: <p>The detectives cannot see you. On reveal rounds they see the station you <b>just left</b>, never where you are now. Survive every round to win.</p>,
    },
    {
      icon: 'ticket',
      title: 'Tickets and secrets',
      body: (
        <ul className="space-y-2 text-sm">
          <li><b>Taxi, bus and underground</b> show the detectives how you travelled.</li>
          <li><b>Black ticket</b>: {TICKET_HELP.black.long}</li>
          <li><b>Double</b>: {TICKET_HELP.double.long}</li>
        </ul>
      ),
    },
    {
      icon: 'confirm',
      title: 'Moving takes three taps',
      body: (
        <ol className="list-decimal space-y-1.5 pl-5">
          <li>Tap a <b>glowing station</b>.</li>
          <li>Pick a <b>ticket</b>.</li>
          <li>Press <b>Confirm</b>. Nothing moves until you do.</li>
        </ol>
      ),
    },
  ];
  const plan: Slide = {
    icon: 'compass',
    title: 'Plan ahead any time',
    body: (
      <p>
        Press <b>Plan ahead</b> under the map, then tap <i>any</i> station to see every route out of it, even when it is not your turn. The <b>Key</b> button explains the symbols whenever you forget.
      </p>
    ),
  };
  return [...common, ...(isX ? mrx : detective), plan];
}

/** First-time walkthrough for newcomers. Reopen from the help button. */
export function Coach({ isX, onClose }: { isX: boolean; onClose: () => void }) {
  const list = slides(isX);
  const [i, setI] = useState(0);
  const s = list[i];
  return (
    <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[55] flex items-end justify-center bg-black/60 p-3 sm:items-center" role="dialog" aria-modal aria-label="How to play">
      <motion.div key={i} initial={{ y: 24, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="panel w-full max-w-md p-5">
        <div className="flex items-center gap-3">
          <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full border-2 border-brass bg-brass/15 text-brass-2">
            <Icon name={s.icon} size={26} />
          </span>
          <div>
            <div className="eyebrow">
              Step {i + 1} of {list.length}
            </div>
            <h2 className="display text-2xl leading-tight">{s.title}</h2>
          </div>
        </div>
        <div className="mt-3 text-[15px] leading-relaxed text-ivory">{s.body}</div>
        <div className="mt-4 flex items-center justify-between gap-2">
          <div className="flex gap-1.5" aria-hidden>
            {list.map((_, n) => (
              <span key={n} className={`h-2 rounded-full ${n === i ? 'w-6 bg-brass' : 'w-2 bg-ivory/25'}`} />
            ))}
          </div>
          <div className="flex gap-2">
            {i > 0 ? (
              <button className="btn btn-outline" onClick={() => setI(i - 1)}>
                Back
              </button>
            ) : (
              <button className="btn btn-outline" onClick={onClose}>
                Skip
              </button>
            )}
            {i < list.length - 1 ? (
              <button className="btn btn-primary" onClick={() => setI(i + 1)}>
                Next
              </button>
            ) : (
              <button className="btn btn-primary" onClick={onClose}>
                <Icon name="confirm" /> Got it
              </button>
            )}
          </div>
        </div>
      </motion.div>
    </motion.div>
  );
}
