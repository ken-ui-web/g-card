const badgeImage = `${import.meta.env.BASE_URL}images/tower/tower-g-badge.webp`;

export function TowerBadge({ reward = false }: { reward?: boolean }) {
  return <span className={`tower-badge${reward ? ' tower-badge--reward' : ''}`}>
    <img src={badgeImage} width={48} height={48} alt="" decoding="async" />
    <span>Gバッジ{!reward && <><br /><small>タワー10階制覇</small></>}</span>
  </span>;
}
