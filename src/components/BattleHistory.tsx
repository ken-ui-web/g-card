import { useId } from 'react';
import { getCard, typeLabels } from '../data/cards';
import { cardArtUrl } from '../data/cardArt';
import type { RoundRecord } from '../game/roundRecord';
import './BattleHistory.css';

export function BattleHistory({ rounds, names, side = 0 }: { rounds: RoundRecord[]; names: [string, string]; side?: 0 | 1 }) {
  const titleId = useId();
  const other = side === 0 ? 1 : 0;
  const wins = rounds.filter(record => record.winner === side).length;
  const losses = rounds.filter(record => record.winner === other).length;
  const draws = rounds.length - wins - losses;
  return <section className="battle-history" aria-labelledby={titleId}>
    <div className="battle-history__heading">
      <h2 id={titleId}>ラウンドの振り返り</h2>
      {rounds.length > 0 && <p className="battle-history__score" aria-label={`${names[side]}のラウンド成績`}><span><b>{wins}</b> 勝</span><span><b>{losses}</b> 敗</span><span><b>{draws}</b> あいこ</span></p>}
    </div>
    <ol className="battle-history__rounds">{[1, 2, 3, 4].map((number) => {
      const record = rounds.find((entry) => entry.round === number);
      if (!record) return <li className="battle-history__round is-unplayed" key={number}><header><strong>ラウンド {number}</strong><span>未実施</span></header></li>;
      const result = record.winner === null ? 'draw' : record.winner === side ? 'win' : 'loss';
      return <li className={`battle-history__round is-${result}`} key={number}>
        <header><strong>ラウンド {number}</strong><b className="battle-history__outcome">{record.winner === null ? 'あいこ' : `${names[record.winner]}の勝ち`}</b></header>
        <div className="battle-history__sides">{([side, other] as const).map(index => {
          const card = getCard(record.cards[index]);
          const damage = record.damageTaken[index], healing = record.healing[index];
          return <div className={`battle-history__side${index === record.winner ? ' is-winner' : ''}`} key={index}>
            <div className="battle-history__play">
              <img src={cardArtUrl(card.frontImage, 'preview')} alt="" width={48} height={64} loading="lazy" decoding="async" />
              <div><small>{names[index]}</small><strong>{card.name}</strong><span className={`battle-history__type is-${record.types[index]}`}>{typeLabels[record.types[index]]}</span></div>
            </div>
            <dl className="battle-history__stats">
              <div><dt>被ダメージ</dt><dd className={damage ? 'battle-history__damage' : undefined}>{damage ? `−${damage}` : '0'}</dd></div>
              <div><dt>回復</dt><dd className={healing ? 'battle-history__heal' : undefined}>{healing ? `+${healing}` : '0'}</dd></div>
              <div><dt>残りHP</dt><dd>{record.lifeAfter[index]}</dd></div>
            </dl>
          </div>;
        })}</div>
      </li>;
    })}</ol>
  </section>;
}
