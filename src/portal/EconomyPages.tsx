import { DeckPresetPicker } from './DeckPresetPicker';
import { CollectionRewards } from './CollectionRewards';
import { currentDeckPresets } from './collection';
import { toDeckSlots, type DeckSlots } from '../data/deckSlots';
import { FusionLabel } from '../components/FusionLabel';
import { LoadingState } from '../components/LoadingState';
import { FramedArt } from '../components/FramedArt';
import { FrameCollection } from './FrameCollection';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { callApi, isGuest, type BootstrapData, type CardMaster, type EconomyState, type OwnedCard, type PackMaster } from './api';
import { availableCards, battleCardDefinition, type CardType, typeLabels } from '../data/cards';
import { compareCards } from '../data/cardOrder';
import { PortalIcon, type PortalIconName } from './Icons';
import { playSfx } from '../audio/sfx';
import { formatPackChance, packContents } from './packContents';
import { packArtKey, packArtUrl } from './packArt';
import { readTrainingDraft, runTrainingCount, stageMuscle, stageRun, trainingCost, trainingCount, writeTrainingDraft, type TrainingDraft } from './trainingDraft';
import { trainingCap } from '../data/trainingCaps';
import { useScrolledPast } from '../components/useScrolledPast';
import { TrainingDock } from './TrainingDock';
import { cardArtUrl } from '../data/cardArt';
import { useVisibleEffects } from '../components/useVisibleEffects';

type Page = 'shop' | 'training' | 'collection';
const FusionCollection = lazy(() => import('./FusionCollection').then(module => ({ default: module.FusionCollection })));
type Feedback = { phase: 'working' | 'done' | 'error'; title: string; detail?: string; balance?: number; image?: string; workingKind?: 'pack' | 'card'; icon?: PortalIconName; acquired?: CardMaster[]; missions?: EconomyState['completedMissions'] };
type FeedbackPlan = { working: string; workingImage?: string; workingKind?: 'pack' | 'card'; done: (result: EconomyState) => Omit<Feedback, 'phase' | 'balance' | 'missions'> };
const cardImage = (card: CardMaster) => cardArtUrl(card.image);
const cardSizeKey = 'g-card-card-size-v1';
const deckTypes: CardType[] = ['rock', 'scissors', 'paper'];
const salePrice = (data: BootstrapData, owned: OwnedCard, card: CardMaster) => (data.economy.sellPrices?.[card.rarity] ?? 0) + (owned.trainingSpent ?? data.economy.muscleCostBase * owned.trainLevel + data.economy.muscleCostStep * owned.trainLevel * (owned.trainLevel - 1) / 2);

function CardSizeToggle({ compact, onToggle }: { compact: boolean; onToggle: () => void }) {
  return <button type="button" className="button button--ghost economy-size-toggle" aria-pressed={compact} onClick={onToggle}>{compact ? '大きくする' : '小さくする'}</button>;
}

function CardTile({ card, owned, frameId, children, className = '' }: { card: CardMaster; owned?: OwnedCard; frameId?: string; children?: React.ReactNode; className?: string }) {
  const effectsRef = useVisibleEffects<HTMLElement>(['SR', 'SSR'].includes(card.rarity) || Boolean(frameId ?? owned?.frameId));
  const runtime = owned && availableCards.some(item => item.cardId === card.cardId) ? battleCardDefinition(card.cardId, owned.trainLevel, owned.fusionUsed) : null;
  const text = runtime?.fused ? runtime.text : card.text;
  const damageEffect = (runtime?.fused ? runtime : card).effects?.find((effect) => effect.type === 'damage');
  const baseDamage = damageEffect && 'amount' in damageEffect ? damageEffect.amount : undefined;
  return <article ref={effectsRef} className={`economy-card panel economy-card--${card.rarity.toLowerCase()} ${className}`}><FramedArt frameId={frameId ?? owned?.frameId}><span className="fusion-art"><img src={cardArtUrl(card.image, 'preview')} loading="lazy" decoding="async" alt={`${card.name}のカード表面`} /><FusionLabel cardId={card.cardId} trainLevel={owned?.trainLevel} fusionUsed={owned?.fusionUsed} /></span></FramedArt><div className="economy-card__body"><h3><span className="economy-card__title" title={card.name}>{card.name}</span><span className={`economy-rarity economy-rarity--${card.rarity.toLowerCase()}`}>{card.rarity}</span></h3><p className="economy-card__effect" title={text}>{text}</p>{owned && card.type === 'rock' && <p>筋トレ +{owned.trainLevel}{baseDamage !== undefined ? ` · 最終ダメージ ${baseDamage + (owned.trainLevel + card.trainingBonus) * card.trainingMultiplier}` : ''}</p>}{children}</div></article>;
}

function CatalogCard({ card, count, acquired }: { card: CardMaster; count: number; acquired: boolean }) {
  const effectsRef = useVisibleEffects<HTMLElement>(acquired && ['SR', 'SSR'].includes(card.rarity));
  return <article ref={effectsRef} className={`economy-card panel ${acquired ? `economy-card--${card.rarity.toLowerCase()}` : ''}`}>
    <img src={cardArtUrl(card.image, 'preview')} loading="lazy" decoding="async" className={acquired ? '' : 'is-locked'} alt={acquired ? `${card.name}のカード表面` : '未入手のカード'} />
    <div className="economy-card__name"><strong>{acquired ? card.name : '未入手のカード'}</strong><span className={`economy-rarity economy-rarity--${card.rarity.toLowerCase()}`}>{card.rarity}</span></div><small>{acquired && !count ? '入手済み · ' : ''}所持 {count} 枚</small>
  </article>;
}

