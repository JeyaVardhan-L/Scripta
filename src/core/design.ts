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
    ok: '#8dff55',
    warn: '#ffa828',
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
    ok: '#1e9800',
    warn: '#bc3f00',
    danger: '#c8001b',
  },
} as const;

/** Signal spectrum per item type: bright on dark, deep on light. */
export const TYPE_COLORS: Record<'dark' | 'light', Record<ItemType, string>> = {
  dark: { task: '#4d9cff', call: '#8dff55', delegate: '#ffa828', idea: '#ffe22a', learn: '#26f2d5', remember: '#e962bf' },
  light: { task: '#1369c7', call: '#1e9800', delegate: '#bc3f00', idea: '#9a7c00', learn: '#008b99', remember: '#b0298b' },
};

/** The logo's segment colours, bottom to top. */
export const SPECTRUM = ['#ff4b4b', '#ff7d36', '#ffa828', '#ffe22a', '#8dff55', '#26f2d5', '#4d9cff', '#a369ff'] as const;
