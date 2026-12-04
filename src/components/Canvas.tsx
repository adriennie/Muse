import { useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type CanvasItem, type PageBackground } from '../db';
import { PAGE_H, PAGE_W, deleteItem, updateItem } from '../journal';
import { useImageUrl } from '../images';
import { fontScale, fontStack } from '../fonts';
import { TAPE_CLIP, tapeById } from '../decor';
import { fxStyle } from '../effects';
import { useSettings } from '../settings';

type Geo = Pick<CanvasItem, 'x' | 'y' | 'w' | 'h' | 'rot'>;
type Mode = 'move' | 'resize' | 'rotate';

interface Gesture {
  id: string;
  mode: Mode;
  start: { x: number; y: number };
  orig: Geo;
  moved: boolean;
  wasSelected: boolean;
  type: CanvasItem['type'];
}

const KEEP_ASPECT = new Set<CanvasItem['type']>(['image', 'sticker', 'emoji']);

export function Canvas({
  pageId,
  background,
  header,
  selectedId,
  setSelectedId,
  editingId,
  setEditingId,
  onDropFiles,
  layer = false,
  active = true,
  pageW = PAGE_W,
  pageH: paperH = PAGE_H
}: {
  pageId: string;
  background?: PageBackground;
  header?: ReactNode;
  selectedId: string | null;
  setSelectedId: (id: string | null) => void;
  editingId: string | null;
  setEditingId: (id: string | null) => void;
  onDropFiles: (files: File[]) => void;
  /**
   * A see-through layer over other content (the month page) instead of a paper page.
   * Its height follows whatever it covers, so y is stored in thousandths of that height:
   * things stay on the same day on a Mac and on an iPhone.
   */
  layer?: boolean;
  /** For a layer: whether it takes taps (Decorate mode) or lets them through. */
  active?: boolean;
  /** Paper size in units (landscape pages are 1400 × 1000). */
  pageW?: number;
  pageH?: number;
}) {
  const items = useLiveQuery(() => db.items.where('pageId').equals(pageId).toArray(), [pageId]);
  const sorted = useMemo(() => (items ?? []).slice().sort((a, b) => a.z - b.z), [items]);

  // The page is always 1000 × 1400 units, scaled to fit the screen.
  const wrapRef = useRef<HTMLDivElement>(null);
  const pageRef = useRef<HTMLDivElement>(null);
  const [scale, setScale] = useState(0.5);
  const [layerH, setLayerH] = useState(1000);
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const measure = () => {
      const s = el.clientWidth / pageW;
      setScale(s);
      if (layer && s > 0) setLayerH(el.clientHeight / s);
    };
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    measure();
    return () => ro.disconnect();
  }, [layer, pageW]);
  const pageH = layer ? layerH : paperH;
  /** Stored y → on-screen page units. */
  const k = layer ? layerH / 1000 : 1;
  const view = (item: CanvasItem) => (k === 1 ? item : { ...item, y: item.y * k });

  const [draft, setDraft] = useState<(Geo & { id: string }) | null>(null);
  const gesture = useRef<Gesture | null>(null);
  // Once the saved position comes back from the database, drop the on-screen draft.
  useEffect(() => {
    if (!gesture.current) setDraft(null);
  }, [items]);

  const toPage = (e: { clientX: number; clientY: number }) => {
    const r = pageRef.current!.getBoundingClientRect();
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };

  const begin = (e: RPointerEvent, item: CanvasItem, mode: Mode) => {
    if (e.button !== 0) return;
    e.stopPropagation();
    if (mode === 'move' && editingId === item.id) return;
    if (editingId && editingId !== item.id) setEditingId(null);
    const wasSelected = selectedId === item.id;
    setSelectedId(item.id);
    (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
    const el = pageRef.current?.querySelector<HTMLElement>(`[data-item="${item.id}"]`);
    const h = item.type === 'text' && el ? el.offsetHeight : item.h;
    gesture.current = { id: item.id, mode, start: toPage(e), orig: { x: item.x, y: item.y * k, w: item.w, h, rot: item.rot }, moved: false, wasSelected, type: item.type };
    e.preventDefault();
  };

  const move = (e: RPointerEvent) => {
    const g = gesture.current;
    if (!g) return;
    const p = toPage(e);
    const dx = p.x - g.start.x;
    const dy = p.y - g.start.y;
    if (!g.moved && Math.hypot(dx, dy) * scale < 3) return;
    g.moved = true;
    const o = g.orig;
    const cx = o.x + o.w / 2;
    const cy = o.y + o.h / 2;
    let next: Geo = { ...o };

    if (g.mode === 'move') {
      next.x = clamp(o.x + dx, -o.w * 0.6, pageW - o.w * 0.4);
      next.y = clamp(o.y + dy, -o.h * 0.6, pageH - o.h * 0.4);
    } else if (g.mode === 'resize') {
      if (KEEP_ASPECT.has(g.type)) {
        const f = Math.hypot(p.x - cx, p.y - cy) / Math.max(1, Math.hypot(g.start.x - cx, g.start.y - cy));
        const w = Math.max(40, o.w * f);
        next = { ...o, w, h: o.h * (w / o.w) };
      } else {
        const a = (-o.rot * Math.PI) / 180;
        const lx = (p.x - cx) * Math.cos(a) - (p.y - cy) * Math.sin(a);
        const ly = (p.x - cx) * Math.sin(a) + (p.y - cy) * Math.cos(a);
        next.w = Math.max(g.type === 'text' ? 80 : 60, Math.abs(lx) * 2);
        if (g.type === 'tape') next.h = Math.max(16, Math.abs(ly) * 2);
      }
      next.x = cx - next.w / 2;
      next.y = g.type === 'text' ? o.y : cy - next.h / 2;
    } else {
      const a0 = Math.atan2(g.start.y - cy, g.start.x - cx);
      const a1 = Math.atan2(p.y - cy, p.x - cx);
      let rot = o.rot + ((a1 - a0) * 180) / Math.PI;
      rot = ((((rot + 180) % 360) + 360) % 360) - 180;
      const snap = Math.round(rot / 90) * 90;
      if (Math.abs(rot - snap) < 4) rot = snap;
      next.rot = rot;
    }
    setDraft({ id: g.id, ...next });
  };

  const end = () => {
    const g = gesture.current;
    gesture.current = null;
    if (!g) return;
    if (g.moved && draft) {
      const { id, ...viewGeo } = draft;
      const geo = { ...viewGeo, y: viewGeo.y / k };
      const patch: Partial<CanvasItem> = g.type === 'text' ? { x: geo.x, y: geo.y, w: geo.w, rot: geo.rot } : geo;
      updateItem(id, patch, g.mode === 'move' ? 'Move' : g.mode === 'resize' ? 'Resize' : 'Rotate');
    } else {
      setDraft(null);
      if (g.mode === 'move' && g.wasSelected && g.type === 'text') setEditingId(g.id);
    }
  };

  // Keyboard: delete, nudge with arrows, Esc to deselect, Enter to edit text.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (!selectedId || editingId) return;
      const t = document.activeElement;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      if (document.body.classList.contains('sheet-open')) return;
      const item = items?.find((i) => i.id === selectedId);
      if (!item) return;
      const step = e.shiftKey ? 10 : 2;
      const nudge: Record<string, [number, number]> = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, -step], ArrowDown: [0, step] };
      if (e.key === 'Backspace' || e.key === 'Delete') {
        deleteItem(item.id);
        setSelectedId(null);
      } else if (e.key === 'Escape') setSelectedId(null);
      else if (e.key === 'Enter' && item.type === 'text') setEditingId(item.id);
      else if (nudge[e.key] && !e.metaKey && !e.ctrlKey) {
        const [dx, dy] = nudge[e.key];
        updateItem(item.id, { x: item.x + dx, y: item.y + dy / k }, 'Move', `nudge:${item.id}`);
      } else return;
      e.preventDefault();
      e.stopPropagation();
    };
    // Capture phase, so arrow keys nudge the item instead of turning the page.
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [selectedId, editingId, items, setSelectedId, setEditingId, k]);

  const [dragOver, setDragOver] = useState(false);

  return (
    <div
      className={layer ? `decor-layer ${active ? 'is-active' : ''}` : 'journal-wrap'}
      ref={wrapRef}
      style={layer ? undefined : { height: paperH * scale }}
      aria-hidden={layer && !active ? true : undefined}
    >
      <div
        ref={pageRef}
        className={`${layer ? 'decor-page' : `journal-page page-bg-${background ?? 'grid'}`} ${dragOver ? 'is-drop' : ''}`}
        style={{ width: pageW, height: pageH, transform: `scale(${scale})`, ['--s' as string]: scale }}
        onPointerDown={() => {
          setSelectedId(null);
          setEditingId(null);
        }}
        onDragOver={(e) => {
          if (Array.from(e.dataTransfer.types).includes('Files')) {
            e.preventDefault();
            setDragOver(true);
          }
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          const files = Array.from(e.dataTransfer.files).filter((f) => f.type.startsWith('image/'));
          if (files.length) onDropFiles(files);
        }}
      >
        {header && <div className="journal-header">{header}</div>}
        {sorted.map((item) => {
          const geo = draft?.id === item.id ? { ...item, ...draft } : view(item);
          const selected = selectedId === item.id;
          const editing = editingId === item.id;
          return (
            <div
              key={item.id}
              data-item={item.id}
              className={`canvas-item ci-${item.type} ${selected ? 'is-selected' : ''} ${editing ? 'is-editing' : ''}`}
              style={{
                left: geo.x,
                top: geo.y,
                width: geo.w,
                height: item.type === 'text' ? undefined : geo.h,
                transform: `rotate(${geo.rot}deg)`,
                zIndex: item.z + 10
              }}
              onPointerDown={(e) => begin(e, item, 'move')}
              onPointerMove={move}
              onPointerUp={end}
              onPointerCancel={end}
              onDoubleClick={() => item.type === 'text' && setEditingId(item.id)}
            >
              <div {...fxStyle(item)}>
                <ItemBody item={item} editing={editing} onDoneEditing={() => setEditingId(null)} />
              </div>
              {selected && !editing && (
                <>
                  <span
                    className={`handle-resize ${item.type === 'text' ? 'is-width' : ''}`}
                    onPointerDown={(e) => begin(e, item, 'resize')}
                    onPointerMove={move}
                    onPointerUp={end}
                    onPointerCancel={end}
                    aria-hidden
                  />
                  <span className="handle-rotate" onPointerDown={(e) => begin(e, item, 'rotate')} onPointerMove={move} onPointerUp={end} onPointerCancel={end} aria-hidden />
                </>
              )}
            </div>
          );
        })}
        {!layer && items && items.length === 0 && <div className="journal-empty hand">Add text, photos, stickers or tape — or paste anything here.</div>}
      </div>
    </div>
  );
}

