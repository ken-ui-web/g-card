import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { get, onValue, ref, remove, serverTimestamp, set, type Database } from 'firebase/database';
import { Card } from '../components/Card';
import { BattleDeckDock } from '../components/BattleDeckDock';
import { useScrolledPast } from '../components/useScrolledPast';
import { BrandIdentity } from '../components/BrandIdentity';
import { OnlineBattleBoard } from './OnlineBattleBoard';
import { LoadingState } from '../components/LoadingState';
import { SsrGuide } from '../components/SsrGuide';
import { SoundToggle } from '../components/SoundToggle';
import { playSfx } from '../audio/sfx';
import { battleCardDefinition, availableCards, getCard, ssrCount, type CardType, typeLabels } from '../data/cards';
import { selectedFromSlots, toDeckSlots, toggleDeckSlot, validDeckSlots, type DeckSlots } from '../data/deckSlots';
import { callApi, isGuest, savedSession, type BootstrapData } from '../portal/api';
import { isBootstrapFresh, patchBootstrapCache, readBootstrapCache, requestBootstrap, writeBootstrapCache } from '../portal/bootstrapCache';
import { compareCards } from '../data/cardOrder';
import { connectFirebase, createCodeRoom, disconnectFirebase, firebaseConfigured, firebaseToken, heartbeat, joinCodeRoom, roomPath, setPresence } from './firebase';
import { HEARTBEAT_INTERVAL_MS, opponentTimedOut, phaseSeconds, type PhaseClock } from './presence';
import { deckCommit, deriveView, myResult, pickCommit, randomSalt, sha256, stateDigest, type OnlineEntry, type OnlineRoom, type OnlineView, type RoundPick } from './protocol';
import { initialOnlineSelection, type OnlinePoolItem } from './selection';
import { requireMatchingOnlineMode } from './accountMode';

type Reward = { status: string; reason?: string; result: string; awarded: number; gPoint: number; onlineRewards: number };
type EncryptProof = { round: number; index: number; to: CardType; salt: string };
const encryptKey = (roomId: string) => `g-card-encrypt:${roomId}`;
function encryptProofs(roomId: string): EncryptProof[] {
  try {
    const data = JSON.parse(sessionStorage.getItem(encryptKey(roomId)) || '[]');
    return Array.isArray(data) ? data : [];
  } catch { return []; }
}
const roomFromHash = () => new URLSearchParams(window.location.hash.split('?')[1] || '').get('room') || '';
const battleBackgroundStyle = { '--battle-bg': `url("${import.meta.env.BASE_URL}images/bg/battle.webp")` } as CSSProperties;

function onlinePool(account: BootstrapData): OnlinePoolItem[] {
  return account.ownedCards.filter((item) => availableCards.some((card) => card.cardId === item.cardId))
    .map((item) => ({ id: item.ownedId, cardId: item.cardId, trainLevel: item.trainLevel, ...(item.frameId ? { frameId: item.frameId } : {}) }));
}

function onlineCardDamage(pick: RoundPick): number | null {
  const card = battleCardDefinition(pick.card.cardId, pick.card.trainLevel);
  const damage = card.effects.find((effect) => effect.type === 'damage');
  return damage?.type === 'damage' ? damage.amount + (card.type === 'rock' ? (pick.card.trainLevel + (card.trainingBonus ?? 0)) * card.trainingMultiplier : 0) : null;
}

function TargetPicker({ view, side, selected, onSelect, type, onType, onSubmit, busy }: {
  view: OnlineView; side: 0 | 1; selected: number[]; onSelect: (next: number[]) => void;
  type: CardType; onType: (next: CardType) => void; onSubmit: () => void; busy: boolean;
}) {
  const requests = view.targetRequests ?? [];
  const ready = requests.length > 0 && requests.every((request, index) => selected[index] !== undefined && (selected[index] >= 0 || request.optional));
  return <div className="online-target-picker"><p>カード効果の対象を選んでください（20秒）。</p>
    {requests.map((request, requestIndex) => {
      const owner = request.kind === 'own' || request.kind === 'swapOwn' || request.kind === 'encrypt' ? side : side === 0 ? 1 : 0;
      return <div key={requestIndex}><strong>{request.kind === 'swapOwn' ? '自分の交換するカード' : request.kind === 'swapOpponent' ? '相手の交換するカード' : request.kind === 'encrypt' ? '暗号化して変えるカード' : request.kind === 'own' ? '自分のカード' : request.kind === 'allOpponent' ? '相手の残りカードすべて' : '相手のカード'}</strong>
        <div className="online-targets">{request.kind === 'allOpponent'
          ? <button className={selected[requestIndex] === request.options[0] ? 'is-selected' : ''} onClick={() => { const next = [...selected]; next[requestIndex] = request.options[0]; onSelect(next); }}>残り{request.options.length}枚を変更する</button>
          : request.options.map((index) => <button className={selected[requestIndex] === index ? 'is-selected' : ''} key={index} onClick={() => { const next = [...selected]; next[requestIndex] = index; onSelect(next); }}>{view.hidden?.[owner]?.[index] ? '？' : typeLabels[view.types[owner][index]]} · {index + 1}番</button>)}
          {request.optional && <button className={selected[requestIndex] === -1 ? 'is-selected' : ''} onClick={() => { const next = [...selected]; next[requestIndex] = -1; onSelect(next); }}>変更しない</button>}
        </div>
      </div>;
    })}
    {requests.some((request) => request.kind === 'own' || request.kind === 'encrypt') && <label>変更後の種類<select value={type} onChange={(event) => onType(event.target.value as CardType)}><option value="rock">グー</option><option value="scissors">チョキ</option><option value="paper">パー</option></select></label>}
    <button className="button button--primary" disabled={busy || !ready} onClick={onSubmit}>効果を決定する</button>
  </div>;
}

