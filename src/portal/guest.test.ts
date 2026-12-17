import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { applyGuestShopConfig, clearGuestShopConfig, guestAction, guestTestStatus, installGuestShopConfig, recordGuestTest } from './guest';
import { callApi, guestSession, type BootstrapData, type EconomyState, type PublicShopConfig } from './api';
import { availableCards } from '../data/cards';

const defaultShopConfig: PublicShopConfig = {
  cards: availableCards.map((card) => ({ cardId: card.cardId, shopPrice: card.shopPrice, active: true, inPack: card.inPack })),
  packs: [{ packId: 'all-cards', name: '全カードパック', price: 200, cardsPerPack: 3, rarityRates: { N: 60, R: 30, SR: 8.5, SSR: 1.5 }, cardPool: availableCards.map((card) => card.cardId), pityCount: 10 }],
  packDailyLimit: 10,
  sellPrices: { N: 10, R: 30, SR: 100, SSR: 300 },
};
const restrictedShopConfig: PublicShopConfig = {
  ...defaultShopConfig,
  cards: defaultShopConfig.cards.map((card) => card.cardId === 'P003' ? { ...card, shopPrice: null, active: false, inPack: false } : card.cardId === 'G001' ? { ...card, shopPrice: 25 } : card),
  packs: [{ packId: 'restricted', name: '限定パック', price: 80, cardsPerPack: 1, rarityRates: { N: 100 }, cardPool: ['G001'], pityCount: 0 }],
  packDailyLimit: 1,
};

const storage = new Map<string, string>();

it('ゲストの満点・限定パック・サンタ戦からフレームを一度だけ獲得し、装着先を保存する', () => {
  const eventId = 'christmas-2026';
  const christmas = { eventId, title: 'イベント', startAt: new Date(Date.now()-60_000).toISOString(),
    endAt: new Date(Date.now()+60_000).toISOString(), published: true, active: true, preview: false,
    knowledgeTestId: 'one', secondKnowledgeTestId: 'two', cpuWins: 1, cpuLife: 120, cpuTraining: 0, cpuCards: [],
    packPrice: 1, packSize: 1, rarityRates: { SSR:100 }, cardPool: ['G023'],
    progress: { knowledgeDone:false, secondKnowledgeDone:false, packPurchased:false, cpuWins:0, frameAwarded:false } };
  installGuestShopConfig({ ...defaultShopConfig, christmas, packs: [{ packId:eventId, eventId, name:'限定パック', price:1,
    cardsPerPack:1, rarityRates:{ SSR:100 }, cardPool:['G023'], pityCount:0 }] });
  guestAction('setNickname', { nickname: 'ゲスト' }, 'nickname');
  const initial = guestAction('bootstrap', {}, 'bootstrap') as BootstrapData;
  expect(recordGuestTest('one', true, eventId, 'attempt-1').gAwarded).toBe(60);
  expect(recordGuestTest('one', true, eventId, 'attempt-1').gPoint).toBe(initial.profile.gPoint + 60);
  expect(recordGuestTest('one', false, '', 'attempt-2').gAwarded).toBe(10);
  expect(() => recordGuestTest('one', true, eventId, 'attempt-3')).toThrow('2回');
  expect(guestTestStatus('one')).toEqual({ attempts:2, attemptsToday:2, perfect:true });
  expect((guestAction('openPack', { packId:eventId }, 'pack') as EconomyState).frames).toEqual([]);
  const battleId = crypto.randomUUID();
  const battle = () => guestAction('reportBattle', { battleId, eventId, cpuLevel:4, result:'win' }, crypto.randomUUID()) as EconomyState;
  expect(battle().christmas?.progress).toMatchObject({ cpuWins:1, frameAwarded:false });
  recordGuestTest('two', true, '', 'outside-event');
  expect((guestAction('bootstrap', {}, 'check') as BootstrapData).frames).toEqual([]);
  recordGuestTest('two', true, eventId, 'in-event');
  const cleared = guestAction('bootstrap', {}, 'cleared') as BootstrapData;
  expect(cleared.christmas?.progress.frameAwarded).toBe(true);
  expect(cleared.frames).toHaveLength(1);
  const ownedId = cleared.ownedCards[0].ownedId;
  guestAction('equipFrame', { frameId:eventId, ownedId }, 'equip');
  guestAction('ackFrame', { frameId:eventId }, 'ack');
  const loaded = guestAction('bootstrap', {}, 'reload') as BootstrapData;
  expect(loaded.ownedCards[0].frameId).toBe(eventId);
  expect(loaded.frames).toMatchObject([{ frameId:eventId, equippedOwnedId:ownedId, noticeSeen:true }]);
});

