import type { CollectionReward } from './collection';

export function CollectionRewards({ count, tiers, busy, onClaim }: {
  count: number;
  tiers: CollectionReward[];
  busy: boolean;
  onClaim: () => void;
}) {
  const target = tiers.at(-1)?.count ?? 0;
  const claimable = tiers.reduce((total, tier) => total + (!tier.claimed && count >= tier.count ? tier.reward : 0), 0);
  return <section className="collection-rewards" aria-label="図鑑ボーナス">
    <div className="collection-rewards__heading"><h2>図鑑ボーナス</h2><strong>通常カード {count} / {target}種類</strong></div>
    <progress max={target} value={count} aria-label="通常カードの入手種類数" />
    <p>同じカードは1種類。売却しても入手の記録は残ります。各ボーナスは1回ずつ受け取れます。</p>
    <ul className="collection-rewards__tiers">{tiers.map((tier) => <li key={tier.count} data-earned={count >= tier.count}>
      <span>{tier.count}種類</span><strong>＋{tier.reward}G</strong><small>{tier.claimed ? '✓ 受取済み' : count >= tier.count ? '受け取れます' : `あと${tier.count - count}種類`}</small>
    </li>)}</ul>
    {claimable > 0 && <button type="button" className="button button--primary" disabled={busy} onClick={onClaim}>＋{claimable}Gを受け取る</button>}
  </section>;
}
