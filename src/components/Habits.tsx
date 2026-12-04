import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format, isToday } from 'date-fns';
import { db, type Habit } from '../db';
import { dayKey } from '../dates';
import { HABIT_COLORS, addHabit, deleteHabit, moveHabit, streak, toggleHabit, updateHabit } from '../tracking';
import { AddRow, InlineText } from './Fields';
import { Sheet } from './Sheet';

const HABIT_EMOJI = ['💧', '🏃', '📖', '🧘', '🥗', '😴', '💊', '🚶', '🎹', '✍️', '🧹', '📵', '☀️', '🪴', '🦷', '✨'];

export function useHabits() {
  return useLiveQuery(async () => (await db.habits.orderBy('order').toArray()).filter((h) => !h.archived), []);
}

/** Ticks for a set of days, as a Set of `${habitId}:${dayKey}`. */
function useTicks(from: string, to: string) {
  return useLiveQuery(async () => new Set(await db.habitTicks.where('day').between(from, to, true, true).primaryKeys()), [from, to]);
}

/** Habits down the side, days across the top, a tick in each square. */
export function HabitGrid({ days, variant }: { days: Date[]; variant: 'month' | 'week' }) {
  const habits = useHabits();
  const keys = useMemo(() => days.map(dayKey), [days]);
  const ticks = useTicks(keys[0], keys[keys.length - 1]);
  const [editing, setEditing] = useState(false);

  // On narrow screens the month grid scrolls sideways: start with today in view.
  const scrollRef = useRef<HTMLDivElement>(null);
  const hasHabits = !!habits?.length;
  useEffect(() => {
    const el = scrollRef.current;
    const today = el?.querySelector<HTMLElement>('thead th.is-today');
    if (!el || !today || el.scrollWidth <= el.clientWidth) return;
    el.scrollLeft = today.offsetLeft - el.clientWidth / 2;
  }, [hasHabits, keys[0]]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!habits) return null;
  return (
    <div className={`habit-grid-wrap habit-${variant}`}>
      <div className="habit-head">
        <h3 className="label">Habits</h3>
        <button className="btn btn-link small" onClick={() => setEditing(true)}>
          {habits.length ? 'Edit' : '+ Add habits'}
        </button>
      </div>
      {habits.length === 0 ? (
        <p className="hint hand">Track water, workouts, reading… anything you want to do often.</p>
      ) : (
        <div className="habit-scroll no-swipe" ref={scrollRef}>
          <table className="habit-grid">
            <thead>
              <tr>
                <th />
                {days.map((d, i) => (
                  <th key={keys[i]} className={isToday(d) ? 'is-today' : ''} scope="col">
                    {variant === 'week' ? format(d, 'EEEEE') : format(d, 'd')}
                  </th>
                ))}
                <th className="habit-total" title="Days done">
                  ✓
                </th>
              </tr>
            </thead>
            <tbody>
              {habits.map((h) => {
                const done = keys.filter((k) => ticks?.has(`${h.id}:${k}`)).length;
                return (
                  <tr key={h.id}>
                    <th scope="row" className="habit-name" title={h.name}>
                      <span className="habit-emoji">{h.emoji}</span>
                      <span className="habit-label hand">{h.name}</span>
                    </th>
                    {days.map((d, i) => {
                      const on = !!ticks?.has(`${h.id}:${keys[i]}`);
                      return (
                        <td key={keys[i]}>
                          <button
                            className={`habit-cell ${on ? 'is-on' : ''} ${isToday(d) ? 'is-today' : ''}`}
                            style={{ ['--habit' as string]: h.color }}
                            aria-pressed={on}
                            aria-label={`${h.name}, ${format(d, 'EEE d MMM')}`}
                            onClick={() => toggleHabit(h.id, keys[i])}
                          />
                        </td>
                      );
                    })}
                    <td className="habit-total">{done}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {editing && <HabitsSheet onClose={() => setEditing(false)} />}
    </div>
  );
}

/** Today's habits as a checklist, for the day sheet. */
export function DayHabits({ day }: { day: string }) {
  const habits = useHabits();
  const ticks = useTicks(day, day);
  const [editing, setEditing] = useState(false);
  if (!habits) return null;
  return (
    <>
      <div className="habit-head">
        <h3 className="label">Habits</h3>
        <button className="btn btn-link small" onClick={() => setEditing(true)}>
          {habits.length ? 'Edit' : '+ Add habits'}
        </button>
      </div>
      <div className="day-habits">
        {habits.map((h) => {
          const on = !!ticks?.has(`${h.id}:${day}`);
          return (
            <button
              key={h.id}
              className={`day-habit ${on ? 'is-on' : ''}`}
              style={{ ['--habit' as string]: h.color }}
              aria-pressed={on}
              onClick={() => toggleHabit(h.id, day)}
            >
              <span>{h.emoji}</span> {h.name}
            </button>
          );
        })}
      </div>
      {editing && <HabitsSheet onClose={() => setEditing(false)} />}
    </>
  );
}

/** Add, rename, recolour, reorder and delete habits. */
export function HabitsSheet({ onClose }: { onClose: () => void }) {
  const habits = useHabits();
  const [emojiFor, setEmojiFor] = useState<Habit | null>(null);
  return (
    <Sheet title="Habits" onClose={onClose} size="sm">
      <div className="habit-edit-list">
        {habits?.map((h, i) => (
          <div key={h.id} className="habit-edit">
            <button className="habit-emoji-btn" onClick={() => setEmojiFor(h)} aria-label={`Change icon for ${h.name}`}>
              {h.emoji}
            </button>
            <InlineText className="hand" value={h.name} ariaLabel="Habit name" onChange={(v) => updateHabit(h.id, { name: v }, `habit:${h.id}`)} />
            <span className="habit-edit-tools">
              <button className="icon-btn tiny" disabled={i === 0} onClick={() => moveHabit(h.id, -1)} aria-label="Move up">
                ↑
              </button>
              <button className="icon-btn tiny" disabled={i === habits.length - 1} onClick={() => moveHabit(h.id, 1)} aria-label="Move down">
                ↓
              </button>
              <button className="icon-btn tiny danger" onClick={() => deleteHabit(h.id)} aria-label={`Delete ${h.name}`}>
                ✕
              </button>
            </span>
            <div className="habit-colors">
              {HABIT_COLORS.map((c) => (
                <button
                  key={c}
                  className={`swatch small ${h.color === c ? 'is-active' : ''}`}
                  style={{ background: c }}
                  aria-label={`Colour ${c}`}
                  onClick={() => updateHabit(h.id, { color: c })}
                />
              ))}
            </div>
          </div>
        ))}
      </div>
      <AddRow placeholder="Add a habit (e.g. Drink water)" onAdd={(t) => addHabit(t, HABIT_EMOJI[(habits?.length ?? 0) % HABIT_EMOJI.length])} />
      {emojiFor && (
        <Sheet title="Icon" onClose={() => setEmojiFor(null)} size="sm">
          <div className="emoji-choice">
            {HABIT_EMOJI.map((e) => (
              <button
                key={e}
                className={emojiFor.emoji === e ? 'is-active' : ''}
                onClick={() => {
                  updateHabit(emojiFor.id, { emoji: e });
                  setEmojiFor(null);
                }}
              >
                {e}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </Sheet>
  );
}

/** Per-habit totals and streaks for a year. */
export function HabitYear({ year }: { year: number }) {
  const habits = useHabits();
  const ticks = useLiveQuery(() => db.habitTicks.where('day').between(`${year}-01-01`, `${year}-12-31`, true, true).toArray(), [year]);
  const recent = useLiveQuery(() => db.habitTicks.toArray(), []);
  const [editing, setEditing] = useState(false);
  if (!habits) return null;
  return (
    <section className="year-section">
      <div className="habit-head">
        <h2 className="section-title">Habits</h2>
        <button className="btn btn-link small" onClick={() => setEditing(true)}>
          {habits.length ? 'Edit' : '+ Add habits'}
        </button>
      </div>
      {habits.length === 0 ? (
        <p className="hint hand">No habits yet. Add some, then tick them on the month or week page.</p>
      ) : (
        <div className="habit-stats">
          {habits.map((h) => {
            const n = ticks?.filter((t) => t.habitId === h.id).length ?? 0;
            const s = streak(new Set(recent?.filter((t) => t.habitId === h.id).map((t) => t.day)), new Date(), dayKey);
            return (
              <div key={h.id} className="habit-stat" style={{ ['--habit' as string]: h.color }}>
                <span className="habit-stat-emoji">{h.emoji}</span>
                <span className="habit-stat-name hand">{h.name}</span>
                <span className="habit-stat-num">
                  <b>{n}</b> days
                </span>
                <span className="habit-stat-streak">{s > 0 ? `🔥 ${s}-day streak` : 'No streak'}</span>
              </div>
            );
          })}
        </div>
      )}
      {editing && <HabitsSheet onClose={() => setEditing(false)} />}
    </section>
  );
}
