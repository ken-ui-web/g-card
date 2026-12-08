import { BattleHistory } from './components/BattleHistory';
import { roundRecord } from './game/roundRecord';
import { lazy, Suspense, useEffect, useRef, useState, type CSSProperties } from 'react';
import { ChristmasPage, christmasActive } from './portal/ChristmasPage';
import { santaPublicState } from './game/santa';
import { santaDeck, santaDeckEntries } from './game/santaDecks';
import { Card } from './components/Card';
import { BattleDeckDock } from './components/BattleDeckDock';
import { BattleCardStats } from './components/BattleCardStats';
import { cardSelectionStats } from './game/cardSelectionStats';
import { useScrolledPast } from './components/useScrolledPast';
import { SsrGuide } from './components/SsrGuide';
import { LoadingState } from './components/LoadingState';
import { compareCards } from './data/cardOrder';
import { SoundToggle } from './components/SoundToggle';
import { BrandIdentity } from './components/BrandIdentity';
import { showRewardCelebration } from './components/RewardCelebration';
import { playSfx } from './audio/sfx';
import { availableCards, battleCardDefinition, defaultDeckIds, getCard, ssrCount, type CardDefinition, type CardType, typeLabels } from './data/cards';
import { selectedFromSlots, toDeckSlots, toggleDeckSlot, validDeckSlots, type DeckSlots } from './data/deckSlots';
import { beginRound, choiceRequests, createBattle, effectOrder, finishRound, shownDamage, requiredPick, type BattleCard, type BattleEvent, type BattleMode, type BattleState, type DeckEntry, type PlayerIndex, type RoundChoice } from './game/battle';
import { chooseCpuCard, chooseCpuDeck, chooseCpuTarget, nextRandom, toCpuView, type CpuLevel } from './game/cpu';
import { defaultSettings, loadSettings, saveSettings, type TuningSettings } from './game/settings';
import { Portal } from './portal/Portal';
import { callApi, isGuest, portalConfigured, savedSession, type BattleDeckConfig, type BootstrapData, type EconomyUpdate } from './portal/api';
import { loadBattleMenu } from './portal/battleMenu';
import { saveBattleDeck } from './portal/battleDeck';
import { addCpuMatch, cpuStats, emptyCpuRecent, type CpuRecent, type CpuResult } from './portal/cpuRecent';
import { isBootstrapFresh, mergeEconomy, patchBootstrapCache, readBootstrapCache, requestBootstrap, writeBootstrapCache } from './portal/bootstrapCache';
import './styles.css';

const OnlinePage = lazy(() => import('./online/OnlinePage').then((module) => ({ default: module.OnlinePage })));
const RankingPage = lazy(() => import('./online/RankingPage').then((module) => ({ default: module.RankingPage })));
const TowerPage = lazy(() => import('./portal/TowerPage').then((module) => ({ default: module.TowerPage })));
const battleBackgroundStyle = { '--battle-bg': `url("${import.meta.env.BASE_URL}images/bg/battle.webp")` } as CSSProperties;
const cpuArtUrl = (level: CpuLevel) => `${import.meta.env.BASE_URL}images/cpu/lv${level}.webp?v=${import.meta.env.VITE_BUILD_VERSION || 'dev'}`;

type Screen = 'menu' | 'deck' | 'battle' | 'result';
type BattleUi = 'handoff' | 'select' | 'thinking' | 'round-intro' | 'reveal' | 'target' | 'target-thinking' | 'target-error' | 'summary';
type IntroStage = 'title' | 'suspense';
type RevealStage = 'backs' | 'flipping' | 'fronts';

function configuredDamage(card: CardDefinition, settings: TuningSettings): number | null {
  const effect = card.effects.find((item) => item.type === 'damage');
  return effect?.type === 'damage' ? (settings.damages[card.cardId] ?? effect.amount) + (card.cardId === 'C018' && card.fused && settings.damages[card.cardId] !== undefined ? 5 : 0) : null;
}

function cardText(card: CardDefinition, settings: TuningSettings): string {
  if (card.fused) return card.text;
  const healing = card.effects.find((effect) => effect.type === 'heal');
  if (healing?.type === 'heal') return `ライフを${settings.heals[card.cardId] ?? healing.amount}回復`;
  const damage = configuredDamage(card, settings);
  return damage === null ? card.text : `最終ダメージ ${damage}`;
}

function LifeBar({ name, life, maxLife, side }: { name: string; life: number; maxLife: number; side: 'self' | 'other' }) {
  const percent = Math.max(0, Math.min(100, (life / maxLife) * 100));
  return (
    <div className={`life life--${side}`}>
      <div className="life__row"><strong>{name}</strong><span>{life} / {maxLife}</span></div>
      <div className="life__track" role="progressbar" aria-label={`${name}のライフ`} aria-valuemin={0} aria-valuemax={maxLife} aria-valuenow={life}>
        <span style={{ width: `${percent}%`, backgroundColor: percent > 50 ? '#3dd68c' : percent > 25 ? '#ffd057' : '#f15d62' }} />
      </div>
    </div>
  );
}

