import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, type IconName } from './icons';
import { usePref } from '../lib/prefs';
import { haptic, hapticsEnabled, hapticsSupported, setHapticsEnabled } from '../lib/haptics';
import { setSoundEnabled, soundEnabled } from '../lib/sound';

function Seg({ value, options, onChange, label }: { value: string; options: Array<[string, string]>; onChange: (v: string) => void; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid auto-cols-fr grid-flow-col gap-1.5">
      {options.map(([v, l]) => (
        <button key={v} role="radio" aria-checked={value === v} onClick={() => onChange(v)} className={`btn !min-h-[40px] !px-2 text-xs ${value === v ? 'btn-primary' : 'btn-outline'}`}>
          {l}
        </button>
      ))}
    </div>
  );
}

/** Just the two things a newcomer needs: sound on or off, vibration on or off. */
export function SoundAndVibration() {
  const [sound, setSound] = useState(soundEnabled());
  const [vib, setVib] = useState(hapticsEnabled());
  const card = (on: boolean, label: string, hint: string, icon: IconName, set: () => void) => (
    <button type="button" role="switch" aria-checked={on} onClick={set} className={`flex items-center gap-3 border border-line-dark rounded-lg px-3 py-3 text-left ${on ? 'bg-ivory text-night' : 'bg-night-3 text-ivory'}`}>
      <Icon name={icon} size={28} />
      <span className="flex-1">
        <span className="block text-lg font-bold leading-tight">{label}</span>
        <span className="block text-xs font-semibold">{hint}</span>
      </span>
      <span className="rounded-full border border-current/30 px-2.5 py-0.5 text-xs font-semibold">{on ? 'On' : 'Off'}</span>
    </button>
  );
  return (
    <div className="grid gap-2">
      {card(sound, 'Sound', 'Horns, ticks and fanfares', 'sound', () => {
        setSoundEnabled(!sound);
        setSound(!sound);
      })}
      {hapticsSupported() &&
        card(vib, 'Vibration', 'Buzz when it is your turn', 'phone', () => {
          setHapticsEnabled(!vib);
          setVib(!vib);
          if (!vib) haptic('success');
        })}
    </div>
  );
}

/** The few settings a phone needs: text size, contrast, sound and vibration. */
export function ComfortSettings() {
  const [size, setSize] = usePref('sy.size');
  const [contrast, setContrast] = usePref('sy.contrast');
  return (
    <div className="space-y-4">
      <div>
        <div className="eyebrow mb-1.5">Text size</div>
        <Seg
          label="Text size"
          value={size}
          onChange={setSize}
          options={[
            ['normal', 'Normal'],
            ['large', 'Large'],
            ['xlarge', 'Extra'],
          ]}
        />
      </div>
      <div>
        <div className="eyebrow mb-1.5">Contrast</div>
        <Seg
          label="Contrast"
          value={contrast}
          onChange={setContrast}
          options={[
            ['off', 'Normal'],
            ['on', 'High'],
          ]}
        />
      </div>
      <SoundAndVibration />
    </div>
  );
}

/** Comfort: text size and the newcomer-friendly map, in one small popover. */
export function ComfortButton({ className = '', align = 'right', onHelp }: { className?: string; align?: 'left' | 'right'; onHelp?: () => void }) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open]);
  return (
    <div className={`relative ${className}`}>
      <button className="btn-icon !h-9 !w-9" aria-label="Look and comfort" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="Look and comfort">
        <Icon name="settings" size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <button type="button" tabIndex={-1} aria-label="Close" className="fixed inset-0 z-40 cursor-default" onClick={() => setOpen(false)} />
            <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className={`panel absolute top-11 z-50 max-h-[80vh] w-72 space-y-4 overflow-y-auto p-4 ${align === 'right' ? 'right-0' : 'left-0'}`}>
              <ComfortSettings />
              {onHelp && (
                <button
                  className="btn btn-outline w-full"
                  onClick={() => {
                    setOpen(false);
                    onHelp();
                  }}
                >
                  How to play
                </button>
              )}
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
