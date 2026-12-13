import { SWIPE } from '../src/ui/swipe';

// Regression: a positive dragOffsetFromRight made every row capture the touch and blocked scrolling (v0.4.14).
describe('item row swipe tuning', () => {
  it('uses the sign the swipe library expects on each side', () => {
    expect(SWIPE.dragOffsetFromLeft).toBeGreaterThan(0);
    expect(SWIPE.dragOffsetFromRight).toBeLessThan(0);
  });
  it('needs a deliberate drag before acting', () => {
    expect(SWIPE.leftThreshold).toBeGreaterThan(SWIPE.dragOffsetFromLeft);
    expect(SWIPE.rightThreshold).toBeGreaterThan(-SWIPE.dragOffsetFromRight);
  });
});
