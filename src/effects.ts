import type { CSSProperties } from 'react';
import type { CanvasItem, ItemFx } from './db';

/** Colour filters for photos and stickers. Applied to the picture only, so a Polaroid frame stays white. */
export const FILTERS: { id: string; name: string; css: string }[] = [
  { id: 'none', name: 'Original', css: 'none' },
  { id: 'mono', name: 'Mono', css: 'grayscale(1) contrast(1.05)' },
  { id: 'vintage', name: 'Vintage', css: 'sepia(0.45) contrast(0.92) brightness(1.06) saturate(0.85)' },
  { id: 'warm', name: 'Warm', css: 'sepia(0.2) saturate(1.25) hue-rotate(-8deg) brightness(1.03)' },
  { id: 'cool', name: 'Cool', css: 'saturate(0.9) hue-rotate(12deg) brightness(1.04) contrast(0.96)' },
  { id: 'faded', name: 'Faded', css: 'contrast(0.78) brightness(1.12) saturate(0.7)' },
  { id: 'vivid', name: 'Vivid', css: 'saturate(1.55) contrast(1.1)' },
  { id: 'dreamy', name: 'Dreamy', css: 'brightness(1.1) saturate(1.2) contrast(0.85) blur(0.4px)' },
  { id: 'noir', name: 'Noir', css: 'grayscale(1) contrast(1.45) brightness(0.92)' }
];

/** Outlines around the shape of stickers, emoji and photos. */
export const EDGES: { id: string; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'white', name: 'White outline' },
  { id: 'ink', name: 'Dark outline' },
  { id: 'glow', name: 'Glow' }
];

export const SHADOWS: { id: string; name: string }[] = [
  { id: 'normal', name: 'Normal' },
  { id: 'flat', name: 'None' },
  { id: 'lifted', name: 'Lifted' },
  { id: 'floating', name: 'Floating' }
];

export const TEXT_FX: { id: string; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'shadow', name: 'Shadow' },
  { id: 'outline', name: 'Outline' },
  { id: 'glow', name: 'Glow' },
  { id: 'retro', name: 'Retro' },
  { id: 'neon', name: 'Neon' }
];

export const filterCss = (id?: string) => FILTERS.find((f) => f.id === id)?.css ?? 'none';

/** A stack of hard drop-shadows that traces the shape's outline. */
function outline(color: string, px: number) {
  const steps = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
    [0.7, 0.7],
    [-0.7, -0.7]
  ];
  return steps.map(([x, y]) => `drop-shadow(${(x * px).toFixed(1)}px ${(y * px).toFixed(1)}px 0 ${color})`).join(' ');
}

const EDGE_CSS: Record<string, string> = {
  white: outline('#fffdf8', 5),
  ink: outline('rgba(58,51,43,0.85)', 3),
  glow: 'drop-shadow(0 0 8px rgba(255, 241, 205, 0.95)) drop-shadow(0 0 18px rgba(255, 226, 170, 0.7))'
};

const SHADOW_CSS: Record<string, string> = {
  lifted: 'drop-shadow(0 14px 16px rgba(58, 51, 43, 0.32))',
  floating: 'drop-shadow(0 30px 28px rgba(58, 51, 43, 0.3))'
};

/** Style for the wrapper around an item's body. */
export function fxStyle(item: CanvasItem): { className: string; style: CSSProperties } {
  const fx = item.fx ?? {};
  const filters: string[] = [];
  if (fx.edge && EDGE_CSS[fx.edge] && item.type !== 'text') filters.push(EDGE_CSS[fx.edge]);
  if (fx.shadow && SHADOW_CSS[fx.shadow]) filters.push(SHADOW_CSS[fx.shadow]);
  const style: CSSProperties = {};
  if (filters.length) style.filter = filters.join(' ');
  if (fx.opacity != null && fx.opacity < 1) style.opacity = fx.opacity;
  if (fx.filter && fx.filter !== 'none') (style as Record<string, string>)['--fx-img'] = filterCss(fx.filter);
  const cls = ['ci-body'];
  if (fx.shadow === 'flat' || (fx.shadow && SHADOW_CSS[fx.shadow])) cls.push('fx-flat');
  if (item.type === 'text' && fx.text && fx.text !== 'none') cls.push(`tfx-${fx.text}`);
  return { className: cls.join(' '), style };
}

export function hasFx(fx: ItemFx = {}) {
  return (fx.filter ?? 'none') !== 'none' || (fx.edge ?? 'none') !== 'none' || (fx.shadow ?? 'normal') !== 'normal' || (fx.text ?? 'none') !== 'none' || (fx.opacity ?? 1) < 1;
}
