import { expect, it } from 'vitest';
import { beginRound, createBattle, finishRound, type BattleConfig } from './battle';
import { roundRecord } from './roundRecord';
const config: BattleConfig = { initialLife: 100, cpuMaxLife: 100, cpuTraining: 0, damages: {} };
it('records actual damage by recipient, including self-damage, and records recovery separately', () => {
  let state = createBattle('local', config, 1, [['G010','G001','C008','P003'],['C008','G001','P003','P001']]);
  state = finishRound(beginRound(state, [state.players[0].hand[0].instanceId,state.players[1].hand[0].instanceId]), []);
  expect(roundRecord(state.history[0])).toMatchObject({ round: 1, winner: 0, damageTaken: [25, 60], healing: [0, 0], lifeAfter: [75, 40] });
});
it('counts recovery as recovery rather than treating it as negative damage', () => {
  let state = createBattle('local', config, 1, [['G018','G001','C008','P003'],['C008','G001','P003','P001']]);
  state.players[0].life = 80;
  state = finishRound(beginRound(state, [state.players[0].hand[0].instanceId,state.players[1].hand[0].instanceId]), []);
  expect(roundRecord(state.history[0])).toMatchObject({ damageTaken: [0, 15], healing: [10, 0], lifeAfter: [90, 85] });
});
