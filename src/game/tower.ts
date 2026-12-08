import { getCard, ssrCount } from '../data/cards';
import { trainingCap } from '../data/trainingCaps';
import { beginRound, createBattle, finishRound, type RoundChoice } from './battle';
import { santaDeckEntries } from './santaDecks';

export const towerFloors = [
  { name: 'CPU Lv1', art: 'lv1.webp', theme: '基本のじゃんけん', level: 1, hp: 100, train: 0, cards: ['G001','G002','C002','P003'] },
  { name: '工房の見習い', art: 'tower/floor-02-workshop.webp', theme: '組み合わせ', level: 1, hp: 100, train: 0, cards: ['G006','C003','C016','P001'] },
  { name: 'CPU Lv2', art: 'lv2.webp', theme: '連続攻撃と防御', level: 2, hp: 105, train: 2, cards: ['G018','G007','C008','P005'] },
  { name: 'ドローン偵察員', art: 'tower/floor-04-scout.webp', theme: '毒と情報', level: 2, hp: 105, train: 4, cards: ['G017','C007','C017','P003'] },
  { name: '折り紙の奇術師', art: 'tower/floor-05-origami.webp', theme: '効果封じと種類変更', level: 2, hp: 110, train: 6, cards: ['G012','C006','P001','P017'] },
  { name: 'CPU Lv3', art: 'lv3.webp', theme: '貫通と反射', level: 3, hp: 110, train: 8, cards: ['G009','C010','P010','P004'] },
  { name: 'パワースーツのエース', art: 'tower/floor-07-power-suit.webp', theme: '高火力と効果封じ', level: 3, hp: 115, train: 10, cards: ['G021','G022','C011','P007'] },
  { name: '時間差の策士', art: 'tower/floor-08-tactician.webp', theme: 'リスクと時間差', level: 3, hp: 120, train: 12, cards: ['G010','C013','P008','P015'] },
  { name: 'サンタクロース', art: 'santa.webp', theme: '回復と反撃', level: 4, hp: 125, train: 15, cards: ['G023','C018','P019','P010'] },
  { name: '先生', art: null, theme: '最終決戦', level: 4, hp: 130, train: 20, cards: ['G022','C011','C010','P010'] },
] as const;

export interface TowerCard { ownedId: string; cardId: string; trainLevel: number; frameId?: string }
export interface TowerBattleStart { id: string; deck: number; device: string; seed: number; maxLife: number; player: TowerCard[] }
export interface TowerRound { picks: [string, string]; choices: RoundChoice[] }
export interface TowerRun {
  decks: string[][];
  floor: number;
  lost: number[];
  status: 'active' | 'failed' | 'cleared';
  battle: TowerBattleStart | null;
}
export interface TowerSave {
  revision: number;
  highestFloor: number;
  badge: boolean;
  run: TowerRun | null;
  lastDecks?: string[][];
  lastRequest?: string;
  lastResult?: { id: string; floor: number; outcome: 'win' | 'draw' | 'loss' };
}
export type TowerCommand =
  | { kind: 'register'; decks: string[][] }
  | { kind: 'start'; deck: number; device: string }
  | { kind: 'finish'; battleId: string; device: string; rounds: TowerRound[] }
  | { kind: 'retire' };

export const newTowerSave = (): TowerSave => ({ revision: 0, highestFloor: 0, badge: false, run: null });
export const towerRegistered = (save: TowerSave | null, ownedId: string) =>
  save?.run?.status === 'active' && save.run.decks.some(deck => deck.includes(ownedId));

export function makeTowerBattle(floor: number, start: TowerBattleStart) {
  const cpu = towerFloors[floor - 1];
  const cpuCards = floor === 9 ? santaDeckEntries([...cpu.cards], cpu.train) : cpu.cards.map((cardId, index) => ({
    cardId, ownedId: `tower-cpu-${index}`, trainLevel: getCard(cardId).type === 'rock' ? Math.min(cpu.train, trainingCap(cardId)) : 0,
  }));
  return createBattle('cpu', { initialLife: start.maxLife, cpuMaxLife: cpu.hp, cpuTraining: 0, damages: {} }, start.seed, [start.player, cpuCards]);
}

