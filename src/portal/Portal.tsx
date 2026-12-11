import { lazy, Suspense, useCallback, useEffect, useRef, useState, type CSSProperties } from 'react';
import { SoundToggle } from '../components/SoundToggle';
import { BrandIdentity } from '../components/BrandIdentity';
import { LoadingState } from '../components/LoadingState';
import { showRewardCelebration } from '../components/RewardCelebration';
import { callApi, googleClientId, guestSession, isGuest, portalConfigured, saveSession, savedSession, type BootstrapData, type EconomyState, type PublicShopConfig, type TrainingPolicyNotice } from './api';
import { clearBootstrapCache, isBootstrapFresh, isBootstrapFromToday, mergeEconomy, patchBootstrapCache, readBootstrapCache, requestBootstrap, writeBootstrapCache } from './bootstrapCache';
import { applyGuestShopConfig, clearGuestShopConfig, createGuest, setGuestChristmas } from './guest';
import { loadGuestShopConfig } from './publicShopConfig';
import { PortalIcon, type PortalIconName } from './Icons';
import { EconomyPages } from './EconomyPages';
import { AdminWorkspace } from './AdminWorkspace';
import { TowerBadge } from './TowerBadge';
import { publicTower } from './towerApi';
import { guestTowerBadge } from './towerStorage';
import { pendingGuestInviteKey, readGuestInvite } from '../online/guestInvite';
import { LearningPages } from './LearningPages';
import { ChristmasBanner, christmasActive } from './ChristmasPage';
import { StudentFeedback } from './PlayerFeedback';
import { HomeRewards } from './HomeRewards';

const ChristmasLoginTeaser = lazy(() => import('./ChristmasAnnouncement').then(module => ({ default: module.ChristmasLoginTeaser })));
const HomeAnnouncement = lazy(() => import('./ChristmasAnnouncement').then(module => ({ default: module.HomeAnnouncement })));

declare global {
  interface Window {
    google?: { accounts: { id: {
      initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void;
      renderButton: (element: HTMLElement, options: { type: string; theme: string; size: string; text: string; shape: string; width: number }) => void;
    } } };
  }
}

interface LoginResult { session: string; needsNickname: boolean; role: 'student' | 'admin' }
function GoogleButton({ onCredential }: { onCredential: (credential: string) => void }) {
  const container = useRef<HTMLDivElement>(null);
  useEffect(() => {
    let cancelled = false;
    const render = () => {
      if (cancelled || !container.current || !window.google) return;
      container.current.replaceChildren();
      window.google.accounts.id.initialize({ client_id: googleClientId, callback: ({ credential }) => onCredential(credential) });
      window.google.accounts.id.renderButton(container.current, { type: 'standard', theme: 'filled_blue', size: 'large', text: 'signin_with', shape: 'pill', width: 300 });
    };
    if (window.google) render();
    else {
      const script = document.createElement('script');
      script.src = 'https://accounts.google.com/gsi/client';
      script.async = true;
      script.onload = render;
      document.head.appendChild(script);
    }
    return () => { cancelled = true; };
  }, [onCredential]);
  return <div ref={container} className="portal-google-button" aria-label="Googleでログイン" />;
}

const menuItems = [
  { icon: 'test', title: 'テストを受ける', key: 'tests' },
  { icon: 'reflection', title: '振り返り報酬', key: 'reflections' },
  { icon: 'battle', title: '対戦する', key: 'battle' },
  { icon: 'battle', title: 'オンライン対戦', key: 'online' },
  { icon: 'deck', title: 'デッキ・図鑑', key: 'deck' },
  { icon: 'shop', title: 'カード購入', key: 'shop' },
  { icon: 'training', title: 'トレーニング', key: 'training' },
  { icon: 'ranking', title: 'ランキング', key: 'ranking' },
] as const;

