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
  const enabled = status?.enabled === true;
  const remaining = enabled && status?.overrideUntil ? Math.max(0, Date.parse(status.overrideUntil) - schoolNow()) : 0;
  const change = async (payload: { minutes: number } | { enabled: boolean }) => {
    if (busy) return;
    setBusy(true); setMessage('');
    try {
      const data = await callApi<SchoolAccess>('adminSetSchoolAccess', session, payload);
      updateSchoolAccess(data);
      setMessage('enabled' in payload
        ? payload.enabled ? '学校時間の制限をONにしました。平日8:00〜16:00に適用します。' : '学校時間の制限をOFFにしました。通常どおり利用できます。'
        : payload.minutes ? `${payload.minutes}分間、全員がすべての機能を利用できます。時間になると自動で終了します。` : '一時許可を終了しました。平日8:00〜16:00の制限に戻ります。');
    } catch (failure) { setMessage((failure as Error).message); }
    finally { setBusy(false); }
  };
  return <section className="panel admin-school-access" aria-labelledby="school-access-admin-title">
    <div className="school-access-setting"><div><h2 id="school-access-admin-title">学校時間の利用制限</h2><p>{status ? enabled ? 'ON：平日8:00〜16:00はログイン・ログインボーナス・テスト・振り返り報酬のみ利用できます。' : 'OFF：学校時間も通常どおり利用できます。' : '現在の設定を確認しています…'}</p><small>管理者は制限の対象外です。既存の個別利用制限は維持します。</small></div><button type="button" role="switch" aria-label="学校時間の制限" aria-checked={enabled} disabled={busy || !status} className={`button school-access-switch ${enabled ? 'is-enabled' : ''}`} onClick={() => void change({ enabled: !enabled })}>{busy ? '保存中…' : enabled ? 'ON · 制限中' : 'OFF · 制限なし'}</button></div>
    <p className="school-access-setting-note">制限を使いたいときは、このスイッチをONにするだけ。再公開は不要です。</p>
    {enabled && <><strong>{remaining > 0 ? `全員に一時許可中 · 残り${Math.ceil(remaining / 60000)}分（${new Date(status!.overrideUntil!).toLocaleTimeString('ja-JP', { timeZone: 'Asia/Tokyo', hour: '2-digit', minute: '2-digit' })}まで）` : '一時許可なし'}</strong><div className="button-row">{[15, 30, 60].map(minutes => <button key={minutes} aria-label={`${minutes}分だけ全員に許可`} className="button button--primary" disabled={busy} onClick={() => void change({ minutes })}>{busy ? '保存中…' : `${minutes}分だけ許可`}</button>)}<button className="button button--ghost" disabled={busy || !remaining} onClick={() => void change({ minutes: 0 })}>今すぐ終了</button></div><small>一時許可はゲストも対象です。期限で自動終了します。</small></>}
    <small>変更の画面反映には最大約1分かかります。画面を再読み込みすると最新の設定を確認できます。</small>{message && <p role="status">{message}</p>}
  </section>;
}
