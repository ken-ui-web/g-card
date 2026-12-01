import { useState } from 'react';
import { Card } from '../components/Card';
import { cardArtUrl } from '../data/cardArt';
import { battleCardDefinition, getCard } from '../data/cards';
import './ChristmasFusionGuide.css';

const examples = [
  { id: 'G023', name: 'サンタアッパー', words: ['サンタ','アッパー'], before: 8, after: 20, from: '38ダメージ', to: '50ダメージ', gain: '筋トレ12回分をプラス', note: 'HP10回復の効果も使えます。', beforeLabel: '筋トレ＋8のカード', afterLabel: '筋トレ上限＋20に到達！' },
  { id: 'C018', name: 'スノーブレード', words: ['スノー','ブレード'], before: 0, after: 1, from: '40ダメージ', to: '45ダメージ', gain: 'ダメージ＋5', note: '相手のカード1枚の効果を無効にする能力も、そのまま。', beforeLabel: '合成していないカード', afterLabel: '攻撃力がアップ！' },
  { id: 'P019', name: '聖夜のプレゼント', words: ['聖夜の','プレゼント'], before: 0, after: 1, from: 'HP35回復', to: 'HP40回復', gain: '回復量＋5', note: '次に受けるダメージを10減らす能力も、そのまま。', beforeLabel: '合成していないカード', afterLabel: '回復量がアップ！' },
];

export function ChristmasFusionGuide() {
  const [selected, setSelected] = useState('G023');
  const example = examples.find(item => item.id === selected)!;
  const base = getCard(example.id);
  const before = battleCardDefinition(example.id, example.before);
  const after = battleCardDefinition(example.id, example.after, true);
  return <section className="panel christmas-fusion-guide" aria-labelledby="christmas-fusion-title">
    <p className="eyebrow">CHRISTMAS CARD FUSION</p>
    <h2 id="christmas-fusion-title">同じカード2枚で、<br className="fusion-guide-mobile-break" />強くなった1枚に！</h2>
    <p className="fusion-guide-intro">重複したイベントカードを、育てたい1枚の力に変えよう。</p>
    <ul className="fusion-guide-rules" aria-label="合成の基本ルール"><li>同じ名前を2枚用意</li><li>Gの消費なし</li><li>育てる1枚につき合成は1回</li></ul>
    <div className="fusion-guide-tabs" role="tablist" aria-label="合成するイベントカード" onKeyDown={event => {
      const focusedId = (event.target as HTMLElement).closest('button')?.id;
      const index = examples.findIndex(item => `fusion-guide-tab-${item.id}` === focusedId);
      if (index < 0) return;
      const next = event.key === 'ArrowRight' ? (index + 1) % examples.length : event.key === 'ArrowLeft' ? (index + examples.length - 1) % examples.length : event.key === 'Home' ? 0 : event.key === 'End' ? examples.length - 1 : -1;
      if (next < 0) return;
      event.preventDefault(); setSelected(examples[next].id); document.getElementById(`fusion-guide-tab-${examples[next].id}`)?.focus();
    }}>
      {examples.map(item => <button type="button" role="tab" aria-label={item.name} id={`fusion-guide-tab-${item.id}`} tabIndex={selected === item.id ? 0 : -1} aria-selected={selected === item.id} aria-controls="fusion-guide-example" key={item.id} onClick={() => setSelected(item.id)}><img src={cardArtUrl(`${item.id}-front.webp`, 'preview')} loading="lazy" decoding="async" alt="" /><span className="fusion-guide-tab-name">{item.words.map(word => <span className="fusion-guide-tab-word" key={word}>{word}</span>)}</span></button>)}
    </div>
    <div className="fusion-guide-example" id="fusion-guide-example" role="tabpanel" aria-labelledby={`fusion-guide-tab-${example.id}`}>
      <div className="fusion-guide-example-heading"><h3>{example.name}の合成例</h3><span>{example.gain}</span></div>
      {example.id === 'G023' && <p className="fusion-guide-example-note">筋トレを先に8回済ませた場合の、おすすめの合成例です。</p>}
      <div className="fusion-guide-recipe" aria-label={`${example.name}を2枚使い、${example.from}から${example.to}の1枚に強化`}>
        <figure className="fusion-guide-card"><figcaption><small>育てるカード</small><strong>この1枚を残す</strong></figcaption><Card card={before} trainLevel={example.before} damage={example.id === 'G023' ? 38 : example.id === 'C018' ? 40 : null} width={156} /><p>{example.from}</p><small>{example.beforeLabel}</small></figure>
        <span className="fusion-guide-symbol" aria-hidden="true">＋</span>
        <figure className="fusion-guide-card fusion-guide-card--material"><figcaption><small>素材のカード</small><strong>同じ名前をもう1枚</strong></figcaption><Card card={base} width={156} damage={example.id === 'G023' ? 30 : example.id === 'C018' ? 40 : null} /><p>素材として使う</p><small className="fusion-guide-consumed">この1枚はなくなります</small></figure>
        <span className="fusion-guide-symbol fusion-guide-symbol--arrow" aria-hidden="true">→</span>
        <figure className="fusion-guide-card fusion-guide-card--result"><figcaption><small>合成して完成！</small><strong>強くなった1枚</strong></figcaption><Card card={after} trainLevel={example.after} fusionUsed width={174} damage={example.id === 'G023' ? 50 : example.id === 'C018' ? 45 : null} /><p>{example.to}</p><small>{example.afterLabel}</small></figure>
      </div>
      <p className="fusion-guide-retained"><b>合成後に残るのは、強化されたカード1枚。</b><span>{example.note}</span></p>
    </div>
    <aside className="fusion-guide-santa-tip" aria-labelledby="fusion-guide-santa-title"><h3 id="fusion-guide-santa-title">サンタアッパーは、この順番がおすすめ！</h3><ol><li><span>1</span><div><strong>先に筋トレ8回</strong><small>38ダメージまで育てる</small></div></li><li><span>2</span><div><strong>同じカード1枚を合成</strong><small>筋トレ12回分をプラス</small></div></li><li><span>3</span><div><strong>上限＋20で完成！</strong><small>50ダメージ＋HP10回復</small></div></li></ol><p>12回分を余さず使えて、筋トレに使うGも節約できます。</p></aside>
    <div className="fusion-guide-start"><div><h3>合成するには？</h3><p>「デッキ・図鑑」→「イベント合成」→素材を選んで確認</p></div><a className="button button--primary" href="#/collection?tab=fusion">イベントカードを合成する →</a></div>
    <details className="fusion-guide-details"><summary>上限・素材カードについて</summary><ul><li>サンタアッパーは、通常の筋トレと合成を合わせて＋20まで。上限に近いときは、合成前に実際に増える回数と反映されない回数を表示します。</li><li>素材に使ったカードはなくなります。装着したフレームは所持したまま外れ、素材の有償筋トレ代は返ってきます。</li><li>合成後もカードを4枚以上残してください。獲得したカードと合成の強化は、イベント終了後も使えます。</li></ul></details>
  </section>;
}
