import { addDays } from 'date-fns';
import { db, uid, type ListKind, type Note, type Recurrence, type Scope, type Settings, type Todo, type WeekStart } from './db';
import { mutate } from './history';
import { dayKey, parseKey, weekKeyOf, weekStartOf } from './dates';
import type { RepeatRule } from './recurrence';

/* ---------- To-dos ---------- */

async function nextOrder(scope: Scope, key: string, list: ListKind) {
  const items = await db.todos.where('[scope+key]').equals([scope, key]).toArray();
  return items.filter((t) => t.list === list).reduce((m, t) => Math.max(m, t.order), 0) + 1;
}

export async function addTodo(scope: Scope, key: string, list: ListKind, text: string) {
  const t = text.trim();
  if (!t) return;
  const todo: Todo = {
    id: uid(),
    scope,
    key,
    list,
    text: t,
    done: false,
    order: await nextOrder(scope, key, list),
    createdAt: Date.now()
  };
  await mutate('Add to-do', (tx) => tx.put('todos', todo));
}

export const toggleTodo = (id: string) =>
  mutate('Check off', async (tx) => {
    const cur = await tx.get<Todo>('todos', id);
    if (cur) await tx.put('todos', { ...cur, done: !cur.done });
  });

export const updateTodoText = (id: string, text: string) =>
  mutate(
    'Edit to-do',
    async (tx) => {
      const cur = await tx.get<Todo>('todos', id);
      if (cur && cur.text !== text) await tx.put('todos', { ...cur, text });
    },
    { coalesce: `todo:${id}` }
  );

export const deleteTodo = (id: string) => mutate('Delete to-do', (tx) => tx.del('todos', id));

export const reorderTodos = (ids: string[]) =>
  mutate('Reorder', async (tx) => {
    for (let i = 0; i < ids.length; i++) {
      const cur = await tx.get<Todo>('todos', ids[i]);
      if (cur && cur.order !== i + 1) await tx.put('todos', { ...cur, order: i + 1 });
    }
  });

export async function moveTodoToDay(id: string, newKey: string) {
  const order = await nextOrder('day', newKey, 'todo');
  await mutate('Move to-do', async (tx) => {
    const cur = await tx.get<Todo>('todos', id);
    if (cur) await tx.put('todos', { ...cur, scope: 'day', key: newKey, list: 'todo', order });
  });
}

/* ---------- Carry-over ---------- */

/** Unchecked to-dos from the week before `weekKey`: its day to-dos and its week list. */
export async function unfinishedBefore(weekKey: string, ws: WeekStart): Promise<Todo[]> {
  const prevStart = addDays(weekStartOf(parseKey(weekKey), ws), -7);
  const from = dayKey(prevStart);
  const to = dayKey(addDays(prevStart, 6));
  const days = await db.todos.where('[scope+key]').between(['day', from], ['day', to], true, true).toArray();
  const week = await db.todos.where('[scope+key]').equals(['week', weekKeyOf(prevStart, ws)]).toArray();
  return [...days.sort((a, b) => a.key.localeCompare(b.key) || a.order - b.order), ...week.sort((a, b) => a.order - b.order)].filter(
    (t) => !t.done
  );
}

export async function carryOver(ids: string[], weekKey: string) {
  let order = await nextOrder('week', weekKey, 'todo');
  await mutate('Carry over', async (tx) => {
    for (const id of ids) {
      const cur = await tx.get<Todo>('todos', id);
      if (!cur) continue;
      await tx.put('todos', { ...cur, scope: 'week', key: weekKey, list: 'todo', order: order++, carriedFrom: cur.key });
    }
  });
}

/* ---------- Repeating to-dos ---------- */

export const makeRepeating = (todoId: string, rule: RepeatRule) =>
  mutate('Make repeating', async (tx) => {
    await tx.del('todos', todoId);
    const rec: Recurrence = { id: uid(), ...rule, exceptions: {}, createdAt: Date.now() };
    await tx.put('recurrences', rec);
  });

export const updateRecurrence = (id: string, rule: RepeatRule) =>
  mutate('Edit repeat', async (tx) => {
    const cur = await tx.get<Recurrence>('recurrences', id);
    if (cur) await tx.put('recurrences', { ...cur, ...rule, endDate: rule.endDate });
  });

const patchOccurrence = (id: string, dk: string, label: string, fn: (o: Recurrence['exceptions'][string]) => Recurrence['exceptions'][string], coalesce?: string) =>
  mutate(
    label,
    async (tx) => {
      const cur = await tx.get<Recurrence>('recurrences', id);
      if (!cur) return;
      const exceptions = { ...cur.exceptions, [dk]: fn(cur.exceptions[dk] ?? {}) };
      await tx.put('recurrences', { ...cur, exceptions });
    },
    { coalesce }
  );

export const toggleOccurrence = (id: string, dk: string) =>
  patchOccurrence(id, dk, 'Check off', (o) => ({ ...o, done: !o.done }));

export const setOccurrenceText = (id: string, dk: string, text: string) =>
  patchOccurrence(id, dk, 'Edit to-do', (o) => ({ ...o, text }), `occ:${id}:${dk}`);

export const skipOccurrence = (id: string, dk: string) =>
  patchOccurrence(id, dk, 'Skip day', (o) => ({ ...o, skip: true }));

export const deleteRecurrence = (id: string) => mutate('Delete repeats', (tx) => tx.del('recurrences', id));

/* ---------- Notes ---------- */

export const setNote = (id: string, text: string) =>
  mutate(
    'Edit note',
    async (tx) => {
      const cur = await tx.get<Note>('notes', id);
      if ((cur?.text ?? '') === text) return;
      await tx.put('notes', { ...(cur ?? { id }), text });
    },
    { coalesce: `note:${id}` }
  );

export const setNoteFont = (id: string, font: string | undefined) =>
  mutate('Change font', async (tx) => {
    const cur = await tx.get<Note>('notes', id);
    await tx.put('notes', { ...(cur ?? { id, text: '' }), font });
  });

/* ---------- Settings & meta (not part of undo) ---------- */

export const updateSettings = (patch: Partial<Omit<Settings, 'id'>>) =>
  mutate(
    'Settings',
    async (tx) => {
      const cur = (await tx.get<Settings>('settings', 'settings')) ?? {};
      await tx.put('settings', { ...cur, ...patch, id: 'settings' });
    },
    { record: false }
  );

export const setMeta = (id: string, value: unknown) => mutate('Meta', (tx) => tx.put('meta', { id, value } as never), { record: false });