function announceLoginRewards(data: BootstrapData) {
  const bonus = data.loginBonus;
  if (bonus.awarded && bonus.amount > 0) showRewardCelebration({ kind: 'login', title: bonus.weeklyAwarded ? '週4日ログイン達成！' : 'ログインボーナス獲得！', amount: bonus.amount, detail: bonus.weeklyAwarded ? bonus.amount > (bonus.weeklyBonus ?? 100) ? '毎日のログイン分と週4日達成ボーナスを受け取りました。' : '週4日達成ボーナスを受け取りました。' : '今日のログイン分を受け取りました。' });
  if (bonus.completedMissions?.length) showRewardCelebration({ kind: 'mission', title: 'ミッション達成！', amount: bonus.completedMissions.reduce((sum, item) => sum + item.reward, 0), items: bonus.completedMissions });
}

function TrainingPolicyDialog({ notice, busy, error, onConfirm }: { notice: TrainingPolicyNotice; busy: boolean; error: string; onConfirm: () => void }) {
  return <div className="training-policy-backdrop"><section className="training-policy-dialog panel" role="dialog" aria-modal="true" aria-labelledby="training-policy-title">
    <p className="eyebrow">大切なお知らせ</p><h2 id="training-policy-title">筋トレの上限を設定しました</h2>
    <p>カードごとの強さを調整しました。上限を超えていた筋トレ値は上限まで戻し、その分に使ったGを全額返しました。</p>
    <p>お詫びとして、全員に<strong>100G</strong>をお届けします。</p>
    <div className="training-policy-gift"><span>今回受け取ったG</span><strong>+{(notice.bonus + notice.refund).toLocaleString()} G</strong><small>お詫び {notice.bonus}G{notice.refund > 0 && ` ＋ 筋トレ返還 ${notice.refund.toLocaleString()}G`}</small></div>
    {notice.changes.length > 0 && <><h3>調整したカード</h3><ul>{notice.changes.map((change, index) => <li key={`${change.cardId}-${index}`}><span>{change.name}　+{change.from} → +{change.to}</span><strong>返還 {change.refund.toLocaleString()}G</strong></li>)}</ul></>}
    <p className="training-policy-note">上限：連続パンチ +6、てこの原理 +10、電動アシスト +15、その他のグーカード +20。筋トレ済みカードの売却額も、返還分を差し引いた額に更新しています。</p>
    {error && <p className="portal-error" role="alert">{error}</p>}
    <button type="button" className="button button--primary" disabled={busy} onClick={onConfirm}>{busy ? '確認中…' : '確認して続ける'}</button>
  </section></div>;
}

