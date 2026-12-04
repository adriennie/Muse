import Dexie, { type Table } from 'dexie';

export type Scope = 'day' | 'week' | 'month';
export type ListKind = 'todo' | 'priority';
export type WeekStart = 0 | 1;
export type Freq = 'daily' | 'weekly' | 'monthly' | 'yearly';

/**
 * A to-do item.
 * key: 'yyyy-MM-dd' for a day, the Monday 'yyyy-MM-dd' for a week, 'yyyy-MM' for a month.
 */
export interface Todo {
  id: string;
  scope: Scope;
  key: string;
  list: ListKind;
  text: string;
  done: boolean;
  order: number;
  createdAt: number;
  carriedFrom?: string;
  /** A goal this to-do counts towards. */
  goalId?: string;
}

export interface OccurrenceOverride {
  done?: boolean;
  skip?: boolean;
  text?: string;
}

/** A repeating to-do. Each day it occurs on is an "occurrence". */
export interface Recurrence {
  id: string;
  text: string;
  freq: Freq;
  /** 0 = Sunday … 6 = Saturday. Used when freq is 'weekly'. */
  weekdays: number[];
  startDate: string;
  endDate?: string;
  exceptions: Record<string, OccurrenceOverride>;
  createdAt: number;
}

/** Free text: id is `${scope}:${key}:${field}`, e.g. 'month:2026-12:focus'. */
export interface Note {
  id: string;
  text: string;
  font?: string;
}

export interface Settings {
  id: 'settings';
  weekStart: WeekStart;
  headingFont: string;
  handFont: string;
  uiFont: string;
  theme: string;
  /** Shape for week pages that haven't been started yet. */
  journalShape?: PageShape;
}

export interface Meta {
  id: string;
  value: unknown;
}

/* ---------- Tracking (phase 3) ---------- */

export interface Habit {
  id: string;
  name: string;
  emoji: string;
  color: string;
  order: number;
  createdAt: number;
  archived?: boolean;
}

/** A ticked habit on a day; id is `${habitId}:${dayKey}`. */
export interface HabitTick {
  id: string;
  habitId: string;
  day: string;
}

/** Mood for a day; id is the day key. */
export interface Mood {
  id: string;
  mood: string;
}

/**
 * A goal for a year. 'steps' goals fill from their steps and linked to-dos;
 * 'count' goals fill from check-ins towards a target (e.g. read 24 books).
 */
export interface Goal {
  id: string;
  year: number;
  title: string;
  emoji: string;
  color: string;
  mode: 'steps' | 'count';
  target: number;
  count: number;
  order: number;
  createdAt: number;
}

/** A smaller goal under a yearly goal, optionally planned for a month ('yyyy-MM'). */
export interface GoalStep {
  id: string;
  goalId: string;
  text: string;
  month?: string;
  done: boolean;
  order: number;
}

/* ---------- Journal (phase 2) ---------- */

export type PageBackground = 'grid' | 'dots' | 'lined' | 'plain';

/**
 * A journal page. Week pages have id `week:<Monday key>` and are created the first time
 * something is put on them. Free pages sit after the week page `anchorWeek`, in `order`.
 */
export interface Page {
  id: string;
  kind: 'week' | 'free';
  weekKey?: string;
  anchorWeek?: string;
  order: number;
  title?: string;
  background: PageBackground;
  /** Tall (the default) or wide. */
  orientation?: PageShape;
  createdAt: number;
}

export type PageShape = 'portrait' | 'landscape';

export type ItemType = 'text' | 'image' | 'sticker' | 'emoji' | 'tape';
export type TextBg = 'none' | 'card' | 'sticky' | 'blush' | 'sage' | 'label';
export type ImageFrame = 'none' | 'polaroid' | 'rounded';

/** Something placed on a page. Positions and sizes are in page units (the page is 1000 × 1400). */
export interface CanvasItem {
  id: string;
  pageId: string;
  type: ItemType;
  x: number;
  y: number;
  w: number;
  h: number;
  rot: number;
  z: number;
  text?: string;
  font?: string;
  size?: number;
  color?: string;
  bg?: TextBg;
  align?: 'left' | 'center';
  assetId?: string;
  tape?: string;
  frame?: ImageFrame;
  fx?: ItemFx;
  createdAt: number;
}

/** Visual effects on a journal item (see effects.ts). */
export interface ItemFx {
  filter?: string;
  edge?: string;
  shadow?: string;
  text?: string;
  opacity?: number;
}

/** An image file stored on the device. */
export interface Asset {
  id: string;
  blob: Blob;
  mime: string;
  w: number;
  h: number;
  createdAt: number;
}

export interface Sticker {
  id: string;
  assetId: string;
  createdAt: number;
}

/** Photo of the day; id is the day key 'yyyy-MM-dd'. */
export interface DayPhoto {
  id: string;
  assetId: string;
}

/** A plan that can stretch over several days, drawn as a bar across the month. start/end are day keys, inclusive. */
export interface Plan {
  id: string;
  title: string;
  start: string;
  end: string;
  style: string;
  color: string;
  createdAt: number;
}

class MuseDB extends Dexie {
  todos!: Table<Todo, string>;
  recurrences!: Table<Recurrence, string>;
  notes!: Table<Note, string>;
  settings!: Table<Settings, string>;
  meta!: Table<Meta, string>;
  pages!: Table<Page, string>;
  items!: Table<CanvasItem, string>;
  assets!: Table<Asset, string>;
  stickers!: Table<Sticker, string>;
  dayPhotos!: Table<DayPhoto, string>;
  habits!: Table<Habit, string>;
  habitTicks!: Table<HabitTick, string>;
  moods!: Table<Mood, string>;
  goals!: Table<Goal, string>;
  goalSteps!: Table<GoalStep, string>;
  plans!: Table<Plan, string>;

  constructor() {
    super('muse');
    this.version(1).stores({
      todos: 'id, [scope+key], scope',
      recurrences: 'id',
      notes: 'id',
      settings: 'id',
      meta: 'id'
    });
    this.version(2).stores({
      pages: 'id, anchorWeek, kind',
      items: 'id, pageId',
      assets: 'id',
      stickers: 'id, createdAt',
      dayPhotos: 'id'
    });
    this.version(3).stores({
      todos: 'id, [scope+key], scope, goalId',
      habits: 'id, order',
      habitTicks: 'id, habitId, day',
      moods: 'id',
      goals: 'id, year',
      goalSteps: 'id, goalId, month'
    });
    this.version(4).stores({ plans: 'id, start, end' });
  }
}

export const db = new MuseDB();

/** Tables that edits (and undo) can touch. Image files are stored separately and never undone. */
export const TABLES = ['todos', 'recurrences', 'notes', 'settings', 'meta', 'pages', 'items', 'stickers', 'dayPhotos', 'habits', 'habitTicks', 'moods', 'goals', 'goalSteps', 'plans'] as const;
export type TableName = (typeof TABLES)[number];

/** crypto.randomUUID is missing on plain-http LAN addresses (e.g. testing on iPhone), so roll our own. */
export function uid(): string {
  return Date.now().toString(36) + Math.random().toString(36).slice(2, 10);
}

export const DEFAULT_SETTINGS: Settings = {
  id: 'settings',
  weekStart: 1,
  headingFont: 'Cormorant Garamond',
  handFont: 'Caveat',
  uiFont: 'DM Sans',
  theme: 'paper',
  journalShape: 'landscape'
};
