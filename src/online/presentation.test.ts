import { expect, it } from 'vitest';
import { canChooseEffect, presentationStep } from './presentation';
import { phaseSeconds } from './presence';
import type { OnlineView } from './protocol';

const view = { phase: 'target', round: 1, reveal: [{ index: 0 }, { index: 0 }], winner: 0, targetOwner: 0 } as OnlineView;
it('opens a choice-effect round before allowing target selection, then shows the resolved result', () => {
  expect(presentationStep(view, 0, 0)).toBe('open');
  expect(canChooseEffect(view, 0)).toBe(false);
  expect(presentationStep(view, 1, 0)).toBeNull();
  expect(canChooseEffect(view, 1)).toBe(true);
  expect(presentationStep({ ...view, phase: 'verify' }, 1, 0)).toBe('result');
  expect(presentationStep({ ...view, phase: 'verify' }, 1, 1)).toBeNull();
});
it('opens direct-damage rounds too and pauses the choice clock during the reveal', () => {
  expect(presentationStep({ ...view, phase: 'verify' }, 0, 0)).toBe('open');
  const clock = { key: '', since: 0, pausedAt: null };
  phaseSeconds(clock, 'target-0', 1000, true);
  phaseSeconds(clock, 'target-0', 30000, true);
  expect(phaseSeconds(clock, 'target-0', 31000, false)).toBe(0);
  expect(phaseSeconds(clock, 'target-0', 41000, false)).toBe(10);
  expect(phaseSeconds(clock, 'target-1', 42000, false)).toBe(0);
});
