import { db, uid, type Goal, type GoalStep, type Habit, type Todo } from './db';
import { mutate } from './history';

/* ---------- Moods ---------- */

export const MOODS: { id: string; emoji: string; name: string; color: string }[] = [
  { id: 'great', emoji: '😄', name: 'Great', color: '#e8b94a' },
  { id: 'good', emoji: '🙂', name: 'Good', color: '#9dbf86' },
  { id: 'okay', emoji: '😐', name: 'Okay', color: '#a7c3d4' },
  { id: 'low', emoji: '😔', name: 'Low', color: '#b6a1c8' },
  { id: 'rough', emoji: '😣', name: 'Rough', color: '#d78c88' }
];
export const moodById = (id?: string) => MOODS.find((m) => m.id === id);

/** Tap the same mood again to clear it. */
export const setMood = (day: string, mood: string) =>
  mutate('Mood', async (tx) => {
    const cur = await tx.get<{ mood: string }>('moods', day);
    if (cur?.mood === mood) await tx.del('moods', day);
    else await tx.put('moods', { id: day, mood });
  });

/* ---------- Habits ---------- */

export const HABIT_COLORS = ['#c9a27e', '#9dbf86', '#8fb4cf', '#d4a0b0', '#b6a1c8', '#e3b766', '#8fbfb3', '#d78c88'];

export async function addHabit(name: string, emoji = '✨', color?: string) {
  const n = name.trim();
  if (!n) return;
  const all = await db.habits.toArray();
  const habit: Habit = {
    id: uid(),
    name: n,
    emoji,
    color: color ?? HABIT_COLORS[all.length % HABIT_COLORS.length],
    order: Math.max(Date.now(), all.reduce((m, h) => Math.max(m, h.order), 0) + 1),
    createdAt: Date.now()
  };
  await mutate('Add habit', (tx) => tx.put('habits', habit));
}

export const updateHabit = (id: string, patch: Partial<Habit>, coalesce?: string) =>
  mutate(
    'Edit habit',
    async (tx) => {
      const cur = await tx.get<Habit>('habits', id);
      if (cur) await tx.put('habits', { ...cur, ...patch });
    },
    { coalesce }
  );

export async function deleteHabit(id: string) {
  const ticks = await db.habitTicks.where('habitId').equals(id).primaryKeys();
  await mutate('Delete habit', async (tx) => {
    await tx.del('habits', id);
    for (const t of ticks) await tx.del('habitTicks', t);
  });
}

export async function moveHabit(id: string, dir: -1 | 1) {
  const list = (await db.habits.toArray()).filter((h) => !h.archived).sort((a, b) => a.order - b.order);
  const i = list.findIndex((h) => h.id === id);
  const j = i + dir;
  if (i < 0 || j < 0 || j >= list.length) return;
  await mutate('Reorder habits', async (tx) => {
    await tx.put('habits', { ...list[i], order: list[j].order });
    await tx.put('habits', { ...list[j], order: list[i].order });
  });
}

export const toggleHabit = (habitId: string, day: string) =>
  mutate('Tick habit', async (tx) => {
    const id = `${habitId}:${day}`;
    if (await tx.get('habitTicks', id)) await tx.del('habitTicks', id);
    else await tx.put('habitTicks', { id, habitId, day });
  });

/** Current run of ticked days ending today (or yesterday, if today isn't ticked yet). */
export function streak(days: Set<string>, today: Date, key: (d: Date) => string) {
  const d = new Date(today);
  if (!days.has(key(d))) d.setDate(d.getDate() - 1);
  let n = 0;
  while (days.has(key(d))) {
    n++;
    d.setDate(d.getDate() - 1);
  }
  return n;
}

/* ---------- Goals ---------- */

export const GOAL_EMOJI = ['🎯', '📚', '💪', '🧘', '✈️', '💰', '🎨', '🌱', '🏃', '🎹', '🍳', '💼', '❤️', '✍️', '🏠', '⭐'];

export async function addGoal(year: number, title: string) {
  const t = title.trim();
  if (!t) return;
  const all = await db.goals.where('year').equals(year).toArray();
  const goal: Goal = {
    id: uid(),
    year,
    title: t,
    emoji: GOAL_EMOJI[all.length % GOAL_EMOJI.length],
    color: HABIT_COLORS[(all.length + 2) % HABIT_COLORS.length],
    mode: 'steps',
    target: 12,
    count: 0,
    order: Math.max(Date.now(), all.reduce((m, g) => Math.max(m, g.order), 0) + 1),
    createdAt: Date.now()
  };
  await mutate('Add goal', (tx) => tx.put('goals', goal));
  return goal.id;
}

export const updateGoal = (id: string, patch: Partial<Goal>, label = 'Edit goal', coalesce?: string) =>
  mutate(
    label,
    async (tx) => {
      const cur = await tx.get<Goal>('goals', id);
      if (cur) await tx.put('goals', { ...cur, ...patch });
    },
    { coalesce }
  );

export const checkIn = (id: string, delta: 1 | -1) =>
  mutate('Goal check-in', async (tx) => {
    const g = await tx.get<Goal>('goals', id);
    if (g) await tx.put('goals', { ...g, count: Math.max(0, g.count + delta) });
  });

export async function deleteGoal(id: string) {
  const steps = await db.goalSteps.where('goalId').equals(id).primaryKeys();
  const todos = await db.todos.where('goalId').equals(id).toArray();
  await mutate('Delete goal', async (tx) => {
    await tx.del('goals', id);
    for (const s of steps) await tx.del('goalSteps', s);
    for (const t of todos) await tx.put('todos', { ...t, goalId: undefined });
  });
}

export async function addStep(goalId: string, text: string, month?: string) {
  const t = text.trim();
  if (!t) return;
  const all = await db.goalSteps.where('goalId').equals(goalId).toArray();
  const step: GoalStep = { id: uid(), goalId, text: t, month, done: false, order: Math.max(Date.now(), all.reduce((m, s) => Math.max(m, s.order), 0) + 1) };
  await mutate('Add step', (tx) => tx.put('goalSteps', step));
}

export const updateStep = (id: string, patch: Partial<GoalStep>, label = 'Edit step', coalesce?: string) =>
  mutate(
    label,
    async (tx) => {
      const cur = await tx.get<GoalStep>('goalSteps', id);
      if (cur) await tx.put('goalSteps', { ...cur, ...patch });
    },
    { coalesce }
  );

export const toggleStep = (id: string) =>
  mutate('Check step', async (tx) => {
    const s = await tx.get<GoalStep>('goalSteps', id);
    if (s) await tx.put('goalSteps', { ...s, done: !s.done });
  });

export const deleteStep = (id: string) => mutate('Delete step', (tx) => tx.del('goalSteps', id));

export const linkTodo = (todoId: string, goalId: string | undefined) =>
  mutate(goalId ? 'Link to goal' : 'Unlink goal', async (tx) => {
    const t = await tx.get<Todo>('todos', todoId);
    if (t) await tx.put('todos', { ...t, goalId });
  });

/** Progress from 0 to 1, plus a short label like "3 / 8". */
export function goalProgress(goal: Goal, steps: GoalStep[], todos: Todo[]) {
  if (goal.mode === 'count') {
    const target = Math.max(1, goal.target);
    return { value: Math.min(1, goal.count / target), label: `${goal.count} / ${target}` };
  }
  const total = steps.length + todos.length;
  const done = steps.filter((s) => s.done).length + todos.filter((t) => t.done).length;
  return { value: total ? done / total : 0, label: total ? `${done} / ${total}` : 'No steps yet' };
}
