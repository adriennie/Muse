import {
  addDays,
  endOfMonth,
  endOfWeek,
  format,
  getWeek,
  startOfMonth,
  startOfWeek
} from 'date-fns';
import type { WeekStart } from './db';

export const dayKey = (d: Date) => format(d, 'yyyy-MM-dd');
export const monthKey = (d: Date) => format(d, 'yyyy-MM');

export function parseKey(k: string): Date {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1);
}

export const weekStartOf = (d: Date, ws: WeekStart) => startOfWeek(d, { weekStartsOn: ws });

/**
 * Weeks are stored under the date of their Monday, whichever day the week starts on.
 * That way switching between Sunday and Monday starts keeps each week's goal and to-dos.
 */
export function weekKeyOf(d: Date, ws: WeekStart): string {
  const start = weekStartOf(d, ws);
  return dayKey(ws === 0 ? addDays(start, 1) : start);
}

export function weekDays(weekKey: string, ws: WeekStart): Date[] {
  const start = weekStartOf(parseKey(weekKey), ws);
  return Array.from({ length: 7 }, (_, i) => addDays(start, i));
}

export const weekNumber = (d: Date, ws: WeekStart) =>
  getWeek(d, { weekStartsOn: ws, firstWeekContainsDate: ws === 1 ? 4 : 1 });

export function monthMatrix(month: Date, ws: WeekStart): Date[][] {
  const start = startOfWeek(startOfMonth(month), { weekStartsOn: ws });
  const end = endOfWeek(endOfMonth(month), { weekStartsOn: ws });
  const weeks: Date[][] = [];
  let cur = start;
  while (cur <= end) {
    const w: Date[] = [];
    for (let i = 0; i < 7; i++) {
      w.push(cur);
      cur = addDays(cur, 1);
    }
    weeks.push(w);
  }
  return weeks;
}

export function weekdayNames(ws: WeekStart, style: 'short' | 'long' | 'narrow' = 'short'): string[] {
  const base = new Date(2024, 0, 7); // a Sunday
  return Array.from({ length: 7 }, (_, i) => addDays(base, (i + ws) % 7).toLocaleDateString('en-GB', { weekday: style }));
}

export const MONTHS_SHORT = ['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV', 'DEC'];
