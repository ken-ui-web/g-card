import { useEffect, useRef, useState, type ReactNode } from 'react';
import { isGuest, savedSession } from '../portal/api';
import { readBootstrapCache, requestBootstrap, writeBootstrapCache } from '../portal/bootstrapCache';
import { refreshSchoolAccess } from '../portal/schoolAccessCheck';
import { schoolAccessEvent, schoolAccessMessage, schoolBlocked, schoolNow, schoolRestrictedAt, schoolRouteAllowed, updateSchoolRole } from '../portal/schoolAccess';
import { BrandIdentity } from './BrandIdentity';
import './SchoolTimeBoundary.css';

export function SchoolTimeBoundary({ children }: { children: ReactNode }) {
  const [, render] = useState(0);
  const [notice, setNotice] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const blocked = schoolBlocked(savedSession());
  const routeBlocked = blocked && !schoolRouteAllowed(window.location.hash);
  useEffect(() => {
    const identified = new Set<string>();
    let initialCheck = false;
    const sync = () => {
      const session = savedSession();
      const cached = session ? readBootstrapCache(session) : null;
      if (session && cached) updateSchoolRole(session, cached.data.profile.role);
      if (session && !isGuest(session) && !cached && !identified.has(session)) {
        identified.add(session);
        // Admins opening a bookmarked game/admin URL must be recognized even
        // after a build invalidated the local bootstrap cache.
        void requestBootstrap(session).then(data => { if (savedSession() === session) writeBootstrapCache(session, data); }).catch(() => {});
      }
      render(n => n + 1);
    };
    const refresh = () => {
      sync();
      // Locked home/learning pages need no periodic server calls: clicking a
      // restricted feature checks the latest permission. Open games check only
      // during school hours, at most once a minute, to detect early revocation.
      if (document.visibilityState !== 'hidden' && (!initialCheck || schoolRestrictedAt(schoolNow()) && !schoolRouteAllowed(window.location.hash))) {
        initialCheck = true; void refreshSchoolAccess().catch(() => {});
      }
    };
    const events = ['hashchange', 'g-card-session-changed', schoolAccessEvent, 'focus', 'storage'];
    events.forEach(name => window.addEventListener(name, sync));
    const onReturn = () => { sync(); if (document.visibilityState !== 'hidden') void refreshSchoolAccess(true).catch(() => {}); };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    const timer = window.setInterval(refresh, 1000);
    refresh();
    return () => { clearInterval(timer); events.forEach(name => window.removeEventListener(name, sync)); window.removeEventListener('focus', onReturn); document.removeEventListener('visibilitychange', onReturn); };
  }, []);
  useEffect(() => {
    const intercept = (event: MouseEvent) => {
      if (!schoolBlocked(savedSession())) return;
      const link = (event.target as Element)?.closest?.('a[href]') as HTMLAnchorElement | null;
      if (!link) return;
      const url = new URL(link.href, window.location.href);
      if (url.origin !== window.location.origin || url.pathname !== window.location.pathname || !url.hash || schoolRouteAllowed(url.hash)) return;
      event.preventDefault(); event.stopPropagation();
      setNotice(true);
      void refreshSchoolAccess(true).catch(() => null).then(() => {
        if (!schoolBlocked(savedSession())) window.location.hash = url.hash;
        else setNotice(true);
      });
    };
    document.addEventListener('click', intercept, true);
    return () => document.removeEventListener('click', intercept, true);
  }, []);
  useEffect(() => {
    if (notice && blocked) dialog.current?.showModal();
    else { dialog.current?.close(); if (notice) setNotice(false); }
  }, [notice, blocked]);
  return <>
    {routeBlocked ? <main className="app-shell school-access-closed"><header className="app-header"><BrandIdentity /></header><section className="panel"><p className="eyebrow">利用時間のお知らせ</p><h1>利用時間外です</h1><p>{schoolAccessMessage}</p><p>利用禁止時間：平日 8:00〜16:00（日本時間）<br />平日16:00〜翌8:00・土日は利用できます。</p><p>途中のトレーニングは端末の一時保存から再開できます。</p><a className="button button--primary" href="#/home">ホームへ戻る</a></section></main> : children}
    <dialog ref={dialog} className="school-permission-dialog" aria-labelledby="school-access-title" onCancel={() => setNotice(false)} onClose={() => setNotice(false)}><h2 id="school-access-title">利用時間外です</h2><p>{schoolAccessMessage}</p><p className="school-permission-period">利用禁止時間：平日 8:00〜16:00（日本時間）</p><button className="button button--primary" onClick={() => setNotice(false)}>閉じる</button></dialog>
  </>;
}
