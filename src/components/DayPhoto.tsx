import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { importImage, pickFiles, readClipboard, readPasteEvent, useImageUrl } from '../images';
import { removeDayPhoto, setDayPhoto } from '../journal';
import { ImageIcon } from './icons';

/** The "photo of the day" slot in the day sheet. Paste (⌘V) works while the sheet is open. */
export function DayPhotoField({ dateKey }: { dateKey: string }) {
  const photo = useLiveQuery(() => db.dayPhotos.get(dateKey), [dateKey]);
  const url = useImageUrl(photo?.assetId);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const use = async (blob: Blob | undefined) => {
    if (!blob) return;
    setBusy(true);
    setMsg('');
    try {
      const img = await importImage(blob, 1400);
      await setDayPhoto(dateKey, img.id);
    } catch {
      setMsg('That picture couldn’t be opened.');
    }
    setBusy(false);
  };

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA')) return;
      const { images } = readPasteEvent(e);
      if (images[0]) {
        e.preventDefault();
        use(images[0]);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  });

  const paste = async () => {
    try {
      const { images } = await readClipboard();
      if (images[0]) use(images[0]);
      else setMsg('There’s no picture on the clipboard.');
    } catch {
      setMsg('Muse wasn’t allowed to read the clipboard.');
    }
  };

  return (
    <div className="day-photo">
      {url ? (
        <div className="day-photo-preview">
          <img src={url} alt="Photo of the day" />
          <div className="day-photo-actions">
            <button className="btn" onClick={async () => use((await pickFiles(false))[0])}>
              Replace
            </button>
            <button className="btn" onClick={() => removeDayPhoto(dateKey)}>
              Remove
            </button>
          </div>
        </div>
      ) : (
        <div className="day-photo-empty">
          <ImageIcon width={22} height={22} />
          <span>{busy ? 'Adding…' : 'Add a photo to show in this day’s calendar box'}</span>
          <div className="day-photo-actions">
            <button className="btn" disabled={busy} onClick={async () => use((await pickFiles(false))[0])}>
              Choose photo
            </button>
            <button className="btn" disabled={busy} onClick={paste}>
              Paste
            </button>
          </div>
        </div>
      )}
      {msg && <p className="hint error">{msg}</p>}
    </div>
  );
}

/** A day's photo filling its calendar box, or a small thumbnail. */
export function PhotoFill({ assetId, className = '' }: { assetId: string; className?: string }) {
  const url = useImageUrl(assetId);
  return url ? <img className={className} src={url} alt="" draggable={false} /> : null;
}