export function replayTower(floor: number, start: TowerBattleStart, rounds: TowerRound[]) {
  if (!Array.isArray(rounds) || rounds.length > 4) throw new Error('対戦の記録を確認してください');
  return rounds.reduce((state, { picks, choices }) => {
    if (!Array.isArray(picks) || picks.length !== 2 || !Array.isArray(choices) || choices.length > 4) throw new Error('ラウンドの記録を確認してください');
    return finishRound(beginRound(state, picks), choices);
  }, makeTowerBattle(floor, start));
}

function validateTowerDecks(decks: string[][], owned: TowerCard[]) {
  if (!Array.isArray(decks) || decks.length !== 3 || decks.some(deck => !Array.isArray(deck) || deck.length !== 4)) throw new Error('4枚ずつ、3つのデッキを登録してください');
  if (new Set(decks.flat()).size !== 12) throw new Error('同じ所持カードを複数のデッキに入れることはできません');
  const all = new Map(owned.map(card => [card.ownedId, card.cardId]));
  for (const deck of decks) {
    const ids = deck.map(id => all.get(id));
    if (ids.some(id => !id)) throw new Error('手元の所持カードを選び直してください');
    ids.forEach(id => getCard(id!));
    if (ssrCount(ids as string[]) > 1) throw new Error('SSRは各デッキに1枚までです');
  }
}

export function changeTower(save: TowerSave, command: TowerCommand, context: {
  requestId: string; revision: number; seed?: number; owned?: TowerCard[]; maxLife?: number;
}): TowerSave {
  if (save.lastRequest === context.requestId || (command.kind === 'finish' && save.lastResult?.id === command.battleId)) return save;
  if (context.revision !== save.revision) throw new Error('別の画面で挑戦の記録が更新されました。読み直してください');
  const next = { ...save, revision: save.revision + 1, lastRequest: context.requestId };
  const run = save.run;
  if (command.kind === 'register') {
    if (run?.status === 'active') throw new Error('進行中の挑戦を終了してから登録してください');
    validateTowerDecks(command.decks, context.owned ?? []);
    return { ...next, run: { decks: command.decks, floor: 1, lost: [], status: 'active', battle: null } };
  }
  if (run?.status !== 'active') throw new Error('進行中の挑戦がありません');
  if (command.kind === 'retire') return { ...next, run: null, lastDecks: run.decks };
  if (command.kind === 'start') {
    if (run.battle) throw new Error('進行中の対戦を再開してください');
    if (!Number.isInteger(command.deck) || !run.decks[command.deck] || run.lost.includes(command.deck)) throw new Error('使えるデッキを選んでください');
    if (!/^[\w-]{12,80}$/.test(command.device)) throw new Error('端末を確認できません');
    const owned = new Map(context.owned?.map(card => [card.ownedId, card]));
    const player = run.decks[command.deck].map(id => owned.get(id));
    if (player.some(card => !card)) throw new Error('登録したカードが見つかりません。挑戦を登録し直してください');
    const battle = { id: context.requestId, deck: command.deck, device: command.device, seed: context.seed! >>> 0, maxLife: Math.max(1, context.maxLife || 100), player: (player as TowerCard[]).map(({ ownedId, cardId, trainLevel, frameId }) => ({ ownedId, cardId, trainLevel, ...(frameId ? { frameId } : {}) })) };
    return { ...next, highestFloor: Math.max(save.highestFloor, run.floor), run: { ...run, battle } };
  }
  if (command.kind !== 'finish' || !run.battle || run.battle.id !== command.battleId || run.battle.device !== command.device) throw new Error('対戦を開始した端末で再開してください');
  const state = replayTower(run.floor, run.battle, command.rounds);
  if (state.outcome === null) throw new Error('最後のラウンドまで対戦してください');
  const outcome = state.outcome === 0 ? 'win' : state.outcome === 1 ? 'loss' : 'draw';
  const lost = outcome === 'loss' ? [...run.lost, run.battle.deck] : run.lost;
  const cleared = outcome === 'win' && run.floor === towerFloors.length;
  const floor = outcome === 'win' && !cleared ? run.floor + 1 : run.floor;
  return { ...next, badge: save.badge || cleared, highestFloor: Math.max(save.highestFloor, floor), lastResult: { id: run.battle.id, floor: run.floor, outcome },
    run: { ...run, floor, lost, battle: null,
      status: cleared ? 'cleared' : lost.length === 3 ? 'failed' : 'active' } };
}
