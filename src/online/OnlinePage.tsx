import { DeckPresetPicker } from '../portal/DeckPresetPicker';
import { currentDeckPresets } from '../portal/collection';
import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { get, onValue, ref, remove, serverTimestamp, set, type Database } from 'firebase/database';
import { Card } from '../components/Card';
import { BattleDeckDock } from '../components/BattleDeckDock';
import { BattleCardStats } from '../components/BattleCardStats';
import { cardSelectionStats } from '../game/cardSelectionStats';
import { useScrolledPast } from '../components/useScrolledPast';
import { BrandIdentity } from '../components/BrandIdentity';
import { OnlineBattleBoard } from './OnlineBattleBoard';
import { OnlineEffectPicker } from './OnlineEffectPicker';
import { LoadingState } from '../components/LoadingState';
import { SsrGuide } from '../components/SsrGuide';
import { SoundToggle } from '../components/SoundToggle';
import { playSfx } from '../audio/sfx';
import { battleCardDefinition, availableCards, getCard, ssrCount, type CardType, typeLabels } from '../data/cards';
import { selectedFromSlots, toDeckSlots, toggleDeckSlot, validDeckSlots, type DeckSlots } from '../data/deckSlots';
import { callApi, isGuest, savedSession, type BootstrapData } from '../portal/api';
import { isBootstrapFresh, patchBootstrapCache, readBootstrapCache, requestBootstrap, writeBootstrapCache } from '../portal/bootstrapCache';
import { compareCards } from '../data/cardOrder';
import { claimGuestSeat, connectFirebase, createCodeRoom, createGuestInviteRoom, disconnectFirebase, firebaseConfigured, firebaseToken, heartbeat, joinCodeRoom, roomPath, setPresence } from './firebase';
import { HEARTBEAT_INTERVAL_MS, opponentTimedOut, phaseSeconds, type PhaseClock } from './presence';
import { deckCommit, deriveView, myResult, pickCommit, randomSalt, sha256, stateDigest, type OnlineEntry, type OnlineRoom, type OnlineView } from './protocol';
import { initialOnlineSelection, type OnlinePoolItem } from './selection';
import { requireRoomAccount } from './accountMode';
import { guestInviteHash, pendingGuestInviteKey, readGuestInvite } from './guestInvite';
import { createViewCache } from './viewCache';
import { RoundPresentation } from './RoundPresentation';
import { canChooseEffect, presentationStep, resolvedRound } from './presentation';
import { BattleHistory } from '../components/BattleHistory';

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


