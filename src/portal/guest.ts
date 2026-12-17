import { availableCards, isEventCard } from '../data/cards';
import { fusionPreview } from '../data/fusion';
import { TRAINING_POLICY_BONUS, TRAINING_POLICY_VERSION, trainingCap, trainingCostBetween } from '../data/trainingCaps';
import type { BootstrapData, ChristmasEvent, EconomyState, MissionState, OwnedCard, PlayerFrame, PublicShopConfig, TrainingPolicyNotice } from './api';
import { CHRISTMAS_FRAME_ID } from '../data/frames';
import { towerRegistered } from '../game/tower';
import { collectionProgress, currentDeckPresets, deckPresetsOrDefault, type DeckPreset } from './collection';
import type { DeckSlots } from '../data/deckSlots';
import { guestTowerKey, loadLocalTower } from './towerStorage';

const key = 'g-card-guest-v1';
const starter = ['G001', 'G002', 'C008', 'P001'];
const order = ['rock', 'scissors', 'paper'];
const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Tokyo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
const monday = (date: string) => { const day = new Date(`${date}T00:00:00Z`); day.setUTCDate(day.getUTCDate() - (day.getUTCDay() + 6) % 7); return day.toISOString().slice(0, 10); };
const missionTemplates: MissionState[] = [
  { missionId: 'daily-win', period: 'daily', condition: 'win_battle', targetCount: 1, reward: 20, label: 'CPU対戦で1回勝つ', progress: 0, completed: false },
  { missionId: 'daily-train', period: 'daily', condition: 'train', targetCount: 1, reward: 10, label: 'トレーニングを1回する', progress: 0, completed: false },
  { missionId: 'weekly-train', period: 'weekly', condition: 'train', targetCount: 3, reward: 30, label: '今週トレーニングを3回する', progress: 0, completed: false },
];
const sellPrices = { N: 10, R: 30, SR: 100, SSR: 300 };
let activeShopConfig: PublicShopConfig | null = null;
let guestEvent: ChristmasEvent | null = null;
export function clearGuestShopConfig() { activeShopConfig = null; }
export function installGuestShopConfig(config: PublicShopConfig) {
  if (!config || !Array.isArray(config.cards) || !Array.isArray(config.packs) ||
      availableCards.filter((card) => !isEventCard(card.cardId)).some((card) => !config.cards.some((item) => item.cardId === card.cardId)) ||
      !Number.isInteger(config.packDailyLimit) || !config.sellPrices) throw new Error('ショップ設定を確認できません。もう一度読み込んでください。');
  activeShopConfig = config;
  guestEvent = config.christmas ?? null;
}
export function applyGuestShopConfig(data: BootstrapData, config: PublicShopConfig): BootstrapData {
  const byId = new Map(config.cards.map((card) => [card.cardId, card]));
  return {
    ...data,
    christmas: data.christmas ?? config.christmas,
    cardMaster: data.cardMaster.filter((card) => byId.has(card.cardId) || data.acquiredCardIds?.includes(card.cardId) || data.ownedCards.some((owned) => owned.cardId === card.cardId)).map((card) => ({ ...card, ...byId.get(card.cardId) })),
    packs: config.packs,
    economy: { ...data.economy, packDailyLimit: config.packDailyLimit, sellPrices: config.sellPrices },
  };
}
type GuestTest = { attempts: number; day: string; attemptsToday: number; perfect: boolean; perfectEventId?: string; latestId: string; latestAward: number };
type GuestState = { deckPresets?: DeckPreset[]; acquiredCardIds?: string[]; claimedCollectionRewards?: number[]; christmasPurchases?: number; frames?: PlayerFrame[]; tests?: Record<string, GuestTest>; nickname: string; gPoint: number; runCount: number; pityCounter: number; ownedCards: OwnedCard[]; lastDeck: string[]; lastLoginDate: string; loginStreak: number; loginWeekDays: string[]; weeklyBonusWeek: string; dailyDate: string; daily: EconomyState['daily']; firstWinGiven: boolean; missions: MissionState[]; missionWeek: string; processed: Record<string, EconomyState>; reportedBattles: Record<string, EconomyState>; battleHistory: { battleId: string; result: string; cpuLevel: number; deckMode: string; awarded: number; at: string }[]; trainingPolicy?: TrainingPolicyNotice & { acknowledged: boolean } };

