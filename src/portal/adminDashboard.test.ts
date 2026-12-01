import { afterEach, expect, it, vi } from 'vitest';
import { callApi } from './api';
import { cachedDashboard, loadDashboard } from './adminDashboard';
vi.mock('./api', () => ({ callApi: vi.fn() }));
afterEach(() => { vi.useRealTimers(); vi.clearAllMocks(); });
it('shares requests, briefly reuses a result and explicitly refreshes on demand', async () => {
  vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-01T12:00:00Z'));
  vi.mocked(callApi).mockResolvedValue({ date: '2026-12-01', students: 30 });
  await Promise.all([loadDashboard('admin-a'), loadDashboard('admin-a', true)]);
  expect(callApi).toHaveBeenCalledTimes(1);
  await loadDashboard('admin-a'); expect(callApi).toHaveBeenCalledTimes(1);
  expect(cachedDashboard('admin-b')).toBeNull();
  await loadDashboard('admin-a', true); expect(callApi).toHaveBeenCalledTimes(2);
  vi.advanceTimersByTime(30_001);
  expect(cachedDashboard('admin-a')).toBeNull();
  await loadDashboard('admin-a'); expect(callApi).toHaveBeenCalledTimes(3);
});
it('releases a failed request so manual retry can succeed', async () => {
  vi.mocked(callApi).mockRejectedValueOnce(new Error('timeout')).mockResolvedValueOnce({ students: 30 });
  await expect(loadDashboard('admin-retry')).rejects.toThrow('timeout');
  await expect(loadDashboard('admin-retry', true)).resolves.toMatchObject({ students: 30 });
});