function BackRow({ cards, title, viewer, encrypted = false }: { cards: BattleCard[]; title: string; viewer?: PlayerIndex; encrypted?: boolean }) {
  return (
    <div className="hand-block">
      <div className="hand-block__heading"><h3>{title}</h3><span>残り {cards.length} 枚</span></div>
      <div className="back-row">
        {cards.map((instance) => (
          <div className="back-card" key={instance.instanceId}>
            <Card frameId={instance.frameId} card={battleCardDefinition(instance.cardId, instance.trainLevel)} trainLevel={instance.trainLevel} side={viewer !== undefined && instance.revealedTo?.includes(viewer) ? 'front' : 'back'} backType={encrypted && !instance.publicType && !instance.revealedTo?.includes(viewer!) ? 'unknown' : instance.currentType} />
            <span>{encrypted && !instance.publicType && !instance.revealedTo?.includes(viewer!) ? '種類不明' : typeLabels[instance.currentType]}{!encrypted && instance.currentType !== instance.originalType ? '・変化' : ''}{viewer !== undefined && instance.revealedTo?.includes(viewer) ? `・${getCard(instance.cardId).name}` : ''}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function RoundEvent({ event, names }: { event: BattleEvent; names: [string, string] }) {
  if (event.kind === 'tie') return <p className="event-line">あいこ。</p>;
  if (event.kind === 'damage') return <p className="event-line event-line--damage"><strong>{event.amount} ダメージ！</strong> {names[event.target]}のライフが減りました。</p>;
  if (event.kind === 'heal') return <p className="event-line event-line--heal">{event.amount > 0 ? <><strong>{event.amount} 回復！</strong> {names[event.actor]}のライフが増えました。</> : `${names[event.actor]}のライフは満タンです。`}</p>;
  if (event.kind === 'change') return <p className="event-line">{names[event.actor]}が相手の残りカード1枚を【{typeLabels[event.to]}】に変えました。</p>;
  if (event.kind === 'status') return <p className="event-line">{names[event.actor]}：{event.text}</p>;
  return <p className="event-line">対象がありません。効果は発動しません。</p>;
}

function TuningPage({ settings, onChange }: { settings: TuningSettings; onChange: (next: TuningSettings) => void }) {
  const setNumber = (field: 'initialLife' | 'cpuMaxLife' | 'cpuTraining', value: string) => {
    const number = Number(value);
    const minimum = field === 'cpuTraining' ? 0 : 1;
    const maximum = field === 'cpuTraining' ? 99 : 999;
    onChange({ ...settings, [field]: Number.isFinite(number) ? Math.min(maximum, Math.max(minimum, Math.round(number))) : minimum });
  };
  const setDamage = (cardId: string, value: string) => {
    const number = Number(value);
    onChange({ ...settings, damages: { ...settings.damages, [cardId]: Number.isFinite(number) ? Math.min(999, Math.max(0, Math.round(number))) : 0 } });
  };
  const setHeal = (cardId: string, value: string) => {
    const number = Number(value);
    onChange({ ...settings, heals: { ...settings.heals, [cardId]: Number.isFinite(number) ? Math.min(999, Math.max(0, Math.round(number))) : 0 } });
  };
  return (
    <main className="app-shell">
      <header className="app-header"><BrandIdentity href="#/battle" /><a className="text-link" href="#/battle">対戦メニューへ</a></header>
      <section className="tuning-page panel">
        <p className="eyebrow">DEVELOPMENT SETTINGS</p>
        <h1>試作用の調整</h1>
        <p>数値はこの端末に保存され、次に始める対戦から反映されます。カード画像内の効果文は初期値のままです。変更したダメージはカード右上、回復量はカード下の説明で確認してください。</p>
        <div className="tuning-grid">
          <label>初期ライフ<input type="number" min="1" max="999" value={settings.initialLife} onChange={(event) => setNumber('initialLife', event.target.value)} /></label>
          <label>CPUの最大ライフ<input type="number" min="1" max="999" value={settings.cpuMaxLife} onChange={(event) => setNumber('cpuMaxLife', event.target.value)} /></label>
          <label>CPUの筋トレ値<input type="number" min="0" max="99" value={settings.cpuTraining} onChange={(event) => setNumber('cpuTraining', event.target.value)} /></label>
          {availableCards.filter((card) => card.effects.some((effect) => effect.type === 'damage')).map((card) => (
            <label key={card.cardId}>{card.name}の基本ダメージ<input type="number" min="0" max="999" value={settings.damages[card.cardId]} onChange={(event) => setDamage(card.cardId, event.target.value)} /></label>
          ))}
          {availableCards.filter((card) => card.effects.some((effect) => effect.type === 'heal')).map((card) => (
            <label key={card.cardId}>{card.name}の回復量<input type="number" min="0" max="999" value={settings.heals[card.cardId]} onChange={(event) => setHeal(card.cardId, event.target.value)} /></label>
          ))}
          <label>演出の速さ<select value={settings.animationSpeed} onChange={(event) => onChange({ ...settings, animationSpeed: Number(event.target.value) })}>
            <option value={0.5}>ゆっくり</option><option value={1}>標準</option><option value={2}>速い</option>
          </select></label>
        </div>
        <div className="button-row"><button className="button button--ghost" onClick={() => onChange({ ...defaultSettings, damages: { ...defaultSettings.damages }, heals: { ...defaultSettings.heals } })}>初期値に戻す</button><a className="button button--primary" href="#/battle">対戦メニューへ</a></div>
      </section>
    </main>
  );
}

function App() {
  const [hash, setHash] = useState(window.location.hash);
  const santa = hash.startsWith('#/battle?') && new URLSearchParams(hash.split('?')[1]).get('santa') === '1';
  const santaPreview = santa && new URLSearchParams(hash.split('?')[1]).get('preview') === '1';
  const [settings, setSettings] = useState<TuningSettings>(loadSettings);
  const [screen, setScreen] = useState<Screen>('menu');
  const [mode, setMode] = useState<BattleMode>('cpu');
  const [level, setLevel] = useState<CpuLevel>(1);
  const [localNames, setLocalNames] = useState<[string, string]>(['', '']);
  const [names, setNames] = useState<[string, string]>(['あなた', 'CPU Lv1']);
  const [battle, setBattle] = useState<BattleState | null>(null);
  const [sampleSlots, setSampleSlots] = useState<DeckSlots>(() => toDeckSlots(defaultDeckIds));
  const [deckType, setDeckType] = useState<CardType | 'all'>('all');
  const [deckMode, setDeckMode] = useState<'sample' | 'owned'>('owned');
  const [account, setAccount] = useState<BootstrapData | null>(null);
  const [liveBattleConfig, setLiveBattleConfig] = useState<BattleDeckConfig[] | null>(null);
  const [battleConfigError, setBattleConfigError] = useState('');
  const [cpuRecent, setCpuRecent] = useState<CpuRecent>(emptyCpuRecent);
  const [cpuRecentLoading, setCpuRecentLoading] = useState(false);
  const [cpuRecentError, setCpuRecentError] = useState(false);
  const [configReload, setConfigReload] = useState(0);
  const [ownedSlots, setOwnedSlots] = useState<DeckSlots>(() => toDeckSlots([]));
  const selectedDeckIds = selectedFromSlots(sampleSlots);
  const ownedSelection = selectedFromSlots(ownedSlots);
  const [reward, setReward] = useState<EconomyUpdate | null>(null);
  const [rewardError, setRewardError] = useState('');
  const [deckError, setDeckError] = useState('');
  const [starting, setStarting] = useState(false);
  const verifiedDeck = useRef<{ session: string; ids: string[] } | null>(null);
  const { markerRef: deckDockMarker, visible: deckDockVisible } = useScrolledPast(screen === 'deck');
  const battleId = useRef('');
  const reportingId = useRef('');
  const [ui, setUi] = useState<BattleUi>('select');
  const [turn, setTurn] = useState<PlayerIndex>(0);
  const [firstPick, setFirstPick] = useState<string | null>(null);
  const [introStage, setIntroStage] = useState<IntroStage>('title');
  const [revealStage, setRevealStage] = useState<RevealStage>('backs');
  const [canFlip, setCanFlip] = useState(false);
  const [selectedTarget, setSelectedTarget] = useState<string | null>(null);
  const [selectedType, setSelectedType] = useState<'rock' | 'scissors' | 'paper'>('rock');
  const [roundChoices, setRoundChoices] = useState<RoundChoice[]>([]);
  const [choiceStep, setChoiceStep] = useState(0);
  const seed = useRef(Date.now() >>> 0);

  useEffect(() => {
    const update = () => { setLiveBattleConfig(null); setHash(window.location.hash); };
    window.addEventListener('hashchange', update);
    return () => window.removeEventListener('hashchange', update);
  }, []);
  useEffect(() => { saveSettings(settings); }, [settings]);
  useEffect(() => { setScreen('menu'); setBattle(null); if (santa) { setMode('cpu');setDeckMode('owned'); } },[santa,santaPreview]);
  useEffect(() => {
    const session = savedSession();
    if (hash !== '#/battle' && !hash.startsWith('#/battle?')) return;
    if (!session || (!portalConfigured && !isGuest(session))) {
      setAccount(null);
      setCpuRecent(emptyCpuRecent());
      setCpuRecentLoading(false);
      setCpuRecentError(false);
      return;
    }
    setDeckMode('owned');
    let cancelled = false;
    const applyAccount = (data: BootstrapData) => {
      setAccount(data);
      if (santa) {
        setMode('cpu'); setDeckMode('owned');
        if (santaPreview || isGuest(session)) callApi<{ event: BootstrapData['christmas'] }>(santaPreview ? 'previewChristmas' : 'getPublicChristmas', isGuest(session) ? null : session).then((result) => { if (!cancelled) setAccount({ ...data,christmas:result.event }); }).catch((failure:Error) => setDeckError(failure.message));
      }
      const playable = data.ownedCards.filter((owned) => availableCards.some((card) => card.cardId === owned.cardId));
      if (!data.economy?.enabled || playable.length < 4) setDeckMode('sample');
      const valid = data.lastDeck.filter((id) => playable.some((card) => card.ownedId === id));
      setOwnedSlots(toDeckSlots(valid.length === 4 ? valid : playable.slice(0, 4).map((card) => card.ownedId)));
    };
    const cached = !isGuest(session) ? readBootstrapCache(session) : null;
    if (cached) applyAccount(cached.data);
    else setAccount(null);
    if (!isBootstrapFresh(cached)) requestBootstrap(session).then((data) => {
      if (cancelled) return;
      if (isGuest(session) || writeBootstrapCache(session, data, Date.now(), cached?.revision ?? 0)) applyAccount(data);
      else { const latest = readBootstrapCache(session); if (latest) applyAccount(latest.data); }
    }).catch(() => { if (!cancelled && !cached) setAccount(null); });
    setLiveBattleConfig(null);
    setBattleConfigError('');
    setCpuRecent(emptyCpuRecent());
    setCpuRecentLoading(true);
    setCpuRecentError(false);
    void loadBattleMenu(session).then(({ decks, recent, lastDeck }) => {
      if (cancelled) return;
      verifiedDeck.current = lastDeck ? { session, ids: lastDeck } : null;
      setCpuRecent(recent);
      setLiveBattleConfig(decks);
      const samplePool = decks.find((deck) => deck.deckId === 'sample')!.cardIds;
      setSampleSlots((slots) => {
        const valid = selectedFromSlots(validDeckSlots(slots, samplePool));
        return toDeckSlots(valid.length === 4 ? valid : samplePool.slice(0, 4));
      });
    }).catch((error: Error) => { if (!cancelled) { setBattleConfigError(error.message); setCpuRecentError(true); } })
      .finally(() => { if (!cancelled) setCpuRecentLoading(false); });
    return () => { cancelled = true; };
  }, [hash, configReload]);
  useEffect(() => {
    if (ui === 'round-intro' || ui === 'reveal') window.scrollTo(0, 0);
  }, [ui]);
  useEffect(() => {
    if (ui !== 'round-intro') return;
    const timer = window.setTimeout(() => {
      if (introStage === 'title') setIntroStage('suspense');
      else { playSfx('flip'); setUi('reveal'); }
    }, (introStage === 'title' ? 1400 : 2200) / settings.animationSpeed);
    return () => window.clearTimeout(timer);
  }, [ui, introStage, settings.animationSpeed]);
  useEffect(() => {
    if (ui !== 'reveal' || revealStage !== 'backs') return;
    const timer = window.setTimeout(() => setCanFlip(true), 2600 / settings.animationSpeed);
    return () => window.clearTimeout(timer);
  }, [ui, revealStage, settings.animationSpeed]);
  useEffect(() => {
    if (ui !== 'reveal' || revealStage !== 'flipping') return;
    const timer = window.setTimeout(() => setRevealStage('fronts'), 2800 / settings.animationSpeed);
    return () => window.clearTimeout(timer);
  }, [ui, revealStage, settings.animationSpeed]);
  useEffect(() => {
    if (ui !== 'thinking' || !battle || !firstPick) return;
    const draw = nextRandom(seed.current);
    seed.current = draw.seed;
    let cancelled = false;
    let worker: Worker | null = null;
    const apply = (decision: {id:string;seed:number}) => {
      if (cancelled) return;
      seed.current = decision.seed;
      setBattle(beginRound(battle, [firstPick, requiredPick(battle, 1) ?? decision.id]));
      setFirstPick(null); setIntroStage('title'); setRevealStage('backs'); setCanFlip(false); setUi('round-intro');
    };
    const timer = window.setTimeout(() => {
      if (!santa) { apply(chooseCpuCard(toCpuView(battle), level, seed.current)); return; }
      worker = new Worker(new URL('./game/santa.worker.ts', import.meta.url), {type:'module'});
      worker.onmessage = (event) => {
        if (event.data.decision) apply(event.data.decision);
        else { setRewardError(event.data.error); setUi('select'); setFirstPick(null); }
        worker?.terminate();
      };
      worker.onerror = () => { if (!cancelled) { setRewardError('サンタの思考を再開してください'); setUi('select'); setFirstPick(null); } worker?.terminate(); };
      worker.postMessage({ state:santaPublicState(battle),seed:seed.current });
    }, (800 + draw.value * 700) / settings.animationSpeed);
    return () => { cancelled=true; window.clearTimeout(timer); worker?.terminate(); };
  }, [ui, battle, firstPick, level, santa, settings.animationSpeed]);

  const startGame = async () => {
    const battleConfig = liveBattleConfig;
    if (!account || !battleConfig) { setDeckError('対戦設定を確認中です。読み込みが終わってから始めてください。'); return; }
    const usingOwned = mode === 'cpu' && (santa || deckMode === 'owned');
    const event = account.christmas;
    if (santa && (!christmasActive(event) || mode !== 'cpu')) { setDeckError('サンタ対戦は開催期間中のみ利用できます。'); return; }
    if (usingOwned ? ownedSelection.length !== 4 : selectedDeckIds.length !== 4) return;
    const selectedIds = usingOwned ? ownedSelection.map((id) => account?.ownedCards.find((card) => card.ownedId === id)?.cardId || '') : selectedDeckIds;
    const samplePool = battleConfig.find((deck) => deck.deckId === 'sample')!.cardIds;
    if (!usingOwned && !selectedIds.every((id) => samplePool.includes(id))) { setDeckError('サンプルカードの設定が変わりました。対戦メニューを開き直してください。'); return; }
    if (ssrCount(selectedIds) > 1) { setDeckError('SSRはデッキに1枚までです'); return; }
    if (usingOwned) {
      const session = savedSession();
      if (!session) { setDeckError('学校アカウントでログインしてください'); return; }
      setStarting(true); setDeckError('');
      try {
        const verified = verifiedDeck.current?.session === session ? verifiedDeck.current : null;
        const saved = await saveBattleDeck(session, ownedSelection, verified?.ids ?? account!.lastDeck, Boolean(verified) || isGuest(session) || isBootstrapFresh(readBootstrapCache(session)));
        if (saved) {
          verifiedDeck.current = { session, ids: saved.lastDeck };
          setAccount((current) => current ? mergeEconomy(current, saved) : current);
          if (!isGuest(session)) patchBootstrapCache(session, (current) => mergeEconomy(current, saved));
        }
      }
      catch (error) { setDeckError((error as Error).message); setStarting(false); return; }
      setStarting(false);
    }
    setNames(mode === 'cpu' ? [account?.profile.nickname || 'あなた', santa ? 'サンタクロース' : `CPU Lv${level}`] : [localNames[0].trim() || 'プレイヤー1', localNames[1].trim() || 'プレイヤー2']);
    seed.current = santa ? crypto.getRandomValues(new Uint32Array(1))[0] : Date.now() >>> 0;
    const ownEntries: DeckEntry[] = usingOwned ? ownedSelection.map((id) => {
      const owned = account!.ownedCards.find((card) => card.ownedId === id)!;
      return { cardId: owned.cardId, ownedId: id, trainLevel: owned.trainLevel, ...(owned.frameId ? { frameId: owned.frameId } : {}) };
    }) : selectedDeckIds;
    const cpuConfig = battleConfig.find((deck) => deck.deckId === `cpu-${level}`);
    const sampleConfig = battleConfig.find((deck) => deck.deckId === 'sample');
    const cpuPool = cpuConfig?.cardIds.filter((id) => availableCards.some((card) => card.cardId === id));
    const cpuDeck = santa ? santaDeck(seed.current) : mode === 'cpu' ? chooseCpuDeck(ownEntries.map((entry) => typeof entry === 'string' ? entry : entry.cardId), level, seed.current, cpuPool && cpuPool.length >= 4 ? cpuPool : undefined) : null;
    if (cpuDeck) seed.current = cpuDeck.seed;
    setBattle(createBattle(mode, {
      initialLife: usingOwned ? account!.profile.maxLife : sampleConfig?.maxLife ?? settings.initialLife,
      cpuMaxLife: santa ? event!.cpuLife : cpuConfig?.maxLife ?? settings.cpuMaxLife,
      cpuTraining: santa ? 0 : cpuConfig?.rockTrainLevel ?? settings.cpuTraining,
      damages: { ...settings.damages },
      heals: { ...settings.heals },
    }, seed.current, [ownEntries, santa ? santaDeckEntries(cpuDeck!.ids, event!.cpuTraining) : cpuDeck?.ids ?? selectedDeckIds]));
    battleId.current = crypto.randomUUID();
    reportingId.current = '';
    setReward(null);
    setRewardError('');
    setTurn(0);
    setFirstPick(null);
    setSelectedTarget(null);
    setRoundChoices([]);
    setChoiceStep(0);
    playSfx('round');
    setUi(mode === 'local' ? 'handoff' : 'select');
    setScreen('battle');
  };

  const toggleDeckCard = (cardId: string) => {
    setSampleSlots((slots) => toggleDeckSlot(slots, cardId, ssrCount([...selectedFromSlots(slots), cardId]) <= 1));
  };
  const toggleOwnedCard = (ownedId: string) => setOwnedSlots((slots) => toggleDeckSlot(slots, ownedId,
    ssrCount([...selectedFromSlots(slots), ownedId].map((id) => account?.ownedCards.find((card) => card.ownedId === id)?.cardId || '')) <= 1));

  const reportResult = async () => {
    const session = savedSession();
    if (santaPreview || santa && isGuest(session) || !session || !battle || mode !== 'cpu' || !battleId.current || reportingId.current === battleId.current) return;
    const completedBattleId = battleId.current;
    const completedLevel = level;
    const completedResult: CpuResult = battle.outcome === 0 ? 'win' : battle.outcome === 'draw' ? 'draw' : 'loss';
    reportingId.current = completedBattleId;
    setRewardError('');
    try {
      const result = await callApi<EconomyUpdate>('reportBattle', session, {
        battleId: completedBattleId, compactResult: true, mode: 'cpu', deckMode: santa ? 'owned' : deckMode, cpuLevel: santa ? 4 : completedLevel, ...(santa ? { eventId: 'christmas-2026' } : {}),
        result: completedResult,
      });
      setReward(result);
      if (!santa) setCpuRecent((recent) => addCpuMatch(recent, completedLevel, { battleId: completedBattleId, result: completedResult }));
      setCpuRecentError(false);
      setAccount((current) => current ? mergeEconomy(current, result) : current);
      if (!isGuest(session)) patchBootstrapCache(session, (current) => mergeEconomy(current, result));
      if ((result.awarded ?? 0) > 0) playSfx('point');
      if (result.completedMissions?.length) showRewardCelebration({ kind: 'mission', title: 'ミッション達成！', amount: result.completedMissions.reduce((sum, item) => sum + item.reward, 0), items: result.completedMissions });
    } catch (failure) {
      reportingId.current = '';
      setRewardError((failure as Error).message);
    }
  };
  useEffect(() => { if (screen === 'result' && mode === 'cpu' && battle?.outcome !== null && account?.economy?.enabled && savedSession()) void reportResult(); }, [screen, battle?.outcome, account?.economy?.enabled]);

  const selectCard = (id: string) => {
    if (!battle) return;
    const forced = requiredPick(battle, turn);
    if (forced && id !== forced) return;
    playSfx('select');
    if (mode === 'cpu') {
      setFirstPick(id);
      setUi('thinking');
      return;
    }
    if (turn === 0) {
      setFirstPick(id);
      setTurn(1);
      setUi('handoff');
      return;
    }
    if (!firstPick) return;
    setBattle(beginRound(battle, [firstPick, id]));
    setFirstPick(null);
    setIntroStage('title');
    setRevealStage('backs');
    setCanFlip(false);
    playSfx('round');
    setUi('round-intro');
  };

  const commitRound = (choices: RoundChoice[] = []) => {
    if (!battle) return;
    const next = finishRound(battle, choices);
    const events = next.history.at(-1)?.events ?? [];
    if (events.some((event) => event.kind === 'damage')) playSfx('damage');
    else if (events.some((event) => event.kind === 'heal')) playSfx('heal');
    else if (next.history.at(-1)?.winner === 0) playSfx('win');
    setBattle(next);
    setSelectedTarget(null);
    setUi('summary');
  };

  const advanceChoice = (chosen: RoundChoice[], startingAt: number) => {
    if (!battle) return;
    const requests = choiceRequests(battle);
    const nextChoices = [...chosen];
    let index = startingAt;
    while (index < requests.length && mode === 'cpu' && requests[index].actor === 1) {
      const request = requests[index];
      if (santa) { setRoundChoices(nextChoices); setChoiceStep(index); setRewardError(''); setUi('target-thinking'); return; }
      let id = request.options[0]?.instanceId;
      if (request.kind === 'opponent' && request.effect.type === 'changeOpponentType') {
        const decision = chooseCpuTarget(toCpuView(battle), level, seed.current, request.effect.to);
        seed.current = decision.seed;
        id = decision.id;
      }
      nextChoices.push({ targetId: id, to: request.kind === 'own' || request.kind === 'encrypt' ? 'rock' : undefined });
      index++;
    }
    if (index === requests.length) { commitRound(nextChoices); return; }
    setRoundChoices(nextChoices);
    setChoiceStep(index);
    setSelectedTarget(null);
    setSelectedType('rock');
    setUi('target');
  };
  const resolveReveal = () => advanceChoice([], 0);
  const submitChoice = () => {
    const request = battle && choiceRequests(battle)[choiceStep];
    if (!request || (!selectedTarget && !request.optional)) return;
    advanceChoice([...roundChoices, { targetId: selectedTarget ?? undefined, to: selectedTarget && (request.kind === 'own' || request.kind === 'encrypt') ? selectedType : undefined }], choiceStep + 1);
  };

  const nextRound = () => {
    if (!battle) return;
    if (battle.outcome !== null) { if (battle.outcome === 0) playSfx('win'); setScreen('result'); return; }
    setTurn(0);
    setUi(mode === 'local' ? 'handoff' : 'select');
  };

  useEffect(() => {
    if (ui !== 'target-thinking' || screen !== 'battle' || !battle || !santa) return;
    const worker = new Worker(new URL('./game/santa.worker.ts', import.meta.url), { type: 'module' });
    let cancelled = false;
    const fail = () => { if (!cancelled) { setRewardError('サンタの効果選択をもう一度試してください。'); setUi('target-error'); } worker.terminate(); };
    worker.onmessage = event => {
      if (cancelled) return;
      if (!event.data.choices) { fail(); return; }
      const requests = choiceRequests(battle), chosen = [...roundChoices];
      let index = choiceStep;
      while (index < requests.length && requests[index].actor === 1) { chosen.push(event.data.choices[index]); index++; }
      advanceChoice(chosen,index);
      worker.terminate();
    };
    worker.onerror = fail;
    worker.postMessage({ operation: 'targets', state: santaPublicState(battle), seed: seed.current, priorChoices: roundChoices });
    return () => { cancelled = true; worker.terminate(); };
  }, [ui, screen, battle, santa, roundChoices, choiceStep]);

  if (hash === '#/tower' || hash === '#/tower?preview=1') return <Suspense fallback={<LoadingState text="タワーを準備中" />}><TowerPage key={hash} preview={hash.endsWith('?preview=1')} /></Suspense>;
  if (hash === '#/christmas' || hash.startsWith('#/christmas?')) return <ChristmasPage />;
  if (hash === '#/dev/tuning') return <TuningPage settings={settings} onChange={setSettings} />;
  if (hash === '#/online' || hash.startsWith('#/online?')) return <Suspense fallback={<main className="app-shell"><LoadingState text="オンライン対戦を読み込み中" cardTips /></main>}><OnlinePage /></Suspense>;
  if (hash === '#/ranking') return <Suspense fallback={<main className="app-shell"><LoadingState text="ランキングを読み込み中" /></main>}><RankingPage /></Suspense>;
  if (hash === '#/home' || hash === '#/admin' || hash === '#/shop' || hash.startsWith('#/shop?') || hash === '#/training' || (hash === '#/collection' || hash.startsWith('#/collection?')) || hash === '#/tests' || hash.startsWith('#/tests?') || hash === '#/reflections' || (!hash && portalConfigured)) {
    const page = hash === '#/admin' ? 'admin' : hash === '#/shop' || hash.startsWith('#/shop?') ? 'shop' : hash === '#/training' ? 'training' : (hash === '#/collection' || hash.startsWith('#/collection?')) ? 'collection' : hash === '#/tests' || hash.startsWith('#/tests?') ? 'tests' : hash === '#/reflections' ? 'reflections' : 'home';
    return <Portal page={page} />;
  }

  const current = battle?.players[turn];
  const opponent = battle?.players[turn === 0 ? 1 : 0];
  const log = battle?.history.at(-1);
  const activeSession = savedSession();
  const battleConfig = liveBattleConfig;
  const samplePool = battleConfig?.find((deck) => deck.deckId === 'sample')?.cardIds ?? [];
  const sampleCards = availableCards.filter((card) => samplePool.includes(card.cardId));
  const usingOwnedDeck = mode === 'cpu' && (santa || deckMode === 'owned');
  const activeSlots = usingOwnedDeck ? ownedSlots : sampleSlots;
  const activeSelection = usingOwnedDeck ? ownedSelection : selectedDeckIds;
  const deckOptions = (usingOwnedDeck && account
    ? account.ownedCards.filter((owned) => availableCards.some((card) => card.cardId === owned.cardId)).map((owned) => ({ id: owned.ownedId, card: battleCardDefinition(owned.cardId, owned.trainLevel, owned.fusionUsed), trainLevel: owned.trainLevel, frameId: owned.frameId }))
    : sampleCards.map((card) => ({ id: card.cardId, card, trainLevel: 0, frameId: undefined as string | undefined })))
    .sort((a, b) => compareCards(a.card, b.card));
  const deckOptionById = new Map(deckOptions.map((item) => [item.id, item]));
  const dockCards = activeSlots.map((id) => id ? deckOptionById.get(id)?.card ?? null : null);
  const visibleDeckOptions = deckOptions.filter((item) => !activeSelection.includes(item.id) && (deckType === 'all' || item.card.type === deckType));
  const reveal = battle?.reveal;
  const revealActors = battle && reveal ? effectOrder(reveal.winner, reveal.cards, battle.players.map((player) => player.life), battle.seed, battle.round) : [];
  const currentRequest = battle ? choiceRequests(battle)[choiceStep] : undefined;
  const winnerName = (winner: PlayerIndex | null) => winner === null ? 'あいこ！' : `${names[winner]}の勝ち！`;

  return (
    <main className={`app-shell${screen === 'battle' || screen === 'result' ? ' app-shell--battle' : ''}`} style={screen === 'battle' || screen === 'result' ? battleBackgroundStyle : undefined}>
      <header className="app-header">
        <BrandIdentity onClick={() => setScreen('menu')} />
        <nav><a className="text-link" href="#/home">ホーム</a><button type="button" className="text-link app-header__menu" onClick={() => setScreen('menu')}>対戦メニュー</button><SoundToggle /></nav>
      </header>

      {screen === 'menu' && <>
        <SsrGuide />{santa && <section className="christmas-santa panel"><img src={`${import.meta.env.BASE_URL}images/cpu/santa.webp`} alt="サンタクロース" /><div><h2>サンタクロースに挑戦</h2><p>自分のデッキで、最上位のサンタCPUに挑戦します。</p><a href="#/christmas">イベントに戻る</a></div></section>}
        <section className="hero">
          <div className="hero__copy"><p className="eyebrow">対戦のルール</p><h1>4枚で対戦。<br /><em>ライフで決着。</em></h1><p>1枚ずつカードを出し、グーはチョキ、チョキはパー、パーはグーに勝ちます。勝ったカードの効果が発動。相手のライフを0にするか、4ラウンド後にライフが多い方の勝ちです。</p></div>
          <div className="hero__cards">{availableCards.filter((card) => samplePool.includes(card.cardId) && selectedDeckIds.includes(card.cardId)).sort(compareCards).map((card) => <Card key={card.cardId} card={card} damage={configuredDamage(card, settings)} />)}</div>
        </section>
        <section className="panel mode-panel"><div className="section-heading"><span>01</span><div><h2>対戦モードを選ぶ</h2><p>CPU対戦はログイン中、勝利報酬を受け取れます。ゲストの記録はこの端末に保存されます。</p></div></div>
          <div className="mode-grid" hidden={santa}>
            <button type="button" className={`mode-option ${mode === 'cpu' ? 'is-active' : ''}`} onClick={() => setMode('cpu')} aria-pressed={mode === 'cpu'}><span className="mode-option__icon">⚙</span><strong>CPUと対戦</strong><small>レベルを選んで1人でプレイ</small></button>
            <button type="button" className={`mode-option ${mode === 'local' ? 'is-active' : ''}`} onClick={() => setMode('local')} aria-pressed={mode === 'local'}><span className="mode-option__icon">↔</span><strong>この端末で対戦</strong><small>交代で端末を渡して2人でプレイ</small></button>
          </div>
          {mode === 'cpu' && !santa ? <div className="level-picker"><strong>CPUのレベル</strong><div>{([1, 2, 3] as CpuLevel[]).map((value) => {
            const matches = cpuRecent[value];
            const stats = cpuStats(matches);
            return <button type="button" key={value} aria-pressed={level === value} onClick={() => { playSfx('select'); setLevel(value); }}><img src={cpuArtUrl(value)} alt="" /><span className="level-picker__details"><strong>Lv{value}</strong><small>{value === 1 ? 'ランダム' : value === 2 ? '種類を読む' : '先を読む'}</small><span className="level-picker__record"><span>直近10試合</span>{cpuRecentLoading ? <span>読み込み中…</span> : cpuRecentError ? <span>記録を確認できません</span> : <><b>{stats.wins}勝 {stats.losses}敗 {stats.draws}分</b><b>勝率 {stats.rate === null ? '—' : `${stats.rate}%`}</b></>}</span></span></button>;
          })}</div></div> : santa ? null : <div className="name-grid"><label>プレイヤー1の名前<input value={localNames[0]} maxLength={16} placeholder="プレイヤー1" onChange={(event) => setLocalNames([event.target.value, localNames[1]])} /></label><label>プレイヤー2の名前<input value={localNames[1]} maxLength={16} placeholder="プレイヤー2" onChange={(event) => setLocalNames([localNames[0], event.target.value])} /></label></div>}
          {mode === 'cpu' && !santa && <div className="deck-mode-picker"><strong>使うカードセット</strong><button type="button" aria-pressed={deckMode === 'sample'} onClick={() => setDeckMode('sample')}>サンプルカード</button><button type="button" aria-pressed={deckMode === 'owned'} disabled={!account?.economy?.enabled || account.ownedCards.length < 4} onClick={() => setDeckMode('owned')}>自分のカード</button>{!account?.economy?.enabled && <small>自分のカードはログイン後に選べます。</small>}</div>}
          {battleConfigError && <p className="portal-error" role="alert">{battleConfigError} <button type="button" className="button button--ghost" onClick={() => { setLiveBattleConfig(null); setConfigReload((current) => current + 1); }}>再読み込み</button></p>}
          {!activeSession && <p>対戦するには、ホームで学校アカウントまたはゲストとしてログインしてください。</p>}
          <div className="button-row">{!activeSession ? <a className="button button--primary" href="#/home">ホームでログイン</a> : <button type="button" className="button button--primary" disabled={!account || !battleConfig} onClick={() => setScreen('deck')}>{!account || !battleConfig ? <><span className="loading-state__spinner loading-state__spinner--small" aria-hidden="true" />対戦設定を読み込み中…</> : <>カードセットを見る <span aria-hidden="true">→</span></>}</button>}</div>
        </section>
      </>}

      {screen === 'deck' && <section className="panel deck-page">
        <p className="eyebrow">READY YOUR DECK</p>
        <h1>カードを4枚選ぶ</h1>
        <SsrGuide compact /><p>{usingOwnedDeck ? '所持カードの筋トレ値と最大ライフが反映されます。' : `サンプル${sampleCards.length}枚から選べます。`} SSRは1枚まで。選択中のカードを外すと、別のカードを入れられます。</p>
        <div className="battle-deck-actions">
          <button type="button" className="button button--primary" disabled={starting || activeSelection.length !== 4} onClick={() => { void startGame(); }}>{starting ? <><span className="loading-state__spinner loading-state__spinner--small" aria-hidden="true" />デッキを保存中…</> : '対戦を始める'}</button>
          <button type="button" className="button button--ghost" onClick={() => setScreen('menu')}>戻る</button>
          <span role="status">選択中 {activeSelection.length} / 4 枚</span>
        </div>
        {deckError && <p className="portal-error" role="alert">{deckError}</p>}
        <h2 className="battle-deck-subtitle">選択中の4枚</h2>
        <div className="battle-deck-slots" aria-label="選択中の4枚">
          {activeSlots.map((id, index) => {
            const item = id ? deckOptionById.get(id) : undefined;
            const damage = item ? cardSelectionStats(item.card, item.trainLevel, settings).damage : null;
            return <div className={`battle-deck-slot${item?.card.rarity === 'SSR' ? ' deck-card--ssr' : ''}${!item ? ' battle-deck-slot--empty' : ''}`} key={index}>
              <small>{index + 1}枚目</small>
              {item ? <><Card preview frameId={item.frameId} card={item.card} trainLevel={item.trainLevel} damage={damage} width={100} /><strong>{item.card.name}</strong><BattleCardStats card={item.card} trainLevel={item.trainLevel} config={settings} /><span>{item.card.rarity} · {typeLabels[item.card.type]}</span><button type="button" aria-label={`${item.card.name}を外す`} onClick={() => usingOwnedDeck ? toggleOwnedCard(item.id) : toggleDeckCard(item.id)}>外す</button></> : <span className="battle-deck-slot__empty">空き</span>}
            </div>;
          })}
        </div>
        <div ref={deckDockMarker} className="battle-deck-dock-marker" aria-hidden="true" />
        <BattleDeckDock visible={deckDockVisible} config={settings} cards={dockCards} frameIds={activeSlots.map((id) => id ? deckOptionById.get(id)?.frameId : undefined)} busy={starting} busyText="デッキを保存中…" disabled={starting || activeSelection.length !== 4} onStart={() => { void startGame(); }} onRemove={(index) => { const id = activeSlots[index]; if (id) usingOwnedDeck ? toggleOwnedCard(id) : toggleDeckCard(id); }} />
        <h2 className="battle-deck-subtitle">カードを探す</h2><p className="battle-stats-note">表示ダメージは育成後の基本値です。相手の防御やほかの効果で変わります。</p>
        <div className="deck-type-tabs" role="group" aria-label="カードの種類">
          {(['all', 'rock', 'scissors', 'paper'] as const).map((type) => <button type="button" key={type} aria-pressed={deckType === type} onClick={() => setDeckType(type)}>{type === 'all' ? 'すべて' : typeLabels[type]}</button>)}
        </div>
        <div className="deck-grid">{visibleDeckOptions.map((item) => {
          const { card } = item;
          const damage = cardSelectionStats(card, item.trainLevel, settings).damage;
          const disabled = activeSelection.length === 4 || card.rarity === 'SSR' && ssrCount(activeSelection.map((id) => deckOptionById.get(id)?.card.cardId || '')) >= 1;
          return <button type="button" className={`deck-card ${card.rarity === 'SSR' ? 'deck-card--ssr' : ''}`} key={item.id} disabled={disabled} onClick={() => usingOwnedDeck ? toggleOwnedCard(item.id) : toggleDeckCard(item.id)}>
            <Card preview frameId={item.frameId} card={card} trainLevel={item.trainLevel} damage={damage} />
            <strong>{card.name}</strong><BattleCardStats card={card} trainLevel={item.trainLevel} config={settings} />
            <span>{card.rarity} · {typeLabels[card.type]} · {usingOwnedDeck ? card.text : cardText(card, settings)}</span>
            <small>{disabled ? '入れるには選択中のカードを外す' : 'このカードを入れる'}</small>
          </button>;
        })}</div>
        {visibleDeckOptions.length === 0 && <p className="deck-empty-note">この種類に追加できるカードはありません。</p>}
        <div className="deck-note"><strong>勝ち方</strong><p>グーはチョキに、チョキはパーに、パーはグーに勝ちます。勝ったカードだけが効果を発動。4ラウンド後、残りライフが多い側の勝利です。</p></div>
      </section>}

      {screen === 'battle' && battle && <section className="battle-page">
        <div className="battle-heading"><div><p className="eyebrow">BATTLE ARENA</p><h1>ラウンド {battle.round} <span>/ 4</span></h1></div><span className="round-pill">{mode === 'cpu' ? `CPU Lv${level}` : 'この端末で対戦'}</span></div>
        {ui !== 'round-intro' && ui !== 'reveal' && <div className="life-grid"><LifeBar name={names[0]} life={battle.players[0].life} maxLife={battle.players[0].maxLife} side="self" /><LifeBar name={names[1]} life={battle.players[1].life} maxLife={battle.players[1].maxLife} side="other" /></div>}

        {ui === 'handoff' && <div className="handoff panel"><span className="handoff__icon">↔</span><p className="eyebrow">PASS THE DEVICE</p><h2>{names[turn]}の番です</h2><p>ほかのプレイヤーは画面を見ないでください。準備ができたらカードを選びます。</p><button type="button" className="button button--primary" onClick={() => setUi('select')}>準備できた</button></div>}

        {(ui === 'select' || ui === 'thinking') && current && opponent && <div className="selection-board panel">
          <BackRow cards={opponent.hand} title={`${names[turn === 0 ? 1 : 0]}のカード`} viewer={turn} encrypted={opponent.encrypted} />
          <div className="board-divider"><span>VS</span></div>
          <div className="hand-block"><div className="hand-block__heading"><h3>{names[turn]}のカード</h3><span>残り {current.hand.length} 枚</span></div>
            {ui === 'thinking' ? <div className="thinking"><img className="thinking__cpu" src={santa ? `${import.meta.env.BASE_URL}images/cpu/santa.webp` : cpuArtUrl(level)} alt="" /><h2>CPUが考え中…</h2><p>相手が選んだカードの中身は見ていません。</p></div> : current.hand.length === 1 && !current.blind ? <div className="final-open"><Card frameId={current.hand[0].frameId} card={battleCardDefinition(current.hand[0].cardId, current.hand[0].trainLevel)} trainLevel={current.hand[0].trainLevel} damage={shownDamage(battle, turn, current.hand[0])} width={190} /><div><p className="eyebrow">FINAL ROUND</p><h2>最後の1枚</h2><p>{cardText(battleCardDefinition(current.hand[0].cardId, current.hand[0].trainLevel), settings)}。このカードを自動で選びます。公開の準備ができたら押してください。</p><button type="button" className="button button--primary" onClick={() => selectCard(current.hand[0].instanceId)}>オープン！</button></div></div> : <div className="select-grid">{current.hand.map((instance) => { const card = battleCardDefinition(instance.cardId, instance.trainLevel); const damage = shownDamage(battle, turn, instance); const forced = requiredPick(battle, turn); return <button type="button" className="select-card" key={instance.instanceId} disabled={!!forced && forced !== instance.instanceId} onClick={() => selectCard(instance.instanceId)}><Card frameId={instance.frameId} card={card} side={current.blind ? 'back' : 'front'} backType={current.blind ? 'unknown' : undefined} damage={current.blind ? null : damage} /><strong>{current.blind ? 'ランダムで選択' : card.name}</strong><span>{current.blind ? 'カードの中身は見えません' : `${typeLabels[instance.currentType]}${instance.currentType !== instance.originalType ? '（効果で変化）' : ''} · ${damage === null ? cardText(card, settings) : `最終ダメージ ${damage}`}`}</span><small>{forced === instance.instanceId ? 'このカードを出します' : 'このカードを出す'}</small></button>; })}</div>}
          </div>
        </div>}

        {ui === 'round-intro' && <div className={`round-intro round-intro--${introStage} panel`} data-stage={introStage} role="status" aria-live="polite">
          {introStage === 'title' ? <><p className="eyebrow">ROUND START</p><div className="round-intro__number">ラウンド {battle.round}</div><p>両者のカードが決まりました</p></> : <div className="round-intro__suspense"><div className="round-intro__versus" aria-hidden="true">VS</div><p>勝負の行方は…</p><div className="round-intro__pulse" aria-hidden="true"><span /><span /><span /></div></div>}
        </div>}

        {ui === 'reveal' && reveal && <div className="reveal-panel panel">
          <p className="eyebrow">CARD REVEAL</p>
          {revealStage === 'backs' ? <div className="reveal-verdict" role="status"><p className="reveal-verdict__types">{typeLabels[reveal.cards[0].currentType]} <span>VS</span> {typeLabels[reveal.cards[1].currentType]}</p><h2>{winnerName(reveal.winner)}</h2><p>{reveal.winner === null ? revealActors.length === 2 ? 'SSR同時発動！ ライフが少ない方から効果が出ます。' : revealActors.length === 1 ? 'SSR発動！ あいこでも効果が出ます。' : '種類は同じ。効果は発動しません。' : 'カードの表面で効果を確認しましょう。'}</p></div> : <h2>{winnerName(reveal.winner)}</h2>}
          <div className="reveal-grid">{reveal.cards.map((instance, index) => <div className={`reveal-entry ${revealStage === 'backs' ? 'is-dealt' : ''} ${revealStage === 'backs' && reveal.winner === index ? 'is-winner' : ''}`} key={instance.instanceId}>
            <span>{names[index]}</span>
            <div className={`flip-card ${revealStage !== 'backs' ? 'is-flipped' : ''}`}><div className="flip-card__inner" style={{ transitionDuration: `${950 / settings.animationSpeed}ms` }} onTransitionEnd={(event) => { if (event.target === event.currentTarget && event.propertyName === 'transform' && revealStage === 'flipping') setRevealStage('fronts'); }}>
              <div className="flip-card__face flip-card__face--back"><Card frameId={instance.frameId} card={battleCardDefinition(instance.cardId, instance.trainLevel)} trainLevel={instance.trainLevel} side="back" backType={instance.currentType} /></div>
              <div className="flip-card__face flip-card__face--front" aria-hidden={revealStage !== 'fronts'}><Card frameId={instance.frameId} card={battleCardDefinition(instance.cardId, instance.trainLevel)} trainLevel={instance.trainLevel} damage={shownDamage(battle, index as PlayerIndex, instance)} /></div>
            </div></div>
            {revealStage === 'backs' ? <strong className="reveal-entry__type">{typeLabels[instance.currentType]}{reveal.winner === index ? ' · 勝ち' : reveal.winner === null ? ' · あいこ' : ' · 負け'}</strong> : revealStage === 'fronts' ? <strong className="reveal-entry__type">{getCard(instance.cardId).name}</strong> : null}
          </div>)}</div>
          <div className="button-row">{revealStage === 'backs' && <><p className="reveal-hint">種類と勝敗を見たら、カードをめくろう。</p><button type="button" className="button button--primary" disabled={!canFlip} onClick={() => { playSfx('flip'); setRevealStage('flipping'); }}>{canFlip ? 'カードをめくる' : '勝敗を見てね…'}</button></>}{revealStage === 'fronts' && <button type="button" className="button button--primary" onClick={resolveReveal}>効果を見る</button>}</div>
        </div>}

        {(ui === 'target-thinking' || ui === 'target-error') && <div className="target-panel panel">{ui === 'target-thinking' ? <LoadingState text="サンタが効果の使いどころを考え中" /> : <><p role="alert">{rewardError}</p><button type="button" className="button button--primary" onClick={() => { setRewardError(''); setUi('target-thinking'); }}>もう一度考える</button></>}</div>}

        {ui === 'target' && reveal && currentRequest && <div className="target-panel panel">
          <p className="eyebrow">CARD EFFECT</p>
          <h2>{currentRequest.kind === 'allOpponent' ? 'カードの種類を変更しますか？' : `${names[currentRequest.actor]}が対象を選ぶ`}</h2>
          <p>{getCard(reveal.cards[currentRequest.actor].cardId).name}の効果：{getCard(reveal.cards[currentRequest.actor].cardId).text}</p>
          {currentRequest.kind !== 'allOpponent' && <div className="target-grid">{currentRequest.options.map((instance) => <button type="button" className={`target-card ${selectedTarget === instance.instanceId ? 'is-selected' : ''}`} key={instance.instanceId} aria-pressed={selectedTarget === instance.instanceId} onClick={() => setSelectedTarget(instance.instanceId)}><Card frameId={instance.frameId} card={battleCardDefinition(instance.cardId, instance.trainLevel)} trainLevel={instance.trainLevel} side={currentRequest.kind === 'own' || currentRequest.kind === 'encrypt' || instance.revealedTo?.includes(currentRequest.actor) ? 'front' : 'back'} backType={instance.currentType} /><strong>{typeLabels[instance.currentType]}</strong>{instance.currentType !== instance.originalType && <small>効果で変化</small>}</button>)}</div>}
          {(currentRequest.kind === 'own' || currentRequest.kind === 'encrypt') && <label>変更後の種類<select value={selectedType} onChange={(event) => setSelectedType(event.target.value as typeof selectedType)}><option value="rock">グー</option><option value="scissors">チョキ</option><option value="paper">パー</option></select></label>}
          <div className="button-row">
            {currentRequest.optional && <button type="button" className="button button--ghost" onClick={() => advanceChoice([...roundChoices, {}], choiceStep + 1)}>変更しない</button>}
            <button type="button" className="button button--primary" disabled={currentRequest.kind !== 'allOpponent' && !selectedTarget} onClick={() => currentRequest.kind === 'allOpponent' ? advanceChoice([...roundChoices, { targetId: currentRequest.options[0].instanceId }], choiceStep + 1) : submitChoice()}>{currentRequest.kind === 'allOpponent' ? '残りカードをすべて変更する' : '決定する'}</button>
          </div>
        </div>}

        {ui === 'summary' && log && <div className="summary-panel panel"><p className="eyebrow">ROUND {log.round} RESULT</p><h2>{winnerName(log.winner)}</h2><div className="summary-cards">{log.cards.map((instance, index) => <div className={`summary-cards__entry${log.winner === index ? ' is-winner' : log.winner === null ? ' is-draw' : ''}`} key={instance.instanceId}><span>{names[index]}</span><Card frameId={instance.frameId} card={battleCardDefinition(instance.cardId, instance.trainLevel)} trainLevel={instance.trainLevel} damage={shownDamage(battle, index as PlayerIndex, instance)} /></div>)}</div><div className="event-box">{log.events.map((event, index) => <RoundEvent key={index} event={event} names={names} />)}</div><button type="button" className="button button--primary" onClick={nextRound}>{battle.outcome !== null ? '結果を見る' : '次のラウンドへ'}</button></div>}
        <div className="battle-footnote">CPU対戦はログイン中、結果画面でGポイントとミッションの進み具合を保存します。この端末での2人対戦に報酬はありません。</div>
      </section>}

      {screen === 'result' && battle && <section className="result-page panel"><p className="eyebrow">BATTLE RESULT</p><h1>{battle.outcome === 'draw' ? '引き分け！' : `${names[battle.outcome!]}の勝ち！`}</h1><div className="result-life"><LifeBar name={names[0]} life={battle.players[0].life} maxLife={battle.players[0].maxLife} side="self" /><LifeBar name={names[1]} life={battle.players[1].life} maxLife={battle.players[1].maxLife} side="other" /></div>{mode === 'cpu' && account?.economy?.enabled && savedSession() ? <div className="result-note" role="status">{reward ? <>獲得したGポイント：{reward.awarded ?? 0}G。今日のCPU報酬：{reward.daily.cpuRewards} / {account?.economy?.cpuRewardDailyCap ?? 3}回。{reward.completedMissions?.map((item) => ` ミッション達成：${item.label} +${item.reward}G`).join('')}</> : rewardError ? <>報酬の保存に失敗しました：{rewardError} <button type="button" className="button button--ghost" onClick={() => { void reportResult(); }}>もう一度送る</button></> : '報酬を確認中…'}</div> : <p className="result-note">この対戦にGポイント報酬はありません。</p>}<BattleHistory rounds={battle.history.map(roundRecord)} names={names} /><div className="button-row"><button type="button" className="button button--ghost" onClick={() => setScreen('menu')}>対戦メニューへ</button><button type="button" className="button button--primary" disabled={starting} onClick={() => { void startGame(); }}>もう一度対戦</button></div></section>}
      <footer className="app-footer">Gカード · 対戦</footer>
    </main>
  );
}

export default App;
