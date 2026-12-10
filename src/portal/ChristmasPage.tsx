import { lazy, Suspense, useEffect, useState, type CSSProperties, type MouseEvent } from 'react';
import { Card } from '../components/Card';
import { BrandIdentity } from '../components/BrandIdentity';
import { LoadingState } from '../components/LoadingState';
import { getCard } from '../data/cards';
import { CHRISTMAS_FRAME_ID } from '../data/frames';
import { callApi, isGuest, savedSession, type ChristmasEvent } from './api';
import { packArtUrl } from './packArt';
import { setGuestChristmas } from './guest';
import './christmas.css';
import './ChristmasFestival.css';
import './ChristmasBanner.css';

const ChristmasFusionGuide = lazy(() => import('./ChristmasFusionGuide').then(module => ({ default: module.ChristmasFusionGuide })));

export const christmasActive = (event?: ChristmasEvent | null) => !!event && (event.preview || event.published && Date.parse(event.startAt) <= Date.now() && Date.now() <= Date.parse(event.endAt));
export const eventDate = (value: string) => value ? new Date(value).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo', month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit' }) : '未設定';

export function ChristmasBanner({ event }: { event?: ChristmasEvent | null }) {
  if (!event?.published) return null;
  return <a className="christmas-banner christmas-banner--art panel" href="#/christmas">
    <img className="christmas-banner__background" src={`${import.meta.env.BASE_URL}images/ui/christmas-event-banner.webp`} alt="" width={2160} height={720} loading="lazy" decoding="async" />
    <img className="christmas-banner__santa" src={`${import.meta.env.BASE_URL}images/cpu/santa.webp`} alt="" loading="lazy" decoding="async" />
    <span className="christmas-banner__items" aria-hidden="true"><img src={packArtUrl('christmas')} alt="" loading="lazy" decoding="async" /><img src={`${import.meta.env.BASE_URL}images/frames/snow-silver.webp`} alt="" loading="lazy" decoding="async" /></span>
    <div className="christmas-banner__copy"><small>{christmasActive(event) ? '開催中' : Date.now() < Date.parse(event.startAt) ? 'まもなく開催' : 'イベント終了'}</small><strong>{event.title.split(/(クリスマス|イベント)/).map((word,i) => <span className={word === 'クリスマス' || word === 'イベント' ? 'christmas-banner__title-word' : undefined} key={i}>{word}</span>)}</strong><p>サンタに挑戦。4つのミッションで<br />白銀のフレームを手に入れよう。</p><b className="christmas-banner__cta">イベントを見る <span aria-hidden="true">→</span></b></div>
  </a>;
}

function ChristmasAtmosphere() {
  return <div className="christmas-atmosphere" aria-hidden="true">
    {Array.from({ length: 20 }, (_, i) => <i key={i} style={{ left:`${3 + i * 29 % 94}%`, top:`${i * 37 % 98}%`, '--snow-delay':`${-i * .7}s`, '--snow-duration':`${12 + i % 5 * 2}s` } as CSSProperties}>{i % 4 === 0 ? '❄' : '•'}</i>)}
  </div>;
}

function jumpTo(event: MouseEvent<HTMLAnchorElement>, id: string) {
  event.preventDefault();
  document.getElementById(id)?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' });
}

