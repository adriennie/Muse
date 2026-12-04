import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, format } from 'date-fns';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  TouchSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent
} from '@dnd-kit/core';
import { SortableContext, arrayMove, sortableKeyboardCoordinates, useSortable, verticalListSortingStrategy } from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import { db, type ListKind, type Recurrence, type Scope, type Todo } from '../db';
import {
  addTodo,
  deleteRecurrence,
  deleteTodo,
  makeRepeating,
  moveTodoToDay,
  reorderTodos,
  setOccurrenceText,
  skipOccurrence,
  toggleOccurrence,
  toggleTodo,
  updateRecurrence,
  updateTodoText
} from '../actions';
import { describeRule, occurrencesOn, type Occurrence } from '../recurrence';
import { dayKey, parseKey } from '../dates';
import { AddRow, Check, InlineText } from './Fields';
import { CarryIcon, GripIcon, MoreIcon, RepeatIcon } from './icons';
import { ActionList, Sheet } from './Sheet';
import { RepeatEditor } from './RepeatEditor';
import { GoalBadge, LinkGoalSheet } from './Goals';

interface Props {
  scope: Scope;
  skey: string;
  list?: ListKind;
  placeholder?: string;
  className?: string;
}

type Menu = { kind: 'todo'; todo: Todo } | { kind: 'occ'; occ: Occurrence } | null;
type Repeat = { kind: 'new'; todo: Todo } | { kind: 'edit'; rec: Recurrence } | null;

export function TodoList({ scope, skey, list = 'todo', placeholder = 'Add a to-do', className = '' }: Props) {
  const todos = useLiveQuery(() => db.todos.where('[scope+key]').equals([scope, skey]).toArray(), [scope, skey]);
  const recs = useLiveQuery(() => (scope === 'day' ? db.recurrences.toArray() : Promise.resolve([] as Recurrence[])), [scope]);

  const items = useMemo(() => (todos ?? []).filter((t) => t.list === list).sort((a, b) => a.order - b.order), [todos, list]);
  const occ = useMemo(() => (scope === 'day' && recs ? occurrencesOn(recs, parseKey(skey)) : []), [scope, recs, skey]);

  // Keep the dragged order on screen until the database catches up, so items don't jump back.
  const [pending, setPending] = useState<string[] | null>(null);
  useEffect(() => setPending(null), [todos]);
  const ordered = pending ? (pending.map((id) => items.find((t) => t.id === id)).filter(Boolean) as Todo[]) : items;

  const [menu, setMenu] = useState<Menu>(null);
  const [repeat, setRepeat] = useState<Repeat>(null);
  const [linking, setLinking] = useState<Todo | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 4 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 120, tolerance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const onDragEnd = ({ active, over }: DragEndEvent) => {
    if (!over || active.id === over.id) return;
    const ids = ordered.map((t) => t.id);
    const next = arrayMove(ids, ids.indexOf(String(active.id)), ids.indexOf(String(over.id)));
    setPending(next);
    reorderTodos(next);
  };

  return (
    <div className={`todo-list ${className}`}>
      {occ.map((o) => (
        <div key={o.rec.id} className={`todo is-repeat ${o.done ? 'is-done' : ''}`}>
          <span className="handle-space" />
          <Check checked={o.done} onToggle={() => toggleOccurrence(o.rec.id, o.dateKey)} label={`Check off ${o.text}`} />
          <InlineText
            className="hand"
            value={o.text}
            ariaLabel="Edit this day's to-do"
            onChange={(v) => setOccurrenceText(o.rec.id, o.dateKey, v)}
          />
          <button className="icon-btn tiny repeat-badge" onClick={() => setMenu({ kind: 'occ', occ: o })} aria-label="Repeat options" title={describeRule(o.rec)}>
            <RepeatIcon width={14} height={14} />
          </button>
        </div>
      ))}

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={onDragEnd}>
        <SortableContext items={ordered.map((t) => t.id)} strategy={verticalListSortingStrategy}>
          {ordered.map((t) => (
            <TodoRow key={t.id} todo={t} variant={list === 'priority' ? 'square' : 'circle'} onMenu={() => setMenu({ kind: 'todo', todo: t })} />
          ))}
        </SortableContext>
      </DndContext>

      <AddRow placeholder={placeholder} onAdd={(text) => addTodo(scope, skey, list, text)} />

      {menu?.kind === 'todo' && (
        <Sheet title={menu.todo.text} onClose={() => setMenu(null)} size="sm">
          <ActionList>
            {scope === 'day' && (
              <button
                className="action"
                onClick={() => {
                  setRepeat({ kind: 'new', todo: menu.todo });
                  setMenu(null);
                }}
              >
                <RepeatIcon /> Repeat…
              </button>
            )}
            {scope === 'day' && (
              <button
                className="action"
                onClick={() => {
                  moveTodoToDay(menu.todo.id, dayKey(addDays(parseKey(skey), 1)));
                  setMenu(null);
                }}
              >
                <CarryIcon /> Move to tomorrow
              </button>
            )}
            <button
              className="action"
              onClick={() => {
                setLinking(menu.todo);
                setMenu(null);
              }}
            >
              <span aria-hidden>🎯</span> {menu.todo.goalId ? 'Change goal…' : 'Link to goal…'}
            </button>
            <button
              className="action danger"
              onClick={() => {
                deleteTodo(menu.todo.id);
                setMenu(null);
              }}
            >
              Delete
            </button>
          </ActionList>
          {menu.todo.carriedFrom && <p className="hint">Carried over from {carriedLabel(menu.todo.carriedFrom)}.</p>}
        </Sheet>
      )}

      {menu?.kind === 'occ' && (
        <Sheet title={menu.occ.text} onClose={() => setMenu(null)} size="sm">
          <p className="hint">{describeRule(menu.occ.rec)}</p>
          <ActionList>
            <button
              className="action"
              onClick={() => {
                setRepeat({ kind: 'edit', rec: menu.occ.rec });
                setMenu(null);
              }}
            >
              <RepeatIcon /> Edit repeat (all days)
            </button>
            <button
              className="action"
              onClick={() => {
                skipOccurrence(menu.occ.rec.id, menu.occ.dateKey);
                setMenu(null);
              }}
            >
              Skip {format(parseKey(menu.occ.dateKey), 'EEE d MMM')} only
            </button>
            <button
              className="action danger"
              onClick={() => {
                deleteRecurrence(menu.occ.rec.id);
                setMenu(null);
              }}
            >
              Delete all repeats
            </button>
          </ActionList>
          <p className="hint">Editing the text in the list changes this day only.</p>
        </Sheet>
      )}

      {linking && <LinkGoalSheet todo={linking} onClose={() => setLinking(null)} />}
      {repeat?.kind === 'new' && (
        <RepeatEditor
          title="Repeat to-do"
          initial={{ text: repeat.todo.text, freq: 'weekly', weekdays: [], startDate: skey }}
          onClose={() => setRepeat(null)}
          onSave={(rule) => {
            makeRepeating(repeat.todo.id, rule);
            setRepeat(null);
          }}
        />
      )}
      {repeat?.kind === 'edit' && (
        <RepeatEditor
          title="Edit repeat"
          initial={{
            text: repeat.rec.text,
            freq: repeat.rec.freq,
            weekdays: repeat.rec.weekdays,
            startDate: repeat.rec.startDate,
            endDate: repeat.rec.endDate
          }}
          onClose={() => setRepeat(null)}
          onDelete={() => {
            deleteRecurrence(repeat.rec.id);
            setRepeat(null);
          }}
          onSave={(rule) => {
            updateRecurrence(repeat.rec.id, rule);
            setRepeat(null);
          }}
        />
      )}
    </div>
  );
}

