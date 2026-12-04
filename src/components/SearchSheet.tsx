import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { format } from 'date-fns';
import { db } from '../db';
import { parseKey } from '../dates';
import { describeRule } from '../recurrence';
import { Sheet } from './Sheet';

export interface SearchNav {
  day: (dk: string) => void;
  week: (wk: string) => void;
  month: (mk: string) => void;
  page: (pageId: string) => void;
  year: (y: number) => void;
}

interface Hit {
  id: string;
  group: string;
  text: string;
  where: string;
  done?: boolean;
  go: () => void;
}

const GROUPS = ['To-dos', 'Plans', 'Notes', 'Journal', 'Goals', 'Habits'];

const whereFor = (scope: string, key: string) =>
  scope === 'day' ? format(parseKey(key), 'EEE d MMM yyyy') : scope === 'week' ? `Week of ${format(parseKey(key), 'd MMM yyyy')}` : format(parseKey(key), 'MMMM yyyy');

const NOTE_FIELDS: Record<string, string> = { note: 'Day note', goal: 'Weekly goal', focus: 'Monthly focus', notes: 'Month notes' };

async function search(q: string, nav: SearchNav): Promise<Hit[]> {
  const needle = q.trim().toLowerCase();
  if (needle.length < 2) return [];
  const has = (s?: string) => !!s && s.toLowerCase().includes(needle);
  const openKey = (scope: string, key: string) => () => (scope === 'day' ? nav.day(key) : scope === 'week' ? nav.week(key) : nav.month(key));
  const hits: Hit[] = [];

  const [todos, recs, notes, items, pages, goals, steps, habits, plans] = await Promise.all([
    db.todos.filter((t) => has(t.text)).toArray(),
    db.recurrences.filter((r) => has(r.text)).toArray(),
    db.notes.filter((n) => has(n.text)).toArray(),
    db.items.filter((i) => i.type === 'text' && has(i.text)).toArray(),
    db.pages.filter((p) => has(p.title)).toArray(),
    db.goals.filter((g) => has(g.title)).toArray(),
    db.goalSteps.filter((s) => has(s.text)).toArray(),
    db.habits.filter((h) => has(h.name)).toArray(),
    db.plans.filter((p) => has(p.title)).toArray()
  ]);

  for (const t of todos.sort((a, b) => b.key.localeCompare(a.key)))
    hits.push({ id: t.id, group: 'To-dos', text: t.text, where: whereFor(t.scope, t.key) + (t.list === 'priority' ? ' · priority' : ''), done: t.done, go: openKey(t.scope, t.key) });
  for (const r of recs) hits.push({ id: r.id, group: 'To-dos', text: r.text, where: describeRule(r), go: () => nav.day(r.startDate) });

  for (const p of plans.sort((a, b) => b.start.localeCompare(a.start)))
    hits.push({
      id: p.id,
      group: 'Plans',
      text: p.title,
      where: p.start === p.end ? format(parseKey(p.start), 'EEE d MMM yyyy') : `${format(parseKey(p.start), 'd MMM')} – ${format(parseKey(p.end), 'd MMM yyyy')}`,
      go: () => nav.month(p.start.slice(0, 7))
    });

  for (const n of notes.sort((a, b) => b.id.localeCompare(a.id))) {
    const [scope, key, field] = n.id.split(':');
    hits.push({ id: n.id, group: 'Notes', text: n.text, where: `${NOTE_FIELDS[field] ?? 'Note'} · ${whereFor(scope, key)}`, go: openKey(scope, key) });
  }

  const pageTitle = new Map<string, string>();
  const allPages = await db.pages.toArray();
  for (const p of allPages) pageTitle.set(p.id, p.kind === 'week' && p.weekKey ? `Journal · week of ${format(parseKey(p.weekKey), 'd MMM yyyy')}` : `Journal · ${p.title || 'Untitled page'}`);
  const pageLabel = (id: string) => pageTitle.get(id) ?? (id.startsWith('week:') ? `Journal · week of ${format(parseKey(id.slice(5)), 'd MMM yyyy')}` : 'Journal');
  for (const p of pages) hits.push({ id: p.id, group: 'Journal', text: p.title!, where: 'Page title', go: () => nav.page(p.id) });
  for (const i of items) {
    // Text on a month page's Decorate layer: id 'month:yyyy-MM' or 'month:yyyy-MM:notes'.
    const mk = i.pageId.startsWith('month:') ? i.pageId.slice(6, 13) : null;
    if (mk) hits.push({ id: i.id, group: 'Notes', text: i.text!, where: `Decoration · ${format(parseKey(mk), 'MMMM yyyy')}`, go: () => nav.month(mk) });
    else hits.push({ id: i.id, group: 'Journal', text: i.text!, where: pageLabel(i.pageId), go: () => nav.page(i.pageId) });
  }

  for (const g of goals) hits.push({ id: g.id, group: 'Goals', text: `${g.emoji} ${g.title}`, where: `${g.year} goal`, go: () => nav.year(g.year) });
  const goalById = new Map((await db.goals.toArray()).map((g) => [g.id, g]));
  for (const s of steps) {
    const g = goalById.get(s.goalId);
    hits.push({ id: s.id, group: 'Goals', text: s.text, where: `Step of ${g?.title ?? 'a goal'}${s.month ? ` · ${format(parseKey(s.month), 'MMM')}` : ''}`, done: s.done, go: () => (s.month ? nav.month(s.month) : nav.year(g?.year ?? new Date().getFullYear())) });
  }
  for (const h of habits) hits.push({ id: h.id, group: 'Habits', text: `${h.emoji} ${h.name}`, where: 'Habit', go: () => nav.year(new Date().getFullYear()) });

  return hits;
}

