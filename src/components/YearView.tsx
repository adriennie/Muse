import { useMemo } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format, getDaysInMonth, isFuture, isToday } from 'date-fns';
import { db } from '../db';
import { MONTHS_SHORT, dayKey } from '../dates';
import { MOODS, moodById } from '../tracking';
import { GoalsSection } from './Goals';
import { HabitYear } from './Habits';

export function YearView({ year, onOpenDay, onYear }: { year: number; onOpenDay: (dk: string) => void; onYear: (y: number) => void }) {
  return (
    <div className="year-view">
      <header className="year-head">
        <h1>{year}</h1>
        <div className="month-sub hand">goals · moods · habits</div>
        <div className="year-switch">
          <button className="btn btn-ghost" onClick={() => onYear(year - 1)}>
            ← {year - 1}
          </button>
          <button className="btn btn-ghost" onClick={() => onYear(year + 1)}>
            {year + 1} →
          </button>
        </div>
      </header>
      <GoalsSection year={year} />
      <YearInPixels year={year} onOpenDay={onOpenDay} />
      <HabitYear year={year} />
    </div>
  );
}

/** One square per day, coloured by mood: months across, days down. */
function YearInPixels({ year, onOpenDay }: { year: number; onOpenDay: (dk: string) => void }) {
  const moods = useLiveQuery(() => db.moods.where('id').between(`${year}-01-01`, `${year}-12-31`, true, true).toArray(), [year]);
  const byDay = useMemo(() => new Map((moods ?? []).map((m) => [m.id, m.mood])), [moods]);
  const counts = useMemo(() => {
    const c = new Map<string, number>();
    for (const m of moods ?? []) c.set(m.mood, (c.get(m.mood) ?? 0) + 1);
    return c;
  }, [moods]);
  const days = Array.from({ length: 31 }, (_, i) => i + 1);

  return (
    <section className="year-section">
      <div className="habit-head">
        <h2 className="section-title">Year in pixels</h2>
        <span className="goal-overall">{moods?.length ?? 0} days logged</span>
      </div>
      <div className="pixels-layout">
        <div className="pixels no-swipe" role="grid" aria-label={`Moods in ${year}`}>
          <span />
          {MONTHS_SHORT.map((m) => (
            <span key={m} className="pixel-month">
              {m[0]}
              <span className="pixel-month-rest">{m.slice(1)}</span>
            </span>
          ))}
          {days.map((d) => (
            <Row key={d} d={d} year={year} byDay={byDay} onOpenDay={onOpenDay} />
          ))}
        </div>
        <div className="pixel-legend">
          {MOODS.map((m) => (
            <div key={m.id} className="legend-row">
              <span className="pixel" style={{ background: m.color }} />
              <span>
                {m.emoji} {m.name}
              </span>
              <b>{counts.get(m.id) ?? 0}</b>
            </div>
          ))}
          <p className="hint">Tap a day to set its mood. You can also set it in any day or on the week page.</p>
        </div>
      </div>
    </section>
  );
}

function Row({ d, year, byDay, onOpenDay }: { d: number; year: number; byDay: Map<string, string>; onOpenDay: (dk: string) => void }) {
  return (
    <>
      <span className="pixel-day">{d}</span>
      {MONTHS_SHORT.map((_, mi) => {
        if (d > getDaysInMonth(new Date(year, mi, 1))) return <span key={mi} className="pixel is-none" />;
        const date = new Date(year, mi, d);
        const dk = dayKey(date);
        const m = moodById(byDay.get(dk));
        return (
          <button
            key={mi}
            className={`pixel ${m ? 'is-set' : ''} ${isToday(date) ? 'is-today' : ''} ${isFuture(date) ? 'is-future' : ''}`}
            style={m ? { background: m.color } : undefined}
            aria-label={`${format(date, 'd MMMM')}${m ? `: ${m.name}` : ''}`}
            title={`${format(date, 'EEE d MMM')}${m ? ` · ${m.name}` : ''}`}
            onClick={() => onOpenDay(dk)}
          />
        );
      })}
    </>
  );
}
