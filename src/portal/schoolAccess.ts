export interface SchoolAccess { enabled: boolean; serverNow: string; overrideUntil: string | null }
export const schoolAccessMessage = '利用時間外です。平日8:00〜16:00は、ログイン・ログインボーナス・テスト・振り返り報酬のみ利用できます。先生が許可した時間は、ほかの機能も利用できます。';
const clock = new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Tokyo', weekday: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
export function schoolRestrictedAt(time = Date.now()): boolean {
  const parts = clock.formatToParts(time);
  const part = (name: string) => parts.find(p => p.type === name)?.value ?? '';
  const minutes = Number(part('hour')) * 60 + Number(part('minute'));
  return ['Mon', 'Tue', 'Wed', 'Thu', 'Fri'].includes(part('weekday')) && minutes >= 480 && minutes < 960;
}
export function schoolAccessBlocked(status: SchoolAccess | null, admin: boolean, time = Date.now()): boolean {
  return !admin && status?.enabled !== false && schoolRestrictedAt(time) && !(status?.overrideUntil && Date.parse(status.overrideUntil) > time);
}
export function schoolRouteAllowed(hash: string): boolean {
  // Match the actual App router; accepting unknown query variants would reach
  // its legacy battle fallback instead of a learning page.
  return ['', '#/home', '#/tests', '#/reflections'].includes(hash) || hash.startsWith('#/tests?');
}
export const schoolBlockedActions = new Set([
  'buyCard', 'sellCard', 'openPack', 'fuseCard', 'train', 'saveDeck', 'saveDeckPreset', 'claimCollectionRewards', 'reportBattle',
  'getCpuRecent', 'getBattleMenu', 'onlineJoin', 'onlineDeck', 'getRanking',
  'getBattleConfig', 'getPublicBattleConfig', 'getPublicShopConfig',
  'getChristmas', 'previewChristmas', 'getPublicChristmas', 'verifyGuestInvite', 'equipFrame',
  'getTower', 'changeTower', 'sendFeedback',
]);
let status: SchoolAccess | null = null;
let receivedAt = 0;
let sessionRole: { session: string; admin: boolean } | null = null;
export const schoolAccessEvent = 'g-card-school-access-changed';
const publish = () => { if (typeof window !== 'undefined' && window.dispatchEvent) window.dispatchEvent(new Event(schoolAccessEvent)); };
export const readSchoolAccess = () => status;
// Synchronize once, then follow monotonic elapsed time rather than device clock changes.
export const schoolNow = () => status ? Date.parse(status.serverNow) + performance.now() - receivedAt : Date.now();
export function updateSchoolAccess(next: SchoolAccess): void {
  if (typeof next.enabled !== 'boolean' || !Number.isFinite(Date.parse(next.serverNow)) || next.overrideUntil !== null && !Number.isFinite(Date.parse(next.overrideUntil))) return;
  if (status && Date.parse(next.serverNow) < Date.parse(status.serverNow)) return;
  status = next; receivedAt = performance.now(); publish();
}
export function updateSchoolRole(session: string, role: string): void {
  const admin = role === 'admin';
  if (sessionRole?.session === session && sessionRole.admin === admin) return;
  sessionRole = { session, admin }; publish();
}
export const schoolAdmin = (session: string | null) => Boolean(session && sessionRole?.session === session && sessionRole.admin);
export const schoolBlocked = (session: string | null) => schoolAccessBlocked(status, schoolAdmin(session), schoolNow());
