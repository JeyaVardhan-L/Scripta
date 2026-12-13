import { useColorScheme } from 'react-native';
import type { ItemType } from '../core/types';
import { TOKENS, TYPE_COLORS } from '../core/design';

/**
 * Idea Bucket v2 design system ("Signal").
 * Editorial front-page layout (carbon / chalk, hairline rules, monospace timestamps, one red
 * on-air "tally") with a spectrum of signal colours for item types. Tokens live in
 * src/core/design.ts so the website uses exactly the same values.
 */
export type Palette = { [K in keyof typeof TOKENS.dark]: string };

export function usePalette(): Palette {
  return useColorScheme() === 'light' ? TOKENS.light : TOKENS.dark;
}

export function useIsDark(): boolean {
  return useColorScheme() !== 'light';
}

export const FONTS = {
  regular: 'HankenGrotesk_400Regular',
  medium: 'HankenGrotesk_500Medium',
  semibold: 'HankenGrotesk_600SemiBold',
  bold: 'HankenGrotesk_700Bold',
  black: 'HankenGrotesk_800ExtraBold',
  /** display serif: screen titles and the wordmark only */
  display: 'Gloock_400Regular',
  mono: 'JetBrainsMono_500Medium',
  monoBold: 'JetBrainsMono_700Bold',
} as const;

export const RADIUS = { xs: 2, sm: 4, md: 8, lg: 12, pill: 999 } as const;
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
