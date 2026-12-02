import { callApi, portalConfigured } from './api';
import { readSchoolAccess, updateSchoolAccess, type SchoolAccess } from './schoolAccess';
let pending: Promise<SchoolAccess | null> | null = null;
let lastCheck = -Infinity;
export function refreshSchoolAccess(force = false): Promise<SchoolAccess | null> {
  if (!portalConfigured) return Promise.resolve(readSchoolAccess());
  if (pending) return pending;
  if (performance.now() - lastCheck < (force ? 1000 : 60000)) return Promise.resolve(readSchoolAccess());
  lastCheck = performance.now();
  pending = callApi<SchoolAccess>('getSchoolAccess', null).then(data => { updateSchoolAccess(data); return data; }).finally(() => { pending = null; });
  return pending;
}
