import { beforeEach, expect, it, vi } from 'vitest';
import { callApi } from './api';
import { pendingBootstrap } from './bootstrapCache';
import { recordPeriodVisit } from './periodAccess';
import { rememberPeriodAccess } from './periodAccessState';
import { schoolAdmin, schoolNow } from './schoolAccess';

vi.mock('./api', () => ({ callApi: vi.fn(), isGuest: (session: string) => session === 'guest:local' }));
vi.mock('./bootstrapCache', () => ({ pendingBootstrap: vi.fn() }));
vi.mock('./schoolAccess', () => ({ schoolAdmin: vi.fn(), schoolNow: vi.fn() }));
const receipt = { key: '2026-12-03:08:40', firstAccessAt: '2026-12-02T23:41:00Z' };
beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(schoolNow).mockReturnValue(Date.parse('2026-12-03T08:41:00+09:00'));
});
it('ignores guests, admins, signed-out visitors and breaks', async () => {
  await recordPeriodVisit(null); await recordPeriodVisit('guest:local');
  vi.mocked(schoolAdmin).mockReturnValue(true); await recordPeriodVisit('admin');
  vi.mocked(schoolAdmin).mockReturnValue(false);
  vi.mocked(schoolNow).mockReturnValue(Date.parse('2026-12-03T09:35:00+09:00'));
  await recordPeriodVisit('break'); expect(callApi).not.toHaveBeenCalled();
});
it('shares concurrent visits and uses the server receipt to suppress further calls', async () => {
  vi.mocked(callApi).mockResolvedValue({ periodAccess: receipt });
  await Promise.all([recordPeriodVisit('student-a'), recordPeriodVisit('student-a')]);
  await recordPeriodVisit('student-a');
  expect(callApi).toHaveBeenCalledTimes(1);
  expect(callApi).toHaveBeenCalledWith('recordPeriodAccess', 'student-a');
  vi.mocked(schoolNow).mockReturnValue(Date.parse('2026-12-03T09:41:00+09:00'));
  vi.mocked(callApi).mockResolvedValue({ periodAccess: { ...receipt, key: '2026-12-03:09:40' } });
  await recordPeriodVisit('student-a'); expect(callApi).toHaveBeenCalledTimes(2);
});
it('waits for the normal initial load and reuses its receipt', async () => {
  vi.mocked(pendingBootstrap).mockImplementation(() => Promise.resolve().then(() => { rememberPeriodAccess('student-bootstrap', receipt); return {} as never; }));
  await recordPeriodVisit('student-bootstrap'); expect(callApi).not.toHaveBeenCalled();
});
it('does not treat failed or unacknowledged attempts as recorded, and throttles retry', async () => {
  let elapsed = 100_000;
  const monotonic = vi.spyOn(performance, 'now').mockImplementation(() => elapsed);
  try {
    vi.mocked(callApi).mockRejectedValueOnce(new Error('network')).mockResolvedValueOnce({ periodAccess: null }).mockResolvedValueOnce({ periodAccess: receipt });
    expect(await recordPeriodVisit('student-retry')).toBe(false);
    expect(await recordPeriodVisit('student-retry')).toBe(false);
    expect(callApi).toHaveBeenCalledTimes(1);
    elapsed += 15_001; expect(await recordPeriodVisit('student-retry')).toBe(false);
    elapsed += 15_001; expect(await recordPeriodVisit('student-retry')).toBe(true);
    await recordPeriodVisit('student-retry'); expect(callApi).toHaveBeenCalledTimes(3);
  } finally { monotonic.mockRestore(); }
});
