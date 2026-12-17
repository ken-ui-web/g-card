import type { PlayerCollection } from './collection';
import { guestAction } from './guest';
import { rememberPeriodAccess, type PeriodAccessReceipt } from './periodAccessState';
import { schoolAccessMessage, schoolBlocked, schoolBlockedActions, schoolNow, updateSchoolAccess, updateSchoolRole, type SchoolAccess } from './schoolAccess';
import { clearPlayLimit, markPlayLimitExpired, updatePlayLimit, type PlayLimit } from './playTime';

export interface ApiError {
  code: string;
  message: string;
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: ApiError;
}

export interface Profile {
  nickname: string;
  role: 'student' | 'admin';
  gPoint: number;
  maxLife: number;
  runCount: number;
  pityCounter: number;
}

export interface OwnedCard { fusionUsed?: boolean; frameId?: string; ownedId: string; cardId: string; trainLevel: number; trainingSpent?: number | null; source?: string }
export interface CardMaster { cardId: string; name: string; type: string; rarity: string; image: string; text: string; effects: { type: string; amount?: number }[]; trainingMultiplier: number; trainingBonus: number; shopPrice: number | null; inPack: boolean; active: boolean }
export interface PackMaster { eventId?: string; packId: string; name: string; price: number; cardsPerPack: number; rarityRates: Record<string, number>; cardPool: string[]; pityCount: number; imageKey?: string }
export interface PlayerFrame { frameId: string; acquiredAt: string; equippedOwnedId: string; noticeSeen: boolean }
export interface ChristmasConfig { eventId: string; title: string; startAt: string; endAt: string; published: boolean; knowledgeTestId: string; secondKnowledgeTestId: string; cpuWins: number; cpuLife: number; cpuTraining: number; cpuCards: string[]; packPrice: number; packSize: number; rarityRates: Record<string, number>; cardPool: string[] }
export interface ChristmasEvent extends ChristmasConfig { purchases?: number; active: boolean; preview: boolean; progress: { knowledgeDone: boolean; secondKnowledgeDone: boolean; packPurchased: boolean; cpuWins: number; frameAwarded: boolean } }
export interface PublicShopConfig {
  christmas?: ChristmasEvent | null;
  cards: { cardId: string; shopPrice: number | null; active: boolean; inPack: boolean }[];
  packs: PackMaster[];
  packDailyLimit: number;
  sellPrices: Record<string, number>;
}
export interface BattleDeckConfig { deckId: string; name: string; cardIds: string[]; maxLife: number; rockTrainLevel: number }
export interface MissionState { missionId: string; period: string; condition: string; targetCount: number; reward: number; label: string; progress: number; completed: boolean }
export interface TrainingPolicyNotice { version: string; bonus: number; refund: number; changes: { cardId: string; name: string; from: number; to: number; refund: number }[] }
export interface EconomyState extends PlayerCollection {
  saleProceeds?: number;
  soldCount?: number;
  christmasPurchases?: number;
  fused?: { ownedId: string; added: number; refund: number };
  guaranteedSanta?: boolean;
  frames?: PlayerFrame[];
  christmas?: ChristmasEvent | null;
  gPoint: number;
  runCount: number;
  pityCounter: number;
  maxLife: number;
  ownedCards: OwnedCard[];
  lastDeck: string[];
  missions: MissionState[];
  daily: { cpuRewards: number; onlineRewards?: number; packsBought: number };
  acquired?: OwnedCard[];
  trained?: number;
  awarded?: number;
  pityRemaining?: number | null;
  completedMissions?: { label: string; reward: number }[];
}

// Battle rewards change points/missions, not inventory. Older GAS versions may
// still return the full inventory; accept both during deployment and retries.
export type EconomyUpdate = Omit<EconomyState, 'ownedCards'> & { ownedCards?: OwnedCard[] };