function carriedLabel(key: string) {
  return key.length === 7 ? format(parseKey(key), 'MMMM') : format(parseKey(key), 'EEE d MMM');
}

function TodoRow({ todo, variant, onMenu }: { todo: Todo; variant: 'circle' | 'square'; onMenu: () => void }) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({ id: todo.id });
  return (
    <div
      ref={setNodeRef}
      style={{ transform: CSS.Transform.toString(transform), transition }}
      className={`todo ${todo.done ? 'is-done' : ''} ${isDragging ? 'is-dragging' : ''}`}
    >
      <button className="handle" {...attributes} {...listeners} aria-label="Drag to reorder">
        <GripIcon width={14} height={14} />
      </button>
      <Check checked={todo.done} onToggle={() => toggleTodo(todo.id)} variant={variant} label={`Check off ${todo.text}`} />
      <InlineText className="hand" value={todo.text} ariaLabel="Edit to-do" onChange={(v) => updateTodoText(todo.id, v)} onEmpty={() => deleteTodo(todo.id)} />
      {todo.goalId && <GoalBadge goalId={todo.goalId} />}
      {todo.carriedFrom && (
        <span className="carried" title={`Carried over from ${carriedLabel(todo.carriedFrom)}`}>
          <CarryIcon width={13} height={13} />
        </span>
      )}
      <button className="icon-btn tiny more" onClick={onMenu} aria-label="More options">
        <MoreIcon width={16} height={16} />
      </button>
    </div>
  );
}
