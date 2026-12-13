import type { ItemType } from './types';

/**
 * Shared design tokens (phone + website). Keep in sync with web/src/styles.css custom properties.
 * "Linen": grey-white woven cloth by day, black cloth by night (a faint thread texture is laid
 * over the whole screen). Ink text, hairline rules, no shadows, and one red reserved for
 * recording and the primary action.
 */
export const TOKENS = {
  dark: {
    bg: '#0e0e0f',
    panel: '#171718',
    panelHi: '#202022',
    line: 'rgba(255,255,255,0.10)',
    lineStrong: 'rgba(255,255,255,0.22)',
    ink: '#efefed',
    muted: '#a3a3a0',
    faint: '#77777a',
    tally: '#ff4b4b',
    onTally: '#0e0e0f',
    ok: '#7fbf86',
    warn: '#e0a43a',
    danger: '#ff7a6b',
  },
  light: {
    bg: '#ececea',
    panel: '#f6f6f4',
    panelHi: '#e3e3e0',
    line: '#d5d5d1',
    lineStrong: '#b8b8b3',
    ink: '#161616',
    muted: '#58585a',
    faint: '#848482',
    tally: '#d4361e',
    onTally: '#ffffff',
    ok: '#2f7a3e',
    warn: '#8f5a0c',
    danger: '#a3200f',
  },
} as const;

/**
 * Item types share the ink tones: the icon and label tell them apart, and red stays
 * reserved for recording and the primary action.
 */
const NEUTRAL_DARK = '#d4d4d1';
const NEUTRAL_LIGHT = '#3a3a3a';
export const TYPE_COLORS: Record<'dark' | 'light', Record<ItemType, string>> = {
  dark: { task: NEUTRAL_DARK, call: NEUTRAL_DARK, delegate: NEUTRAL_DARK, idea: NEUTRAL_DARK, learn: NEUTRAL_DARK, remember: NEUTRAL_DARK },
  light: { task: NEUTRAL_LIGHT, call: NEUTRAL_LIGHT, delegate: NEUTRAL_LIGHT, idea: NEUTRAL_LIGHT, learn: NEUTRAL_LIGHT, remember: NEUTRAL_LIGHT },
};
