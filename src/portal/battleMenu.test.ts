import { beforeEach, expect, it, vi } from 'vitest';
import { callApi } from './api';
import { loadBattleMenu } from './battleMenu';
vi.mock('./api', () => ({ callApi: vi.fn(), isGuest: (session: string) => session === 'guest:local' }));
vi.mock('./bootstrapCache', () => ({ patchBootstrapCache: vi.fn() }));
const decks = ['sample', 'cpu-1', 'cpu-2', 'cpu-3'].map((deckId) => ({ deckId, name: deckId, cardIds: ['G001', 'G002', 'C008', 'P001'], maxLife: 100, rockTrainLevel: 0 }));
const menu = { decks, recent: { 1: [], 2: [], 3: [] } };
beforeEach(() => vi.clearAllMocks());
it('shares simultaneous entry requests and uses one GAS call for config and recent matches', async () => {
  vi.mocked(callApi).mockResolvedValue(menu);
  const [a, b] = await Promise.all([loadBattleMenu('school'), loadBattleMenu('school')]);
  expect(a).toBe(b);
  expect(callApi).toHaveBeenCalledTimes(1);
  expect(callApi).toHaveBeenCalledWith('getBattleMenu', 'school');
  await loadBattleMenu('school');
  expect(callApi).toHaveBeenCalledTimes(2); // An actual new entry checks admin settings again.
});
it('does not reuse the school account response for a different account', async () => {
  vi.mocked(callApi).mockResolvedValue(menu);
  await Promise.all([loadBattleMenu('school-a'), loadBattleMenu('school-b')]);
  expect(callApi).toHaveBeenCalledTimes(2);
});
it('supports the previous GAS deployment while rolling out', async () => {
  vi.mocked(callApi).mockRejectedValueOnce(Object.assign(new Error('old deployment'), { code: 'NOT_IMPLEMENTED' }))
    .mockResolvedValueOnce(decks).mockResolvedValueOnce(menu.recent);
  expect((await loadBattleMenu('school')).decks).toEqual(decks);
});
