import { beforeEach, expect, it, vi } from 'vitest';
import { callApi } from './api';
import { saveBattleDeck } from './battleDeck';
vi.mock('./api', () => ({ callApi: vi.fn() }));
beforeEach(() => vi.clearAllMocks());
const deck = ['a', 'b', 'c', 'd'];
it('does not send a fresh, unchanged deck before every CPU match', async () => {
  expect(await saveBattleDeck('school', [...deck], deck, true)).toBeNull();
  expect(callApi).not.toHaveBeenCalled();
});
it('saves changed order or stale ownership rather than bypassing the server', async () => {
  await saveBattleDeck('school', [...deck].reverse(), deck, true);
  await saveBattleDeck('school', deck, deck, false);
  expect(callApi).toHaveBeenCalledTimes(2);
});
