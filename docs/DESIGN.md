# Design: Paper

A broadsheet on cream paper. Every column earns its place, and the only colour on the page is the one that matters: the signal yellow that means "recording" or "do this".

Inspired by a style reference for a print magazine's website (cream canvas, serif editorial type, hairline rules, a single yellow accent). We borrow the qualities, not the brand.

## Principles

1. **One colour, one job.** Signal yellow `#ffc500` is a fill, always with ink text. It marks the record button while recording, the one primary action on a screen, and the current selection. Never yellow text on paper.
2. **The serif carries the voice.** Source Serif 4 for everything editorial: titles, item text, transcripts. Hanken Grotesk for chrome only: tabs, buttons, labels, settings. JetBrains Mono only for times, dates, durations and counts.
3. **Cream, not white.** The page is `#fdfcf3`. White `#ffffff` is a raised input or card; `#fdfbe4` is the one featured block per screen.
4. **Hairlines, never shadows.** Depth comes from surface steps and 1px rules (`#e3e1d6`). No drop shadows, no glows, no gradients.
5. **Square and quiet.** Buttons, chips, tags and inputs have 0 to 2px corners; cards at most 8px. Round only for round things: the record dot, status dots.
6. **Calm motion.** Rows fade in and slide when the list changes; presses scale to 0.98. Nothing loops except the live recording indicator. Reduced motion turns it all off.

## Tokens

| Role | Paper | Night |
| --- | --- | --- |
| bg | `#fdfcf3` | `#141413` |
| panel | `#ffffff` | `#1c1b19` |
| panelHi (featured) | `#fdfbe4` | `#25231f` |
| line | `#e3e1d6` | `rgba(253,252,243,.12)` |
| lineStrong | `#c9c7bb` | `rgba(253,252,243,.26)` |
| ink | `#141413` | `#fdfcf3` |
| muted | `#5f5e58` | `#aaa79d` |
| faint | `#86847c` | `#7f7c73` |
| tally (signal yellow) | `#ffc500` | `#ffc500` |
| onTally | `#141413` | `#141413` |
| ok / warn / danger | `#2f7a3e` / `#8f5a0c` / `#b42318` | `#7fbf86` / `#e0a43a` / `#ff6b5a` |

Source of truth: `src/core/design.ts` (app) and `web/src/styles.css` (website).

## Type scale

Caption 13 · body 16 · subheading 18 · heading 24 · title 28 to 34 (serif 400, tracking -0.5px). Weights 400 and 500, 600 at most. Labels are sentence case, sans 13, muted, untracked.

## The mark

A record dot whose top-right edge peels back like paper: the spoken moment turning into a note. Ink dot, yellow underside. It does not depend on the app's name. Source: `src/core/logo.ts`; icons regenerate with `npx tsx scripts/make-icons.ts`.

## Don't

- No tracked uppercase labels or eyebrows.
- No colour per item type: icons and labels tell types apart.
- No second accent colour.
- No shadows, no pills on non-round things, no emoji.
