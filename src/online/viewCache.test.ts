import { expect, it, vi } from 'vitest';
import { deriveView, type OnlineRoom } from './protocol';
import { createViewCache } from './viewCache';
const room = (): OnlineRoom => ({ meta: { battleId: 'room', deckMode: 'owned', hostUid: 'a', guestUid: 'b', seed: 1, protocolVersion: 2, createdAt: 1, expiresAt: 999999 }, players: {
  a: { nickname: 'A', maxLife: 100, connected: true, lastSeen: 1 }, b: { nickname: 'B', maxLife: 100, connected: true, lastSeen: 1 },
} });
it('replays once for 100 heartbeats while keeping the actual room presence mutable', async () => {
  const derive = vi.fn(deriveView), cached = createViewCache(derive), current = room();
  const first = await cached(current);
  for (let i = 0; i < 100; i++) {
    current.players!.a.lastSeen++;
    current.players!.b.connected = !current.players!.b.connected;
    expect(await cached(current)).toBe(first);
  }
  expect(derive).toHaveBeenCalledTimes(1);
  current.forfeit = { winnerUid: 'a', loserUid: 'b', at: 50000 };
  expect((await cached(current)).phase).toBe('forfeit');
  expect(derive).toHaveBeenCalledTimes(2);
});
it('invalidates on game inputs including HP, choices and final proofs', async () => {
  const derive = vi.fn(deriveView), cached = createViewCache(derive), current = room();
  await cached(current);
  current.players!.a.maxLife = 110; await cached(current);
  current.rounds = { 1: { choices: { a: -1 } } }; await cached(current);
  current.final = { a: { entries: [], salt: 'proof' } }; await cached(current);
  expect(derive).toHaveBeenCalledTimes(4);
});
it('shares in-flight replay, retries failures and never shares different games', async () => {
  const derive = vi.fn(deriveView).mockRejectedValueOnce(new Error('temporary'));
  const cached = createViewCache(derive), current = room();
  const pending = cached(current);
  expect(cached(current)).toBe(pending);
  await expect(pending).rejects.toThrow('temporary');
  await cached(current);
  current.meta.battleId = 'other'; await cached(current);
  expect(derive).toHaveBeenCalledTimes(3);
});