it('ゲストも3パック目だけ確定し、合成の無料強化を売却返金に含めない', () => {
  guestAction('setNickname',{nickname:'確認'},'nickname');
  const raw=JSON.parse(storage.get('g-card-guest-v1')!);
  raw.gPoint=5000;
  raw.ownedCards.push({ownedId:'santa',cardId:'G023',trainLevel:8,trainingSpent:216},{ownedId:'material',cardId:'G023',trainLevel:0,trainingSpent:0});
  storage.set('g-card-guest-v1',JSON.stringify(raw));
  const fused=guestAction('fuseCard',{ownedId:'santa',materialId:'material'},'fuse-one') as EconomyState;
  expect(fused.ownedCards.find(c=>c.ownedId==='santa')).toMatchObject({trainLevel:20,trainingSpent:216,fusionUsed:true});
  expect((guestAction('fuseCard',{ownedId:'santa',materialId:'material'},'fuse-one') as EconomyState).gPoint).toBe(fused.gPoint);
  const sold=guestAction('sellCard',{ownedId:'santa'},'sell-santa') as EconomyState;
  expect(sold.gPoint-fused.gPoint).toBe(516);
  const dates={startAt:new Date(Date.now()-1000).toISOString(),endAt:new Date(Date.now()+3600000).toISOString(),published:true};
  installGuestShopConfig({...defaultShopConfig,christmas:dates as PublicShopConfig['christmas'],packs:[{packId:'christmas-2026',eventId:'christmas-2026',name:'クリスマス',price:1,cardsPerPack:3,rarityRates:{N:100},cardPool:['G001','G023'],pityCount:0}]});
  const opened=[1,2,3,4].map(i=>guestAction('openPack',{packId:'christmas-2026'},`pack-${i}`) as EconomyState);
  expect(opened.map(r=>r.guaranteedSanta)).toEqual([false,false,true,false]);
  expect(opened[2].acquired?.map(c=>c.cardId)).toEqual(['G023','G001','G001']);
  expect((guestAction('openPack',{packId:'christmas-2026'},'pack-3') as EconomyState).christmasPurchases).toBe(3);
  expect((guestAction('bootstrap',{},'read') as BootstrapData).christmasPurchases).toBe(4);
});
beforeEach(() => {
  storage.clear();
  clearGuestShopConfig();
  installGuestShopConfig(defaultShopConfig);
  vi.stubGlobal('localStorage', { getItem: (key: string) => storage.get(key) ?? null, setItem: (key: string, value: string) => storage.set(key, value), removeItem: (key: string) => storage.delete(key) });
});
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

