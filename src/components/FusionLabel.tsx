import { isEventCard } from '../data/cards';
import './FusionLabel.css';

export function FusionLabel({ cardId, trainLevel = 0, fusionUsed = false, damage }: { cardId: string; trainLevel?: number; fusionUsed?: boolean; damage?: number | null }) {
  const used = isEventCard(cardId) && (fusionUsed || cardId !== 'G023' && trainLevel === 1);
  if (!used && !(cardId === 'G023' && trainLevel > 0)) return null;
  const lines = cardId === 'C018' ? ['45ダメージを与え、','相手の残りカード1枚を','効果なしにする'] : cardId === 'P019' ? ['HPを40回復する','次に受けるダメージを','10減らす'] : [`${damage ?? 30 + trainLevel}ダメージを与え、`,'自分のHPを10回復する'];
  return <>{used && <span className="fusion-label">合成済み</span>}<span className={`fusion-effect fusion-effect--${cardId}`} aria-hidden="true">{lines.map(line => <span key={line}>{line}</span>)}</span></>;
}
