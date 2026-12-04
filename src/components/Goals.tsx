import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format, setMonth } from 'date-fns';
import { db, type Goal, type GoalStep, type Todo } from '../db';
import { MONTHS_SHORT, parseKey } from '../dates';
import {
  GOAL_EMOJI,
  HABIT_COLORS,
  addGoal,
  addStep,
  checkIn,
  deleteGoal,
  deleteStep,
  goalProgress,
  linkTodo,
  toggleStep,
  updateGoal,
  updateStep
} from '../tracking';
import { toggleTodo } from '../actions';
import { AddRow, Check, InlineText } from './Fields';
import { ActionList, Sheet } from './Sheet';
import { MoreIcon } from './icons';

/** Everything a year's goals need, loaded together. */
function useGoalData(year: number) {
  return useLiveQuery(async () => {
    const goals = (await db.goals.where('year').equals(year).toArray()).sort((a, b) => a.order - b.order);
    const ids = goals.map((g) => g.id);
    const steps = ids.length ? await db.goalSteps.where('goalId').anyOf(ids).toArray() : [];
    const todos = ids.length ? await db.todos.where('goalId').anyOf(ids).toArray() : [];
    return { goals, steps: steps.sort((a, b) => a.order - b.order), todos };
  }, [year]);
}

export function ProgressBar({ value, color }: { value: number; color: string }) {
  return (
    <div className="progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(value * 100)}>
      <span style={{ width: `${value * 100}%`, background: color }} />
    </div>
  );
}

/** The year's goals (New Year resolutions). */
export function GoalsSection({ year }: { year: number }) {
  const data = useGoalData(year);
  if (!data) return null;
  const overall = data.goals.length
    ? data.goals.reduce((sum, g) => sum + goalProgress(g, data.steps.filter((s) => s.goalId === g.id), data.todos.filter((t) => t.goalId === g.id)).value, 0) / data.goals.length
    : 0;
  return (
    <section className="year-section">
      <div className="habit-head">
        <h2 className="section-title">{year} goals</h2>
        {data.goals.length > 0 && <span className="goal-overall">{Math.round(overall * 100)}% overall</span>}
      </div>
      <div className="goal-grid">
        {data.goals.map((g) => (
          <GoalCard
            key={g.id}
            goal={g}
            year={year}
            steps={data.steps.filter((s) => s.goalId === g.id)}
            todos={data.todos.filter((t) => t.goalId === g.id)}
          />
        ))}
        <div className="goal-card goal-new">
          <AddRow placeholder={data.goals.length ? 'Add another goal' : 'Add your first goal for the year'} onAdd={(t) => addGoal(year, t)} />
          {data.goals.length === 0 && <p className="hint hand">Break each goal into smaller steps for each month, or count check-ins (e.g. 24 books).</p>}
        </div>
      </div>
    </section>
  );
}

