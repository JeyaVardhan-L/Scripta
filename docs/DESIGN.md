# Design: Linen

Scripta: spoken words fly away, written ones stay. The page is woven cloth, warm white canvas by day and black cloth by night, with ink text and hairline rules. The only colour is the red that means "recording" or "do this".

The website's editorial layout borrows the qualities of a print magazine's site (serif type, hairlines, one accent), not its brand.

## Principles

1. **One colour, one job.** Red (`#d4361e` linen, `#ff4b4b` night) marks the record button while recording, the one primary action on a screen, and the current selection. It is a fill with `onTally` text on it.
2. **The serif carries the voice.** Source Serif 4 for everything editorial: titles, item text, transcripts. Hanken Grotesk for controls: tabs, buttons, labels, settings. JetBrains Mono only for times, dates, durations and counts.
3. **Canvas, not paper.** A faint woven tile (`assets/texture-*.png`, `web/public/texture-*.png`, from `scripts/make-texture.ts`) lies over every screen and never takes touches. Surfaces step from bg to panel to panelHi; no cream, no pure white.
4. **Hairlines, never shadows.** No drop shadows, glows or gradients.
5. **Square and quiet.** 0 to 2px corners on controls, at most 8px on cards. Round only for round things.
6. **Calm motion.** Rows fade and slide when the list changes; presses scale to 0.98; the live waveform is the only thing that moves on its own. Reduced motion turns it all off. Swipes need a clear 40px sideways drag, and trashing offers Undo.

## Tokens

| Role | Linen | Night |
| --- | --- | --- |
| bg | `#e6e3dc` | `#121212` |
| panel | `#efede7` | `#1b1b1b` |
| panelHi (featured) | `#dcd9d1` | `#242424` |
| line | `#cdc9bf` | `rgba(255,255,255,.10)` |
| lineStrong | `#b0aca1` | `rgba(255,255,255,.22)` |
| ink | `#161616` | `#efefed` |
| muted | `#58585a` | `#a3a3a0` |
| faint | `#848482` | `#77777a` |
| tally (red) | `#d4361e` | `#ff4b4b` |
| onTally | `#ffffff` | `#121212` |
| ok / warn / danger | `#2f7a3e` / `#8f5a0c` / `#a3200f` | `#7fbf86` / `#e0a43a` / `#ff7a6b` |

Source of truth: `src/core/design.ts` (app) and `web/src/styles.css` (website). Name and slogan: `src/core/brand.ts`.

## Type scale

Caption 13 · body 16 · subheading 18 · heading 24 · title 28 to 34 (serif 400, tracking -0.5px). Weights 400 and 500, 600 at most. Labels are sentence case, sans 13, muted, untracked.

## The mark

A record dot whose top-right edge peels back like paper: the spoken moment turning into a note. The dot is the theme's ink (dark on linen, light on night) and the underside is red. It does not depend on the app's name. Source: `src/core/logo.ts`; icons regenerate with `npx tsx scripts/make-icons.ts`.

## Don't

- No tracked uppercase labels or eyebrows.
- No cream, no yellow.
- No colour per item type: icons and labels tell types apart.
- No second accent colour.
- No shadows, no pills on non-round things, no emoji.
