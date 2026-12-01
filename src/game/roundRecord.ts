import type { CardType } from '../data/cards';
import type { RoundLog } from './battle';

export interface RoundRecord {
  round: number;
  cards: [string, string];
  types: [CardType, CardType];
  winner: 0 | 1 | null;
  damageTaken: [number, number];
  healing: [number, number];
  lifeAfter: [number, number];
}

export function roundRecord(log: RoundLog): RoundRecord {
  const damageTaken: [number, number] = [0, 0], healing: [number, number] = [0, 0];
  for (const event of log.events) {
    if (event.kind === 'damage') damageTaken[event.target] += event.amount;
    if (event.kind === 'heal') healing[event.actor] += event.amount;
  }
  return { round: log.round, cards: [log.cards[0].cardId, log.cards[1].cardId], types: [log.cards[0].currentType, log.cards[1].currentType], winner: log.winner, damageTaken, healing, lifeAfter: [...log.lifeAfter] };
}
