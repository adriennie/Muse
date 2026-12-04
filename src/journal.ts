import { addDays } from 'date-fns';
import { db, uid, type CanvasItem, type DayPhoto, type ItemFx, type Page, type PageBackground, type PageShape, type Settings, DEFAULT_SETTINGS } from './db';
import { mutate, type Tx } from './history';
import { dayKey, parseKey } from './dates';

export const PAGE_W = 1000;
export const PAGE_H = 1400;

/** Page size in units: portrait is 1000 × 1400, landscape is the same paper turned sideways. */
export const pageSize = (shape: PageShape = 'portrait') => (shape === 'landscape' ? { w: PAGE_H, h: PAGE_W } : { w: PAGE_W, h: PAGE_H });

/**
 * A page's shape. A page that exists keeps its own (old pages are portrait);
 * a week page not started yet uses the shape chosen in Settings.
 */
export const shapeOf = (page: Page | null | undefined, fallback: PageShape = 'portrait'): PageShape => (page ? page.orientation ?? 'portrait' : fallback);

export const weekPageId = (weekKey: string) => `week:${weekKey}`;
export const nextWeek = (wk: string, dir: 1 | -1) => dayKey(addDays(parseKey(wk), 7 * dir));

/** Where a journal page is: a week's page, or a free page. */
export type PageRef = { kind: 'week'; week: string } | { kind: 'free'; id: string };

async function freePagesAfter(week: string): Promise<Page[]> {
  return (await db.pages.where('anchorWeek').equals(week).toArray()).filter((p) => p.kind === 'free').sort((a, b) => a.order - b.order);
}

/** The page before or after this one: week pages in order, with free pages tucked in after their week. */
export async function neighbourPage(ref: PageRef, dir: 1 | -1): Promise<PageRef> {
  if (ref.kind === 'week') {
    if (dir === 1) {
      const free = await freePagesAfter(ref.week);
      return free.length ? { kind: 'free', id: free[0].id } : { kind: 'week', week: nextWeek(ref.week, 1) };
    }
    const prev = nextWeek(ref.week, -1);
    const free = await freePagesAfter(prev);
    return free.length ? { kind: 'free', id: free[free.length - 1].id } : { kind: 'week', week: prev };
  }
  const page = await db.pages.get(ref.id);
  if (!page?.anchorWeek) return { kind: 'week', week: dayKey(new Date()) };
  const free = await freePagesAfter(page.anchorWeek);
  const i = free.findIndex((p) => p.id === page.id) + dir;
  if (i >= 0 && i < free.length) return { kind: 'free', id: free[i].id };
  return { kind: 'week', week: dir === 1 ? nextWeek(page.anchorWeek, 1) : page.anchorWeek };
}

/** Adds a blank free page right after the current one and returns its id. */
export async function addFreePage(after: PageRef, orientation: PageShape = 'portrait'): Promise<string> {
  let anchorWeek: string;
  let order: number;
  if (after.kind === 'week') {
    anchorWeek = after.week;
    const free = await freePagesAfter(anchorWeek);
    order = free.length ? free[0].order - 1 : 0;
  } else {
    const cur = await db.pages.get(after.id);
    anchorWeek = cur?.anchorWeek ?? dayKey(new Date());
    const free = await freePagesAfter(anchorWeek);
    const i = free.findIndex((p) => p.id === after.id);
    const nextOrder = free[i + 1]?.order;
    order = nextOrder === undefined ? (cur?.order ?? 0) + 1 : ((cur?.order ?? 0) + nextOrder) / 2;
  }
  const page: Page = { id: uid(), kind: 'free', anchorWeek, order, title: '', background: 'grid', orientation, createdAt: Date.now() };
  await mutate('Add page', (tx) => tx.put('pages', page));
  return page.id;
}

export const deletePage = (id: string) =>
  mutate('Delete page', async (tx) => {
    const items = await db.items.where('pageId').equals(id).toArray();
    for (const it of items) await tx.del('items', it.id);
    await tx.del('pages', id);
  });

async function ensurePage(tx: Tx, pageId: string) {
  if (await tx.get('pages', pageId)) return;
  if (pageId.startsWith('week:')) {
    const weekKey = pageId.slice(5);
    const settings = await tx.get<Settings>('settings', 'settings');
    const page: Page = { id: pageId, kind: 'week', weekKey, order: 0, background: 'grid', orientation: settings?.journalShape ?? DEFAULT_SETTINGS.journalShape, createdAt: Date.now() };
    await tx.put('pages', page);
  }
}

