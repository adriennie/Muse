import type { CanvasItem } from '../db';
import { EDGES, FILTERS, SHADOWS, TEXT_FX, filterCss, hasFx } from '../effects';
import { setItemFx } from '../journal';
import { useImageUrl } from '../images';
import { Sheet } from './Sheet';

/** Filters, outlines, shadows, text effects and opacity for one journal item. */
export function EffectsSheet({ item, onClose }: { item: CanvasItem; onClose: () => void }) {
  const fx = item.fx ?? {};
  const url = useImageUrl(item.type === 'image' || item.type === 'sticker' ? item.assetId : undefined);
  const opacity = Math.round((fx.opacity ?? 1) * 100);

  return (
    <Sheet title="Effects" onClose={onClose} size="sm">
      {url && (
        <>
          <h3 className="label">Filter</h3>
          <div className="fx-filters">
            {FILTERS.map((f) => (
              <button
                key={f.id}
                className={`fx-filter ${(fx.filter ?? 'none') === f.id ? 'is-active' : ''}`}
                onClick={() => setItemFx(item.id, { filter: f.id }, 'Photo filter')}
              >
                <img src={url} alt="" style={{ filter: filterCss(f.id), objectFit: item.type === 'sticker' ? 'contain' : 'cover' }} />
                <span>{f.name}</span>
              </button>
            ))}
          </div>
        </>
      )}

      {item.type === 'text' ? (
        <>
          <h3 className="label">Text effect</h3>
          <div className="fx-chips">
            {TEXT_FX.map((t) => (
              <button
                key={t.id}
                className={`fx-chip fx-text-sample tfx-${t.id} ${(fx.text ?? 'none') === t.id ? 'is-active' : ''}`}
                onClick={() => setItemFx(item.id, { text: t.id }, 'Text effect')}
              >
                <span className="ci-text">{t.name}</span>
              </button>
            ))}
          </div>
        </>
      ) : (
        item.type !== 'tape' && (
          <>
            <h3 className="label">Outline</h3>
            <div className="fx-chips">
              {EDGES.map((e) => (
                <button key={e.id} className={`fx-chip ${(fx.edge ?? 'none') === e.id ? 'is-active' : ''}`} onClick={() => setItemFx(item.id, { edge: e.id }, 'Outline')}>
                  {e.name}
                </button>
              ))}
            </div>
          </>
        )
      )}

      <h3 className="label">Shadow</h3>
      <div className="segmented fx-seg">
        {SHADOWS.map((s) => (
          <button key={s.id} className={(fx.shadow ?? 'normal') === s.id ? 'is-active' : ''} onClick={() => setItemFx(item.id, { shadow: s.id }, 'Shadow')}>
            {s.name}
          </button>
        ))}
      </div>

      <h3 className="label">
        Opacity <span className="fx-value">{opacity}%</span>
      </h3>
      <input
        className="fx-range"
        type="range"
        min={15}
        max={100}
        step={5}
        value={opacity}
        aria-label="Opacity"
        onChange={(e) => setItemFx(item.id, { opacity: Number(e.target.value) / 100 }, 'Opacity', `opacity:${item.id}`)}
      />

      {hasFx(item.fx) && (
        <button className="btn btn-link fx-reset" onClick={() => setItemFx(item.id, null, 'Reset effects')}>
          Reset effects
        </button>
      )}
    </Sheet>
  );
}
