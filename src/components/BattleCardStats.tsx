import type { CardDefinition } from '../data/cards';
import { cardSelectionStats, type SelectionConfig } from '../game/cardSelectionStats';

export function BattleCardStats({ card, trainLevel, config, compact = false }: { card: CardDefinition; trainLevel?: number; config?: SelectionConfig; compact?: boolean }) {
  const stats = cardSelectionStats(card, trainLevel, config);
  return <div className={`battle-card-stats${stats.trained ? ' is-trained' : ''}${compact ? ' battle-card-stats--compact' : ''}`} title={`${stats.trainingLabel} · ${stats.summary}${stats.note ? ` · ${stats.note}` : ''}`}>
    <b>{compact && card.type !== 'rock' ? card.fused ? '合成済' : '—' : stats.trainingLabel}</b>
    <small>{compact ? stats.compact : stats.summary}</small>
    {!compact && stats.note && <em>{stats.note}</em>}
  </div>;
}
