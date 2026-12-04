import { useEffect } from 'react';
import { db } from '../db';
import { PAGE_W, addItems, type NewItem } from '../journal';
import { importImage, readClipboard, readPasteEvent } from '../images';
import type { Pick } from './StickerPicker';

/**
 * Adding text, photos, stickers and tape to a canvas, plus ⌘V pasting.
 * Shared by journal pages and the month page's Decorate mode.
 */
export function useAdders({
  pageId,
  center,
  size = 1,
  toStoredY = (y) => y,
  pasteEnabled = true,
  pageW = PAGE_W,
  onAdded,
  toast
}: {
  pageId: string;
  /** Where new things go, in on-screen page units. */
  center: () => { x: number; y: number };
  /** Scale for new things (smaller on the month page). */
  size?: number;
  toStoredY?: (y: number) => number;
  pasteEnabled?: boolean;
  pageW?: number;
  onAdded: (ids: string[], edit: boolean) => void;
  toast: (msg: string) => void;
}) {
  const place = async (items: NewItem[], edit = false) => {
    // Scatter new things a little so they don't pile up exactly on top of each other.
    const jx = (Math.random() - 0.5) * 220 * size;
    const jy = (Math.random() - 0.5) * 140 * size;
    const ids = await addItems(
      pageId,
      items.map((it) => ({ ...it, x: Math.min(pageW - it.w * 0.5, Math.max(-it.w * 0.3, it.x + jx)), y: toStoredY(it.y + jy) }))
    );
    onAdded(ids, edit);
  };

  const addText = (text = '') => {
    const c = center();
    const w = 360 * size;
    place([{ type: 'text', x: c.x - w / 2, y: c.y - 40 * size, w, h: 80 * size, rot: 0, text, size: Math.round(40 * Math.max(size, 0.6)), bg: 'none', align: 'left' }], !text);
  };

  const addImages = async (blobs: Blob[]) => {
    if (!blobs.length) return;
    toast(blobs.length > 1 ? `Adding ${blobs.length} photos…` : 'Adding photo…');
    const c = center();
    const items: NewItem[] = [];
    for (const [i, b] of blobs.entries()) {
      try {
        const img = await importImage(b);
        const s = Math.min((420 * size) / img.w, (420 * size) / img.h);
        const w = img.w * s;
        const h = img.h * s;
        items.push({ type: 'image', assetId: img.id, x: c.x - w / 2 + i * 36 * size, y: c.y - h / 2 + i * 36 * size, w, h, rot: (i % 2 ? 1 : -1) * 2, frame: 'none' });
      } catch {
        toast('One picture couldn’t be opened.');
      }
    }
    if (items.length) {
      await place(items);
      toast('');
    }
  };

  const addPick = async (p: Pick) => {
    const c = center();
    if (p.kind === 'emoji') {
      const e = 140 * size;
      return place([{ type: 'emoji', text: p.text, x: c.x - e / 2, y: c.y - e / 2, w: e, h: e, rot: 0 }]);
    }
    if (p.kind === 'tape') return place([{ type: 'tape', tape: p.tape, x: c.x - 160 * size, y: c.y - 26 * size, w: 320 * size, h: 52 * size, rot: -4 }]);
    const asset = await db.assets.get(p.assetId);
    const box = 240 * size;
    const s = asset ? Math.min(box / asset.w, box / asset.h) : 1;
    const w = asset ? asset.w * s : box;
    const h = asset ? asset.h * s : box;
    return place([{ type: 'sticker', assetId: p.assetId, x: c.x - w / 2, y: c.y - h / 2, w, h, rot: 0 }]);
  };

  // ⌘V anywhere: pictures become photos, text becomes a text box.
  useEffect(() => {
    if (!pasteEnabled) return;
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable)) return;
      if (document.body.classList.contains('sheet-open')) return;
      const { images, text } = readPasteEvent(e);
      if (images.length) {
        e.preventDefault();
        addImages(images);
      } else if (text) {
        e.preventDefault();
        addText(text);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  });

  const pasteButton = async () => {
    try {
      const { images, text } = await readClipboard();
      if (images.length) addImages(images);
      else if (text) addText(text);
      else toast('The clipboard is empty.');
    } catch {
      toast('Muse wasn’t allowed to read the clipboard.');
    }
  };

  return { addText, addImages, addPick, pasteButton };
}