export function OnlinePage() {
  const session = savedSession();
  const guestBattle = isGuest(session);
  const [account, setAccount] = useState<BootstrapData | null>(null);
  const [db, setDb] = useState<Database | null>(null);
  const [uid, setUid] = useState('');
  const [roomId, setRoomId] = useState(roomFromHash);
  const [invite, setInvite] = useState(() => readGuestInvite(location.hash));
  const [inviteLink, setInviteLink] = useState(() => {
    try { return sessionStorage.getItem(`g-card-invite-link:${roomFromHash()}`) || ''; } catch { return ''; }
  });
  const [inviteCopied, setInviteCopied] = useState(false);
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
  const [openedRound, setOpenedRound] = useState(0);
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
  const unranked = Boolean(guestBattle || room?.meta.teacherTest || room?.meta.guestInvite);
  const onlineAvailable = Boolean(guestBattle || account?.online?.enabled || account?.profile.role === 'admin');
  const teacherTestMode = Boolean(account?.profile.role === 'admin' && !account.online?.enabled);

  const enterRoom = (id: string) => {
    setInvite(null);
    if (currentRoom.current === id) return;
    currentRoom.current = id; setRoomId(id); setRoom(null); setView(null); setEntries(null); setSalt(''); setJoined(false); setBusy(false); setReward(null); setReportRetry(0); setPresentation(null); setSeenRound(0); setOpenedRound(0); entered.current = false; actionKey.current.clear(); pointSoundPlayed.current = false; rewardCacheApplied.current = false; forfeitAttempt.current = { pending: false, retryAt: 0 };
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
    const deriveRoomView = createViewCache();
    const unsubscribe = onValue(ref(db, roomPath(roomId)), (snapshot) => {
      if (!active) return;
      const currentRevision = ++revision;
      const next = snapshot.val() as OnlineRoom | null;
      if (!next) { if (!['complete', 'invalid'].includes(rewardStatus.current) && viewPhase.current !== 'forfeit') { setError('部屋が終了しました。'); setRoom(null); } return; }
      try { requireRoomAccount(next.meta, uid, guestBattle, account?.profile.role === 'admin'); }
      catch (failure) { setError((failure as Error).message); return; }
      setRoom(next);
      void deriveRoomView(next).then((derived) => { if (active && revision === currentRevision) setView(derived); }).catch(() => { if (active && revision === currentRevision) setError('対戦データを確認できません。'); });
    }, (failure) => {
      if (active && !['complete', 'invalid'].includes(rewardStatus.current) && viewPhase.current !== 'forfeit') {
        setError(`部屋に接続できません：${failure.message}`);
      }
    });
    return () => { active = false; unsubscribe(); };
  }, [db, uid, roomId, guestBattle, account?.profile.role]);

  useEffect(() => {
    if (!db || !uid || !room || !session || !account || joined || !room.meta.guestUid) return;
    if (room.meta.hostUid !== uid && room.meta.guestUid !== uid) { setError('この部屋には参加できません。'); return; }
    if (room.meta.deckMode !== 'owned') { setError('サンプルカードのオンライン対戦は終了しました。自分のカードで新しい部屋を作ってください。'); return; }
    if (entered.current) return;
    entered.current = true;
    void (async () => {
      try {
        const maxLife = account.profile.maxLife;
        requireRoomAccount(room.meta, uid, guestBattle, account.profile.role === 'admin');
        if (room.meta.teacherTest && account.profile.role !== 'admin') throw new Error('この部屋は管理者のテスト用です。');
        if (!unranked) {
          const proof = { battleId: roomId, firebaseToken: await firebaseToken() };
          // Check the old timestamps before presence can erase a mutual disconnect.
          if (room.decks?.[room.meta.hostUid] && room.decks?.[room.meta.guestUid!]) {
            const result = await callApi<Reward>('onlineSettle', session, proof);
            if (['complete', 'invalid'].includes(result.status)) { setReward(result); setJoined(true); return; }
          }
          await callApi('onlineJoin', session, { ...proof, uid, deckMode: room.meta.deckMode });
        }
        await setPresence(db, roomId, uid, room.meta.teacherTest ? uid === room.meta.hostUid ? '先生A' : '先生B' : account.profile.nickname.slice(0, 8), maxLife);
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
      const nickname = room.meta.teacherTest ? uid === room.meta.hostUid ? '先生A' : '先生B' : account.profile.nickname.slice(0, 8);
      void (async () => {
        const fresh = (await get(ref(db, roomPath(roomId)))).val() as OnlineRoom | null;
        if (!fresh) throw new Error('この対戦は終了しました。');
        const derived = await deriveView(fresh);
        const players = [fresh.meta.hostUid, fresh.meta.guestUid || ''].map((id) => fresh.players?.[id]);
        const timedOut = players.some((player) => opponentTimedOut(player?.lastSeen, Date.now()));
        if (!unranked && (timedOut || derived.outcome !== null || derived.phase === 'invalid')) {
          const result = await callApi<Reward>('onlineSettle', session, { battleId: roomId, firebaseToken: await firebaseToken() });
          if (['complete', 'invalid'].includes(result.status)) { if (active) setReward(result); return; }
        }
        if (unranked && derived.outcome === null && players.every((player) => opponentTimedOut(player?.lastSeen, Date.now()))) {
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
  }, [db, uid, roomId, joined, room?.meta.battleId, room?.meta.deckMode, room?.meta.hostUid, unranked, account]);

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
    if (view.phase === 'verify' && seenRound >= view.round && !record?.stateHash?.[uid]) takeAction(`hash-${view.round}`, async () => {
      await set(ref(db, `${path}/rounds/${view.round}/stateHash/${uid}`), await stateDigest(view));
    });
    if (view.phase === 'final' && !room.final?.[uid]) takeAction('final', () => set(ref(db, `${path}/final/${uid}`), { entries, salt, ...(room.meta.protocolVersion === 2 ? { encryptProofs: encryptProofs(roomId) } : {}) }));
    if (['finished', 'invalid', 'forfeit'].includes(view.phase) && session && !reward && unranked) takeAction('report', async () => {
      const result = view.phase === 'invalid' ? 'draw' : myResult(view, mySide);
      setReward({ status: view.phase === 'invalid' ? 'invalid' : 'complete', result, awarded: 0, gPoint: account?.profile.gPoint ?? 0, onlineRewards: 0 });
    });
  }, [db, uid, room, view, entries, salt, joined, session, roomId, reward, mySide, account, reportRetry, localConnected, seenRound]);

  useEffect(() => {
    if (!session || unranked || !joined || !localConnected || !view || settling.current || reward && ['complete', 'invalid'].includes(reward.status)) return;
    if (view.outcome === null && view.phase !== 'invalid' && view.phase !== 'forfeit' && !opponentOffline) return;
    settling.current = true;
    void (async () => {
      const response = await callApi<Reward>('onlineSettle', session, { battleId: roomId, firebaseToken: await firebaseToken() });
      if (currentRoom.current === roomId) { setReward(response); setError(''); }
    })().catch((failure: Error) => { if (currentRoom.current === roomId) setError(failure.message); }).finally(() => { settling.current = false; });
  }, [session, roomId, unranked, joined, localConnected, view?.phase, view?.outcome, reward?.status, reportRetry, opponentOffline]);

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
    if (reward?.status === 'complete' && reward.awarded > 0 && !pointSoundPlayed.current) {
      pointSoundPlayed.current = true;
      playSfx('point');
    }
  }, [reward]);

  useEffect(() => {
    if (!session || unranked || !reward || rewardCacheApplied.current || !['complete', 'invalid'].includes(reward.status)) return;
    rewardCacheApplied.current = true;
    patchBootstrapCache(session, (current) => ({ ...current, profile: { ...current.profile, gPoint: reward.gPoint }, daily: { ...current.daily, onlineRewards: reward.onlineRewards } }), true);
  }, [session, reward, unranked]);

  useEffect(() => {
    if (!db || !room || !uid || !reward || !['complete', 'invalid'].includes(reward.status)) return;
    if (!room.receipts?.[uid]) takeAction('receipt', () => set(ref(db, `${roomPath(roomId)}/receipts/${uid}`), true));
    if (room.meta.hostUid === uid && room.meta.guestUid && room.receipts?.[uid] && room.receipts?.[room.meta.guestUid]) {
      takeAction('cleanup', async () => {
        if (room.meta.code && !room.meta.guestInvite) await remove(ref(db, `codes/${room.meta.code}`));
        await remove(ref(db, roomPath(roomId)));
      });
    }
  }, [db, room, uid, reward, roomId, view?.phase]);

  useEffect(() => { const timer = window.setInterval(() => setElapsed(Date.now()), 1000); return () => window.clearInterval(timer); }, []);
  useEffect(() => { if (view?.phase === 'forfeit') setPresentation(null); }, [view?.phase]);
  useEffect(() => { if (reward?.status === 'invalid' || reward?.reason === 'forfeit') setPresentation(null); }, [reward?.status, reward?.reason]);
  useEffect(() => {
    if (reward?.status !== 'invalid' && reward?.reason !== 'forfeit' && presentationStep(view, openedRound, seenRound) && !presentation) setPresentation(view);
  }, [view, openedRound, seenRound, presentation, reward?.status, reward?.reason]);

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
  const playerName = (name: string, side: 0 | 1) => room?.meta.guestBattle || room?.meta.guestInvite && side === 1 ? name + '（ゲスト）' : name;

  const startCode = async () => {
    if (!db || !uid || !account || busy || !canBuildDeck) return;
    setBusy(true); setError('');
    try { const created = await createCodeRoom(db, uid, teacherTestMode ? '先生A' : account.profile.nickname, maxLife, 'owned', teacherTestMode, guestBattle); enterRoom(created.roomId); setCode(created.code); }
    catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  const startGuestInvite = async () => {
    if (!db || !uid || !session || account?.profile.role !== 'admin' || busy || !canBuildDeck) return;
    setBusy(true); setError(''); setInviteCopied(false);
    try {
      const id = await createGuestInviteRoom(db, uid, account.profile.nickname.slice(0, 8), maxLife);
      const { proof } = await callApi<{ proof: string }>('createGuestInvite', session, { battleId: id, firebaseToken: await firebaseToken() });
      const link = new URL(guestInviteHash(id, proof), location.href).href;
      try { sessionStorage.setItem(`g-card-invite-link:${id}`, link); } catch { /* React can still show the link. */ }
      setInviteLink(link);
      enterRoom(id);
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  const joinGuestInvite = async () => {
    if (!invite || !db || !uid || !guestBattle || busy || !canBuildDeck) return;
    setBusy(true); setError('');
    try {
      await callApi('verifyGuestInvite', null, { battleId: invite.roomId, proof: invite.proof });
      enterRoom(await claimGuestSeat(db, uid, invite.roomId));
    } catch (failure) { setError((failure as Error).message); }
    finally { setBusy(false); }
  };
  const continueAsGuest = () => {
    if (!invite) return;
    try { sessionStorage.setItem(pendingGuestInviteKey, guestInviteHash(invite.roomId, invite.proof)); }
    catch { setError('ログイン後、この招待リンクをもう一度開いてください。'); return; }
    location.hash = '#/home';
  };
  const copyInvite = async () => {
    try { await navigator.clipboard.writeText(inviteLink); setInviteCopied(true); }
    catch { setError('招待リンクの欄を選択してコピーしてください。'); }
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
      if (session && !unranked) await callApi('onlineDeck', session, { battleId: roomId, deck, salt: nextSalt, firebaseToken: await firebaseToken() });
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
    if (!db || !view || !localConnected || busy || presentation || !canChooseEffect(view, openedRound) || view.targetOwner !== mySide) return;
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
            if (session && !unranked) await callApi('onlineDeck', session, { battleId: roomId, encryptProofs: proofs, firebaseToken: await firebaseToken() });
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
    if (!room || !view || !joined || !entries && view.phase !== 'deck' || reward && ['complete', 'invalid'].includes(reward.status)) return;
    const key = `${roomId}:${view.round}:${view.phase}:${view.targetOwner ?? ''}`;
    const paused = Boolean(presentation || presentationStep(view, openedRound, seenRound));
    const seconds = phaseSeconds(phaseClock.current, key, elapsed, paused || !localConnected || opponentAway);
    if (paused) return;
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
  }, [elapsed, view, room, joined, entries, roomId, uid, selectedValid, pool, mySide, presentation, openedRound, seenRound, localConnected, opponentAway]);

  const leave = () => {
    setInvite(null); setInviteLink(''); setInviteCopied(false);
    if (db && uid && roomId && room?.players?.[uid]) void set(ref(db, `${roomPath(roomId)}/players/${uid}/connected`), false).catch(() => {});
    currentRoom.current = ''; setRoomId(''); setRoom(null); setView(null); setReward(null); setReportRetry(0); setJoined(false); setPresentation(null); setSeenRound(0); setOpenedRound(0); entered.current = false; forfeitAttempt.current = { pending: false, retryAt: 0 };
    window.history.replaceState(null, '', '#/online');
  };

  if (!presentation && reward?.status !== 'invalid' && reward?.reason !== 'forfeit' && presentationStep(view, openedRound, seenRound)) return <main className="app-shell"><LoadingState text="カードをオープンする準備中" /></main>;
  if (presentation) return <main className="app-shell online-shell app-shell--battle" style={battleBackgroundStyle}><header className="app-header"><BrandIdentity /><strong>オンライン対戦</strong><SoundToggle /></header><section className="online-panel">{room?.meta.teacherTest && <p role="status">管理者テスト対戦 · Gポイントは増減しません</p>}<RoundPresentation key={`${presentation.round}:${openedRound >= presentation.round ? 'result' : 'open'}`} mode={openedRound >= presentation.round ? 'result' : 'open'} view={presentation} side={mySide} names={[playerName(room?.players?.[room.meta.hostUid]?.nickname || 'プレイヤー1', 0), playerName(room?.players?.[room.meta.guestUid || '']?.nickname || 'プレイヤー2', 1)]} onClose={() => { setOpenedRound(presentation.round); if (resolvedRound(presentation)) setSeenRound(presentation.round); setPresentation(null); }} /></section></main>;
  return <main className={`app-shell online-shell${roomId ? ' app-shell--battle' : ''}`} style={roomId ? battleBackgroundStyle : undefined}><header className="app-header"><BrandIdentity /><strong>オンライン対戦</strong><div className="online-header-actions"><SoundToggle />{!guestBattle && <a href="#/ranking" className="text-link">ランキング</a>}</div></header>
    <section className="panel online-panel"><p className="eyebrow">ONLINE BATTLE</p><h1>友達とカードで対戦</h1>{guestBattle && !invite && !room?.meta.guestInvite && <p role="status">ゲスト同士の対戦です。自分の所持カード・筋トレ値・最大ライフを使います。ランキングとG報酬は対象外です。</p>}
      {teacherTestMode && !roomId && <p role="status">管理者テストモードです。同じ学校アカウントを別端末でも開いて対戦できます。Gポイントは増減しません。</p>}
      {account?.profile.role === 'admin' && account.online?.enabled && !roomId && <p role="alert">オンライン対戦を生徒に公開中です。同じ学校アカウントで試す場合は、管理者設定の「オンライン対戦を受付」を0にして再読み込みしてください。</p>}
      {room?.meta.teacherTest && <p role="status">管理者テスト対戦 · Gポイントは増減しません</p>}
      {room?.meta.guestInvite && <p role="status">ゲスト招待対戦 · G報酬とランキングは対象外です</p>}
      {room && !unranked && account?.profile.role === 'admin' && <p role="status">通常対戦の部屋です。同じ学校アカウント同士では参加できません。</p>}
      {room && joined && !localConnected && view?.outcome === null && <p role="status">通信が切れています。再接続を待っています。制限時間は一時停止中です。</p>}
      {room && joined && localConnected && opponentAway && !opponentOffline && view?.outcome === null && <p role="status">相手との通信を確認中です。制限時間は一時停止中です。</p>}
      {invite && !roomId ? <div className="online-invite">
        <h2>ゲスト招待対戦</h2><p>先生からの招待です。自分のカードと育成内容で対戦します。</p>
        {!session || account?.needsNickname ? <button className="button button--primary" onClick={continueAsGuest}>ゲストで続ける</button>
          : !guestBattle ? <p>ゲストでログインしたブラウザーで、このリンクを開いてください。</p>
          : !account || !db ? <LoadingState text="対戦に接続中" /> : <button className="button button--primary" disabled={busy || !canBuildDeck} onClick={() => void joinGuestInvite()}>招待された対戦に参加</button>}
      </div> : !session ? <p>ホームで学校アカウントかゲストでログインしてください。<a href="#/home">ホームへ戻る</a></p> : !firebaseConfigured ? <p>先生によるFirebaseの接続設定を待っています。</p> : !account || !db ? <LoadingState text="対戦に接続中" cardTips /> : !onlineAvailable ? <p>オンライン対戦は先生が公開すると使えます。</p> : !roomId ? <><p>所持しているカードから4枚を選び、友達と対戦します。最大ライフ {maxLife}</p>{account.needsNickname && <p role="alert">ホームでゲストのニックネームを決めてください。</p>}{!canBuildDeck && <p role="alert">オンライン対戦には自分のカードが4枚必要です。SSRは1枚まで使えます。カード購入でそろえてください。</p>}<div className="button-row"><button className="button button--primary" disabled={busy || !canBuildDeck} onClick={() => { void startCode(); }}>部屋を作る</button>{account.profile.role === 'admin' && <button className="button button--ghost" disabled={busy || !canBuildDeck} onClick={() => void startGuestInvite()}>ゲストを招待して対戦</button>}</div><label>友達の4桁コード<input inputMode="numeric" maxLength={4} value={code} onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))} /></label><button className="button button--ghost" disabled={busy || !canBuildDeck || code.length !== 4} onClick={() => { void joinCode(); }}>コードで参加</button></> : !room ? <>{error ? <button type="button" className="button button--ghost" onClick={leave}>対戦から戻る</button> : <LoadingState text="部屋を読み込み中" />}</> : room.meta.deckMode !== 'owned' ? <><p role="alert">サンプルカードのオンライン対戦は終了しました。自分のカードで新しい部屋を作ってください。</p>
        <div className="button-row"><button className="button button--ghost" onClick={leave}>対戦から戻る</button></div></> : <><p>自分のカード{room.meta.code && !room.meta.guestInvite ? ` · ルームコード ${room.meta.code}` : ''}</p><p>{playerName(room.players?.[room.meta.hostUid]?.nickname || 'プレイヤー1', 0)} VS {room.meta.guestUid ? playerName(room.players?.[room.meta.guestUid]?.nickname || '相手', 1) : '相手を待っています…'}</p>
        {!room.meta.guestUid && room.meta.guestInvite ? <div className="online-invite">
          <p>招待リンクを相手に渡してください。有効時間は約25分です。</p>
          {inviteLink && <><label>ゲスト招待リンク<input value={inviteLink} readOnly onFocus={event => event.currentTarget.select()} /></label>
          <button className="button button--primary" onClick={() => void copyInvite()}>{inviteCopied ? 'コピーしました' : '招待リンクをコピー'}</button></>}
        </div> : !room.meta.guestUid ? <LoadingState text="相手を待っています。コードを友達に伝えてください" /> : !joined ? <LoadingState text="対戦相手の参加を確認中" /> : reward?.status === 'invalid' ? <div role="status"><h2>{reward.reason === 'cancelled' ? '対戦を中断しました' : '無効試合'}</h2><p>{reward.reason === 'cancelled' ? '両者の中断、または対戦の準備中のため、勝利数とGは変わりません。' : '対戦データを確認できなかったため、勝利数とGは変わりません。'}</p></div> : reward?.status === 'complete' && !unranked ? <div role="status"><h2>{reward.result === 'draw' ? '引き分け' : reward.reason === 'forfeit' ? reward.result === 'win' ? '不戦勝' : '不戦敗' : reward.result === 'win' ? '勝利！' : '敗北'}</h2><p>{reward.reason === 'forfeit' ? '30秒以上の切断で対戦が終了しました。勝敗を記録しました。G報酬はありません。' : `結果を記録しました · 報酬 +${reward.awarded}G · 所持 ${reward.gPoint}G`}</p></div> : view?.phase === 'forfeit' ? <div role="status"><h2>{myResult(view, mySide) === 'win' ? '不戦勝' : '不戦敗'}</h2><p>30秒以上の切断で対戦は終了しました。Gポイントは付与されません。</p>{!unranked && <LoadingState text="勝敗を記録中" />}</div> : opponentOffline && view?.outcome === null && view?.phase !== 'invalid' ? <div role="status"><h2>相手の接続が切れました</h2><p>30秒以上戻らなかったため、勝敗を確定しています…</p></div> : view?.phase === 'deck' ? <>
          <h2>カードを4枚選ぶ</h2><SsrGuide compact />
          <p>制限時間90秒。相手には種類とSSRかどうかが見え、カード名はラウンドまで隠れます。SSRは1枚までです。</p>
          {room.decks?.[uid] ? <LoadingState text="相手の準備を待っています" /> : <>
            <div className="battle-deck-actions">
              <button className="button button--primary" disabled={busy || selectedValid.length !== 4 || selectedSsr > 1} onClick={() => { void submitDeck(); }}>{busy ? 'デッキを送信中…' : '対戦を始める'}</button>
              <span role="status">選択中 {selectedValid.length} / 4 枚{pool.length === 4 ? ' · 4枚を使って対戦できます' : ''}</span>
            </div>
            {account && <DeckPresetPicker battle presets={currentDeckPresets(account.deckPresets, [], pool.map((item) => item.id))} disabled={busy} onSelect={(_, slots) => setSelectedSlots(slots)} />}
            <h3 className="battle-deck-subtitle">選択中の4枚</h3>
            <div className="battle-deck-slots" aria-label="選択中の4枚">
              {selectedValidSlots.map((id, index) => {
                const item = pool.find((candidate) => candidate.id === id);
                const card = item ? battleCardDefinition(item.cardId, item.trainLevel) : null;
                return <div className={`battle-deck-slot${card?.rarity === 'SSR' ? ' deck-card--ssr' : ''}${!card ? ' battle-deck-slot--empty' : ''}`} key={index}>
                  <small>{index + 1}枚目</small>
                  {card && item ? <><Card preview frameId={item.frameId} card={card} trainLevel={item.trainLevel} damage={cardSelectionStats(card, item.trainLevel).damage} width={100} /><strong>{card.name}</strong><BattleCardStats card={card} trainLevel={item.trainLevel} /><span>{card.rarity} · {typeLabels[card.type]}</span><button type="button" aria-label={`${card.name}を外す`} onClick={() => toggleSelectedCard(item.id)}>外す</button></> : <span className="battle-deck-slot__empty">空き</span>}
                </div>;
              })}
            </div>
            <div ref={deckDockMarker} className="battle-deck-dock-marker" aria-hidden="true" />
            <BattleDeckDock visible={deckDockVisible} cards={dockCards} frameIds={selectedValidSlots.map((id) => pool.find((item) => item.id === id)?.frameId)} busy={busy} busyText="デッキを送信中…" disabled={busy || selectedValid.length !== 4 || selectedSsr > 1} onStart={() => { void submitDeck(); }} onRemove={(index) => { const id = selectedValidSlots[index]; if (id) toggleSelectedCard(id); }} />
            <h3 className="battle-deck-subtitle">カードを探す</h3><p className="battle-stats-note">表示ダメージは育成後の基本値です。相手の防御やほかの効果で変わります。</p>
            <div className="deck-type-tabs" role="group" aria-label="カードの種類">
              {(['all', 'rock', 'scissors', 'paper'] as const).map((type) => <button type="button" key={type} aria-pressed={deckType === type} onClick={() => setDeckType(type)}>{type === 'all' ? 'すべて' : typeLabels[type]}</button>)}
            </div>
            <div className="online-deck-grid">{pool.filter((item) => !selectedValid.includes(item.id) && (deckType === 'all' || getCard(item.cardId).type === deckType)).map((item) => {
              const card = battleCardDefinition(item.cardId, item.trainLevel);
              return <button key={item.id} disabled={selectedValid.length >= 4 || card.rarity === 'SSR' && selectedSsr >= 1} onClick={() => toggleSelectedCard(item.id)}><Card preview frameId={item.frameId} card={card} trainLevel={item.trainLevel} damage={cardSelectionStats(card, item.trainLevel).damage} width={110} /><strong>{card.name}</strong><BattleCardStats card={card} trainLevel={item.trainLevel} /><small>{card.rarity} · {typeLabels[card.type]}</small></button>;
            })}</div>
          </>}
        </> : !view ? <LoadingState text="対戦を読み込み中" /> : view.phase === 'invalid' ? <div role="alert"><h2>無効試合</h2><p>{view.error}</p></div> : view.phase === 'finished' ? <><h2>{reward?.status === 'invalid' ? '無効試合' : myResult(view, mySide) === 'win' ? reward?.status === 'complete' || unranked ? '勝利！' : '勝利・記録確認中' : myResult(view, mySide) === 'draw' ? '引き分け' : '敗北'}</h2><p>ライフ {view.life[mySide]} 対 {view.life[mySide === 0 ? 1 : 0]}</p><p role="status">{room.meta.guestInvite ? 'ゲスト招待対戦が終了しました。G報酬とランキングは対象外です。' : guestBattle ? 'ゲスト対戦が終了しました。ランキングとG報酬は対象外です。' : room.meta.teacherTest ? '管理者テスト対戦のためGポイントは増減しません。' : reward?.status === 'complete' ? `結果を記録しました · 報酬 +${reward.awarded}G · 所持 ${reward.gPoint}G` : reward?.status === 'invalid' ? '対戦結果を確認できなかったため、勝利数と報酬は記録されません。' : 'サーバーで勝敗を確認し、勝利数と報酬を記録しています。'}</p></> : <><OnlineBattleBoard view={view} side={mySide} entries={entries} opponentName={playerName(opponent?.nickname || '相手', mySide === 0 ? 1 : 0)} busy={busy} waiting={view.phase === 'select' && Boolean(room.rounds?.[String(view.round)]?.commit?.[uid])} onPick={(index) => { void selectPick(index); }}>
          {view.phase === 'reveal' ? <p role="status">お互いのカードを公開中…</p>
            : view.phase === 'target' || view.phase === 'swapReveal' || view.phase === 'intelReveal' ? <OnlineEffectPicker
                view={view} side={mySide} entries={entries} legacy={room.meta.protocolVersion !== 2}
                selected={targetSelections} onSelect={setTargetSelections} type={targetType} onType={setTargetType}
                onSubmit={selection => { void chooseTarget(selection); }} busy={busy} />
            : view.phase === 'verify' && view.reveal ? <p role="status">次のラウンドを同期中…</p>
            : <p role="status">デッキの最終確認中…</p>}
        </OnlineBattleBoard></>}
        {view && reward?.status !== 'invalid' && view.phase !== 'invalid' && (reward?.status === 'complete' || ['finished', 'forfeit'].includes(view.phase)) && <BattleHistory rounds={view.history ?? []} side={mySide} names={[playerName(room.players?.[room.meta.hostUid]?.nickname || 'プレイヤー1', 0), playerName(room.players?.[room.meta.guestUid || '']?.nickname || 'プレイヤー2', 1)]} />}
        <div className="button-row"><button className="button button--ghost" onClick={leave}>対戦から戻る</button></div></>}
      {busy && <p className="online-action-working" role="status"><span aria-hidden="true" />対戦操作を送信中…</p>}
      {error && <p role="alert" className="portal-error">{error}</p>}
    </section><footer className="app-footer">Gカード · オンライン対戦</footer></main>;
}
