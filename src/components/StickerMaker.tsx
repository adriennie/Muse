import { useDeferredValue, useEffect, useRef, useState } from 'react';
import { imageToCanvas, pickFiles, readClipboard, removeBackground, saveCanvas, trimCanvas, type StoredImage } from '../images';
import { saveSticker } from '../journal';
import { Sheet } from './Sheet';

/** Turn a photo or picture into a reusable sticker, optionally cutting out a plain background. */
export function StickerMaker({ initial, onClose, onSaved }: { initial?: Blob; onClose: () => void; onSaved?: (img: StoredImage) => void }) {
  const [src, setSrc] = useState<HTMLCanvasElement | null>(null);
  const [remove, setRemove] = useState(true);
  const [strength, setStrength] = useState(32);
  const deferred = useDeferredValue(strength);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const preview = useRef<HTMLCanvasElement>(null);
  const result = useRef<HTMLCanvasElement | null>(null);

  const load = async (blob: Blob) => {
    try {
      setError('');
      setSrc(await imageToCanvas(blob, 800));
    } catch {
      setError('That file couldn’t be opened as an image.');
    }
  };

  useEffect(() => {
    if (initial) load(initial);
  }, [initial]);

  useEffect(() => {
    if (!src) return;
    let out = src;
    if (remove) {
      const ctx = src.getContext('2d')!;
      const cut = removeBackground(ctx.getImageData(0, 0, src.width, src.height), deferred);
      const c = document.createElement('canvas');
      c.width = src.width;
      c.height = src.height;
      c.getContext('2d')!.putImageData(cut, 0, 0);
      out = trimCanvas(c);
    }
    result.current = out;
    const p = preview.current;
    if (p) {
      p.width = out.width;
      p.height = out.height;
      const pctx = p.getContext('2d')!;
      pctx.clearRect(0, 0, p.width, p.height);
      pctx.drawImage(out, 0, 0);
    }
  }, [src, remove, deferred]);

  const paste = async () => {
    try {
      const { images } = await readClipboard();
      if (images[0]) load(images[0]);
      else setError('There’s no picture on the clipboard.');
    } catch {
      setError('Muse wasn’t allowed to read the clipboard.');
    }
  };

  const save = async () => {
    if (!result.current) return;
    setSaving(true);
    const img = await saveCanvas(result.current, true);
    await saveSticker(img.id);
    setSaving(false);
    onSaved?.(img);
    onClose();
  };

  return (
    <Sheet
      title="New sticker"
      onClose={onClose}
      size="sm"
      footer={
        <>
          <span className="spacer" />
          <button className="btn" onClick={onClose}>
            Cancel
          </button>
          <button className="btn btn-primary" disabled={!src || saving} onClick={save}>
            {saving ? 'Saving…' : 'Save sticker'}
          </button>
        </>
      }
    >
      {!src ? (
        <div className="maker-empty">
          <p className="hint">Choose a picture, or copy one and paste it here. It’ll be saved to your sticker library.</p>
          <div className="maker-actions">
            <button
              className="btn btn-primary"
              onClick={async () => {
                const [file] = await pickFiles(false);
                if (file) load(file);
              }}
            >
              Choose picture
            </button>
            <button className="btn" onClick={paste}>
              Paste
            </button>
          </div>
        </div>
      ) : (
        <>
          <div className="maker-preview checker">
            <canvas ref={preview} />
          </div>
          <label className="switch-row">
            <input type="checkbox" checked={remove} onChange={(e) => setRemove(e.target.checked)} />
            Remove plain background
          </label>
          {remove && (
            <label className="field">
              <span className="label">Strength</span>
              <input type="range" min={8} max={90} value={strength} onChange={(e) => setStrength(+e.target.value)} className="range" />
            </label>
          )}
          <p className="hint">
            Works best on pictures with a plain background. If bits of the picture disappear, lower the strength; if background is left, raise it.
          </p>
          <button className="btn btn-link" onClick={() => setSrc(null)}>
            Use a different picture
          </button>
        </>
      )}
      {error && <p className="hint error">{error}</p>}
    </Sheet>
  );
}