export interface BootstrapData extends PlayerCollection {
  tower?: { published: boolean; badge: boolean };
  christmasPurchases?: number;
  frames?: PlayerFrame[];
  christmas?: ChristmasEvent | null;
  profile: Profile;
  needsNickname: boolean;
  playLimit?: PlayLimit | null;
  loginBonus: { awarded: boolean; amount: number; dailyAmount?: number; weeklyBonus?: number; weekDays?: string[]; weekStart?: string; weeklyAwarded?: boolean; weeklyCompleted?: boolean; completedMissions?: { label: string; reward: number }[] };
  trainingPolicyNotice?: TrainingPolicyNotice | null;
  ownedCards: OwnedCard[];
  cardMaster: CardMaster[];
  lastDeck: string[];
  packs: PackMaster[];
  battleConfig: BattleDeckConfig[];
  missions: MissionState[];
  daily: EconomyState['daily'];
  economy: { enabled: boolean; muscleCostBase: number; muscleCostStep: number; runCostBase: number; runCostStep: number; lifePerRun: number; cpuRewardDailyCap: number; packDailyLimit: number; sellPrices: Record<string, number> };
  learning?: { enabled: boolean };
  unreadTests: number;
  pendingReflections: number;
  online?: { enabled: boolean; rankingEnabled: boolean; rewardDailyCap: number };
}

const sessionKey = 'g-card-session-v1';
export const googleClientId = import.meta.env.VITE_GOOGLE_CLIENT_ID?.trim() ?? '';
const gasUrl = import.meta.env.VITE_GAS_URL?.trim() ?? '';
export const portalConfigured = Boolean(googleClientId && gasUrl);
export const guestSession = 'guest:local';
export const isGuest = (session: string | null): boolean => session === guestSession;

export interface ApiActivity { id: number; action: string; startedAt: number }
let activeApiRequests: ApiActivity[] = [];
let nextActivityId = 0;
const activityListeners = new Set<() => void>();
export const getApiActivity = (): readonly ApiActivity[] => activeApiRequests;
export function subscribeApiActivity(listener: () => void): () => void {
  activityListeners.add(listener);
  return () => { activityListeners.delete(listener); };
}
function beginApiActivity(action: string): () => void {
  const id = ++nextActivityId;
  activeApiRequests = [...activeApiRequests, { id, action, startedAt: Date.now() }];
  activityListeners.forEach((listener) => listener());
  return () => {
    activeApiRequests = activeApiRequests.filter((request) => request.id !== id);
    activityListeners.forEach((listener) => listener());
  };
}

export function savedSession(): string | null {
  try { return localStorage.getItem(sessionKey); } catch { return null; }
}

export function saveSession(session: string | null): void {
  try {
    if (session) localStorage.setItem(sessionKey, session);
    else localStorage.removeItem(sessionKey);
  } catch { /* Private browsing may deny storage; current login still works. */ }
  if (!session || isGuest(session)) clearPlayLimit();
  window.dispatchEvent(new Event('g-card-session-changed'));
}

