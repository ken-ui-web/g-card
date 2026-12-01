const logoUrl = `${import.meta.env.BASE_URL}images/brand/logo.png`;
// Add student-facing changes to this day's list; admin-only changes do not affect it.
const studentRelease = {
  version: '2.0',
  date: '12/1',
  changes: ['授業時間中のログイン時に、先生の許可を確認する案内を表示するようにしました。', '画面表示や対戦準備の通信を減らし、カード一覧とオンライン対戦の動きを軽くしました。', 'オンライン対戦はカードをオープンしてから効果を選べます。対戦後に4ラウンドの勝敗・ダメージを振り返れます。'],
} as const;

function BrandContent() {
  return <><img src={logoUrl} alt="Gカード" /><span className="brand-identity__details"><small>ver{studentRelease.version} · 最終更新 {studentRelease.date}</small><span>{studentRelease.changes.join(' ')}</span></span></>;
}

export function BrandIdentity({ onClick, href = '#/home' }: { onClick?: () => void; href?: string }) {
  return onClick ? <button type="button" className="brand-identity" onClick={onClick}><BrandContent /></button>
    : <a className="brand-identity" href={href}><BrandContent /></a>;
}
