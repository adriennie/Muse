import { useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addMonths, format, isSameMonth, isToday, setMonth } from 'date-fns';
import { db, type Plan, type Todo } from '../db';
import { MONTHS_SHORT, dayKey, monthKey, monthMatrix, weekKeyOf, weekNumber, weekdayNames } from '../dates';
import { occurrencesOn } from '../recurrence';
import { toggleOccurrence, toggleTodo } from '../actions';
import { useSettings } from '../settings';
import { MiniCalendar } from './MiniCalendar';
import { NoteField } from './Fields';
import { TodoList } from './TodoList';
import { PhotoFill } from './DayPhoto';
import { HabitGrid } from './Habits';
import { MonthGoals } from './Goals';
import { moodById } from '../tracking';
import { layoutWeek, plansBetween } from '../plans';
import { PlanBar, PlanSheet } from './Plans';
import { Canvas } from './Canvas';
import { SelectionBar } from './SelectionBar';
import { StickerPicker } from './StickerPicker';
import { useAdders } from './useAdders';
import { pickFiles } from '../images';
import { PAGE_W, deleteItem } from '../journal';

type DecorTarget = 'cal' | 'notes';
import { eachDayOfInterval, endOfMonth, startOfMonth } from 'date-fns';

interface CellItem {
  id: string;
  text: string;
  done: boolean;
  repeat: boolean;
  toggle: () => void;
}

const MAX_ITEMS = 4;

