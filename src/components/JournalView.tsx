import { useCallback, useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format, isSameMonth } from 'date-fns';
import { db, type Page, type PageBackground, type PageShape } from '../db';
import { addFreePage, deleteItem, neighbourPage, deletePage, pageSize, setPageBackground, setPageShape, setPageTitle, shapeOf, weekPageId, type PageRef } from '../journal';
import { useAdders } from './useAdders';
import { pickFiles } from '../images';
import { weekDays, weekKeyOf, weekNumber } from '../dates';
import { useSettings } from '../settings';
import { Canvas } from './Canvas';
import { SelectionBar } from './SelectionBar';
import { StickerPicker, type Pick } from './StickerPicker';
import { ActionList, Sheet } from './Sheet';
import { InlineText } from './Fields';

const BACKGROUNDS: { id: PageBackground; name: string }[] = [
  { id: 'grid', name: 'Grid' },
  { id: 'dots', name: 'Dots' },
  { id: 'lined', name: 'Lined' },
  { id: 'plain', name: 'Plain' }
];

export function JournalView({
  pageRef,
  onGo,
  onOpenWeek
}: {
  pageRef: PageRef;
  onGo: (ref: PageRef) => void;
  onOpenWeek: (wk: string) => void;
}) {
  const { weekStart: ws, journalShape } = useSettings();
  const pageId = pageRef.kind === 'week' ? weekPageId(pageRef.week) : pageRef.id;
  const page = useLiveQuery(() => db.pages.get(pageId).then((p) => p ?? null), [pageId]);
  const shape = shapeOf(page, journalShape);
  const dims = pageSize(shape);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [picker, setPicker] = useState<null | 'mine' | 'tape'>(null);
  const [menu, setMenu] = useState(false);
  const [contents, setContents] = useState(false);
  const [toast, setToast] = useState('');
  // On a laptop: the whole page on screen ('page'), or as wide as the window ('width').
  const [zoom, setZoom] = useState<'page' | 'width'>(() => (localStorage.getItem('muse.journalZoom') === 'width' ? 'width' : 'page'));
  const toggleZoom = () =>
    setZoom((z) => {
      const next = z === 'page' ? 'width' : 'page';
      localStorage.setItem('muse.journalZoom', next);
      return next;
    });
  const turn = (dir: 1 | -1) => neighbourPage(pageRef, dir).then(onGo);

  const selected = useLiveQuery(() => (selectedId ? db.items.get(selectedId) : undefined), [selectedId]);

  useEffect(() => {
    setSelectedId(null);
    setEditingId(null);
    // Leaving a page: drop text boxes that were never written in.
    return () => {
      db.items
        .where('pageId')
        .equals(pageId)
        .filter((i) => i.type === 'text' && !i.text?.trim())
        .primaryKeys()
        .then((ids) => ids.forEach((id) => deleteItem(id)));
    };
  }, [pageId]);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(''), 2600);
    return () => clearTimeout(t);
  }, [toast]);

  /** The middle of the part of the page you can see, in page units. */
  const visibleCenter = useCallback(() => {
    const el = document.querySelector<HTMLElement>('.journal-page');
    if (!el) return { x: dims.w / 2, y: dims.h / 3 };
    const r = el.getBoundingClientRect();
    const scale = r.width / dims.w;
    const top = Math.max(r.top, 60);
    const bottom = Math.min(r.bottom, window.innerHeight - 80);
    const y = ((top + bottom) / 2 - r.top) / scale;
    return { x: dims.w / 2, y: Math.min(dims.h - 200, Math.max(200, y)) };
  }, [dims.w, dims.h]);

  const { addText, addImages, addPick: add, pasteButton } = useAdders({
    pageId,
    pageW: dims.w,
    center: visibleCenter,
    onAdded: (ids, edit) => {
      setSelectedId(ids[ids.length - 1] ?? null);
      if (edit) setEditingId(ids[0]);
    },
    toast: setToast
  });
  const addPick = (p: Pick) => {
    setPicker(null);
    add(p);
  };

  const header =
    pageRef.kind === 'week' ? (
      <WeekHeader weekKey={pageRef.week} ws={ws} onOpenWeek={onOpenWeek} />
    ) : page ? (
      <div className="free-header" onPointerDown={(e) => e.stopPropagation()}>
        <InlineText className="free-title" value={page.title || ''} ariaLabel="Page title" onChange={(v) => setPageTitle(page.id, v)} onEmpty={() => setPageTitle(page.id, '')} />
        {!page.title && <span className="free-title-hint">Untitled page</span>}
      </div>
    ) : null;

  if (pageRef.kind === 'free' && page === null) {
    return (
      <div className="journal-missing">
        <p className="hint">This page was deleted.</p>
        <button className="btn" onClick={() => onGo({ kind: 'week', week: weekKeyOf(new Date(), ws) })}>
          Go to this week’s page
        </button>
      </div>
    );
  }

  return (
    <div className={`journal-view zoom-${zoom} is-${shape}`}>
      <div className="journal-toolbar no-swipe">
        <button className="tool-btn" onClick={() => addText()}>
          <span className="tool-ico">T</span>Text
        </button>
        <button className="tool-btn" onClick={async () => addImages(await pickFiles(true))}>
          <span className="tool-ico">▢</span>Photo
        </button>
        <button className="tool-btn" onClick={() => setPicker('mine')}>
          <span className="tool-ico">✿</span>Sticker
        </button>
        <button className="tool-btn" onClick={() => setPicker('tape')}>
          <span className="tool-ico tape-ico" />Tape
        </button>
        <button className="tool-btn" onClick={pasteButton}>
          <span className="tool-ico">⎘</span>Paste
        </button>
        <span className="tool-sep" />
        <button
          className="tool-btn"
          onClick={async () => {
            const id = await addFreePage(pageRef, shape);
            onGo({ kind: 'free', id });
          }}
        >
          <span className="tool-ico">+</span>Add page
        </button>
        <button className="tool-btn" onClick={() => setContents(true)}>
          <span className="tool-ico">☰</span>Pages
        </button>
        <button className="tool-btn" onClick={() => setMenu(true)}>
          <span className="tool-ico">⋯</span>Page
        </button>
        <button className="tool-btn zoom-btn" onClick={toggleZoom} title={zoom === 'page' ? 'Make the page as wide as the window' : 'Show the whole page'}>
          <span className="tool-ico">{zoom === 'page' ? '⤢' : '⤡'}</span>
          {zoom === 'page' ? 'Zoom in' : 'Whole page'}
        </button>
      </div>

      <button className="page-turn page-prev" onClick={() => turn(-1)} aria-label="Previous page">
        ‹
      </button>

      {page !== undefined && (
      <Canvas
        key={shape}
        pageId={pageId}
        pageW={dims.w}
        pageH={dims.h}
        background={page?.background ?? 'grid'}
        header={header}
        selectedId={selectedId}
        setSelectedId={setSelectedId}
        editingId={editingId}
        setEditingId={setEditingId}
        onDropFiles={addImages}
      />
      )}

      <button className="page-turn page-next" onClick={() => turn(1)} aria-label="Next page">
        ›
      </button>

      {selected && !editingId && <SelectionBar item={selected} onDeselect={() => setSelectedId(null)} onEdit={() => setEditingId(selected.id)} />}

      {toast && (
        <div className="toast" role="status">
          {toast}
        </div>
      )}

      {picker && <StickerPicker initialTab={picker} onPick={addPick} onClose={() => setPicker(null)} />}

      {menu && (
        <Sheet title="Page" onClose={() => setMenu(false)} size="sm">
          <h3 className="label">Shape</h3>
          <div className="shape-options">
            {(
              [
                ['portrait', 'Portrait', 'Tall, like a notebook'],
                ['landscape', 'Landscape', 'Wide, fills a laptop screen']
              ] as [PageShape, string, string][]
            ).map(([id, name, hint]) => (
              <button key={id} className={`shape-option ${shape === id ? 'is-active' : ''}`} onClick={() => setPageShape(pageId, id)} aria-pressed={shape === id}>
                <span className={`shape-thumb is-${id}`} />
                <span className="shape-name">{name}</span>
                <span className="shape-hint">{hint}</span>
              </button>
            ))}
          </div>
          <h3 className="label">Paper</h3>
          <div className="paper-options">
            {BACKGROUNDS.map((b) => (
              <button
                key={b.id}
                className={`paper-option page-bg-${b.id} ${(page?.background ?? 'grid') === b.id ? 'is-active' : ''}`}
                onClick={() => setPageBackground(pageId, b.id)}
              >
                <span>{b.name}</span>
              </button>
            ))}
          </div>
          {pageRef.kind === 'free' && (
            <>
              <h3 className="label">This page</h3>
              <ActionList>
                <button
                  className="action danger"
                  onClick={async () => {
                    const prev = page?.anchorWeek;
                    await deletePage(pageId);
                    setMenu(false);
                    if (prev) onGo({ kind: 'week', week: prev });
                  }}
                >
                  Delete page
                </button>
              </ActionList>
              <p className="hint">You can undo this with ⌘Z or the undo button.</p>
            </>
          )}
        </Sheet>
      )}

      {contents && (
        <PagesSheet
          current={pageId}
          ws={ws}
          onClose={() => setContents(false)}
          onGo={(r) => {
            setContents(false);
            onGo(r);
          }}
        />
      )}
    </div>
  );
}

