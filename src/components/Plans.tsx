import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format } from 'date-fns';
import { type Plan } from '../db';
import { parseKey } from '../dates';
import { PLAN_COLORS, PLAN_STYLES, addPlan, deletePlan, plansBetween, updatePlan, type PlanSegment } from '../plans';
import { Sheet } from './Sheet';

/** One plan bar, in any of the styles. Used on the calendar and as a preview. */
export function PlanBar({
  plan,
  seg,
  onOpen,
  preview = false
}: {
  plan: Pick<Plan, 'title' | 'style' | 'color'>;
  seg?: Pick<PlanSegment, 'col' | 'span' | 'lane' | 'contLeft' | 'contRight'>;
  onOpen?: () => void;
  preview?: boolean;
}) {
  const cls = ['plan-bar', `plan-${plan.style}`, seg?.contLeft ? 'cont-l' : '', seg?.contRight ? 'cont-r' : '', preview ? 'is-preview' : ''].join(' ');
  const style = {
    ['--plan' as string]: plan.color,
    ...(seg ? { gridColumn: `${seg.col + 1} / span ${seg.span}`, gridRow: seg.lane + 1 } : {})
  };
  const label = <span className="plan-title hand">{plan.title || 'Untitled plan'}</span>;
  if (!onOpen)
    return (
      <span className={cls} style={style}>
        {label}
      </span>
    );
  return (
    <button
      className={cls}
      style={style}
      title={plan.title}
      onClick={(e) => {
        e.stopPropagation();
        onOpen();
      }}
    >
      {label}
    </button>
  );
}

/** Add a plan, or edit one. Edits to an existing plan save as you go. */
export function PlanSheet({ plan, start, end, onClose }: { plan?: Plan; start?: string; end?: string; onClose: () => void }) {
  const [draft, setDraft] = useState<Omit<Plan, 'id' | 'createdAt'>>(
    () => plan ?? { title: '', start: start!, end: end ?? start!, style: 'marker', color: PLAN_COLORS[0] }
  );
  const set = (patch: Partial<Plan>, coalesce?: string) => {
    setDraft((d) => {
      const next = { ...d, ...patch };
      if (next.end < next.start) next.end = next.start;
      return next;
    });
    if (plan) updatePlan(plan.id, patch, coalesce);
  };
  const days = Math.round((parseKey(draft.end).getTime() - parseKey(draft.start).getTime()) / 864e5) + 1;
  const save = async () => {
    if (!draft.title.trim()) return;
    await addPlan(draft);
    onClose();
  };

  return (
    <Sheet
      title={plan ? 'Plan' : 'New plan'}
      onClose={onClose}
      size="sm"
      footer={
        plan ? (
          <>
            <button
              className="btn-danger-text"
              onClick={() => {
                deletePlan(plan.id);
                onClose();
              }}
            >
              Delete plan
            </button>
            <button className="btn btn-primary" onClick={onClose}>
              Done
            </button>
          </>
        ) : (
          <>
            <button className="btn btn-ghost" onClick={onClose}>
              Cancel
            </button>
            <button className="btn btn-primary" disabled={!draft.title.trim()} onClick={save}>
              Add plan
            </button>
          </>
        )
      }
    >
      <div className="plan-preview">
        <PlanBar plan={draft} preview />
      </div>
      <label className="field">
        <span className="label">What</span>
        <input
          className="input hand plan-title-input"
          autoFocus={!plan}
          value={draft.title}
          placeholder="Trip to the coast, exams, launch week…"
          onChange={(e) => set({ title: e.target.value }, plan && `plan-title:${plan.id}`)}
          onKeyDown={(e) => e.key === 'Enter' && !plan && save()}
        />
      </label>
      <div className="field-row">
        <label className="field">
          <span className="label">From</span>
          <input className="input" type="date" value={draft.start} onChange={(e) => e.target.value && set({ start: e.target.value })} />
        </label>
        <label className="field">
          <span className="label">To</span>
          <input className="input" type="date" value={draft.end} min={draft.start} onChange={(e) => e.target.value && set({ end: e.target.value })} />
        </label>
      </div>
      <p className="hint plan-length">
        {days === 1 ? `One day · ${format(parseKey(draft.start), 'EEE d MMM')}` : `${days} days · ${format(parseKey(draft.start), 'd MMM')} – ${format(parseKey(draft.end), 'd MMM')}`}
      </p>
      <h3 className="label">Look</h3>
      <div className="plan-styles">
        {PLAN_STYLES.map((s) => (
          <button key={s.id} className={`plan-style-btn ${draft.style === s.id ? 'is-active' : ''}`} onClick={() => set({ style: s.id })} aria-pressed={draft.style === s.id}>
            <PlanBar plan={{ title: s.name, style: s.id, color: draft.color }} preview />
          </button>
        ))}
      </div>
      <h3 className="label">Colour</h3>
      <div className="swatch-row">
        {PLAN_COLORS.map((c) => (
          <button key={c} className={`swatch ${draft.color === c ? 'is-active' : ''}`} style={{ background: c }} aria-label={`Colour ${c}`} onClick={() => set({ color: c })} />
        ))}
      </div>
    </Sheet>
  );
}

/** Plans that include a day, for the day sheet. */
export function DayPlans({ day }: { day: string }) {
  const plans = useLiveQuery(() => plansBetween(day, day), [day]);
  const [open, setOpen] = useState<Plan | 'new' | null>(null);
  return (
    <>
      <div className="habit-head">
        <h3 className="label">Plans</h3>
        <button className="btn btn-link small" onClick={() => setOpen('new')}>
          + Add plan
        </button>
      </div>
      {plans && plans.length > 0 ? (
        <div className="day-plans">
          {plans.map((p) => (
            <PlanBar key={p.id} plan={p} onOpen={() => setOpen(p)} />
          ))}
        </div>
      ) : (
        <p className="hint hand">Plans can stretch over several days, like a trip or exam week.</p>
      )}
      {open && <PlanSheet plan={open === 'new' ? undefined : open} start={day} onClose={() => setOpen(null)} />}
    </>
  );
}
