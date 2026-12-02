import { useEffect, useState } from 'react';
import { callApi } from './api';
import { readSchoolAccess, schoolAccessEvent, schoolNow, updateSchoolAccess, type SchoolAccess } from './schoolAccess';
import { refreshSchoolAccess } from './schoolAccessCheck';
export function AdminSchoolAccess({ session }: { session: string }) {
  const [status, setStatus] = useState(readSchoolAccess);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [, tick] = useState(0);
  useEffect(() => {
    const sync = () => setStatus(readSchoolAccess());
    window.addEventListener(schoolAccessEvent, sync);
    void refreshSchoolAccess().catch(() => setMessage('利用許可の状態を取得できません。もう一度お試しください。'));
    const timer = window.setInterval(() => tick(n => n + 1), 1000);
    return () => { clearInterval(timer); window.removeEventListener(schoolAccessEvent, sync); };
  }, []);
  const remaining = status?.overrideUntil ? Math.max(0, Date.parse(status.overrideUntil) - schoolNow()) : 0;
  const change = async (minutes: number) => {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const data = await callApi<SchoolAccess>('adminSetSchoolAccess', session, { minutes });
      updateSchoolAccess(data);
      setMessage(minutes ? `${minutes}分間、全員がすべての機能を利用できます。時間になると自動で終了します。` : '一時許可を終了しました。平日8:00〜16:00の制限に戻ります。');
    } catch (failure) { setMessage((failure as Error).message); }
    finally { setBusy(false); }
  };
  return <section className="panel admin-school-access" aria-labelledby="school-access-admin-title"><div><h2 id="school-access-admin-title">学校時間の利用許可</h2><p>平日8:00〜16:00はログイン・ログインボーナス・テスト・振り返り報酬のみ。管理者はいつでも利用できます。</p><strong>{remaining > 0 ? `全員に一時許可中 · 残り${Math.ceil(remaining / 60000)}分（${new Date(status!.overrideUntil!).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' })}まで）` : '一時許可なし'}</strong></div><div className="button-row">{[15, 30, 60].map(minutes => <button key={minutes} aria-label={`${minutes}分だけ全員に許可`} className="button button--primary" disabled={busy} onClick={() => void change(minutes)}>{busy ? '保存中…' : `${minutes}分だけ許可`}</button>)}<button className="button button--ghost" disabled={busy || !remaining} onClick={() => void change(0)}>今すぐ終了</button></div><small>ゲストも対象です。許可ボタンは押した時点からの時間に設定します。生徒は使いたいボタンを押すと最新の許可を確認できます。途中終了の画面反映には最大約1分かかります。</small>{message && <p role="status">{message}</p>}</section>;
}
