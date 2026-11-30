import { useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import { savedSession, saveSession } from '../portal/api';
import { clearBootstrapCache } from '../portal/bootstrapCache';
import { clearSchoolPermission, declineSchoolPermission, finishSchoolPermission, needsSchoolPermission, requestSchoolPermission, schoolPermissionSnapshot, subscribeSchoolPermission } from '../portal/schoolPermission';
import { BrandIdentity } from './BrandIdentity';
import './SchoolTimeBoundary.css';

export function SchoolTimeBoundary({ children }: { children: ReactNode }) {
  const [admitted,setAdmitted] = useState(() => !savedSession() || !needsSchoolPermission());
  const prompt = useSyncExternalStore(subscribeSchoolPermission,schoolPermissionSnapshot,() => null);
  const dialog = useRef<HTMLDialogElement>(null), noButton = useRef<HTMLButtonElement>(null), returnButton = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    let generation = 0;
    const check = () => {
      const checkId = ++generation, session = savedSession();
      if (!session) { clearSchoolPermission(); setAdmitted(true); return; }
      if (!needsSchoolPermission()) { setAdmitted(true); return; }
      setAdmitted(false);
      void requestSchoolPermission().then(allowed => {
        if (generation !== checkId || savedSession() !== session) return;
        if (allowed) setAdmitted(true);
        else { clearBootstrapCache(); window.location.hash = '#/home'; saveSession(null); }
      });
    };
    const onStorage = (event: StorageEvent) => { if (event.key === 'g-card-session-v1' || event.key === null) { clearSchoolPermission(); check(); } };
    check();
    window.addEventListener('g-card-session-changed',check);
    window.addEventListener('storage',onStorage);
    return () => { generation++; window.removeEventListener('g-card-session-changed',check); window.removeEventListener('storage',onStorage); };
  },[]);
  const open = Boolean(prompt);
  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => { if (element.open) element.close(); };
  },[open]);
  useEffect(() => { if (prompt) (prompt.declined ? returnButton.current : noButton.current)?.focus(); },[prompt?.declined,open]);
  return <>
    {admitted ? children : <main className="app-shell school-permission-shell"><header className="app-header"><BrandIdentity /></header></main>}
    {prompt && <dialog className="school-permission-dialog" ref={dialog} aria-labelledby="school-permission-title" aria-describedby="school-permission-message" onCancel={event => { event.preventDefault(); if (prompt.declined) finishSchoolPermission(false); else declineSchoolPermission(); }}>
      <span className="school-permission-symbol" aria-hidden="true">◷</span>
      <p className="eyebrow">先生の許可を確認</p>
      <h1 id="school-permission-title">{prompt.declined ? '先生の許可が必要です' : '今は授業の時間帯です'}</h1>
      <p className="school-permission-period">{prompt.period.weekday} · {prompt.period.label}<br />{prompt.period.start}〜{prompt.period.end}（日本時間）</p>
      <p id="school-permission-message">{prompt.declined ? 'やりたい気持ちはとても嬉しいですが、先生の許可を得てから使用してください。' : '今は授業の時間帯ですが、先生の許可を得ましたか？'}</p>
      <div className="school-permission-actions">{prompt.declined ? <button ref={returnButton} type="button" className="button button--ghost" onClick={() => finishSchoolPermission(false)}>ログイン画面へ戻る</button> : <><button type="button" className="button button--primary" onClick={() => finishSchoolPermission(true)}>はい</button><button ref={noButton} type="button" className="button button--ghost" onClick={declineSchoolPermission}>いいえ</button></>}</div>
    </dialog>}
  </>;
}