export const setPageBackground = (pageId: string, background: PageBackground) =>
  mutate('Page style', async (tx) => {
    await ensurePage(tx, pageId);
    const cur = await tx.get<Page>('pages', pageId);
    if (cur) await tx.put('pages', { ...cur, background });
  });

/** Turn a page sideways (or back). Everything on it keeps its place relative to the page. */
export async function setPageShape(pageId: string, orientation: PageShape) {
  const items = await db.items.where('pageId').equals(pageId).toArray();
  await mutate('Page shape', async (tx) => {
    await ensurePage(tx, pageId);
    const cur = await tx.get<Page>('pages', pageId);
    if (!cur) return;
    const from = pageSize(cur.orientation);
    const to = pageSize(orientation);
    if (from.w === to.w) return;
    await tx.put('pages', { ...cur, orientation });
    for (const it of items) {
      const cx = ((it.x + it.w / 2) / from.w) * to.w;
      const cy = ((it.y + it.h / 2) / from.h) * to.h;
      await tx.put('items', { ...it, x: cx - it.w / 2, y: cy - it.h / 2 });
    }
  });
}

export const setPageTitle = (pageId: string, title: string) =>
  mutate(
    'Rename page',
    async (tx) => {
      const cur = await tx.get<Page>('pages', pageId);
      if (cur && cur.title !== title) await tx.put('pages', { ...cur, title });
    },
    { coalesce: `title:${pageId}` }
  );

/* ---------- Items ---------- */

export type NewItem = Omit<CanvasItem, 'id' | 'pageId' | 'z' | 'createdAt'>;

export async function addItems(pageId: string, items: NewItem[]): Promise<string[]> {
  const existing = await db.items.where('pageId').equals(pageId).toArray();
  let z = existing.reduce((m, i) => Math.max(m, i.z), 0);
  const ids: string[] = [];
  await mutate(items.length > 1 ? 'Add items' : 'Add item', async (tx) => {
    await ensurePage(tx, pageId);
    for (const it of items) {
      const row: CanvasItem = { ...it, id: uid(), pageId, z: ++z, createdAt: Date.now() };
      ids.push(row.id);
      await tx.put('items', row);
    }
  });
  return ids;
}

export const updateItem = (id: string, patch: Partial<CanvasItem>, label = 'Edit item', coalesce?: string) =>
  mutate(
    label,
    async (tx) => {
      const cur = await tx.get<CanvasItem>('items', id);
      if (cur) await tx.put('items', { ...cur, ...patch });
    },
    { coalesce }
  );

/** Change some of an item's effects; pass null to clear them all. */
export const setItemFx = (id: string, patch: ItemFx | null, label = 'Effect', coalesce?: string) =>
  mutate(
    label,
    async (tx) => {
      const cur = await tx.get<CanvasItem>('items', id);
      if (cur) await tx.put('items', { ...cur, fx: patch ? { ...cur.fx, ...patch } : undefined });
    },
    { coalesce }
  );

export const deleteItem = (id: string) => mutate('Delete item', (tx) => tx.del('items', id));

export async function duplicateItem(id: string) {
  const cur = await db.items.get(id);
  if (!cur) return;
  const { id: _id, pageId, z: _z, createdAt: _c, ...rest } = cur;
  return (await addItems(pageId, [{ ...rest, x: cur.x + 30, y: cur.y + 30 }]))[0];
}

export async function restack(id: string, where: 'front' | 'back') {
  const cur = await db.items.get(id);
  if (!cur) return;
  const all = await db.items.where('pageId').equals(cur.pageId).toArray();
  const z = where === 'front' ? all.reduce((m, i) => Math.max(m, i.z), 0) + 1 : all.reduce((m, i) => Math.min(m, i.z), 0) - 1;
  await updateItem(id, { z }, where === 'front' ? 'Bring to front' : 'Send to back');
}

/* ---------- Stickers & photo of the day ---------- */

export const saveSticker = (assetId: string) =>
  mutate('Save sticker', (tx) => tx.put('stickers', { id: uid(), assetId, createdAt: Date.now() }));

export const deleteSticker = (id: string) => mutate('Delete sticker', (tx) => tx.del('stickers', id));

export const setDayPhoto = (dk: string, assetId: string) =>
  mutate('Photo of the day', (tx) => tx.put('dayPhotos', { id: dk, assetId } satisfies DayPhoto));

export const removeDayPhoto = (dk: string) => mutate('Remove photo', (tx) => tx.del('dayPhotos', dk));