describe('ゲストの端末内保存', () => {
  it('旧データの筋トレ超過分とお詫びを一度だけ付与し、確認後は通知しない', () => {
    guestAction('setNickname', { nickname: 'ゲスト' }, crypto.randomUUID());
    const raw = JSON.parse(storage.get('g-card-guest-v1')!) as Record<string, unknown> & { ownedCards: { ownedId: string; cardId: string; trainLevel: number; trainingSpent: number }[] };
    const trained = raw.ownedCards.find((item) => item.cardId === 'G001')!;
    trained.cardId = 'G007'; trained.trainLevel = 10; trained.trainingSpent = 290;
    raw.gPoint = 100;
    raw.trainingPolicy = undefined;
    storage.set('g-card-guest-v1', JSON.stringify(raw));
    const migrated = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
    expect(migrated.trainingPolicyNotice).toMatchObject({ bonus: 100, refund: 140 });
    expect(migrated.profile.gPoint).toBe(350);
    expect(migrated.ownedCards.find((item) => item.ownedId === trained.ownedId)).toMatchObject({ trainLevel: 6, trainingSpent: 150 });
    expect((guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData).profile.gPoint).toBe(350);
    expect(() => guestAction('train', { items: [{ kind: 'muscle', ownedId: trained.ownedId, count: 1 }] }, crypto.randomUUID())).toThrow('上限');
    guestAction('ackTrainingPolicy', { version: migrated.trainingPolicyNotice!.version }, crypto.randomUUID());
    expect((guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData).trainingPolicyNotice).toBeNull();
  });
  it('週内の異なる4日目に100Gを一度だけ付与し、翌週は進捗を戻す', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-05T03:00:00Z'));
    guestAction('setNickname', { nickname: 'ゲスト' }, crypto.randomUUID());
    for (let offset = 0; offset < 4; offset++) {
      vi.setSystemTime(new Date(Date.UTC(2026, 9, 5 + offset, 3)));
      const result = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
      expect(result.loginBonus.weekDays).toHaveLength(offset + 1);
      expect(result.loginBonus.amount).toBe(offset === 3 ? 110 : 10);
      expect((guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData).loginBonus.awarded).toBe(false);
    }
    expect((guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData).profile.gPoint).toBe(340);
    vi.setSystemTime(new Date('2026-10-12T03:00:00Z'));
    const nextWeek = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
    expect(nextWeek.loginBonus.weekDays).toEqual(['2026-10-12']);
    expect(nextWeek.loginBonus.weeklyCompleted).toBe(false);
    expect(nextWeek.profile.gPoint).toBe(350);
  });

  it('ウィークリーミッションは日付が変わっても保持し、翌週に更新する', () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-10-05T03:00:00Z'));
    guestAction('setNickname', { nickname: 'ゲスト' }, crypto.randomUUID());
    const first = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
    const rock = first.ownedCards.find((item) => item.cardId === 'G001')!;
    const trained = guestAction('train', { items: [{ kind: 'muscle', ownedId: rock.ownedId, count: 1 }] }, crypto.randomUUID()) as EconomyState;
    expect(trained.missions.find((mission) => mission.missionId === 'weekly-train')?.progress).toBe(1);
    vi.setSystemTime(new Date('2026-10-06T03:00:00Z'));
    const tomorrow = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
    expect(tomorrow.missions.find((mission) => mission.missionId === 'weekly-train')?.progress).toBe(1);
    expect(tomorrow.missions.find((mission) => mission.missionId === 'daily-train')?.progress).toBe(0);
    vi.setSystemTime(new Date('2026-10-12T03:00:00Z'));
    const nextWeek = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
    expect(nextWeek.missions.find((mission) => mission.missionId === 'weekly-train')?.progress).toBe(0);
  });

  it('ニックネーム、購入、筋トレ、売却、デッキを再読込後も保持する', () => {
    const first = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
    expect(first.needsNickname).toBe(true);
    guestAction('setNickname', { nickname: 'ゲストA' }, crypto.randomUUID());
    const loggedIn = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
    expect(loggedIn.profile.gPoint).toBe(210);
    const bought = guestAction('buyCard', { cardId: 'P003' }, crypto.randomUUID()) as EconomyState;
    expect(bought.ownedCards).toHaveLength(5);
    const saved = guestAction('saveDeck', { ownedIds: bought.ownedCards.slice(1).map((item) => item.ownedId) }, crypto.randomUUID()) as EconomyState;
    expect(saved.lastDeck).toHaveLength(4);
    const rock = bought.ownedCards.find((item) => item.cardId === 'G001')!;
    const trained = guestAction('train', { items: [{ kind: 'muscle', ownedId: rock.ownedId, count: 2 }] }, crypto.randomUUID()) as EconomyState;
    expect(trained.ownedCards.find((item) => item.ownedId === rock.ownedId)?.trainingSpent).toBe(42);
    const sale = guestAction('sellCard', { ownedId: rock.ownedId }, crypto.randomUUID()) as EconomyState;
    expect(sale.gPoint).toBe(trained.gPoint + 52);
    expect((guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData).profile.gPoint).toBe(sale.gPoint);
  });

  it('走り込みを2回まとめて保存し、同じ操作IDで再送しても二重に引かない', () => {
    guestAction('setNickname', { nickname: '走る人' }, crypto.randomUUID());
    const before = guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData;
    const requestId = crypto.randomUUID();
    const result = guestAction('train', { items: [{ kind: 'run', count: 2 }] }, requestId) as EconomyState;
    expect(result.trained).toBe(2);
    expect(result.runCount).toBe(before.profile.runCount + 2);
    expect(result.maxLife).toBe(before.profile.maxLife + 2 * before.economy.lifePerRun);
    expect(result.gPoint).toBe(before.profile.gPoint - 60 - 66 + 10);
    expect((guestAction('train', { items: [{ kind: 'run', count: 2 }] }, requestId) as EconomyState).gPoint).toBe(result.gPoint);
  });

  it('同じ対戦結果を再送してもGを二重に渡さない', () => {
    guestAction('setNickname', { nickname: 'プレイヤー' }, crypto.randomUUID());
    guestAction('bootstrap', {}, crypto.randomUUID());
    const battleId = crypto.randomUUID();
    const first = guestAction('reportBattle', { battleId, cpuLevel: 2, result: 'win' }, crypto.randomUUID()) as EconomyState;
    const repeated = guestAction('reportBattle', { battleId, cpuLevel: 2, result: 'win' }, crypto.randomUUID()) as EconomyState;
    expect(first.awarded).toBe(30);
    expect(first.completedMissions?.[0]?.reward).toBe(20);
    expect(repeated.gPoint).toBe(first.gPoint);
    expect((guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData).profile.gPoint).toBe(first.gPoint);
    const recent = guestAction('getCpuRecent', {}, crypto.randomUUID()) as Record<number, { battleId: string; result: string }[]>;
    expect(recent[2]).toEqual([{ battleId, result: 'win' }]);
    expect(recent[1]).toEqual([]);
  });

  it('パックも端末内で開封し、GASへの通信をしない', async () => {
    vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date('2026-12-02T17:00:00+09:00'));
    guestAction('setNickname', { nickname: 'ゲスト' }, crypto.randomUUID());
    const raw = JSON.parse(storage.get('g-card-guest-v1')!) as { gPoint: number };
    raw.gPoint = 500;
    storage.set('g-card-guest-v1', JSON.stringify(raw));
    const fetch = vi.fn(() => { throw new Error('ネットワークは呼ばれない'); });
    vi.stubGlobal('fetch', fetch);
    const opened = await callApi<EconomyState>('openPack', guestSession, { packId: 'all-cards' });
    expect(opened.acquired).toHaveLength(3);
    expect(opened.gPoint).toBe(300);
    expect(fetch).not.toHaveBeenCalled();
  });

  it('単品販売が停止したレアカードもパックから排出できる', () => {
    guestAction('setNickname', { nickname: 'ゲスト' }, crypto.randomUUID());
    const raw = JSON.parse(storage.get('g-card-guest-v1')!) as { gPoint: number };
    raw.gPoint = 500;
    storage.set('g-card-guest-v1', JSON.stringify(raw));
    installGuestShopConfig({ ...defaultShopConfig, cards: defaultShopConfig.cards.map((setting) => ({ ...setting, active: availableCards.find((card) => card.cardId === setting.cardId)?.rarity === 'N' })) });
    const opened = guestAction('openPack', { packId: 'all-cards' }, crypto.randomUUID()) as EconomyState;
    expect(opened.acquired).toHaveLength(3);
  });

  it('管理者が販売停止したカードとパックを表示せず、ゲストの購入も拒否する', () => {
    guestAction('setNickname', { nickname: 'ゲスト' }, crypto.randomUUID());
    installGuestShopConfig(restrictedShopConfig);
    const data = applyGuestShopConfig(guestAction('bootstrap', {}, crypto.randomUUID()) as BootstrapData, restrictedShopConfig);
    expect(data.cardMaster.find((card) => card.cardId === 'P003')).toMatchObject({ active: false, shopPrice: null });
    expect(data.packs.map((pack) => pack.packId)).toEqual(['restricted']);
    expect(() => guestAction('buyCard', { cardId: 'P003' }, crypto.randomUUID())).toThrow('購入できません');
    expect(() => guestAction('openPack', { packId: 'all-cards' }, crypto.randomUUID())).toThrow('パックを購入できません');
    const bought = guestAction('buyCard', { cardId: 'G001' }, crypto.randomUUID()) as EconomyState;
    expect(bought.gPoint).toBe(185);
    const opened = guestAction('openPack', { packId: 'restricted' }, crypto.randomUUID()) as EconomyState;
    expect(opened.acquired?.map((card) => card.cardId)).toEqual(['G001']);
    expect(opened.gPoint).toBe(105);
    expect(() => guestAction('openPack', { packId: 'restricted' }, crypto.randomUUID())).toThrow('パックを購入できません');
  });
});


