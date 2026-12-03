export function TestRequiredControls({ total, required, disabled, onChange }: { total: number; required: number; disabled: boolean; onChange: (required: boolean) => void }) {
  return <div className="test-required-controls" role="group" aria-label="全問の必須設定">
    <div><strong>回答の必須設定</strong><span aria-live="polite">必須 {required}問 ／ 全{total}問</span><small>新しく追加・取り込む問題は任意回答です。</small></div>
    <div className="test-required-actions">
      <button type="button" className="test-author-link" disabled={disabled || !total || required === total} onClick={() => onChange(true)}>全問を必須にする</button>
      <button type="button" className="test-author-link" disabled={disabled || !required} onClick={() => onChange(false)}>全問を任意にする</button>
    </div>
  </div>;
}
