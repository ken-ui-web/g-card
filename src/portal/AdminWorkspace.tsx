import { AdminSchoolAccess } from './AdminSchoolAccess';
import { AdminFeedback } from './PlayerFeedback';
import { PeriodAccessPanel } from './PeriodAccessPanel';
import { useEffect, useRef, useState } from 'react';
import { callApi } from './api';
import { AdminEconomy } from './AdminEconomy';
import { AdminChristmas } from './AdminChristmas';
import { AdminTower } from './AdminTower';
import { AdminTests } from './AdminTests';
import { LoadingState } from '../components/LoadingState';
import { cachedDashboard, loadDashboard, type Dashboard, type DashboardDay } from './adminDashboard';

type Tab = 'dashboard' | 'students' | 'tests' | 'economy' | 'exports' | 'events' | 'schoolAccess' | 'feedback';
type Student = { email: string; role: string; className: string; number: string; name: string; gPoint: number; maxLife: number; ownedCount: number; rankingExcluded: boolean; playLimited: boolean };
type Detail = { student: Student; ownedCards: { ownedId: string; cardId: string; name: string; trainLevel: number; source: string }[]; pointHistory: { delta: number; reason: string; note: string; balanceAfter: number; at: string }[] };
type ExportPage = { headers: string[]; rows: unknown[][]; total: number; nextCursor: number | null };

const tableNames = ['Users', 'OwnedCards', 'Cards', 'Packs', 'Decks', 'Tests', 'Questions', 'TestResponses', 'TestBest', 'Reflections', 'ReflectionResponses', 'PointLog', 'Missions', 'MissionProgress', 'BattleLog', 'OnlineMatches', 'DailyCounters', 'AdminAdjustments', 'AdminActions', 'Settings'];
const reasonNames: Record<string, string> = { welcome: '初回登録', login_bonus: 'ログイン', login_weekly: '週4日ログイン', buy_card: 'カード購入', train: 'トレーニング', mission: 'ミッション', test_score: 'テスト得点', test_participation: 'テスト受験', test_perfect: '満点ボーナス', reflection: '振り返り', battle: '対戦', admin_adjust: '先生による調整' };

