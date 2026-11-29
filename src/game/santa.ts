import { availableCards, type CardType } from '../data/cards';
import { trainingCap } from '../data/trainingCaps';
import { beginRound, choiceRequests, finishRound, requiredPick, type BattleCard, type BattleState, type ChoiceRequest, type PlayerIndex, type RoundChoice } from './battle';
import { nextRandom } from './cpu';

// Neither an unseen enemy face/training level nor the player's pending pick is
// supplied to the worker. Revealed cards and visible status effects are public.
export function santaPublicState(state: BattleState): BattleState {
  const copy = structuredClone(state);
  copy.players[0].startingCardIds = [];
  copy.players[0].hand = copy.players[0].hand.map(card => ({
    ...card,
    ...(!card.revealedTo?.includes(1) ? { cardId: '', trainLevel: 0 } : {}),
    currentType: copy.players[0].encrypted && !card.publicType ? 'rock' : card.currentType,
  }));
  return copy;
}

function value(state: BattleState): number {
  if (state.outcome === 'draw') return 0;
  if (state.outcome !== null) return (state.outcome === 1 ? 10000 : -10000) + state.players[1].life - state.players[0].life;
  return state.players[1].life - state.players[0].life;
}
function options(state: BattleState, side: PlayerIndex): BattleCard[] {
  const forced = requiredPick(state, side);
  return state.players[side].hand.filter(card => !forced || card.instanceId === forced);
}

// Approximate a simultaneous zero-sum game, rather than assuming the opponent
// picks uniformly or always choosing the largest displayed damage.
function solve(matrix: number[][]): { policy: number[]; value: number } {
  const n = matrix.length, m = matrix[0].length;
  if (n === 1) return { policy: [1], value: Math.min(...matrix[0]) };
  // Never retain exploration probability for a strictly dominated move.
  const active = matrix.map((_,i) => i).filter(i => !matrix.some((row,k) => k !== i
    && row.every((v,j) => v >= matrix[i][j]) && row.some((v,j) => v > matrix[i][j])));
  if (active.length < n) {
    const result = solve(active.map(i => matrix[i]));
    return { policy: matrix.map((_,i) => { const index = active.indexOf(i); return index < 0 ? 0 : result.policy[index]; }), value: result.value };
  }
  const ar = Array(n).fill(0), br = Array(m).fill(0), average = Array(n).fill(0);
  const policy = (regret: number[]) => {
    const positive = regret.map(r => Math.max(0, r)), sum = positive.reduce((a,b) => a+b,0);
    return positive.map(r => sum ? r/sum : 1/positive.length);
  };
  for (let step = 0; step < 120; step++) {
    const a = policy(ar), b = policy(br);
    const av = matrix.map(row => row.reduce((sum,v,j) => sum+v*b[j],0));
    const bv = Array.from({length:m},(_,j) => matrix.reduce((sum,row,i) => sum+row[j]*a[i],0));
    const v = av.reduce((sum,x,i) => sum+x*a[i],0);
    for (let i = 0; i < n; i++) { ar[i] += av[i]-v; average[i] += a[i]; }
    for (let j = 0; j < m; j++) br[j] += v-bv[j];
  }
  const a = average.map(x => x/120);
  return { policy: a, value: Math.min(...Array.from({length:m},(_,j) => matrix.reduce((sum,row,i) => sum+row[j]*a[i],0))) };
}

function choiceOptions(request: ChoiceRequest): RoundChoice[] {
  const candidates: RoundChoice[] = request.kind === 'allOpponent'
    ? [{ targetId: request.options[0].instanceId }]
    : request.options.flatMap(card => request.kind === 'own' || request.kind === 'encrypt'
      ? (['rock','scissors','paper'] as CardType[]).map(to => ({ targetId: card.instanceId, to }))
      : [{ targetId: card.instanceId }]);
  if (request.optional) candidates.push({});
  return candidates;
}

