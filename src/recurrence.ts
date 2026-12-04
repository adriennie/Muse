import { format, getDaysInMonth } from 'date-fns';
import type { Freq, Recurrence } from './db';
import { dayKey, parseKey } from './dates';

export interface Occurrence {
  rec: Recurrence;
  dateKey: string;
  text: string;
  done: boolean;
}

export interface RepeatRule {
  text: string;
  freq: Freq;
  weekdays: number[];
  startDate: string;
  endDate?: string;
}

export function occursOn(r: Recurrence, date: Date, dk = dayKey(date)): boolean {
  if (dk < r.startDate) return false;
  if (r.endDate && dk > r.endDate) return false;
  if (r.exceptions[dk]?.skip) return false;
  const start = parseKey(r.startDate);
  switch (r.freq) {
    case 'daily':
      return true;
    case 'weekly': {
      const days = r.weekdays.length ? r.weekdays : [start.getDay()];
      return days.includes(date.getDay());
    }
    case 'monthly': {
      // "On the 31st" falls on the last day in shorter months.
      const target = Math.min(start.getDate(), getDaysInMonth(date));
      return date.getDate() === target;
    }
    case 'yearly':
      return date.getMonth() === start.getMonth() && date.getDate() === start.getDate();
  }
}

export function occurrencesOn(recs: Recurrence[], date: Date): Occurrence[] {
  const dk = dayKey(date);
  return recs
    .filter((r) => occursOn(r, date, dk))
    .sort((a, b) => a.createdAt - b.createdAt)
    .map((r) => ({
      rec: r,
      dateKey: dk,
      text: r.exceptions[dk]?.text ?? r.text,
      done: !!r.exceptions[dk]?.done
    }));
}

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export function ordinal(n: number): string {
  const s = ['th', 'st', 'nd', 'rd'];
  const v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

export function describeRule(r: Pick<Recurrence, 'freq' | 'weekdays' | 'startDate' | 'endDate'>): string {
  const start = parseKey(r.startDate);
  let s: string;
  switch (r.freq) {
    case 'daily':
      s = 'Every day';
      break;
    case 'weekly': {
      const days = (r.weekdays.length ? r.weekdays : [start.getDay()]).slice().sort((a, b) => ((a + 6) % 7) - ((b + 6) % 7));
      s = days.length === 7 ? 'Every day' : 'Every ' + days.map((d) => DAY_NAMES[d]).join(', ');
      break;
    }
    case 'monthly':
      s = `Monthly on the ${ordinal(start.getDate())}`;
      break;
    case 'yearly':
      s = `Every year on ${format(start, 'd MMM')}`;
      break;
  }
  if (r.endDate) s += `, until ${format(parseKey(r.endDate), 'd MMM yyyy')}`;
  return s;
}
