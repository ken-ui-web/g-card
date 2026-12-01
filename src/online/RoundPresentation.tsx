import { useEffect, useState } from 'react';
import { Card } from '../components/Card';
import { playSfx } from '../audio/sfx';
import { battleCardDefinition, typeLabels } from '../data/cards';
import { resolvedRound } from './presentation';
import type { OnlineView, RoundPick } from './protocol';

function onlineCardDamage(pick: RoundPick): number | null {
  const card = battleCardDefinition(pick.card.cardId, pick.card.trainLevel);
  const damage = card.effects.find((effect) => effect.type === 'damage');
  return damage?.type === 'damage' ? damage.amount + (card.type === 'rock' ? (pick.card.trainLevel + (card.trainingBonus ?? 0)) * card.trainingMultiplier : 0) : null;
}

export function RoundPresentation({ view, side, names, onClose, mode = 'open' }: { view: OnlineView; side: 0 | 1; names: [string, string]; onClose: () => void; mode?: 'open' | 'result' }) {
  const [stage, setStage] = useState<'title' | 'suspense' | 'backs' | 'flipping' | 'fronts'>(mode === 'result' ? 'fronts' : 'title');
  const [canFlip, setCanFlip] = useState(false);
  useEffect(() => {
    if (stage === 'fronts' || stage === 'backs' || stage === 'flipping') return;
    const delay = stage === 'title' ? 1400 : 2200;
    const timer = window.setTimeout(() => setStage(stage === 'title' ? 'suspense' : 'backs'), delay);
    return () => window.clearTimeout(timer);
  }, [stage]);
  useEffect(() => {
    if (stage !== 'backs') return;
    const timer = window.setTimeout(() => setCanFlip(true), 2600);
    return () => window.clearTimeout(timer);
  }, [stage]);
  useEffect(() => {
    if (stage !== 'flipping') return;
    const timer = window.setTimeout(() => setStage('fronts'), 850);
    return () => window.clearTimeout(timer);
  }, [stage]);
  useEffect(() => {
    if (stage === 'title') playSfx('round');
    if (stage === 'fronts' && view.winner === null && view.events.some((event) => event.includes('SSR'))) playSfx('rare');
    if (stage === 'fronts' && view.winner !== null) playSfx(view.events.some((event) => event.includes('回復')) ? 'heal' : view.winner === side ? 'win' : 'damage');
  }, [stage, view.events, view.winner, side]);
  const cards = view.reveal!;
  const resolved = resolvedRound(view);
  return <div className="online-presentation panel">
    {stage === 'title' ? <><p className="eyebrow">ROUND START</p><h2>ラウンド {view.round}</h2><p>お互いのカードが決まりました</p></> : stage === 'suspense' ? <><div className="round-intro__versus">VS</div><p>勝負の行方は…</p></> : <>
      <p className="eyebrow">ROUND {view.round} REVEAL</p>
      {stage === 'backs' && <p className="online-reveal-types" role="status">{typeLabels[cards[0].currentType ?? view.types[0][cards[0].index]]} <span>VS</span> {typeLabels[cards[1].currentType ?? view.types[1][cards[1].index]]}</p>}
      <div className="online-reveal-grid">{cards.map((pick, index) => <div key={index}><span>{names[index]}</span>
        <div className={`flip-card online-flip-card${stage === 'flipping' || stage === 'fronts' ? ' is-flipped' : ''}`}><div className="flip-card__inner">
          <div className="flip-card__face flip-card__face--back" aria-hidden={stage === 'fronts'}><Card frameId={pick.card.frameId} card={battleCardDefinition(pick.card.cardId, pick.card.trainLevel)} trainLevel={pick.card.trainLevel} side="back" backType={pick.currentType ?? view.types[index as 0 | 1][pick.index]} /></div>
          <div className="flip-card__face flip-card__face--front" aria-hidden={stage !== 'fronts'}><Card frameId={pick.card.frameId} card={battleCardDefinition(pick.card.cardId, pick.card.trainLevel)} trainLevel={pick.card.trainLevel} damage={view.revealDamage?.[index] ?? onlineCardDamage(pick)} /></div>
        </div></div>
        {stage === 'backs' && <strong className="reveal-entry__type">{typeLabels[pick.currentType ?? view.types[index as 0 | 1][pick.index]]}</strong>}
      </div>)}</div>
      {stage === 'fronts' && <h2>{view.winner === null ? view.events.some((event) => event.includes('SSR')) ? 'あいこ · SSR発動！' : 'あいこ' : view.winner === side ? 'このラウンドは勝ち' : 'このラウンドは負け'}</h2>}
      {stage === 'backs' ? <><p className="reveal-hint">両方のカードをオープンして、勝負を確かめよう。</p><button className="button button--primary" disabled={!canFlip} onClick={() => { playSfx('flip'); setStage('flipping'); }}>{canFlip ? 'カードをめくる' : 'オープンの準備中…'}</button></> : stage === 'flipping' ? <p role="status">カードをめくっています…</p> : <><p>{resolved ? view.events.join(' · ') : 'カードの効果が発動します。次に効果の対象を選びます。'}</p><button className="button button--primary" onClick={onClose}>{!resolved ? '効果の発動へ' : view.outcome !== null ? '結果を見る' : '次のラウンドへ'}</button></>}
    </>}
  </div>;
}

