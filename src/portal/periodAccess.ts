import { callApi, isGuest } from './api';
import { pendingBootstrap } from './bootstrapCache';
import { hasPeriodAccess, rememberPeriodAccess, type PeriodAccessReceipt } from './periodAccessState';
import { schoolAdmin, schoolNow } from './schoolAccess';
import { schoolPeriodAt } from './schoolTime';

const pending = new Map<string, Promise<boolean>>();
const retryAfter = new Map<string, number>();
// Called on an actual visit/interaction, never by a periodic presence heartbeat.
// Login/bootstrap normally includes the receipt, so it needs no extra request.
export function recordPeriodVisit(session: string | null): Promise<boolean> {
  const period = schoolPeriodAt(schoolNow());
  if (!session || isGuest(session) || schoolAdmin(session) || !period || hasPeriodAccess(session, period.key)) return Promise.resolve(true);
  const key = `${session}:${period.key}`;
  const existing = pending.get(key);
  if (existing) return existing;
  if (performance.now() < (retryAfter.get(key) ?? 0)) return Promise.resolve(false);
  const request = (async () => {
    try {
      // Share the initial load instead of competing with it during a class login.
      await pendingBootstrap(session)?.catch(() => null);
      if (hasPeriodAccess(session, period.key)) return true;
      const result = await callApi<{ periodAccess: PeriodAccessReceipt | null }>('recordPeriodAccess', session);
      rememberPeriodAccess(session, result.periodAccess);
      return hasPeriodAccess(session, period.key);
    } catch { return false; }
    finally {
      pending.delete(key);
      // Bound memory to the currently relevant period/session.
      retryAfter.clear(); retryAfter.set(key, performance.now() + 15_000);
    }
  })();
  pending.set(key, request);
  return request;
}
