import type { OnlineView } from './protocol';

export function presentationStep(view: OnlineView | null, openedRound: number, seenRound: number): 'open' | 'result' | null {
  if (!view?.reveal || ['invalid', 'forfeit', 'deck'].includes(view.phase)) return null;
  if (view.round > openedRound) return 'open';
  if (view.phase === 'verify' && view.round > seenRound) return 'result';
  return null;
}

export const resolvedRound = (view: OnlineView) => ['verify', 'final', 'finished'].includes(view.phase);
export const canChooseEffect = (view: OnlineView, openedRound: number) => view.phase === 'target' && view.round <= openedRound;