function guestChristmas(state: GuestState): ChristmasEvent | null {
  const event = guestEvent;
  if (!event?.published || event.eventId !== CHRISTMAS_FRAME_ID) return null;
  const start = Date.parse(event.startAt), end = Date.parse(event.endAt);
  const now = Date.now();
  const active = start <= now && now <= end;
  const passed = (id: string) => Boolean(id && state.tests?.[id]?.perfectEventId === event.eventId);
  const knowledgeDone = passed(event.knowledgeTestId), secondKnowledgeDone = passed(event.secondKnowledgeTestId);
  const packPurchased = (state.christmasPurchases ?? 0) > 0;
  const cpuWins = Math.min(event.cpuWins, state.battleHistory.filter(match =>
    match.cpuLevel === 4 && match.result === 'win' && Date.parse(match.at) >= start && Date.parse(match.at) <= end).length);
  let frame = state.frames?.find(item => item.frameId === CHRISTMAS_FRAME_ID);
  if (!frame && knowledgeDone && secondKnowledgeDone && packPurchased && cpuWins >= event.cpuWins) {
    frame = { frameId: CHRISTMAS_FRAME_ID, acquiredAt: new Date().toISOString(), equippedOwnedId: '', noticeSeen: false };
    (state.frames ??= []).push(frame);
  }
  return { ...event, active, purchases: state.christmasPurchases ?? 0, progress: { knowledgeDone, secondKnowledgeDone, packPurchased, cpuWins, frameAwarded: Boolean(frame) } };
}

export function setGuestChristmas(event: ChristmasEvent | null, session: string): ChristmasEvent | null {
  guestEvent = event;
  const state = read();
  const before = state.frames?.length ?? 0;
  const view = guestChristmas(state);
  if ((state.frames?.length ?? 0) > before) write(state);
  if (state.frames?.some(frame => !frame.noticeSeen)) window.dispatchEvent(new CustomEvent('g-card-frame-reward', { detail: { frames: state.frames, session } }));
  return view;
}

export function guestTestStatus(testId: string) {
  const entry = read().tests?.[testId];
  return { attempts: entry?.attempts ?? 0, attemptsToday: entry?.day === today() ? entry.attemptsToday : 0, perfect: entry?.perfect ?? false };
}

export function recordGuestTest(testId: string, perfect: boolean, eventId: string, requestId: string) {
  const state = read(), day = today();
  const tests = state.tests ??= {};
  const previous = tests[testId];
  if (previous?.latestId === requestId) return { gPoint: state.gPoint, gAwarded: previous.latestAward };
  const attemptsToday = previous?.day === day ? previous.attemptsToday : 0;
  if (attemptsToday >= 2) throw new Error('このテストは今日は2回受験済みです。');
  const awarded = 10 + (perfect && !previous?.perfect ? 50 : 0);
  state.gPoint += awarded;
  tests[testId] = { attempts: (previous?.attempts ?? 0) + 1, day, attemptsToday: attemptsToday + 1, perfect: Boolean(previous?.perfect || perfect),
    perfectEventId: perfect && eventId ? eventId : previous?.perfectEventId, latestId: requestId, latestAward: awarded };
  guestChristmas(state);
  write(state);
  return { gPoint: state.gPoint, gAwarded: awarded };
}

function fresh(): GuestState {
  const ownedCards = starter.map((cardId) => ({ ownedId: crypto.randomUUID(), cardId, trainLevel: 0, trainingSpent: 0, source: 'initial' }));
  return { nickname: '', gPoint: 100, runCount: 0, pityCounter: 0, ownedCards, lastDeck: ownedCards.map((item) => item.ownedId), lastLoginDate: '', loginStreak: 0, loginWeekDays: [], weeklyBonusWeek: '', dailyDate: today(), daily: { cpuRewards: 0, onlineRewards: 0, packsBought: 0 }, firstWinGiven: false, missions: missionTemplates.map((item) => ({ ...item })), missionWeek: monday(today()), processed: {}, reportedBattles: {}, battleHistory: [] };
}

