import { newTowerSave, type TowerRound, type TowerSave } from '../game/tower';

export const guestTowerKey = 'g-card-tower-guest-v1';
export const loadLocalTower = (key: string): TowerSave => {
  const raw = localStorage.getItem(key);
  return raw ? JSON.parse(raw) as TowerSave : newTowerSave();
};
export function guestTowerBadge(): boolean {
  try { return loadLocalTower(guestTowerKey).badge; }
  catch { return false; }
}

export function towerDevice() {
  const key = 'g-card-tower-device-v1';
  const current = localStorage.getItem(key);
  if (current) return current;
  const id = crypto.randomUUID();
  localStorage.setItem(key, id);
  return id;
}

export interface TowerDraft {
  revision: number;
  rounds: TowerRound[];
  pick?: string;
  pending?: TowerRound;
  opened?: boolean;
  summary?: boolean;
}
const draftKey = (id: string) => `g-card-tower-battle-v1:${id}`;
export function loadTowerDraft(id: string): TowerDraft {
  const raw = localStorage.getItem(draftKey(id));
  return raw ? JSON.parse(raw) as TowerDraft : { revision: 0, rounds: [] };
}
export function saveTowerDraft(id: string, current: TowerDraft, next: TowerDraft): TowerDraft {
  if (loadTowerDraft(id).revision !== current.revision) throw new Error('この対戦は別のタブで更新されました。画面を開き直してください。');
  const value = { ...next, revision: current.revision + 1 };
  localStorage.setItem(draftKey(id), JSON.stringify(value));
  return value;
}
export function clearTowerDraft(id: string) {
  try { localStorage.removeItem(draftKey(id)); } catch { /* A saved result can still be viewed. */ }
}
