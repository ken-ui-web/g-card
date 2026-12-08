import { useEffect } from 'react';
import { Card } from '../components/Card';
import { battleCardDefinition, cardById } from '../data/cards';
import { towerFloors, type TowerCard, type TowerRun, type TowerSave } from '../game/tower';
import { PortalIcon } from './Icons';

// Adjacent floors share a room. The entrance, Santa's floor and the summit
// each have a scene of their own.
const scenes = ['lobby','workshop','workshop','observatory','observatory','observatory','engine','engine','winter','summit'] as const;
const imageRoot = `${import.meta.env.BASE_URL}images/`;
type ChallengeCardData = TowerCard & { fusionUsed?: boolean };

export function TowerFloorProgress({ current }: { current: number }) {
  return <ol className="tower-floors" aria-label="タワーの階">{towerFloors.map((_, index) => {
    const floor = index + 1;
    const active = current === floor;
    return <li key={floor} className={active ? 'is-current' : ''} aria-current={active ? 'step' : undefined} aria-label={`${floor}階`}><span>{floor}</span></li>;
  })}</ol>;
}

function ChallengeCard({ item }: { item?: ChallengeCardData }) {
  if (!item || !cardById[item.cardId]) return <li className="tower-run-deck-card--pending">登録カード</li>;
  const card = battleCardDefinition(item.cardId, item.trainLevel, item.fusionUsed);
  return <li><Card card={card} frameId={item.frameId} preview /><span>{card.name}</span>
    {card.type === 'rock' && <small>筋トレ ＋{item.trainLevel}</small>}
  </li>;
}

export function TowerChallenge({ run, owned, last, busy, onStart, onResume, onRetire }: {
  run: TowerRun;
  owned: Map<string, ChallengeCardData>;
  last?: TowerSave['lastResult'];
  busy: boolean;
  onStart: (deck: number) => void;
  onResume: () => void;
  onRetire: () => void;
}) {
  const floor = towerFloors[run.floor - 1];
  const scene = scenes[run.floor - 1];
  const pending = run.battle;
  useEffect(() => { window.scrollTo(0, 0); }, [run.floor]);

  const recent = last && (last.floor === run.floor || (last.outcome === 'win' && last.floor === run.floor - 1)) ? last : null;
  return <div className="tower-challenge-screen">
    <section className="tower-challenge-opponent" aria-labelledby="tower-floor-title">
      <img key={scene} className="tower-challenge-scenery" src={`${imageRoot}tower/challenge-${scene}.webp`} alt="" />
      <div className="tower-opponent-info">
        <p className="tower-opponent-caption">対戦相手</p>
        <h1 id="tower-floor-title">{run.floor}階に挑戦</h1>
        <p className="tower-opponent-name">{floor.name}</p>
        <p className="tower-opponent-life">最大ライフ <strong>{floor.hp}</strong></p>
      </div>
      <div className="tower-opponent-stage">
        {floor.art ? <img className="tower-challenge-portrait" src={`${imageRoot}cpu/${floor.art}`} alt="" /> : <PortalIcon name="tower" />}
      </div>
      <TowerFloorProgress current={run.floor} />
    </section>
    <section className="tower-panel tower-challenge-decks" aria-labelledby="tower-challenge-title" aria-busy={busy}>
      <h2 id="tower-challenge-title">{pending ? '対戦を再開' : '使うデッキを選ぶ'}</h2>
      <p className="tower-challenge-hint">{pending ? '対戦途中のデッキで再開できます' : '使いたいデッキのボタンで対戦開始'}</p>
      {recent && !pending && <p className="tower-challenge-result" role="status">{recent.floor}階で{recent.outcome === 'win' ? '勝利しました！' : recent.outcome === 'loss' ? '敗北しました。' : '引き分けました。同じ階に再挑戦できます。'}</p>}
      <div className="tower-run-decks">{run.decks.map((deck, i) => {
        const lost = run.lost.includes(i);
        const resuming = pending?.deck === i ? pending : null;
        const cards = resuming?.player ?? deck.map(id => owned.get(id));
        return <article key={i} className={lost ? 'tower-deck-lost' : ''}>
          <h3 id={`tower-challenge-deck-${i}`}>デッキ {i + 1}</h3>
          <ul className="tower-run-deck-cards">{cards.map((item, index) => <ChallengeCard key={deck[index]} item={item} />)}</ul>
          {lost ? <span className="tower-challenge-unavailable">敗北 · 使用不可</span>
            : <button className="button button--primary tower-challenge-start" type="button" disabled={busy || Boolean(pending && !resuming)}
              aria-label={resuming ? `デッキ ${i + 1} の対戦を再開` : undefined}
              aria-describedby={`tower-challenge-deck-${i}`}
              onClick={resuming ? onResume : () => onStart(i)}>
              <span>{busy ? '準備中…' : resuming ? '対戦を再開' : 'このデッキで挑戦'}</span><span aria-hidden="true">›</span>
            </button>}
        </article>;
      })}</div>
      <button className="tower-challenge-retire" type="button" disabled={busy} onClick={onRetire}>リタイア</button>
    </section>
  </div>;
}
