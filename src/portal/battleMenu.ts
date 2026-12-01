import { callApi, isGuest, type BattleDeckConfig } from './api';
import { loadBattleConfig, validateBattleConfig } from './battleConfig';
import { loadCpuRecent, type CpuRecent } from './cpuRecent';
import { patchBootstrapCache } from './bootstrapCache';

export interface BattleMenu { decks: BattleDeckConfig[]; recent: CpuRecent; lastDeck?: string[] }
const pending = new Map<string, Promise<BattleMenu>>();

// Always check live configuration on entry; only simultaneous callers share work.
export function loadBattleMenu(session: string): Promise<BattleMenu> {
  const existing = pending.get(session);
  if (existing) return existing;
  const request = (async () => {
    let menu: BattleMenu;
    if (isGuest(session)) {
      const [decks, recent] = await Promise.all([loadBattleConfig(session), loadCpuRecent(session)]);
      menu = { decks, recent };
    } else {
      try { menu = await callApi<BattleMenu>('getBattleMenu', session); }
      catch (error) {
        // Allow the frontend and GAS deployments to roll out in either order.
        if ((error as Error & { code?: string }).code !== 'NOT_IMPLEMENTED') throw error;
        const [decks, recent] = await Promise.all([loadBattleConfig(session), loadCpuRecent(session)]);
        menu = { decks, recent };
      }
      validateBattleConfig(menu.decks);
      patchBootstrapCache(session, (current) => ({ ...current, battleConfig: menu.decks }));
    }
    return menu;
  })().finally(() => { if (pending.get(session) === request) pending.delete(session); });
  pending.set(session, request);
  return request;
}
