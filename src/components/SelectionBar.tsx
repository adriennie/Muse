import { useState } from 'react';
import type { CanvasItem, ImageFrame } from '../db';
import { deleteItem, duplicateItem, restack, updateItem } from '../journal';
import { getImageBlob } from '../images';
import { TAPES, TAPE_CLIP, TEXT_BGS, TEXT_COLORS } from '../decor';
import { FontPicker } from './FontPicker';
import { Sheet } from './Sheet';
import { StickerMaker } from './StickerMaker';
import { EffectsSheet } from './EffectsSheet';
import { hasFx } from '../effects';

const FRAMES: { id: ImageFrame; name: string }[] = [
  { id: 'none', name: 'Plain' },
  { id: 'polaroid', name: 'Polaroid' },
  { id: 'rounded', name: 'Rounded' }
];

/** Floating controls for the item selected on a journal page. */
export function SelectionBar({ item, onDeselect, onEdit }: { item: CanvasItem; onDeselect: () => void; onEdit: () => void }) {
  const [sheet, setSheet] = useState<null | 'font' | 'style' | 'tape' | 'sticker' | 'fx'>(null);
  const [stickerBlob, setStickerBlob] = useState<Blob | undefined>();
  const size = item.size ?? 40;

  return (
    <div className="selection-bar no-swipe" onPointerDown={(e) => e.stopPropagation()}>
      {item.type === 'text' && (
        <>
          <button className="bar-btn" onClick={onEdit}>
            Edit
          </button>
          <button className="bar-btn" onClick={() => setSheet('font')}>
            Font
          </button>
          <span className="bar-group">
            <button className="bar-btn" aria-label="Smaller text" onClick={() => updateItem(item.id, { size: Math.max(14, size - 4) }, 'Text size', `size:${item.id}`)}>
              A−
            </button>
            <button className="bar-btn" aria-label="Bigger text" onClick={() => updateItem(item.id, { size: Math.min(200, size + 4) }, 'Text size', `size:${item.id}`)}>
              A+
            </button>
          </span>
          <button className="bar-btn" onClick={() => setSheet('style')}>
            <span className="color-dot" style={{ background: item.color ?? 'var(--ink)' }} /> Style
          </button>
        </>
      )}
      {item.type === 'image' && (
        <>
          <button
            className="bar-btn"
            onClick={() => {
              const i = FRAMES.findIndex((f) => f.id === (item.frame ?? 'none'));
              updateItem(item.id, { frame: FRAMES[(i + 1) % FRAMES.length].id }, 'Photo frame');
            }}
          >
            Frame: {FRAMES.find((f) => f.id === (item.frame ?? 'none'))?.name}
          </button>
          <button
            className="bar-btn"
            onClick={async () => {
              if (!item.assetId) return;
              setStickerBlob(await getImageBlob(item.assetId));
              setSheet('sticker');
            }}
          >
            Make sticker
          </button>
        </>
      )}
      {item.type === 'tape' && (
        <button className="bar-btn" onClick={() => setSheet('tape')}>
          Pattern
        </button>
      )}
      <button className={`bar-btn ${hasFx(item.fx) ? 'is-on' : ''}`} onClick={() => setSheet('fx')}>
        ✦ Effects
      </button>

      <span className="bar-sep" />
      <button className="bar-btn" onClick={() => restack(item.id, 'front')}>
        Front
      </button>
      <button className="bar-btn" onClick={() => restack(item.id, 'back')}>
        Back
      </button>
      <button className="bar-btn" onClick={() => duplicateItem(item.id)}>
        Copy
      </button>
      <button
        className="bar-btn danger"
        onClick={() => {
          deleteItem(item.id);
          onDeselect();
        }}
      >
        Delete
      </button>

      {sheet === 'font' && (
        <Sheet title="Font" onClose={() => setSheet(null)} size="sm">
          <FontPicker
            value={item.font}
            allowDefault
            sample={item.text?.split('\n')[0]?.slice(0, 40) || undefined}
            onPick={(f) => {
              updateItem(item.id, { font: f }, 'Change font');
              setSheet(null);
            }}
          />
        </Sheet>
      )}

      {sheet === 'style' && (
        <Sheet title="Text style" onClose={() => setSheet(null)} size="sm">
          <h3 className="label">Colour</h3>
          <div className="swatch-row">
            {TEXT_COLORS.map((c) => (
              <button
                key={c}
                className={`swatch ${item.color === c || (!item.color && c === TEXT_COLORS[0]) ? 'is-active' : ''}`}
                style={{ background: c }}
                aria-label={`Colour ${c}`}
                onClick={() => updateItem(item.id, { color: c }, 'Text colour')}
              />
            ))}
          </div>
          <h3 className="label">Background</h3>
          <div className="bg-row">
            {TEXT_BGS.map((b) => (
              <button key={b.id} className={`bg-option bg-${b.id} ${(item.bg ?? 'none') === b.id ? 'is-active' : ''}`} onClick={() => updateItem(item.id, { bg: b.id }, 'Text background')}>
                {b.name}
              </button>
            ))}
          </div>
          <h3 className="label">Align</h3>
          <div className="segmented">
            {(['left', 'center'] as const).map((a) => (
              <button key={a} className={(item.align ?? 'left') === a ? 'is-active' : ''} onClick={() => updateItem(item.id, { align: a }, 'Align')}>
                {a === 'left' ? 'Left' : 'Centre'}
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'tape' && (
        <Sheet title="Tape pattern" onClose={() => setSheet(null)} size="sm">
          <div className="tape-list">
            {TAPES.map((t) => (
              <button
                key={t.id}
                className={`tape-tile ${item.tape === t.id ? 'is-active' : ''}`}
                onClick={() => {
                  updateItem(item.id, { tape: t.id }, 'Tape pattern');
                  setSheet(null);
                }}
              >
                <span className="tape-sample" style={{ background: t.background, clipPath: TAPE_CLIP }} />
                <span className="tape-name">{t.name}</span>
              </button>
            ))}
          </div>
        </Sheet>
      )}

      {sheet === 'fx' && <EffectsSheet item={item} onClose={() => setSheet(null)} />}
      {sheet === 'sticker' && stickerBlob && <StickerMaker initial={stickerBlob} onClose={() => setSheet(null)} />}
    </div>
  );
}
