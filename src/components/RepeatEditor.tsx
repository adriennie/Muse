import { useState } from 'react';
import type { Freq } from '../db';
import { describeRule, ordinal, type RepeatRule } from '../recurrence';
import { parseKey } from '../dates';
import { format } from 'date-fns';
import { Sheet } from './Sheet';

const DAYS = [
  { n: 1, s: 'M' },
  { n: 2, s: 'T' },
  { n: 3, s: 'W' },
  { n: 4, s: 'T' },
  { n: 5, s: 'F' },
  { n: 6, s: 'S' },
  { n: 0, s: 'S' }
];
const DAY_FULL = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export function RepeatEditor({
  initial,
  title,
  onSave,
  onClose,
  onDelete
}: {
  initial: RepeatRule;
  title: string;
  onSave: (rule: RepeatRule) => void;
  onClose: () => void;
  onDelete?: () => void;
}) {
  const [rule, setRule] = useState<RepeatRule>({
    ...initial,
    weekdays: initial.weekdays.length ? initial.weekdays : [parseKey(initial.startDate).getDay()]
  });
  const [hasEnd, setHasEnd] = useState(!!initial.endDate);
  const start = parseKey(rule.startDate);

  const set = (patch: Partial<RepeatRule>) => setRule((r) => ({ ...r, ...patch }));
  const toggleDay = (n: number) =>
    set({ weekdays: rule.weekdays.includes(n) ? rule.weekdays.filter((d) => d !== n) : [...rule.weekdays, n] });

  const final: RepeatRule = {
    ...rule,
    text: rule.text.trim() || initial.text,
    weekdays: rule.freq === 'weekly' && rule.weekdays.length === 0 ? [start.getDay()] : rule.weekdays,
    endDate: hasEnd ? rule.endDate || rule.startDate : undefined
  };

  const options: { f: Freq; label: string }[] = [
    { f: 'daily', label: 'Every day' },
    { f: 'weekly', label: 'Weekly on…' },
    { f: 'monthly', label: `Monthly on the ${ordinal(start.getDate())}` },
    { f: 'yearly', label: `Yearly on ${format(start, 'd MMM')}` }
  ];

  return (
    <Sheet
      title={title}
      onClose={onClose}
      size="sm"
      footer={
        <>
          {onDelete && (
            <button className="btn btn-danger-text" onClick={onDelete}>
              Delete all repeats
            </button>
          )}
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" onClick={() => onSave(final)}>
            Save
          </button>
        </>
      }
    >
      <label className="field">
        <span className="label">To-do</span>
        <input className="input hand" value={rule.text} onChange={(e) => set({ text: e.target.value })} />
      </label>

      <div className="field">
        <span className="label">Repeat</span>
        <div className="radio-list">
          {options.map((o) => (
            <label key={o.f} className={`radio ${rule.freq === o.f ? 'is-active' : ''}`}>
              <input type="radio" name="freq" checked={rule.freq === o.f} onChange={() => set({ freq: o.f })} />
              {o.label}
            </label>
          ))}
        </div>
        {rule.freq === 'weekly' && (
          <div className="day-toggles" role="group" aria-label="Days of the week">
            {DAYS.map((d) => (
              <button
                key={d.n}
                type="button"
                className={`day-toggle ${rule.weekdays.includes(d.n) ? 'is-on' : ''}`}
                aria-pressed={rule.weekdays.includes(d.n)}
                aria-label={DAY_FULL[d.n]}
                onClick={() => toggleDay(d.n)}
              >
                {d.s}
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="field-row">
        <label className="field">
          <span className="label">Starts</span>
          <input className="input" type="date" value={rule.startDate} onChange={(e) => e.target.value && set({ startDate: e.target.value })} />
        </label>
        <label className="field">
          <span className="label">
            <input type="checkbox" checked={hasEnd} onChange={(e) => setHasEnd(e.target.checked)} /> Ends
          </span>
          <input
            className="input"
            type="date"
            disabled={!hasEnd}
            min={rule.startDate}
            value={rule.endDate ?? rule.startDate}
            onChange={(e) => set({ endDate: e.target.value })}
          />
        </label>
      </div>

      <p className="hint">{describeRule(final)}</p>
    </Sheet>
  );
}