function WeekHeader({ weekKey, ws, onOpenWeek }: { weekKey: string; ws: 0 | 1; onOpenWeek: (wk: string) => void }) {
  const days = weekDays(weekKey, ws);
  const first = days[0];
  const last = days[6];
  const range = isSameMonth(first, last) ? `${format(first, 'd')} – ${format(last, 'd MMMM yyyy')}` : `${format(first, 'd MMM')} – ${format(last, 'd MMM yyyy')}`;
  return (
    <div className="week-page-header">
      <div className="wph-title">Week {weekNumber(days[3], ws)}</div>
      <div className="wph-range">{range}</div>
      <button className="wph-link" onPointerDown={(e) => e.stopPropagation()} onClick={() => onOpenWeek(weekKey)}>
        Week plan →
      </button>
    </div>
  );
}

function PagesSheet({ current, ws, onClose, onGo }: { current: string; ws: 0 | 1; onClose: () => void; onGo: (r: PageRef) => void }) {
  const data = useLiveQuery(async () => {
    const pages = await db.pages.toArray();
    const used = new Set((await db.items.orderBy('pageId').uniqueKeys()) as string[]);
    return { pages, used };
  }, []);

  const list = useMemo(() => {
    if (!data) return [];
    const rows: { ref: PageRef; id: string; sortKey: string; title: string; sub: string }[] = [];
    for (const p of data.pages as Page[]) {
      if (p.kind === 'week' && p.weekKey) {
        if (!data.used.has(p.id)) continue;
        const d = weekDays(p.weekKey, ws);
        rows.push({ ref: { kind: 'week', week: p.weekKey }, id: p.id, sortKey: `${p.weekKey}|0`, title: `Week ${weekNumber(d[3], ws)}`, sub: `${format(d[0], 'd MMM')} – ${format(d[6], 'd MMM yyyy')}` });
      } else if (p.kind === 'free' && p.anchorWeek) {
        rows.push({
          ref: { kind: 'free', id: p.id },
          id: p.id,
          sortKey: `${p.anchorWeek}|1|${String(p.order + 1e6).padStart(12, '0')}`,
          title: p.title || 'Untitled page',
          sub: `After week of ${format(weekDays(p.anchorWeek, ws)[0], 'd MMM yyyy')}`
        });
      }
    }
    return rows.sort((a, b) => (a.sortKey < b.sortKey ? 1 : -1));
  }, [data, ws]);

  return (
    <Sheet title="Journal pages" onClose={onClose} size="sm">
      {list.length === 0 ? (
        <p className="hint">Pages you’ve added things to will be listed here, newest first.</p>
      ) : (
        <div className="pages-list">
          {list.map((r) => (
            <button key={r.id} className={`pages-row ${r.id === current ? 'is-current' : ''}`} onClick={() => onGo(r.ref)}>
              <span className="pages-title">{r.title}</span>
              <span className="pages-sub">{r.sub}</span>
            </button>
          ))}
        </div>
      )}
    </Sheet>
  );
}
