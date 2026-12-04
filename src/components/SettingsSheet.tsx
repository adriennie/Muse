import { useState } from 'react';
import { updateSettings } from '../actions';
import { useSettings } from '../settings';
import { THEMES } from '../themes';
import { fontStyle } from '../fonts';
import { FontPicker } from './FontPicker';
import { Sheet } from './Sheet';
import { ChevronRight } from './icons';

type FontKey = 'headingFont' | 'handFont' | 'uiFont';

const FONT_ROLES: { key: FontKey; label: string; hint: string }[] = [
  { key: 'headingFont', label: 'Headings', hint: 'Month and week titles' },
  { key: 'handFont', label: 'Writing', hint: 'To-dos and notes' },
  { key: 'uiFont', label: 'Interface', hint: 'Labels, buttons and menus' }
];

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const s = useSettings();
  const [picking, setPicking] = useState<FontKey | null>(null);

  return (
    <Sheet title="Settings" onClose={onClose}>
      <section className="settings-section">
        <h3 className="label">Week starts on</h3>
        <div className="segmented" role="radiogroup" aria-label="Week starts on">
          {(
            [
              [0, 'Sunday'],
              [1, 'Monday']
            ] as const
          ).map(([v, label]) => (
            <button key={v} role="radio" aria-checked={s.weekStart === v} className={s.weekStart === v ? 'is-active' : ''} onClick={() => updateSettings({ weekStart: v })}>
              {label}
            </button>
          ))}
        </div>
      </section>

      <section className="settings-section">
        <h3 className="label">New week journal pages</h3>
        <div className="segmented" role="radiogroup" aria-label="New week journal pages">
          {(
            [
              ['portrait', 'Portrait'],
              ['landscape', 'Landscape']
            ] as const
          ).map(([v, label]) => (
            <button
              key={v}
              role="radio"
              aria-checked={(s.journalShape ?? 'landscape') === v}
              className={(s.journalShape ?? 'landscape') === v ? 'is-active' : ''}
              onClick={() => updateSettings({ journalShape: v })}
            >
              {label}
            </button>
          ))}
        </div>
        <p className="hint">Pages you’ve already started keep their shape; change one from its Page menu.</p>

        <h3 className="label">Fonts</h3>
        <div className="settings-rows">
          {FONT_ROLES.map((r) => (
            <button key={r.key} className="settings-row" onClick={() => setPicking(r.key)}>
              <span>
                <span className="row-title">{r.label}</span>
                <span className="row-hint">{r.hint}</span>
              </span>
              <span className="row-value" style={fontStyle(s[r.key])}>
                {s[r.key]}
              </span>
              <ChevronRight width={16} height={16} />
            </button>
          ))}
        </div>
        <p className="hint">Any note can also use its own font: tap the “Aa” in its corner.</p>
      </section>

      <section className="settings-section">
        <h3 className="label">Colour scheme</h3>
        <div className="theme-list">
          {THEMES.map((t) => (
            <button key={t.id} className={`theme-swatch ${s.theme === t.id ? 'is-active' : ''}`} onClick={() => updateSettings({ theme: t.id })}>
              <span className="swatch-colors">
                {[t.colors.paper, t.colors.accentSoft, t.colors.accent, t.colors.today, t.colors.ink].map((c) => (
                  <i key={c} style={{ background: c }} />
                ))}
              </span>
              {t.name}
            </button>
          ))}
        </div>
        <p className="hint">Your own colour schemes are added in phase 5.</p>
      </section>

      <section className="settings-section">
        <h3 className="label">Your data</h3>
        <p className="hint">
          Everything is saved in this browser on this device as you type, and works offline. Syncing between your Mac and iPhone comes in phase 4.
        </p>
      </section>

      {picking && (
        <Sheet title={`${FONT_ROLES.find((r) => r.key === picking)!.label} font`} onClose={() => setPicking(null)} size="sm">
          <FontPicker
            value={s[picking]}
            onPick={(f) => {
              if (f) updateSettings({ [picking]: f });
              setPicking(null);
            }}
          />
        </Sheet>
      )}
    </Sheet>
  );
}
