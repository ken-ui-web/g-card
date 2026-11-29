import { describe, expect, it } from 'vitest';
import { santaDeck, santaDeckEntries, santaDecks } from './santaDecks';
import { getCard, ssrCount } from '../data/cards';
import { createBattle, finalDamage } from './battle';
import { CHRISTMAS_FRAME_ID } from '../data/frames';

describe('サンタの5種類のデッキ', () => {
  it('指定された5組を、その組のまま30/20/30/10/10で抽選する', () => {
    expect(santaDecks.map(d => [d.id,d.weight,d.cards])).toEqual([
      ['4',30,['G023','G012','C011','P010']], ['2',20,['G023','G012','C018','P019']],
      ['1',30,['G023','G009','C018','P019']], ['5',10,['G023','G009','C010','P010']],
      ['3',10,['G023','C018','P019','P010']],
    ]);
    let seed = 123456789;
    const counts: Record<string,number> = {};
    for (let i = 0; i < 100000; i++) {
      const result = santaDeck(seed); seed = result.seed;
      expect(result.ids).toEqual(santaDecks.find(d => d.id === result.id)!.cards);
      counts[result.id] = (counts[result.id] ?? 0)+1;
    }
    for (const deck of santaDecks) expect(Math.abs(counts[deck.id]/1000-deck.weight)).toBeLessThan(.5);
  });
  it('全案にサンタとフレーム1枚を固定し、筋トレ上限と合成済みSRを対戦に反映する', () => {
    const config = { initialLife:160, cpuMaxLife:160, cpuTraining:0, damages:{} };
    for (const deck of santaDecks) {
      expect(ssrCount([...deck.cards])).toBe(1);
      const state = createBattle('cpu',config,1,[['G001','G002','C008','P003'],santaDeckEntries([...deck.cards],20)]);
      const hand = state.players[1].hand;
      expect(hand.filter(c => c.frameId)).toHaveLength(1);
      expect(hand.find(c => c.cardId === 'G023')).toMatchObject({ frameId:CHRISTMAS_FRAME_ID, trainLevel:20 });
      for (const card of hand) {
        if (card.cardId === 'C018') expect(finalDamage(card,config)).toBe(45);
        if (card.cardId === 'P019') expect(card.trainLevel).toBe(1);
        expect(getCard(card.cardId)).toBeDefined();
      }
    }
    const entries = santaDeckEntries(['G023','G007','C018','P019'],0);
    expect(entries[0]).toMatchObject({trainLevel:0});
    expect(santaDeckEntries(['G007'],20)[0]).toMatchObject({trainLevel:6});
  });
});
