import { callApi, isGuest } from './api';
import { pendingBootstrap } from './bootstrapCache';
import { hasRecentPlayTimeCheck } from './playTime';

const pending = new Map<string, Promise<void>>();
export function ensurePlayTimeCheck(session: string, force = false): Promise<void> {
  if (isGuest(session) || !force && hasRecentPlayTimeCheck(session)) return Promise.resolve();
  const existing = pending.get(session);
  if (existing) return existing;
  const request = (async () => {
    const bootstrap = pendingBootstrap(session);
    if (!force && bootstrap) {
      try { await bootstrap; } catch { /* The independent check can still succeed. */ }
      if (hasRecentPlayTimeCheck(session)) return;
    }
    await callApi('getPlayLimit', session);
  })().finally(() => { if (pending.get(session) === request) pending.delete(session); });
  pending.set(session, request);
  return request;
}
