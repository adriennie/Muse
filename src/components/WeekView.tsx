import { useLiveQuery } from 'dexie-react-hooks';
import { format, isSameMonth, isToday } from 'date-fns';
import { weekDays, dayKey, weekKeyOf, weekNumber } from '../dates';
import { unfinishedBefore } from '../actions';
import { useSettings } from '../settings';
import { MiniCalendar } from './MiniCalendar';
import { NoteField } from './Fields';
import { TodoList } from './TodoList';
import { BookIcon, CarryIcon } from './icons';
import { PhotoFill } from './DayPhoto';
import { MoodButton } from './Mood';
import { HabitGrid } from './Habits';
import { db, type Plan } from '../db';
import { useState } from 'react';
import { plansBetween } from '../plans';
import { PlanBar, PlanSheet } from './Plans';

export function WeekView({
  weekKey,
  onWeek,
  onOpenMonth,
  onCarry,
  onOpenJournal
}: {
  weekKey: string;
  onWeek: (wk: string) => void;
  onOpenMonth: (d: Date) => void;
  onCarry: (wk: string) => void;
  onOpenJournal: (wk: string) => void;
}) {
  const { weekStart: ws } = useSettings();
  const days = weekDays(weekKey, ws);
  const first = days[0];
  const last = days[6];
  const photos = useLiveQuery(() => db.dayPhotos.where('id').between(dayKey(first), dayKey(last), true, true).toArray(), [weekKey, ws]);

  const plans = useLiveQuery(() => plansBetween(dayKey(first), dayKey(last)), [weekKey, ws]);
  const [planOpen, setPlanOpen] = useState<Plan | null>(null);

  // Re-count whenever any to-do changes.
  const unfinished = useLiveQuery(async () => {
    await db.todos.count();
    return (await unfinishedBefore(weekKey, ws)).length;
  }, [weekKey, ws]);

  const range = isSameMonth(first, last)
    ? `${format(first, 'd')} – ${format(last, 'd MMMM yyyy')}`
    : `${format(first, 'd MMM')} – ${format(last, 'd MMM yyyy')}`;

  return (
    <div className="week-view">
      <header className="week-head">
        <div>
          <h1>Week {weekNumber(first, ws)}</h1>
          <div className="week-range">{range}</div>
        </div>
        <div className="week-head-actions">
          {!!unfinished && (
            <button className="btn carry-btn" onClick={() => onCarry(weekKey)}>
              <CarryIcon width={16} height={16} />
              {unfinished} unfinished from last week
            </button>
          )}
          <button className="btn" onClick={() => onOpenJournal(weekKey)}>
            <BookIcon width={16} height={16} />
            Journal page
          </button>
        </div>
      </header>

      <div className="week-layout">
        <div className="week-days">
          {days.map((d) => {
            const dk = dayKey(d);
            return (
              <section key={dk} className={`day-block ${isToday(d) ? 'is-today' : ''}`} aria-label={format(d, 'EEEE d MMMM')}>
                <div className="day-date">
                  <span className="day-num">{format(d, 'd')}</span>
                  <span className="day-dow">{format(d, 'EEE')}</span>
                  <MoodButton day={dk} />
                  {photos?.find((p) => p.id === dk) && <PhotoFill assetId={photos.find((p) => p.id === dk)!.assetId} className="day-thumb" />}
                </div>
                <div className="day-content">
                  {plans?.some((p) => p.start <= dk && p.end >= dk) && (
                    <div className="day-plans week-day-plans">
                      {plans
                        .filter((p) => p.start <= dk && p.end >= dk)
                        .map((p) => (
                          <PlanBar key={p.id} plan={p} onOpen={() => setPlanOpen(p)} />
                        ))}
                    </div>
                  )}
                  <TodoList scope="day" skey={dk} placeholder="Add" className="compact" />
                  <NoteField id={`day:${dk}:note`} placeholder="Note…" minRows={1} className="day-note" fontButton={false} />
                </div>
              </section>
            );
          })}
          <section className="week-goal-block card">
            <h3 className="label">Weekly goal</h3>
            <NoteField id={`week:${weekKey}:goal`} placeholder="This week I want to…" className="boxed" />
          </section>
        </div>

        <aside className="week-side">
          <div className="card">
            <HabitGrid days={days} variant="week" />
          </div>
          <details className="card" open>
            <summary className="label">Priorities</summary>
            <TodoList scope="week" skey={weekKey} list="priority" placeholder="Add a priority" />
          </details>
          <details className="card" open>
            <summary className="label">To-do</summary>
            <TodoList scope="week" skey={weekKey} placeholder="Add a to-do for this week" />
          </details>
          <div className="card">
            <MiniCalendar
              month={days[3]}
              highlightWeek={weekKey}
              onPickDay={(d) => onWeek(weekKeyOf(d, ws))}
              onPickMonth={() => onOpenMonth(days[3])}
            />
          </div>
        </aside>
      </div>
      {planOpen && <PlanSheet plan={planOpen} onClose={() => setPlanOpen(null)} />}
    </div>
  );
}
