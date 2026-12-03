export interface PeriodAccessReceipt { key: string; firstAccessAt: string }
const storageKey = 'g-card-period-access-v1';
let receipt: { tag: string; key: string } | null = null;
function sessionTag(session: string): string {
  let hash = 2166136261;
  for (let index = 0; index < session.length; index++) hash = Math.imul(hash ^ session.charCodeAt(index), 16777619);
  return `${session.length}:${(hash >>> 0).toString(16)}`;
}
export function rememberPeriodAccess(session: string, next: PeriodAccessReceipt | null | undefined): void {
  if (!next || !/^\d{4}-\d{2}-\d{2}:\d{2}:\d{2}$/.test(next.key) || !Number.isFinite(Date.parse(next.firstAccessAt))) return;
  receipt = { tag: sessionTag(session), key: next.key };
  try { localStorage.setItem(storageKey, JSON.stringify(receipt)); } catch { /* In-memory deduplication still works. */ }
}
export function hasPeriodAccess(session: string, key: string): boolean {
  const tag = sessionTag(session);
  if (receipt?.tag === tag && receipt.key === key) return true;
  try {
    const saved = JSON.parse(localStorage.getItem(storageKey) || 'null') as typeof receipt;
    return saved?.tag === tag && saved.key === key;
  } catch { return false; }
}
