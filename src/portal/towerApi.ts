import { changeTower, type TowerCommand, type TowerSave } from '../game/tower';
import { callApi, isGuest, type BootstrapData } from './api';
import { isBootstrapFresh, patchBootstrapCache, readBootstrapCache, requestBootstrap, writeBootstrapCache } from './bootstrapCache';
import { guestTowerKey, loadLocalTower } from './towerStorage';

export interface TowerStatus { published: boolean; save: TowerSave }
export const publicTower = () => callApi<{ published: boolean }>('getPublicTower', null);

function localKey(session: string, preview: boolean) {
  if (!preview) return guestTowerKey;
  // Scope previews to the same signed login so they cannot affect another account.
  let key = 2166136261;
  for (const char of session) key = Math.imul(key ^ char.charCodeAt(0), 16777619);
  return `g-card-tower-preview-v1:${key >>> 0}`;
}

export async function getTower(session: string, preview: boolean): Promise<TowerStatus> {
  if (preview || isGuest(session)) {
    const status = preview ? await callApi<{ published: boolean }>('previewTower', session) : await publicTower();
    return { published: status.published, save: loadLocalTower(localKey(session, preview)) };
  }
  const result = await callApi<TowerStatus>('getTower', session);
  patchBootstrapCache(session, data => ({ ...data, tower: { published: result.published, badge: result.save.badge } }));
  return result;
}

export async function towerInventory(session: string, fresh = false): Promise<BootstrapData> {
  if (isGuest(session)) return callApi<BootstrapData>('bootstrap', session);
  const cached = readBootstrapCache(session);
  if (!fresh && cached && isBootstrapFresh(cached)) return cached.data;
  const data = await requestBootstrap(session);
  if (writeBootstrapCache(session, data, Date.now(), cached?.revision ?? 0)) return data;
  return readBootstrapCache(session)?.data ?? data;
}

export async function sendTowerCommand(session: string, preview: boolean, save: TowerSave, command: TowerCommand): Promise<TowerStatus> {
  const requestId = crypto.randomUUID();
  if (!preview && !isGuest(session)) {
    const result = await callApi<TowerStatus>('changeTower', session, { command, revision: save.revision }, requestId);
    patchBootstrapCache(session, data => ({ ...data, tower: { published: result.published, badge: result.save.badge } }));
    return result;
  }
  const access = preview ? await callApi<{ published: boolean }>('previewTower', session) : await publicTower();
  if (!preview && !access.published && command.kind !== 'retire') throw new Error('タワーは現在公開されていません。挑戦の記録は保存されています。');
  const account = command.kind === 'register' || command.kind === 'start' ? await towerInventory(session, true) : null;
  const key = localKey(session, preview);
  const next = changeTower(loadLocalTower(key), command, { requestId, revision: save.revision, owned: account?.ownedCards, maxLife: account?.profile.maxLife, seed: crypto.getRandomValues(new Uint32Array(1))[0] });
  localStorage.setItem(key, JSON.stringify(next));
  return { published: access.published, save: next };
}