function read(): GuestState {
  const raw = localStorage.getItem(key);
  const state = raw ? JSON.parse(raw) as GuestState : fresh();
  if (state.trainingPolicy?.version !== TRAINING_POLICY_VERSION) {
    const changes: TrainingPolicyNotice['changes'] = [];
    for (const owned of state.ownedCards) {
      const card = availableCards.find((item) => item.cardId === owned.cardId);
      if (!card || card.type !== 'rock' || owned.trainLevel <= trainingCap(card.cardId)) continue;
      const from = owned.trainLevel;
      const to = trainingCap(card.cardId);
      const refund = trainingCostBetween(from, to);
      owned.trainingSpent = Math.max(0, (owned.trainingSpent ?? trainingCostBetween(from, 0)) - refund);
      owned.trainLevel = to;
      changes.push({ cardId: card.cardId, name: card.name, from, to, refund });
    }
    const refund = changes.reduce((sum, change) => sum + change.refund, 0);
    state.gPoint += TRAINING_POLICY_BONUS + refund;
    state.trainingPolicy = { version: TRAINING_POLICY_VERSION, bonus: TRAINING_POLICY_BONUS, refund, changes, acknowledged: false };
    write(state);
  }
  state.acquiredCardIds = [...new Set([...(state.acquiredCardIds ?? []), ...state.ownedCards.map((owned) => owned.cardId)])];
  state.reportedBattles ??= {};
  state.battleHistory ??= [];
  const weekStart = monday(today());
  if (!state.loginWeekDays) {
    state.loginWeekDays = [];
    for (let offset = 0; offset < Math.min(7, state.loginStreak || 0); offset++) {
      const day = new Date(`${state.lastLoginDate}T00:00:00Z`);
      if (Number.isNaN(day.getTime())) break;
      day.setUTCDate(day.getUTCDate() - offset);
      const key = day.toISOString().slice(0, 10);
      if (key >= weekStart && key <= today()) state.loginWeekDays.push(key);
    }
    if (state.loginStreak >= 7) {
      const lastOldBonus = new Date(`${state.lastLoginDate}T00:00:00Z`);
      lastOldBonus.setUTCDate(lastOldBonus.getUTCDate() - state.loginStreak % 7);
      if (!Number.isNaN(lastOldBonus.getTime()) && lastOldBonus.toISOString().slice(0, 10) >= weekStart) state.weeklyBonusWeek = weekStart;
    }
  }
  state.loginWeekDays = [...new Set(state.loginWeekDays.filter((day) => day >= weekStart && day <= today()))].sort();
  state.weeklyBonusWeek ??= '';
  if (state.missionWeek !== weekStart) state.missions = state.missions.filter((mission) => mission.period === 'daily').concat(missionTemplates.filter((mission) => mission.period === 'weekly').map((mission) => ({ ...mission })));
  if (state.dailyDate !== today()) {
    state.dailyDate = today(); state.daily = { cpuRewards: 0, onlineRewards: 0, packsBought: 0 };
    state.firstWinGiven = false;
    state.missions = state.missions.filter((mission) => mission.period === 'weekly').concat(missionTemplates.filter((mission) => mission.period === 'daily').map((mission) => ({ ...mission })));
    state.processed = {};
  }
  for (const template of missionTemplates) if (!state.missions.some((mission) => mission.missionId === template.missionId)) state.missions.push({ ...template });
  state.missionWeek = weekStart;
  return state;
}
function write(state: GuestState) { localStorage.setItem(key, JSON.stringify(state)); }
export function createGuest() { clearGuestShopConfig(); read(); }
function awardMission(state: GuestState, condition: string, count: number) {
  const completed: { label: string; reward: number }[] = [];
  state.missions.forEach((mission) => {
    if (mission.condition !== condition || mission.completed) return;
    mission.progress = Math.min(mission.targetCount, mission.progress + count);
    if (mission.progress >= mission.targetCount) { mission.completed = true; state.gPoint += mission.reward; completed.push({ label: mission.label, reward: mission.reward }); }
  });
  return completed;
}
function guestCollection(state: GuestState) {
  const acquiredCardIds = [...new Set([...(state.acquiredCardIds ?? []), ...state.ownedCards.map((owned) => owned.cardId)])];
  state.acquiredCardIds = acquiredCardIds;
  return { acquiredCardIds, deckPresets: currentDeckPresets(state.deckPresets, state.lastDeck, state.ownedCards.map((owned) => owned.ownedId)),
    ...collectionProgress(acquiredCardIds, state.claimedCollectionRewards ?? []) };
}
function removeGuestDeckCards(state: GuestState, removed: Set<string>) {
  const presets = deckPresetsOrDefault(state.deckPresets, state.lastDeck);
  if (presets.some((preset) => preset.slots.some((id) => id && removed.has(id)))) {
    state.deckPresets = presets.map((preset) => ({ ...preset, slots: preset.slots.map((id) => id && removed.has(id) ? null : id) as DeckSlots }));
  }
  if (state.lastDeck.some((id) => removed.has(id))) state.lastDeck = [];
}
function validateGuestDeck(state: GuestState, slots: unknown, allowEmpty: boolean): asserts slots is DeckSlots {
  if (!Array.isArray(slots) || slots.length !== 4 || slots.some((id) => typeof id !== 'string' && !(allowEmpty && id === null))) throw new Error('デッキを確認してください');
  const ids = slots.filter((id) => id !== null);
  const owned = new Map(state.ownedCards.map((item) => [item.ownedId, item.cardId]));
  if (new Set(ids).size !== ids.length || ids.some((id) => !owned.has(id)) || ids.filter((id) => card(owned.get(id)!).rarity === 'SSR').length > 1) throw new Error('デッキを確認してください');
}
function snapshot(state: GuestState, extra: Partial<EconomyState> = {}): EconomyState {
  const christmas = guestChristmas(state);
  return { christmasPurchases: state.christmasPurchases ?? 0, christmas, frames: state.frames ?? [], gPoint: state.gPoint, runCount: state.runCount, pityCounter: state.pityCounter, maxLife: 100 + state.runCount * 5, ownedCards: state.ownedCards, lastDeck: state.lastDeck, missions: state.missions, daily: state.daily, ...guestCollection(state), ...extra };
}
function card(id: string) { const result = availableCards.find((item) => item.cardId === id); if (!result) throw new Error('カードが見つかりません'); return result; }
function amount(value: unknown) { const result = Number(value); if (!Number.isInteger(result) || result < 1 || result > 100) throw new Error('回数を確認してください'); return result; }
function bootstrap(state: GuestState): BootstrapData {
  const weekStart = monday(today());
  let bonus = { awarded: false, amount: 0, weeklyAwarded: false, weekDays: state.loginWeekDays, weekStart, weeklyCompleted: state.weeklyBonusWeek === weekStart, completedMissions: [] as { label: string; reward: number }[] };
  if (state.nickname && (state.lastLoginDate !== today() || state.loginWeekDays.length >= 4 && state.weeklyBonusWeek !== weekStart)) {
    const dailyAwarded = state.lastLoginDate !== today();
    if (dailyAwarded) {
      const yesterday = new Date(`${today()}T00:00:00Z`); yesterday.setUTCDate(yesterday.getUTCDate() - 1);
      state.loginStreak = state.lastLoginDate === yesterday.toISOString().slice(0, 10) ? state.loginStreak + 1 : 1;
      state.loginWeekDays = [...new Set([...state.loginWeekDays, today()])].sort();
    }
    const weeklyAwarded = state.loginWeekDays.length >= 4 && state.weeklyBonusWeek !== weekStart;
    const award = (dailyAwarded ? 10 : 0) + (weeklyAwarded ? 100 : 0);
    state.gPoint += award;
    if (dailyAwarded) state.lastLoginDate = today();
    if (weeklyAwarded) state.weeklyBonusWeek = weekStart;
    bonus = { awarded: true, amount: award, weeklyAwarded, weekDays: state.loginWeekDays, weekStart, weeklyCompleted: state.weeklyBonusWeek === weekStart, completedMissions: [] };
    write(state);
  }
  const frameCount = state.frames?.length ?? 0;
  const christmas = guestChristmas(state);
  if ((state.frames?.length ?? 0) > frameCount) write(state);
  const data: BootstrapData = {
    christmasPurchases: state.christmasPurchases ?? 0, frames: state.frames ?? [], christmas, ...guestCollection(state),
    profile: { nickname: state.nickname, role: 'student', gPoint: state.gPoint, maxLife: 100 + state.runCount * 5, runCount: state.runCount, pityCounter: state.pityCounter },
    needsNickname: !state.nickname, loginBonus: { ...bonus, dailyAmount: 10, weeklyBonus: 100 }, trainingPolicyNotice: state.trainingPolicy && !state.trainingPolicy.acknowledged ? state.trainingPolicy : null, ownedCards: state.ownedCards,
    cardMaster: availableCards.map((item, index) => ({ cardId: item.cardId, name: item.name, type: item.type, rarity: item.rarity, image: item.frontImage, text: item.text, effects: item.effects, trainingMultiplier: item.trainingMultiplier, trainingBonus: item.trainingBonus, shopPrice: null, inPack: false, active: false, sortOrder: order.indexOf(item.type) * 100 + index })),
    lastDeck: state.lastDeck, packs: [], battleConfig: [], missions: state.missions, daily: state.daily,
    economy: { enabled: true, muscleCostBase: 20, muscleCostStep: 2, runCostBase: 60, runCostStep: 6, lifePerRun: 5, cpuRewardDailyCap: 3, packDailyLimit: 10, sellPrices },
    learning: { enabled: true }, unreadTests: 0, pendingReflections: 0, online: { enabled: true, rankingEnabled: false, rewardDailyCap: 0 },
  };
  return activeShopConfig ? applyGuestShopConfig(data, activeShopConfig) : data;
}

