import { useCallback, useEffect, useId, useRef, useState, type FormEvent } from 'react';
import { LoadingState } from '../components/LoadingState';
import { callApi } from './api';
import './PlayerFeedback.css';

let lastCheck: { session: string; expires: number; result: Promise<{ eligible: boolean }> } | undefined;
function checkFeedbackAccess(session: string) {
  if (lastCheck?.session === session && lastCheck.expires > Date.now()) return lastCheck.result;
  const result = callApi<{ eligible: boolean }>('feedbackEligibility', session);
  lastCheck = { session, expires: Date.now() + 2 * 60_000, result };
  void result.catch(() => { if (lastCheck?.result === result) lastCheck = undefined; });
  return result;
}

export function StudentFeedback({ session }: { session: string }) {
  const titleId = useId();
  const dialog = useRef<HTMLDialogElement>(null);
  const [eligible, setEligible] = useState(false);
  const [message, setMessage] = useState('');
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState('');
  const [error, setError] = useState('');
  const request = useRef<{ id: string; message: string } | null>(null);
  useEffect(() => {
    let active = true;
    void checkFeedbackAccess(session).then(result => { if (active) setEligible(result.eligible); }).catch(() => {});
    return () => { active = false; };
  }, [session]);
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const text = message.trim();
    if (!text || busy) return;
    if (request.current?.message !== text) request.current = { id: crypto.randomUUID(), message: text };
    setBusy(true); setStatus(''); setError('');
    try {
      await callApi('sendFeedback', session, { message: text }, request.current.id);
      request.current = null;
      setMessage(''); setStatus('先生に意見を送りました。');
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  if (!eligible) return null;
  return <>
    <button type="button" className="text-link player-feedback-trigger" aria-haspopup="dialog" onClick={() => { setStatus(''); setError(''); dialog.current?.showModal(); }}>運営への意見</button>
    <dialog ref={dialog} className="panel player-feedback" aria-labelledby={titleId} onCancel={event => { if (busy) event.preventDefault(); }}>
      <div className="player-feedback__heading">
        <h2 id={titleId}>Gカードへの意見を送る</h2>
        <button type="button" className="text-link" disabled={busy} onClick={() => dialog.current?.close()}>閉じる</button>
      </div>
      {status ? <p className="economy-message" role="status">{status}</p> : <form onSubmit={submit}>
        <p>先生に名前と意見が届きます。遊んで気づいたことや、改善してほしいことを教えてください。</p>
        <div className="player-feedback__field">
          <label htmlFor={`${titleId}-message`}>意見</label>
          <textarea id={`${titleId}-message`} value={message} onChange={event => setMessage(event.target.value)} required maxLength={1000} rows={4} disabled={busy} />
        </div>
        <div className="button-row"><button type="submit" className="button button--primary" disabled={busy || !message.trim()}>{busy ? '送信中…' : '先生に送る'}</button><span>{message.length} / 1000文字</span></div>
        {error && <p className="portal-error" role="alert">{error}</p>}
      </form>}
    </dialog>
  </>;
}

type FeedbackReport = {
  start: string;
  end: string;
  ranked: { name: string; className: string; number: string; days: number }[];
  messages: { id: string; name: string; message: string; receivedAt: string }[];
};
const dateTime = new Intl.DateTimeFormat('ja-JP', { timeZone: 'Asia/Tokyo', dateStyle: 'short', timeStyle: 'short' });

export function AdminFeedback({ session }: { session: string }) {
  const [report, setReport] = useState<FeedbackReport | null>(null);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState('');
  const load = useCallback(async () => {
    setBusy(true); setError('');
    try { setReport(await callApi<FeedbackReport>('adminFeedback', session)); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  }, [session]);
  useEffect(() => { void load(); }, [load]);
  return <section className="panel admin-stage-panel player-feedback-admin">
    <div className="player-feedback-admin__heading"><h2>運営への意見</h2><button type="button" className="button button--ghost" disabled={busy} onClick={() => void load()}>更新</button></div>
    {busy && <LoadingState text="受信した意見と対象者を読み込み中" />}
    {error && <p className="portal-error" role="alert">{error}</p>}
    {report && <>
      <h3>受信した意見</h3>
      {report.messages.length ? <ul className="player-feedback-admin__inbox">{report.messages.map(item => <li key={item.id}>
        <header><strong>{item.name}</strong><time dateTime={item.receivedAt}>{dateTime.format(new Date(item.receivedAt))}</time></header>
        <p>{item.message}</p>
      </li>)}</ul> : <p>受信した意見はありません。</p>}
      <h3>利用頻度の上位 {report.ranked.length}人</h3>
      <p>{report.start}〜{report.end}の30日間にログインした日数です。同じ日数の場合は、最終ログイン日が新しい順、クラス・番号・氏名順です。</p>
      <div className="player-feedback-admin__table"><table><thead><tr><th scope="col">順位</th><th scope="col">氏名</th><th scope="col">クラス・番号</th><th scope="col">日数</th></tr></thead>
        <tbody>{report.ranked.map((item, index) => <tr key={index}><td>{index + 1}</td><th scope="row">{item.name}</th><td>{[item.className, item.number && `${item.number}番`].filter(Boolean).join(' · ') || '—'}</td><td>{item.days}日</td></tr>)}</tbody>
      </table></div>
    </>}
  </section>;
}
