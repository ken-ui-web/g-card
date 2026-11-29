import { santaDecision, santaTargets } from './santa';
import type { BattleState, RoundChoice } from './battle';
self.onmessage = (event: MessageEvent<{ operation?: 'targets'; state: BattleState; seed:number; priorChoices?: RoundChoice[] }>) => {
  try { self.postMessage(event.data.operation === 'targets'
    ? { choices: santaTargets(event.data.state,event.data.seed,event.data.priorChoices) }
    : { decision:santaDecision(event.data.state,event.data.seed) }); }
  catch { self.postMessage({ error:'サンタの思考を再開してください' }); }
};
