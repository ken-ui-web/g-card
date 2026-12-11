import { expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { BattleHistory } from './BattleHistory';
import type { RoundRecord } from '../game/roundRecord';
it('shows four round slots with damage/recovery and marks an early finish as unplayed', () => {
  const record: RoundRecord = { round: 1, cards: ['G018','C008'], types: ['rock','scissors'], winner: 0, damageTaken: [0,15], healing: [10,0], lifeAfter: [100,85] };
  const html = renderToStaticMarkup(<BattleHistory rounds={[record]} names={['あなた','相手']} />);
  expect((html.match(/未実施/g) || [])).toHaveLength(3);
  expect(html).toContain('人力発電'); expect(html).toContain('あなたの勝ち');
  expect(html).toContain('class="battle-history__heal">+10');
  expect(html).toContain('class="battle-history__damage">−15');
  expect(html).toContain('card-previews');
  const guest = renderToStaticMarkup(<BattleHistory rounds={[record]} names={['ホスト','あなた']} side={1} />);
  expect(guest.indexOf('火縄銃')).toBeLessThan(guest.indexOf('人力発電'));
  expect(guest).toContain('is-loss');
});
