import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Sticker } from '../db';
import { deleteSticker } from '../journal';
import { useImageUrl, type StoredImage } from '../images';
import { EMOJI_GROUPS, TAPES, TAPE_CLIP } from '../decor';
import { Sheet } from './Sheet';
import { StickerMaker } from './StickerMaker';
import { CloseIcon, PlusIcon } from './icons';

export type Pick =
  | { kind: 'sticker'; assetId: string }
  | { kind: 'emoji'; text: string }
  | { kind: 'tape'; tape: string };

type Tab = 'mine' | 'emoji' | 'tape';

export function StickerPicker({ initialTab = 'mine', onPick, onClose }: { initialTab?: Tab; onPick: (p: Pick) => void; onClose: () => void }) {
  const [tab, setTab] = useState<Tab>(initialTab);
  const [making, setMaking] = useState(false);
  const [editing, setEditing] = useState(false);
  const stickers = useLiveQuery(() => db.stickers.orderBy('createdAt').reverse().toArray(), []);

  return (
    <Sheet title="Decorate" onClose={onClose}>
      <div className="segmented picker-tabs" role="tablist">
        {(
          [
            ['mine', 'My stickers'],
            ['emoji', 'Emoji'],
            ['tape', 'Washi tape']
          ] as const
        ).map(([id, label]) => (
          <button key={id} role="tab" aria-selected={tab === id} className={tab === id ? 'is-active' : ''} onClick={() => setTab(id)}>
            {label}
          </button>
        ))}
      </div>

      {tab === 'mine' && (
        <>
          <div className="sticker-grid">
            <button className="sticker-tile add-tile" onClick={() => setMaking(true)}>
              <PlusIcon width={22} height={22} />
              New sticker
            </button>
            {stickers?.map((s) => (
              <StickerTile key={s.id} sticker={s} editing={editing} onPick={() => onPick({ kind: 'sticker', assetId: s.assetId })} />
            ))}
          </div>
          {!!stickers?.length && (
            <button className="btn btn-link" onClick={() => setEditing((v) => !v)}>
              {editing ? 'Done' : 'Remove stickers…'}
            </button>
          )}
          {stickers?.length === 0 && <p className="hint">Make a sticker from any picture: paste it or choose a file, and Muse can cut out a plain background.</p>}
        </>
      )}

      {tab === 'emoji' &&
        EMOJI_GROUPS.map((g) => (
          <div key={g.name} className="emoji-group">
            <div className="label">{g.name}</div>
            <div className="emoji-grid">
              {g.list.map((e) => (
                <button key={e} className="emoji-tile" onClick={() => onPick({ kind: 'emoji', text: e })} aria-label={`Add ${e}`}>
                  {e}
                </button>
              ))}
            </div>
          </div>
        ))}

      {tab === 'tape' && (
        <div className="tape-list">
          {TAPES.map((t) => (
            <button key={t.id} className="tape-tile" onClick={() => onPick({ kind: 'tape', tape: t.id })}>
              <span className="tape-sample" style={{ background: t.background, clipPath: TAPE_CLIP }} />
              <span className="tape-name">{t.name}</span>
            </button>
          ))}
        </div>
      )}

      {making && (
        <StickerMaker
          onClose={() => setMaking(false)}
          onSaved={(img: StoredImage) => onPick({ kind: 'sticker', assetId: img.id })}
        />
      )}
    </Sheet>
  );
}

function StickerTile({ sticker, editing, onPick }: { sticker: Sticker; editing: boolean; onPick: () => void }) {
  const url = useImageUrl(sticker.assetId);
  return (
    <div className="sticker-tile-wrap">
      <button className="sticker-tile checker-soft" onClick={onPick} disabled={editing} aria-label="Add sticker">
        {url && <img src={url} alt="" />}
      </button>
      {editing && (
        <button className="sticker-remove" onClick={() => deleteSticker(sticker.id)} aria-label="Remove sticker from library">
          <CloseIcon width={12} height={12} />
        </button>
      )}
    </div>
  );
}