export function MonthView({
  month,
  onMonth,
  onOpenDay,
  onOpenWeek
}: {
  month: Date;
  onMonth: (d: Date) => void;
  onOpenDay: (dk: string) => void;
  onOpenWeek: (wk: string) => void;
}) {
  const { weekStart: ws } = useSettings();
  const mk = monthKey(month);
  const weeks = useMemo(() => monthMatrix(month, ws), [mk, ws]); // eslint-disable-line react-hooks/exhaustive-deps
  const from = dayKey(weeks[0][0]);
  const to = dayKey(weeks[weeks.length - 1][6]);

  const todos = useLiveQuery(() => db.todos.where('[scope+key]').between(['day', from], ['day', to], true, true).toArray(), [from, to]);
  const recs = useLiveQuery(() => db.recurrences.toArray(), []);
  const notes = useLiveQuery(() => db.notes.where('id').between(`day:${from}`, `day:${to}:￿`, true, true).toArray(), [from, to]);
  const photos = useLiveQuery(() => db.dayPhotos.where('id').between(from, to, true, true).toArray(), [from, to]);
  const photoByDay = useMemo(() => new Map((photos ?? []).map((p) => [p.id, p.assetId])), [photos]);
  const moods = useLiveQuery(() => db.moods.where('id').between(from, to, true, true).toArray(), [from, to]);
  const moodByDay = useMemo(() => new Map((moods ?? []).map((m) => [m.id, moodById(m.mood)])), [moods]);
  const plans = useLiveQuery(() => plansBetween(from, to), [from, to]);
  const [planOpen, setPlanOpen] = useState<{ plan?: Plan; start?: string; end?: string } | null>(null);

  // Drag across days to start a plan that covers them.
  const [drag, setDrag] = useState<{ a: string; b: string } | null>(null);
  const dragRef = useRef<{ a: string; b: string } | null>(null);
  const justDragged = useRef(false);
  useEffect(() => {
    const up = () => {
      const d = dragRef.current;
      dragRef.current = null;
      setDrag(null);
      if (d && d.a !== d.b) {
        justDragged.current = true;
        setTimeout(() => (justDragged.current = false), 0);
        setPlanOpen({ start: d.a < d.b ? d.a : d.b, end: d.a < d.b ? d.b : d.a });
      }
    };
    window.addEventListener('pointerup', up);
    return () => window.removeEventListener('pointerup', up);
  }, []);
  const inDrag = (dk: string) => !!drag && drag.a !== drag.b && dk >= (drag.a < drag.b ? drag.a : drag.b) && dk <= (drag.a < drag.b ? drag.b : drag.a);

  // Decorate mode: stickers, photos, tape and text over the calendar and the notes box.
  const [decorating, setDecorating] = useState(false);
  const [target, setTarget] = useState<DecorTarget>('cal');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | 'mine' | 'tape'>(null);
  const [toast, setToast] = useState('');
  const selected = useLiveQuery(() => (selectedId ? db.items.get(selectedId) : undefined), [selectedId]);
  useEffect(() => {
    setSelectedId(null);
    setEditingId(null);
    // A text box left empty when Decorate ends is just clutter.
    if (!decorating)
      db.items
        .where('pageId')
        .anyOf([`month:${mk}`, `month:${mk}:notes`])
        .filter((i) => i.type === 'text' && !i.text?.trim())
        .primaryKeys()
        .then((ids) => ids.forEach((id) => deleteItem(id)));
  }, [mk, decorating]);
  // Bring the part you're decorating into view.
  const chooseTarget = (t: DecorTarget) => {
    setTarget(t);
    const el = document.querySelector<HTMLElement>(`[data-decor="${t}"]`);
    const r = el?.getBoundingClientRect();
    if (el && r && (r.top > window.innerHeight * 0.6 || r.bottom < 120)) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
  };
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);
  const layerId = (t: DecorTarget) => (t === 'cal' ? `month:${mk}` : `month:${mk}:notes`);
  const hostRect = () => document.querySelector<HTMLElement>(`[data-decor="${target}"]`)?.getBoundingClientRect();
  const adders = useAdders({
    pageId: layerId(target),
    size: target === 'cal' ? 0.45 : 0.9,
    pasteEnabled: decorating,
    center: () => {
      const r = hostRect();
      if (!r) return { x: PAGE_W / 2, y: 300 };
      const scale = r.width / PAGE_W;
      const top = Math.max(r.top, 120);
      const bottom = Math.min(r.bottom, window.innerHeight - 90);
      const h = r.height / scale;
      // Middle of the part on screen, but always inside the box itself.
      const y = top < bottom ? ((top + bottom) / 2 - r.top) / scale : h / 2;
      return { x: PAGE_W / 2, y: Math.min(h * 0.85, Math.max(h * 0.15, y)) };
    },
    toStoredY: (y) => {
      const r = hostRect();
      return r ? (y * 1000) / (r.height / (r.width / PAGE_W)) : y;
    },
    onAdded: (ids, edit) => {
      setSelectedId(ids[ids.length - 1] ?? null);
      if (edit) setEditingId(ids[0]);
    },
    toast: setToast
  });
  const layer = (t: DecorTarget) => (
    <Canvas
      layer
      active={decorating}
      pageId={layerId(t)}
      selectedId={selectedId}
      setSelectedId={(id) => {
        setSelectedId(id);
        if (id) setTarget(t);
      }}
      editingId={editingId}
      setEditingId={setEditingId}
      onDropFiles={(files) => {
        setTarget(t);
        adders.addImages(files);
      }}
    />
  );

  const monthDays = useMemo(() => eachDayOfInterval({ start: startOfMonth(month), end: endOfMonth(month) }), [mk]); // eslint-disable-line react-hooks/exhaustive-deps

  const byDay = useMemo(() => {
    const map = new Map<string, Todo[]>();
    for (const t of todos ?? []) {
      if (t.list !== 'todo') continue;
      const arr = map.get(t.key) ?? [];
      arr.push(t);
      map.set(t.key, arr);
    }
    for (const arr of map.values()) arr.sort((a, b) => a.order - b.order);
    return map;
  }, [todos]);

  const noteByDay = useMemo(() => {
    const map = new Map<string, string>();
    for (const n of notes ?? []) if (n.text.trim()) map.set(n.id.split(':')[1], n.text.trim());
    return map;
  }, [notes]);

  const itemsFor = (d: Date): CellItem[] => {
    const dk = dayKey(d);
    const occ = occurrencesOn(recs ?? [], d).map((o) => ({
      id: 'r' + o.rec.id,
      text: o.text,
      done: o.done,
      repeat: true,
      toggle: () => toggleOccurrence(o.rec.id, dk)
    }));
    const own = (byDay.get(dk) ?? []).map((t) => ({ id: t.id, text: t.text, done: t.done, repeat: false, toggle: () => toggleTodo(t.id) }));
    return [...occ, ...own];
  };

  // On iPhone the month tabs are a scrolling strip: keep the current month in view.
  const tabsRef = useRef<HTMLElement>(null);
  useEffect(() => {
    const strip = tabsRef.current;
    const active = strip?.querySelector<HTMLElement>('.is-active');
    if (!strip || !active || strip.scrollWidth <= strip.clientWidth) return;
    strip.scrollTo({ left: active.offsetLeft - strip.offsetLeft - strip.clientWidth / 2 + active.offsetWidth / 2, behavior: 'smooth' });
  }, [mk]);

  const dows = weekdayNames(ws, 'long');
  const dowsShort = weekdayNames(ws, 'narrow');

  return (
    <div className="month-view">
      <nav className="month-tabs" aria-label="Months" ref={tabsRef}>
        {MONTHS_SHORT.map((m, i) => (
          <button
            key={m}
            className={`month-tab ${month.getMonth() === i ? 'is-active' : ''}`}
            onClick={() => onMonth(setMonth(month, i))}
            aria-current={month.getMonth() === i ? 'page' : undefined}
          >
            {m}
          </button>
        ))}
      </nav>

      <div className="month-main">
      <header className="month-head">
        <div className="month-title">
          <h1>{format(month, 'MMMM')}</h1>
          <div className="month-sub hand">{format(month, 'yyyy')} · calendar</div>
        </div>
        <div className="month-actions">
        <button className={`btn decorate-btn ${decorating ? 'is-on' : ''}`} onClick={() => setDecorating((d) => !d)} aria-pressed={decorating}>
          {decorating ? 'Done' : '✦ Decorate'}
        </button>
        <button className="btn add-plan-btn" onClick={() => setPlanOpen({ start: dayKey(isSameMonth(new Date(), month) ? new Date() : startOfMonth(month)) })}>
          + Plan
        </button>
        </div>
        <div className="mini-cals">
          {[1, 2].map((n) => {
            const m = addMonths(month, n);
            return <MiniCalendar key={n} month={m} onPickMonth={() => onMonth(m)} onPickDay={(d) => onMonth(d)} />;
          })}
        </div>
      </header>

      {decorating && (
        <div className="journal-toolbar decor-toolbar no-swipe">
          <div className="segmented decor-target" role="radiogroup" aria-label="Decorate">
            <button className={target === 'cal' ? 'is-active' : ''} onClick={() => chooseTarget('cal')} role="radio" aria-checked={target === 'cal'}>
              Calendar
            </button>
            <button className={target === 'notes' ? 'is-active' : ''} onClick={() => chooseTarget('notes')} role="radio" aria-checked={target === 'notes'}>
              Notes
            </button>
          </div>
          <span className="tool-sep" />
          <button className="tool-btn" onClick={() => setPicker('mine')}>
            <span className="tool-ico">✿</span>Sticker
          </button>
          <button className="tool-btn" onClick={async () => adders.addImages(await pickFiles(true))}>
            <span className="tool-ico">▢</span>Photo
          </button>
          <button className="tool-btn" onClick={() => setPicker('tape')}>
            <span className="tool-ico tape-ico" />Tape
          </button>
          <button className="tool-btn" onClick={() => adders.addText()}>
            <span className="tool-ico">T</span>Text
          </button>
          <button className="tool-btn" onClick={adders.pasteButton}>
            <span className="tool-ico">⎘</span>Paste
          </button>
          <span className="tool-sep" />
          <button className="tool-btn decor-done" onClick={() => setDecorating(false)}>
            <span className="tool-ico">✓</span>Done
          </button>
        </div>
      )}

      <div className="day-strip" aria-label="Days of the month">
        {monthDays.map((d) => {
          const dk = dayKey(d);
          const busy = itemsFor(d).length > 0 || (plans ?? []).some((p) => p.start <= dk && p.end >= dk);
          return (
            <button key={dk} className={`strip-day ${isToday(d) ? 'is-today' : ''} ${busy ? 'is-busy' : ''}`} onClick={() => onOpenDay(dk)} aria-label={format(d, 'EEEE d MMMM')}>
              {format(d, 'dd')}
            </button>
          );
        })}
      </div>

      <div className={`decor-host ${decorating && target === 'cal' ? 'is-target' : ''}`} data-decor="cal">
      <div className="cal" role="grid" aria-label={format(month, 'MMMM yyyy')}>
        <div className="cal-row cal-head" role="row">
          <span className="week-label-head" />
          {dows.map((n, i) => (
            <span key={n} className="cal-dow" role="columnheader">
              <span className="dow-long">{n}</span>
              <span className="dow-short">{dowsShort[i]}</span>
            </span>
          ))}
        </div>
        {weeks.map((w) => {
          const wk = weekKeyOf(w[0], ws);
          const { segs, lanes } = layoutWeek(plans ?? [], w);
          return (
            <div key={wk} className="cal-row" role="row" style={{ ['--lanes' as string]: lanes }}>
              <button className="week-label" onClick={() => onOpenWeek(wk)} title="Open this week’s journal page" aria-label={`Open week ${weekNumber(w[0], ws)} journal page`}>
                <span>Week {weekNumber(w[0], ws)}</span>
              </button>
              {w.map((d) => {
                const dk = dayKey(d);
                const items = itemsFor(d);
                const note = noteByDay.get(dk);
                const shown = items.slice(0, MAX_ITEMS);
                const more = items.length - shown.length;
                const photo = photoByDay.get(dk);
                return (
                  <div
                    key={dk}
                    role="gridcell"
                    tabIndex={0}
                    className={['cal-cell', isSameMonth(d, month) ? '' : 'is-out', isToday(d) ? 'is-today' : '', photo ? 'has-photo' : '', inDrag(dk) ? 'is-dragging' : ''].join(' ')}
                    onClick={() => !justDragged.current && onOpenDay(dk)}
                    onPointerDown={(e) => {
                      if (e.button !== 0 || e.pointerType !== 'mouse' || (e.target as HTMLElement).closest('button')) return;
                      dragRef.current = { a: dk, b: dk };
                      setDrag(dragRef.current);
                    }}
                    onPointerEnter={() => {
                      if (!dragRef.current) return;
                      dragRef.current = { ...dragRef.current, b: dk };
                      setDrag(dragRef.current);
                    }}
                    onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), onOpenDay(dk))}
                    aria-label={`${format(d, 'EEEE d MMMM')}, ${items.length} to-dos${photo ? ', has a photo' : ''}`}
                  >
                    {photo && <PhotoFill assetId={photo} className="cell-photo" />}
                    <span className="cell-num">{format(d, 'd')}</span>
                    {moodByDay.get(dk) && (
                      <span className="cell-mood" title={moodByDay.get(dk)!.name} style={{ ['--mood' as string]: moodByDay.get(dk)!.color }}>
                        {moodByDay.get(dk)!.emoji}
                      </span>
                    )}
                    {shown.length > 0 && (
                      <ul className="cell-items hand">
                        {shown.map((it) => (
                          <li key={it.id} className={it.done ? 'is-done' : ''}>
                            <button
                              className={`cell-check ${it.done ? 'is-checked' : ''}`}
                              aria-label={`${it.done ? 'Uncheck' : 'Check off'} ${it.text}`}
                              onClick={(e) => {
                                e.stopPropagation();
                                it.toggle();
                              }}
                            />
                            <span className="cell-text">{it.text}</span>
                          </li>
                        ))}
                      </ul>
                    )}
                    {more > 0 && <span className="cell-more">+{more} more</span>}
                    {note && <p className="cell-note hand">{note}</p>}
                    {(items.length > 0 || note) && (
                      <span className="cell-dots" aria-hidden>
                        {items.slice(0, 3).map((it) => (
                          <i key={it.id} className={it.done ? 'is-done' : ''} />
                        ))}
                        {note && <i className="is-note" />}
                      </span>
                    )}
                  </div>
                );
              })}
              {segs.length > 0 && (
                <div className="plan-lanes">
                  {segs.map((sg) => (
                    <PlanBar key={sg.plan.id} plan={sg.plan} seg={sg} onOpen={() => setPlanOpen({ plan: sg.plan })} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
      {layer('cal')}
      </div>
      </div>
      {planOpen && <PlanSheet plan={planOpen.plan} start={planOpen.start} end={planOpen.end} onClose={() => setPlanOpen(null)} />}

      <aside className="month-bottom month-side">
        <div className="panel">
          <h3 className="label">Monthly focus</h3>
          <NoteField id={`month:${mk}:focus`} placeholder="What matters most this month?" className="boxed" />
          <h3 className="label">Top priorities</h3>
          <TodoList scope="month" skey={mk} list="priority" placeholder="Add a priority" />
          <MonthGoals month={mk} />
        </div>
        <div className="panel">
          <h3 className="label">To-do list</h3>
          <TodoList scope="month" skey={mk} placeholder="Add a to-do for this month" />
        </div>
        <div className={`panel decor-host ${decorating && target === 'notes' ? 'is-target' : ''}`} data-decor="notes">
          <h3 className="label">Notes</h3>
          <NoteField id={`month:${mk}:notes`} placeholder="Anything to remember…" minRows={6} className="lined" />
          {layer('notes')}
        </div>
        <div className="side-minis">
          {[1, 2].map((n) => {
            const m = addMonths(month, n);
            return <MiniCalendar key={n} month={m} onPickMonth={() => onMonth(m)} onPickDay={(d) => onMonth(d)} />;
          })}
        </div>
      </aside>

      <p className="hint month-tip">Tip: drag across days to add a plan that covers them. Tap ✦ Decorate to add stickers and photos.</p>

      {selected && !editingId && decorating && <SelectionBar item={selected} onDeselect={() => setSelectedId(null)} onEdit={() => setEditingId(selected.id)} />}
      {picker && (
        <StickerPicker
          initialTab={picker}
          onPick={(p) => {
            setPicker(null);
            adders.addPick(p);
          }}
          onClose={() => setPicker(null)}
        />
      )}
      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      <section className="month-habits panel">
        <HabitGrid days={monthDays} variant="month" />
      </section>
    </div>
  );
}
