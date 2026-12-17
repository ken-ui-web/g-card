import { selectedFromSlots, type DeckSlots } from '../data/deckSlots';
import type { DeckPreset } from './collection';

export function DeckPresetPicker({ presets, selected, disabled, battle = false, onSelect }: {
  presets: DeckPreset[];
  selected?: number;
  disabled?: boolean;
  battle?: boolean;
  onSelect: (index: number, slots: DeckSlots) => void;
}) {
  if (battle && !presets.some((preset) => selectedFromSlots(preset.slots).length === 4)) return null;
  return <div className="deck-preset-picker" role="group" aria-label="デッキのプリセット">
    {battle && <strong>保存したデッキ</strong>}
    {presets.map((preset, index) => {
      const count = selectedFromSlots(preset.slots).length;
      return <button className={`button ${selected === index ? 'button--primary' : 'button--ghost'}`} key={index} type="button"
        aria-pressed={battle ? undefined : selected === index} disabled={disabled || battle && count !== 4}
        onClick={() => onSelect(index, preset.slots)}>
        <span>{preset.name}</span><small>{count}/4枚</small>
      </button>;
    })}
  </div>;
}
