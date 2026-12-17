import { availableCards, isEventCard } from '../data/cards';
import { toDeckSlots, validDeckSlots, type DeckSlots } from '../data/deckSlots';

export type DeckPreset = { name: string; slots: DeckSlots };
export type CollectionReward = { count: number; reward: number; claimed: boolean };
export interface PlayerCollection {
  deckPresets?: DeckPreset[];
  acquiredCardIds?: string[];
  collectionCount?: number;
  collectionRewards?: CollectionReward[];
}

export const collectionTiers = [[10, 100], [20, 150], [30, 200], [40, 250]] as const;
const normalCardIds = new Set(availableCards.filter((card) => !isEventCard(card.cardId)).map((card) => card.cardId));

export function deckPresetsOrDefault(presets: DeckPreset[] | undefined, savedDeck: string[]): DeckPreset[] {
  return presets ?? [
    { name: 'デッキ1', slots: toDeckSlots(savedDeck) },
    { name: 'デッキ2', slots: toDeckSlots([]) },
    { name: 'デッキ3', slots: toDeckSlots([]) },
  ];
}

export function collectionProgress(acquiredIds: string[], claimed: number[]) {
  return {
    collectionCount: [...new Set(acquiredIds)].filter((id) => normalCardIds.has(id)).length,
    collectionRewards: collectionTiers.map(([count, reward]) => ({ count, reward, claimed: claimed.includes(count) })),
  };
}

export function currentDeckPresets(presets: DeckPreset[] | undefined, savedDeck: string[], playableIds: string[]) {
  return deckPresetsOrDefault(presets, savedDeck).map((preset) => ({ ...preset, slots: validDeckSlots(preset.slots, playableIds) }));
}
