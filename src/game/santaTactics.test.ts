import { describe, expect, it } from 'vitest';
import { beginRound, createBattle, finishRound, type BattleState } from './battle';
import { santaDecision, santaPublicState, santaTargets } from './santa';
import { CHRISTMAS_FRAME_ID } from '../data/frames';

const config = { initialLife:100, cpuMaxLife:100, cpuTraining:20, damages:{} };
function position(own: string[], enemy: string[]): BattleState {
  const pad = (ids: string[]) => [...ids,...['G001','G002','P003','C008'].filter(id => !ids.includes(id))].slice(0,4);
  const state = createBattle('cpu',config,5,[pad(enemy),pad(own)]);
  ([enemy,own] as const).forEach((ids,side) => {
    const player = state.players[side];
    player.used = player.hand.filter(c => !ids.includes(c.cardId));
    player.hand = player.hand.filter(c => ids.includes(c.cardId));
    if (side === 0) player.hand.forEach(c => { c.revealedTo = [1]; });
  });
  state.round = 5-own.length;
  return state;
}
const id = (state: BattleState, side:0|1, cardId:string) => state.players[side].hand.find(c => c.cardId === cardId)!.instanceId;
const picked = (state: BattleState) => santaDecision(santaPublicState(state),7).id;

describe('サンタの使い分け', () => {
  it('反射されると負ける場面では高い表示火力より貫通での決着を選ぶ', () => {
    const state = position(['C010','C011'],['P001','P003']);
    state.players[0].life = 40; state.players[0].shields = [{mode:'reflect'}]; state.players[1].life = 50;
    expect(picked(state)).toBe(id(state,1,'C010'));
  });
  it('先に鏡を張り、次のラウンドの大技を反射できる順番を選ぶ', () => {
    const state = position(['P010','C011'],['G001','G009']);
    state.players[0].hand.forEach(c => { c.trainLevel = c.cardId === 'G009' ? 20 : 0; });
    state.players[0].forcedCardId = id(state,0,'G001');
    expect(picked(state)).toBe(id(state,1,'P010'));
  });
  it('通常回復を先に使ってからフレームで上限を超える順番を評価する', () => {
    const state = position(['P019','G023'],['G001','G002']);
    state.players[1].life = 80;
    state.players[1].hand.find(c => c.cardId === 'P019')!.trainLevel = 1;
    state.players[1].hand.find(c => c.cardId === 'G023')!.frameId = CHRISTMAS_FRAME_ID;
    expect(picked(state)).toBe(id(state,1,'P019'));
  });
  it('すでに無効なカードではなく、残りの強いSSRを無効化する', () => {
    const state = position(['G012','C011','P010'],['C002','C014','G001']);
    state.players[0].hand.find(c => c.cardId === 'G001')!.nullified = true;
    const target = id(state,0,'C014');
    const reveal = beginRound(state,[id(state,0,'C002'),id(state,1,'G012')]);
    const choices = santaTargets(reveal,9);
    expect(choices[0].targetId).toBe(target);
    expect(() => finishRound(reveal,choices)).not.toThrow();
  });
  it('次の勝負に不利な種類変更はしない', () => {
    const state = position(['P017','G009'],['G001','G002']);
    const reveal = beginRound(state,[id(state,0,'G001'),id(state,1,'P017')]);
    expect(santaTargets(reveal,3)[0]).toEqual({});
  });
  it('次のグーの攻撃が通るよう、相手をチョキに変える', () => {
    const state = position(['P002','G009'],['G001','P003']);
    const target = id(state,0,'P003');
    const reveal = beginRound(state,[id(state,0,'G001'),id(state,1,'P002')]);
    expect(santaTargets(reveal,3)[0].targetId).toBe(target);
  });
  it('交換の片側が先に選ばれていても、その選択を保持して合法な対象を選ぶ', () => {
    const state = position(['P009','G009','C011'],['G001','C008','P003']);
    const prior = [{targetId:id(state,1,'C011')}];
    const reveal = beginRound(state,[id(state,0,'G001'),id(state,1,'P009')]);
    const choices = santaTargets(reveal,3,prior);
    expect(choices[0]).toEqual(prior[0]);
    expect(() => finishRound(reveal,choices)).not.toThrow();
  });
});
