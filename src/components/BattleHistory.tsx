import { getCard, typeLabels } from '../data/cards';
import type { RoundRecord } from '../game/roundRecord';
import './BattleHistory.css';

export function BattleHistory({ rounds, names, side = 0 }: { rounds: RoundRecord[]; names: [string, string]; side?: 0 | 1 }) {
  const other = side === 0 ? 1 : 0;
  return <section className="battle-history" aria-labelledby="battle-history-title"><h2 id="battle-history-title">ラウンドの振り返り</h2><p>受けたダメージと回復、ラウンド終了時のHPを表示しています。</p>
    <ol className="battle-history__rounds">{[1, 2, 3, 4].map((number) => {
      const record = rounds.find((entry) => entry.round === number);
      if (!record) return <li className="battle-history__round is-unplayed" key={number}><header><strong>{number}R</strong><span>未実施</span></header></li>;
      const result = record.winner === null ? 'draw' : record.winner === side ? 'win' : 'loss';
      return <li className={`battle-history__round is-${result}`} key={number}>
        <header><strong>{number}R</strong><b>{result === 'draw' ? 'あいこ' : `${names[record.winner!]}の勝ち`}</b></header>
        <div className="battle-history__sides">{([side, other] as const).map((index) => <div key={index}>
          <small>{names[index]}</small><strong className="battle-history__card">{getCard(record.cards[index]).name}</strong><span>{typeLabels[record.types[index]]}</span>
          <p>被ダメージ <b>{record.damageTaken[index]}</b></p>{record.healing[index] > 0 && <p className="battle-history__heal">回復 +{record.healing[index]}</p>}<small>残りHP {record.lifeAfter[index]}</small>
        </div>)}</div>
      </li>;
    })}</ol>
  </section>;
}
