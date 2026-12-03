import { afterEach, describe, expect, it, vi } from 'vitest';

afterEach(() => {
  vi.clearAllTimers();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
  vi.resetModules();
});

describe('GAS通信の進行表示', () => {
  it('records a lesson visit silently, without adding a loading indicator', async () => {
    vi.stubEnv('VITE_GAS_URL', 'https://example.invalid/gas'); vi.resetModules();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    let reply!: (response: Response) => void;
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>(resolve => { reply = resolve; })));
    const { callApi, getApiActivity } = await import('./api');
    const request = callApi('recordPeriodAccess', 'school-session');
    expect(getApiActivity()).toHaveLength(0);
    reply(new Response(JSON.stringify({ ok: true, data: { periodAccess: { key: '2026-12-03:08:40', firstAccessAt: '2026-12-02T23:41:00Z' } } }), { status: 200 }));
    await request; expect(getApiActivity()).toHaveLength(0);
    const { hasPeriodAccess } = await import('./periodAccessState');
    expect(hasPeriodAccess('school-session', '2026-12-03:08:40')).toBe(true);
  });
  it('accepts an unrestricted null play limit without retrying it as a network error', async () => {
    vi.useFakeTimers(); vi.stubEnv('VITE_GAS_URL', 'https://example.invalid/gas'); vi.resetModules();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    const fetchMock = vi.fn(async () => new Response(JSON.stringify({ ok: true, data: null }), { status: 200 }));
    vi.stubGlobal('fetch', fetchMock);
    const { callApi, getApiActivity } = await import('./api');
    let value: unknown = 'pending';
    void callApi('getPlayLimit', 'school-session').then((result) => { value = result; }).catch((error) => { value = error; });
    await vi.advanceTimersByTimeAsync(2000);
    expect(value).toBeNull(); expect(fetchMock).toHaveBeenCalledTimes(1); expect(getApiActivity()).toHaveLength(0);
  });
  it('ends a stalled dashboard request instead of silently retrying for 90 seconds', async () => {
    vi.useFakeTimers(); vi.stubEnv('VITE_GAS_URL', 'https://example.invalid/gas'); vi.resetModules();
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    const fetchMock = vi.fn((_url: string, options: RequestInit) => new Promise<Response>((_resolve, reject) => {
      options.signal!.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
    }));
    vi.stubGlobal('fetch', fetchMock);
    const { callApi, getApiActivity } = await import('./api');
    let failure: Error | undefined;
    void callApi('adminDashboard', 'school-session').catch((error: Error) => { failure = error; });
    await vi.advanceTimersByTimeAsync(20_001);
    expect(failure?.message).toContain('ダッシュボード');
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(getApiActivity()).toHaveLength(0);
  });
  it('通信中だけ操作を通知し、並行する通信をそれぞれ終了まで追う', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-02T17:00:00+09:00'));
    vi.stubEnv('VITE_GAS_URL', 'https://example.invalid/gas');
    vi.resetModules();
    const { callApi, getApiActivity } = await import('./api');
    const replies: ((response: Response) => void)[] = [];
    vi.stubGlobal('window', { setTimeout, clearTimeout });
    vi.stubGlobal('fetch', vi.fn(() => new Promise<Response>((resolve) => { replies.push(resolve); })));

    const selling = callApi('sellCard', 'school-session');
    const loading = callApi('adminDashboard', 'school-session');
    expect(getApiActivity().map((request) => request.action)).toEqual(['sellCard', 'adminDashboard']);

    replies[0](new Response(JSON.stringify({ ok: true, data: { gPoint: 100 } }), { status: 200 }));
    await selling;
    expect(getApiActivity().map((request) => request.action)).toEqual(['adminDashboard']);

    replies[1](new Response(JSON.stringify({ ok: true, data: { students: 35 } }), { status: 200 }));
    await loading;
    expect(getApiActivity()).toEqual([]);
  });
});
