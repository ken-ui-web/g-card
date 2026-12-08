import { useEffect, useMemo, useState } from 'react';
import { playSfx } from '../audio/sfx';
import { BattleHistory } from '../components/BattleHistory';
import { Card } from '../components/Card';
import { LoadingState } from '../components/LoadingState';
import { battleCardDefinition, typeLabels, type CardType } from '../data/cards';
import { beginRound, choiceRequests, finishRound, requiredPick, shownDamage, type BattleCard, type BattleState, type PlayerIndex, type RoundChoice } from '../game/battle';
import { chooseCpuCard, chooseCpuTarget, toCpuView } from '../game/cpu';
import { roundRecord } from '../game/roundRecord';
import { santaPublicState } from '../game/santa';
import { replayTower, towerFloors, type TowerBattleStart, type TowerRound } from '../game/tower';
import { loadTowerDraft, saveTowerDraft, type TowerDraft } from './towerStorage';

function BattlePicture({ card, state, side, back = false, hidden = false }: { card: BattleCard; state: BattleState; side: PlayerIndex; back?: boolean; hidden?: boolean }) {
  return <Card card={battleCardDefinition(card.cardId, card.trainLevel)} frameId={card.frameId} side={back ? 'back' : 'front'}
    backType={hidden ? 'unknown' : card.currentType} damage={back ? null : shownDamage(state, side, card)} />;
}

