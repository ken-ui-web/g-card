import { callApi, type EconomyState } from './api';

export function saveBattleDeck(session: string, selected: string[], saved: string[], fresh: boolean): Promise<EconomyState | null> {
  if (fresh && selected.length === 4 && selected.every((id, index) => id === saved[index])) return Promise.resolve(null);
  return callApi<EconomyState>('saveDeck', session, { ownedIds: selected });
}
