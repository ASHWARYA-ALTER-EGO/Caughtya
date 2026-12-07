import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon, type IconName } from './icons';
import { usePref } from '../lib/prefs';
import { haptic, hapticStrength, hapticsEnabled, hapticsHelp, hapticsSupported, setHapticStrength, setHapticsEnabled, type Strength } from '../lib/haptics';
import { playTransport, setSoundEnabled, setSoundMix, soundEnabled, soundMix, type SoundMix } from '../lib/sound';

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
  const [strength, setStrength] = useState<Strength>(hapticStrength());
  const [mix, setMix] = useState<SoundMix>(soundMix());
  const card = (on: boolean, label: string, hint: string, icon: IconName, set: () => void) => (
    <button type="button" role="switch" aria-checked={on} onClick={set} className={`flex items-center gap-3 border-[3px] border-[#11100f] px-3 py-3 text-left text-[#11100f] ${on ? 'bg-[#ffe500] shadow-[4px_4px_0_#11100f]' : 'bg-[#fffaf0]'}`}>
      <Icon name={icon} size={28} />
      <span className="flex-1">
        <span className="block text-lg font-black uppercase leading-tight">{label}</span>
        <span className="block text-xs font-semibold">{hint}</span>
      </span>
      <span className="border-2 border-[#11100f] bg-[#fffaf0] px-2 py-0.5 text-sm font-black text-[#11100f]">{on ? 'ON' : 'OFF'}</span>
    </button>
  );
  return (
    <div className="grid gap-2">
      {card(sound, 'Sound', 'Horns, ticks and fanfares', 'sound', () => {
        setSoundEnabled(!sound);
        setSound(!sound);
      })}
      {sound && (
        <div>
          <div className="eyebrow mb-1.5">Vehicle sounds</div>
          <Seg
            label="Vehicle sounds"
            value={mix}
            onChange={(v) => {
              setSoundMix(v as SoundMix);
              setMix(v as SoundMix);
              if (v !== 'off') playTransport('taxi', true);
            }}
            options={[
              ['full', 'Full'],
              ['calm', 'Calm'],
              ['off', 'Off'],
            ]}
          />
        </div>
      )}
      {hapticsSupported() &&
        card(vib, 'Vibration', 'Buzz when it is your turn', 'phone', () => {
          setHapticsEnabled(!vib);
          setVib(!vib);
          if (!vib) haptic('success');
        })}
      {hapticsSupported() && vib && (
        <div className="grid gap-2">
          <Seg
            label="Vibration strength"
            value={strength}
            onChange={(v) => {
              setHapticStrength(v as Strength);
              setStrength(v as Strength);
              haptic('turn');
            }}
            options={[
              ['gentle', 'Gentle'],
              ['normal', 'Normal'],
              ['strong', 'Strong'],
            ]}
          />
          <button type="button" className="btn btn-outline !min-h-[44px] text-sm" onClick={() => haptic('turn')}>
            Test vibration
          </button>
        </div>
      )}
      {hapticsHelp() && <p className="text-xs font-semibold opacity-80">{hapticsHelp()}</p>}
    </div>
  );
}

/** The few settings a phone needs: look, text size, sound and vibration. */
export function ComfortSettings() {
  const [theme, setTheme] = usePref('sy.theme');
  const [size, setSize] = usePref('sy.size');
  const [contrast, setContrast] = usePref('sy.contrast');
  return (
    <div className="space-y-4">
      <div>
        <div className="eyebrow mb-1.5">Look</div>
        <Seg
          label="Look"
          value={theme}
          onChange={setTheme}
          options={[
            ['brutal', 'Brutalist'],
            ['london', 'London'],
          ]}
        />
      </div>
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
      <RouteGlow />
      <SoundAndVibration />
    </div>
  );
}

/** Glowing coloured route lines over the map. Off by default. */
export function RouteGlow() {
  const [v, set] = usePref('sy.routes');
  const on = v === 'on';
  return (
    <div>
      <div className="eyebrow mb-1.5">Glowing route lines</div>
      <Seg
        label="Glowing route lines"
        value={on ? 'on' : 'off'}
        onChange={set}
        options={[
          ['off', 'Off'],
          ['on', 'On'],
        ]}
      />
    </div>
  );
}

/** Look and comfort: theme, text size and the newcomer-friendly map, in one small popover. */
export function ComfortButton({ className = '', align = 'right', onHelp }: { className?: string; align?: 'left' | 'right'; onHelp?: () => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className={`relative ${className}`}>
      <button className="btn-icon !h-9 !w-9" aria-label="Look and comfort" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="Look and comfort">
        <Icon name="settings" size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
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