it('ゲストの図鑑は売却後も入手履歴とボーナスを保持し、プリセットの該当枠だけ空く', () => {
  guestAction('setNickname', { nickname: '図鑑の確認' }, 'catalog-name');
  const before = guestAction('bootstrap', {}, 'catalog-bootstrap') as BootstrapData;
  const key = 'g-card-guest-v1';
  const state = JSON.parse(storage.get(key)!);
  const added = availableCards.filter((card) => !before.acquiredCardIds?.includes(card.cardId) && !['G023', 'C018', 'P019'].includes(card.cardId)).slice(0, 6)
    .map(({ cardId }) => ({ cardId, ownedId: crypto.randomUUID(), trainLevel: 0, trainingSpent: 0 }));
  state.ownedCards.push(...added);
  storage.set(key, JSON.stringify(state));
  const base = before.lastDeck;
  guestAction('saveDeckPreset', { index: 1, name: '確認デッキ', slots: [added[0].ownedId, base[0], null, base[3]] }, 'catalog-preset');
  const ids = [added[0].ownedId, base[0]];
  expect(() => guestAction('sellCard', { ownedIds: [...ids, 'missing'] }, 'bad-sale')).toThrow('所持');
  const sold = guestAction('sellCard', { ownedIds: ids }, 'catalog-sale') as EconomyState;
  expect(sold.soldCount).toBe(2);
  expect(sold.acquiredCardIds).toContain(added[0].cardId);
  expect(sold.deckPresets?.[0].slots).toEqual([null, ...base.slice(1)]);
  expect(sold.deckPresets?.[1].slots).toEqual([null, null, null, base[3]]);
  expect(sold.collectionCount).toBe(10);
  expect((guestAction('sellCard', { ownedIds: ids }, 'catalog-sale') as EconomyState).gPoint).toBe(sold.gPoint);
  const claimed = guestAction('claimCollectionRewards', {}, 'catalog-claim') as EconomyState;
  expect(claimed.gPoint).toBe(sold.gPoint + 100);
  expect((guestAction('claimCollectionRewards', {}, 'catalog-reclaim') as EconomyState).awarded).toBe(0);
  expect((guestAction('bootstrap', {}, 'catalog-reload') as BootstrapData).collectionRewards?.[0].claimed).toBe(true);
});
