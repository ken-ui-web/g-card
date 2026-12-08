import { useEffect, useRef } from 'react';
import { Card } from '../components/Card';
import { EffectHands, effectTargetsOwn } from '../components/EffectHands';
import { battleCardDefinition, getCard, typeLabels, type CardType } from '../data/cards';
import type { OnlineEntry, OnlineView } from './protocol';

type Side = 0 | 1;

export function OnlineEffectPicker({ view, side, entries, legacy, selected, onSelect, type, onType, onSubmit, busy }: {
  view: OnlineView;
  side: Side;
  entries: OnlineEntry[] | null;
  legacy: boolean;
  selected: number[];
  onSelect: (next: number[]) => void;
  type: CardType;
  onType: (next: CardType) => void;
  onSubmit: (selection?: number[]) => void;
  busy: boolean;
}) {
  const panel = useRef<HTMLDivElement>(null);
  const enemy = side === 0 ? 1 : 0;
  const choosing = view.phase === 'target' && view.targetOwner === side;
  const requests = choosing && !legacy ? view.targetRequests ?? [] : [];
  const ready = requests.length > 0 && requests.every((request, index) =>
    request.options.includes(selected[index]) || selected[index] === -1 && request.optional);
  const revealed = view.reveal?.[side];
  const effectCard = choosing && revealed ? getCard(revealed.card.cardId) : null;

  useEffect(() => {
    if (choosing) panel.current?.scrollIntoView({ block: 'nearest' });
  }, [choosing, view.round]);

  const select = (requestIndex: number, value: number) => {
    const next = [...selected];
    next[requestIndex] = value;
    onSelect(next);
  };

  const hand = (owner: Side) => view.types[owner].flatMap((cardType, index) => {
    if (view.used[owner].includes(index)) return [];
    const requestIndex = requests.findIndex(request => request.kind !== 'allOpponent' &&
      effectTargetsOwn(request.kind) === (owner === side) && request.options.includes(index));
    const canSelect = requestIndex >= 0 || choosing && legacy && owner === enemy;
    const known = owner === side
      ? canSelect && !view.blind?.[side] ? view.known?.[side]?.[index] ?? entries?.[index] : undefined
      : view.knownTo?.[side]?.includes(index) ? view.known?.[enemy]?.[index] : undefined;
    const hidden = owner === side ? view.blind?.[side] || view.hidden?.[side]?.[index] : view.hidden?.[enemy]?.[index];
    const label = known ? getCard(known.cardId).name : hidden ? '種類不明' : typeLabels[cardType];
    return [{
      id: index,
      label,
      slot: index + 1,
      art: <Card preview card={battleCardDefinition(known?.cardId ?? (view.ssr[owner][index] ? 'C014' : 'G001'), known?.trainLevel)}
        frameId={view.frames?.[owner][index] ?? known?.frameId} side={known ? 'front' : 'back'} backType={hidden ? 'unknown' : cardType} />,
      selected: requestIndex >= 0 && selected[requestIndex] === index,
      disabled: busy,
      onSelect: canSelect ? () => legacy ? onSubmit([index]) : select(requestIndex, index) : undefined,
    }];
  });

  return <div ref={panel} className="online-effect-picker">
    <h2>効果発動</h2>
    {effectCard && <p><strong>{effectCard.name}</strong> · {effectCard.text}</p>}
    {choosing ? <p>{requests.some(request => request.kind === 'swapOwn') ? '交換するカードを双方から1枚ずつ選んでください。' :
      requests.some(request => request.kind === 'allOpponent') ? '相手の残りカードを確認して、効果を決めてください。' :
      '金色の枠が付いたカードから対象を選んでください。'}（20秒）</p> :
      <p role="status">{view.phase === 'target' ? '相手が対象を選んでいます…' : 'カードの情報を確認しています…'}</p>}
    <EffectHands own={hand(side)} opponent={hand(enemy)} />
    {choosing && (legacy ? <button type="button" className="button button--ghost" disabled={busy} onClick={() => onSubmit([-1])}>変更しない</button> : <>
      {requests.some(request => request.kind === 'own' || request.kind === 'encrypt') && <label className="effect-kind-select">
        変更後の種類<select value={type} disabled={busy} onChange={event => onType(event.target.value as CardType)}>
          {Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>}
      <div className="button-row effect-target-actions">
        {requests.map((request, index) => (request.kind === 'allOpponent' || request.optional) && <div className="effect-target-options" key={index}>
          {request.kind === 'allOpponent' && <button type="button" className="button button--ghost" disabled={busy}
            aria-pressed={selected[index] === request.options[0]} onClick={() => select(index, request.options[0])}>残り{request.options.length}枚を変更する</button>}
          {request.optional && <button type="button" className="button button--ghost" disabled={busy}
            aria-pressed={selected[index] === -1} onClick={() => select(index, -1)}>変更しない</button>}
        </div>)}
        <button type="button" className="button button--primary" disabled={busy || !ready} onClick={() => onSubmit()}>効果を決定する</button>
      </div>
    </>)}
  </div>;
}
