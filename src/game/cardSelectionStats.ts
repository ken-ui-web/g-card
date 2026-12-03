import { type CardDefinition, getCard } from '../data/cards';
import { finalDamage, type BattleConfig } from './battle';

export type SelectionConfig = Pick<BattleConfig, 'damages' | 'heals'>;
export function cardSelectionStats(card: CardDefinition, trainLevel = card.runtimeTrainLevel ?? 0, config: SelectionConfig = { damages: {} }) {
  const training = card.type === 'rock';
  const trainingLabel = training ? `筋トレ +${trainLevel}` : card.fused ? '合成済み' : '筋トレ対象外';
  const damageEffect = card.effects.find(effect => effect.type === 'damage');
  const damage = finalDamage({ cardId: card.cardId, trainLevel }, config);
  const healing = card.effects.find(effect => effect.type === 'heal');
  const heal = healing?.type === 'heal' ? (config.heals?.[card.cardId] ?? healing.amount) + (card.cardId === 'P019' && trainLevel === 1 && config.heals?.[card.cardId] !== undefined ? 5 : 0) : null;
  let summary = '直接ダメージなし';
  let compact = '効果';
  let note = '';
  if (damageEffect?.type === 'damage' && damage !== null) {
    const hits = damageEffect.hits ?? 1;
    const total = damage * hits;
    summary = hits > 1 ? `${damage} × ${hits}回 ＝ ${total}ダメージ` : `${training && trainLevel > 0 ? '育成後' : '基本'} ${damage}ダメージ`;
    compact = `${total}ダメ`;
    if (damageEffect.condition === 'selfLifeLower') {
      const high = total * (damageEffect.multiplierIfCondition ?? 1);
      note = `自分のライフが少ないと${high}ダメージ`;
      compact = `${total}〜${high}`;
    }
    if (damageEffect.comboBonus) note = `${getCard(damageEffect.comboBonus.requiresCardInDeck).name}入りなら${total + damageEffect.comboBonus.add * hits}ダメージ`;
    if (heal !== null) summary += `・HP${heal}回復`;
  } else {
    const drain = card.effects.find(effect => effect.type === 'drain');
    const delayed = card.effects.find(effect => effect.type === 'delayedDamage');
    const remaining = card.effects.find(effect => effect.type === 'damagePerOpponentRemaining');
    if (drain?.type === 'drain') { summary = `${drain.amount}ダメージ・与えた分回復`; compact = `${drain.amount}ダメ`; }
    else if (delayed?.type === 'delayedDamage') { summary = `次ラウンド終了時に${delayed.amount}ダメージ`; compact = `遅延${delayed.amount}`; }
    else if (remaining?.type === 'damagePerOpponentRemaining') { summary = `相手の残り枚数 × ${remaining.per}ダメージ`; compact = `枚数×${remaining.per}`; }
    else if (heal !== null) { summary = `HP${heal}回復`; compact = `回復${heal}`; }
  }
  return { trainingLabel, trained: training && trainLevel > 0, damage, summary, compact, note };
}
