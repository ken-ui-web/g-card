import { expect, it } from 'vitest';
import { schoolAccessBlocked, schoolRestrictedAt, schoolRouteAllowed } from './schoolAccess';
const at = (day: string, time: string) => Date.parse(`2026-12-${day}T${time}+09:00`);
it('平日8時を含み16時を含まない。朝・休憩を含め、土日は制限しない', () => {
  for (const day of ['01','02','03','04','07']) {
    expect(schoolRestrictedAt(at(day,'07:59:59'))).toBe(false);
    for (const time of ['08:00:00','08:10:00','09:35:00','13:20:00','15:59:59']) expect(schoolRestrictedAt(at(day,time))).toBe(true);
    expect(schoolRestrictedAt(at(day,'16:00:00'))).toBe(false);
  }
  for (const day of ['05','06']) expect(schoolRestrictedAt(at(day,'09:00:00'))).toBe(false);
});
it('管理者と一時許可は利用可能、許可期限ちょうどで自動終了する', () => {
  const now = at('02','10:00:00'), status = { enabled: true, serverNow: new Date(now).toISOString(), overrideUntil: new Date(now + 15 * 60000).toISOString() };
  expect(schoolAccessBlocked(null,false,now)).toBe(true);
  expect(schoolAccessBlocked(null,true,now)).toBe(false);
  expect(schoolAccessBlocked(status,false,now)).toBe(false);
  expect(schoolAccessBlocked(status,false,now+15*60000)).toBe(true);
  expect(schoolAccessBlocked(status,false,at('02','16:00:00'))).toBe(false);
});
it('ログイン用ホーム・テスト・振り返りを許可し、直リンクやクエリでも遊びに入れない', () => {
  for (const hash of ['','#/home','#/tests','#/reflections','#/tests?id=1']) expect(schoolRouteAllowed(hash)).toBe(true);
  for (const hash of ['#/','#/home?bypass=1','#/reflections?bypass=1','#/online','#/battle','#/battle?santa=1','#/shop','#/training','#/collection','#/ranking','#/christmas','#/admin']) expect(schoolRouteAllowed(hash)).toBe(false);
});

it('OFFなら学校時間の制限を解除し、ONの状態に戻すと再び制限する', () => {
  const now = at('02','10:00:00');
  const off = { enabled:false, serverNow:new Date(now).toISOString(), overrideUntil:null };
  expect(schoolAccessBlocked(off,false,now)).toBe(false);
  expect(schoolAccessBlocked({...off,enabled:true},false,now)).toBe(true);
});
