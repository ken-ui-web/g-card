import { isEventCard } from './cards';

export interface FusionCard { ownedId: string; cardId: string; trainLevel: number; fusionUsed?: boolean; trainingSpent?: number | null }
export function fusionPreview(card: FusionCard) {
  if (!isEventCard(card.cardId)) return null;
  const santa = card.cardId === 'G023';
  const used = Boolean(card.fusionUsed || !santa && card.trainLevel > 0);
  const added = santa ? Math.max(0, Math.min(12, 20 - card.trainLevel)) : 5;
  return { used, added, wasted: santa ? 12 - added : 0, after: santa ? card.trainLevel + added : card.cardId === 'C018' ? 45 : 40 };
}