// Exclude history and used-card order: two paths with the same remaining game
// share a result. Starting cards stay in the key because combo effects use them.
function stateKey(state: BattleState): string {
  return JSON.stringify([state.round, state.players.map(p => [
    p.life, p.maxLife, p.hand, p.shields, p.poison, p.delayed, p.nextDamage,
    p.encrypted, p.blind, p.forcedCardId, p.startingCardIds,
  ])]);
}
function search() {
  const cache = new Map<string, number>();
  const forecast = (state: BattleState): number => {
    if (state.outcome !== null) return value(state);
    const key = stateKey(state), cached = cache.get(key);
    if (cached !== undefined) return cached;
    const matrix = options(state,1).map(own => options(state,0).map(enemy => resolve(beginRound(state,[enemy.instanceId,own.instanceId]))));
    const result = solve(matrix).value;
    cache.set(key,result);
    return result;
  };
  const resolve = (state: BattleState, prefix: RoundChoice[] = []): number => {
    const requests = choiceRequests(state);
    const complete = (choices: RoundChoice[]): number => {
      const request = requests[choices.length];
      if (!request) return forecast(finishRound(state,choices));
      const values = choiceOptions(request).map(choice => complete([...choices,choice]));
      return request.actor === 1 ? Math.max(...values) : Math.min(...values);
    };
    return complete(prefix);
  };
  return { forecast, resolve };
}

function hypothesize(redacted: BattleState, seed: number): BattleState {
  const state = structuredClone(redacted);
  for (const card of state.players[0].hand) {
    if (!card.cardId) {
      const pool = availableCards.filter(definition => definition.type === card.originalType && (definition.rarity === 'SSR') === (card.rarity === 'SSR'));
      seed = nextRandom(seed).seed;
      const definition = pool[seed % pool.length];
      card.cardId = definition.cardId;
      const cap = trainingCap(definition.cardId);
      card.trainLevel = definition.type === 'rock' ? [0,Math.floor(cap/2),cap][(seed >>> 8)%3]
        : definition.cardId === 'C018' || definition.cardId === 'P019' ? (seed >>> 8)%2 : 0;
    }
    if (state.players[0].encrypted && !card.publicType) {
      seed = nextRandom(seed).seed;
      card.currentType = (['rock','scissors','paper'] as const)[(seed >>> 16)%3];
    }
  }
  state.players[0].startingCardIds = [...state.players[0].used, ...state.players[0].hand].map(card => card.cardId);
  return state;
}

export function santaDecision(redacted: BattleState, seed: number): { id: string; seed: number } {
  const own = options(redacted,1), enemy = options(redacted,0);
  if (own.length === 1) return { id: own[0].instanceId, seed };
  const matrix = own.map(() => enemy.map(() => 0)), samples = 12;
  for (let sample = 0; sample < samples; sample++) {
    seed = nextRandom(seed).seed;
    const state = hypothesize(redacted,seed), planner = search();
    own.forEach((card,i) => enemy.forEach((back,j) => {
      matrix[i][j] += planner.resolve(beginRound(state,[back.instanceId,card.instanceId]))/samples;
    }));
  }
  const mix = solve(matrix), draw = nextRandom(seed);
  let x = draw.value, index = own.length-1;
  for (let i = 0; i < own.length; i++) { x -= mix.policy[i]; if (x <= 0) { index = i; break; } }
  return { id: own[index].instanceId, seed: draw.seed };
}

// Evaluate targets against the remaining rounds too. Complete choice groups
// (including paired swaps) are simulated; actual earlier choices stay fixed.
export function santaTargets(state: BattleState, seed: number, priorChoices: RoundChoice[] = []): RoundChoice[] {
  const redacted = santaPublicState(state), requests = choiceRequests(redacted);
  const worlds = Array.from({length:12},() => {
    seed = nextRandom(seed).seed;
    return { state: hypothesize(redacted,seed), planner: search() };
  });
  const chosen = [...priorChoices];
  for (const request of requests.slice(chosen.length)) {
    let best: RoundChoice = {}, bestValue = request.actor === 1 ? -Infinity : Infinity;
    for (const choice of choiceOptions(request)) {
      const score = worlds.reduce((sum,world) => sum+world.planner.resolve(world.state,[...chosen,choice]),0)/worlds.length;
      if (request.actor === 1 ? score > bestValue : score < bestValue) { best = choice; bestValue = score; }
    }
    chosen.push(best);
  }
  return chosen;
}
