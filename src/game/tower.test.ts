import { expect, it } from 'vitest';
import { beginRound, choiceRequests, finishRound, requiredPick } from './battle';
import { changeTower, makeTowerBattle, newTowerSave, towerFloors, towerRegistered, type TowerBattleStart, type TowerCommand, type TowerRound, type TowerSave } from './tower';

const owned = Array.from({ length: 12 }, (_, i) => ({ ownedId: `card-${i}`, cardId: 'G001', trainLevel: 0 }));
const decks = [owned.slice(0, 4), owned.slice(4, 8), owned.slice(8)].map(deck => deck.map(card => card.ownedId));
const device = 'game-test-device';
const apply = (save: TowerSave, command: TowerCommand, maxLife = 100) => changeTower(save, command, {
  requestId: `test-request-${save.revision}`, revision: save.revision, owned, seed: 14, maxLife,
});

function play(floor: number, start: TowerBattleStart, healLast = false) {
  const rounds: TowerRound[] = [];
  let battle = makeTowerBattle(floor, start);
  while (battle.outcome === null) {
    const [player, cpu] = battle.players;
    const opponent = healLast ? cpu.hand.find(card => card.cardId !== 'P003') ?? cpu.hand[0] : cpu.hand[0];
    const picks: TowerRound['picks'] = [requiredPick(battle, 0) ?? player.hand[0].instanceId, requiredPick(battle, 1) ?? opponent.instanceId];
    const shown = beginRound(battle, picks);
    const choices = choiceRequests(shown).map(request => ({ targetId: request.options[0].instanceId, to: 'rock' as const }));
    battle = finishRound(shown, choices);
    rounds.push({ picks, choices });
  }
  return rounds;
}

it('requires 12 distinct owned cards and caps each deck at one SSR', () => {
  expect(() => apply(newTowerSave(), { kind: 'register', decks: [decks[0], decks[0], decks[2]] })).toThrow(/同じ所持カード/);
  const ssr = owned.map((card, i) => i < 2 ? { ...card, cardId: 'C014' } : card);
  expect(() => changeTower(newTowerSave(), { kind: 'register', decks }, { owned: ssr, requestId: 'test', revision: 0 })).toThrow(/SSR/);
  const save = apply(newTowerSave(), { kind: 'register', decks });
  expect(towerRegistered(save, owned[0].ownedId)).toBe(true);
  expect(towerRegistered(apply(save, { kind: 'retire' }), owned[0].ownedId)).toBeFalsy();
});

it('keeps a deck after a draw, blocks defeated decks and keeps the highest floor', () => {
  let save = apply(newTowerSave(), { kind: 'register', decks });
  save = apply(save, { kind: 'start', deck: 0, device });
  let start = save.run!.battle!;
  save = apply(save, { kind: 'finish', battleId: start.id, device, rounds: play(1, start, true) });
  expect(save.lastResult?.outcome).toBe('draw');
  expect(save.run?.lost).toEqual([]);
  for (let deck = 0; deck < 3; deck++) {
    save = apply(save, { kind: 'start', deck, device }, 1);
    start = save.run!.battle!;
    save = apply(save, { kind: 'finish', battleId: start.id, device, rounds: play(1, start) });
    expect(save.run?.lost).toHaveLength(deck + 1);
    expect(() => apply(save, { kind: 'start', deck, device })).toThrow();
  }
  expect(save.run?.status).toBe('failed');
  expect(save.highestFloor).toBe(1);
});

it('advances all ten floors and persists the badge across another run', () => {
  let save = apply(newTowerSave(), { kind: 'register', decks });
  for (let floor = 1; floor <= towerFloors.length; floor++) {
    save = apply(save, { kind: 'start', deck: 0, device }, 1000);
    const start = save.run!.battle!;
    expect(() => apply(save, { kind: 'finish', battleId: start.id, device, rounds: [] })).toThrow(/最後のラウンド/);
    const finish = { kind: 'finish', battleId: start.id, device, rounds: play(floor, start) } as const;
    expect(() => apply(save, { ...finish, device: 'different-device' })).toThrow(/開始した端末/);
    save = apply(save, finish);
    expect(apply(save, finish)).toBe(save);
    expect(save.lastResult).toMatchObject({ floor, outcome: 'win' });
  }
  expect(save.run?.status).toBe('cleared');
  expect(save.badge).toBe(true);
  expect(save.highestFloor).toBe(10);
  save = apply(save, { kind: 'register', decks });
  save = apply(save, { kind: 'retire' });
  expect(save).toMatchObject({ badge: true, highestFloor: 10, run: null, lastDecks: decks });
});
