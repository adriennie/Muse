import type { TextBg } from './db';

/** Washi tape designs. Fixed colours: tape is decoration, so it doesn't follow the theme. */
export interface Tape {
  id: string;
  name: string;
  background: string;
}

export const TAPES: Tape[] = [
  { id: 'sand-stripe', name: 'Sand stripe', background: 'repeating-linear-gradient(45deg, #e6d2b0 0 9px, #f4e8d2 9px 18px)' },
  {
    id: 'blush-dot',
    name: 'Blush dots',
    background: 'radial-gradient(circle, #e2a59d 0 2.6px, transparent 3px) 0 0 / 14px 14px, #f7dcd6'
  },
  {
    id: 'sage-grid',
    name: 'Sage grid',
    background:
      'linear-gradient(rgba(120,140,105,.35) 1px, transparent 1px) 0 0 / 10px 10px, linear-gradient(90deg, rgba(120,140,105,.35) 1px, transparent 1px) 0 0 / 10px 10px, #dde6d1'
  },
  {
    id: 'sky-gingham',
    name: 'Sky gingham',
    background:
      'linear-gradient(90deg, rgba(128,160,200,.42) 50%, transparent 50%) 0 0 / 18px 18px, linear-gradient(rgba(128,160,200,.42) 50%, transparent 50%) 0 0 / 18px 18px, #eef3f9'
  },
  { id: 'kraft', name: 'Kraft', background: 'linear-gradient(180deg, rgba(255,255,255,.18), rgba(0,0,0,.05)), #cfb28b' },
  { id: 'rose-stripe', name: 'Rose stripe', background: 'repeating-linear-gradient(90deg, #efc3c0 0 7px, #fbeae7 7px 14px)' },
  {
    id: 'butter-check',
    name: 'Butter check',
    background: 'conic-gradient(#f3df9e 25%, #fbf3d6 0 50%, #f3df9e 0 75%, #fbf3d6 0) 0 0 / 20px 20px'
  },
  { id: 'mist', name: 'Mist', background: 'linear-gradient(180deg, rgba(255,255,255,.25), rgba(0,0,0,.03)), #d8dde4' },
  {
    id: 'lavender-dot',
    name: 'Lavender dots',
    background: 'radial-gradient(circle, #fff 0 2.2px, transparent 2.6px) 0 0 / 12px 12px, #cfc4e2'
  },
  { id: 'ink-stripe', name: 'Ink stripe', background: 'repeating-linear-gradient(90deg, #3b352e 0 4px, #f2ece2 4px 12px)' }
];

export const tapeById = (id: string | undefined) => TAPES.find((t) => t.id === id) ?? TAPES[0];

/** Ragged, torn ends for tape. */
export const TAPE_CLIP =
  'polygon(0% 6%, 2% 0%, 98% 0%, 100% 10%, 98.6% 24%, 100% 38%, 98.4% 52%, 100% 66%, 98.6% 80%, 100% 92%, 98% 100%, 2% 100%, 0% 94%, 1.4% 80%, 0% 66%, 1.6% 52%, 0% 38%, 1.4% 24%)';

export const EMOJI_GROUPS: { name: string; list: string[] }[] = [
  { name: 'Love', list: ['❤️', '🩷', '🤍', '🤎', '💕', '💌', '💐', '🌷', '🌸', '🌹', '🎀', '✨'] },
  { name: 'Nature', list: ['🌿', '🍃', '🌼', '🌻', '🍂', '🍁', '🌙', '⭐', '☀️', '☁️', '🌈', '🦋'] },
  { name: 'Food', list: ['☕', '🍵', '🧋', '🥐', '🍰', '🧁', '🍓', '🍋', '🥑', '🍑', '🍝', '🥂'] },
  { name: 'Things', list: ['📚', '📖', '✏️', '🖋️', '📷', '🎧', '💻', '🕯️', '🧸', '👟', '🧳', '✈️'] },
  { name: 'Moods', list: ['😊', '🥰', '😌', '😴', '🤓', '😎', '🥹', '😤', '🤒', '💪', '🙏', '🎉'] }
];

export const TEXT_COLORS = ['#3a332b', '#8c8172', '#a8865f', '#c3866a', '#b4574a', '#7d8f6a', '#6f86a8', '#8c79a8'];

export const TEXT_BGS: { id: TextBg; name: string }[] = [
  { id: 'none', name: 'None' },
  { id: 'card', name: 'Card' },
  { id: 'sticky', name: 'Sticky' },
  { id: 'blush', name: 'Blush' },
  { id: 'sage', name: 'Sage' },
  { id: 'label', name: 'Label' }
];
