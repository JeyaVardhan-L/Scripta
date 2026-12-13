/**
 * Swipe tuning for item rows (ReanimatedSwipeable). A row starts moving only after a clear
 * sideways drag, so vertical scrolling wins. NOTE: the library expects dragOffsetFromRight to be
 * NEGATIVE; a positive value makes every row grab the finger at once and the list cannot scroll.
 */
export const SWIPE = {
  friction: 2.4,
  dragOffsetFromLeft: 40,
  dragOffsetFromRight: -40,
  leftThreshold: 110,
  rightThreshold: 130,
} as const;
