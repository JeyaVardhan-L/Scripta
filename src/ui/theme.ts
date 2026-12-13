import { useColorScheme } from 'react-native';
import type { ItemType } from '../core/types';
import { TOKENS, TYPE_COLORS } from '../core/design';

import { useSettings } from '../services/settingsService';

/**
 * Design system "Paper": a broadsheet on cream paper (see docs/DESIGN.md). Tokens live in
 * src/core/design.ts so the website uses exactly the same values.
 */
export type Palette = { [K in keyof typeof TOKENS.dark]: string };

export function useIsDark(): boolean {
  const scheme = useColorScheme();
  const { appearance } = useSettings();
  if (appearance === 'night') return true;
  if (appearance === 'paper') return false;
  return scheme === 'dark';
}

export function usePalette(): Palette {
  return useIsDark() ? TOKENS.dark : TOKENS.light;
}

export const FONTS = {
  /** sans: chrome only (tabs, buttons, labels, settings) */
  regular: 'HankenGrotesk_400Regular',
  medium: 'HankenGrotesk_500Medium',
  semibold: 'HankenGrotesk_600SemiBold',
  bold: 'HankenGrotesk_600SemiBold',
  black: 'HankenGrotesk_600SemiBold',
  /** serif: everything editorial (titles, item text, transcripts) */
  serif: 'SourceSerif4_400Regular',
  serifMedium: 'SourceSerif4_500Medium',
  serifSemibold: 'SourceSerif4_600SemiBold',
  serifItalic: 'SourceSerif4_400Regular_Italic',
  display: 'SourceSerif4_400Regular',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_500Medium',
} as const;

/** Print: square controls and tags, cards at most 8. `pill` is kept only for round things like the record dot. */
export const RADIUS = { xs: 0, sm: 2, md: 4, lg: 8, pill: 999 } as const;
export const SPACE = { 1: 4, 2: 8, 3: 12, 4: 16, 5: 20, 6: 24, 8: 32, 10: 40, 12: 48 } as const;

/** Spring and timing presets for Reanimated. Use these everywhere so motion feels like one system. */
export const MOTION = {
  spring: { damping: 18, stiffness: 220, mass: 0.9 },
  springSoft: { damping: 22, stiffness: 140, mass: 1 },
  springSnappy: { damping: 16, stiffness: 380, mass: 0.7 },
  fast: 160,
  base: 260,
  slow: 420,
} as const;

export const TYPE_META: Record<ItemType, { icon: string; label: string; plural: string }> = {
  task: { icon: 'checkbox-outline', label: 'Task', plural: 'Tasks' },
  call: { icon: 'call-outline', label: 'Call', plural: 'Calls' },
  delegate: { icon: 'people-outline', label: 'Delegate', plural: 'Delegate' },
  idea: { icon: 'bulb-outline', label: 'Idea', plural: 'Ideas' },
  learn: { icon: 'school-outline', label: 'Learn', plural: 'Learn' },
  remember: { icon: 'bookmark-outline', label: 'Remember', plural: 'Remember' },
};

export function useTypeColor(): (t: ItemType) => string {
  const dark = useIsDark();
  return (t) => TYPE_COLORS[dark ? 'dark' : 'light'][t];
}
