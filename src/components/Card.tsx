import { FramedArt } from './FramedArt';
import { FusionLabel } from './FusionLabel';
import { cardArtUrl } from '../data/cardArt';
import { useVisibleEffects } from './useVisibleEffects';
import { typeLabels, type CardDefinition, type CardType } from '../data/cards';

export type CardSide = 'front' | 'back';

type CardProps = {
  card: CardDefinition;
  side?: CardSide;
  backType?: CardType | 'unknown';
  damage?: number | null;
  width?: number;
  className?: string;
  thumbnail?: boolean;
  preview?: boolean;
  frameId?: string;
  trainLevel?: number;
  fusionUsed?: boolean;
};

const asset = (path: string) => `${import.meta.env.BASE_URL}${path}`;

export function Card({ card, side = 'front', backType, damage, width, className = '', thumbnail = false, preview = false, frameId, trainLevel = card.runtimeTrainLevel ?? 0, fusionUsed = false }: CardProps) {
  const effectsRef = useVisibleEffects<HTMLDivElement>(['SR', 'SSR'].includes(card.rarity) || Boolean(frameId), '.economy-card--sr,.economy-card--ssr');
  const type = backType ?? card.type;
  const image = side === 'back'
    ? `images/card-parts/back-${type}.webp`
    : `images/${thumbnail ? 'card-tips' : 'cards'}/${card.frontImage}`;
  const imageUrl = side === 'front' && !thumbnail ? cardArtUrl(card.frontImage, preview || width !== undefined && width <= 110 ? 'preview' : 'full') : asset(image);
  const label = side === 'back'
    ? `${type === 'unknown' ? '種類不明' : typeLabels[type]}のカードの裏面。${card.rarity === 'SSR' ? 'SSR。' : ''}カード名と効果は未公開`
    : `${card.name}。${typeLabels[card.type]}。${card.text}${damage !== null && damage !== undefined ? `。最終ダメージ${damage}` : ''}`;

  return (
    <div ref={effectsRef} className={`card card--${side} ${card.rarity === 'SSR' ? 'card--ssr' : ''} ${className}`} style={width ? { width: `min(${width}px, 100%)` } : undefined} role="img" aria-label={label}>
      <FramedArt frameId={frameId}>
        {side === 'back' && type === 'unknown' ? <span className="card__unknown" aria-hidden="true">?</span> : side === 'front' && (fusionUsed || card.fused || card.cardId === 'G023' && trainLevel > 0 || (card.cardId === 'C018' || card.cardId === 'P019') && trainLevel === 1) ? <span className="fusion-art"><img src={imageUrl} loading="lazy" decoding="async" alt="" draggable={false} /><FusionLabel cardId={card.cardId} trainLevel={trainLevel} fusionUsed={fusionUsed || card.fused} damage={damage} /></span> : <img src={imageUrl} loading="lazy" decoding="async" alt="" draggable={false} />}
        {side === 'back' && card.rarity === 'SSR' && <><img className="card__ssr-border" src={asset('images/card-parts/back-ssr-overlay.png')} alt="" draggable={false} /><span className="card__ssr-badge" aria-hidden="true">SSR</span></>}
        {side === 'front' && damage !== null && damage !== undefined && <span className="card__damage" aria-hidden="true">{damage}</span>}
      </FramedArt>
    </div>
  );
}
