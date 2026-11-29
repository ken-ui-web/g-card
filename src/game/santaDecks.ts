import { getCard } from '../data/cards';
import { CHRISTMAS_FRAME_ID } from '../data/frames';
import { trainingCap } from '../data/trainingCaps';
import type { DeckEntry } from './battle';
import { nextRandom } from './cpu';

// Draw a complete deck, never four independent cards from the combined pool.
export const santaDecks = [
  { id: '4', name: '攻撃・妨害・反射型', weight: 30, cards: ['G023', 'G012', 'C011', 'P010'] },
  { id: '2', name: '効果封じ型', weight: 20, cards: ['G023', 'G012', 'C018', 'P019'] },
  { id: '1', name: '万能型', weight: 30, cards: ['G023', 'G009', 'C018', 'P019'] },
  { id: '5', name: '防御突破型', weight: 10, cards: ['G023', 'G009', 'C010', 'P010'] },
  { id: '3', name: '回復・反撃型', weight: 10, cards: ['G023', 'C018', 'P019', 'P010'] },
] as const;

export function santaDeck(seed: number) {
  const draw = nextRandom(seed);
  let point = draw.value * 100;
  const deck = santaDecks.find(candidate => { point -= candidate.weight; return point < 0; }) ?? santaDecks[4];
  return { id: deck.id, ids: [...deck.cards], seed: draw.seed };
}

export function santaDeckEntries(ids: string[], training: number): DeckEntry[] {
  return ids.map(cardId => ({
    cardId, ownedId: `santa-${cardId}`,
    trainLevel: cardId === 'C018' || cardId === 'P019' ? 1 : getCard(cardId).type === 'rock' ? Math.min(training, trainingCap(cardId)) : 0,
    ...(cardId === 'G023' ? { frameId: CHRISTMAS_FRAME_ID } : {}),
  }));
}
