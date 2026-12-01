import { beforeEach, expect, it, vi } from 'vitest';
import { callApi } from './api';
import { pendingBootstrap } from './bootstrapCache';
import { hasRecentPlayTimeCheck } from './playTime';
import { ensurePlayTimeCheck } from './playTimeCheck';
vi.mock('./api', () => ({ callApi: vi.fn(), isGuest: (session: string) => session === 'guest:local' }));
vi.mock('./bootstrapCache', () => ({ pendingBootstrap: vi.fn() }));
vi.mock('./playTime', () => ({ hasRecentPlayTimeCheck: vi.fn() }));
beforeEach(() => { vi.resetAllMocks(); });
it('uses the check already included in login/bootstrap', async () => {
  vi.mocked(hasRecentPlayTimeCheck).mockReturnValue(true);
  await ensurePlayTimeCheck('school');
  expect(callApi).not.toHaveBeenCalled();
});
it('waits for a pending bootstrap rather than issuing an extra request', async () => {
  vi.mocked(pendingBootstrap).mockReturnValue(Promise.resolve({} as never));
  vi.mocked(hasRecentPlayTimeCheck).mockReturnValueOnce(false).mockReturnValueOnce(true);
  await ensurePlayTimeCheck('school');
  expect(callApi).not.toHaveBeenCalled();
});
it('shares concurrent checks but always allows explicit manual rechecking', async () => {
  vi.mocked(callApi).mockResolvedValue(null);
  await Promise.all([ensurePlayTimeCheck('school'), ensurePlayTimeCheck('school')]);
  expect(callApi).toHaveBeenCalledTimes(1);
  vi.mocked(hasRecentPlayTimeCheck).mockReturnValue(true);
  await ensurePlayTimeCheck('school', true);
  expect(callApi).toHaveBeenCalledTimes(2);
});
