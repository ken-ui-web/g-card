import { useEffect, useRef, useState } from 'react';
import { BrandIdentity } from '../components/BrandIdentity';
import { BattleCardStats } from '../components/BattleCardStats';
import { Card } from '../components/Card';
import { LoadingState } from '../components/LoadingState';
import { SoundToggle } from '../components/SoundToggle';
import { compareCards } from '../data/cardOrder';
import { battleCardDefinition, cardById, typeLabels, type CardType } from '../data/cards';
import type { TowerCommand, TowerRound, TowerRun } from '../game/tower';
import { initialOnlineSelection as initialOwnedSelection } from '../online/selection';
import { isGuest, savedSession, type OwnedCard } from './api';
import { TowerArena } from './TowerArena';
import { TowerBadge } from './TowerBadge';
import { TowerChallenge, TowerFloorProgress } from './TowerChallenge';
import { getTower, sendTowerCommand, towerInventory, type TowerStatus } from './towerApi';
import { clearTowerDraft, towerDevice } from './towerStorage';
import './tower.css';

const towerWordmark = `${import.meta.env.BASE_URL}images/tower/tower-wordmark.webp?v=${import.meta.env.VITE_BUILD_VERSION || 'dev'}`;
const seenResultKey = 'g-card-tower-seen-result';

function TowerRunResult({ run, highest, preview, onClose }: {
  run: TowerRun;
  highest: number;
  preview: boolean;
  onClose: () => void;
}) {
  const title = useRef<HTMLHeadingElement>(null);
  const cleared = run.status === 'cleared';
  useEffect(() => { title.current?.focus(); }, []);
  return <section className={`tower-panel tower-run-result ${cleared ? 'tower-clear' : 'tower-defeat'}`} aria-labelledby="tower-run-result-title">
    <p className="eyebrow">タワーモード</p>
    <h1 id="tower-run-result-title" tabIndex={-1} ref={title}>{cleared ? 'タワー10階制覇！' : '今回の挑戦は終了'}</h1>
    {cleared ? <TowerBadge reward /> : <p>3つのデッキがすべて敗北しました。</p>}
    <dl>
      {cleared ? <>
        <div><dt>クリアした階</dt><dd>{run.floor} / 10階</dd></div>
        <div><dt>残ったデッキ</dt><dd>{run.decks.length - run.lost.length} / {run.decks.length}</dd></div>
      </> : <>
        <div><dt>今回の到達</dt><dd>{run.floor}階</dd></div>
        <div><dt>最高到達</dt><dd>{highest}階</dd></div>
      </>}
    </dl>
    <p>{cleared ? preview ? '先生用プレビューでの制覇記録です。' : 'Gバッジはホームでいつでも確認できます。'
      : '次は登録済みの3デッキで、1階から挑戦できます。'}</p>
    <button type="button" className="button button--primary" onClick={onClose}>デッキ登録へ戻る</button>
  </section>;
}

