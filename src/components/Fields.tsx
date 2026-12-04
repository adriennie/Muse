import { useEffect, useLayoutEffect, useRef, useState, type KeyboardEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { setNote, setNoteFont } from '../actions';
import { fontStyle } from '../fonts';
import { CheckMark } from './icons';
import { FontPicker } from './FontPicker';
import { Sheet } from './Sheet';

/** Round checkbox (or a star-ish square for priorities). */
export function Check({ checked, onToggle, variant = 'circle', label }: { checked: boolean; onToggle: () => void; variant?: 'circle' | 'square'; label: string }) {
  return (
    <button
      type="button"
      className={`check check-${variant} ${checked ? 'is-checked' : ''}`}
      role="checkbox"
      aria-checked={checked}
      aria-label={label}
      onClick={(e) => {
        e.stopPropagation();
        onToggle();
      }}
    >
      {checked && <CheckMark width={12} height={12} />}
    </button>
  );
}

/**
 * Text that saves as you type. While you are typing, outside updates (for example
 * the database echoing your own edit) don't overwrite what's in the box.
 */
function useDraft(value: string) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);
  return {
    draft,
    setDraft,
    focusProps: {
      onFocus: () => (focused.current = true),
      onBlurCapture: () => (focused.current = false)
    }
  };
}

export function InlineText({
  value,
  onChange,
  onEmpty,
  className = '',
  ariaLabel
}: {
  value: string;
  onChange: (v: string) => void;
  onEmpty?: () => void;
  className?: string;
  ariaLabel: string;
}) {
  const { draft, setDraft, focusProps } = useDraft(value);
  return (
    <input
      className={`inline-text ${className}`}
      value={draft}
      aria-label={ariaLabel}
      onChange={(e) => {
        setDraft(e.target.value);
        if (e.target.value.trim()) onChange(e.target.value);
      }}
      {...focusProps}
      onBlur={() => {
        if (!draft.trim()) {
          if (onEmpty) onEmpty();
          else setDraft(value);
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === 'Escape') (e.target as HTMLInputElement).blur();
      }}
    />
  );
}

export function AddRow({ onAdd, placeholder }: { onAdd: (text: string) => void; placeholder: string }) {
  const [text, setText] = useState('');
  const submit = () => {
    if (text.trim()) onAdd(text);
    setText('');
  };
  return (
    <div className="add-row">
      <span className="add-plus" aria-hidden>+</span>
      <input
        className="inline-text"
        value={text}
        placeholder={placeholder}
        aria-label={placeholder}
        onChange={(e) => setText(e.target.value)}
        onKeyDown={(e: KeyboardEvent<HTMLInputElement>) => {
          if (e.key === 'Enter') submit();
          if (e.key === 'Escape') {
            setText('');
            e.currentTarget.blur();
          }
        }}
        onBlur={() => text.trim() && submit()}
      />
    </div>
  );
}

/** A free-text note stored in the notes table, with its own optional font. */
export function NoteField({
  id,
  placeholder,
  minRows = 2,
  className = '',
  fontButton = true
}: {
  id: string;
  placeholder: string;
  minRows?: number;
  className?: string;
  fontButton?: boolean;
}) {
  const note = useLiveQuery(() => db.notes.get(id), [id]);
  const { draft, setDraft, focusProps } = useDraft(note?.text ?? '');
  const ref = useRef<HTMLTextAreaElement>(null);
  const [picking, setPicking] = useState(false);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, [draft, note?.font]);

  return (
    <div className={`note-field ${className}`}>
      <textarea
        ref={ref}
        rows={minRows}
        value={draft}
        placeholder={placeholder}
        aria-label={placeholder}
        style={fontStyle(note?.font)}
        onChange={(e) => {
          setDraft(e.target.value);
          setNote(id, e.target.value);
        }}
        {...focusProps}
      />
      {fontButton && (
        <button type="button" className="font-btn" onClick={() => setPicking(true)} aria-label="Change font for this note" title="Font">
          Aa
        </button>
      )}
      {picking && (
        <Sheet title="Font for this note" onClose={() => setPicking(false)} size="sm">
          <FontPicker
            value={note?.font}
            allowDefault
            onPick={(f) => {
              setNoteFont(id, f);
              setPicking(false);
            }}
          />
        </Sheet>
      )}
    </div>
  );
}