function GoalCard({ goal, year, steps, todos }: { goal: Goal; year: number; steps: GoalStep[]; todos: Todo[] }) {
  const p = goalProgress(goal, steps, todos);
  const [menu, setMenu] = useState(false);
  const [emoji, setEmoji] = useState(false);
  const [stepMonth, setStepMonth] = useState('');

  return (
    <article className="goal-card" style={{ ['--goal' as string]: goal.color }}>
      <header className="goal-head">
        <button className="goal-emoji" onClick={() => setEmoji(true)} aria-label="Change icon">
          {goal.emoji}
        </button>
        <InlineText className="goal-title" value={goal.title} ariaLabel="Goal" onChange={(v) => updateGoal(goal.id, { title: v }, 'Edit goal', `goal:${goal.id}`)} />
        <button className="icon-btn tiny" onClick={() => setMenu(true)} aria-label="Goal options">
          <MoreIcon width={16} height={16} />
        </button>
      </header>

      <div className="goal-progress">
        <ProgressBar value={p.value} color={goal.color} />
        <span className="goal-label">{p.label}</span>
      </div>

      {goal.mode === 'count' ? (
        <div className="goal-count">
          <button className="btn" onClick={() => checkIn(goal.id, -1)} disabled={goal.count === 0} aria-label="Remove a check-in">
            −
          </button>
          <span className="goal-count-num hand">
            {goal.count} <small>of</small>
          </span>
          <input
            className="goal-target"
            type="number"
            min={1}
            value={goal.target}
            aria-label="Target"
            onChange={(e) => updateGoal(goal.id, { target: Math.max(1, Number(e.target.value) || 1) }, 'Goal target', `target:${goal.id}`)}
          />
          <button className="btn btn-primary" onClick={() => checkIn(goal.id, 1)}>
            + Check in
          </button>
        </div>
      ) : (
        <>
          <div className="goal-steps">
            {steps.map((s) => (
              <div key={s.id} className={`todo ${s.done ? 'is-done' : ''}`}>
                <Check checked={s.done} onToggle={() => toggleStep(s.id)} label={`Check off ${s.text}`} variant="square" />
                <InlineText className="hand" value={s.text} ariaLabel="Edit step" onChange={(v) => updateStep(s.id, { text: v }, 'Edit step', `step:${s.id}`)} onEmpty={() => deleteStep(s.id)} />
                <select
                  className="step-month"
                  value={s.month ?? ''}
                  aria-label="Month"
                  onChange={(e) => updateStep(s.id, { month: e.target.value || undefined }, 'Step month')}
                >
                  <option value="">Any time</option>
                  {MONTHS_SHORT.map((m, i) => (
                    <option key={m} value={format(setMonth(new Date(year, 0, 1), i), 'yyyy-MM')}>
                      {m}
                    </option>
                  ))}
                </select>
              </div>
            ))}
            {todos.map((t) => (
              <div key={t.id} className={`todo is-linked ${t.done ? 'is-done' : ''}`}>
                <Check checked={t.done} onToggle={() => toggleTodo(t.id)} label={`Check off ${t.text}`} />
                <span className="inline-text hand">{t.text}</span>
                <span className="step-month linked-from">{linkedWhere(t)}</span>
              </div>
            ))}
          </div>
          <div className="goal-add">
            <AddRow placeholder="Add a step" onAdd={(t) => addStep(goal.id, t, stepMonth || undefined)} />
            <select className="step-month" value={stepMonth} onChange={(e) => setStepMonth(e.target.value)} aria-label="Month for new step">
              <option value="">Any time</option>
              {MONTHS_SHORT.map((m, i) => (
                <option key={m} value={format(setMonth(new Date(year, 0, 1), i), 'yyyy-MM')}>
                  {m}
                </option>
              ))}
            </select>
          </div>
        </>
      )}

      {menu && (
        <Sheet title={goal.title} onClose={() => setMenu(false)} size="sm">
          <h3 className="label">Track progress by</h3>
          <div className="segmented fx-seg">
            <button className={goal.mode === 'steps' ? 'is-active' : ''} onClick={() => updateGoal(goal.id, { mode: 'steps' }, 'Goal type')}>
              Steps & to-dos
            </button>
            <button className={goal.mode === 'count' ? 'is-active' : ''} onClick={() => updateGoal(goal.id, { mode: 'count' }, 'Goal type')}>
              Check-ins
            </button>
          </div>
          <h3 className="label">Colour</h3>
          <div className="swatch-row">
            {HABIT_COLORS.map((c) => (
              <button key={c} className={`swatch ${goal.color === c ? 'is-active' : ''}`} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => updateGoal(goal.id, { color: c }, 'Goal colour')} />
            ))}
          </div>
          <ActionList>
            <button
              className="action danger"
              onClick={() => {
                deleteGoal(goal.id);
                setMenu(false);
              }}
            >
              Delete goal
            </button>
          </ActionList>
          <p className="hint">Link a to-do to this goal from the to-do's ••• menu.</p>
        </Sheet>
      )}
      {emoji && (
        <Sheet title="Icon" onClose={() => setEmoji(false)} size="sm">
          <div className="emoji-choice">
            {GOAL_EMOJI.map((e) => (
              <button
                key={e}
                className={goal.emoji === e ? 'is-active' : ''}
                onClick={() => {
                  updateGoal(goal.id, { emoji: e }, 'Goal icon');
                  setEmoji(false);
                }}
              >
                {e}
              </button>
            ))}
          </div>
        </Sheet>
      )}
    </article>
  );
}