export function Portal({ page }: { page: 'home' | 'admin' | 'shop' | 'training' | 'collection' | 'tests' | 'reflections' }) {
  const [session, setSession] = useState<string | null>(savedSession);
  const [bootstrap, setBootstrap] = useState<BootstrapData | null>(() => {
    const active = savedSession();
    return active && !isGuest(active) ? readBootstrapCache(active)?.data ?? null : null;
  });
  const [needsNickname, setNeedsNickname] = useState(false);
  const [nickname, setNickname] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [guestShopConfig, setGuestShopConfig] = useState<PublicShopConfig | null>(null);
  const [guestShopError, setGuestShopError] = useState('');
  const [liveTowerOpen, setLiveTowerOpen] = useState<boolean | null>(null);
  const [policyBusy, setPolicyBusy] = useState(false);
  const [policyError, setPolicyError] = useState('');
  const pendingLoginRewards = useRef<BootstrapData | null>(null);
  const loginAttempt = useRef(false);
  const handleLoginRewards = (data: BootstrapData) => {
    if (data.trainingPolicyNotice) {
      if (data.loginBonus.awarded) pendingLoginRewards.current = data;
    } else announceLoginRewards(data);
  };
  const economyReady = Boolean(bootstrap?.economy?.enabled && bootstrap.packs && bootstrap.battleConfig);
  const learningReady = Boolean(bootstrap?.learning?.enabled);
  const dailyCurrent = !session || isGuest(session) || isBootstrapFromToday(readBootstrapCache(session));
  const guestShopNeeded = isGuest(session) && (page === 'shop' || page === 'collection');
  const economyData = bootstrap && guestShopConfig && isGuest(session) ? applyGuestShopConfig(bootstrap, guestShopConfig) : bootstrap;
  const towerOpen = liveTowerOpen ?? Boolean(bootstrap?.tower?.published);
  const towerBadge = isGuest(session) ? guestTowerBadge() : Boolean(bootstrap?.tower?.badge);

  const hasHomeAccount = page === 'home' && Boolean(session && bootstrap && !needsNickname);
  useEffect(() => {
    setLiveTowerOpen(null);
    if (!hasHomeAccount) return;
    let cancelled = false;
    let checking = false;
    const refresh = () => {
      if (checking || document.visibilityState === 'hidden') return;
      checking = true;
      void publicTower().then(({ published }) => { if (!cancelled) setLiveTowerOpen(published); })
        .catch(() => {}).finally(() => { checking = false; });
    };
    refresh();
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      cancelled = true;
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [hasHomeAccount, session]);

  useEffect(() => {
    if (!hasHomeAccount || !session || !isGuest(session)) return;
    let active = true;
    void callApi<{ event: BootstrapData['christmas'] }>('getPublicChristmas', null).then(({ event }) => {
      if (!active) return;
      const christmas = setGuestChristmas(event ?? null, session);
      setBootstrap(current => current && { ...current, christmas });
    }).catch(() => {});
    return () => { active = false; };
  }, [hasHomeAccount, session]);

  useEffect(() => {
    if (!hasHomeAccount || !isGuest(session)) return;
    try {
      const next = sessionStorage.getItem(pendingGuestInviteKey);
      if (next && readGuestInvite(next)) {
        sessionStorage.removeItem(pendingGuestInviteKey);
        location.hash = next;
      }
    } catch { /* The original invitation can be reopened after login. */ }
  }, [hasHomeAccount, session]);

  const refreshGuestShop = async () => {
    const config = await loadGuestShopConfig();
    setGuestShopConfig(config);
    setGuestShopError('');
    return config;
  };

  useEffect(() => {
    if (!guestShopNeeded) return;
    let cancelled = false;
    clearGuestShopConfig();
    setGuestShopConfig(null);
    setGuestShopError('');
    void loadGuestShopConfig().then((config) => { if (!cancelled) setGuestShopConfig(config); })
      .catch((failure: Error) => { if (!cancelled) setGuestShopError(failure.message); });
    return () => { cancelled = true; };
  }, [guestShopNeeded, page, session]);

  const loadBootstrap = async (activeSession: string) => {
    const data = await callApi<BootstrapData>('bootstrap', activeSession);
    if (!isGuest(activeSession)) writeBootstrapCache(activeSession, data);
    setBootstrap(data);
    setNeedsNickname(isGuest(activeSession) && data.needsNickname);
    handleLoginRewards(data);
  };

  const applyEconomy = (state: EconomyState) => {
    setBootstrap((current) => current ? mergeEconomy(current, state) : current);
    if (session && !isGuest(session)) patchBootstrapCache(session, (current) => mergeEconomy(current, state));
  };
  const applyLearning = (gPoint: number, kind: 'test' | 'reflection') => {
    const update = (current: BootstrapData) => ({ ...current, profile: { ...current.profile, gPoint }, unreadTests: kind === 'test' ? Math.max(0, current.unreadTests - 1) : current.unreadTests });
    setBootstrap((current) => current ? update(current) : current);
    if (session && !isGuest(session)) patchBootstrapCache(session, update, true);
  };

  useEffect(() => {
    if (!session || (!portalConfigured && !isGuest(session))) return;
    let cancelled = false;
    let running = false;
    const cached = !isGuest(session) ? readBootstrapCache(session) : null;
    if (cached) { setBootstrap(cached.data); setNeedsNickname(false); }
    const refresh = () => {
      if (running || document.visibilityState === 'hidden') return;
      const snapshot = !isGuest(session) ? readBootstrapCache(session) : null;
      if (isBootstrapFresh(snapshot)) return;
      running = true;
      setRefreshing(Boolean(snapshot));
      void requestBootstrap(session).then((data) => {
        if (cancelled) return;
        if (isGuest(session) || writeBootstrapCache(session, data, Date.now(), snapshot?.revision ?? 0)) {
          setBootstrap(data);
          setNeedsNickname(isGuest(session) && data.needsNickname);
          setError('');
          handleLoginRewards(data);
          const loginMissions = new Set(data.loginBonus.completedMissions?.map((item) => item.label) ?? []);
          const completed = snapshot ? data.missions.filter((mission) => mission.completed && !snapshot.data.missions.some((previous) => previous.missionId === mission.missionId && previous.completed) && !loginMissions.has(mission.label)) : [];
          if (completed.length) showRewardCelebration({ kind: 'mission', title: 'ミッション達成！', amount: completed.reduce((sum, item) => sum + item.reward, 0), items: completed });
        } else {
          const latest = readBootstrapCache(session);
          if (latest) setBootstrap(latest.data);
        }
      }).catch((failure: Error & { code?: string }) => {
        if (cancelled) return;
        if (failure.code === 'LOGIN_REQUIRED' || failure.code === 'NAME_REQUIRED') { clearBootstrapCache(); saveSession(null); setSession(null); setBootstrap(null); }
        setError(failure.message);
      }).finally(() => { running = false; if (!cancelled) setRefreshing(false); });
    };
    refresh();
    const onReturn = () => { if (document.visibilityState !== 'hidden') refresh(); };
    window.addEventListener('focus', onReturn);
    document.addEventListener('visibilitychange', onReturn);
    return () => { cancelled = true; window.removeEventListener('focus', onReturn); document.removeEventListener('visibilitychange', onReturn); };
  }, [session, page]);

  const onCredential = useCallback(async (credential: string) => {
    if (loginAttempt.current) return;
    loginAttempt.current = true;
    try {
      setBusy(true); setError('');
      const result = await callApi<LoginResult>('login', null, { idToken: credential });
      clearBootstrapCache(); setBootstrap(null);
      saveSession(result.session);
      setSession(result.session);
      setNeedsNickname(false);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); loginAttempt.current = false; }
  }, []);

  const onGuest = async () => {
    if (loginAttempt.current) return;
    loginAttempt.current = true;
    try { createGuest(); setGuestShopConfig(null); clearBootstrapCache(); setBootstrap(null); saveSession(guestSession); setError(''); setSession(guestSession); }
    catch { setError('この端末では保存できません。ブラウザーの保存設定を確認してください。'); }
    finally { loginAttempt.current = false; }
  };

  const submitNickname = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!session || !isGuest(session) || busy) return;
    setBusy(true); setError('');
    try {
      await callApi('setNickname', session, { nickname });
      await new Promise((resolve) => window.setTimeout(resolve, 350));
      await loadBootstrap(session);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };

  const logout = () => { clearGuestShopConfig(); setGuestShopConfig(null); clearBootstrapCache(); saveSession(null); setSession(null); setBootstrap(null); setNeedsNickname(false); setError(''); };

  const acknowledgeTrainingPolicy = async () => {
    const notice = bootstrap?.trainingPolicyNotice;
    if (!notice || !session || policyBusy) return;
    setPolicyBusy(true); setPolicyError('');
    try {
      await callApi('ackTrainingPolicy', session, { version: notice.version });
      const withoutNotice = (current: BootstrapData) => ({ ...current, trainingPolicyNotice: null });
      setBootstrap((current) => current ? withoutNotice(current) : current);
      if (!isGuest(session)) patchBootstrapCache(session, withoutNotice);
      if (pendingLoginRewards.current) announceLoginRewards(pendingLoginRewards.current);
      pendingLoginRewards.current = null;
    } catch (failure) { setPolicyError((failure as Error).message); }
    finally { setPolicyBusy(false); }
  };

  const illustratedPage = session && bootstrap && !needsNickname && (page === 'home' || page === 'shop' || page === 'training' || page === 'tests') ? page : null;
  const backgroundName = illustratedPage === 'tests' ? 'test' : illustratedPage;
  const illustratedStyle = backgroundName ? { '--portal-bg': `url("${import.meta.env.BASE_URL}images/bg/${backgroundName}.webp")` } as CSSProperties : undefined;

  const loginLoading = !needsNickname && ((!session && busy) || Boolean(session && !bootstrap));
  const loginText = !session ? '学校アカウントを確認中' : isGuest(session) ? 'ホームを準備中' : '学校の記録とカードを準備中';
  const showAnnouncement = page === 'home' && Boolean(bootstrap);

  return <main className={`app-shell portal-shell${illustratedPage ? ' portal-shell--illustrated' : ''}${christmasActive(bootstrap?.christmas) && (page === 'home' || page === 'shop') ? ' portal-shell--christmas' : ''}`} style={illustratedStyle}>
    <header className={`app-header portal-header${showAnnouncement ? ' portal-header--announcement' : ''}`}>
      <BrandIdentity />
      {showAnnouncement && <div className="portal-header__announcement"><Suspense fallback={null}><HomeAnnouncement event={bootstrap?.christmas ?? null} /></Suspense></div>}
      <nav>
        {page === 'home' && session && !isGuest(session) && bootstrap?.profile.role === 'student' && <StudentFeedback key={session} session={session} />}
        <a href="#/battle" className="text-link">対戦</a>
        {bootstrap?.profile.role === 'admin' && <a href="#/admin" className="text-link">管理者</a>}
        <SoundToggle />
        {session && <button type="button" className="text-link" onClick={logout}>ログアウト</button>}
      </nav>
    </header>
    {loginLoading && <Suspense fallback={<section className="portal-panel panel"><LoadingState text={loginText} /></section>}><ChristmasLoginTeaser text={loginText} event={bootstrap?.christmas} /></Suspense>}
    {refreshing && bootstrap && <p className="portal-sync" role="status"><span className="portal-sync__spinner" />前回の記録を表示中 · 最新の記録を確認中…</p>}
    {!session ? busy ? null : <section className="portal-panel panel"><p className="eyebrow">WELCOME TO G CARD</p><h1>Gカードを始める</h1>{portalConfigured && <><p>学校アカウントでログインすると、記録を学校に保存できます。</p><GoogleButton onCredential={onCredential} /></>}<div className="guest-entry"><button type="button" className="button button--ghost" onClick={onGuest}>ゲストとして遊ぶ</button><p>ゲストのカード・Gポイント・対戦記録はこの端末だけに保存されます。端末のデータを消すと復元できません。</p></div></section>
        : needsNickname && isGuest(session) ? <section className="portal-panel panel"><p className="eyebrow">FIRST STEP</p><h1>ニックネームを決めよう</h1><p>ゲスト対戦で表示する名前です。8文字以内で入力してください。</p><form onSubmit={submitNickname} className="portal-form"><label>ニックネーム<input value={nickname} maxLength={8} disabled={busy} onChange={(event) => setNickname(event.target.value)} required /></label><button className="button button--primary" disabled={busy || !nickname.trim()}>{busy && <span className="loading-state__spinner loading-state__spinner--small" aria-hidden="true" />}{busy ? '保存中…' : '決定する'}</button></form>{busy && <LoadingState text="ゲストのカードを準備中" />}</section>
          : !bootstrap ? null
            : page === 'admin' ? bootstrap.profile.role === 'admin' && session ? <AdminWorkspace session={session} /> : <section className="portal-panel panel"><h1>管理者のみ利用できます</h1><a className="button button--ghost" href="#/home">ホームへ戻る</a></section>
              : (page === 'tests' || page === 'reflections') && session ? isGuest(session) && page === 'reflections' ? <section className="portal-panel panel"><h1>学校アカウント専用です</h1><p>振り返り報酬は学校アカウントで使えます。</p><a className="button button--ghost" href="#/home">ホームへ戻る</a></section> : learningReady ? <LearningPages page={page} session={session} onPoints={applyLearning} /> : <section className="portal-panel panel"><h1>先生の公開待ち</h1><p>テストと振り返り連携は、先生の準備が終わると使えるようになります。</p><a className="button button--ghost" href="#/home">ホームへ戻る</a></section>
              : page !== 'home' && session ? economyReady ? guestShopNeeded && !guestShopConfig ? <section className="portal-panel panel">{guestShopError ? <><h1>ショップ設定を読み込めません</h1><p className="portal-error" role="alert">{guestShopError}</p><button type="button" className="button button--primary" onClick={() => { setGuestShopError(''); void refreshGuestShop().catch((failure: Error) => setGuestShopError(failure.message)); }}>再読み込み</button></> : <LoadingState text="ショップ設定を読み込み中" />}</section> : <EconomyPages page={page as 'shop' | 'training' | 'collection'} session={session} data={economyData!} onState={applyEconomy} onRefreshShop={isGuest(session) ? refreshGuestShop : undefined} /> : <section className="portal-panel panel"><h1>サーバーの更新待ち</h1><p>先生によるGカードの更新が終わると使えるようになります。</p><a className="button button--ghost" href="#/home">ホームへ戻る</a></section>
              : <><section className="portal-overview panel"><div><p className="eyebrow">MY HOME</p><h1>{bootstrap.profile.nickname}さん</h1></div><div className="portal-stats"><strong><PortalIcon name="coin" />{bootstrap.profile.gPoint.toLocaleString()} G</strong><strong><PortalIcon name="life" />最大ライフ {bootstrap.profile.maxLife}</strong></div></section>
                <section className="portal-menu">{menuItems.filter((item) => !isGuest(session) || !['reflections', 'ranking'].includes(item.key)).map((item) => { const href = item.key === 'tests' && learningReady ? '#/tests' : item.key === 'reflections' && learningReady ? '#/reflections' : item.key === 'battle' ? '#/battle' : item.key === 'online' && (bootstrap.online?.enabled || bootstrap.profile.role === 'admin') ? '#/online' : item.key === 'ranking' && bootstrap.online?.rankingEnabled ? '#/ranking' : economyReady && item.key === 'deck' ? '#/collection' : economyReady && item.key === 'shop' ? '#/shop' : economyReady && item.key === 'training' ? '#/training' : null; return href ? <a key={item.key} href={href} className="portal-menu-item panel"><PortalIcon name={item.icon as PortalIconName} /><strong>{item.title}</strong>{item.key === 'tests' && bootstrap.unreadTests > 0 && <small>{bootstrap.unreadTests}件の未受験</small>}</a> : <div key={item.key} className="portal-menu-item portal-menu-item--pending panel"><PortalIcon name={item.icon as PortalIconName} /><strong>{item.title}</strong><small>準備中</small></div>; })}</section>
                {(towerOpen || towerBadge) && <section className="panel portal-tower"><div>{towerOpen && <a className="button button--primary" href="#/tower"><PortalIcon name="tower" />タワーモード</a>}</div>{towerBadge && <TowerBadge />}</section>}
                <ChristmasBanner event={bootstrap.christmas} /><HomeRewards bonus={bootstrap.loginBonus} missions={bootstrap.missions ?? []} current={dailyCurrent} guest={isGuest(session)} /></>}
    {error && <p className="portal-error" role="alert">{error}</p>}
    {session && bootstrap?.trainingPolicyNotice && !needsNickname && <TrainingPolicyDialog notice={bootstrap.trainingPolicyNotice} busy={policyBusy} error={policyError} onConfirm={() => void acknowledgeTrainingPolicy()} />}
    <footer className="app-footer">Gカード · {session ? isGuest(session) ? 'ゲスト' : '学校アカウント' : '未ログイン'}</footer>
  </main>;
}
