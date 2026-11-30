import { afterEach, expect, it, vi } from 'vitest';
import { clearSchoolPermission, declineSchoolPermission, finishSchoolPermission, needsSchoolPermission, requestSchoolPermission, schoolPermissionSnapshot } from './schoolPermission';
afterEach(() => { finishSchoolPermission(false); clearSchoolPermission(); vi.useRealTimers(); });
const clock = (time: string) => { vi.useFakeTimers(); vi.setSystemTime(new Date(`2026-12-01T${time}:00+09:00`)); };

it('授業時間の重複した要求は1つの確認にまとめ、はいの後だけ続行する', async () => {
  clock('09:00');
  const first = requestSchoolPermission();
  expect(requestSchoolPermission()).toBe(first);
  expect(schoolPermissionSnapshot()).toMatchObject({declined:false,period:{label:'1時間目'}});
  expect(needsSchoolPermission()).toBe(true);
  finishSchoolPermission(true);
  expect(await first).toBe(true);
  expect(schoolPermissionSnapshot()).toBeNull();
  expect(await requestSchoolPermission()).toBe(true);
  expect(needsSchoolPermission()).toBe(false);
});
it('いいえではログインを許可せず、注意文を読む間も確認を維持する', async () => {
  clock('09:00');
  const pending = requestSchoolPermission();
  declineSchoolPermission();
  expect(schoolPermissionSnapshot()?.declined).toBe(true);
  expect(needsSchoolPermission()).toBe(true);
  finishSchoolPermission(false);
  expect(await pending).toBe(false);
  expect(needsSchoolPermission()).toBe(true);
});
it('許可はその校時だけで、ログアウトや次の校時は再確認する', async () => {
  clock('09:00');
  const first = requestSchoolPermission(); finishSchoolPermission(true); await first;
  clearSchoolPermission(); expect(needsSchoolPermission()).toBe(true);
  const second = requestSchoolPermission(); finishSchoolPermission(true); await second;
  vi.setSystemTime(new Date('2026-12-01T09:40:00+09:00'));
  expect(needsSchoolPermission()).toBe(true);
  const next = requestSchoolPermission(); expect(schoolPermissionSnapshot()?.period.label).toBe('2時間目');
  finishSchoolPermission(false); expect(await next).toBe(false);
});
it('休み時間は確認画面を出さず、そのまま続行する', async () => {
  clock('09:35');
  expect(await requestSchoolPermission()).toBe(true);
  expect(schoolPermissionSnapshot()).toBeNull();
});
it('ログアウトで途中の確認も中止し、次のログインへ承諾を持ち越さない', async () => {
  clock('09:00');
  const pending = requestSchoolPermission();
  clearSchoolPermission();
  expect(await pending).toBe(false);
  expect(schoolPermissionSnapshot()).toBeNull();
  expect(needsSchoolPermission()).toBe(true);
  const next = requestSchoolPermission();
  expect(next).not.toBe(pending);
  finishSchoolPermission(true);
  expect(await next).toBe(true);
});
