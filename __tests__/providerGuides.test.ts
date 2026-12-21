import { KEY_TROUBLESHOOTING, PROVIDER_GUIDES } from '../src/core/providerGuides';

describe('provider guides', () => {
  it('covers the four presets with https links and a usable endpoint', () => {
    expect(PROVIDER_GUIDES.map((g) => g.id)).toEqual(['nvidia', 'groq', 'openrouter', 'gemini']);
    for (const g of PROVIDER_GUIDES) {
      expect(g.site).toMatch(/^https:\/\//);
      expect(g.baseUrl).toMatch(/^https:\/\//);
      expect(g.model.length).toBeGreaterThan(2);
      expect(g.steps.length).toBeGreaterThanOrEqual(5);
    }
  });
  it('has an answer for the common failures', () => {
    expect(KEY_TROUBLESHOOTING.some((t) => /DEGRADED/.test(t.problem))).toBe(true);
  });
});