function PackContentsDialog({ pack, cards, onClose }: { pack: PackMaster; cards: CardMaster[]; onClose: () => void }) {
  return createPortal(<div className="economy-feedback-backdrop"><div className="economy-pack-dialog panel" role="dialog" aria-modal="true" aria-label={`${pack.name}の収録カード`}>
    <p className="eyebrow">PACK CONTENTS</p>{pack.eventId === 'christmas-2026' && <p>表示確率は通常抽選の1枚ごとの確率です。累計3パック目の1枠はサンタアッパー100％（イベント中1人1回）。残りは通常抽選です。</p>}<h2>{pack.name}の収録カード</h2>
    <p>確率は通常の抽選1回あたりです。同じレア度の収録カードから均等に選ばれます。</p>
    {pack.pityCount > 0 && <p>天井に達したパックの1枚目はSR以上確定となり、下記の確率とは異なります。</p>}
    <div className="economy-pack-contents">{packContents(pack, cards).map(({ card, chance }) => <div className="economy-pack-content" key={card.cardId}>
      <img src={cardArtUrl(card.image, 'preview')} loading="lazy" decoding="async" alt="" /><div><strong>{card.name} <span className={`economy-rarity economy-rarity--${card.rarity.toLowerCase()}`}>{card.rarity}</span></strong><p>{card.text}</p></div><b>{formatPackChance(chance)}</b>
    </div>)}</div>
    <button type="button" className="button button--primary" autoFocus onClick={onClose}>閉じる</button>
  </div></div>, document.body);
}

function PackConfirmDialog({ pack, balance, onCancel, onConfirm }: { pack: PackMaster; balance: number; onCancel: () => void; onConfirm: () => void }) {
  return createPortal(<div className="economy-feedback-backdrop"><div className="economy-pack-confirm panel" role="dialog" aria-modal="true" aria-label="パック購入の確認">
    <p className="eyebrow">CONFIRM PURCHASE</p><h2>本当に開けますか？</h2>
    <p>{pack.name}を{pack.price}Gで購入します。</p>{pack.eventId === 'christmas-2026' && <p>累計3パック目にサンタアッパー1枚確定（イベント中1人1回）。ほかの枠は通常抽選です。</p>}<p>購入後の所持：{(balance - pack.price).toLocaleString()}G</p>
    <div className="button-row"><button type="button" className="button button--ghost" autoFocus onClick={onCancel}>やめる</button><button type="button" className="button button--primary" onClick={onConfirm}>購入して開ける</button></div>
  </div></div>, document.body);
}

function TrainingConfirmDialog({ draft, data, onCancel, onConfirm }: { draft: TrainingDraft; data: BootstrapData; onCancel: () => void; onConfirm: () => void }) {
  const cost = trainingCost(data, draft);
  return createPortal(<div className="economy-feedback-backdrop"><div className="economy-pack-confirm panel" role="dialog" aria-modal="true" aria-label="トレーニング内容の保存確認">
    <p className="eyebrow">CONFIRM TRAINING</p><h2>トレーニング内容を保存しますか？</h2>
    <p>{trainingCount(draft)}回分をまとめて記録します。</p>
    <div className="training-confirm-list">{draft.items.map((item) => { if (item.kind === 'run') return <div key="run"><span>走り込み · 最大ライフ {data.profile.maxLife} → {data.profile.maxLife + item.count * data.economy.lifePerRun}</span><strong>{item.count}回</strong></div>; const owned = data.ownedCards.find((card) => card.ownedId === item.ownedId); const card = data.cardMaster.find((entry) => entry.cardId === owned?.cardId); return <div key={item.ownedId}><span>{card?.name ?? '所持カード'} · 筋トレ値 +{owned?.trainLevel ?? 0} → +{(owned?.trainLevel ?? 0) + item.count}</span><strong>{item.count}回</strong></div>; })}</div>
    <p>合計 {cost.toLocaleString()}G · 費用差引後 {Math.max(0, data.profile.gPoint - cost).toLocaleString()}G</p><small>ミッション報酬は保存後に加算されます。</small>
    <div className="button-row"><button type="button" className="button button--ghost" autoFocus onClick={onCancel}>戻る</button><button type="button" className="button button--primary" onClick={onConfirm}>この内容で保存</button></div>
  </div></div>, document.body);
}

export function AcquiredCards({ cards }: { cards: CardMaster[] }) {
  return <div className="economy-feedback__cards">{cards.map((card, index) => <figure className={`economy-feedback__acquired economy-feedback__acquired--${card.rarity.toLowerCase()}`} style={{ animationDelay: `${index * 420}ms` }} key={`${card.cardId}-${index}`}><img className="economy-feedback__card-front" src={cardImage(card)} alt={`${card.name}のカード表面`} /><figcaption>{card.name} <span className={`economy-rarity economy-rarity--${card.rarity.toLowerCase()}`}>{card.rarity}</span></figcaption></figure>)}</div>;
}

export function EconomyFeedbackOverlay({ feedback, onClose }: { feedback: Feedback; onClose: () => void }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (feedback.phase !== 'working') return;
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, [feedback.phase]);
  const openingPack = feedback.phase === 'working' && feedback.workingKind === 'pack' && feedback.image;
  return createPortal(<div className={`economy-feedback-backdrop${openingPack || feedback.acquired?.length ? ' economy-feedback-backdrop--pack' : ''}`}><div className={`economy-feedback panel economy-feedback--${feedback.phase}${openingPack ? ' economy-feedback--pack-opening' : ''}${feedback.acquired?.length ? ' economy-feedback--pack-result' : ''}`} role="dialog" aria-modal="true" aria-label={feedback.title}>
    {openingPack ? <div className="pack-opening-stage" aria-hidden="true"><div className="pack-opening-stage__ring" /><div className="pack-opening-stage__ring pack-opening-stage__ring--outer" /><div className="pack-opening-stage__rays" />{Array.from({ length: 12 }, (_, index) => <i className="pack-opening-stage__spark" style={{ '--spark-index': index } as React.CSSProperties} key={index} />)}<img className="pack-opening-stage__pack" src={feedback.image} alt="" /><div className="pack-opening-stage__beam" /><div className="pack-opening-stage__floor" /></div> : feedback.phase === 'working' && feedback.image ? <img className="economy-feedback__selling-card" src={feedback.image} alt="" /> : feedback.phase === 'working' ? <div className="economy-feedback__spinner" aria-hidden="true"><PortalIcon name="coin" /></div> : feedback.acquired?.length ? <AcquiredCards cards={feedback.acquired} /> : feedback.image ? <img className="economy-feedback__card" src={feedback.image} alt="" /> : <div className="economy-feedback__symbol"><PortalIcon name={feedback.icon ?? 'shop'} /></div>}
    <p className="eyebrow">{feedback.phase === 'working' ? 'PROCESSING' : feedback.phase === 'done' ? 'COMPLETE' : 'TRY AGAIN'}</p><h2>{feedback.title}</h2>
    {feedback.phase === 'working' ? <p role="status">{seconds >= 5 ? `保存に少し時間がかかっています（${seconds}秒）。画面を閉じずにお待ちください。` : '記録を保存しています'}</p> : <><p>{feedback.detail}</p>{feedback.balance !== undefined && <p className="economy-feedback__balance">所持 {feedback.balance.toLocaleString()} G</p>}{feedback.missions?.map((mission) => <p className="economy-feedback__mission" key={mission.label}>ミッション達成：{mission.label} ＋{mission.reward}G</p>)}<button type="button" className="button button--primary" autoFocus onClick={onClose}>{feedback.acquired?.length ? '確認して閉じる' : '閉じる'}</button></>}
  </div></div>, document.body);
}

