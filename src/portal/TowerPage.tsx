import { useEffect, useRef, useState } from 'react';
import { BrandIdentity } from '../components/BrandIdentity';
import { BattleCardStats } from '../components/BattleCardStats';
import { Card } from '../components/Card';
import { LoadingState } from '../components/LoadingState';
import { SoundToggle } from '../components/SoundToggle';
import { compareCards } from '../data/cardOrder';
import { battleCardDefinition, cardById, typeLabels, type CardType } from '../data/cards';
import { towerFloors, type TowerCommand, type TowerRound } from '../game/tower';
import { initialOnlineSelection as initialOwnedSelection } from '../online/selection';
import { isGuest, savedSession, type OwnedCard } from './api';
import { PortalIcon } from './Icons';
import { TowerArena } from './TowerArena';
import { TowerBadge } from './TowerBadge';
import { getTower, sendTowerCommand, towerInventory, type TowerStatus } from './towerApi';
import { clearTowerDraft, towerDevice } from './towerStorage';
import './tower.css';

function DeckRegistration({ cards, savedDeck, busy, onRegister }: { cards: OwnedCard[]; savedDeck: string[]; busy: boolean; onRegister: (decks: string[][]) => void }) {
  const [decks, setDecks] = useState<string[][]>(() => [
    initialOwnedSelection(cards.map(card => ({ ...card, id: card.ownedId })), savedDeck),
    [],
    [],
  ]);
  const [active, setActive] = useState(0);
  const [filter, setFilter] = useState<CardType | 'all'>('all');
  const [message, setMessage] = useState('');
  const owned = new Map(cards.map(card => [card.ownedId, card]));
  const used = new Set(decks.flat());
  const options = cards.filter(({ cardId }) => cardById[cardId] && (filter === 'all' || cardById[cardId].type === filter))
    .sort((a, b) => compareCards(cardById[a.cardId], cardById[b.cardId]) || b.trainLevel - a.trainLevel);
  const change = (index: number, ids: string[]) => { setMessage(''); setDecks(current => current.map((deck, i) => i === index ? ids : deck)); };
  const add = (card: OwnedCard) => {
    if (decks[active].length >= 4) { setMessage('デッキに入れるには、上の枠から1枚外してください。'); return; }
    const definition = cardById[card.cardId];
    if (definition.rarity === 'SSR' && decks[active].some(id => cardById[owned.get(id)!.cardId].rarity === 'SSR')) { setMessage('SSRは各デッキに1枚までです。'); return; }
    change(active, [...decks[active], card.ownedId]);
  };
  return <section className="panel tower-registration">
    <div className="tower-dock">
      <div className="tower-toolbar"><h2>3つのデッキを登録</h2><button type="button" className="button button--primary" disabled={busy || used.size !== 12} onClick={() => onRegister(decks)}>この3デッキで挑戦</button></div>
      <div className="tower-tabs" aria-label="編集中のデッキ">{decks.map((deck, i) => <button type="button" key={i} className="button button--ghost" aria-pressed={active === i} onClick={() => { setActive(i); setMessage(''); }}>デッキ {i + 1} <small>{deck.length}/4</small></button>)}</div>
      <div className="tower-deck-slots">{Array.from({ length: 4 }, (_, i) => {
        const id = decks[active][i], item = id && owned.get(id);
        return item ? <button key={i} type="button" className="tower-slot" disabled={busy} aria-label={`${cardById[item.cardId].name}を外す`} onClick={() => change(active, decks[active].filter(value => value !== id))}>
          <Card card={battleCardDefinition(item.cardId, item.trainLevel, item.fusionUsed)} frameId={item.frameId} width={64} preview /><span>{cardById[item.cardId].name}　×</span>
        </button> : <div className="tower-slot tower-slot--empty" key={i}>未選択</div>;
      })}</div>
      {message && <p role="status" className="economy-message">{message}</p>}
    </div>
    <p>所持カードを4枚ずつ選びます。同じカードの個体は1つのデッキに登録できます。SSRは各デッキ1枚までです。</p>
    {cards.length < 12 && <p className="economy-message">挑戦には所持カードが12枚必要です。現在 {cards.length} 枚。 <a href="#/shop">カード購入へ</a></p>}
    <div className="tower-tabs" aria-label="カードの種類">{(['all','rock','scissors','paper'] as const).map(value => <button key={value} type="button" className="button button--ghost" aria-pressed={filter === value} onClick={() => setFilter(value)}>{value === 'all' ? 'すべて' : typeLabels[value]}</button>)}</div>
    <div className="select-grid tower-card-picker">{options.map(item => {
      const card = battleCardDefinition(item.cardId, item.trainLevel, item.fusionUsed);
      const index = decks.findIndex(deck => deck.includes(item.ownedId));
      return <button key={item.ownedId} type="button" className="select-card" disabled={busy || index !== -1} onClick={() => add(item)}>
        <Card card={card} frameId={item.frameId} preview /><strong>{card.name} <b className={`economy-rarity economy-rarity--${card.rarity.toLowerCase()}`}>{card.rarity}</b></strong>
        <BattleCardStats card={card} /><span>{index === -1 ? 'デッキに入れる' : `デッキ ${index + 1} に登録済み`}</span>
      </button>;
    })}</div>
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
    if (window.confirm('この挑戦をリタイアしますか？ 次は1階から挑戦します。最高到達階とGバッジは残ります。')) void send({ kind: 'retire' });
  };

  const floor = run && towerFloors[run.floor - 1];
  const owned = new Map(inventory?.cards.map(card => [card.ownedId, card]));
  const last = save?.lastResult;
  return <main className={`app-shell portal-shell tower-shell${playing ? ' tower-shell--playing' : ''}`}>
    <header className="app-header"><BrandIdentity /><nav>{playing && <button type="button" className="text-link" onClick={() => setPlaying(false)}>中断して戻る</button>}<a className="text-link" href={preview ? '#/admin' : '#/home'}>{preview ? '管理者画面' : 'ホーム'}</a><SoundToggle /></nav></header>
    {preview && open && <p className="tower-preview">先生用プレビュー · この端末にテスト進行を保存しています</p>}
    {error && <div className="portal-error" role="alert">{error}<button type="button" className="button button--ghost" disabled={busy} onClick={() => { setError(''); setReload(reload + 1); }}>読み直す</button></div>}
    {!session ? <section className="panel tower-intro"><h1>タワーモード</h1><p>ログインして挑戦できます。</p><a className="button button--primary" href="#/home">ログインへ</a></section>
      : !status ? !error && <LoadingState text="タワーの記録を読み込み中" />
      : !open ? <section className="panel tower-intro"><h1>タワーモード</h1><p>タワーは現在公開されていません。</p>{run?.status === 'active' && <button className="button button--ghost" type="button" disabled={busy} onClick={retire}>保存中の挑戦をリタイア</button>}</section>
      : playing && run?.battle ? <TowerArena key={run.battle.id} floor={run.floor} start={run.battle} saving={busy} onFinish={finish} />
      : <><section className="panel tower-intro"><div className="tower-toolbar"><div><p className="eyebrow">TOWER</p><h1>タワーモード</h1></div>{save?.badge && <TowerBadge />}</div>
        <p>3つのデッキで10階を目指そう。勝てば次の階へ。負けたデッキは今回の挑戦中は使用できません。</p>
        <p><strong>最高到達 {save?.highestFloor || '—'}{save?.highestFloor ? '階' : ''}</strong>{isGuest(session) ? ' · ゲストの記録はこの端末に保存' : ''}</p>
        {last && <p role="status">{last.floor}階で{last.outcome === 'win' ? '勝利しました！' : last.outcome === 'loss' ? '敗北しました。' : '引き分けました。同じ階に再挑戦できます。'}</p>}
        {run?.status === 'cleared' && <p className="tower-result">10階制覇！{preview ? 'Gバッジ獲得時の表示です。' : 'Gバッジを獲得しました。'}</p>}
        {run?.status === 'failed' && <p className="tower-result">3デッキとも敗北しました。{run.floor}階で今回の挑戦は終了です。</p>}
      </section>
      <ol className="tower-floors" aria-label="タワーの階">{towerFloors.map((_, index) => <li key={index} className={run?.floor === index + 1 && run.status === 'active' ? 'is-current' : ''} aria-current={run?.floor === index + 1 && run.status === 'active' ? 'step' : undefined}>{index + 1}階</li>)}</ol>
      {run?.status === 'active' && floor ? <section className="panel tower-challenge">
        <div className="tower-opponent">{floor.art ? <img src={`${import.meta.env.BASE_URL}images/cpu/${floor.art}`} alt="" /> : <PortalIcon name="tower" />}
          <div><p className="eyebrow">{run.floor}階</p><h2>{floor.name}</h2><p>{floor.theme} · 最大ライフ {floor.hp}</p></div></div>
        {run.battle ? <div className="button-row"><button className="button button--primary" type="button" disabled={busy} onClick={resume}>デッキ {run.battle.deck + 1} の対戦を再開</button></div>
          : <div className="tower-run-decks">{run.decks.map((deck, i) => <article key={i} className={run.lost.includes(i) ? 'tower-deck-lost' : ''}><h3>デッキ {i + 1}</h3>
            <ul className="tower-run-deck-cards">{deck.map(id => {
              const item = owned.get(id);
              if (!item) return <li key={id} className="tower-run-deck-card--pending">登録カード</li>;
              const card = battleCardDefinition(item.cardId, item.trainLevel, item.fusionUsed);
              return <li key={id}><Card card={card} frameId={item.frameId} preview /><span>{card.name}</span>{card.type === 'rock' && <small>筋トレ ＋{item.trainLevel}</small>}</li>;
            })}</ul>
            <button className={`button button--${run.lost.includes(i) ? 'ghost' : 'primary'}`} disabled={busy || run.lost.includes(i)} type="button" onClick={() => withDevice(device => void send({ kind: 'start', deck: i, device }))}>{run.lost.includes(i) ? '敗北 · 使用不可' : busy ? '準備中…' : 'このデッキで挑戦'}</button>
          </article>)}</div>}
        <button className="button button--ghost" disabled={busy} type="button" onClick={retire}>この挑戦をリタイア</button>
      </section> : inventory ? <DeckRegistration key={save?.revision} cards={inventory.cards} savedDeck={inventory.savedDeck} busy={busy} onRegister={decks => void send({ kind: 'register', decks })} /> : !error && <LoadingState text="所持カードを読み込み中" />}</>}
  </main>;
}
