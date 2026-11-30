import { expect, it } from 'vitest';
import { mondayPeriods, otherWeekdayPeriods, schoolPeriodAt } from './schoolTime';
const at = (date: string, time: string) => Date.parse(`${date}T${time}:00+09:00`);

it('写真の月曜・火〜金曜の普通校時を開始から終了直前まで判定する', () => {
  for (const [date, periods] of [['2026-12-07',mondayPeriods],['2026-12-01',otherWeekdayPeriods],['2026-12-02',otherWeekdayPeriods],['2026-12-03',otherWeekdayPeriods],['2026-12-04',otherWeekdayPeriods]] as const) {
    for (const period of periods) {
      expect(schoolPeriodAt(at(date,period.start)-1)).toBeNull();
      expect(schoolPeriodAt(at(date,period.start))).toMatchObject(period);
      expect(schoolPeriodAt(at(date,period.end)-1)).toMatchObject(period);
      expect(schoolPeriodAt(at(date,period.end))).toBeNull();
    }
  }
});
it('月曜の5時間目と帰りの学活を、火〜金曜と分ける', () => {
  expect(schoolPeriodAt(at('2026-12-07','13:35'))?.label).toBe('5時間目');
  expect(schoolPeriodAt(at('2026-12-01','13:35'))).toBeNull();
  expect(schoolPeriodAt(at('2026-12-07','14:30'))?.label).toBe('帰りの学活');
  expect(schoolPeriodAt(at('2026-12-01','14:30'))?.label).toBe('5時間目');
  expect(schoolPeriodAt(at('2026-12-07','15:00'))).toBeNull();
  expect(schoolPeriodAt(at('2026-12-01','15:00'))?.label).toBe('6時間目');
});
it('給食・掃除・昼休み・土日は対象外で、端末のタイムゾーンに依存しない', () => {
  for (const date of ['2026-12-07','2026-12-01']) for (const time of ['08:00','08:35','09:35','12:35','12:50','13:15','13:25','16:00']) expect(schoolPeriodAt(at(date,time))).toBeNull();
  for (const date of ['2026-12-05','2026-12-06']) expect(schoolPeriodAt(at(date,'09:00'))).toBeNull();
  expect(schoolPeriodAt(Date.parse('2026-12-01T00:40:00Z'))).toMatchObject({weekday:'火曜日',label:'2時間目',start:'09:40',end:'10:30'});
});
