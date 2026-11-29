import { expect, it } from 'vitest';
import { getCard } from '../data/cards';
import { deckCommit, pickCommit, stateDigest, type OnlineEntry, type OnlineRoom } from './protocol';
import { deriveView } from './protocolParity.testutil';

it('合成SRの45ダメージ・40回復をブラウザーとGASが同じ対戦として再計算する', async () => {
  const left: OnlineEntry[]=[{cardId:'C018',trainLevel:1},{cardId:'P019',trainLevel:1},{cardId:'G001',trainLevel:0},{cardId:'P001',trainLevel:0}];
  const right: OnlineEntry[]=['P003','G001','C008','P001'].map(cardId=>({cardId,trainLevel:0}));
  const room: OnlineRoom={meta:{battleId:'fused-event',deckMode:'owned',protocolVersion:2,hostUid:'a',guestUid:'b',seed:7,createdAt:1,expiresAt:999999},players:{a:{nickname:'A',maxLife:100,connected:true,lastSeen:1},b:{nickname:'B',maxLife:100,connected:true,lastSeen:1}},decks:{},rounds:{}};
  for(const [uid,entries] of [['a',left],['b',right]] as const)room.decks![uid]={types:entries.map(c=>getCard(c.cardId).type),ssr:entries.map(c=>getCard(c.cardId).rarity==='SSR'),commit:await deckCommit([...entries],uid)};
  const reveal=async(round:number,ai:number,bi:number)=>{room.rounds![round]={commit:{a:await pickCommit(room.meta.battleId,round,ai,'a'),b:await pickCommit(room.meta.battleId,round,bi,'b')},reveal:{a:{index:ai,salt:'a',card:left[ai],currentType:getCard(left[ai].cardId).type,combo:false},b:{index:bi,salt:'b',card:right[bi],currentType:getCard(right[bi].cardId).type,combo:false}}};};
  await reveal(1,0,0);
  const pending=await deriveView(room);expect(pending.phase).toBe('target');
  room.rounds!['1'].choices={a:JSON.stringify([{index:1}])};
  const view=await deriveView(room);expect(view.life).toEqual([100,55]);expect(view.revealDamage?.[0]).toBe(45);
  const hash=await stateDigest(view);room.rounds!['1'].stateHash={a:hash,b:hash};
  // A second independent room damages the gift holder first, allowing a full 40 heal.
  left[0]={cardId:'G001',trainLevel:0};right[0]={cardId:'G009',trainLevel:0};
  room.decks!.a.types[0]='rock';room.decks!.b.types[0]='rock';
  room.rounds={};await reveal(1,2,0); // rock tie: use scissors to receive 40 instead.
  left[2]={cardId:'C008',trainLevel:0};room.decks!.a.types[2]='scissors';room.rounds={};await reveal(1,2,0);
  const hurt=await deriveView(room);expect(hurt.life[0]).toBe(60);
  const digest=await stateDigest(hurt);room.rounds!['1'].stateHash={a:digest,b:digest};
  await reveal(2,1,1);const healed=await deriveView(room);expect(healed.life[0]).toBe(100);
  expect(healed.status?.shields[0]).toContainEqual({mode:'reduce',amount:10});
});
