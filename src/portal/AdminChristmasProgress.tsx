import { useCallback, useEffect, useState } from 'react';
import { LoadingState } from '../components/LoadingState';
import { callApi } from './api';

type Player = {
  id: number;
  name: string;
  className: string;
  number: string;
  admin: boolean;
  santaAcquired: number;
  santaOwned: number;
  knowledgeDone: boolean;
  secondKnowledgeDone: boolean;
  santaWins: number;
  packsBought: number;
  complete: boolean;
  frameAwarded: boolean;
  participating: boolean;
};
type Report = { players: Player[]; cpuTarget: number | null; checkedAt: string };
type Filter = 'all' | 'participating' | 'santa' | 'complete' | 'frame';

const filters: { key: Filter; label: string; matches: (player: Player) => boolean }[] = [
  { key: 'all', label: '学校アカウント', matches: () => true },
  { key: 'participating', label: '参加記録あり', matches: player => player.participating },
  { key: 'santa', label: 'サンタアッパー入手', matches: player => player.santaAcquired > 0 },
  { key: 'complete', label: '全ミッション達成', matches: player => player.complete },
  { key: 'frame', label: '白銀フレーム獲得', matches: player => player.frameAwarded },
];
const normalize = (text: string) => text.normalize('NFKC').toLowerCase().replace(/\s+/g, '');
const collator = new Intl.Collator('ja', { numeric: true });
const checkTime = new Intl.DateTimeFormat('ja-JP', {
  timeZone: 'Asia/Tokyo', month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit',
});

function MissionStatus({ done }: { done: boolean }) {
  return <span className={done ? 'christmas-report__complete' : 'christmas-report__pending'}>{done ? '✓ 達成' : '未達成'}</span>;
}

export function AdminChristmasProgress({ session }: { session: string }) {
  const [report, setReport] = useState<Report | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState<Filter>('all');
  const [query, setQuery] = useState('');
  const load = useCallback(async () => {
    setBusy(true);
    setError('');
    try { setReport(await callApi<Report>('adminChristmasProgress', session)); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }, [session]);
  useEffect(() => { void load(); }, [load]);

  const selected = filters.find(item => item.key === filter)!;
  const results = report?.players.filter(player => selected.matches(player)
    && normalize(`${player.name} ${player.className} ${player.number}`).includes(normalize(query)))
    .sort((a, b) => collator.compare(a.className, b.className) || collator.compare(a.number, b.number)
      || collator.compare(a.name, b.name)) ?? [];

  return <section className="christmas-report" aria-label="クリスマスイベントの進捗・獲得状況" aria-busy={busy}>
    <div className="christmas-report__heading">
      <div><h3>進捗・獲得状況</h3><p>学校アカウントの記録を表示します。ゲストの進捗は利用した端末に保存されます。</p></div>
      <button type="button" className="button button--ghost" disabled={busy} onClick={() => void load()}>集計を更新</button>
    </div>
    {busy && <LoadingState text="イベントの進捗を集計中" />}
    {error && <p className="portal-error" role="alert">{error}</p>}
    {report && <>
      <div className="christmas-report__filters" role="group" aria-label="集計項目で絞り込む">
        {filters.map(item => <button key={item.key} type="button" aria-pressed={filter === item.key} onClick={() => setFilter(item.key)}>
          <span>{item.label}</span><strong>{report.players.filter(item.matches).length}<small>人</small></strong>
        </button>)}
      </div>
      <div className="christmas-report__toolbar">
        <label>氏名・クラス・番号で検索<input type="search" value={query} onChange={event => setQuery(event.target.value)} /></label>
        <p>{results.length}人を表示 · {checkTime.format(new Date(report.checkedAt))} 時点</p>
      </div>
      <p className="christmas-report__hint">サンタアッパーの「累計入手」には、売却や合成で手放した分も含みます。</p>
      {results.length > 0 ? <div className="christmas-report__scroll" tabIndex={0} role="region" aria-label="アカウント別一覧">
        <table>
          <thead><tr><th scope="col">氏名</th><th scope="col">累計入手</th><th scope="col">現在所持</th><th scope="col">知識テスト1</th><th scope="col">知識テスト2</th><th scope="col">サンタCPU</th><th scope="col">限定パック</th><th scope="col">全達成</th><th scope="col">白銀フレーム</th></tr></thead>
          <tbody>{results.map(player => <tr key={player.id}>
            <th scope="row"><strong>{player.name}</strong><small>{player.admin ? '管理者' : [player.className, player.number && `${player.number}番`].filter(Boolean).join(' · ')}</small></th>
            <td>{player.santaAcquired}枚</td><td>{player.santaOwned}枚</td>
            <td><MissionStatus done={player.knowledgeDone} /></td>
            <td><MissionStatus done={player.secondKnowledgeDone} /></td>
            <td>{report.cpuTarget === null ? '期間未設定' : `${player.santaWins} / ${report.cpuTarget}勝`}</td>
            <td>{player.packsBought}回</td><td><MissionStatus done={player.complete} /></td>
            <td className={player.frameAwarded ? 'christmas-report__complete' : 'christmas-report__pending'}>{player.frameAwarded ? '✓ 獲得済み' : '未獲得'}</td>
          </tr>)}</tbody>
        </table>
      </div> : <p role="status">該当するアカウントはありません。</p>}
    </>}
  </section>;
}