export function EconomyPages({ page, session, data, onState, onRefreshShop }: { page: Page; session: string; data: BootstrapData; onState: (state: EconomyState) => void; onRefreshShop?: () => Promise<unknown> }) {
  const [collectionTab, setCollectionTab] = useState<'deck' | 'catalog' | 'frames' | 'fusion'>(() => new URLSearchParams(location.hash.split('?')[1]).get('tab') === 'fusion' ? 'fusion' : 'deck');
  const [deckTypeTab, setDeckTypeTab] = useState<CardType>('rock');
  const [shopTab, setShopTab] = useState<'single' | 'pack'>(() => new URLSearchParams(location.hash.split('?')[1]).get('tab') === 'single' ? 'single' : 'pack');
  const [trainingTab, setTrainingTab] = useState<'muscle' | 'run'>('muscle');
  const { markerRef: trainingDockMarker, visible: trainingDockVisible } = useScrolledPast(page === 'training');
  const [previewPack, setPreviewPack] = useState<PackMaster | null>(null);
  const [pendingPack, setPendingPack] = useState<PackMaster | null>(null);
  const [compactCards, setCompactCards] = useState(() => { try { return localStorage.getItem(cardSizeKey) === 'compact'; } catch { return false; } });
  const [busy, setBusy] = useState(false);
  const busyRef = useRef(false);
  const [message, setMessage] = useState('');
  const [feedback, setFeedback] = useState<Feedback | null>(null);
  const [presetIndex, setPresetIndex] = useState(0);
  const [presetName, setPresetName] = useState(data.deckPresets?.[0]?.name ?? 'デッキ1');
  const [bulkSale, setBulkSale] = useState(false);
  const [saleIds, setSaleIds] = useState<string[]>([]);
  const [confirmSale, setConfirmSale] = useState(false);
  const [selected, setSelected] = useState<DeckSlots>(() => {
    const playable = data.ownedCards.filter((owned) => availableCards.some((card) => card.cardId === owned.cardId));
    const valid = data.lastDeck.filter((id) => playable.some((card) => card.ownedId === id));
    if (data.deckPresets?.[0]) {
      return currentDeckPresets(data.deckPresets, data.lastDeck, playable.map((card) => card.ownedId))[0].slots;
    }
    return toDeckSlots(valid.length === 4 ? valid : playable.slice(0, 4).map((card) => card.ownedId));
  });
  const [trainingDraft, setTrainingDraft] = useState<TrainingDraft | null>(() => readTrainingDraft(session));
  const trainingDraftRef = useRef(trainingDraft);
  const [showTrainingConfirm, setShowTrainingConfirm] = useState(false);
  const [powerUps, setPowerUps] = useState<Record<string, number>>({});
  const [runPowerUps, setRunPowerUps] = useState(0);
  const cardById = (id: string) => data.cardMaster.find((card) => card.cardId === id);
  const toggleCardSize = () => setCompactCards((current) => { const next = !current; try { localStorage.setItem(cardSizeKey, next ? 'compact' : 'regular'); } catch { /* Size still changes for this visit. */ } return next; });
  const pageClass = `economy-page${compactCards ? ' economy-page--compact' : ''}`;

  useEffect(() => { if (page === 'training') setTrainingTab('muscle'); }, [page]);
  useEffect(() => { if (page === 'shop') setShopTab(new URLSearchParams(location.hash.split('?')[1]).get('tab') === 'single' ? 'single' : 'pack'); }, [page]);
  useEffect(() => { const stored = readTrainingDraft(session); trainingDraftRef.current = stored; setTrainingDraft(stored); setShowTrainingConfirm(false); }, [session]);
  useEffect(() => {
    setSelected((current) => {
      const next = current.map((id) => id && !data.ownedCards.some((owned) => owned.ownedId === id) ? null : id) as DeckSlots;
      return next.every((id, index) => id === current[index]) ? current : next;
    });
  }, [data.ownedCards]);

  const transact = async (action: string, payload: Record<string, unknown>, success: (state: EconomyState) => string, plan?: FeedbackPlan) => {
    if (busyRef.current) return null;
    busyRef.current = true;
    setBusy(true); setMessage('');
    setFeedback({ phase: 'working', title: plan?.working ?? '記録を保存中…', image: plan?.workingImage, workingKind: plan?.workingKind });
    try {
      if (isGuest(session) && (action === 'buyCard' || action === 'openPack')) await onRefreshShop?.();
      const result = await callApi<EconomyState>(action, session, payload);
      onState(result);
      setMessage(success(result));
      if (result.completedMissions?.length) setMessage((before) => `${before}　ミッション達成：${result.completedMissions!.map((item) => `${item.label} +${item.reward}G`).join('、')}`);
      setFeedback({ ...(plan?.done(result) ?? { title: '保存完了！', detail: success(result) }), phase: 'done', balance: result.gPoint, missions: result.completedMissions });
      if (action === 'openPack') playSfx((result.acquired ?? []).some((item) => ['SR', 'SSR'].includes(cardById(item.cardId)?.rarity ?? '')) ? 'rare' : 'pack');
      else if (action === 'buyCard' || action === 'sellCard' || action === 'claimCollectionRewards' || action === 'train') playSfx('point');
      return result;
    } catch (error) { const detail = (error as Error).message; setMessage(detail); setFeedback({ phase: 'error', title: '処理できませんでした', detail }); return null; }
    finally { busyRef.current = false; setBusy(false); }
  };

  const confirmOpenPack = (pack: PackMaster) => {
    setPendingPack(null);
    playSfx('pack');
    void transact('openPack', { packId: pack.packId }, () => 'パックを開けました！', {
      working: 'パックを開封中…',
      workingImage: packArtUrl(packArtKey(pack)),
      workingKind: 'pack',
      done: (result) => {
        const missionDone = pack.eventId === 'christmas-2026' && !data.christmas?.progress?.packPurchased && result.christmas?.progress?.packPurchased;
        return {
          title: 'パック開封！',
          detail: `${result.acquired?.length ?? 0}枚のカードを手に入れました。${missionDone ? ' 限定パック購入ミッション達成！' : ''}${result.guaranteedSanta ? ' 3パック購入特典でサンタアッパー1枚確定！' : ''}`,
          acquired: (result.acquired ?? []).map((item) => cardById(item.cardId)).filter((card): card is CardMaster => Boolean(card)),
        };
      },
    });
  };

  const queueMuscle = (ownedId: string) => {
    if (busyRef.current) return;
    try {
      const next = stageMuscle(trainingDraftRef.current, ownedId, crypto.randomUUID());
      const nextCost = trainingCost(data, next);
      if (!Number.isFinite(nextCost)) { setMessage('このカードは筋トレの上限に達しています'); return; }
      if (nextCost > data.profile.gPoint) { setMessage('Gポイントが足りません'); return; }
      try { writeTrainingDraft(session, next); }
      catch { setMessage('端末に一時保存できません。ブラウザーの保存設定を確認してください。'); return; }
      trainingDraftRef.current = next;
      setTrainingDraft(next);
      setMessage('');
      setPowerUps((current) => ({ ...current, [ownedId]: (current[ownedId] ?? 0) + 1 }));
      playSfx('point');
    } catch (failure) { setMessage((failure as Error).message || '端末に一時保存できませんでした'); }
  };

  const queueRun = () => {
    if (busyRef.current) return;
    try {
      const next = stageRun(trainingDraftRef.current, crypto.randomUUID());
      const nextCost = trainingCost(data, next);
      if (!Number.isFinite(nextCost)) { setMessage('仮の筋トレ内容を確認してください'); return; }
      if (nextCost > data.profile.gPoint) { setMessage('Gポイントが足りません'); return; }
      try { writeTrainingDraft(session, next); }
      catch { setMessage('端末に一時保存できません。ブラウザーの保存設定を確認してください。'); return; }
      trainingDraftRef.current = next;
      setTrainingDraft(next);
      setMessage('');
      setRunPowerUps((current) => current + 1);
      playSfx('point');
    } catch (failure) { setMessage((failure as Error).message || '端末に一時保存できませんでした'); }
  };

  const discardTraining = () => {
    if (!trainingDraftRef.current || trainingDraftRef.current.status === 'submitting' || !window.confirm('仮のトレーニング内容を破棄しますか？')) return;
    try { writeTrainingDraft(session, null); trainingDraftRef.current = null; setTrainingDraft(null); setMessage('トレーニング内容を取り消しました。'); }
    catch { setMessage('端末の一時保存を削除できませんでした'); }
  };

  const saveTraining = async () => {
    const current = trainingDraftRef.current;
    if (!current || busyRef.current) return;
    if (current.status === 'staged' && (!Number.isFinite(trainingCost(data, current)) || trainingCost(data, current) > data.profile.gPoint)) { setMessage('所持カードやGポイントが変わりました。内容を確認してください。'); return; }
    if (current.status === 'staged') {
      try {
        const submitting: TrainingDraft = { ...current, status: 'submitting' };
        writeTrainingDraft(session, submitting);
        trainingDraftRef.current = submitting;
        setTrainingDraft(submitting);
      } catch { setMessage('端末に一時保存できないため、送信を中止しました。'); return; }
    }
    busyRef.current = true;
    setBusy(true); setMessage('');
    setFeedback({ phase: 'working', title: 'トレーニングを保存中…' });
    try {
      const result = await callApi<EconomyState>('train', session, { items: current.items }, current.requestId);
      onState(result);
      try { writeTrainingDraft(session, null); } catch { /* The saved request ID still prevents a second charge. */ }
      trainingDraftRef.current = null;
      setTrainingDraft(null);
      const trained = result.trained;
      const runs = runTrainingCount(current);
      const muscles = trainingCount(current) - runs;
      const detail = trained === undefined ? '保存済みのトレーニング内容を確認しました。' : trained === trainingCount(current) ? `${runs ? `走り込み${runs}回` : ''}${runs && muscles ? '・' : ''}${muscles ? `筋トレ${muscles}回` : ''}を記録しました。` : `予定${trainingCount(current)}回のうち${trained}回分を記録しました。`;
      setMessage(detail);
      setFeedback({ phase: 'done', title: runs && !muscles ? '走り込み完了！' : 'トレーニング完了！', detail: `${detail} 最大ライフ ${result.maxLife}`, balance: result.gPoint, missions: result.completedMissions, icon: runs && !muscles ? 'life' : 'training' });
      playSfx('point');
    } catch (failure) {
      const error = failure as Error & { code?: string };
      if (error.code === 'BAD_REQUEST' || error.code === 'NOT_ENOUGH_POINTS' || error.code === 'TRAINING_CAP') {
        const staged: TrainingDraft = { ...current, status: 'staged' };
        try { writeTrainingDraft(session, staged); trainingDraftRef.current = staged; setTrainingDraft(staged); } catch { /* Keep the saved draft for recovery. */ }
      }
      setMessage(error.message);
      setFeedback({ phase: 'error', title: '保存できませんでした', detail: error.message });
    } finally { busyRef.current = false; setBusy(false); }
  };

  const feedbackOverlay = feedback && <EconomyFeedbackOverlay feedback={feedback} onClose={() => setFeedback(null)} />;
  const shopPacks = page === 'shop' ? [...data.packs].sort((a, b) => Number(b.eventId === 'christmas-2026') - Number(a.eventId === 'christmas-2026')) : [];

  if (page === 'shop') return <>
    {feedbackOverlay}
    {previewPack && <PackContentsDialog pack={previewPack} cards={data.cardMaster} onClose={() => setPreviewPack(null)} />}
    {pendingPack && <PackConfirmDialog pack={pendingPack} balance={data.profile.gPoint} onCancel={() => setPendingPack(null)} onConfirm={() => confirmOpenPack(pendingPack)} />}
    <section className={pageClass}>
      <p className="eyebrow">CARD SHOP</p><h1>カード購入</h1>
      {shopTab === 'single' && <CardSizeToggle compact={compactCards} onToggle={toggleCardSize} />}
      <p className="economy-balance">所持 {data.profile.gPoint.toLocaleString()} G</p>
      <div className="shop-method">
        <h2>買い方を選ぶ</h2>
        <p>下の2つのタブをタップして切り替えられます。</p>
        <div className="collection-tabs shop-tabs" role="tablist" aria-label="カード購入の方法">
          <button type="button" role="tab" aria-selected={shopTab === 'single'} aria-controls="shop-single-panel" onClick={() => setShopTab('single')}><span className="shop-tab__status">{shopTab === 'single' ? '✓ 表示中' : 'タップして切り替え'}</span><strong>カードを選んで買う</strong><small>好きなカードを指定</small></button>
          <button type="button" role="tab" aria-selected={shopTab === 'pack'} aria-controls="shop-pack-panel" onClick={() => setShopTab('pack')}><span className="shop-tab__status">{shopTab === 'pack' ? '✓ 表示中' : 'タップして切り替え'}</span><strong>パックを開ける</strong><small>中身は開けてからのお楽しみ</small></button>
        </div>
      </div>
      {shopTab === 'single' ? <div id="shop-single-panel" role="tabpanel">
        <div className="economy-grid">{data.cardMaster.filter((card) => card.active && card.shopPrice !== null && card.image).sort(compareCards).map((card) => <CardTile key={card.cardId} card={card}>
          <p className="economy-price">{card.shopPrice} G</p>
          <button className="button button--primary" type="button" disabled={busy || data.profile.gPoint < (card.shopPrice ?? Infinity)} onClick={() => { void transact('buyCard', { cardId: card.cardId }, () => `${card.name}を購入しました。`, { working: `${card.name}を購入中…`, done: () => ({ title: '購入完了！', detail: `${card.name}を手に入れました。デッキ・図鑑で確認できます。`, image: cardImage(card) }) }); }}>購入する</button>
        </CardTile>)}</div>
      </div> : <div id="shop-pack-panel" role="tabpanel">
        <div className="economy-grid economy-pack-grid">{shopPacks.map((pack) => {
          const christmas = pack.eventId === 'christmas-2026';
          return <article className={`economy-pack panel${christmas ? ' economy-pack--christmas' : ''}`} key={pack.packId}>
            <img className="economy-pack__image" src={packArtUrl(packArtKey(pack))} alt="" decoding="async" />
            <div>
              {christmas && <span className="economy-pack__season">イベント期間限定</span>}
              <h2>{pack.name}</h2><p>{pack.cardsPerPack}枚入り · {pack.price}G</p>
              <p>今日の購入：{data.daily.packsBought} / {data.economy.packDailyLimit} パック</p>
              {christmas && <p className="christmas-pack-progress">{(data.christmasPurchases ?? 0) >= 3 ? 'サンタアッパー確定特典は受け取り済み' : `累計 ${data.christmasPurchases ?? 0}／3パック · あと${3-(data.christmasPurchases ?? 0)}パックでサンタアッパー確定！`}</p>}
              {pack.pityCount > 0 && <p>SR以上確定まであと{Math.max(0, pack.pityCount - data.profile.pityCounter)}パック</p>}
            </div>
            <div className="economy-pack__actions">
              <button className="button button--ghost" type="button" onClick={() => setPreviewPack(pack)}>収録カード</button>
              <button className="button button--primary" type="button" disabled={busy || data.profile.gPoint < pack.price || data.daily.packsBought >= data.economy.packDailyLimit} onClick={() => setPendingPack(pack)}>パックを開ける</button>
            </div>
          </article>;
        })}</div>
      </div>}
      {message && <p className="economy-message" role="status">{message}</p>}
      <a className="button button--ghost" href="#/home">ホームへ戻る</a>
    </section>
  </>;

  if (page === 'training') {
    const projectedCost = trainingCost(data, trainingDraft);
    const remainingG = data.profile.gPoint - projectedCost;
    const runQueued = runTrainingCount(trainingDraft);
    const runCost = data.economy.runCostBase + data.economy.runCostStep * (data.profile.runCount + runQueued);
    const currentLife = data.profile.maxLife;
    const projectedLife = currentLife + runQueued * data.economy.lifePerRun;
    const queuedCount = trainingCount(trainingDraft);
    const rockCards = data.ownedCards.filter((owned) => cardById(owned.cardId)?.type === 'rock').sort((a, b) => compareCards(cardById(a.cardId)!, cardById(b.cardId)!));
    return <>{feedbackOverlay}{showTrainingConfirm && trainingDraft && <TrainingConfirmDialog draft={trainingDraft} data={data} onCancel={() => setShowTrainingConfirm(false)} onConfirm={() => { setShowTrainingConfirm(false); void saveTraining(); }} />}<section className={`${pageClass} economy-training-page`}><p className="eyebrow">TRAINING</p><h1>トレーニング</h1>
      <div className="economy-training-summary" aria-label="現在のトレーニング状況"><div><span>{trainingDraft ? '費用差引後' : '所持G'}</span><strong>{Number.isFinite(remainingG) ? `${remainingG.toLocaleString()} G` : '要確認'}</strong></div><div><span>{runQueued ? '仮の最大ライフ' : '最大ライフ'}</span><strong>{runQueued ? `${currentLife} → ${projectedLife}` : currentLife}</strong></div></div>
      <div className="economy-training-tabs" role="tablist" aria-label="トレーニングの種類"><button type="button" role="tab" aria-selected={trainingTab === 'muscle'} aria-controls="training-muscle-panel" onClick={() => setTrainingTab('muscle')}><strong>カードの筋トレ</strong><small>グーカードを1枚ずつ強化</small></button><button type="button" role="tab" aria-selected={trainingTab === 'run'} aria-controls="training-run-panel" onClick={() => setTrainingTab('run')}><strong>走り込み</strong><small>最大ライフを増やす</small></button></div>
      {trainingDraft && <div className="economy-training-draft panel" role="status"><div><strong>{trainingDraft.status === 'submitting' ? '保存結果を確認してください' : `仮のトレーニング ${queuedCount}回（走り込み ${runQueued}回）`}</strong><small>{trainingDraft.status === 'submitting' ? '同じ内容で再確認します。二重にGは引かれません。' : !Number.isFinite(projectedCost) || remainingG < 0 ? '所持カードや残高が変わりました。選び直してください。' : `端末に一時保存中 · 合計 ${projectedCost.toLocaleString()}G`}</small></div><div className="economy-training-draft__actions"><button type="button" className="button button--primary" disabled={busy || trainingDraft.status === 'staged' && (!Number.isFinite(projectedCost) || remainingG < 0)} onClick={() => trainingDraft.status === 'submitting' ? void saveTraining() : setShowTrainingConfirm(true)}>{trainingDraft.status === 'submitting' ? '保存結果を確認する' : 'トレーニングを終了する'}</button>{trainingDraft.status === 'staged' && <button type="button" className="button button--ghost" onClick={discardTraining}>選び直す</button>}</div></div>}
      <div ref={trainingDockMarker} className="economy-training-dock-marker" aria-hidden="true" />
      <TrainingDock visible={trainingDockVisible} balance={remainingG} maxLife={projectedLife} runDraftCount={runQueued} tab={trainingTab} onTab={(next) => { setTrainingTab(next); window.scrollTo(0, 0); }} draftCount={queuedCount} draftCost={projectedCost} submitting={trainingDraft?.status === 'submitting'} saveDisabled={busy || Boolean(trainingDraft?.status === 'staged' && (!Number.isFinite(projectedCost) || remainingG < 0))} onSave={() => trainingDraft?.status === 'submitting' ? void saveTraining() : setShowTrainingConfirm(true)} onDiscard={discardTraining} />
      {trainingTab === 'muscle' ? <div id="training-muscle-panel" role="tabpanel" className="economy-training-workspace panel"><div className="economy-training-toolbar"><div><h2>カードの筋トレ</h2><p>グーカード1枚ごとに筋トレ値が上がります。上がるダメージはカードによって異なります。</p><small>所持しているグーカード {rockCards.length}枚</small></div><CardSizeToggle compact={compactCards} onToggle={toggleCardSize} /></div>
        <div className="economy-grid economy-training-grid">{rockCards.map((owned) => { const card = cardById(owned.cardId)!; const queued = trainingDraft?.items.find((item) => item.kind === 'muscle' && item.ownedId === owned.ownedId)?.count ?? 0; const level = owned.trainLevel + queued; const cap = trainingCap(owned.cardId); const atCap = level >= cap; const cost = data.economy.muscleCostBase + data.economy.muscleCostStep * level; const baseDamage = card.effects?.find((effect) => effect.type === 'damage')?.amount; const damage = baseDamage === undefined ? null : baseDamage + (level + card.trainingBonus) * card.trainingMultiplier; return <CardTile key={owned.ownedId} card={card} frameId={owned.frameId} className={queued ? 'has-draft' : ''}><dl className="economy-training-card-stats"><div><dt>{queued ? '仮の筋トレ値' : '筋トレ値'}</dt><dd>+{level} / 上限 +{cap}</dd></div><div><dt>次の費用</dt><dd>{atCap ? '上限到達' : `${cost.toLocaleString()} G`}</dd></div></dl>{damage !== null && <p className="economy-training-damage">基本ダメージ {damage}{!atCap && ` → ${damage + card.trainingMultiplier}`}{card.effects?.some((effect) => effect.type === 'damage' && 'hits' in effect && Number(effect.hits) > 1) ? '（1回あたり）' : ''}</p>}<button type="button" className="button button--primary" disabled={busy || atCap || trainingDraft?.status === 'submitting' || !Number.isFinite(remainingG) || remainingG < cost || queuedCount >= 100} onClick={() => queueMuscle(owned.ownedId)}>{atCap ? '筋トレ完了' : '筋トレする'}</button>{queued > 0 && <p className="economy-training-card-pending">未保存 {queued}回</p>}{powerUps[owned.ownedId] > 0 && <span key={powerUps[owned.ownedId]} className="training-power-burst" aria-hidden="true"><strong>+1</strong><small>POWER UP!</small></span>}</CardTile>; })}</div>
      </div> : <div id="training-run-panel" role="tabpanel"><div className="economy-run economy-run--focused panel"><img className="economy-training-art economy-training-art--run" src={`${import.meta.env.BASE_URL}images/ui/run.webp`} alt="" /><div><h2>走り込み</h2><p>ボタンを押すたびに最大ライフを仮に増やします。最後にまとめて保存します。</p><div className="economy-run-stats"><div><span>{runQueued ? '仮の最大ライフ' : '最大ライフ'}</span><strong>{projectedLife} <em>→</em> {projectedLife + data.economy.lifePerRun}</strong></div><div><span>次の費用</span><strong>{runCost.toLocaleString()} G</strong></div></div><button type="button" className="button button--primary" disabled={busy || trainingDraft?.status === 'submitting' || !Number.isFinite(remainingG) || remainingG < runCost || queuedCount >= 100} onClick={queueRun}>走り込む</button>{runQueued > 0 && <p className="economy-training-card-pending">未保存 {runQueued}回 · 最大ライフ +{runQueued * data.economy.lifePerRun}</p>}{runPowerUps > 0 && <span key={runPowerUps} className="training-power-burst training-power-burst--run" aria-hidden="true"><strong>+{data.economy.lifePerRun}</strong><small>LIFE UP!</small></span>}</div></div></div>}
      {message && <p className="economy-message" role="status">{message}</p>}<a className="button button--ghost" href="#/home">ホームへ戻る</a></section></>;
  }

  const selectedIds = selected.filter((id): id is string => id !== null);
  const selectedSsr = selectedIds.filter((id) => cardById(data.ownedCards.find((item) => item.ownedId === id)?.cardId ?? '')?.rarity === 'SSR').length;
  const addToDeck = (ownedId: string) => setSelected((current) => {
    const emptyIndex = current.indexOf(null);
    if (emptyIndex < 0 || current.includes(ownedId)) return current;
    const card = cardById(data.ownedCards.find((item) => item.ownedId === ownedId)?.cardId ?? '');
    if (!card || (card.rarity === 'SSR' && current.some((id) => cardById(data.ownedCards.find((item) => item.ownedId === id)?.cardId ?? '')?.rarity === 'SSR'))) return current;
    const next = [...current] as DeckSlots;
    next[emptyIndex] = ownedId;
    return next;
  });
  const ownedSorted = [...data.ownedCards].sort((a, b) => compareCards(cardById(a.cardId)!, cardById(b.cardId)!));
  const candidates = ownedSorted.filter((owned) => cardById(owned.cardId)?.type === deckTypeTab && !selectedIds.includes(owned.ownedId));
  const presets = currentDeckPresets(data.deckPresets, data.lastDeck, data.ownedCards.filter((owned) => availableCards.some((card) => card.cardId === owned.cardId)).map((owned) => owned.ownedId));
  const acquiredIds = new Set(data.acquiredCardIds ?? data.ownedCards.map((item) => item.cardId));
  const ownedCounts = new Map<string, number>();
  for (const owned of data.ownedCards) ownedCounts.set(owned.cardId, (ownedCounts.get(owned.cardId) ?? 0) + 1);
  const usedIds = new Set([...data.lastDeck, ...selectedIds, ...presets.flatMap((preset) => preset.slots)]);
  const saleItems = ownedSorted.filter((owned) => saleIds.includes(owned.ownedId)).map((owned) => ({ owned, card: cardById(owned.cardId)! }));
  const saleLimit = Math.min(50, Math.max(0, data.ownedCards.length - 4));
  const totalSale = saleItems.reduce((total, item) => total + salePrice(data, item.owned, item.card), 0);
  const saleHasDeckCards = saleItems.some(({ owned }) => usedIds.has(owned.ownedId));
  const saleHasTrainedCards = saleItems.some(({ owned }) => owned.trainLevel > 0);
  const saleHasFrames = saleItems.some(({ owned }) => owned.frameId);
  const saleTraining = saleItems.reduce((total, item) => total + salePrice(data, item.owned, item.card) - (data.economy.sellPrices[item.card.rarity] ?? 0), 0);
  const closeBulkSale = () => { setBulkSale(false); setSaleIds([]); setConfirmSale(false); };
  const pickPreset = (index: number, slots: DeckSlots) => {
    if (index === presetIndex) return;
    const saved = presets[presetIndex];
    if ((presetName.trim() !== saved.name || selected.some((id, position) => id !== saved.slots[position])) && !window.confirm('保存していない変更があります。別のデッキに切り替えますか？')) return;
    setPresetIndex(index);
    setPresetName(presets[index].name);
    setSelected(slots);
  };
  const sellSelection = async () => {
    setConfirmSale(false);
    const result = await transact('sellCard', { ownedIds: saleItems.map(({ owned }) => owned.ownedId) },
      (state) => `${state.soldCount}枚を売却しました。`, {
        working: 'カードをまとめて売却中…',
        done: (state) => ({ title: '売却完了！', detail: `${state.soldCount}枚を売却し、${state.saleProceeds?.toLocaleString()}Gを受け取りました。`, icon: 'coin' }),
      });
    if (result) closeBulkSale();
  };

  return <>{feedbackOverlay}<section className={pageClass}><p className="eyebrow">MY COLLECTION</p><h1>デッキ・図鑑</h1><CardSizeToggle compact={compactCards} onToggle={toggleCardSize} />
    <div className="collection-tabs" role="tablist" aria-label="デッキと図鑑">{(data.christmas || data.profile.role === 'admin' || data.ownedCards.some(item => ['G023','C018','P019'].includes(item.cardId))) && <button type="button" role="tab" aria-selected={collectionTab === 'fusion'} onClick={() => setCollectionTab('fusion')}>イベント合成</button>}<button type="button" role="tab" aria-selected={collectionTab === 'deck'} onClick={() => setCollectionTab('deck')}>デッキ</button><button type="button" role="tab" aria-selected={collectionTab === 'catalog'} onClick={() => setCollectionTab('catalog')}>図鑑</button>{(data.christmas || data.frames?.length) ? <button type="button" role="tab" aria-selected={collectionTab === 'frames'} onClick={() => setCollectionTab('frames')}>フレーム{data.frames?.length ? ' ❄' : ''}</button> : null}</div>
    {confirmSale && createPortal(<div className="economy-feedback-backdrop"><div className="economy-pack-confirm panel" role="dialog" aria-modal="true" aria-label="まとめ売りの確認">
      <h2>{saleItems.length}枚を売却しますか？</h2>
      <p>受取額 <strong>{totalSale.toLocaleString()}G</strong>（うち筋トレ分 {saleTraining.toLocaleString()}G）</p>
      <ul className="bulk-sale__receipt">{saleItems.map(({ owned, card }) => <li key={owned.ownedId}>{card.name}{owned.trainLevel > 0 ? ` · 筋トレ＋${owned.trainLevel}` : ''}{usedIds.has(owned.ownedId) ? ' · デッキに登録中' : ''}{owned.frameId ? ' · フレーム付き' : ''}</li>)}</ul>
      {saleHasDeckCards && <p>売却したカードのデッキ枠は空欄になります。</p>}
      {saleHasTrainedCards && <p>売却したカードの筋トレ値は失われます。</p>}
      {saleHasFrames && <p>装着していたフレームは外れて手元に残ります。</p>}
      <div className="button-row"><button type="button" className="button button--ghost" autoFocus onClick={() => setConfirmSale(false)}>戻る</button><button type="button" className="button button--primary" disabled={busy || !saleItems.length || saleItems.length > saleLimit} onClick={() => void sellSelection()}>この内容で売却</button></div>
    </div></div>, document.body)}
    {collectionTab === 'fusion' ? <Suspense fallback={<LoadingState text="合成画面を準備中" />}><FusionCollection data={data} session={session} onState={onState} /></Suspense> : collectionTab === 'frames' ? <FrameCollection data={data} session={session} onChange={onState} /> : collectionTab === 'deck' && bulkSale ? <div role="tabpanel" className="bulk-sale">
      <div className="bulk-sale__toolbar panel">
        <div><h2>まとめて売る</h2><p>{saleItems.length}枚選択 · 受取額 {totalSale.toLocaleString()}G</p></div>
        <div className="button-row"><button type="button" className="button button--ghost" disabled={busy} onClick={closeBulkSale}>デッキに戻る</button><button type="button" className="button button--primary" disabled={busy || !saleItems.length || saleItems.length > saleLimit} onClick={() => setConfirmSale(true)}>売却を確認</button></div>
      </div>
      <p>所持カードは4枚以上残してください。一度に{saleLimit}枚まで売却できます。</p>
      <div className="economy-grid">{ownedSorted.map((owned) => {
        const card = cardById(owned.cardId)!;
        const checked = saleIds.includes(owned.ownedId);
        return <CardTile card={card} owned={owned} key={owned.ownedId} className={checked ? 'bulk-sale__selected' : ''}><label className="bulk-sale__option">
          <input type="checkbox" aria-label={`${card.name}を売却対象にする`} checked={checked} disabled={busy || !checked && saleItems.length >= saleLimit} onChange={() => setSaleIds((ids) => checked ? ids.filter((id) => id !== owned.ownedId) : [...ids, owned.ownedId])} />
          <span>＋{salePrice(data, owned, card).toLocaleString()}G{usedIds.has(owned.ownedId) && <small>デッキに登録中</small>}</span>
        </label></CardTile>;
      })}</div>
    </div> : collectionTab === 'deck' ? <div role="tabpanel"><div className="deck-preset-editor">
      <DeckPresetPicker presets={presets} selected={presetIndex} disabled={busy} onSelect={pickPreset} />
      <div className="deck-preset-editor__controls"><label>デッキ名<input type="text" maxLength={16} value={presetName} onChange={(event) => setPresetName(event.target.value)} /></label><button type="button" className="button button--ghost" disabled={busy || !saleLimit} onClick={() => setBulkSale(true)}>まとめて売る</button></div>
      </div><p>各デッキは4枚、SSRは1枚までです。4枚そろうと対戦で選べます。</p>
      <div className="deck-selection-heading"><h2>選択中のカード</h2><span>{selectedIds.length} / 4 枚</span></div>
      <div className="deck-slots" aria-label="選択中の４枚">
        {selected.map((ownedId, index) => {
          const owned = data.ownedCards.find((item) => item.ownedId === ownedId);
          const card = owned ? cardById(owned.cardId) : null;
          return <div className={`deck-slot panel${card ? ` economy-card--${card.rarity.toLowerCase()}` : ' deck-slot--empty'}`} key={index}>
            <span className="deck-slot__number">{index + 1}枚目</span>
            {card ? <><FramedArt frameId={owned?.frameId}><span className="fusion-art"><img src={cardArtUrl(card.image, 'preview')} loading="lazy" decoding="async" alt={`${card.name}のカード表面`} /><FusionLabel cardId={card.cardId} trainLevel={owned?.trainLevel} fusionUsed={owned?.fusionUsed} /></span></FramedArt><div className="deck-slot__details"><strong title={card.name}>{card.name}</strong><span className={`economy-rarity economy-rarity--${card.rarity.toLowerCase()}`}>{card.rarity}</span></div>{card.type === 'rock' && <small>筋トレ +{owned?.trainLevel ?? 0}</small>}<button type="button" className="deck-slot__remove" aria-label={`${card.name}を外す`} onClick={() => setSelected((current) => current.map((id, slot) => slot === index ? null : id) as DeckSlots)}>外す</button></>
              : <span className="deck-slot__placeholder">空き</span>}
          </div>;
        })}
      </div>
      <div className="deck-selection-heading"><h2>カードを選ぶ</h2><span>グー・チョキ・パーから探す</span></div>
      <div className="collection-tabs deck-type-tabs" role="tablist" aria-label="カードの種類">{deckTypes.map((type) => <button key={type} type="button" role="tab" id={`deck-tab-${type}`} aria-selected={deckTypeTab === type} aria-controls="deck-candidates" onClick={() => setDeckTypeTab(type)}>{typeLabels[type]}</button>)}</div>
      <div id="deck-candidates" role="tabpanel" aria-labelledby={`deck-tab-${deckTypeTab}`}>
        {candidates.length ? <div className="economy-grid">{candidates.map((owned) => { const card = cardById(owned.cardId)!; const playable = availableCards.some((item) => item.cardId === owned.cardId); return <CardTile key={owned.ownedId} card={card} owned={owned}><button type="button" className="button button--ghost" disabled={!playable || selectedIds.length >= 4 || (card.rarity === 'SSR' && selectedSsr >= 1)} onClick={() => addToDeck(owned.ownedId)}>{!playable ? '対戦対応待ち' : 'デッキに入れる'}</button><button type="button" className="economy-sell" disabled={busy || data.ownedCards.length <= 4} onClick={() => { if (owned.trainLevel > 0 && !window.confirm(`筋トレに使ったGも含めて${salePrice(data, owned, card)}Gで売却します。筋トレ値は失われます。よろしいですか？`)) return; void transact('sellCard', { ownedId: owned.ownedId }, (result) => `${card.name}を売却しました。所持 ${result.gPoint}G`, { working: `${card.name}を売却中…`, workingImage: cardImage(card), workingKind: 'card', done: () => ({ title: '売却完了！', detail: `${card.name}を売却し、${salePrice(data, owned, card)}Gを受け取りました。`, icon: 'coin' }) }); }}>売却する（+{salePrice(data, owned, card)}G）</button></CardTile>; })}</div> : <p className="deck-candidates-empty">この種類で選べるカードはありません。</p>}
      </div>
      <div className="button-row"><button className="button button--primary" disabled={busy || !presetName.trim() || selectedSsr > 1} onClick={() => { void transact('saveDeckPreset', { index: presetIndex, name: presetName.trim(), slots: selected }, () => 'デッキを保存しました。'); }}>このデッキを保存</button><a className="button button--ghost" href="#/battle">対戦する</a></div>
    </div>
      : <div role="tabpanel">
        {data.collectionRewards?.length ? <CollectionRewards count={data.collectionCount ?? 0} tiers={data.collectionRewards} busy={busy} onClaim={() => {
          void transact('claimCollectionRewards', {}, (state) => state.awarded ? `図鑑ボーナス＋${state.awarded}G` : '受け取れるボーナスを確認しました。', {
            working: '図鑑ボーナスを確認中…', done: (state) => ({ title: state.awarded ? '図鑑ボーナス獲得！' : '受取状況を更新しました', detail: state.awarded ? `＋${state.awarded}Gを受け取りました。` : undefined, icon: 'coin' }),
          });
        }} /> : null}
        <div className="economy-grid economy-catalog">{data.cardMaster.filter((card) => card.image).sort(compareCards).map((card) => <CatalogCard key={card.cardId} card={card} count={ownedCounts.get(card.cardId) ?? 0} acquired={acquiredIds.has(card.cardId)} />)}</div>
      </div>}
    {message && <p className="economy-message" role="status">{message}</p>}<a className="button button--ghost" href="#/home">ホームへ戻る</a></section></>;
}
