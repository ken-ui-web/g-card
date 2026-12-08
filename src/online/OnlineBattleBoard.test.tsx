import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { OnlineBattleBoard } from './OnlineBattleBoard';
import { OnlineEffectPicker } from './OnlineEffectPicker';
import { LocalEffectHands } from '../components/EffectHands';
import { beginRound, choiceRequests, createBattle } from '../game/battle';
import type { OnlineEntry, OnlineView } from './protocol';

const entries: OnlineEntry[] = ['G001', 'G002', 'C008', 'P001'].map((cardId) => ({ cardId, trainLevel: 0 }));
const view: OnlineView = {
  phase: 'select', round: 1, life: [100, 100], maxLife: [100, 100],
  types: [['rock', 'rock', 'scissors', 'paper'], ['rock', 'scissors', 'paper', 'rock']],
  ssr: [[false, false, false, false], [false, false, false, false]],
  used: [[], []], events: [], outcome: null,
};

describe('オンライン対戦画面', () => {
  it('合成済みSRは画像内と説明の両方に45ダメージ・40回復を表示する', () => {
    const fused: OnlineEntry[] = [{cardId:'C018',trainLevel:1},{cardId:'P019',trainLevel:1},entries[0],entries[1]];
    const html = renderToStaticMarkup(<OnlineBattleBoard view={view} side={0} entries={fused} opponentName="相手" busy={false} waiting={false} onPick={() => {}} />);
    expect(html).toContain('45ダメージを与え、');
    expect(html).toContain('HPを40回復する');
    expect(html).toContain('45ダメージ＋相手の残りカード1枚');
    expect((html.match(/class="fusion-label"/g) ?? []).length).toBe(2);
  });
  it('オフラインと同じ配置で相手の裏面4枚と自分の選択カードを表示する', () => {
    const html = renderToStaticMarkup(<OnlineBattleBoard view={view} side={0} entries={entries} opponentName="相手" busy={false} waiting={false} onPick={() => {}} />);
    expect(html).toContain('class="selection-board panel"');
    expect(html).toContain('class="back-row"');
    expect((html.match(/card--back/g) ?? [])).toHaveLength(4);
    expect((html.match(/class="select-card"/g) ?? [])).toHaveLength(4);
    expect(html.indexOf('class="back-row"')).toBeLessThan(html.indexOf('class="select-grid"'));
  });

  it('残り1枚でも裏面を表示し、自分の最後のカードを出せる', () => {
    const finalView: OnlineView = { ...view, round: 4, used: [[0, 1, 2], [0, 1, 2]] };
    const html = renderToStaticMarkup(<OnlineBattleBoard view={finalView} side={0} entries={entries} opponentName="相手" busy={false} waiting={false} onPick={() => {}} />);
    expect((html.match(/card--back/g) ?? [])).toHaveLength(1);
    expect(html).toContain('最後の1枚');
    expect(html).toContain('オープン！');
  });

  it('効果選択では使用済みのカードを外し、双方の残りカードと選択対象を表示する', () => {
    const target: OnlineView = {
      ...view, phase: 'target', targetOwner: 0, used: [[0], [0]],
      hidden: [[false, false, false, false], [false, true, false, false]],
      targetRequests: [{ actor: 0, kind: 'opponent', options: [1, 2, 3], optional: true, effectType: 'changeOpponentType' }],
    };
    const html = renderToStaticMarkup(<OnlineEffectPicker view={target} side={0} entries={entries} legacy={false}
      selected={[1]} onSelect={() => {}} type="rock" onType={() => {}} onSubmit={() => {}} busy={false} />);
    expect((html.match(/card--back/g) ?? [])).toHaveLength(6);
    expect((html.match(/class="effect-hand-card" aria-pressed=/g) ?? [])).toHaveLength(3);
    expect(html).toContain('2番 種類不明');
    expect(html).toContain('aria-pressed="true"');
    expect(html).toContain('変更しない');
    expect(html).not.toContain('1番');
  });

  it('入れ替えは双方から選べて、相手の選択を待つ側には操作を出さない', () => {
    const swap: OnlineView = {
      ...view, phase: 'target', targetOwner: 0, used: [[0], [0]],
      targetRequests: [
        { actor: 0, kind: 'swapOwn', options: [1, 2, 3], effectType: 'swapCards' },
        { actor: 0, kind: 'swapOpponent', options: [1, 2, 3], effectType: 'swapCards' },
      ],
    };
    const markup = (side: 0 | 1) => renderToStaticMarkup(<OnlineEffectPicker view={swap} side={side} entries={entries}
      legacy={false} selected={[1, 3]} onSelect={() => {}} type="rock" onType={() => {}} onSubmit={() => {}} busy={false} />);
    expect((markup(0).match(/aria-pressed="true"/g) ?? [])).toHaveLength(2);
    const waiting = markup(1);
    expect((waiting.match(/card--back/g) ?? [])).toHaveLength(6);
    expect(waiting).toContain('相手が対象を選んでいます');
    expect(waiting).not.toContain('<button');
  });

  it('端末対戦では対象を決めるプレイヤーの視点を使い、公開済みの相手カードだけ表面にする', () => {
    const state = createBattle('local', { initialLife: 100, cpuMaxLife: 100, cpuTraining: 0, damages: {} }, 1,
      [['G001', 'G002', 'C008', 'P003'], ['P001', 'G001', 'C002', 'P003']]);
    const shown = beginRound(state, [state.players[0].hand[0].instanceId, state.players[1].hand[0].instanceId]);
    shown.players[0].encrypted = true;
    shown.players[0].hand[0].revealedTo = [1];
    const request = choiceRequests(shown)[0];
    expect(request.actor).toBe(1);
    const html = renderToStaticMarkup(<LocalEffectHands players={shown.players} viewer={request.actor} request={request}
      selected={request.options[0].instanceId} onSelect={() => {}} />);
    expect((html.match(/card--back/g) ?? [])).toHaveLength(5);
    expect((html.match(/card--front/g) ?? [])).toHaveLength(1);
    expect((html.match(/class="effect-hand-card" aria-pressed=/g) ?? [])).toHaveLength(3);
    expect(html).toContain('2番 種類不明');
  });
});
