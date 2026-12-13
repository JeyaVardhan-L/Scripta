import type { ItemType } from './types';

/** Shared design tokens (phone + website). Keep in sync with web/src/styles.css custom properties. */
export const TOKENS = {
  dark: {
    bg: '#121211',
    panel: '#1b1a19',
    panelHi: '#242321',
    line: 'rgba(246,244,242,0.12)',
    lineStrong: 'rgba(246,244,242,0.24)',
    ink: '#f6f4f2',
    muted: '#a5a39e',
    faint: '#70757c',
    tally: '#ff4b4b',
    onTally: '#ffffff',
    ok: '#5fb36b',
    warn: '#e0a43a',
    danger: '#ff4b4b',
  },
  light: {
    bg: '#f6f4f2',
    panel: '#ffffff',
    panelHi: '#ecebe7',
    line: 'rgba(29,28,27,0.12)',
    lineStrong: 'rgba(29,28,27,0.24)',
    ink: '#1d1c1b',
    muted: '#55564f',
    faint: '#7c8191',
    tally: '#d4361e',
    onTally: '#ffffff',
    ok: '#2f8a42',
    warn: '#8f5a0c',
    danger: '#c8001b',
  },
} as const;

/**
 * Item types share the neutral ink tones: the icon and label tell them apart, and red stays
 * reserved for recording and the primary action.
 */
const NEUTRAL_DARK = '#c9c6c0';
const NEUTRAL_LIGHT = '#45443f';
export const TYPE_COLORS: Record<'dark' | 'light', Record<ItemType, string>> = {
  dark: { task: NEUTRAL_DARK, call: NEUTRAL_DARK, delegate: NEUTRAL_DARK, idea: NEUTRAL_DARK, learn: NEUTRAL_DARK, remember: NEUTRAL_DARK },
  light: { task: NEUTRAL_LIGHT, call: NEUTRAL_LIGHT, delegate: NEUTRAL_LIGHT, idea: NEUTRAL_LIGHT, learn: NEUTRAL_LIGHT, remember: NEUTRAL_LIGHT },
};
