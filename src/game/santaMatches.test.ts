import { expect, it } from 'vitest';
import { beginRound, choiceRequests, createBattle, finishRound, type RoundChoice } from './battle';
import { santaDecision, santaPublicState, santaTargets } from './santa';
import { santaDeckEntries, santaDecks } from './santaDecks';
import { chooseCpuCard, nextRandom, toCpuView } from './cpu';

it('全5案が高火力・種類変更・交換・暗号化の相手と合法な対戦を完走する', () => {
  let completed = 0, maxPick = 0, maxTarget = 0;
  const opponents = [['G022','G009','C010','P019'],['P015','P009','P018','C018']];
  for (const deck of santaDecks) for (const ids of opponents) {
    let seed = 123+completed;
    let state = createBattle('cpu',{initialLife:160,cpuMaxLife:160,cpuTraining:0,damages:{}},seed,[santaDeckEntries(ids,20),santaDeckEntries([...deck.cards],20)]);
    while (state.outcome === null) {
      const view = toCpuView({...state,players:[state.players[1],state.players[0]]});
      const enemy = chooseCpuCard(view,3,seed);
      let started = performance.now();
      const santa = santaDecision(santaPublicState(state),seed);
      maxPick = Math.max(maxPick,performance.now()-started);
      expect(state.players[1].hand.some(c => c.instanceId === santa.id)).toBe(true);
      const reveal = beginRound(state,[enemy.id,santa.id]), choices: RoundChoice[] = [];
      for (const request of choiceRequests(reveal)) {
        started = performance.now();
        choices.push(request.actor === 1 ? santaTargets(reveal,seed,choices)[choices.length]
          : {targetId:request.options[0].instanceId,to:'rock'});
        maxTarget = Math.max(maxTarget,performance.now()-started);
      }
      state = finishRound(reveal,choices);
      expect(state.round).toBeLessThanOrEqual(4);
      seed = nextRandom(santa.seed).seed;
    }
    completed++;
  }
  console.info(`Santa presets: ${completed} completed; max pick ${Math.round(maxPick)}ms; max target ${Math.round(maxTarget)}ms`);
  expect(completed).toBe(10);
  expect(maxPick).toBeLessThan(5000);
  expect(maxTarget).toBeLessThan(5000);
},120000);
