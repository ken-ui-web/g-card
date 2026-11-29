import { useEffect, useRef, useState, type CSSProperties } from 'react';
import { LoadingState } from '../components/LoadingState';
import { announcementStatus, readAnnouncementEvent, rememberAnnouncementEvent, type AnnouncementEvent } from './announcementStatus';
import './ChristmasAnnouncement.css';

const asset = (path: string) => `${import.meta.env.BASE_URL}images/${path}`;
function useAnnouncement(event: AnnouncementEvent | null | undefined) {
  const [remembered] = useState(readAnnouncementEvent);
  useEffect(() => { if (event !== undefined) rememberAnnouncementEvent(event); }, [event?.published, event?.startAt, event?.endAt, event]);
  return announcementStatus(event === undefined ? remembered : event);
}

function SecretCards() {
  // Real card art, names, types, rarities and effects never enter the teaser DOM.
  return <div className="announcement-secret-cards" aria-label="姿が未公開の限定カード3枚">{[1,2,3].map(number => <span className="announcement-secret-card" key={number} aria-label={`未公開のカード${number}`}><span aria-hidden="true">?</span></span>)}</div>;
}

function AnnouncementContent({ status, loading = false }: { status: ReturnType<typeof announcementStatus>; loading?: boolean }) {
  return <div className={`christmas-announcement${loading ? ' christmas-announcement--loading' : ''}`}>
    <div className="announcement-snow" aria-hidden="true">{Array.from({length:12},(_,i) => <i key={i} style={{'--snow-x':`${4+i*29%92}%`,'--snow-delay':`${-i*.7}s`} as CSSProperties}>✦</i>)}</div>
    <header className="announcement-heading"><p className="eyebrow">G CARD · WINTER EVENT</p><span className="announcement-release">{status.label}</span><h2>クリスマスイベント</h2><p>冬のGカードに、特別な3つの楽しみ。</p></header>
    <div className="announcement-features">
      <article className="announcement-feature announcement-feature--santa"><div className="announcement-art"><span className="announcement-art__halo" aria-hidden="true" /><img src={asset('cpu/santa.webp')} alt="対戦相手のサンタCPU" /></div><small>CHALLENGE</small><h3>サンタCPUに挑戦！</h3><p>クリスマスだけの<br />特別な対戦が待っている。</p></article>
      <article className="announcement-feature announcement-feature--frame"><div className="announcement-art"><span className="announcement-art__halo" aria-hidden="true" /><img src={asset('frames/snow-silver.webp')} alt="イベントで入手できる白銀の限定フレーム" /><span className="announcement-frame-spark" aria-hidden="true">✦</span></div><small>SPECIAL REWARD</small><h3>ミッションで限定フレーム</h3><p>イベント限定ミッションを<br />クリアして手に入れよう！</p></article>
      <article className="announcement-feature announcement-feature--pack"><div className="announcement-art"><img className="announcement-pack" src={asset('packs/christmas.webp')} alt="クリスマスのイベント限定パック" /><SecretCards /></div><small>LIMITED PACK</small><h3>ここだけの限定カード、3枚。</h3><p>イベント限定パックに登場。<br />その姿は公開までのお楽しみ！</p></article>
    </div>
    {!status.canOpenEvent && <p className="announcement-finale">開催のお知らせを、お楽しみに！</p>}
  </div>;
}

export function ChristmasLoginTeaser({ text, event }: { text: string; event?: AnnouncementEvent | null }) {
  const status = useAnnouncement(event);
  return <section className="panel christmas-login-teaser" aria-label="ログイン中のクリスマスイベント予告"><LoadingState text={text} /><AnnouncementContent status={status} loading /></section>;
}

export function HomeAnnouncement({ event }: { event?: AnnouncementEvent | null }) {
  const status = useAnnouncement(event);
  const [open, setOpen] = useState(false);
  const dialog = useRef<HTMLDialogElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    const element = dialog.current;
    if (!open || !element) return;
    element.showModal();
    return () => { if (element.open) element.close(); trigger.current?.focus(); };
  }, [open]);
  return <>
    <button type="button" className="home-announcement" ref={trigger} onClick={() => setOpen(true)} aria-haspopup="dialog"><span className="home-announcement__label"><span aria-hidden="true">✦</span> お知らせ</span><span className="home-announcement__title">{status.headline}</span><span className="home-announcement__more">見る <span aria-hidden="true">→</span></span></button>
    {open && <dialog className="announcement-dialog" ref={dialog} aria-label="クリスマスイベントのお知らせ" onClose={() => setOpen(false)} onCancel={() => setOpen(false)}><button type="button" className="announcement-close" onClick={() => setOpen(false)} autoFocus aria-label="お知らせを閉じる">閉じる ×</button><AnnouncementContent status={status} /><div className="announcement-dialog__actions">{status.canOpenEvent && <a className="button button--primary" href="#/christmas" onClick={() => setOpen(false)}>イベントページを見る →</a>}<button type="button" className="button button--ghost" onClick={() => setOpen(false)}>ホームに戻る</button></div></dialog>}
  </>;
}
