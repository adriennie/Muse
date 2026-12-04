import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import type { Todo } from '../db';
import { carryOver, unfinishedBefore } from '../actions';
import { parseKey } from '../dates';
import { useSettings } from '../settings';
import { Sheet } from './Sheet';
import { Check } from './Fields';

/** Offers last week's unchecked to-dos for moving into the week `weekKey`. */
export function CarryOver({ weekKey, onClose }: { weekKey: string; onClose: () => void }) {
  const { weekStart: ws } = useSettings();
  const [items, setItems] = useState<Todo[] | null>(null);
  const [sel, setSel] = useState<Set<string>>(new Set());

  useEffect(() => {
    unfinishedBefore(weekKey, ws).then((list) => {
      setItems(list);
      setSel(new Set(list.map((t) => t.id)));
    });
  }, [weekKey, ws]);

  if (!items) return null;

  const toggle = (id: string) =>
    setSel((s) => {
      const n = new Set(s);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });

  const move = async () => {
    await carryOver(
      items.filter((t) => sel.has(t.id)).map((t) => t.id),
      weekKey
    );
    onClose();
  };

  return (
    <Sheet
      title="Carry over from last week"
      onClose={onClose}
      size="sm"
      footer={
        <>
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Not now
          </button>
          <button className="btn btn-primary" disabled={!sel.size} onClick={move}>
            Move {sel.size} to this week
          </button>
        </>
      }
    >
      {items.length === 0 ? (
        <p className="hint">Nothing left over from last week. Nice work!</p>
      ) : (
        <>
          <p className="hint">These weren’t checked off last week. Pick the ones to move into this week’s to-do list.</p>
          <div className="carry-list">
            {items.map((t) => (
              <label key={t.id} className="carry-item">
                <Check checked={sel.has(t.id)} onToggle={() => toggle(t.id)} variant="square" label={`Move ${t.text}`} />
                <span className="hand carry-text" onClick={() => toggle(t.id)}>
                  {t.text}
                </span>
                <span className="carry-from">{t.scope === 'day' ? format(parseKey(t.key), 'EEE d') : 'Week list'}</span>
              </label>
            ))}
          </div>
        </>
      )}
    </Sheet>
  );
}
