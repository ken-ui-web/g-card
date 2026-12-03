import { useState } from 'react';
import type { PeriodAccess } from './adminDashboard';

export function PeriodAccessPanel({ periods, startedAt }: { periods: PeriodAccess[] | undefined; startedAt?: string | null }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const selected = periods?.find(period => period.key === selectedKey);
  return <section className="admin-period-access" aria-label="授業時間ごとのアクセス">
    <h3>授業時間ごとのアクセス</h3>
    <p className="admin-stage-note">各時間帯の最初のアクセスを記録します。ログイン済みの画面操作も含み、同じ生徒は各時間帯で1人と数えます。管理者・ゲストは対象外です。</p>
    {periods === undefined ? <p>最新の記録を表示するには「更新」を押してください。</p> : periods.length ? <>
      <div className="admin-period-grid">{periods.map(period => <button type="button" key={period.key}
        className={`admin-metric admin-metric--button${selectedKey === period.key ? ' is-selected' : ''}`}
        aria-expanded={selectedKey === period.key} aria-controls="admin-period-logins"
        onClick={() => setSelectedKey(current => current === period.key ? null : period.key)}>
        <b>{period.label}</b><small>{period.start}〜{period.end}</small><strong>{period.users.length} 人</strong>
        <span>{selectedKey === period.key ? '一覧を閉じる ▲' : '氏名・時刻を見る ▼'}</span>
      </button>)}</div>
      {selected && <div id="admin-period-logins" className="admin-today-logins" aria-live="polite">
        <h4>{selected.label}（{selected.start}〜{selected.end}）の利用者</h4>
        {selected.users.length ? <div className="learning-table-wrap"><table><thead><tr><th>クラス</th><th>番号</th><th>氏名</th><th>最初のアクセス時刻</th></tr></thead><tbody>
          {selected.users.map(user => <tr key={user.email}><td>{user.className || '—'}</td><td>{user.number || '—'}</td><td>{user.name}</td><td><time dateTime={user.firstAccessAt}>{new Date(user.firstAccessAt).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</time></td></tr>)}
        </tbody></table></div> : <p>この時間帯のアクセス記録はありません。</p>}
      </div>}
    </> : <p>土日は通常の授業時間の集計がありません。</p>}
    <p className="admin-stage-note">日本時間・通常校時で集計。{startedAt ? `記録開始：${new Date(startedAt).toLocaleDateString('ja-JP', { timeZone: 'Asia/Tokyo' })}。` : 'この更新後のアクセスから記録します。'}過去のログイン時刻は含みません。最新の人数は「更新」で確認できます。</p>
  </section>;
}
