import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { CloseIcon } from './icons';

/** Open sheets, newest last, so Escape only closes the top one. */
const stack: number[] = [];
let seq = 0;

interface Props {
  title: ReactNode;
  onClose: () => void;
  children: ReactNode;
  size?: 'sm' | 'md' | 'lg';
  footer?: ReactNode;
}

/** A dialog on Mac, a bottom sheet on iPhone. */
export function Sheet({ title, onClose, children, size = 'md', footer }: Props) {
  const id = useRef(++seq).current;
  const close = useRef(onClose);
  close.current = onClose;

  useEffect(() => {
    stack.push(id);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && stack[stack.length - 1] === id) {
        e.preventDefault();
        close.current();
      }
    };
    window.addEventListener('keydown', onKey);
    document.body.classList.add('sheet-open');
    return () => {
      window.removeEventListener('keydown', onKey);
      const i = stack.indexOf(id);
      if (i >= 0) stack.splice(i, 1);
      if (!stack.length) document.body.classList.remove('sheet-open');
    };
  }, [id]);

  return createPortal(
    <div className="sheet-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className={`sheet sheet-${size}`} role="dialog" aria-modal="true">
        <div className="sheet-grabber" />
        <header className="sheet-head">
          <h2>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="Close">
            <CloseIcon />
          </button>
        </header>
        <div className="sheet-body">{children}</div>
        {footer && <footer className="sheet-foot">{footer}</footer>}
      </div>
    </div>,
    document.body
  );
}

export function ActionList({ children }: { children: ReactNode }) {
  return <div className="action-list">{children}</div>;
}