export function guestAction(action: string, payload: Record<string, unknown>, requestId: string): BootstrapData | EconomyState | object {
  const state = read();
  if (action === 'bootstrap') return bootstrap(state);
  if (action === 'ackTrainingPolicy') {
    if (payload.version !== TRAINING_POLICY_VERSION || !state.trainingPolicy) throw new Error('お知らせを確認できません');
    state.trainingPolicy.acknowledged = true;
    write(state);
    return { acknowledged: true };
  }
  if (action === 'getCpuRecent') {
    const recent: Record<1 | 2 | 3, { battleId: string; result: string }[]> = { 1: [], 2: [], 3: [] };
    for (let index = state.battleHistory.length - 1; index >= 0; index--) {
      const match = state.battleHistory[index];
      const level = match.cpuLevel as 1 | 2 | 3;
      if (recent[level] && recent[level].length < 10 && ['win', 'loss', 'draw'].includes(match.result)) recent[level].push({ battleId: match.battleId, result: match.result });
    }
    return recent;
  }
  if (action === 'setNickname') {
    const name = String(payload.nickname ?? '').trim();
    if (!name || name.length > 8) throw new Error('ニックネームは1～8文字で入力してください');
    state.nickname = name; write(state); return { nickname: name };
  }
  if (!state.nickname) throw new Error('先にニックネームを決めてください');
  if (action === 'ackFrame' || action === 'equipFrame') {
    const frame = state.frames?.find(item => item.frameId === payload.frameId && item.frameId === CHRISTMAS_FRAME_ID);
    if (!frame) throw new Error('まだこのフレームを獲得していません');
    if (action === 'ackFrame') {
      frame.noticeSeen = true; write(state); return { frames: state.frames };
    }
    const ownedId = String(payload.ownedId || '');
    if (ownedId && !state.ownedCards.some(item => item.ownedId === ownedId)) throw new Error('所持しているカードを選んでください');
    frame.equippedOwnedId = ownedId;
    for (const item of state.ownedCards) {
      if (item.ownedId === ownedId) item.frameId = frame.frameId;
      else if (item.frameId === frame.frameId) delete item.frameId;
    }
    write(state); return snapshot(state);
  }
  if (state.processed[requestId]) return state.processed[requestId];
  let extra: Partial<EconomyState> = {};
  if (action === 'buyCard') {
    const selected = card(String(payload.cardId));
    const sale = activeShopConfig?.cards.find((item) => item.cardId === selected.cardId);
    if (!sale?.active || sale.shopPrice === null || selected.rarity === 'SSR') throw new Error('このカードは購入できません');
    if (state.gPoint < sale.shopPrice) throw new Error('Gポイントが足りません');
    state.gPoint -= sale.shopPrice;
    const acquired = { ownedId: crypto.randomUUID(), cardId: selected.cardId, trainLevel: 0, trainingSpent: 0, source: 'shop' };
    state.ownedCards.push(acquired); extra = { acquired: [acquired] };
  } else if (action === 'sellCard') {
    const ids = payload.ownedIds === undefined ? [payload.ownedId] : payload.ownedIds;
    if (!Array.isArray(ids) || !ids.length || ids.length > 50 || new Set(ids).size !== ids.length || ids.some((id) => typeof id !== 'string' || !id)) throw new Error('売却するカードを確認してください（1〜50枚）');
    if (state.ownedCards.length - ids.length < 4) throw new Error('カードは4枚以上残してください');
    const inventory = new Map(state.ownedCards.map((item) => [item.ownedId, item]));
    if (ids.some((id) => !inventory.has(id))) throw new Error('所持していないカードは売却できません');
    const tower = loadLocalTower(guestTowerKey);
    if (ids.some((id) => towerRegistered(tower, id))) throw new Error('タワー挑戦中のカードです。挑戦を終えると売却できます。');
    const prices = activeShopConfig?.sellPrices ?? sellPrices;
    const proceeds = ids.reduce((sum, id) => {
      const target = inventory.get(id)!;
      return sum + prices[card(target.cardId).rarity] + (target.trainingSpent ?? trainingCostBetween(target.trainLevel, 0));
    }, 0);
    const removed = new Set<string>(ids);
    removeGuestDeckCards(state, removed);
    state.ownedCards = state.ownedCards.filter((item) => !removed.has(item.ownedId));
    state.gPoint += proceeds;
    extra = { soldCount: ids.length, saleProceeds: proceeds };
  } else if (action === 'fuseCard') {
    const target = state.ownedCards.find(item => item.ownedId === payload.ownedId);
    const material = state.ownedCards.find(item => item.ownedId === payload.materialId);
    if (!target || !material || target === material || target.cardId !== material.cardId) throw new Error('同じ名前の所持カードを2枚選んでください');
    if (towerRegistered(loadLocalTower(guestTowerKey), material.ownedId)) throw new Error('タワー挑戦中のカードです。挑戦を終えると合成素材に使えます。');
    const preview = fusionPreview(target);
    if (!preview || preview.used || !preview.added) throw new Error('このカードは合成できません');
    if (state.ownedCards.length <= 4) throw new Error('合成後もカードを4枚以上残してください');
    const refund = material.trainingSpent ?? 0;
    target.trainingSpent ??= target.cardId === 'G023' ? trainingCostBetween(target.trainLevel, 0) : 0;
    target.trainLevel = target.cardId === 'G023' ? preview.after : 1;
    target.fusionUsed = true;
    state.ownedCards = state.ownedCards.filter(item => item.ownedId !== material.ownedId);
    removeGuestDeckCards(state, new Set([material.ownedId]));
    state.gPoint += refund;
    extra = { fused: { ownedId: target.ownedId, added: preview.added, refund } };
  } else if (action === 'train') {
    const items = payload.items as { kind: 'muscle' | 'run'; ownedId?: string; count: number }[];
    if (!Array.isArray(items) || !items.length || items.length > 20 || items.reduce((sum, item) => sum + Number(item.count), 0) > 100) throw new Error('回数を確認してください');
    const counts = new Map<string, number>();
    for (const item of items) {
      amount(item.count);
      if (item.kind !== 'muscle' && item.kind !== 'run') throw new Error('トレーニングを選んでください');
      if (item.kind !== 'muscle') continue;
      const owned = state.ownedCards.find((entry) => entry.ownedId === item.ownedId);
      if (!owned || card(owned.cardId).type !== 'rock') throw new Error('筋トレできるカードを選んでください');
      const requested = (counts.get(owned.ownedId) ?? 0) + item.count;
      if (owned.trainLevel + requested > trainingCap(owned.cardId)) throw new Error('このカードは筋トレの上限に達しています');
      counts.set(owned.ownedId, requested);
    }
    let trained = 0;
    let missionCount = 0;
    for (const item of items) for (let index = 0; index < amount(item.count); index++) {
      if (item.kind === 'muscle') {
        const owned = state.ownedCards.find((entry) => entry.ownedId === item.ownedId);
        if (!owned || card(owned.cardId).type !== 'rock') throw new Error('筋トレできるカードを選んでください');
        const price = 20 + 2 * owned.trainLevel;
        if (state.gPoint < price) break;
        state.gPoint -= price; owned.trainLevel++; owned.trainingSpent = (owned.trainingSpent ?? 0) + price;
      } else if (item.kind === 'run') {
        const price = 60 + 6 * state.runCount;
        if (state.gPoint < price) break;
        state.gPoint -= price; state.runCount++;
      } else throw new Error('トレーニングを選んでください');
      trained++; missionCount++;
    }
    if (!trained) throw new Error('Gポイントが足りません');
    extra = { trained, completedMissions: awardMission(state, 'train', missionCount) };
  } else if (action === 'saveDeck') {
    const ids = payload.ownedIds;
    validateGuestDeck(state, ids, false);
    state.deckPresets ??= deckPresetsOrDefault(undefined, state.lastDeck);
    state.lastDeck = ids as string[];
  } else if (action === 'saveDeckPreset') {
    const index = Number(payload.index);
    const name = typeof payload.name === 'string' ? payload.name.trim() : '';
    const slots = payload.slots;
    if (index !== payload.index || ![0, 1, 2].includes(index) || !name || name.length > 16) throw new Error('デッキ名は1〜16文字で入力してください');
    validateGuestDeck(state, slots, true);
    const presets = state.deckPresets ??= deckPresetsOrDefault(undefined, state.lastDeck);
    presets[index] = { name, slots };
    if (slots.every(Boolean)) state.lastDeck = slots as string[];
  } else if (action === 'claimCollectionRewards') {
    const progress = guestCollection(state);
    const rewards = progress.collectionRewards.filter((tier) => !tier.claimed && tier.count <= progress.collectionCount);
    const awarded = rewards.reduce((sum, tier) => sum + tier.reward, 0);
    state.gPoint += awarded;
    (state.claimedCollectionRewards ??= []).push(...rewards.map((tier) => tier.count));
    extra = { awarded };
  } else if (action === 'openPack') {
    const pack = activeShopConfig?.packs.find((item) => item.packId === payload.packId);
    if (pack?.eventId === 'christmas-2026' && (!activeShopConfig?.christmas?.published || Date.now() < Date.parse(activeShopConfig.christmas.startAt) || Date.now() > Date.parse(activeShopConfig.christmas.endAt))) throw new Error('このパックの開催期間外です');
    if (!pack || !activeShopConfig || state.gPoint < pack.price || state.daily.packsBought >= activeShopConfig.packDailyLimit) throw new Error('パックを購入できません');
    const pool = availableCards.filter((item) => pack.cardPool.includes(item.cardId) && activeShopConfig!.cards.some((setting) => setting.cardId === item.cardId && (setting.inPack || pack.eventId === 'christmas-2026')));
    const rates = Object.entries(pack.rarityRates).filter(([,rate]) => rate > 0).map(([rarity, rate]) => ({ rarity, rate, cards: pool.filter((item) => item.rarity === rarity) }));
    if (!Number.isInteger(pack.cardsPerPack) || pack.cardsPerPack < 1 || pack.cardsPerPack > 10 || !rates.length || rates.some((item) => !item.cards.length || !Number.isFinite(item.rate) || item.rate <= 0) || Math.abs(rates.reduce((sum, item) => sum + item.rate, 0) - 100) > .001 || pack.pityCount > 0 && !pool.some((item) => item.rarity === 'SR' || item.rarity === 'SSR')) throw new Error('パックの設定を先生に確認してください');
    const christmas = pack.eventId === 'christmas-2026';
    const santaGuaranteed = christmas && (state.christmasPurchases ?? 0) === 2;
    if (christmas && !pool.some(item => item.cardId === 'G023')) throw new Error('サンタアッパーの収録設定を確認してください');
    const acquired: OwnedCard[] = [];
    for (let index = 0; index < pack.cardsPerPack; index++) {
      const guaranteed = index === 0 && pack.pityCount > 0 && state.pityCounter >= pack.pityCount;
      const choices = guaranteed ? rates.filter((item) => item.rarity === 'SR' || item.rarity === 'SSR') : rates;
      let roll = Math.random() * choices.reduce((sum, item) => sum + item.rate, 0);
      let picked = choices[choices.length - 1];
      for (const item of choices) { roll -= item.rate; if (roll < 0) { picked = item; break; } }
      const selected = santaGuaranteed && index === 0 ? pool.find(item => item.cardId === 'G023')! : picked.cards[Math.floor(Math.random() * picked.cards.length)];
      const owned = { ownedId: crypto.randomUUID(), cardId: selected.cardId, trainLevel: 0, trainingSpent: 0, source: 'pack' };
      state.ownedCards.push(owned); acquired.push(owned);
    }
    if (christmas) state.christmasPurchases = (state.christmasPurchases ?? 0) + 1;
    if (!christmas) state.pityCounter = acquired.some((item) => ['SR', 'SSR'].includes(card(item.cardId).rarity)) ? 0 : state.pityCounter + 1;
    state.gPoint -= pack.price; state.daily.packsBought++;
    extra = { acquired, guaranteedSanta: santaGuaranteed, pityRemaining: pack.pityCount ? Math.max(0, pack.pityCount - state.pityCounter) : null };
  } else if (action === 'reportBattle') {
    const battleId = String(payload.battleId ?? '');
    if (!/^[a-f0-9-]{20,64}$/i.test(battleId)) throw new Error('対戦結果を確認してください');
    if (state.reportedBattles[battleId]) return state.reportedBattles[battleId];
    const level = Number(payload.cpuLevel);
    const result = String(payload.result);
    if (![1, 2, 3, 4].includes(level) || !['win', 'draw', 'loss'].includes(result)) throw new Error('対戦結果を確認してください');
    if (level === 4 && (!guestChristmas(state)?.active || payload.eventId !== guestEvent?.eventId)) throw new Error('サンタ戦の開催期間を確認してください');
    let awarded = level < 4 && result === 'win' && state.daily.cpuRewards < 3 ? [0, 5, 10, 20][level] : 0;
    if (awarded) state.daily.cpuRewards++;
    if (level < 4 && result === 'win' && !state.firstWinGiven) { awarded += 20; state.firstWinGiven = true; }
    state.gPoint += awarded;
    state.battleHistory.push({ battleId, result, cpuLevel: level, deckMode: String(payload.deckMode ?? 'sample'), awarded, at: new Date().toISOString() });
    extra = { awarded, completedMissions: level < 4 && result === 'win' ? awardMission(state, 'win_battle', 1) : [] };
  } else throw new Error('ゲストではこの機能を利用できません');
  for (const frame of state.frames ?? []) {
    if (frame.equippedOwnedId && !state.ownedCards.some(item => item.ownedId === frame.equippedOwnedId)) frame.equippedOwnedId = '';
  }
  const result = snapshot(state, extra);
  state.processed[requestId] = JSON.parse(JSON.stringify(result)) as EconomyState;
  if (action === 'reportBattle') state.reportedBattles[String(payload.battleId)] = JSON.parse(JSON.stringify(result)) as EconomyState;
  write(state);
  return result;
}