export function ChristmasPage() {
  const session = savedSession(), guest = !session || isGuest(session);
  const preview = new URLSearchParams(location.hash.split('?')[1]).get('preview') === '1';
  const [event, setEvent] = useState<ChristmasEvent | null | undefined>();
  const [error, setError] = useState('');
  useEffect(() => {
    let cancelled = false;
    callApi<{ event: ChristmasEvent | null }>(preview ? 'previewChristmas' : guest ? 'getPublicChristmas' : 'getChristmas', guest ? null : session)
      .then((result) => { if (!cancelled) setEvent(session && guest ? setGuestChristmas(result.event, session) : result.event); }).catch((failure: Error) => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; };
  }, [session, guest, preview]);
  const active = christmasActive(event), p = event?.progress;
  const testLink = (id: string) => id ? `#/tests?testId=${encodeURIComponent(id)}` : '';
  const missions = event ? [
    { title:'特別テスト1で満点', done:p?.knowledgeDone, count:p?.knowledgeDone?1:0, total:1, href:testLink(event.knowledgeTestId), label:'テスト1に挑戦' },
    { title:'特別テスト2で満点', done:p?.secondKnowledgeDone, count:p?.secondKnowledgeDone?1:0, total:1, href:testLink(event.secondKnowledgeTestId), label:'テスト2に挑戦' },
    { title:'クリスマス限定パックを1回購入', done:p?.packPurchased, count:p?.packPurchased?1:0, total:1,
      href:preview?'#christmas-pack':'#/shop?tab=pack', label:preview?'限定パックを見る':'ショップへ' },
    { title:'最強サンタに勝つ', done:(p?.cpuWins??0)>=event.cpuWins, count:p?.cpuWins??0, total:event.cpuWins, href:preview?'#/battle?santa=1&preview=1':'#/battle?santa=1', label:'サンタに挑戦' },
  ] : [];
  const completed = missions.filter((mission) => mission.done).length;

  return <main className="app-shell christmas-page christmas-festival">
    <div className="christmas-landscape" aria-hidden="true"><img src={`${import.meta.env.BASE_URL}images/bg/christmas-event.webp`} alt="" fetchPriority="high" /></div>
    <ChristmasAtmosphere />
    <header className="app-header"><BrandIdentity href="#/home" /><a className="text-link" href="#/home">ホームへ</a></header>
    <div className="christmas-festival__content">
      {error ? <p className="portal-error" role="alert">{error}</p> : event === undefined ? <LoadingState text="イベントを読み込み中" /> : !event ? <section className="panel christmas-empty"><h1>イベントは準備中です</h1><p>クリスマスの特別なひとときを、お楽しみに。</p></section> : <>
        {preview && <p className="christmas-preview">先生用プレビュー · 進捗や報酬は記録されません</p>}
        <div className="christmas-landscape-window" aria-hidden="true" />
        <section className="christmas-hero panel">
          <div className="christmas-hero__copy">
            <p className="eyebrow">G CARD · CHRISTMAS FESTIVAL</p>
            <h1>{event.title.split(/(クリスマス|イベント)/).map((word, i) => <span className={word === 'クリスマス' || word === 'イベント' ? 'christmas-title__word' : undefined} key={i}>{word}</span>)}</h1>
            <p className="christmas-dates"><span>{preview ? 'PREVIEW' : active ? '開催中' : Date.now() < Date.parse(event.startAt) ? 'まもなく開催' : '開催終了'}</span>{eventDate(event.startAt)} 〜 {eventDate(event.endAt)}<small>日本時間</small></p>
            <h2>学んで、遊んで、冬のごほうびを。</h2>
            <p>サンタと対戦し、学びのミッションにも挑戦。<br />4つの達成で、ずっと使える白銀のフレームをプレゼント！</p>
            <a className="button button--primary" href="#christmas-missions" onClick={(e) => jumpTo(e,'christmas-missions')}>ミッションを見る ↓</a>
          </div>
          <div className="christmas-showcase" aria-label="クリスマス限定アイテム">
            <figure className="christmas-showcase__item"><div className="christmas-showcase__art"><Card card={getCard('G023')} width={210} /></div><figcaption><small>限定SSRカード</small><strong>サンタアッパー</strong></figcaption></figure>
            <figure className="christmas-showcase__item"><div className="christmas-showcase__art"><img src={packArtUrl('christmas')} alt="クリスマス限定パック" /></div><figcaption><small>期間限定販売</small><strong>クリスマス限定パック</strong></figcaption></figure>
            <figure className="christmas-showcase__item"><div className="christmas-showcase__art"><img className="christmas-showcase__frame" src={`${import.meta.env.BASE_URL}images/frames/snow-silver.webp`} alt="白銀のクリスマスフレーム単体" /></div><figcaption><small>全ミッション達成報酬</small><strong>白銀のフレーム</strong></figcaption></figure>
          </div>
        </section>

        <nav className="christmas-section-nav" aria-label="イベントの案内">
          {[['christmas-missions','特別ミッション'],['christmas-rewards','限定カード・合成'],['christmas-pack','限定パック'],['christmas-santa','サンタに挑戦']].map(([id,label]) => <a key={id} href={`#${id}`} onClick={(e) => jumpTo(e,id)}>{label}<span aria-hidden="true">↓</span></a>)}
        </nav>

        <section className="panel christmas-missions" id="christmas-missions">
          <div className="christmas-section-heading"><div><p className="eyebrow">FOUR CHRISTMAS MISSIONS</p><h2>クリスマス特別ミッション</h2><p>4つクリアして、白銀のフレームを手に入れよう。</p></div><span className="christmas-completed-count">達成 <b>{completed}</b> / 4</span></div>
          {guest && <p>{session ? 'ゲストの進捗とフレームはこのブラウザーに保存します。' : 'ゲストまたは学校アカウントでログインすると参加できます。'}</p>}
          {!active && <p>{Date.now() < Date.parse(event.startAt) ? '開始までお待ちください。' : '開催期間が終了しました。獲得済みフレームは引き続き使えます。'}</p>}
          <div>{missions.map((mission,index) => <article className={mission.done?'is-complete':''} key={mission.title}>
            <span className="christmas-mission__number" aria-hidden="true">{mission.done ? '✓' : `0${index+1}`}</span>
            <div className="christmas-mission__heading"><h3>{mission.title}</h3><span>{mission.count} / {mission.total}</span></div>
            <progress value={mission.count} max={mission.total} aria-label={mission.title} />
            <div className="christmas-mission__action">{mission.done ? <b>達成済み</b> : active && session ? (mission.href ?
              <a className="button button--ghost" href={mission.href} onClick={mission.href === '#christmas-pack' ? (e) => jumpTo(e, 'christmas-pack') : undefined}>{mission.label} →</a>
              : <span>準備中</span>) : null}</div>
          </article>)}</div>
          <p className="christmas-missions__note">開催期間中のテスト・パック購入・サンタ戦が対象です。</p>
          {p?.frameAwarded && <a className="button button--primary" href="#/collection">フレーム獲得済み · 装着する →</a>}
        </section>

        <section className="christmas-gifts" id="christmas-rewards" aria-labelledby="christmas-gifts-title">
          <div className="christmas-section-heading"><div><p className="eyebrow">SPECIAL WINTER GIFTS</p><h2 id="christmas-gifts-title">クリスマスだけの特別なアイテム</h2></div></div>
          <div className="christmas-rewards">
            <article className="panel christmas-gift christmas-gift--silver"><p className="eyebrow">全ミッション達成報酬</p><h2>白銀のクリスマスフレーム</h2><Card card={getCard('G006')} frameId={CHRISTMAS_FRAME_ID} width={210} /><p><b>フレームを装着したカードの効果が発動すると、HP+10。</b><br />最大HPを超えて回復できます。</p><p>「デッキ・図鑑」の「フレーム」から、デッキの1枚に装着。無料で付け替えでき、使ってもなくなりません。イベント終了後も使えます。</p><span className="christmas-gift__tag">ずっと使える、冬の思い出をカードに。</span></article>
            <article className="panel christmas-gift christmas-gift--santa"><p className="eyebrow">クリスマス限定SSR</p><h2>サンタアッパー</h2><Card card={getCard('G023')} width={210} /><p><b>30ダメージ＋自分のHPを10回復。</b><br />グー・SSR。あいこでも発動！</p><p>筋トレで最大50ダメージ。SSRはデッキに1枚まで。開催期間中、クリスマス限定パックに登場します。</p><a className="button button--ghost" href="#christmas-pack" onClick={(e) => jumpTo(e,'christmas-pack')}>限定パックを見る ↓</a></article>
          </div>
          <div className="christmas-event-cards">
            <article className="panel christmas-gift christmas-gift--silver"><p className="eyebrow">クリスマス限定SR · チョキ</p><h2>スノーブレード</h2><Card card={getCard('C018')} width={220} /><p><b>40ダメージ。相手の残りカード1枚の効果を無効にします。</b></p><p>氷の刃で攻撃し、相手のカードを凍結。凍ったカードもじゃんけんには参加しますが、効果は発動しません。</p><span className="christmas-gift__tag">同名カードを合成すると45ダメージに！</span></article>
            <article className="panel christmas-gift christmas-gift--santa"><p className="eyebrow">クリスマス限定SR · パー</p><h2>聖夜のプレゼント</h2><Card card={getCard('P019')} width={220} /><p><b>HPを35回復。次に受けるダメージを10軽減します。</b></p><p>回復と守りを届ける特別な贈り物。通常の回復は最大HPまでです。SR2枚は勝ったときに効果が発動します。</p><span className="christmas-gift__tag">同名カードを合成するとHP40回復に！</span></article>
          </div>
          <Suspense fallback={<LoadingState text="合成の説明を準備中" />}><ChristmasFusionGuide /></Suspense>
        </section>

        <section className="panel christmas-pack-feature" id="christmas-pack">
          <div className="christmas-pack-feature__art"><img src={packArtUrl('christmas')} alt="赤と緑、雪の結晶とリボンをあしらったクリスマス限定パック" /></div>
          <div><p className="eyebrow">CHRISTMAS LIMITED PACK</p><h2>クリスマス限定パック</h2><p>サンタアッパー・スノーブレード・聖夜のプレゼントが登場！<br />赤と緑に輝く包みから、あなたの1枚を見つけよう。</p><div className="christmas-pack-guarantee"><b>累計3パック目に、サンタアッパー1枚確定！</b><p>イベント期間中、1人1回。3パック目の1枠が確定になり、残りは通常抽選です。先に当たっていても確定枠は受け取れます。重複したカードは合成にも使えます。</p>{!preview && !guest && <small>{(event.purchases ?? 0) >= 3 ? '3パック購入特典は受け取り済みです。' : `購入済み ${event.purchases ?? 0}／3パック · あと${3-(event.purchases ?? 0)}パックで確定！`}</small>}</div><dl className="christmas-pack-facts"><div><dt>1パック</dt><dd>{event.packPrice.toLocaleString()} G</dd></div><div><dt>カード枚数</dt><dd>{event.packSize} 枚入り</dd></div></dl>{active && !preview ? <a className="button button--primary" href="#/shop?tab=pack">ショップで限定パックを見る →</a> : <p className="christmas-pack-feature__availability">{preview ? '公開後、開催期間中にショップで購入できます。' : Date.now() < Date.parse(event.startAt) ? '開催期間になるとショップで購入できます。' : 'このパックの販売期間は終了しました。'}</p>}</div>
        </section>

        <section className="christmas-santa panel" id="christmas-santa">
          <img src={`${import.meta.env.BASE_URL}images/cpu/santa.webp`} alt="対戦相手のサンタクロース" />
          <div><p className="eyebrow">SANTA CHALLENGE</p><h2>サンタからの挑戦状</h2><p>ライフ {event.cpuLife}・筋トレ＋{event.cpuTraining}（カードごとの上限まで）。</p>{active && <a className="button button--primary" href={preview?'#/battle?santa=1&preview=1':'#/battle?santa=1'}>自分のデッキで挑戦 →</a>}</div>
        </section>
        <footer className="christmas-festival__footer"><p>この冬の思い出を、あなたのカードに。</p><a href="#/home">ホームへ戻る →</a></footer>
      </>}
    </div>
  </main>;
}
