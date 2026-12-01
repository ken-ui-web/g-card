import { expect, it, vi } from 'vitest';
import { cardArtUrl } from './cardArt';
it('keeps art URLs stable across application releases and separates preview from full art', () => {
  const before = cardArtUrl('G001-front.webp');
  vi.stubEnv('VITE_BUILD_VERSION', 'a-different-app-release');
  expect(cardArtUrl('G001-front.webp')).toBe(before);
  expect(before).toMatch(/images\/cards\/G001-front.webp\?v=[a-f0-9]{16}$/);
  expect(cardArtUrl('G001-front.webp', 'preview')).toMatch(/images\/card-previews\/G001-front.webp\?v=[a-f0-9]{16}$/);
  vi.unstubAllEnvs();
});