export function TowerArena({ floor, start, saving, onFinish }: {
  floor: number; start: TowerBattleStart; saving: boolean; onFinish: (rounds: TowerRound[]) => void;
}) {
  const cpu = towerFloors[floor - 1];
  const [draft, setDraft] = useState(() => loadTowerDraft(start.id));
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [target, setTarget] = useState('');
  const [type, setType] = useState<CardType>('rock');
  const current = useMemo(() => replayTower(floor, start, draft.rounds), [floor, start, draft.rounds]);
  const shown = useMemo(() => draft.pending ? beginRound(current, draft.pending.picks) : current, [current, draft.pending]);
  const request = draft.opened && draft.pending ? choiceRequests(shown)[draft.pending.choices.length] : undefined;
  const seed = (start.seed ^ Math.imul(current.round, 0x9e3779b9)) >>> 0;
  const log = current.history.at(-1);
  const change = (next: TowerDraft) => {
    try { setDraft(saveTowerDraft(start.id, draft, next)); setError(''); }
    catch (failure) { setError((failure as Error).message); }
  };

  useEffect(() => {
    if (current.outcome !== null || (!draft.pick && !draft.opened) || request?.actor === 0) return;
    let worker: Worker | undefined;
    const fail = () => setError('CPUの処理を再開してください。選んだカードは保存されています。');
    const timer = window.setTimeout(() => {
      try {
        if (!draft.pending && draft.pick) {
          const picked = draft.pick;
          const apply = (id: string) => change({ ...draft, pick: undefined, pending: { picks: [picked, id], choices: [] } });
          const forced = requiredPick(current, 1);
          if (forced) { apply(forced); return; }
          if (cpu.level < 4) { apply(chooseCpuCard(toCpuView(current), cpu.level as 1 | 2 | 3, seed).id); return; }
          worker = new Worker(new URL('../game/santa.worker.ts', import.meta.url), { type: 'module' });
          worker.onmessage = event => { if (event.data.decision) apply(event.data.decision.id); else fail(); worker?.terminate(); };
          worker.onerror = fail;
          worker.postMessage({ state: santaPublicState(current), seed });
          return;
        }
        if (!draft.pending || !draft.opened) return;
        const pending = draft.pending;
        if (!request) {
          const result = finishRound(shown, pending.choices);
          if (result.history.at(-1)?.events.some(event => event.kind === 'damage')) playSfx('damage');
          change({ revision: draft.revision, rounds: [...draft.rounds, pending], summary: true });
          return;
        }
        const add = (choice: RoundChoice) => change({ ...draft, pending: { ...pending, choices: [...pending.choices, choice] } });
        if (cpu.level < 4) {
          const id = request.effect.type === 'changeOpponentType'
            ? chooseCpuTarget(toCpuView(shown), cpu.level as 1 | 2 | 3, seed, request.effect.to).id
            : request.options[0].instanceId;
          add({ targetId: id, to: request.kind === 'own' || request.kind === 'encrypt' ? 'rock' : undefined });
          return;
        }
        worker = new Worker(new URL('../game/santa.worker.ts', import.meta.url), { type: 'module' });
        worker.onmessage = event => {
          const selected = event.data.choices?.[pending.choices.length];
          if (selected) add(selected); else fail();
          worker?.terminate();
        };
        worker.onerror = fail;
        worker.postMessage({ operation: 'targets', state: santaPublicState(shown), seed, priorChoices: pending.choices });
      } catch (failure) { setError((failure as Error).message); }
    }, draft.pick || request ? 260 : 0);
    return () => { window.clearTimeout(timer); worker?.terminate(); };
  }, [current, shown, draft, seed, retry]); // Each saved revision fixes the picks and choices already made.

  const chooseTarget = (id: string) => {
    if (!request || !draft.pending) return;
    const choice = { targetId: id || undefined, to: id && (request.kind === 'own' || request.kind === 'encrypt') ? type : undefined };
    change({ ...draft, pending: { ...draft.pending, choices: [...draft.pending.choices, choice] } });
    setTarget(''); setType('rock');
  };

  const names: [string, string] = ['あなた', cpu.name];
  const own = current.players[0], opponent = current.players[1];
  const targetSide: PlayerIndex = request?.kind === 'own' || request?.kind === 'encrypt' || request?.kind === 'swapOwn' ? 0 : 1;
  return <section className="battle-page tower-arena">
    <div className="battle-heading"><div><p className="eyebrow">タワー {floor}階</p><h1>ラウンド {draft.summary && log ? log.round : current.round} <span>/ 4</span></h1></div><span className="round-pill">{cpu.name}</span></div>
    <div className="life-grid">{shown.players.map((player, side) => <div key={side} className={`life life--${side === 0 ? 'self' : 'other'}`}>
      <div className="life__row"><strong>{names[side]}</strong><span>{player.life} / {player.maxLife}</span></div>
      <div className="life__track"><span style={{ width: `${Math.max(0, Math.min(100, player.life * 100 / player.maxLife))}%`, background: '#3dd68c' }} /></div>
    </div>)}</div>
    {error && <div className="portal-error" role="alert">{error} <button className="button button--ghost" type="button" onClick={() => { setError(''); setRetry(retry + 1); }}>再試行</button></div>}
    {draft.summary && log ? <div className="summary-panel panel">
      <h2>{current.outcome !== null ? current.outcome === 'draw' ? '引き分け' : current.outcome === 0 ? '勝利！' : '敗北' : log.winner === null ? 'あいこ' : `${names[log.winner]}の勝ち`}</h2>
      <div className="summary-cards">{log.cards.map((card, side) => <div className={`summary-cards__entry ${log.winner === side ? 'is-winner' : ''}`} key={side}><BattlePicture card={card} state={current} side={side as PlayerIndex} /><span>{names[side]}</span></div>)}</div>
      <BattleHistory rounds={current.history.map(roundRecord)} names={names} />
      <button className="button button--primary" type="button" disabled={saving} onClick={() => current.outcome === null ? change({ ...draft, summary: false }) : onFinish(draft.rounds)}>{saving ? '結果を保存中…' : current.outcome === null ? '次のラウンドへ' : '結果を確定する'}</button>
    </div> : draft.pending && shown.reveal ? <div className="reveal-panel panel">
      <h2>{draft.opened ? shown.reveal.winner === null ? 'あいこ！' : `${names[shown.reveal.winner]}の勝ち！` : '両者のカードが決まりました'}</h2>
      <div className="summary-cards">{shown.reveal.cards.map((card, side) => <div className="summary-cards__entry" key={side}><BattlePicture card={card} state={shown} side={side as PlayerIndex} back={!draft.opened} hidden={!draft.opened && shown.players[side].encrypted && !card.publicType} /><span>{names[side]}</span></div>)}</div>
      {!draft.opened ? <button className="button button--primary" type="button" onClick={() => { playSfx('flip'); change({ ...draft, opened: true }); }}>カードをオープン</button> : request?.actor === 0 ? <div className="target-panel">
        <h3>{request.kind === 'swapOwn' ? '交換する自分のカードを選ぶ' : request.kind === 'swapOpponent' ? '交換する相手のカードを選ぶ' : '効果の対象を選ぶ'}</h3>
        <div className="back-row">{request.options.map((card) => <button key={card.instanceId} type="button" className="select-card" aria-pressed={target === card.instanceId} onClick={() => setTarget(card.instanceId)}>
          <BattlePicture card={card} state={shown} side={targetSide} back={targetSide === 1 && !card.revealedTo?.includes(0)} hidden={shown.players[targetSide].encrypted && !card.publicType} />
        </button>)}</div>
        {(request.kind === 'own' || request.kind === 'encrypt') && <label>変更する種類 <select value={type} onChange={event => setType(event.target.value as CardType)}>{Object.entries(typeLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>}
        <div className="button-row"><button className="button button--primary" type="button" disabled={!target} onClick={() => chooseTarget(target)}>効果を発動</button>{request.optional && <button className="button button--ghost" type="button" onClick={() => chooseTarget('')}>変更しない</button>}</div>
      </div> : <LoadingState text="カードの効果を処理中" />}
    </div> : <div className="selection-board panel">
      <h3>{cpu.name}の残りカード</h3>
      <div className="back-row">{opponent.hand.map(card => <div className="back-card" key={card.instanceId}><BattlePicture card={card} state={current} side={1} back={!card.revealedTo?.includes(0)} hidden={opponent.encrypted && !card.publicType} /></div>)}</div>
      <div className="board-divider"><span>VS</span></div>
      {draft.pick ? <LoadingState text={`${cpu.name}がカードを選んでいます`} /> : <><h3>あなたのカードを選ぶ</h3><div className="select-grid">{own.hand.map(card => <button className="select-card" type="button" key={card.instanceId}
        disabled={Boolean(requiredPick(current, 0) && requiredPick(current, 0) !== card.instanceId)}
        onClick={() => { playSfx('select'); change({ ...draft, pick: card.instanceId }); }}>
        <BattlePicture card={card} state={current} side={0} back={own.blind} hidden={own.blind} /><strong>{own.blind ? 'ランダムで選択' : battleCardDefinition(card.cardId, card.trainLevel).name}</strong>
      </button>)}</div></>}
    </div>}
  </section>;
}
