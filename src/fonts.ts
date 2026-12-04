import type { CSSProperties } from 'react';

export type FontGroup = 'Handwriting' | 'Cursive' | 'Serif' | 'Sans' | 'Typewriter';

export interface FontDef {
  family: string;
  group: FontGroup;
  /** Handwriting fonts vary a lot in size; this evens them out. */
  scale: number;
  fallback: string;
}

export const FONTS: FontDef[] = [
  { family: 'Caveat', group: 'Handwriting', scale: 1.22, fallback: 'cursive' },
  { family: 'Patrick Hand', group: 'Handwriting', scale: 1.05, fallback: 'cursive' },
  { family: 'Homemade Apple', group: 'Handwriting', scale: 0.82, fallback: 'cursive' },
  { family: 'Nanum Pen Script', group: 'Handwriting', scale: 1.35, fallback: 'cursive' },
  { family: 'Indie Flower', group: 'Handwriting', scale: 1, fallback: 'cursive' },
  { family: 'Kalam', group: 'Handwriting', scale: 0.98, fallback: 'cursive' },
  { family: 'Gaegu', group: 'Handwriting', scale: 1.15, fallback: 'cursive' },
  { family: 'Dancing Script', group: 'Cursive', scale: 1.12, fallback: 'cursive' },
  { family: 'Great Vibes', group: 'Cursive', scale: 1.3, fallback: 'cursive' },
  { family: 'Parisienne', group: 'Cursive', scale: 1.15, fallback: 'cursive' },
  { family: 'Cormorant Garamond', group: 'Serif', scale: 1.1, fallback: 'serif' },
  { family: 'Playfair Display', group: 'Serif', scale: 0.95, fallback: 'serif' },
  { family: 'DM Serif Display', group: 'Serif', scale: 1, fallback: 'serif' },
  { family: 'DM Sans', group: 'Sans', scale: 0.92, fallback: 'sans-serif' },
  { family: 'Nunito', group: 'Sans', scale: 0.92, fallback: 'sans-serif' },
  { family: 'Special Elite', group: 'Typewriter', scale: 0.9, fallback: 'monospace' }
];

export const FONT_GROUPS: FontGroup[] = ['Handwriting', 'Cursive', 'Serif', 'Sans', 'Typewriter'];

export function fontDef(family: string | undefined): FontDef | undefined {
  return FONTS.find((f) => f.family === family);
}

export function fontStack(family: string): string {
  const f = fontDef(family);
  return `'${family}', ${f?.fallback ?? 'serif'}`;
}

export function fontScale(family: string | undefined): number {
  return fontDef(family)?.scale ?? 1;
}

/** Inline style for a text field with its own font, overriding the default writing font. */
export function fontStyle(family: string | undefined): CSSProperties | undefined {
  if (!family) return undefined;
  return { fontFamily: fontStack(family), ['--hand-scale' as string]: String(fontScale(family)) };
}
