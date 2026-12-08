import type { ReactNode } from 'react';
import { battleCardDefinition, getCard, typeLabels } from '../data/cards';
import type { ChoiceRequest, PlayerIndex, PlayerState } from '../game/battle';
import { Card } from './Card';
import './effectHands.css';

interface EffectCard {
  id: string | number;
  label: string;
  slot?: number;
  art: ReactNode;
  selected?: boolean;
  disabled?: boolean;
  onSelect?: () => void;
}

export function effectTargetsOwn(kind: ChoiceRequest['kind']) {
  return kind === 'own' || kind === 'swapOwn' || kind === 'encrypt';
}

function EffectHand({ owner, cards }: { owner: '自分' | '相手'; cards: EffectCard[] }) {
  return <section className="effect-hand" aria-label={`${owner}の残りカード`}>
    <h3><span>{owner}のカード</span><small>残り{cards.length}枚</small></h3>
    {cards.length > 0 ? <ul>{cards.map(({ id, label, slot, art, selected, disabled, onSelect }) => <li key={id}>
      {onSelect ? <button type="button" className="effect-hand-card" aria-pressed={Boolean(selected)}
        aria-label={`${slot}番 ${label}`} disabled={disabled} onClick={onSelect}>
        {art}<span>{label}</span><small>{slot}番</small>
      </button> : <div className="effect-hand-card">{art}<span>{label}</span></div>}
    </li>)}</ul> : <p>残りカードなし</p>}
  </section>;
}

export function EffectHands({ own, opponent }: { own: EffectCard[]; opponent: EffectCard[] }) {
  return <div className="effect-hands">
    <EffectHand owner="自分" cards={own} />
    <EffectHand owner="相手" cards={opponent} />
  </div>;
}

export function LocalEffectHands({ players, viewer, request, selected, onSelect }: {
  players: [PlayerState, PlayerState];
  viewer: PlayerIndex;
  request?: ChoiceRequest;
  selected?: string | null;
  onSelect?: (id: string) => void;
}) {
  const enemy = viewer === 0 ? 1 : 0;
  const targetSide = request && (effectTargetsOwn(request.kind) ? viewer : enemy);
  const hand = (side: PlayerIndex): EffectCard[] => players[side].hand.map((instance, index) => {
    const canSelect = targetSide === side && request?.kind !== 'allOpponent' &&
      request?.options.some(card => card.instanceId === instance.instanceId);
    const known = instance.revealedTo?.includes(viewer);
    const front = side === viewer ? canSelect && !players[viewer].blind : known;
    const hidden = side === viewer ? players[viewer].blind : players[side].encrypted && !instance.publicType && !known;
    const type = hidden ? '種類不明' : typeLabels[instance.currentType];
    const label = front ? getCard(instance.cardId).name : type;
    return {
      id: instance.instanceId,
      label,
      slot: index + 1,
      art: <Card preview card={battleCardDefinition(instance.cardId, instance.trainLevel)} frameId={instance.frameId}
        side={front ? 'front' : 'back'} backType={hidden ? 'unknown' : instance.currentType} />,
      selected: selected === instance.instanceId,
      onSelect: canSelect && onSelect ? () => onSelect(instance.instanceId) : undefined,
    };
  });
  return <EffectHands own={hand(viewer)} opponent={hand(enemy)} />;
}
