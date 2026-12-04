import { addDays, differenceInCalendarDays } from 'date-fns';
import { db, uid, type Plan } from './db';
import { dayKey, parseKey } from './dates';
import { mutate } from './history';

/** How a plan bar is drawn. Each is plain CSS (see .plan-bar in styles.css). */
export const PLAN_STYLES: { id: string; name: string }[] = [
  { id: 'marker', name: 'Marker' },
  { id: 'puff', name: 'Puff' },
  { id: 'ribbon', name: 'Ribbon' },
  { id: 'wave', name: 'Wave' },
  { id: 'dotted', name: 'Dotted' },
  { id: 'line', name: 'Thin line' }
];

export const PLAN_COLORS = ['#e7d9c8', '#d9e4cf', '#d3e0ea', '#efd6dc', '#dfd5ea', '#f2e3b8', '#d3e8e2', '#e9cfc8', '#cfc9c3'];

export async function addPlan(p: Omit<Plan, 'id' | 'createdAt'>) {
  const plan: Plan = { ...p, title: p.title.trim(), id: uid(), createdAt: Date.now() };
  if (plan.end < plan.start) [plan.start, plan.end] = [plan.end, plan.start];
  await mutate('Add plan', (tx) => tx.put('plans', plan));
  return plan.id;
}

export const updatePlan = (id: string, patch: Partial<Plan>, coalesce?: string) =>
  mutate(
    'Edit plan',
    async (tx) => {
      const cur = await tx.get<Plan>('plans', id);
      if (!cur) return;
      const next = { ...cur, ...patch };
      if (next.end < next.start) {
        // Moving the start past the end drags the end along, keeping the length.
        if (patch.start) next.end = dayKey(addDays(parseKey(next.start), differenceInCalendarDays(parseKey(cur.end), parseKey(cur.start))));
        else next.start = next.end;
      }
      await tx.put('plans', next);
    },
    { coalesce }
  );

export const deletePlan = (id: string) => mutate('Delete plan', (tx) => tx.del('plans', id));

/** Plans that touch any day from `from` to `to`. */
export const plansBetween = (from: string, to: string) =>
  db.plans
    .where('start')
    .belowOrEqual(to)
    .filter((p) => p.end >= from)
    .toArray();

export interface PlanSegment {
  plan: Plan;
  /** Columns 0–6 inside the week. */
  col: number;
  span: number;
  lane: number;
  /** The plan carries on before or after this week. */
  contLeft: boolean;
  contRight: boolean;
}

/** Cut plans into one piece per week and stack overlapping pieces in lanes. */
export function layoutWeek(plans: Plan[], days: Date[]): { segs: PlanSegment[]; lanes: number } {
  const keys = days.map(dayKey);
  const first = keys[0];
  const last = keys[6];
  const pieces = plans
    .filter((p) => p.start <= last && p.end >= first)
    .map((p) => {
      const s = p.start < first ? 0 : keys.indexOf(p.start);
      const e = p.end > last ? 6 : keys.indexOf(p.end);
      return { plan: p, col: s, span: e - s + 1, contLeft: p.start < first, contRight: p.end > last };
    })
    .sort((a, b) => a.col - b.col || b.span - a.span || a.plan.createdAt - b.plan.createdAt);
  const laneEnds: number[] = [];
  const segs = pieces.map((pc) => {
    let lane = laneEnds.findIndex((end) => end < pc.col);
    if (lane < 0) lane = laneEnds.length;
    laneEnds[lane] = pc.col + pc.span - 1;
    return { ...pc, lane };
  });
  return { segs, lanes: laneEnds.length };
}
