import { afterEach, expect, it, vi } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { EconomyPages } from './EconomyPages';
import type { BootstrapData } from './api';

afterEach(() => vi.unstubAllGlobals());
it('opens the pack list by default while preserving an explicit individual-card link', () => {
  const data = {
    ownedCards: [], lastDeck: [], cardMaster: [], profile: { gPoint: 1000 },
    daily: { packsBought: 0 }, economy: { packDailyLimit: 10 },
    packs: [{ packId: 'demo', name: 'デモパック', cardsPerPack: 3, price: 200, cardPool: [], rarityRates: { N: 100 }, pityCount: 0 }],
  } as unknown as BootstrapData;
  const render = () => renderToStaticMarkup(<EconomyPages page="shop" session="school-session" data={data} onState={() => {}} />);
  vi.stubGlobal('location', { hash: '#/shop' });
  const packs = render();
  expect(packs).toContain('id="shop-pack-panel"');
  expect(packs).toContain('デモパック');
  expect(packs).not.toContain('id="shop-single-panel"');
  vi.stubGlobal('location', { hash: '#/shop?tab=single' });
  expect(render()).toContain('id="shop-single-panel"');
});