/** Find any to-do, note, journal text, goal or habit. */
export function SearchSheet({ onClose, nav }: { onClose: () => void; nav: SearchNav }) {
  const [q, setQ] = useState('');
  const query = useDeferredValue(q);
  const navRef = useRef(nav);
  navRef.current = nav;
  const hits = useLiveQuery(() => search(query, navRef.current), [query]);
  const [active, setActive] = useState(0);
  useEffect(() => setActive(0), [query]);

  const open = (h: Hit) => {
    onClose();
    h.go();
  };

  const ordered = GROUPS.flatMap((g) => (hits ?? []).filter((h) => h.group === g));

  return (
    <Sheet title="Search" onClose={onClose} size="md">
      <input
        className="search-input"
        type="search"
        autoFocus
        placeholder="Search to-dos, plans, notes, journal, goals…"
        value={q}
        onChange={(e) => setQ(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault();
            setActive((a) => Math.min(ordered.length - 1, a + 1));
          } else if (e.key === 'ArrowUp') {
            e.preventDefault();
            setActive((a) => Math.max(0, a - 1));
          } else if (e.key === 'Enter' && ordered[active]) open(ordered[active]);
        }}
        aria-label="Search"
      />
      {query.trim().length >= 2 && hits && ordered.length === 0 && <p className="hint search-empty">Nothing found for “{query.trim()}”.</p>}
      {query.trim().length < 2 && <p className="hint search-empty">Type at least two letters. Tip: press / or ⌘K to search from anywhere.</p>}
      <div className="search-results">
        {GROUPS.map((g) => {
          const list = ordered.filter((h) => h.group === g);
          if (!list.length) return null;
          return (
            <section key={g}>
              <h3 className="label">
                {g} <span className="muted-count">{list.length}</span>
              </h3>
              {list.slice(0, 30).map((h) => {
                const i = ordered.indexOf(h);
                return (
                  <button key={h.group + h.id} className={`search-hit ${i === active ? 'is-active' : ''}`} onClick={() => open(h)} onMouseEnter={() => setActive(i)}>
                    <span className={`search-text hand ${h.done ? 'is-done' : ''}`}>
                      <Highlight text={h.text} q={query.trim()} />
                    </span>
                    <span className="search-where">{h.where}</span>
                  </button>
                );
              })}
            </section>
          );
        })}
      </div>
    </Sheet>
  );
}

/** Show a short window of text around the match, with the match marked. */
function Highlight({ text, q }: { text: string; q: string }) {
  const flat = text.replace(/\s+/g, ' ');
  const i = flat.toLowerCase().indexOf(q.toLowerCase());
  if (i < 0) return <>{flat.slice(0, 90)}</>;
  const start = Math.max(0, i - 30);
  const end = Math.min(flat.length, i + q.length + 50);
  return (
    <>
      {start > 0 && '…'}
      {flat.slice(start, i)}
      <mark>{flat.slice(i, i + q.length)}</mark>
      {flat.slice(i + q.length, end)}
      {end < flat.length && '…'}
    </>
  );
}
