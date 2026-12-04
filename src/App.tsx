import { useCallback, useEffect, useRef, useState, type TouchEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { addDays, addMonths, format, startOfMonth } from 'date-fns';
import { db, DEFAULT_SETTINGS, type Settings } from './db';
import { monthKey, parseKey, weekKeyOf, weekNumber, weekStartOf } from './dates';
import { SettingsContext, applySettings, useSettings } from './settings';
import { redo, undo, useHistory } from './history';
import { setMeta, unfinishedBefore } from './actions';
import { MonthView } from './components/MonthView';
import { WeekView } from './components/WeekView';
import { DaySheet } from './components/DaySheet';
import { SettingsSheet } from './components/SettingsSheet';
import { CarryOver } from './components/CarryOver';
import { JournalView } from './components/JournalView';
import { YearView } from './components/YearView';
import { SearchSheet, type SearchNav } from './components/SearchSheet';
import { neighbourPage, type PageRef } from './journal';
import { BookIcon, CalendarIcon, ChevronLeft, ChevronRight, GearIcon, RedoIcon, SearchIcon, UndoIcon, WeekIcon, YearIcon } from './components/icons';

type Route =
  | { view: 'year'; year: number }
  | { view: 'month'; month: string }
  | { view: 'week'; week: string }
  | { view: 'journal'; week: string }
  | { view: 'page'; id: string };

const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;

function readRoute(): Route {
  const [view, key] = location.hash.replace(/^#\/?/, '').split('/');
  if (view === 'week' && DAY_RE.test(key ?? '')) return { view: 'week', week: key };
  if (view === 'journal' && DAY_RE.test(key ?? '')) return { view: 'journal', week: key };
  if (view === 'page' && key) return { view: 'page', id: decodeURIComponent(key) };
  if (view === 'month' && /^\d{4}-\d{2}$/.test(key ?? '')) return { view: 'month', month: key };
  if (view === 'year' && /^\d{4}$/.test(key ?? '')) return { view: 'year', year: Number(key) };
  return { view: 'month', month: monthKey(new Date()) };
}

function routeHash(r: Route) {
  switch (r.view) {
    case 'year':
      return `#/year/${r.year}`;
    case 'month':
      return `#/month/${r.month}`;
    case 'week':
      return `#/week/${r.week}`;
    case 'journal':
      return `#/journal/${r.week}`;
    case 'page':
      return `#/page/${encodeURIComponent(r.id)}`;
  }
}

const refToRoute = (ref: PageRef): Route => (ref.kind === 'week' ? { view: 'journal', week: ref.week } : { view: 'page', id: ref.id });

export default function App() {
  const row = useLiveQuery(async () => (await db.settings.get('settings')) ?? null, []);
  if (row === undefined) return null; // still loading
  const settings: Settings = { ...DEFAULT_SETTINGS, ...(row ?? {}) };
  return (
    <SettingsContext.Provider value={settings}>
      <Shell />
    </SettingsContext.Provider>
  );
}

const isTyping = (el: Element | null) =>
  !!el && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || (el as HTMLElement).isContentEditable);

function Shell() {
  const settings = useSettings();
  const ws = settings.weekStart;
  const history = useHistory();

  const [route, setRouteState] = useState<Route>(readRoute);
  const [openDay, setOpenDay] = useState<string | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [carryWeek, setCarryWeek] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);

  useEffect(() => applySettings(settings), [settings]);

  // A free journal page belongs to the week it was added after.
  const freePage = useLiveQuery(() => (route.view === 'page' ? db.pages.get(route.id) : undefined), [route.view === 'page' ? route.id : '']);

  // Week links are stored by Monday; make sure the URL always uses that form.
  const weekKey =
    route.view === 'week' || route.view === 'journal'
      ? weekKeyOf(parseKey(route.week), ws)
      : route.view === 'page' && freePage?.anchorWeek
        ? freePage.anchorWeek
        : weekKeyOf(new Date(), ws);
  const pageRef: PageRef | null =
    route.view === 'journal' ? { kind: 'week', week: weekKey } : route.view === 'page' ? { kind: 'free', id: route.id } : null;
  const inJournal = pageRef !== null;
  // A week belongs to the month that holds most of its days (its 4th day).
  const weekMid = addDays(weekStartOf(parseKey(weekKey), ws), 3);
  const month =
    route.view === 'month' ? parseKey(route.month) : route.view === 'year' ? new Date(route.year, new Date().getFullYear() === route.year ? new Date().getMonth() : 0, 1) : startOfMonth(weekMid);

  const go = useCallback((r: Route) => {
    setRouteState(r);
    const h = routeHash(r);
    if (location.hash !== h) history_pushState(h);
  }, []);

  useEffect(() => {
    const onHash = () => setRouteState(readRoute());
    window.addEventListener('hashchange', onHash);
    window.addEventListener('popstate', onHash);
    if (!location.hash) history_replaceState(routeHash(readRoute()));
    return () => {
      window.removeEventListener('hashchange', onHash);
      window.removeEventListener('popstate', onHash);
    };
  }, []);

  const goMonth = (d: Date) => go({ view: 'month', month: monthKey(d) });
  const goYear = (y: number) => go({ view: 'year', year: y });
  const goWeek = (wk: string) => {
    setOpenDay(null);
    go({ view: 'week', week: wk });
  };

  const goJournal = (ref: PageRef) => {
    setOpenDay(null);
    go(refToRoute(ref));
  };
  const goWeekPage = (wk: string) => goJournal({ kind: 'week', week: wk });

  const step = (dir: 1 | -1) => {
    if (route.view === 'year') goYear(route.year + dir);
    else if (route.view === 'month') goMonth(addMonths(month, dir));
    else if (pageRef) neighbourPage(pageRef, dir).then(goJournal);
    else goWeek(weekKeyOf(addDays(parseKey(weekKey), 7 * dir), ws));
  };
  const today = () => {
    const now = weekKeyOf(new Date(), ws);
    if (route.view === 'year') goYear(new Date().getFullYear());
    else if (route.view === 'month') goMonth(new Date());
    else if (inJournal) goWeekPage(now);
    else goWeek(now);
  };

  const switchView = (v: 'year' | 'month' | 'week' | 'journal') => {
    const current = inJournal ? 'journal' : route.view;
    if (v === current) return;
    if (v === 'year') return goYear(month.getFullYear());
    if (v === 'month') return goMonth(route.view === 'year' ? month : weekMid);
    // From the month view, open this week if it's this month, else the month's first week.
    const wk = route.view === 'month' || route.view === 'year' ? (monthKey(new Date()) === monthKey(month) ? weekKeyOf(new Date(), ws) : weekKeyOf(month, ws)) : weekKey;
    if (v === 'week') goWeek(wk);
    else goWeekPage(wk);
  };
  const currentView = inJournal ? 'journal' : route.view;

  // Once per week, offer last week's unfinished to-dos.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const current = weekKeyOf(new Date(), ws);
      const seen = await db.meta.get('carryWeek');
      if (seen?.value === current) return;
      const list = await unfinishedBefore(current, ws);
      if (cancelled) return;
      if (list.length) setCarryWeek(current);
      else setMeta('carryWeek', current);
    })();
    return () => {
      cancelled = true;
    };
  }, [ws]);

  const closeCarry = () => {
    if (carryWeek === weekKeyOf(new Date(), ws)) setMeta('carryWeek', carryWeek);
    setCarryWeek(null);
  };

  // Keyboard: ⌘Z / ⇧⌘Z for undo/redo, ← → to move, T for today.
  const keyRef = useRef({ step, today, search: () => setSearching(true) });
  keyRef.current = { step, today, search: () => setSearching(true) };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      // While typing, the text box handles its own ⌘Z.
      if (isTyping(document.activeElement)) return;
      const mod = e.metaKey || e.ctrlKey;
      if ((mod && e.key.toLowerCase() === 'k') || (!mod && e.key === '/' && !document.body.classList.contains('sheet-open'))) {
        e.preventDefault();
        keyRef.current.search();
      } else if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
      } else if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
      } else if (!mod && !e.altKey && !document.body.classList.contains('sheet-open')) {
        if (e.key === 'ArrowLeft') keyRef.current.step(-1);
        else if (e.key === 'ArrowRight') keyRef.current.step(1);
        else if (e.key === 't') keyRef.current.today();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  // Swipe left/right on iPhone to change month or week.
  const touch = useRef<{ x: number; y: number; ok: boolean } | null>(null);
  const onTouchStart = (e: TouchEvent) => {
    const t = e.touches[0];
    const target = e.target as HTMLElement;
    touch.current = {
      x: t.clientX,
      y: t.clientY,
      ok: !target.closest('input, textarea, .handle, .month-tabs, .no-swipe, .canvas-item')
    };
  };
  const onTouchEnd = (e: TouchEvent) => {
    const s = touch.current;
    touch.current = null;
    if (!s?.ok) return;
    const t = e.changedTouches[0];
    const dx = t.clientX - s.x;
    const dy = t.clientY - s.y;
    if (Math.abs(dx) > 70 && Math.abs(dx) > Math.abs(dy) * 2) step(dx < 0 ? 1 : -1);
  };

  const title =
    route.view === 'year' ? (
      <>
        {route.year} <span className="muted-title">Year</span>
      </>
    ) : route.view === 'month' ? (
      <>
        {format(month, 'MMMM')} <span className="muted-title">{format(month, 'yyyy')}</span>
      </>
    ) : route.view === 'page' ? (
      <>
        {freePage?.title || 'Untitled page'} <span className="muted-title">Journal</span>
      </>
    ) : (
      <>
        Week {weekNumber(weekMid, ws)} <span className="muted-title">{route.view === 'journal' ? 'Journal' : format(weekMid, 'MMM yyyy')}</span>
      </>
    );
  const unit = route.view === 'year' ? 'year' : route.view === 'month' ? 'month' : inJournal ? 'page' : 'week';

  const searchNav: SearchNav = {
    day: (dk) => {
      goMonth(parseKey(dk));
      setOpenDay(dk);
    },
    week: (wk) => goWeek(weekKeyOf(parseKey(wk), ws)),
    month: (mk) => goMonth(parseKey(mk)),
    page: (id) => goJournal(id.startsWith('week:') ? { kind: 'week', week: id.slice(5) } : { kind: 'free', id }),
    year: goYear
  };

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          <span className="brand-mark">m</span>
          <span className="brand-word">Muse</span>
        </div>

        <div className="segmented view-switch" role="tablist" aria-label="View">
          {(['year', 'month', 'week', 'journal'] as const).map((v) => (
            <button key={v} role="tab" aria-selected={currentView === v} className={currentView === v ? 'is-active' : ''} onClick={() => switchView(v)}>
              {v === 'year' ? 'Year' : v === 'month' ? 'Month' : v === 'week' ? 'Week' : 'Journal'}
            </button>
          ))}
        </div>

        <div className="nav">
          <button className="icon-btn" onClick={() => step(-1)} aria-label={`Previous ${unit}`}>
            <ChevronLeft />
          </button>
          <button className="btn btn-ghost today-btn" onClick={today}>
            Today
          </button>
          <button className="icon-btn" onClick={() => step(1)} aria-label={`Next ${unit}`}>
            <ChevronRight />
          </button>
          <span className="nav-title">{title}</span>
        </div>

        <div className="tools">
          <button className="icon-btn" onClick={() => setSearching(true)} aria-label="Search" title="Search (⌘K)">
            <SearchIcon />
          </button>
          <button className="icon-btn" onClick={undo} disabled={!history.canUndo} aria-label="Undo" title={history.canUndo ? `Undo ${history.undoLabel.toLowerCase()} (⌘Z)` : 'Undo'}>
            <UndoIcon />
          </button>
          <button className="icon-btn" onClick={redo} disabled={!history.canRedo} aria-label="Redo" title={history.canRedo ? `Redo ${history.redoLabel.toLowerCase()} (⇧⌘Z)` : 'Redo'}>
            <RedoIcon />
          </button>
          <button className="icon-btn desktop-only" onClick={() => setSettingsOpen(true)} aria-label="Settings">
            <GearIcon />
          </button>
        </div>
      </header>

      <main className="desk" onTouchStart={onTouchStart} onTouchEnd={onTouchEnd}>
        {pageRef ? (
          <JournalView pageRef={pageRef} onGo={goJournal} onOpenWeek={goWeek} />
        ) : (
          <div className={`paper paper-${route.view}`}>
            {route.view === 'year' ? (
              <YearView year={route.year} onOpenDay={setOpenDay} onYear={goYear} />
            ) : route.view === 'month' ? (
              <MonthView month={month} onMonth={goMonth} onOpenDay={setOpenDay} onOpenWeek={goWeekPage} />
            ) : (
              <WeekView weekKey={weekKey} onWeek={goWeek} onOpenMonth={goMonth} onCarry={setCarryWeek} onOpenJournal={goWeekPage} />
            )}
          </div>
        )}
      </main>

      <nav className="bottom-nav" aria-label="Main">
        <button className={currentView === 'year' ? 'is-active' : ''} onClick={() => switchView('year')}>
          <YearIcon />
          Year
        </button>
        <button className={currentView === 'month' ? 'is-active' : ''} onClick={() => switchView('month')}>
          <CalendarIcon />
          Month
        </button>
        <button className={currentView === 'week' ? 'is-active' : ''} onClick={() => switchView('week')}>
          <WeekIcon />
          Week
        </button>
        <button className={currentView === 'journal' ? 'is-active' : ''} onClick={() => switchView('journal')}>
          <BookIcon />
          Journal
        </button>
        <button className={settingsOpen ? 'is-active' : ''} onClick={() => setSettingsOpen(true)}>
          <GearIcon />
          Settings
        </button>
      </nav>

      {openDay && <DaySheet dateKey={openDay} onClose={() => setOpenDay(null)} onOpenWeek={goWeek} />}
      {searching && <SearchSheet onClose={() => setSearching(false)} nav={searchNav} />}
      {settingsOpen && <SettingsSheet onClose={() => setSettingsOpen(false)} />}
      {carryWeek && <CarryOver weekKey={carryWeek} onClose={closeCarry} />}
    </div>
  );
}

function history_pushState(hash: string) {
  window.history.pushState(null, '', hash);
}
function history_replaceState(hash: string) {
  window.history.replaceState(null, '', hash);
}