export async function callApi<T>(action: string, session: string | null, payload: object = {}, requestId: string = crypto.randomUUID()): Promise<T> {
  if (schoolBlockedActions.has(action) && schoolBlocked(session)) {
    throw Object.assign(new Error(schoolAccessMessage), { code: 'SCHOOL_TIME_RESTRICTED' });
  }
  if (isGuest(session)) {
    const data = await guestAction(action, payload as Record<string, unknown>, requestId) as T;
    if (action === 'bootstrap') updateSchoolRole(session!, 'student');
    const frames = (data as { frames?: PlayerFrame[] } | null)?.frames;
    if (frames?.some(frame => !frame.noticeSeen)) window.dispatchEvent(new CustomEvent('g-card-frame-reward', { detail: { frames, session } }));
    return data;
  }
  if (!gasUrl) throw new Error('サーバーの接続先が未設定です');
  const accessRecord = action === 'recordPeriodAccess';
  const towerFlag = action === 'getPublicTower';
  const feedbackCheck = action === 'feedbackEligibility';
  const finishActivity = accessRecord || towerFlag || feedbackCheck ? () => {} : beginApiActivity(action);
  try {
  const body = JSON.stringify({ action, session, requestId, payload });
  // A dashboard refresh is read-only and manually retryable. Do not keep the
  // user waiting through three slow copies of the same historical aggregation.
  const dashboard = action === 'adminDashboard';
  const accessCheck = action === 'getSchoolAccess';
  const maxAttempts = dashboard || accessCheck || accessRecord || towerFlag || feedbackCheck ? 1 : 3;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), accessCheck || accessRecord || towerFlag ? 5000 : dashboard ? 20000 : 30000);
    try {
      const response = await fetch(gasUrl, {
        method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body, signal: controller.signal,
      });
      if (!response.ok) throw new TypeError(`通信エラー ${response.status}`);
      let result: ApiResponse<T>;
      try { result = await response.json() as ApiResponse<T>; }
      catch { throw new TypeError('サーバーの応答形式が正しくありません'); }
      if (!result?.ok || result.data === undefined) {
        const error = new Error(result?.error?.message ?? '処理できませんでした') as Error & { code?: string };
        error.code = result?.error?.code;
        if (error.code === 'SCHOOL_TIME_RESTRICTED') updateSchoolAccess({ enabled: true, serverNow: new Date(schoolNow()).toISOString(), overrideUntil: null });
        if (error.code === 'PLAY_TIME_EXPIRED' && session) markPlayLimitExpired(session);
        throw error;
      }
      const accessData = result.data as { session?: string; periodAccess?: PeriodAccessReceipt | null } | null;
      const accessSession = action === 'login' ? accessData?.session : session;
      if (accessSession) rememberPeriodAccess(accessSession, accessData?.periodAccess);
      const access = (result.data as { schoolAccess?: SchoolAccess } | null)?.schoolAccess;
      if (access) updateSchoolAccess(access);
      if (action === 'getSchoolAccess' || action === 'adminSetSchoolAccess') updateSchoolAccess(result.data as SchoolAccess);
      if (action === 'login') {
        const login = result.data as { session?: string; role?: string; playLimit?: PlayLimit | null };
        if (login.session) updateSchoolRole(login.session, login.role ?? 'student');
        if (login.session) updatePlayLimit(login.session, login.playLimit ?? null);
      } else if ((action === 'bootstrap' || action === 'getBattleMenu' || action === 'getPlayLimit') && session && savedSession() === session) {
        if (action === 'bootstrap') updateSchoolRole(session, (result.data as BootstrapData).profile.role);
        const limit = action === 'getPlayLimit' ? result.data as PlayLimit | null : (result.data as BootstrapData).playLimit ?? null;
        updatePlayLimit(session, limit);
      }
      const frames = (result.data as { frames?: PlayerFrame[] } | null)?.frames;
      if (frames?.some((frame) => !frame.noticeSeen) && session) window.dispatchEvent(new CustomEvent('g-card-frame-reward', { detail: { frames, session } }));
      return result.data;
    } catch (failure) {
      const code = (failure as Error & { code?: string })?.code;
      const busy = code === 'BUSY';
      const recovering = code === 'SAVE_FAILED' && (action === 'sellCard' || action === 'claimCollectionRewards');
      const transient = busy || recovering || failure instanceof TypeError || (failure instanceof DOMException && failure.name === 'AbortError');
      if (!transient) throw failure;
      if (attempt === maxAttempts - 1) {
        if (dashboard) throw new Error('ダッシュボードを取得できませんでした。少し待って「更新」を押してください。');
        if (recovering) throw failure;
        throw busy ? new Error('利用が集中しています。少し待ってからもう一度試してください') : new Error('サーバーと通信できません。接続を確認してもう一度試してください');
      }
      await new Promise((resolve) => window.setTimeout(resolve, 400 * (attempt + 1) + Math.random() * 350));
    } finally {
      window.clearTimeout(timeout);
    }
  }
  throw new Error('サーバーと通信できません');
  } finally {
    finishActivity();
  }
}