function RoundPresentation({ view, side, names, onClose }: { view: OnlineView; side: 0 | 1; names: [string, string]; onClose: () => void }) {
  const [stage, setStage] = useState<'title' | 'suspense' | 'backs' | 'flipping' | 'fronts'>('title');
  const [canFlip, setCanFlip] = useState(false);
  useEffect(() => {
    if (stage === 'fronts' || stage === 'backs' || stage === 'flipping') return;
    const delay = stage === 'title' ? 1400 : 2200;
    const timer = window.setTimeout(() => setStage(stage === 'title' ? 'suspense' : 'backs'), delay);
    return () => window.clearTimeout(timer);
  }, [stage]);
  useEffect(() => {
    if (stage !== 'backs') return;
    const timer = window.setTimeout(() => setCanFlip(true), 2600);
    return () => window.clearTimeout(timer);
  }, [stage]);
  useEffect(() => {
    if (stage !== 'flipping') return;
    const timer = window.setTimeout(() => setStage('fronts'), 850);
    return () => window.clearTimeout(timer);
  }, [stage]);
  useEffect(() => {
    if (stage === 'title') playSfx('round');
    if (stage === 'fronts' && view.winner === null && view.events.some((event) => event.includes('SSR'))) playSfx('rare');
    if (stage === 'fronts' && view.winner !== null) playSfx(view.events.some((event) => event.includes('回復')) ? 'heal' : view.winner === side ? 'win' : 'damage');
  }, [stage, view.events, view.winner, side]);
  const cards = view.reveal!;
  return <div className="online-presentation panel">
    {stage === 'title' ? <><p className="eyebrow">ROUND START</p><h2>ラウンド {view.round}</h2><p>お互いのカードが決まりました</p></> : stage === 'suspense' ? <><div className="round-intro__versus">VS</div><p>勝負の行方は…</p></> : <>
      <p className="eyebrow">ROUND {view.round} REVEAL</p>
      {stage === 'backs' && <p className="online-reveal-types" role="status">{typeLabels[cards[0].currentType ?? view.types[0][cards[0].index]]} <span>VS</span> {typeLabels[cards[1].currentType ?? view.types[1][cards[1].index]]}</p>}
      <div className="online-reveal-grid">{cards.map((pick, index) => <div key={index}><span>{names[index]}</span>
        <div className={`flip-card online-flip-card${stage === 'flipping' || stage === 'fronts' ? ' is-flipped' : ''}`}><div className="flip-card__inner">
          <div className="flip-card__face flip-card__face--back" aria-hidden={stage === 'fronts'}><Card frameId={pick.card.frameId} card={battleCardDefinition(pick.card.cardId, pick.card.trainLevel)} trainLevel={pick.card.trainLevel} side="back" backType={pick.currentType ?? view.types[index as 0 | 1][pick.index]} /></div>
          <div className="flip-card__face flip-card__face--front" aria-hidden={stage !== 'fronts'}><Card frameId={pick.card.frameId} card={battleCardDefinition(pick.card.cardId, pick.card.trainLevel)} trainLevel={pick.card.trainLevel} damage={view.revealDamage?.[index] ?? onlineCardDamage(pick)} /></div>
        </div></div>
        {stage === 'backs' && <strong className="reveal-entry__type">{typeLabels[pick.currentType ?? view.types[index as 0 | 1][pick.index]]}{view.winner === index ? ' · 勝ち' : view.winner === null ? ' · あいこ' : ' · 負け'}</strong>}
      </div>)}</div>
      <h2>{view.winner === null ? view.events.some((event) => event.includes('SSR')) ? 'あいこ · SSR発動！' : 'あいこ' : view.winner === side ? 'このラウンドは勝ち' : 'このラウンドは負け'}</h2>
      {stage === 'backs' ? <><p className="reveal-hint">種類と勝敗を見たら、カードをめくろう。</p><button className="button button--primary" disabled={!canFlip} onClick={() => { playSfx('flip'); setStage('flipping'); }}>{canFlip ? 'カードをめくる' : '勝敗を見てね…'}</button></> : stage === 'flipping' ? <p role="status">カードをめくっています…</p> : <><p>{view.events.join(' · ')}</p><button className="button button--primary" onClick={onClose}>{view.outcome !== null ? '結果を見る' : '次のラウンドへ'}</button></>}
    </>}
  </div>;
}