function DeckRegistration({ cards, savedDeck, previousDecks, busy, onRegister }: {
  cards: OwnedCard[];
  savedDeck: string[];
  previousDecks?: string[][];
  busy: boolean;
  onRegister: (decks: string[][]) => void;
}) {
  const owned = new Map(cards.map(card => [card.ownedId, card]));
  const [decks, setDecks] = useState<string[][]>(() => previousDecks
    ? previousDecks.map(deck => deck.filter(id => owned.has(id)))
    : [initialOwnedSelection(cards.map(card => ({ ...card, id: card.ownedId })), savedDeck), [], []]);
  const [active, setActive] = useState(0);
  const [filter, setFilter] = useState<CardType | 'all'>('all');
  const [message, setMessage] = useState('');
  const editor = useRef<HTMLDialogElement>(null);
  const used = new Set(decks.flat());
  const options = cards.filter(({ cardId }) => cardById[cardId] && (filter === 'all' || cardById[cardId].type === filter))
    .sort((a, b) => compareCards(cardById[a.cardId], cardById[b.cardId]) || b.trainLevel - a.trainLevel);
  const change = (index: number, ids: string[]) => { setMessage(''); setDecks(current => current.map((deck, i) => i === index ? ids : deck)); };
  const edit = (index: number) => {
    setActive(index); setFilter('all'); setMessage('');
    editor.current?.showModal();
  };
  const add = (card: OwnedCard) => {
    if (decks[active].length >= 4) { setMessage('デッキに入れるには、上の枠から1枚外してください。'); return; }
    const definition = cardById[card.cardId];
    if (definition.rarity === 'SSR' && decks[active].some(id => cardById[owned.get(id)!.cardId].rarity === 'SSR')) { setMessage('SSRは各デッキに1枚までです。'); return; }
    change(active, [...decks[active], card.ownedId]);
  };
  const portrait = (item: OwnedCard) => <Card card={battleCardDefinition(item.cardId, item.trainLevel, item.fusionUsed)} frameId={item.frameId} preview />;
  return <section className="tower-panel tower-registration" aria-labelledby="tower-registration-title">
    <h2 id="tower-registration-title">3つのデッキを登録</h2>
    <p className="tower-registration-hint">デッキを選んで編集 · 各4枚、SSRは1枚まで</p>
    <ul className="tower-registration-decks">{decks.map((deck, index) => <li key={index} className="tower-deck-row">
      <button type="button" className="tower-deck-label" disabled={busy} onClick={() => edit(index)}
        aria-label={`デッキ ${index + 1} を編集、${deck.length}/4枚`} aria-haspopup="dialog"
        aria-description={deck.flatMap(id => { const item = owned.get(id); return item ? [cardById[item.cardId].name] : []; }).join('、') || undefined}>
        <strong>デッキ {index + 1}</strong><small>{deck.length}/4</small>
      </button>
      <div className="tower-preview-slots" aria-hidden="true">{Array.from({ length: 4 }, (_, i) => {
        const item = owned.get(deck[i]);
        return <div key={i} className={item ? 'tower-preview-card' : 'tower-empty-card'}>{item && portrait(item)}</div>;
      })}</div>
    </li>)}</ul>
    <button type="button" className="button button--primary tower-register-action" disabled={busy || used.size !== 12} onClick={() => onRegister(decks)}>{busy ? '登録中…' : 'この3デッキで挑戦'}</button>
    {cards.length < 12 && <p className="economy-message">挑戦には所持カードが12枚必要です。現在 {cards.length} 枚。 <a href="#/shop">カード購入へ</a></p>}
    <dialog ref={editor} className="tower-panel tower-deck-dialog" aria-labelledby="tower-editor-title">
      <div className="tower-dock">
        <div className="tower-toolbar"><h2 id="tower-editor-title">デッキ {active + 1} を編集</h2><button type="button" className="button button--ghost" autoFocus onClick={() => editor.current?.close()}>デッキ一覧へ</button></div>
        <div className="tower-deck-slots" aria-label="選択中のカード">{Array.from({ length: 4 }, (_, i) => {
          const id = decks[active][i], item = id && owned.get(id);
          return item ? <button key={i} type="button" className="tower-slot" aria-label={`${cardById[item.cardId].name}を外す`} onClick={() => change(active, decks[active].filter(value => value !== id))}>
            {portrait(item)}<span>{cardById[item.cardId].name} ×</span>
          </button> : <div className="tower-slot tower-slot--empty" key={i}>空き</div>;
        })}</div>
        <div className="tower-tabs" aria-label="カードの種類">{(['all','rock','scissors','paper'] as const).map(value => <button key={value} type="button" className="button button--ghost" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? 'すべて' : typeLabels[value]}</button>)}</div>
        {message && <p role="status" className="economy-message">{message}</p>}
      </div>
      <div className="select-grid tower-card-picker">{options.map(item => {
        const card = battleCardDefinition(item.cardId, item.trainLevel, item.fusionUsed);
        const index = decks.findIndex(deck => deck.includes(item.ownedId));
        return <button key={item.ownedId} type="button" className="select-card" disabled={index !== -1} onClick={() => add(item)}>
          <Card card={card} frameId={item.frameId} preview /><strong>{card.name} <b className={`economy-rarity economy-rarity--${card.rarity.toLowerCase()}`}>{card.rarity}</b></strong>
          <BattleCardStats card={card} /><span>{index === -1 ? 'デッキに入れる' : `デッキ ${index + 1} に登録済み`}</span>
        </button>;
      })}</div>
    </dialog>
  </section>;
}