function linkedWhere(t: Todo) {
  if (t.scope === 'month') return format(parseKey(t.key), 'MMM');
  if (t.scope === 'week') return `Wk of ${format(parseKey(t.key), 'd MMM')}`;
  return format(parseKey(t.key), 'd MMM');
}

/** This month's goal steps, on the month page. */
export function MonthGoals({ month }: { month: string }) {
  const year = Number(month.slice(0, 4));
  const data = useGoalData(year);
  const steps = useLiveQuery(() => db.goalSteps.where('month').equals(month).toArray(), [month]);
  if (!data || !steps) return null;
  const goalOf = (id: string) => data.goals.find((g) => g.id === id);
  const counts = data.goals.filter((g) => g.mode === 'count');
  if (!steps.length && !counts.length) return null;
  return (
    <div className="month-goals">
      <h3 className="label">Goals this month</h3>
      {steps.map((s) => {
        const g = goalOf(s.goalId);
        return (
          <div key={s.id} className={`todo ${s.done ? 'is-done' : ''}`}>
            <Check checked={s.done} onToggle={() => toggleStep(s.id)} label={`Check off ${s.text}`} variant="square" />
            <span className="inline-text hand">{s.text}</span>
            {g && (
              <span className="goal-tag" style={{ ['--goal' as string]: g.color }} title={g.title}>
                {g.emoji}
              </span>
            )}
          </div>
        );
      })}
      {counts.map((g) => {
        const p = goalProgress(g, [], []);
        return (
          <div key={g.id} className="month-goal-count">
            <span>{g.emoji}</span>
            <span className="hand">{g.title}</span>
            <ProgressBar value={p.value} color={g.color} />
            <button className="btn small" onClick={() => checkIn(g.id, 1)} aria-label={`Check in for ${g.title}`}>
              +1
            </button>
          </div>
        );
      })}
    </div>
  );
}

/** Pick a goal for a to-do. */
export function LinkGoalSheet({ todo, onClose }: { todo: Todo; onClose: () => void }) {
  const year = Number(todo.key.slice(0, 4));
  const goals = useLiveQuery(async () => (await db.goals.where('year').equals(year).toArray()).sort((a, b) => a.order - b.order), [year]);
  return (
    <Sheet title="Link to goal" onClose={onClose} size="sm">
      {goals && goals.length === 0 && <p className="hint">No goals for {year} yet. Add them in the Year view.</p>}
      <ActionList>
        {goals?.map((g) => (
          <button
            key={g.id}
            className={`action ${todo.goalId === g.id ? 'is-active' : ''}`}
            onClick={() => {
              linkTodo(todo.id, todo.goalId === g.id ? undefined : g.id);
              onClose();
            }}
          >
            <span>{g.emoji}</span> {g.title} {todo.goalId === g.id && '✓'}
          </button>
        ))}
        {todo.goalId && (
          <button
            className="action danger"
            onClick={() => {
              linkTodo(todo.id, undefined);
              onClose();
            }}
          >
            Unlink
          </button>
        )}
      </ActionList>
    </Sheet>
  );
}

/** Small goal badge next to a linked to-do. */
export function GoalBadge({ goalId }: { goalId: string }) {
  const g = useLiveQuery(() => db.goals.get(goalId), [goalId]);
  if (!g) return null;
  return (
    <span className="goal-tag" style={{ ['--goal' as string]: g.color }} title={`Counts towards: ${g.title}`}>
      {g.emoji}
    </span>
  );
}
