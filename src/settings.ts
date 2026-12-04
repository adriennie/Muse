import { createContext, useContext } from 'react';
import { DEFAULT_SETTINGS, type Settings } from './db';
import { fontScale, fontStack } from './fonts';
import { applyTheme } from './themes';

export const SettingsContext = createContext<Settings>(DEFAULT_SETTINGS);
export const useSettings = () => useContext(SettingsContext);

export function applySettings(s: Settings) {
  applyTheme(s.theme);
  const root = document.documentElement.style;
  root.setProperty('--font-heading', fontStack(s.headingFont));
  root.setProperty('--font-hand', fontStack(s.handFont));
  root.setProperty('--font-ui', fontStack(s.uiFont));
  root.setProperty('--hand-scale', String(fontScale(s.handFont)));
  root.setProperty('--heading-scale', String(fontScale(s.headingFont)));
}