export function TowerPage({ preview }: { preview: boolean }) {
  const session = savedSession();
  const [status, setStatus] = useState<TowerStatus | null>(null);
  const [inventory, setInventory] = useState<{ cards: OwnedCard[]; savedDeck: string[] } | null>(null);
  const [playing, setPlaying] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [reload, setReload] = useState(0);
  const [seenResult, setSeenResult] = useState(() => {
    try { return sessionStorage.getItem(seenResultKey) ?? sessionStorage.getItem('g-card-tower-seen-defeat'); }
    catch { return null; }
  });
  const changing = useRef(false);
  const save = status?.save;
  const run = save?.run;
  const open = Boolean(status && (status.published || preview));
  const editing = open && run?.status !== 'active';

  useEffect(() => {
    if (!session) return;
    let cancelled = false;
    void getTower(session, preview).then(next => { if (!cancelled) setStatus(next); }).catch((failure: Error) => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; };
  }, [session, preview, reload]);
  useEffect(() => {
    if (!session || !open || playing) return;
    let cancelled = false;
    void towerInventory(session).then(data => {
      if (!cancelled) setInventory({ cards: data.ownedCards.filter(card => cardById[card.cardId]), savedDeck: data.lastDeck });
    })
      .catch((failure: Error) => { if (!cancelled) setError(failure.message); });
    return () => { cancelled = true; };
  }, [session, open, playing, editing, reload]);

  const send = async (command: TowerCommand) => {
    if (!session || !save || changing.current) return null;
    changing.current = true;
    setBusy(true); setError('');
    try {
      const next = await sendTowerCommand(session, preview, save, command);
      setStatus(next);
      if (command.kind === 'finish' || command.kind === 'retire') {
        if (run?.battle) clearTowerDraft(run.battle.id);
        setPlaying(false);
      }
      if (command.kind === 'start' && next.save.run?.battle) setPlaying(true);
      return next.save;
    } catch (failure) {
      const reason = failure as Error & { code?: string };
      setError(reason.message);
      if (reason.code === 'TOWER_CLOSED') { setStatus({ published: false, save }); setPlaying(false); }
      return null;
    } finally { changing.current = false; setBusy(false); }
  };
  const withDevice = (use: (device: string) => void) => {
    try { use(towerDevice()); }
    catch (failure) { setError((failure as Error).message || '端末に対戦を保存できません'); }
  };
  const resume = () => withDevice(device => {
    if (run?.battle?.device !== device) { setError('対戦を開始した端末で再開してください。'); return; }
    setPlaying(true); setError('');
  });
  const finish = (rounds: TowerRound[]) => withDevice(device => {
    if (run?.battle) void send({ kind: 'finish', battleId: run.battle.id, device, rounds });
  });
  const retire = () => {
    if (window.confirm('この挑戦をリタイアしますか？ 次は1階から挑戦します。登録デッキ・最高到達階・Gバッジは残ります。')) void send({ kind: 'retire' });
  };

  const last = save?.lastResult;
  const showRunResult = run && run.status !== 'active' && last && seenResult !== last.id;
  const closeRunResult = () => {
    if (!last) return;
    setSeenResult(last.id);
    try { sessionStorage.setItem(seenResultKey, last.id); }
    catch { /* The in-memory state still dismisses the result. */ }
  };
  const choosing = open && !playing && run?.status === 'active';
  return <main className="app-shell portal-shell tower-shell">
    <header className="app-header tower-header"><div className="tower-header-brand"><BrandIdentity />{choosing && <span>タワーモード</span>}</div><nav>{playing && <button type="button" className="text-link" onClick={() => setPlaying(false)}>中断して戻る</button>}<a className="text-link" href={preview ? '#/admin' : '#/home'}>{preview ? '管理者画面' : 'ホーム'}</a><SoundToggle /></nav></header>
    {preview && open && <p className="tower-preview">先生用プレビュー · この端末にテスト進行を保存しています</p>}
    {error && <div className="portal-error" role="alert">{error}<button type="button" className="button button--ghost" disabled={busy} onClick={() => { setError(''); setReload(reload + 1); }}>読み直す</button></div>}
    {!session ? <section className="panel tower-intro"><h1>タワーモード</h1><p>ログインして挑戦できます。</p><a className="button button--primary" href="#/home">ログインへ</a></section>
      : !status ? !error && <LoadingState text="タワーの記録を読み込み中" />
      : !open ? <section className="panel tower-intro"><h1>タワーモード</h1><p>タワーは現在公開されていません。</p>{run?.status === 'active' && <button className="button button--ghost" type="button" disabled={busy} onClick={retire}>保存中の挑戦をリタイア</button>}</section>
      : playing && run?.battle ? <TowerArena key={run.battle.id} floor={run.floor} start={run.battle} saving={busy} onFinish={finish} />
      : showRunResult ? <TowerRunResult run={run} highest={save.highestFloor} preview={preview} onClose={closeRunResult} />
      : choosing ? <TowerChallenge run={run} owned={new Map(inventory?.cards.map(card => [card.ownedId, card]))} last={last} busy={busy}
        onStart={deck => withDevice(device => void send({ kind: 'start', deck, device }))} onResume={resume} onRetire={retire} />
      : <div className="tower-landing">
        <section className="tower-hero" aria-label="タワーモードの進み具合">
          <div className="tower-hero-content">
            <h1><img className="tower-wordmark" src={towerWordmark} width={920} height={175} alt="タワーモード" /></h1>
            <p className="tower-tagline">3つのデッキで、10階を目指そう。</p>
            <p className="tower-best">最高到達 <strong>{save?.highestFloor ? `${save.highestFloor}階` : '—'}</strong></p>
            {isGuest(session) && <p className="tower-best">ゲストの記録はこの端末に保存</p>}
            {save?.badge && <TowerBadge />}
            {last && <p className="tower-last-result" role="status">{last.floor}階で{last.outcome === 'win' ? '勝利しました！' : last.outcome === 'loss' ? '敗北しました。' : '引き分けました。同じ階に再挑戦できます。'}</p>}
            {run?.status === 'cleared' && <p className="tower-result">10階制覇！{preview ? 'Gバッジ獲得時の表示です。' : 'Gバッジを獲得しました。'}</p>}
            {run?.status === 'failed' && <p className="tower-result">3デッキとも敗北しました。{run.floor}階で今回の挑戦は終了です。</p>}
          </div>
          <TowerFloorProgress current={1} />
        </section>
        {inventory ? <DeckRegistration key={save?.revision} cards={inventory.cards} savedDeck={inventory.savedDeck}
          previousDecks={run?.decks ?? save?.lastDecks} busy={busy} onRegister={decks => void send({ kind: 'register', decks })} />
          : !error && <div className="tower-panel tower-registration"><LoadingState text="所持カードを読み込み中" /></div>}
      </div>}
  </main>;
}
