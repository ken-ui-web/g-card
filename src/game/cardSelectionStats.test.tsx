import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { battleCardDefinition } from '../data/cards';
import { BattleDeckDock } from '../components/BattleDeckDock';
import { cardSelectionStats } from './cardSelectionStats';
import { defaultSettings } from './settings';
import { beginRound, createBattle, finishRound } from './battle';

it('distinguishes separate owned copies and shows their trained damage in the fixed deck', () => {
  const cards = [battleCardDefinition('G001'), battleCardDefinition('G001', 12), null, null];
  const html = renderToStaticMarkup(<BattleDeckDock visible cards={cards} busy={false} disabled onStart={() => {}} onRemove={() => {}} />);
  expect(html).toContain('筋トレ +0'); expect(html).toContain('筋トレ +12');
  expect(html).toContain('20ダメ'); expect(html).toContain('32ダメ');
});
it('uses real battle damage for training multipliers, the suit bonus and multi-hit totals', () => {
  const stats = cardSelectionStats(battleCardDefinition('G007', 6), 6, defaultSettings);
  expect(stats.summary).toBe('16 × 3回 ＝ 48ダメージ');
  let state = createBattle('local', defaultSettings, 1, [[{cardId:'G007', ownedId:'trained', trainLevel:6}, 'G001', 'P003', 'C008'], ['C002', 'G001', 'P003', 'C008']]);
  state = finishRound(beginRound(state, [state.players[0].hand[0].instanceId, state.players[1].hand[0].instanceId]));
  expect(state.players[1].life).toBe(52);
  expect(cardSelectionStats(battleCardDefinition('G021', 15)).damage).toBe(45);
  expect(cardSelectionStats(battleCardDefinition('G022')).damage).toBe(50);
  expect(cardSelectionStats(battleCardDefinition('G020', 10)).note).toContain('50ダメージ');
});
it('separates fusion from muscle training and explains conditional/non-damage effects', () => {
  expect(cardSelectionStats(battleCardDefinition('C018', 1), 1, defaultSettings)).toMatchObject({ trainingLabel:'合成済み', damage:45 });
  expect(cardSelectionStats(battleCardDefinition('P019', 1), 1, defaultSettings).summary).toBe('HP40回復');
  expect(cardSelectionStats(battleCardDefinition('C016')).note).toContain('げんのう入りなら30');
  expect(cardSelectionStats(battleCardDefinition('P001')).summary).toBe('直接ダメージなし');
  expect(cardSelectionStats(battleCardDefinition('C015')).summary).toBe('相手の残り枚数 × 20ダメージ');
  expect(cardSelectionStats(battleCardDefinition('G023', 20), 20, defaultSettings).summary).toBe('育成後 50ダメージ・HP10回復');
});
