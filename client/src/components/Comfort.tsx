import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Icon } from './icons';
import { usePref } from '../lib/prefs';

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

/** Look and comfort: theme, text size and the newcomer-friendly map, in one small popover. */
export function ComfortButton({ className = '', align = 'right' }: { className?: string; align?: 'left' | 'right' }) {
  const [open, setOpen] = useState(false);
  const [theme, setTheme] = usePref('sy.theme');
  const [size, setSize] = usePref('sy.size');
  const [easy, setEasy] = usePref('sy.easy');
  return (
    <div className={`relative ${className}`}>
      <button className="btn-icon !h-9 !w-9" aria-label="Look and comfort" aria-expanded={open} onClick={() => setOpen((o) => !o)} title="Look and comfort">
        <Icon name="settings" size={18} />
      </button>
      <AnimatePresence>
        {open && (
          <>
            <div className="fixed inset-0 z-40" onClick={() => setOpen(false)} />
            <motion.div initial={{ opacity: 0, y: -6, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -6 }} className={`panel absolute top-11 z-50 w-72 space-y-4 p-4 ${align === 'right' ? 'right-0' : 'left-0'}`}>
              <div>
                <div className="eyebrow mb-1.5">Look</div>
                <Seg
                  label="Look"
                  value={theme}
                  onChange={setTheme}
                  options={[
                    ['atlas', 'Night Atlas'],
                    ['brutal', 'Brutalist'],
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
                <div className="eyebrow mb-1.5">Map</div>
                <Seg
                  label="Map style"
                  value={easy}
                  onChange={setEasy}
                  options={[
                    ['on', 'Easy'],
                    ['off', 'Detailed'],
                  ]}
                />
                <p className="mt-1.5 text-xs text-slate">Easy: bigger station numbers, labelled buttons, calmer lines and names on every pin.</p>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </div>
  );
}
