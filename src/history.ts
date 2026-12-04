import { useSyncExternalStore } from 'react';
import { db, TABLES, type TableName } from './db';

/**
 * Undo/redo for every change. Each mutation records each row's value before and after,
 * so undo writes the "before" values back and redo writes the "after" values.
 * Typing into the same field within a couple of seconds is merged into one step.
 */

interface Change {
  table: TableName;
  id: string;
  before?: unknown;
  after?: unknown;
}

interface Entry {
  label: string;
  changes: Change[];
  coalesce?: string;
  time: number;
}

export interface Tx {
  get<T = any>(table: TableName, id: string): Promise<T | undefined>;
  put<T extends { id: string }>(table: TableName, row: T): Promise<void>;
  del(table: TableName, id: string): Promise<void>;
}

const undoStack: Entry[] = [];
const redoStack: Entry[] = [];
const MAX = 300;
const MERGE_MS = 2000;

let snapshot = { canUndo: false, canRedo: false, undoLabel: '', redoLabel: '' };
const listeners = new Set<() => void>();

function emit() {
  snapshot = {
    canUndo: undoStack.length > 0,
    canRedo: redoStack.length > 0,
    undoLabel: undoStack[undoStack.length - 1]?.label ?? '',
    redoLabel: redoStack[redoStack.length - 1]?.label ?? ''
  };
  listeners.forEach((l) => l());
}

const tables = () => TABLES.map((t) => db.table(t));
const clone = <T,>(v: T): T => (v === undefined ? v : structuredClone(v));

export async function mutate(
  label: string,
  fn: (tx: Tx) => Promise<unknown> | unknown,
  opts: { coalesce?: string; record?: boolean } = {}
): Promise<void> {
  const changes = new Map<string, Change>();

  await db.transaction('rw', tables(), async () => {
    const track = async (table: TableName, id: string) => {
      const k = `${table}|${id}`;
      if (!changes.has(k)) changes.set(k, { table, id, before: clone(await db.table(table).get(id)) });
      return changes.get(k)!;
    };
    const tx: Tx = {
      get: (table, id) => db.table(table).get(id),
      put: async (table, row) => {
        const c = await track(table, row.id);
        await db.table(table).put(row);
        c.after = clone(row);
      },
      del: async (table, id) => {
        const c = await track(table, id);
        await db.table(table).delete(id);
        c.after = undefined;
      }
    };
    await fn(tx);
  });

  if (opts.record === false || changes.size === 0) return;

  const entry: Entry = { label, changes: [...changes.values()], coalesce: opts.coalesce, time: Date.now() };
  const top = undoStack[undoStack.length - 1];
  if (opts.coalesce && top && top.coalesce === opts.coalesce && entry.time - top.time < MERGE_MS && redoStack.length === 0) {
    for (const c of entry.changes) {
      const existing = top.changes.find((x) => x.table === c.table && x.id === c.id);
      if (existing) existing.after = c.after;
      else top.changes.push(c);
    }
    top.time = entry.time;
  } else {
    undoStack.push(entry);
    if (undoStack.length > MAX) undoStack.shift();
  }
  redoStack.length = 0;
  emit();
}

async function apply(entry: Entry, dir: 'before' | 'after') {
  const list = dir === 'before' ? [...entry.changes].reverse() : entry.changes;
  await db.transaction('rw', tables(), async () => {
    for (const c of list) {
      const v = c[dir];
      if (v === undefined) await db.table(c.table).delete(c.id);
      else await db.table(c.table).put(clone(v));
    }
  });
}

export async function undo() {
  const e = undoStack.pop();
  if (!e) return;
  await apply(e, 'before');
  redoStack.push(e);
  emit();
}

export async function redo() {
  const e = redoStack.pop();
  if (!e) return;
  await apply(e, 'after');
  undoStack.push(e);
  emit();
}

export function useHistory() {
  return useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => snapshot
  );
}
