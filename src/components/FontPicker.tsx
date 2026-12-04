import { FONTS, FONT_GROUPS, fontStyle } from '../fonts';

export function FontPicker({
  value,
  onPick,
  allowDefault = false,
  sample = 'Plan softly, live beautifully'
}: {
  value: string | undefined;
  onPick: (family: string | undefined) => void;
  allowDefault?: boolean;
  sample?: string;
}) {
  return (
    <div className="font-picker">
      {allowDefault && (
        <button type="button" className={`font-option ${!value ? 'is-active' : ''}`} onClick={() => onPick(undefined)}>
          <span className="font-name">Default writing font</span>
          <span className="font-sample hand">{sample}</span>
        </button>
      )}
      {FONT_GROUPS.map((g) => (
        <div key={g} className="font-group">
          <div className="label">{g}</div>
          {FONTS.filter((f) => f.group === g).map((f) => (
            <button
              type="button"
              key={f.family}
              className={`font-option ${value === f.family ? 'is-active' : ''}`}
              onClick={() => onPick(f.family)}
            >
              <span className="font-name">{f.family}</span>
              <span className="font-sample hand" style={fontStyle(f.family)}>
                {sample}
              </span>
            </button>
          ))}
        </div>
      ))}
    </div>
  );
}