function clamp(v: number, min: number, max: number) {
  return Math.min(max, Math.max(min, v));
}

function ItemBody({ item, editing, onDoneEditing }: { item: CanvasItem; editing: boolean; onDoneEditing: () => void }) {
  switch (item.type) {
    case 'text':
      return <TextBody item={item} editing={editing} onDone={onDoneEditing} />;
    case 'image':
      return <ImageBody assetId={item.assetId} frame={item.frame ?? 'none'} />;
    case 'sticker':
      return <StickerBody assetId={item.assetId} />;
    case 'emoji':
      return (
        <div className="ci-emoji-glyph" style={{ fontSize: item.h * 0.8, lineHeight: `${item.h}px` }}>
          {item.text}
        </div>
      );
    case 'tape':
      return <div className="ci-tape-strip" style={{ background: tapeById(item.tape).background, clipPath: TAPE_CLIP }} />;
  }
}

function TextBody({ item, editing, onDone }: { item: CanvasItem; editing: boolean; onDone: () => void }) {
  const { handFont } = useSettings();
  const family = item.font ?? handFont;
  const style = {
    fontFamily: item.font ? fontStack(item.font) : 'var(--font-hand)',
    fontSize: (item.size ?? 40) * fontScale(family),
    color: item.color ?? 'var(--ink)',
    textAlign: item.align ?? 'left'
  } as const;
  const [text, setText] = useState(item.text ?? '');
  const ref = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    if (!editing) setText(item.text ?? '');
  }, [item.text, editing]);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = el.scrollHeight + 'px';
  }, [text, editing, item.size, item.font]);

  useEffect(() => {
    if (editing) {
      const el = ref.current;
      el?.focus();
      el?.setSelectionRange(el.value.length, el.value.length);
    }
  }, [editing]);

  if (editing) {
    return (
      <textarea
        ref={ref}
        className={`ci-text bg-${item.bg ?? 'none'}`}
        style={style}
        value={text}
        placeholder="Write something…"
        rows={1}
        onPointerDown={(e) => e.stopPropagation()}
        onChange={(e) => {
          setText(e.target.value);
          updateItem(item.id, { text: e.target.value }, 'Edit text', `text:${item.id}`);
        }}
        onBlur={() => {
          if (!text.trim()) deleteItem(item.id);
          onDone();
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') (e.target as HTMLTextAreaElement).blur();
        }}
      />
    );
  }
  return (
    <div className={`ci-text bg-${item.bg ?? 'none'}`} style={style}>
      {item.text || <span className="ci-placeholder">Write something…</span>}
    </div>
  );
}

function ImageBody({ assetId, frame }: { assetId?: string; frame: string }) {
  const url = useImageUrl(assetId);
  return (
    <div className={`ci-photo frame-${frame}`}>
      {url ? <img src={url} alt="" draggable={false} /> : <div className="ci-loading" />}
    </div>
  );
}

function StickerBody({ assetId }: { assetId?: string }) {
  const url = useImageUrl(assetId);
  return url ? <img className="ci-sticker-img" src={url} alt="" draggable={false} /> : <div className="ci-loading" />;
}