function DashboardPanel({ session }: { session: string }) {
  const [data, setData] = useState<Dashboard | null>(() => cachedDashboard(session));
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const version = useRef(0);
  const [period, setPeriod] = useState<'today' | 'yesterday'>('today');
  const [showLogins, setShowLogins] = useState(false);
  const refresh = (force = true) => {
    if (busyRef.current) return;
    const requestVersion = ++version.current;
    busyRef.current = true; setBusy(true); setError('');
    void loadDashboard(session, force).then((result) => { if (version.current === requestVersion) setData(result); })
      .catch((failure: Error) => { if (version.current === requestVersion) setError(failure.message); })
      .finally(() => { if (version.current === requestVersion) { busyRef.current = false; setBusy(false); } });
  };
  useEffect(() => {
    ++version.current; busyRef.current = false; setData(cachedDashboard(session)); refresh(false);
    return () => { ++version.current; busyRef.current = false; };
  }, [session]);
  const summary: DashboardDay | null = data ? period === 'today' ? { ...data, loginUsers: data.todayLoginUsers } : data.yesterday : null;
  const periodLabel = period === 'today' ? '今日' : '昨日';
  return <section className="panel admin-stage-panel"><div className="admin-stage-heading"><div><p className="eyebrow">ADMIN DASHBOARD</p><h2>ダッシュボード</h2></div><button className="button button--ghost" disabled={busy} onClick={() => refresh(true)}>{busy ? '更新中…' : '更新'}</button></div>
    {data?.fetchedAt && <p className="admin-stage-note">取得時刻：{new Date(data.fetchedAt).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit', second: '2-digit' })}</p>}
    <div className="admin-stage-tabs" role="group" aria-label="集計日を選択">
      {(['today', 'yesterday'] as const).map((day) => <button key={day} type="button" className={period === day ? 'is-active' : ''} aria-pressed={period === day} onClick={() => { setPeriod(day); setShowLogins(false); }}>{day === 'today' ? '今日' : '昨日'}</button>)}
    </div>
    {summary ? <><p>{summary.date} の記録</p><div className="admin-metric-grid">
      <div className="admin-metric"><small>登録生徒（現在）</small><strong>{summary.students} 人</strong></div>
      <button type="button" className="admin-metric admin-metric--button" aria-expanded={showLogins} aria-controls="admin-day-logins" onClick={() => setShowLogins((current) => !current)}><small>{periodLabel}のログイン</small><strong>{summary.logins} 人</strong><span>{showLogins ? '一覧を閉じる ▲' : '利用者を見る ▼'}</span></button>
      <div className="admin-metric"><small>テスト受験</small><strong>{summary.testAttempts} 件</strong></div>
      <div className="admin-metric"><small>振り返りの初回提出</small><strong>{summary.reflectionSubmissions} 件</strong></div>
      <div className="admin-metric"><small>Gポイント発行</small><strong>+{summary.pointsIssued} G</strong></div>
      <div className="admin-metric"><small>Gポイント消費</small><strong>−{summary.pointsSpent} G</strong></div>
    </div>
      {showLogins && <div id="admin-day-logins" className="admin-today-logins"><h3>{periodLabel}ログインした利用者</h3>{summary.loginUsers.length ? <div className="learning-table-wrap"><table><thead><tr><th>クラス</th><th>番号</th><th>氏名</th><th>学校メール</th></tr></thead><tbody>{summary.loginUsers.map((user) => <tr key={user.email}><td>{user.role === 'admin' ? '管理者' : user.className || '—'}</td><td>{user.number || '—'}</td><td>{user.name}</td><td>{user.email}</td></tr>)}</tbody></table></div> : <p>{periodLabel}はログインした利用者がいません。</p>}</div>}
      <p className="admin-stage-note">人数は学校アカウントごとに数えます。振り返りはGカードが受け取った初回提出だけを集計します。</p>
      <PeriodAccessPanel key={summary.date} periods={summary.periodAccess} startedAt={summary.accessTrackingStartedAt} /></> : !error && <LoadingState text="ダッシュボードを読み込み中" />}
    {error && <p role="alert" className="portal-error">{error}</p>}
  </section>;
}

function StudentPanel({ session }: { session: string }) {
  const [students, setStudents] = useState<Student[] | null>(null);
  const [detail, setDetail] = useState<Detail | null>(null);
  const [search, setSearch] = useState('');
  const [csv, setCsv] = useState<string | null>(null);
  const [delta, setDelta] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);
  const [rankingBusyEmail, setRankingBusyEmail] = useState<string | null>(null);
  const [playLimitBusyEmail, setPlayLimitBusyEmail] = useState<string | null>(null);
  const [message, setMessage] = useState('');
  const adjustId = useRef<string | null>(null);
  const loadStudents = () => callApi<Student[]>('adminListStudents', session).then(setStudents).catch((failure: Error) => setMessage(failure.message));
  const loadDetail = (email: string) => callApi<Detail>('adminStudentDetail', session, { email }).then(setDetail).catch((failure: Error) => setMessage(failure.message));
  const setRankingExcluded = async (student: Student) => {
    if (rankingBusyEmail) return;
    setRankingBusyEmail(student.email); setMessage('ランキングの表示設定を保存中…');
    try {
      const result = await callApi<{ rankingExcluded: boolean }>('adminSetRankingExcluded', session, { email: student.email, excluded: !student.rankingExcluded });
      setStudents((current) => current?.map((item) => item.email === student.email ? { ...item, rankingExcluded: result.rankingExcluded } : item) ?? null);
      setDetail((current) => current?.student.email === student.email ? { ...current, student: { ...current.student, rankingExcluded: result.rankingExcluded } } : current);
      setMessage(result.rankingExcluded ? `${student.name || student.email} をオンライン対戦ランキングから除外しました。` : `${student.name || student.email} をランキングに表示します。`);
    } catch (failure) { setMessage((failure as Error).message); }
    finally { setRankingBusyEmail(null); }
  };
  const setPlayLimited = async (student: Student) => {
    if (playLimitBusyEmail || student.role === 'admin') return;
    setPlayLimitBusyEmail(student.email); setMessage('利用時間の設定を保存中…');
    try {
      const result = await callApi<{ playLimited: boolean }>('adminSetPlayLimited', session, { email: student.email, limited: !student.playLimited });
      setStudents((current) => current?.map((item) => item.email === student.email ? { ...item, playLimited: result.playLimited } : item) ?? null);
      setMessage(result.playLimited ? `${student.name || student.email} を1日10分に制限しました。` : `${student.name || student.email} の利用制限を解除しました。`);
    } catch (failure) { setMessage((failure as Error).message); }
    finally { setPlayLimitBusyEmail(null); }
  };
  useEffect(() => { void loadStudents(); }, [session]);
  const adjust = async () => {
    if (!detail || busy) return;
    const amount = Number(delta);
    if (!Number.isInteger(amount) || amount === 0 || reason.trim().length < 5) { setMessage('増減額と5文字以上の理由を入力してください。'); return; }
    if (!window.confirm(`${detail.student.name || detail.student.email} のGポイントを ${amount > 0 ? '+' : ''}${amount}G 調整しますか？\n理由：${reason.trim()}`)) return;
    setBusy(true); setMessage('保存中…');
    if (!adjustId.current) adjustId.current = crypto.randomUUID();
    try {
      const result = await callApi<{ gPoint: number }>('adminAdjustPoints', session, { email: detail.student.email, delta: amount, reason: reason.trim() }, adjustId.current);
      adjustId.current = null; setDelta(''); setReason(''); setMessage(`調整しました。現在 ${result.gPoint}G です。`);
      await Promise.all([loadStudents(), loadDetail(detail.student.email)]);
    } catch (failure) { setMessage((failure as Error).message); }
    finally { setBusy(false); }
  };
  const importRoster = async () => {
    if (!csv || busy) return;
    setBusy(true); setMessage('名簿を確認中…');
    try { const result = await callApi<{ added: number; updated: number }>('adminImportRoster', session, { csv }); setMessage(`名簿を更新しました。追加 ${result.added} 件、更新 ${result.updated} 件。`); setCsv(null); await loadStudents(); }
    catch (failure) { setMessage((failure as Error).message); }
    finally { setBusy(false); }
  };
  const filtered = students?.filter((student) => `${student.className} ${student.number} ${student.name} ${student.email}`.toLowerCase().includes(search.toLowerCase())) ?? [];
  return <section className="panel admin-stage-panel"><p className="eyebrow">STUDENTS</p><h2>生徒管理</h2>
    <details className="admin-roster-import"><summary>名簿CSVを取り込む</summary><p>CSVは、学校の生徒名簿を表計算ソフトから保存したファイルです。1行目を <code>email,class,number,name</code> とし、2行目から学校メール・クラス・番号・氏名を1人ずつ記入します。</p><p>取り込んだ情報は学校側のスプレッドシートに保存されます。既存の生徒は名簿情報だけ更新し、Gポイントやカードは変わりません。GitHubには保存しません。</p><input type="file" accept=".csv,text/csv" onChange={(event) => { const file = event.target.files?.[0]; if (file) void file.text().then(setCsv).catch(() => setMessage('CSVを読めませんでした')); }} /><button className="button button--ghost" disabled={!csv || busy} onClick={() => { void importRoster(); }}>取り込む</button></details>
    <p className="admin-stage-note">テスト用アカウントは「ランキングに表示」をオフにできます。利用時間を制限した生徒は、その日の初回利用から10分間だけ使えます。設定しても過去の記録やGポイントは残ります。</p>
    <label>氏名・クラス・メールで検索<input value={search} onChange={(event) => setSearch(event.target.value)} placeholder="例：3年1組" /></label>
    {!students && !message && <LoadingState text="生徒を読み込み中" />}
    <div className="learning-table-wrap"><table><thead><tr><th>クラス</th><th>番号</th><th>氏名</th><th>G</th><th>最大ライフ</th><th>カード</th><th>ランキングに表示</th><th>利用時間</th><th></th></tr></thead><tbody>{filtered.map((student) => <tr key={student.email}><td>{student.className}</td><td>{student.number}</td><td>{student.name || (student.role === 'admin' ? '管理者' : '未登録')}</td><td>{student.gPoint}</td><td>{student.maxLife}</td><td>{student.ownedCount}</td><td><label className="admin-ranking-toggle"><input type="checkbox" checked={!student.rankingExcluded} disabled={Boolean(rankingBusyEmail)} aria-label={`${student.name || student.email}をランキングに表示`} onChange={() => { void setRankingExcluded(student); }} /><span>{rankingBusyEmail === student.email ? '保存中…' : student.rankingExcluded ? '非表示' : '表示'}</span></label></td><td>{student.role === 'admin' ? '対象外' : <button type="button" className={`button ${student.playLimited ? 'button--primary' : 'button--ghost'}`} aria-pressed={student.playLimited} disabled={Boolean(playLimitBusyEmail)} onClick={() => { void setPlayLimited(student); }}>{playLimitBusyEmail === student.email ? '保存中…' : student.playLimited ? '1日10分' : '制限なし'}</button>}</td><td><button className="button button--ghost" onClick={() => { setMessage(''); void loadDetail(student.email); }}>詳細</button></td></tr>)}</tbody></table></div>
    {detail && <div className="admin-student-detail"><div className="admin-stage-heading"><h3>{detail.student.name || '管理者'} の詳細</h3><button className="button button--ghost" onClick={() => setDetail(null)}>閉じる</button></div><p>{detail.student.email} · 所持 {detail.student.gPoint}G · 最大ライフ {detail.student.maxLife}</p><div className="admin-adjust"><label>Gポイントの増減額<input type="number" min="-100000" max="100000" value={delta} placeholder="例：20 または -20" onChange={(event) => { setDelta(event.target.value); adjustId.current = null; }} /></label><label>調整理由（必須）<input maxLength={200} value={reason} placeholder="例：授業での特別報酬" onChange={(event) => { setReason(event.target.value); adjustId.current = null; }} /></label><button className="button button--primary" disabled={busy || !delta || reason.trim().length < 5} onClick={() => { void adjust(); }}>Gポイントを調整</button></div><h4>所持カード</h4>{detail.ownedCards.length ? <div className="admin-card-list">{detail.ownedCards.map((card) => <span key={card.ownedId}>{card.name} · 筋トレ {card.trainLevel}</span>)}</div> : <p>所持カードはありません。</p>}<h4>最近のGポイント履歴</h4><div className="learning-table-wrap"><table><thead><tr><th>日時</th><th>内容</th><th>増減</th><th>残高</th></tr></thead><tbody>{detail.pointHistory.map((entry, index) => <tr key={`${entry.at}-${index}`}><td>{entry.at ? new Date(entry.at).toLocaleString('ja-JP') : '—'}</td><td>{reasonNames[entry.reason] || entry.reason}{entry.note && <small>：{entry.note}</small>}</td><td>{entry.delta > 0 ? '+' : ''}{entry.delta}</td><td>{entry.balanceAfter}</td></tr>)}</tbody></table></div></div>}
    {message && <p role="status" className="economy-message">{message}</p>}
  </section>;
}

function csvCell(value: unknown): string {
  const raw = value === null || value === undefined ? '' : String(value);
  const safe = typeof value === 'string' && /^\s*[=+\-@]/.test(raw) ? `'${raw}` : raw;
  return `"${safe.replace(/"/g, '""')}"`;
}

function ExportPanel({ session }: { session: string }) {
  const [table, setTable] = useState('Users');
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState('');
  const [error, setError] = useState('');
  const download = async () => {
    setBusy(true); setError(''); setProgress('データを読み込み中…');
    try {
      let cursor: number | null = 0;
      let headers: string[] = [];
      const rows: unknown[][] = [];
      while (cursor !== null) {
        const page: ExportPage = await callApi<ExportPage>('adminExportData', session, { table, cursor });
        headers = page.headers; rows.push(...page.rows); cursor = page.nextCursor;
        setProgress(`${rows.length} / ${page.total} 行を取得しました`);
      }
      const content = '\uFEFF' + [headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n');
      const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a'); link.href = url; link.download = `Gカード-${table}-${new Date().toISOString().slice(0, 10)}.csv`; link.click();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      setProgress(`${rows.length} 行のCSVを保存しました。`);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  return <section className="panel admin-stage-panel"><p className="eyebrow">EXPORT</p><h2>データを書き出す</h2><p>管理者だけが学校のシートからCSVを取得できます。テストの回答本文は保存していないため、書き出しにも含まれません。</p><label>データの種類<select value={table} onChange={(event) => setTable(event.target.value)}>{tableNames.map((name) => <option key={name} value={name}>{name}</option>)}</select></label>{table === 'Questions' && <p>Questions にはテストの正解が含まれます。CSVの共有先に注意してください。</p>}<button className="button button--primary" disabled={busy} onClick={() => { void download(); }}>{busy ? '書き出し中…' : 'CSVを保存'}</button>{progress && <p role="status">{progress}</p>}{error && <p role="alert" className="portal-error">{error}</p>}</section>;
}

export function AdminWorkspace({ session }: { session: string }) {
  const [tab, setTab] = useState<Tab>('dashboard');
  const [pendingEconomy, setPendingEconomy] = useState(false);
  const [pendingEvents, setPendingEvents] = useState(false);
  const tabs: { key: Tab; label: string }[] = [
    { key: 'dashboard', label: 'ダッシュボード' }, { key: 'students', label: '生徒管理' },
    { key: 'tests', label: 'テスト' }, { key: 'economy', label: 'カード・ミッション' }, { key: 'events', label: 'イベント' },
    { key: 'schoolAccess', label: '利用制限' }, { key: 'feedback', label: '運営への意見' }, { key: 'exports', label: 'CSV書き出し' },
  ];
  return <><section className="panel admin-stage-nav"><p className="eyebrow">ADMIN</p><h1>管理者メニュー</h1><div className="admin-stage-tabs">{tabs.map((item) => <button key={item.key} type="button" className={tab === item.key ? 'is-active' : ''} aria-pressed={tab === item.key} onClick={() => { if (item.key !== tab && (tab === 'economy' && pendingEconomy || tab === 'events' && pendingEvents) && !window.confirm('保存していない設定変更があります。移動すると変更は消えます。続けますか？')) return; setTab(item.key); }}>{item.label}</button>)}</div></section>
    {tab === 'dashboard' ? <DashboardPanel session={session} /> : tab === 'students' ? <StudentPanel session={session} /> : tab === 'tests' ? <AdminTests session={session} /> : tab === 'economy' ? <AdminEconomy session={session} onDirtyChange={setPendingEconomy} /> : tab === 'events' ? <><AdminTower session={session} /><AdminChristmas session={session} onDirtyChange={setPendingEvents} /></> : tab === 'schoolAccess' ? <AdminSchoolAccess session={session} /> : tab === 'feedback' ? <AdminFeedback key={session} session={session} /> : <ExportPanel session={session} />}
  </>;
}
