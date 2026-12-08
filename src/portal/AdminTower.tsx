import { useEffect, useState } from 'react';
import { LoadingState } from '../components/LoadingState';
import { callApi } from './api';
import { patchBootstrapCache } from './bootstrapCache';

export function AdminTower({ session }: { session: string }) {
  const [published, setPublished] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  useEffect(() => {
    let cancelled = false;
    void callApi<{ published: boolean }>('previewTower', session).then(result => { if (!cancelled) setPublished(result.published); })
      .catch((failure: Error) => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; };
  }, [session, reload]);
  const toggle = async () => {
    if (published === null || busy) return;
    const next = !published;
    if (!window.confirm(next ? 'ホームにタワーモードを表示し、挑戦できるようにしますか？' : 'タワーの公開を停止しますか？ 途中の挑戦とGバッジは保存されます。')) return;
    setBusy(true); setError('');
    try {
      const result = await callApi<{ published: boolean }>('adminSetTower', session, { published: next });
      setPublished(result.published);
      patchBootstrapCache(session, data => ({ ...data, tower: { published: result.published, badge: data.tower?.badge ?? false } }));
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  return <section className="panel admin-stage-panel">
    <h2>タワーモード</h2>
    {published === null ? !error && <LoadingState text="公開状態を確認中" /> : <>
      <p role="status">公開状態 <strong>{published ? 'オン・公開中' : 'オフ・非公開'}</strong></p>
      <p>公開するとホームに「タワーモード」が表示されます。停止中も、挑戦記録とGバッジは残ります。</p>
      <div className="button-row"><button type="button" className={`button button--${published ? 'ghost' : 'primary'}`} disabled={busy} onClick={() => void toggle()}>
        {busy ? '保存中…' : published ? 'タワーを非公開にする' : 'タワーを公開する'}
      </button><a className="button button--ghost" href="#/tower?preview=1">先生用プレビュー</a></div>
    </>}
    {error && <p className="portal-error" role="alert">{error} <button type="button" disabled={busy} className="button button--ghost" onClick={() => { setError(''); setReload(reload + 1); }}>読み直す</button></p>}
  </section>;
}
