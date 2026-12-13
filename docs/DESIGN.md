# Idea Bucket v2: "Signal" design system

Inspiration: an editorial radio front page (carbon and chalk, a single red on-air "tally", hairline
rules, monospace timestamps, a segmented level meter used as a masthead) plus the animejs.com
signal spectrum (bright saturated hues on near-black, small radii, stacked offset colour stripes).

## Principles
- **Front page, not cards.** Lists are rows separated by 1px hairlines (`line` token), not floating
  boxes. Panels (`panel` token, radius 12) are used only for grouped controls.
- **Mono for data.** Times, counts, dates, sizes, versions and section labels are JetBrains Mono,
  uppercase for labels with letter-spacing 1.2. Everything else is Inter.
- **One red.** `tally` is reserved for recording, destructive actions and "live" states.
- **Spectrum for meaning.** Each item type has a signal colour (`TYPE_COLORS`), used for a 3px
  left stripe on rows, the type glyph and graph nodes. Never as large backgrounds.
- **Motion is physical.** Reanimated springs from `MOTION` (src/ui/theme.ts). Press = scale 0.97
  spring. Lists animate in with `FadeInDown.springify()` staggered 30 ms (max 10 rows). Layout
  changes use `LinearTransition.springify()`. Respect reduced motion (`useReducedMotion`).
- **Smooth scrolling.** Long lists use `@shopify/flash-list`. No heavy work in render. Haptics
  (`expo-haptics`) on record start/stop, complete, trash.

## Tokens (src/core/design.ts, src/ui/theme.ts)
- Colours: `usePalette()` → bg, panel, panelHi, line, lineStrong, ink, muted, faint, tally,
  onTally, ok, warn, danger. `useTypeColor()(type)` → spectrum colour.
- Fonts: `FONTS.regular|medium|semibold|bold|black|mono|monoBold` (loaded in the root layout via
  `@expo-google-fonts/inter` and `@expo-google-fonts/jetbrains-mono`).
- Radius: `RADIUS.xs 2, sm 4, md 8, lg 12, pill`. Spacing: `SPACE`.
- Type scale: masthead 44/0.9 Inter Black tracking -1.5; h1 28 bold -0.6; h2 20 semibold;
  body 16/22 regular; small 13/18; label 11 mono bold uppercase tracking 1.2.

## Signature elements
1. **Masthead**: "IDEA BUCKET" in Inter Black, ink colour, with a mono strap line below:
   `SUN 13 DEC · 21:40 · 2 IN QUEUE · SYNCED 2M AGO`.
2. **Level meter**: 28 vertical segments in two rows (L/R style), each 6px wide with 3px gaps.
   Segments light from left in spectrum order; the last 5 are `tally`. A peak tick holds for
   600 ms. Idle: segments breathe at very low level. Driven by `state.level` (0..1) from
   `useCapture()` via a Reanimated shared value; each segment is an `Animated.View` whose
   opacity is derived on the UI thread.
3. **Record key**: a wide pill (height 72, radius pill) in `tally`, label `● REC` (mono bold);
   while recording it becomes `■ STOP  0:12` and its background pulses with the level.
   After save, a `SAVED ✓` mono label slides up and fades.
4. **Stripe accent** (from animejs): three stacked 4px horizontal bars yellow/green/cyan offset by
   6px, used beside section titles and the logo lockup.
5. **Logo** (assets/logo.svg): a bucket built from stacked spectrum segments (red at the bottom
   up to violet), with a red "drop" above. `src/ui/Logo.tsx` renders it with react-native-svg.

## Screens (mobile)
- **Tab bar**: custom, 4 tabs (Capture, Items, Graph, Settings). Background `bg`, top hairline,
  mono 10px labels, active tab has a 2px spectrum underline that slides with a spring.
- **Capture** (`src/app/(tabs)/index.tsx`): masthead, strap line, level meter, record key,
  setup warnings (no model / no API key) as hairline rows with an arrow, update banner when an
  update is available, `TODAY` rail: rows with mono time `01:03`, type glyph, text (2 lines).
  Swipe right = done (ok colour), swipe left = trash (tally). Uses ReanimatedSwipeable.
- **Items** (`items.tsx`): large title, search field (hairline bottom border only), horizontally
  scrolling view chips (All, Today, This week, Recurring, By person) with an animated
  indicator, filter sheet (type multi-select with spectrum dots, open/done/all). FlashList of
  sections: sticky mono section header `TASKS · 8` with stripe accent; rows as on Capture plus
  `×3` count badge (mono) and due date.
- **Item detail** (`item/[id].tsx`): type picker as spectrum chips, text editor (large, no box,
  hairline below), person and due fields, Done toggle, Move to trash, "What you said" with
  excerpts in a mono timestamped list and full transcript collapsible, related items, and
  "Similar" items computed from the graph.
- **Graph** (`(tabs)/graph.tsx`): Obsidian-style force graph (see src/ui/graph/). Pinch zoom,
  pan, tap node → highlight neighbours and show a bottom sheet card with the item; double tap
  opens the item. Filter chips: types, show done, show people.
- **Settings**: grouped panels: Sync (status, connect, pairing link and QR), AI provider,
  AI re-sort (export for AI, import result from file or clipboard, preview before apply),
  Speech model, Recording, Evening digest, Storage and trash (usage, delete transcribed audio,
  open trash), Backup (export/import), About and updates (version, check, download & install).
- **Trash** (`trash.tsx`): trashed items with Restore per row, `EMPTY TRASH` (confirm dialog).
- **Queue** (`queue.tsx`): restyle only.

## Website
Same tokens as CSS custom properties in `web/src/styles.css`. See `web/README.md`.
