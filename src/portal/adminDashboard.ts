import { callApi } from './api';
import { japanDay } from './playTime';

export type LoginUser = { email: string; role: string; className: string; number: string; name: string };
export type PeriodAccess = { key: string; label: string; start: string; end: string; users: { email: string; className: string; number: string; name: string; firstAccessAt: string }[] };
export type DashboardDay = { date: string; students: number; logins: number; loginUsers: LoginUser[]; periodAccess?: PeriodAccess[]; accessTrackingStartedAt?: string | null; testAttempts: number; reflectionSubmissions: number; pointsIssued: number; pointsSpent: number };
export type Dashboard = Omit<DashboardDay, 'loginUsers'> & { todayLoginUsers: LoginUser[]; yesterday: DashboardDay; fetchedAt?: number };

let cache: { session: string; data: Dashboard; fetchedAt: number } | null = null;
const pending = new Map<string, Promise<Dashboard>>();
export function cachedDashboard(session: string): Dashboard | null {
  return cache?.session === session && Date.now() >= cache.fetchedAt && Date.now() - cache.fetchedAt < 30_000 && japanDay(cache.fetchedAt) === japanDay() ? cache.data : null;
}
export function loadDashboard(session: string, force = false): Promise<Dashboard> {
  const existing = pending.get(session);
  if (existing) return existing;
  const cached = !force && cachedDashboard(session);
  if (cached) return Promise.resolve(cached);
  const request = callApi<Dashboard>('adminDashboard', session).then((data) => {
    const fetchedAt = Date.now();
    const result = { ...data, fetchedAt };
    cache = { session, data: result, fetchedAt };
    return result;
  }).finally(() => { if (pending.get(session) === request) pending.delete(session); });
  pending.set(session, request);
  return request;
}
