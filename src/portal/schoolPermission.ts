import { schoolPeriodAt, type CurrentSchoolPeriod } from './schoolTime';

export interface SchoolPermissionPrompt { period: CurrentSchoolPeriod; declined: boolean }
let prompt: SchoolPermissionPrompt | null = null;
let approvedKey: string | null = null;
let pending: { promise: Promise<boolean>; resolve: (allowed: boolean) => void } | null = null;
const listeners = new Set<() => void>();
const publish = () => listeners.forEach(listener => listener());
export const schoolPermissionSnapshot = () => prompt;
export function subscribeSchoolPermission(listener: () => void) { listeners.add(listener); return () => { listeners.delete(listener); }; }
export function needsSchoolPermission(time = Date.now()) {
  const period = schoolPeriodAt(time);
  return Boolean(period && period.key !== approvedKey);
}
export function requestSchoolPermission(): Promise<boolean> {
  if (pending) return pending.promise;
  const period = schoolPeriodAt();
  if (!period || approvedKey === period.key) return Promise.resolve(true);
  let resolve!: (allowed: boolean) => void;
  const promise = new Promise<boolean>(done => { resolve = done; });
  pending = {promise,resolve}; prompt = {period,declined:false}; publish();
  return promise;
}
export function declineSchoolPermission() {
  if (prompt) { prompt = {...prompt,declined:true}; publish(); }
}
export function finishSchoolPermission(allowed: boolean) {
  if (!pending || !prompt) return;
  const resolve = pending.resolve;
  if (allowed) approvedKey = prompt.period.key;
  prompt = null; pending = null; publish(); resolve(allowed);
}
// An approval is only for this open app and this period, never a saved
// permission claim. Explicit logout makes a new login ask again.
export function clearSchoolPermission() { approvedKey = null; if (pending) finishSchoolPermission(false); }
