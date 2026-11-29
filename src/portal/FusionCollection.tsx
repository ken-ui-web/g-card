import { useRef, useState } from 'react';
import { Card } from '../components/Card';
import { LoadingState } from '../components/LoadingState';
import { battleCardDefinition, isEventCard } from '../data/cards';
import { fusionPreview } from '../data/fusion';
import { callApi, type BootstrapData, type EconomyState } from './api';
import { readTrainingDraft } from './trainingDraft';
import { playSfx } from '../audio/sfx';
import './fusion.css';

const pendingKey = 'g-card-fusion-pending-v1';
type Pending = { session: string; ownedId: string; materialId: string; requestId: string };
export function FusionCollection({ data, session, onState }: { data: BootstrapData; session: string; onState: (state: EconomyState) => void }) {
  const [materials, setMaterials] = useState<Record<string,string>>({});
  const [confirm, setConfirm] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [pending, setPending] = useState<Pending | null>(() => { try { const value = JSON.parse(localStorage.getItem(pendingKey) || 'null') as Pending | null; return value?.session === session ? value : null; } catch { return null; } });
  const lock = useRef(false);
  const owned = data.ownedCards.filter(card => isEventCard(card.cardId));
  const target = owned.find(card => card.ownedId === confirm);
  const preview = target ? fusionPreview(target) : null;
  const material = target ? owned.find(card => card.ownedId === materials[target.ownedId]) : null;
  const fuse = async (retry?: Pending) => {
    if (lock.current) return;
    if (readTrainingDraft(session)) { setMessage('一時保存中のトレーニングを保存または取り消してから合成してください。'); return; }
    if (!retry && (!target || !material)) return;
    const request = retry ?? { session, ownedId: target!.ownedId, materialId: material!.ownedId, requestId: crypto.randomUUID() };
    lock.current = true; setBusy(true); setMessage('');
    try {
      localStorage.setItem(pendingKey, JSON.stringify(request)); setPending(request);
      const result = await callApi<EconomyState>('fuseCard', session, { ownedId: request.ownedId, materialId: request.materialId }, request.requestId);
      onState(result); setConfirm(null);
      localStorage.removeItem(pendingKey); setPending(null);
      playSfx('rare');
      setMessage(`合成完了！カードを強化しました。${result.fused?.refund ? `素材カードの筋トレ代${result.fused.refund}Gも返しました。` : ''}`);
    } catch (failure) {
      const error = failure as Error & { code?: string }; setMessage(error.message);
      if (error.code && !['BUSY','SAVE_FAILED'].includes(error.code)) { localStorage.removeItem(pendingKey); setPending(null); }
    } finally { lock.current = false; setBusy(false); }
  };
  return <div className="fusion-collection" role="tabpanel">
    <h2>イベントカードを合成</h2><p>育てるカードと同名のカード1枚を素材にします。素材はなくなり、合成は育てるカード1枚につき1回までです。Gはかかりません。</p>
    <aside className="fusion-tip"><b>サンタアッパーは先に筋トレ8回がおすすめ！</b><p>その後に合成すると、12回分を余さず使って筋トレ上限＋20に到達できます。通常の筋トレと合成は同じ上限を使います。</p></aside>
    {pending && !busy && <p className="fusion-retry">前回の保存結果を確認できます。<button className="button button--ghost" onClick={() => void fuse(pending)}>前回の合成を確認する</button></p>}
    {busy && <LoadingState text="カードを合成中" />}
    {message && <p className="economy-message" role="status">{message}</p>}
    {!owned.length && <p>限定パックでイベントカードを手に入れると、ここで合成できます。</p>}
    <div className="fusion-grid">{owned.map(item => {
      const info = fusionPreview(item)!;
      const matches = owned.filter(other => other.ownedId !== item.ownedId && other.cardId === item.cardId);
      const card = battleCardDefinition(item.cardId, item.trainLevel, item.fusionUsed);
      return <article className="panel fusion-item" key={item.ownedId}><Card card={card} trainLevel={item.trainLevel} fusionUsed={item.fusionUsed} width={200} /><h3>{card.name}</h3><p>{info.used ? '合成済み · 再合成できません' : item.cardId === 'G023' ? `筋トレ＋${item.trainLevel} → ＋${info.after}（＋${info.added}回）` : item.cardId === 'C018' ? '40 → 45ダメージ' : 'HP35 → HP40回復'}</p>
        {!info.used && info.added > 0 && <><label>素材にする同名カード<select aria-label={`${card.name}の合成素材`} value={materials[item.ownedId] || ''} disabled={busy || Boolean(pending)} onChange={e => setMaterials(current => ({ ...current, [item.ownedId]: e.target.value }))}><option value="">素材を選ぶ</option>{matches.map((other,index) => <option key={other.ownedId} value={other.ownedId}>{index+1}枚目{other.fusionUsed ? '・合成済み' : ''}{other.cardId === 'G023' ? `・筋トレ＋${other.trainLevel}` : ''}</option>)}</select></label>{info.wasted > 0 && <small>上限のため{info.wasted}回分は反映されません。</small>}<button type="button" className="button button--primary" disabled={busy || Boolean(pending) || !materials[item.ownedId] || data.ownedCards.length <= 4} onClick={() => setConfirm(item.ownedId)}>合成内容を確認</button></>}
        {!info.used && !info.added && <small>筋トレ上限に到達しています。</small>}
      </article>;
    })}</div>
    {target && preview && material && <div className="economy-feedback-backdrop"><section className="panel economy-pack-confirm fusion-confirm" role="dialog" aria-modal="true" aria-label="合成内容の確認"><h2>この内容で合成しますか？</h2>{busy && <LoadingState text="カードを合成中" />}<p>{battleCardDefinition(target.cardId).name}を強化します。<b>選んだ素材カード1枚はなくなります。</b></p><p>{target.cardId === 'G023' ? `筋トレ＋${target.trainLevel} → ＋${preview.after}（${30+preview.after}ダメージ）` : target.cardId === 'C018' ? '40 → 45ダメージ。効果無効はそのまま。' : 'HP35 → HP40回復。次の10軽減はそのまま。'}</p>{preview.wasted > 0 && <p role="alert">12回分のうち{preview.added}回分が反映され、残り{preview.wasted}回分は上限のため反映されません。</p>}<p>素材の筋トレ代は実際にGを支払った分だけ返します。素材に装着したフレームは所持したまま外れ、素材がデッキに入っていた場合はデッキを選び直します。</p><div className="button-row"><button className="button button--ghost" disabled={busy} onClick={() => setConfirm(null)} autoFocus>やめる</button><button className="button button--primary" disabled={busy} onClick={() => void fuse()}>{busy ? '合成中…' : '素材1枚を使って合成する'}</button></div></section></div>}
  </div>;
}
