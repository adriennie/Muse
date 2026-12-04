import { useLiveQuery } from 'dexie-react-hooks';
import { db, uid } from './db';

/** Image files stay on the device, in IndexedDB. Photos are shrunk on the way in so storage stays small. */

export interface StoredImage {
  id: string;
  w: number;
  h: number;
}

function toBlob(canvas: HTMLCanvasElement, type: string, quality?: number): Promise<Blob> {
  return new Promise((res, rej) => canvas.toBlob((b) => (b ? res(b) : rej(new Error('Could not save image'))), type, quality));
}

async function loadBitmap(file: Blob): Promise<ImageBitmap | HTMLImageElement> {
  try {
    return await createImageBitmap(file);
  } catch {
    // Some formats (e.g. SVG) need an <img> to decode.
    const url = URL.createObjectURL(file);
    try {
      const img = new Image();
      img.src = url;
      await img.decode();
      return img;
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

export async function imageToCanvas(file: Blob, max: number): Promise<HTMLCanvasElement> {
  const bmp = await loadBitmap(file);
  const bw = 'naturalWidth' in bmp ? bmp.naturalWidth : bmp.width;
  const bh = 'naturalHeight' in bmp ? bmp.naturalHeight : bmp.height;
  const s = Math.min(1, max / Math.max(bw, bh));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(bw * s));
  c.height = Math.max(1, Math.round(bh * s));
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height);
  if ('close' in bmp) bmp.close();
  return c;
}

function hasTransparency(c: HTMLCanvasElement): boolean {
  const data = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
  const step = Math.max(4, Math.floor(data.length / 4 / 40000) * 4);
  for (let i = 3; i < data.length; i += step) if (data[i] < 250) return true;
  return false;
}

export async function saveCanvas(c: HTMLCanvasElement, keepAlpha: boolean): Promise<StoredImage> {
  const alpha = keepAlpha && hasTransparency(c);
  const mime = alpha ? 'image/png' : 'image/jpeg';
  const blob = await toBlob(c, mime, 0.86);
  const id = uid();
  await db.assets.put({ id, blob, mime, w: c.width, h: c.height, createdAt: Date.now() });
  return { id, w: c.width, h: c.height };
}

/** Store a photo or picture. Big photos are shrunk to `max` pixels on the long side. */
export async function importImage(file: Blob, max = 1800): Promise<StoredImage> {
  const c = await imageToCanvas(file, max);
  return saveCanvas(c, /png|webp|gif|svg/.test(file.type));
}

const urlCache = new Map<string, string>();

/** A displayable URL for a stored image. */
export function useImageUrl(id: string | undefined): string | undefined {
  const asset = useLiveQuery(() => (id && !urlCache.has(id) ? db.assets.get(id) : undefined), [id]);
  if (!id) return undefined;
  const cached = urlCache.get(id);
  if (cached) return cached;
  if (asset) {
    const url = URL.createObjectURL(asset.blob);
    urlCache.set(id, url);
    return url;
  }
  return undefined;
}

export async function getImageBlob(id: string): Promise<Blob | undefined> {
  return (await db.assets.get(id))?.blob;
}

/* ---------- Background removal (on this device) ---------- */

/**
 * Removes a plain background: starting from the image's edges, it clears every connected
 * pixel close in colour to the edge it started from. Works well for stickers, product shots and
 * pictures on a plain backdrop; busy photo backgrounds need a higher strength or won't fully clear.
 */
export function removeBackground(src: ImageData, tolerance: number): ImageData {
  const { width: w, height: h, data } = src;
  const out = new ImageData(new Uint8ClampedArray(data), w, h);
  const o = out.data;
  const n = w * h;
  const visited = new Uint8Array(n);
  const seed = new Int32Array(n);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  const tol2 = tolerance * tolerance;
  const soft = tolerance * 1.6;
  const soft2 = soft * soft;

  const push = (i: number, s: number) => {
    visited[i] = 1;
    seed[i] = s;
    queue[tail++] = i;
  };
  const dist2 = (a: number, b: number) => {
    const dr = data[a * 4] - data[b * 4];
    const dg = data[a * 4 + 1] - data[b * 4 + 1];
    const db = data[a * 4 + 2] - data[b * 4 + 2];
    return dr * dr + dg * dg + db * db;
  };

  for (let x = 0; x < w; x++) {
    push(x, x);
    const b = (h - 1) * w + x;
    if (!visited[b]) push(b, b);
  }
  for (let y = 1; y < h - 1; y++) {
    const l = y * w;
    const r = y * w + w - 1;
    if (!visited[l]) push(l, l);
    if (!visited[r]) push(r, r);
  }

  while (head < tail) {
    const i = queue[head++];
    const s = seed[i];
    o[i * 4 + 3] = 0;
    const x = i % w;
    const neighbours = [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w];
    for (const j of neighbours) {
      if (j < 0 || j >= n || visited[j]) continue;
      if (data[j * 4 + 3] < 10) {
        push(j, s);
        continue;
      }
      const d2 = dist2(j, s);
      if (d2 < tol2) push(j, s);
      else if (d2 < soft2) {
        // Feather the edge instead of a hard cut-out.
        const a = Math.round((255 * (Math.sqrt(d2) - tolerance)) / (soft - tolerance));
        o[j * 4 + 3] = Math.min(o[j * 4 + 3], a);
      }
    }
  }
  return out;
}

/** Crop away fully transparent margins. */
export function trimCanvas(c: HTMLCanvasElement, pad = 6): HTMLCanvasElement {
  const ctx = c.getContext('2d')!;
  const { data, width, height } = ctx.getImageData(0, 0, c.width, c.height);
  let minX = width,
    minY = height,
    maxX = -1,
    maxY = -1;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      if (data[(y * width + x) * 4 + 3] > 12) {
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }
  if (maxX < 0) return c;
  minX = Math.max(0, minX - pad);
  minY = Math.max(0, minY - pad);
  maxX = Math.min(width - 1, maxX + pad);
  maxY = Math.min(height - 1, maxY + pad);
  const out = document.createElement('canvas');
  out.width = maxX - minX + 1;
  out.height = maxY - minY + 1;
  out.getContext('2d')!.drawImage(c, minX, minY, out.width, out.height, 0, 0, out.width, out.height);
  return out;
}

/* ---------- Clipboard ---------- */

export interface Pasted {
  images: Blob[];
  text: string;
}

export function readPasteEvent(e: ClipboardEvent): Pasted {
  const images: Blob[] = [];
  const dt = e.clipboardData;
  if (dt) {
    for (const item of Array.from(dt.items)) {
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const f = item.getAsFile();
        if (f) images.push(f);
      }
    }
  }
  return { images, text: images.length ? '' : (dt?.getData('text/plain') ?? '').trim() };
}

/** For a Paste button (needed on iPhone, where there's no ⌘V). Safari shows its own "Paste" bubble. */
export async function readClipboard(): Promise<Pasted> {
  const images: Blob[] = [];
  let text = '';
  if (navigator.clipboard?.read) {
    const items = await navigator.clipboard.read();
    for (const item of items) {
      const imgType = item.types.find((t) => t.startsWith('image/'));
      if (imgType) images.push(await item.getType(imgType));
      else if (item.types.includes('text/plain')) text += await (await item.getType('text/plain')).text();
    }
  } else if (navigator.clipboard?.readText) {
    text = await navigator.clipboard.readText();
  }
  return { images, text: text.trim() };
}

export function pickFiles(multiple = true): Promise<File[]> {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = 'image/*';
    input.multiple = multiple;
    input.onchange = () => resolve(Array.from(input.files ?? []));
    input.click();
  });
}
