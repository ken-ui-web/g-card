import { describe, expect, it } from 'vitest';
import { beginRound, createBattle, finishRound, shownDamage } from './battle';
import { defaultSettings } from './settings';
import { battleCardDefinition } from '../data/cards';
import { fusionPreview } from '../data/fusion';

describe('限定カードの合成と実戦', () => {
  it('サンタは8+12、上限直前は残り回数だけ、合成済みは一度限り', () => {
    expect(fusionPreview({ownedId:'a',cardId:'G023',trainLevel:8})).toMatchObject({after:20,added:12,wasted:0});
    expect(fusionPreview({ownedId:'a',cardId:'G023',trainLevel:15})).toMatchObject({after:20,added:5,wasted:7});
    expect(fusionPreview({ownedId:'a',cardId:'G023',trainLevel:12,fusionUsed:true})?.used).toBe(true);
  });
  it('合成スノーブレードの45ダメージと効果無効が通常の設定でも反映される', () => {
    const entry={cardId:'C018',ownedId:'ice',trainLevel:1};
    let state=createBattle('local',defaultSettings,1,[[entry,'G001','C008','P001'],['P003','G001','G002','P001']]);
    const ice=state.players[0].hand.find(c=>c.cardId==='C018')!, paper=state.players[1].hand.find(c=>c.cardId==='P003')!;
    expect(ice.trainLevel).toBe(1);expect(shownDamage(state,0,ice)).toBe(45);
    state=beginRound(state,[ice.instanceId,paper.instanceId]);
    const target=state.players[1].hand.find(c=>c.instanceId!==paper.instanceId)!;
    state=finishRound(state,[{targetId:target.instanceId}]);
    expect(state.players[1].life).toBe(55);
    expect(state.players[1].hand.find(c=>c.instanceId===target.instanceId)?.nullified).toBe(true);
  });
  it('合成プレゼントは40回復、次の10軽減を維持し、最大HPを超えない', () => {
    let state=createBattle('local',defaultSettings,1,[[{cardId:'P019',ownedId:'gift',trainLevel:1},'G001','C008','P001'],['G001','G002','C008','P001']]);
    state.players[0].life=50;
    const gift=state.players[0].hand.find(c=>c.cardId==='P019')!, rock=state.players[1].hand.find(c=>c.cardId==='G001')!;
    state=finishRound(beginRound(state,[gift.instanceId,rock.instanceId]),[]);
    expect(state.players[0].life).toBe(90);expect(state.players[0].shields).toContainEqual({mode:'reduce',amount:10});
    expect(battleCardDefinition('P019',1).text).toContain('40');
  });
});