export function OnlinePage() {
  const session = savedSession();
  const guestBattle = isGuest(session);
  const [account, setAccount] = useState<BootstrapData | null>(null);
  const [db, setDb] = useState<Database | null>(null);
  const [uid, setUid] = useState('');
  const [roomId, setRoomId] = useState(roomFromHash);
  const [room, setRoom] = useState<OnlineRoom | null>(null);
  const [view, setView] = useState<OnlineView | null>(null);
  const [code, setCode] = useState('');
  const [selectedSlots, setSelectedSlots] = useState<DeckSlots>(() => toDeckSlots([]));
  const [deckType, setDeckType] = useState<CardType | 'all'>('all');
  const [entries, setEntries] = useState<OnlineEntry[] | null>(null);
  const [salt, setSalt] = useState('');
  const [joined, setJoined] = useState(false);
  const { markerRef: deckDockMarker, visible: deckDockVisible } = useScrolledPast(Boolean(view?.phase === 'deck' && room?.meta.guestUid && joined && !room.decks?.[uid]));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reward, setReward] = useState<Reward | null>(null);
  const [reportRetry, setReportRetry] = useState(0);
  const [elapsed, setElapsed] = useState(() => Date.now());
  const [localConnected, setLocalConnected] = useState(false);
  const [presentation, setPresentation] = useState<OnlineView | null>(null);
  const [seenRound, setSeenRound] = useState(0);
  const [targetSelections, setTargetSelections] = useState<number[]>([]);
  const [targetType, setTargetType] = useState<CardType>('rock');
  const actionKey = useRef(new Set<string>());
  const entered = useRef(false);
  const currentRoom = useRef(roomId);
  const phaseClock = useRef<PhaseClock>({ key: '', since: Date.now(), pausedAt: null });
  const rewardStatus = useRef('');
  const pointSoundPlayed = useRef(false);
  const rewardCacheApplied = useRef(false);
  const viewPhase = useRef('');
  const forfeitAttempt = useRef({ pending: false, retryAt: 0 });
  const settling = useRef(false);
  rewardStatus.current = reward?.status || '';
  viewPhase.current = view?.phase || '';
  const mySide: 0 | 1 = room?.meta.hostUid === uid ? 0 : 1;
  const opponentUid = room ? mySide === 0 ? room.meta.guestUid || '' : room.meta.hostUid : '';
  const opponent = room?.players?.[opponentUid];
  const opponentOffline = localConnected && opponentTimedOut(opponent?.lastSeen, elapsed);
  const opponentAway = opponent?.connected === false || Boolean(opponent?.lastSeen && elapsed - opponent.lastSeen >= 10_000);
  const onlineAvailable = Boolean(guestBattle || account?.online?.enabled || account?.profile.role === 'admin');
  const teacherTestMode = Boolean(account?.profile.role === 'admin' && !account.online?.enabled);

  const enterRoom = (id: string) => {
    if (currentRoom.current === id) return;
    currentRoom.current = id; setRoomId(id); setRoom(null); setView(null); setEntries(null); setSalt(''); setJoined(false); setBusy(false); setReward(null); setReportRetry(0); setPresentation(null); setSeenRound(0); entered.current = false; actionKey.current.clear(); pointSoundPlayed.current = false; rewardCacheApplied.current = false; forfeitAttempt.current = { pending: false, retryAt: 0 };
    window.history.replaceState(null, '', `#/online?room=${encodeURIComponent(id)}`);
  };

  useEffect(() => {
    if (!session || !firebaseConfigured) return;
    let active = true;
    const cached = readBootstrapCache(session);
    const profileRequest = !guestBattle && isBootstrapFresh(cached) ? Promise.resolve(cached!.data) : requestBootstrap(session).then((profile) => {
      writeBootstrapCache(session, profile, Date.now(), cached?.revision ?? 0);
      return readBootstrapCache(session)?.data ?? profile;
    });
    Promise.all([profileRequest, connectFirebase()]).then(([profile, connection]) => {
      if (!active) return;
      setAccount(profile); setDb(connection.db); setUid(connection.uid);
      setSelectedSlots(toDeckSlots(initialOnlineSelection(onlinePool(profile), profile.lastDeck)));
      if (!roomId) return;
      const saved = sessionStorage.getItem(`g-card-online:${roomId}`);
      if (saved) try { const parsed = JSON.parse(saved) as { entries: OnlineEntry[]; salt: string; mode: string }; if (parsed.mode === 'owned') { setEntries(parsed.entries); setSalt(parsed.salt); } } catch { /* 再接続時に入力し直す */ }
    }).catch((failure: Error) => { if (active) setError(failure.message); });
    return () => { active = false; disconnectFirebase(); };
  }, [session]);

  useEffect(() => {
    if (!db || !uid || !roomId) return;
    let active = true;
    let revision = 0;
    const unsubscribe = onValue(ref(db, roomPath(roomId)), (snapshot) => {
      if (!active) return;
      const currentRevision = ++revision;
      const next = snapshot.val() as OnlineRoom | null;
      if (!next) { if (!['complete', 'invalid'].includes(rewardStatus.current) && viewPhase.current !== 'forfeit') { setError('部屋が終了しました。'); setRoom(null); } return; }
      try { requireMatchingOnlineMode(next.meta.guestBattle, guestBattle); }
      catch (failure) { setError((failure as Error).message); return; }
      setRoom(next);
      void deriveView(next).then((derived) => { if (active && revision === currentRevision) setView(derived); }).catch(() => { if (active && revision === currentRevision) setError('対戦データを確認できません。'); });
    }, (failure) => {
      if (active && !['complete', 'invalid'].includes(rewardStatus.current) && viewPhase.current !== 'forfeit') {
        setError(`部屋に接続できません：${failure.message}`);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [db, uid, roomId]);

  useEffect(() => {
    if (!db || !uid || !room || !session || !account || joined || !room.meta.guestUid) return;
    if (room.meta.hostUid !== uid && room.meta.guestUid !== uid) { setError('この部屋には参加できません。'); return; }
    if (room.meta.deckMode !== 'owned') { setError('サンプルカードのオンライン対戦は終了しました。自分のカードで新しい部屋を作ってください。'); return; }
    if (entered.current) return;
    entered.current = true;
    void (async () => {
      try {
        const maxLife = account.profile.maxLife;
        requireMatchingOnlineMode(room.meta.guestBattle, guestBattle);
        if (room.meta.teacherTest && account.profile.role !== 'admin') throw new Error('この部屋は管理者のテスト用です。');
        if (!guestBattle && !room.meta.teacherTest) {
          const proof = { battleId: roomId, firebaseToken: await firebaseToken() };
          // Check the old timestamps before presence can erase a mutual disconnect.
          if (room.decks?.[room.meta.hostUid] && room.decks?.[room.meta.guestUid!]) {
            const result = await callApi<Reward>('onlineSettle', session, proof);
            if (['complete', 'invalid'].includes(result.status)) { setReward(result); setJoined(true); return; }
          }
          await callApi('onlineJoin', session, { ...proof, uid, deckMode: room.meta.deckMode });
        }
        await setPresence(db, roomId, uid, room.meta.teacherTest ? uid === room.meta.hostUid ? '先生A' : '先生B' : account.profile.nickname, maxLife);
        setSelectedSlots(toDeckSlots(initialOnlineSelection(onlinePool(account), account.lastDeck))); setJoined(true);
      } catch (failure) { entered.current = false; setError((failure as Error).message); }
    })();
  }, [db, uid, room, session, account, joined, roomId]);

  useEffect(() => {
    if (!db || !uid || !room || !roomId || !joined || !account) return;
    let active = true;
    let seenConnection = false;
    const unsubscribe = onValue(ref(db, '.info/connected'), (snapshot) => {
      const connected = snapshot.val() === true;
      if (!seenConnection) { seenConnection = true; setLocalConnected(connected); return; }
      if (!connected) { setLocalConnected(false); return; }
      const maxLife = account.profile.maxLife;
      const nickname = room.meta.teacherTest ? uid === room.meta.hostUid ? '先生A' : '先生B' : account.profile.nickname;
      void (async () => {
        const fresh = (await get(ref(db, roomPath(roomId)))).val() as OnlineRoom | null;
        if (!fresh) throw new Error('この対戦は終了しました。');
        const derived = await deriveView(fresh);
        const players = [fresh.meta.hostUid, fresh.meta.guestUid || ''].map((id) => fresh.players?.[id]);
        const timedOut = players.some((player) => opponentTimedOut(player?.lastSeen, Date.now()));
        if (!guestBattle && !room.meta.teacherTest && (timedOut || derived.outcome !== null || derived.phase === 'invalid')) {
          const result = await callApi<Reward>('onlineSettle', session, { battleId: roomId, firebaseToken: await firebaseToken() });
          if (['complete', 'invalid'].includes(result.status)) { if (active) setReward(result); return; }
        }
        if ((guestBattle || room.meta.teacherTest) && derived.outcome === null && players.every((player) => opponentTimedOut(player?.lastSeen, Date.now()))) {
          if (active) setReward({ status: 'invalid', reason: 'cancelled', result: '', awarded: 0, gPoint: account.profile.gPoint, onlineRewards: 0 });
          return;
        }
        if (['complete', 'invalid'].includes(rewardStatus.current)) return;
        await setPresence(db, roomId, uid, nickname, maxLife);
        if (active) setLocalConnected(true);
      })().catch((failure: Error) => {
        if (active) setError(`再接続できません：${failure.message}`);
      });
    });
    return () => { active = false; unsubscribe(); };
  }, [db, uid, roomId, joined, room?.meta.battleId, room?.meta.deckMode, room?.meta.hostUid, room?.meta.teacherTest, account]);

  useEffect(() => {
    if (!db || !uid || !roomId || !joined || !localConnected || ['forfeit', 'finished', 'invalid'].includes(view?.phase || '') || reward && ['complete', 'invalid'].includes(reward.status)) return;
    const timer = window.setInterval(() => {
      void heartbeat(db, roomId, uid).catch(() => {});
    }, HEARTBEAT_INTERVAL_MS);
    return () => window.clearInterval(timer);
  }, [db, uid, roomId, joined, localConnected, view?.phase, reward?.status]);

  const takeAction = (key: string, task: () => Promise<unknown>) => {
    if (actionKey.current.has(key)) return;
    actionKey.current.add(key);
    void task().catch((failure: Error) => { actionKey.current.delete(key); setError(failure.message); });
  };

  useEffect(() => {
    if (!session || !joined || reward && ['complete', 'invalid'].includes(reward.status) || !view || view.outcome === null && !['invalid', 'forfeit'].includes(view.phase) && !opponentOffline) return;
    const timer = window.setInterval(() => setReportRetry((count) => count + 1), 5000);
    return () => window.clearInterval(timer);
  }, [session, joined, reward?.status, view?.phase, view?.outcome, opponentOffline]);

  useEffect(() => {
    if (!db || !uid || !room || !view || !joined || !localConnected) return;
    if (reward && ['complete', 'invalid'].includes(reward.status)) return;
    if (!['finished', 'invalid', 'forfeit'].includes(view.phase) && (!entries || !salt)) return;
    const path = roomPath(roomId);
    const record = room.rounds?.[String(view.round)];
    if (view.phase === 'reveal' && record?.commit?.[uid] && !record.reveal?.[uid]) {
      const stored = sessionStorage.getItem(`g-card-pick:${roomId}:${view.round}`);
      if (stored) takeAction(`reveal-${view.round}`, async () => {
        const pick = JSON.parse(stored) as { index: number; salt: string };
        const card = view.known?.[mySide]?.[pick.index] ?? entries![pick.index];
        const secret = encryptProofs(roomId).find((item) => item.index === pick.index && item.round < view.round);
        const currentType = view.hidden?.[mySide]?.[pick.index] && secret ? secret.to : view.types[mySide][pick.index];
        await set(ref(db, `${path}/rounds/${view.round}/reveal/${uid}`), { ...pick, card: { cardId: card.cardId, trainLevel: card.trainLevel, ...(card.frameId ? { frameId: card.frameId } : {}) }, ...(room.meta.protocolVersion === 2 ? { currentType, combo: entries!.some((item) => item.cardId === 'C003') } : {}) });
      });
    }
    if (view.phase === 'swapReveal' && view.swapTargets && !record?.swapReveal?.[uid]) takeAction(`swap-${view.round}`, async () => {
      const index = view.swapTargets![mySide];
      const card = view.known?.[mySide]?.[index] ?? entries![index];
      await set(ref(db, `${path}/rounds/${view.round}/swapReveal/${uid}`), { cardId: card.cardId, trainLevel: card.trainLevel, ...(card.frameId ? { frameId: card.frameId } : {}) });
    });
    if (view.phase === 'intelReveal' && view.targetOwner === mySide && view.intelTarget !== undefined && !record?.intelReveal?.[uid]) takeAction(`intel-${view.round}`, async () => {
      const card = view.known?.[mySide]?.[view.intelTarget!] ?? entries![view.intelTarget!];
      await set(ref(db, `${path}/rounds/${view.round}/intelReveal/${uid}`), { cardId: card.cardId, trainLevel: card.trainLevel, ...(card.frameId ? { frameId: card.frameId } : {}) });
    });
    if (view.phase === 'verify' && !record?.stateHash?.[uid]) takeAction(`hash-${view.round}`, async () => {
      await set(ref(db, `${path}/rounds/${view.round}/stateHash/${uid}`), await stateDigest(view));
    });
    if (view.phase === 'final' && !room.final?.[uid]) takeAction('final', () => set(ref(db, `${path}/final/${uid}`), { entries, salt, ...(room.meta.protocolVersion === 2 ? { encryptProofs: encryptProofs(roomId) } : {}) }));
    if (['finished', 'invalid', 'forfeit'].includes(view.phase) && session && !reward && (guestBattle || room.meta.teacherTest)) takeAction('report', async () => {
      const result = view.phase === 'invalid' ? 'draw' : myResult(view, mySide);
      if (guestBattle || room.meta.teacherTest) {
        setReward({ status: view.phase === 'invalid' ? 'invalid' : 'complete', result, awarded: 0, gPoint: account?.profile.gPoint ?? 0, onlineRewards: 0 });
        return;
      }
    });
  }, [db, uid, room, view, entries, salt, joined, session, roomId, reward, mySide, account, reportRetry, localConnected]);

  useEffect(() => {
    if (!session || guestBattle || room?.meta.teacherTest || !joined || !localConnected || !view || settling.current || reward && ['complete', 'invalid'].includes(reward.status)) return;
    if (view.outcome === null && view.phase !== 'invalid' && view.phase !== 'forfeit' && !opponentOffline) return;
    settling.current = true;
    void (async () => {
      const response = await callApi<Reward>('onlineSettle', session, { battleId: roomId, firebaseToken: await firebaseToken() });
      if (currentRoom.current === roomId) { setReward(response); setError(''); }
    })().catch((failure: Error) => { if (currentRoom.current === roomId) setError(failure.message); }).finally(() => { settling.current = false; });
  }, [session, roomId, room?.meta.teacherTest, joined, localConnected, view?.phase, view?.outcome, reward?.status, reportRetry, opponentOffline]);

  useEffect(() => {
    if (!db || !uid || !roomId || !room?.meta.guestUid || !joined || !opponentUid || !opponentOffline || room.forfeit || !view || view.outcome !== null || view.phase === 'invalid' || reward && ['complete', 'invalid'].includes(reward.status)) return;
    const attempt = forfeitAttempt.current;
    if (attempt.pending || elapsed < attempt.retryAt) return;
    attempt.pending = true;
    void set(ref(db, `${roomPath(roomId)}/forfeit`), { winnerUid: uid, loserUid: opponentUid, at: serverTimestamp() })
      .catch(() => { attempt.retryAt = Date.now() + 3000; })
      .finally(() => { attempt.pending = false; });
  }, [db, uid, roomId, room, joined, opponentUid, opponentOffline, view, elapsed]);

  useEffect(() => {
    if (!session || guestBattle || !roomId || !reward || room?.meta.teacherTest || reward.status === 'complete' || reward.status === 'invalid') return;
    const timer = window.setInterval(() => { void callApi<Reward>('onlineResult', session, { battleId: roomId }).then(setReward).catch(() => {}); }, 3000);
    return () => window.clearInterval(timer);
  }, [session, roomId, reward?.status, room?.meta.teacherTest]);

  useEffect(() => {
    if (reward?.status === 'complete' && reward.awarded > 0 && !pointSoundPlayed.current) {
      pointSoundPlayed.current = true;
      playSfx('point');
    }
  }, [reward]);

  useEffect(() => {
    if (!session || guestBattle || !reward || rewardCacheApplied.current || !['complete', 'invalid'].includes(reward.status) || room?.meta.teacherTest) return;
    rewardCacheApplied.current = true;
    patchBootstrapCache(session, (current) => ({ ...current, profile: { ...current.profile, gPoint: reward.gPoint }, daily: { ...current.daily, onlineRewards: reward.onlineRewards } }), true);
  }, [session, reward, room?.meta.teacherTest]);

  useEffect(() => {
    if (!db || !room || !uid || !reward || !['complete', 'invalid'].includes(reward.status)) return;
    if (!room.receipts?.[uid]) takeAction('receipt', () => set(ref(db, `${roomPath(roomId)}/receipts/${uid}`), true));
    if (room.meta.hostUid === uid && room.meta.guestUid && room.receipts?.[uid] && room.receipts?.[room.meta.guestUid]) {
      takeAction('cleanup', async () => {
        if (room.meta.code) await remove(ref(db, `codes/${room.meta.code}`));
        await remove(ref(db, roomPath(roomId)));
      });
    }
  }, [db, room, uid, reward, roomId, view?.phase]);

  useEffect(() => { const timer = window.setInterval(() => setElapsed(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { if (view?.phase === 'forfeit') setPresentation(null); }, [view?.phase]);
  useEffect(() => { if (reward?.status === 'invalid' || reward?.reason === 'forfeit') setPresentation(null); }, [reward?.status, reward?.reason]);
  useEffect(() => {
    if (view?.phase === 'verify' && view.reveal && view.round > seenRound && !presentation) setPresentation(view);
  }, [view, seenRound, presentation]);

  const pool = useMemo(() => {
    if (!account) return [];
    return onlinePool(account).sort((a, b) => compareCards(getCard(a.cardId), getCard(b.cardId)));
  }, [account]);
  const canBuildDeck = !account?.needsNickname && initialOnlineSelection(pool).length === 4;
  const selectedValidSlots = validDeckSlots(selectedSlots, pool.map((item) => item.id));
  const selectedValid = selectedFromSlots(selectedValidSlots);
  const dockCards = selectedValidSlots.map((id) => {
    const item = pool.find((candidate) => candidate.id === id);
    return item ? battleCardDefinition(item.cardId, item.trainLevel) : null;
  });
  const selectedSsr = ssrCount(selectedValid.map((id) => pool.find((item) => item.id === id)!.cardId));
  const toggleSelectedCard = (id: string) => setSelectedSlots((slots) => {
    const valid = validDeckSlots(slots, pool.map((item) => item.id));
    const card = pool.find((item) => item.id === id);
    const selectedIds = selectedFromSlots(valid);
    const selectedHasSsr = ssrCount(selectedIds.map((selectedId) => pool.find((item) => item.id === selectedId)!.cardId)) >= 1;
    const canAdd = Boolean(card && (getCard(card.cardId).rarity !== 'SSR' || !selectedHasSsr));
    return toggleDeckSlot(valid, id, canAdd);
  });
  const maxLife = account?.profile.maxLife || 100;
  const playerName = (name: string) => guestBattle ? name + '（ゲスト）' : name;

  const startCode = async () => {
    if (!db || !uid || !account || busy || !canBuildDeck) return;
    setBusy(true); setError('');
    try { const created = await createCodeRoom(db, uid, teacherTestMode ? '先生A' : account.profile.nickname, maxLife, 'owned', teacherTestMode, guestBattle); enterRoom(created.roomId); setCode(created.code); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  const joinCode = async () => {
    if (!db || !uid || busy || !canBuildDeck) return;
    setBusy(true); setError('');
    try { enterRoom(await joinCodeRoom(db, uid, code.trim(), 'owned', guestBattle)); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  const submitDeck = async () => {
    if (!db || !uid || !room || selectedValid.length !== 4 || selectedSsr > 1 || !joined || !localConnected || busy) return;
    setBusy(true); setError('');
    try {
      const deck = selectedValid.map((id) => { const item = pool.find((candidate) => candidate.id === id)!; return { cardId: item.cardId, ownedId: id, trainLevel: item.trainLevel, ...(item.frameId ? { frameId: item.frameId } : {}) }; });
      let nextSalt = randomSalt();
      try {
        const pending = JSON.parse(sessionStorage.getItem(`g-card-online:${roomId}`) || 'null');
        if (pending?.mode === 'owned' && JSON.stringify(pending.entries) === JSON.stringify(deck)) nextSalt = pending.salt;
      } catch { /* A new attempt can still be registered. */ }
      sessionStorage.setItem(`g-card-online:${roomId}`, JSON.stringify({ entries: deck, salt: nextSalt, mode: 'owned' }));
      if (session && !guestBattle && !room.meta.teacherTest) await callApi('onlineDeck', session, { battleId: roomId, deck, salt: nextSalt, firebaseToken: await firebaseToken() });
      await set(ref(db, `${roomPath(roomId)}/decks/${uid}`), { ...(deck.some((item) => item.frameId) ? { frames: deck.map((item) => item.frameId || '') } : {}), types: deck.map((item) => getCard(item.cardId).type), ssr: deck.map((item) => getCard(item.cardId).rarity === 'SSR'), commit: await deckCommit(deck, nextSalt) });
      setEntries(deck); setSalt(nextSalt);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };

  const selectPick = async (index: number) => {
    if (!db || !room || !view || !entries || !localConnected || busy) return;
    if (view.required?.[mySide] !== null && view.required?.[mySide] !== undefined && index !== view.required[mySide]) return;
    playSfx('select');
    setBusy(true); setError('');
    try {
      const nextSalt = randomSalt();
      sessionStorage.setItem(`g-card-pick:${roomId}:${view.round}`, JSON.stringify({ index, salt: nextSalt }));
      await set(ref(db, `${roomPath(roomId)}/rounds/${view.round}/commit/${uid}`), await pickCommit(roomId, view.round, index, nextSalt));
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };

  const chooseTarget = async (selection = targetSelections, to = targetType) => {
    if (!db || !view || !localConnected || busy) return;
    playSfx('select');
    setBusy(true);
    try {
      if (room?.meta.protocolVersion !== 2) {
        await set(ref(db, `${roomPath(roomId)}/rounds/${view.round}/choices/${uid}`), selection[0]);
      } else {
        const requests = view.targetRequests ?? [];
        const encoded = [] as { index?: number; to?: CardType; commit?: string }[];
        for (let i = 0; i < requests.length; i++) {
          const request = requests[i];
          const index = selection[i];
          if (index === undefined || index < 0 && !request.optional) throw new Error('対象を選んでください');
          if (request.kind === 'encrypt') {
            const secretIndex = index < 0 ? -1 : index;
            const secretTo = index < 0 ? 'rock' : to;
            const previous = encryptProofs(roomId).find((item) => item.round === view.round);
            if (previous && (previous.index !== secretIndex || previous.to !== secretTo)) throw new Error('登録済みの暗号化は変更できません。同じ対象で再送してください。');
            const secretSalt = previous?.salt ?? randomSalt();
            const commit = await sha256(`${roomId}:${view.round}:${secretIndex}:${secretTo}:${secretSalt}`);
            const proofs = [...encryptProofs(roomId).filter((item) => item.round !== view.round), { round: view.round, index: secretIndex, to: secretTo, salt: secretSalt }];
            sessionStorage.setItem(encryptKey(roomId), JSON.stringify(proofs));
            if (session && !guestBattle && !room?.meta.teacherTest) await callApi('onlineDeck', session, { battleId: roomId, encryptProofs: proofs, firebaseToken: await firebaseToken() });
            encoded.push({ commit });
          } else encoded.push({ index, ...(['own'].includes(request.kind) ? { to } : {}) });
        }
        await set(ref(db, `${roomPath(roomId)}/rounds/${view.round}/choices/${uid}`), JSON.stringify(encoded));
      }
      setTargetSelections([]);
    }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };

  useEffect(() => {
    if (!room || !view || !joined || !entries && view.phase !== 'deck' || presentation || reward && ['complete', 'invalid'].includes(reward.status)) return;
    const key = `${roomId}:${view.round}:${view.phase}`;
    const seconds = phaseSeconds(phaseClock.current, key, elapsed, !localConnected || opponentAway);
    if (!localConnected || opponentAway) return;
    if (view.phase === 'deck' && !room.decks?.[uid] && seconds >= 90) {
      if (selectedValid.length === 4 && selectedSsr <= 1) takeAction('deck-timeout', submitDeck);
      else if (pool.length >= 4) {
        const automatic = pool.reduce<string[]>((ids, item) => {
          if (ids.length >= 4 || getCard(item.cardId).rarity === 'SSR' && ssrCount(ids.map((id) => pool.find((candidate) => candidate.id === id)!.cardId)) >= 1) return ids;
          return [...ids, item.id];
        }, []);
        if (automatic.length === 4) setSelectedSlots(toDeckSlots(automatic));
      }
    }
    if (view.phase === 'select' && !room.rounds?.[String(view.round)]?.commit?.[uid] && seconds >= 30) {
      const remaining = [0, 1, 2, 3].filter((index) => !view.used[mySide].includes(index));
      if (remaining.length) takeAction(`pick-timeout-${view.round}`, () => selectPick(view.required?.[mySide] ?? remaining[(room.meta.seed + view.round + mySide) % remaining.length]));
    }
    if (view.phase === 'target' && view.targetOwner === mySide && seconds >= 20) {
      const requests = view.targetRequests;
      const automatic = requests?.map((request) => request.options[(room.meta.seed + view.round) % request.options.length]) ??
        [([0, 1, 2, 3].filter((index) => !view.used[mySide === 0 ? 1 : 0].includes(index)))[0]];
      if (automatic.length && automatic.every((index) => index !== undefined)) takeAction(`target-timeout-${view.round}`, () => chooseTarget(automatic));
    }
  }, [elapsed, view, room, joined, entries, roomId, uid, selectedValid, pool, mySide, presentation, localConnected, opponentAway]);

  const leave = () => {
    if (db && uid && roomId && room?.players?.[uid]) void set(ref(db, `${roomPath(roomId)}/players/${uid}/connected`), false).catch(() => {});
    currentRoom.current = ''; setRoomId(''); setRoom(null); setView(null); setReward(null); setReportRetry(0); setJoined(false); setPresentation(null); setSeenRound(0); entered.current = false; forfeitAttempt.current = { pending: false, retryAt: 0 };
    window.history.replaceState(null, '', '#/online');
  };

  if (presentation) return <main className="app-shell online-shell app-shell--battle" style={battleBackgroundStyle}><header className="app-header"><BrandIdentity /><strong>オンライン対戦</strong><SoundToggle /></header><section className="online-panel">{room?.meta.teacherTest && <p role="status">管理者テスト対戦 · Gポイントは増減しません</p>}<RoundPresentation key={presentation.round} view={presentation} side={mySide} names={[playerName(room?.players?.[room.meta.hostUid]?.nickname || 'プレイヤー1'), playerName(room?.players?.[room.meta.guestUid || '']?.nickname || 'プレイヤー2')]} onClose={() => { setSeenRound(presentation.round); setPresentation(null); }} /></section></main>;
  return <main className={`app-shell online-shell${roomId ? ' app-shell--battle' : ''}`} style={roomId ? battleBackgroundStyle : undefined}><header className="app-header"><BrandIdentity /><strong>オンライン対戦</strong><div className="online-header-actions"><SoundToggle />{!guestBattle && <a href="#/ranking" className="text-link">ランキング</a>}</div></header>
    <section className="panel online-panel"><p className="eyebrow">ONLINE BATTLE</p><h1>友達とカードで対戦</h1>{guestBattle && <p role="status">ゲスト同士の対戦です。自分の所持カード・筋トレ値・最大ライフを使います。ランキングとG報酬は対象外です。</p>}
      {teacherTestMode && !roomId && <p role="status">管理者テストモードです。同じ学校アカウントを別端末でも開いて対戦できます。Gポイントは増減しません。</p>}
      {account?.profile.role === 'admin' && account.online?.enabled && !roomId && <p role="alert">オンライン対戦を生徒に公開中です。同じ学校アカウントで試す場合は、管理者設定の「オンライン対戦を受付」を0にして再読み込みしてください。</p>}
      {room?.meta.teacherTest && <p role="status">管理者テスト対戦 · Gポイントは増減しません</p>}
      {room && !room.meta.teacherTest && account?.profile.role === 'admin' && <p role="status">通常対戦の部屋です。同じ学校アカウント同士では参加できません。</p>}
      {room && joined && !localConnected && view?.outcome === null && <p role="status">通信が切れています。再接続を待っています。制限時間は一時停止中です。</p>}
      {room && joined && localConnected && opponentAway && !opponentOffline && view?.outcome === null && <p role="status">相手との通信を確認中です。制限時間は一時停止中です。</p>}
      {!session ? <p>ホームで学校アカウントかゲストでログインしてください。<a href="#/home">ホームへ戻る</a></p> : !firebaseConfigured ? <p>先生によるFirebaseの接続設定を待っています。</p> : !account || !db ? <LoadingState text="対戦に接続中" cardTips /> : !onlineAvailable ? <p>オンライン対戦は先生が公開すると使えます。</p> : !roomId ? <><p>所持しているカードから4枚を選び、友達と対戦します。最大ライフ {maxLife}</p>{account.needsNickname && <p role="alert">ホームでゲストのニックネームを決めてください。</p>}{!canBuildDeck && <p role="alert">オンライン対戦には自分のカードが4枚必要です。SSRは1枚まで使えます。カード購入でそろえてください。</p>}<div className="button-row"><button className="button button--primary" disabled={busy || !canBuildDeck} onClick={() => { void startCode(); }}>部屋を作る</button></div><label>友達の4桁コード<input inputMode="numeric" maxLength={4} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} /></label><button className="button button--ghost" disabled={busy || !canBuildDeck || code.length !== 4} onClick={() => { void joinCode(); }}>コードで参加</button></> : !room ? <>{error ? <button type="button" className="button button--ghost" onClick={leave}>対戦から戻る</button> : <LoadingState text="部屋を読み込み中" />}</> : room.meta.deckMode !== 'owned' ? <><p role="alert">サンプルカードのオンライン対戦は終了しました。自分のカードで新しい部屋を作ってください。</p><div className="button-row"><button className="button button--ghost" onClick={leave}>対戦から戻る</button></div></> : <><p>自分のカード{room.meta.code ? ` · ルームコード ${room.meta.code}` : ''}</p><p>{playerName(room.players?.[room.meta.hostUid]?.nickname || 'プレイヤー1')} VS {room.meta.guestUid ? playerName(room.players?.[room.meta.guestUid]?.nickname || '相手') : '相手を待っています…'}</p>
        {!room.meta.guestUid ? <LoadingState text="相手を待っています。コードを友達に伝えてください" /> : !joined ? <LoadingState text="対戦相手の参加を確認中" /> : reward?.status === 'invalid' ? <div role="status"><h2>{reward.reason === 'cancelled' ? '対戦を中断しました' : '無効試合'}</h2><p>{reward.reason === 'cancelled' ? '両者の中断、または対戦の準備中のため、勝利数とGは変わりません。' : '対戦データを確認できなかったため、勝利数とGは変わりません。'}</p></div> : reward?.status === 'complete' && !guestBattle && !room.meta.teacherTest ? <div role="status"><h2>{reward.result === 'draw' ? '引き分け' : reward.reason === 'forfeit' ? reward.result === 'win' ? '不戦勝' : '不戦敗' : reward.result === 'win' ? '勝利！' : '敗北'}</h2><p>{reward.reason === 'forfeit' ? '30秒以上の切断で対戦が終了しました。勝敗を記録しました。G報酬はありません。' : `結果を記録しました · 報酬 +${reward.awarded}G · 所持 ${reward.gPoint}G`}</p></div> : view?.phase === 'forfeit' ? <div role="status"><h2>{myResult(view, mySide) === 'win' ? '不戦勝' : '不戦敗'}</h2><p>30秒以上の切断で対戦は終了しました。Gポイントは付与されません。</p>{!guestBattle && !room.meta.teacherTest && <LoadingState text="勝敗を記録中" />}</div> : opponentOffline && view?.outcome === null && view?.phase !== 'invalid' ? <div role="status"><h2>相手の接続が切れました</h2><p>30秒以上戻らなかったため、勝敗を確定しています…</p></div> : view?.phase === 'deck' ? <>
          <h2>カードを4枚選ぶ</h2><SsrGuide compact />
          <p>制限時間90秒。相手には種類とSSRかどうかが見え、カード名はラウンドまで隠れます。SSRは1枚までです。</p>
          {room.decks?.[uid] ? <LoadingState text="相手の準備を待っています" /> : <>
            <div className="battle-deck-actions">
              <button className="button button--primary" disabled={busy || selectedValid.length !== 4 || selectedSsr > 1} onClick={() => { void submitDeck(); }}>{busy ? 'デッキを送信中…' : '対戦を始める'}</button>
              <span role="status">選択中 {selectedValid.length} / 4 枚{pool.length === 4 ? ' · 4枚を使って対戦できます' : ''}</span>
            </div>
            <h3 className="battle-deck-subtitle">選択中の4枚</h3>
            <div className="battle-deck-slots" aria-label="選択中の4枚">
              {selectedValidSlots.map((id, index) => {
                const item = pool.find((candidate) => candidate.id === id);
                const card = item ? battleCardDefinition(item.cardId, item.trainLevel) : null;
                return <div className={`battle-deck-slot${card?.rarity === 'SSR' ? ' deck-card--ssr' : ''}${!card ? ' battle-deck-slot--empty' : ''}`} key={index}>
                  <small>{index + 1}枚目</small>
                  {card && item ? <><Card frameId={item.frameId} card={card} width={100} /><strong>{card.name}</strong><span>{card.rarity} · {typeLabels[card.type]}</span><button type="button" aria-label={`${card.name}を外す`} onClick={() => toggleSelectedCard(item.id)}>外す</button></> : <span className="battle-deck-slot__empty">空き</span>}
                </div>;
              })}
            </div>
            <div ref={deckDockMarker} className="battle-deck-dock-marker" aria-hidden="true" />
            <BattleDeckDock visible={deckDockVisible} cards={dockCards} frameIds={selectedValidSlots.map((id) => pool.find((item) => item.id === id)?.frameId)} busy={busy} busyText="デッキを送信中…" disabled={busy || selectedValid.length !== 4 || selectedSsr > 1} onStart={() => { void submitDeck(); }} onRemove={(index) => { const id = selectedValidSlots[index]; if (id) toggleSelectedCard(id); }} />
            <h3 className="battle-deck-subtitle">カードを探す</h3>
            <div className="deck-type-tabs" role="group" aria-label="カードの種類">
              {(['all', 'rock', 'scissors', 'paper'] as const).map((type) => <button type="button" key={type} aria-pressed={deckType === type} onClick={() => setDeckType(type)}>{type === 'all' ? 'すべて' : typeLabels[type]}</button>)}
            </div>
            <div className="online-deck-grid">{pool.filter((item) => !selectedValid.includes(item.id) && (deckType === 'all' || getCard(item.cardId).type === deckType)).map((item) => {
              const card = battleCardDefinition(item.cardId, item.trainLevel);
              return <button key={item.id} disabled={selectedValid.length >= 4 || card.rarity === 'SSR' && selectedSsr >= 1} onClick={() => toggleSelectedCard(item.id)}><Card frameId={item.frameId} card={card} width={110} /><strong>{card.name}</strong><small>{card.rarity} · {typeLabels[card.type]}</small></button>;
            })}</div>
          </>}
        </> : !view ? <LoadingState text="対戦を読み込み中" /> : view.phase === 'invalid' ? <div role="alert"><h2>無効試合</h2><p>{view.error}</p></div> : view.phase === 'finished' ? <><h2>{reward?.status === 'invalid' ? '無効試合' : myResult(view, mySide) === 'win' ? reward?.status === 'complete' || guestBattle || room.meta.teacherTest ? '勝利！' : '勝利・記録確認中' : myResult(view, mySide) === 'draw' ? '引き分け' : '敗北'}</h2><p>ライフ {view.life[mySide]} 対 {view.life[mySide === 0 ? 1 : 0]}</p><p role="status">{guestBattle ? 'ゲスト対戦が終了しました。ランキングとG報酬は対象外です。' : room.meta.teacherTest ? '管理者テスト対戦のためGポイントは増減しません。' : reward?.status === 'complete' ? `結果を記録しました · 報酬 +${reward.awarded}G · 所持 ${reward.gPoint}G` : reward?.status === 'invalid' ? '対戦結果を確認できなかったため、勝利数と報酬は記録されません。' : 'サーバーで勝敗を確認し、勝利数と報酬を記録しています。'}</p></> : <OnlineBattleBoard view={view} side={mySide} entries={entries} opponentName={playerName(opponent?.nickname || '相手')} busy={busy} waiting={view.phase === 'select' && Boolean(room.rounds?.[String(view.round)]?.commit?.[uid])} onPick={(index) => { void selectPick(index); }}>
          {view.phase === 'reveal' ? <p role="status">お互いのカードを公開中…</p>
            : view.phase === 'target' && view.targetOwner === mySide && room.meta.protocolVersion === 2 ? <TargetPicker view={view} side={mySide} selected={targetSelections} onSelect={setTargetSelections} type={targetType} onType={setTargetType} onSubmit={() => { void chooseTarget(); }} busy={busy} />
            : view.phase === 'target' && view.targetOwner === mySide ? <><p>相手の残りカードを1枚選んでください（20秒）。</p><div className="online-targets">{view.types[mySide === 0 ? 1 : 0].map((_, index) => view.used[mySide === 0 ? 1 : 0].includes(index) ? null : <button key={index} onClick={() => { void chooseTarget([index]); }}>{typeLabels[view.types[mySide === 0 ? 1 : 0][index]]} · {index + 1}番</button>)}<button onClick={() => { void chooseTarget([-1]); }}>変更しない</button></div></>
            : view.phase === 'target' ? <p role="status">相手が対象を選んでいます…</p>
            : view.phase === 'swapReveal' || view.phase === 'intelReveal' ? <p role="status">カードの情報を確認しています…</p>
            : view.phase === 'verify' && view.reveal ? <p role="status">次のラウンドを同期中…</p>
            : <p role="status">デッキの最終確認中…</p>}
        </OnlineBattleBoard>}
        <div className="button-row"><button className="button button--ghost" onClick={leave}>対戦から戻る</button></div></>}
      {busy && <p className="online-action-working" role="status"><span aria-hidden="true" />対戦操作を送信中…</p>}
      {error && <p role="alert" className="portal-error">{error}</p>}
    </section><footer className="app-footer">Gカード · オンライン対戦</footer></main>;
}
