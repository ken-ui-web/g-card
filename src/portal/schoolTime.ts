export interface SchoolPeriod { label: string; start: string; end: string }
const morning: readonly SchoolPeriod[] = [
  {label:'朝の学活',start:'08:15',end:'08:30'},
  {label:'1時間目',start:'08:40',end:'09:30'},
  {label:'2時間目',start:'09:40',end:'10:30'},
  {label:'3時間目',start:'10:40',end:'11:30'},
  {label:'4時間目',start:'11:40',end:'12:30'},
];
export const mondayPeriods: readonly SchoolPeriod[] = [...morning,
  {label:'5時間目',start:'13:35',end:'14:25'},
  {label:'帰りの学活',start:'14:30',end:'14:40'},
];
export const otherWeekdayPeriods: readonly SchoolPeriod[] = [...morning,
  {label:'5時間目',start:'13:45',end:'14:35'},
  {label:'6時間目',start:'14:45',end:'15:35'},
  {label:'帰りの学活',start:'15:40',end:'15:50'},
];
export interface CurrentSchoolPeriod extends SchoolPeriod { key: string; weekday: string }
const japanClock = new Intl.DateTimeFormat('en-GB', {
  timeZone:'Asia/Tokyo',weekday:'short',year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
});
const weekdays = ['Mon','Tue','Wed','Thu','Fri'];
const minutes = (time: string) => Number(time.slice(0,2))*60+Number(time.slice(3,5));

// Normal school timetable, JST. Start is included, end is excluded.
// Lunch, cleaning, breaks and weekends do not require the reminder.
export function schoolPeriodAt(time = Date.now()): CurrentSchoolPeriod | null {
  const parts = japanClock.formatToParts(time);
  const part = (type: string) => parts.find(item => item.type === type)?.value ?? '';
  const day = weekdays.indexOf(part('weekday'));
  if (day < 0) return null;
  const now = Number(part('hour'))*60+Number(part('minute'));
  const period = (day === 0 ? mondayPeriods : otherWeekdayPeriods).find(p => now >= minutes(p.start) && now < minutes(p.end));
  return period ? {...period,key:`${part('year')}-${part('month')}-${part('day')}:${period.start}`,weekday:['月','火','水','木','金'][day]+'曜日'} : null;
}
