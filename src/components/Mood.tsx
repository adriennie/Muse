import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { db } from '../db';
import { MOODS, moodById, setMood } from '../tracking';

/** A row of five moods; tap one to set it, tap it again to clear. */
export function MoodPicker({ day, compact = false, onPicked }: { day: string; compact?: boolean; onPicked?: () => void }) {
  const mood = useLiveQuery(() => db.moods.get(day), [day]);
  return (
    <div className={`mood-picker ${compact ? 'is-compact' : ''}`} role="radiogroup" aria-label="Mood">
      {MOODS.map((m) => (
        <button
          key={m.id}
          role="radio"
          aria-checked={mood?.mood === m.id}
          aria-label={m.name}
          title={m.name}
          className={`mood-btn ${mood?.mood === m.id ? 'is-active' : ''} ${mood && mood.mood !== m.id ? 'is-dim' : ''}`}
          style={{ ['--mood' as string]: m.color }}
          onClick={(e) => {
            e.stopPropagation();
            setMood(day, m.id);
            onPicked?.();
          }}
        >
          <span>{m.emoji}</span>
          {!compact && <small>{m.name}</small>}
        </button>
      ))}
    </div>
  );
}

/** One emoji button that opens the five moods in a small popover (for tight spaces like week day rows). */
export function MoodButton({ day }: { day: string }) {
  const mood = useLiveQuery(() => db.moods.get(day), [day]);
  const [open, setOpen] = useState(false);
  const m = moodById(mood?.mood);
  return (
    <span className="mood-pop-wrap">
      <button
        className={`mood-chip ${m ? 'is-set' : ''}`}
        style={m ? { ['--mood' as string]: m.color } : undefined}
        onClick={() => setOpen((o) => !o)}
        aria-label={m ? `Mood: ${m.name}. Change mood` : 'Set mood'}
        aria-expanded={open}
        title={m ? m.name : 'Mood'}
      >
        {m ? m.emoji : '☺︎'}
      </button>
      {open && (
        <>
          <span className="mood-pop-scrim" onClick={() => setOpen(false)} />
          <span className="mood-pop">
            <MoodPicker day={day} compact onPicked={() => setOpen(false)} />
          </span>
        </>
      )}
    </span>
  );
}
