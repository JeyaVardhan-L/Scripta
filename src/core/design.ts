import type { ItemType } from './types';

/**
 * Shared design tokens (phone + website). Keep in sync with web/src/styles.css custom properties.
 * "Paper": a broadsheet on cream paper. Ink text, hairline rules, no shadows, and one signal
 * yellow reserved for recording and the primary action. "Night" is the same paper after dark.
 * Yellow is a fill only: text on it is ink, and it is never used as text on paper.
 */
export const TOKENS = {
  dark: {
    bg: '#141413',
    panel: '#1c1b19',
    panelHi: '#25231f',
    line: 'rgba(253,252,243,0.12)',
    lineStrong: 'rgba(253,252,243,0.26)',
    ink: '#fdfcf3',
    muted: '#aaa79d',
    faint: '#7f7c73',
    tally: '#ffc500',
    onTally: '#141413',
    ok: '#7fbf86',
    warn: '#e0a43a',
    danger: '#ff6b5a',
  },
  light: {
    bg: '#fdfcf3',
    panel: '#ffffff',
    panelHi: '#fdfbe4',
    line: '#e3e1d6',
    lineStrong: '#c9c7bb',
    ink: '#141413',
    muted: '#5f5e58',
    faint: '#86847c',
    tally: '#ffc500',
    onTally: '#141413',
    ok: '#2f7a3e',
    warn: '#8f5a0c',
    danger: '#b42318',
  },
} as const;

/**
 * Item types share the ink tones: the icon and label tell them apart, and yellow stays
 * reserved for recording and the primary action.
 */
const NEUTRAL_DARK = '#d8d5ca';
const NEUTRAL_LIGHT = '#3d3c37';
export const TYPE_COLORS: Record<'dark' | 'light', Record<ItemType, string>> = {
  dark: { task: NEUTRAL_DARK, call: NEUTRAL_DARK, delegate: NEUTRAL_DARK, idea: NEUTRAL_DARK, learn: NEUTRAL_DARK, remember: NEUTRAL_DARK },
  light: { task: NEUTRAL_LIGHT, call: NEUTRAL_LIGHT, delegate: NEUTRAL_LIGHT, idea: NEUTRAL_LIGHT, learn: NEUTRAL_LIGHT, remember: NEUTRAL_LIGHT },
};
