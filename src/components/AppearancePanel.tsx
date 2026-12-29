import React from 'react';
import { Eye, EyeOff } from 'lucide-react';
import { usePlanStore } from '../store/usePlanStore';
import { SmartNumberInput } from './SmartNumberInput';

/**
 * Fixed Figma-style Appearance panel applying opacity & visibility toggle
 * to any single selected object or group/multi-selection.
 */
export const AppearancePanel: React.FC = () => {
  const selection = usePlanStore((s) => s.selection);
  const floor = usePlanStore(
    (s) => s.project.floors.find((f) => f.id === s.project.activeFloorId) || s.project.floors[0]
  );
  const applyAppearanceToSelected = usePlanStore((s) => s.applyAppearanceToSelected);

  const hasSelection = selection.length > 0;

  let totalOpacity = 0;
  let countOpacity = 0;
  let allHidden = hasSelection;

  for (const sel of selection) {
    let item: { opacity?: number; hidden?: boolean } | undefined;
    if (sel.kind === 'wall') item = floor.walls.find((x) => x.id === sel.id);
    else if (sel.kind === 'opening') item = floor.openings.find((x) => x.id === sel.id);
    else if (sel.kind === 'furniture') item = floor.furniture.find((x) => x.id === sel.id);
    else if (sel.kind === 'label') item = floor.labels.find((x) => x.id === sel.id);
    else if (sel.kind === 'measure') item = floor.measures.find((x) => x.id === sel.id);
    else if (sel.kind === 'angleMeasure') item = (floor.angleMeasures || []).find((x) => x.id === sel.id);
    else if (sel.kind === 'area') item = (floor.areas || []).find((x) => x.id === sel.id);
    else if (sel.kind === 'section') item = (floor.sections || []).find((x) => x.id === sel.id);
    else if (sel.kind === 'image') item = (floor.images || []).find((x) => x.id === sel.id);
    else if (sel.kind === 'compass') item = floor.compasses.find((x) => x.id === sel.id);
    else if (sel.kind === 'flyingStar') item = floor.flyingStars.find((x) => x.id === sel.id);

    if (item) {
      totalOpacity += typeof item.opacity === 'number' ? item.opacity : 1;
      countOpacity += 1;
      if (!item.hidden) allHidden = false;
    }
  }

  const avgOpacityPct = countOpacity > 0 ? Math.round((totalOpacity / countOpacity) * 100) : 100;

  return (
    <div className="pt-2.5 pb-3 border-t border-b border-[#3f3f3f] space-y-2">
      <div className="flex items-center justify-between">
        <span className="text-[11.5px] font-semibold text-[#d4d4d4]">Appearance</span>
        <button
          type="button"
          disabled={!hasSelection}
          onClick={() => applyAppearanceToSelected({ hidden: !allHidden }, true)}
          className="w-6 h-6 flex items-center justify-center rounded-md text-[#b8b8b8] hover:text-white hover:bg-[#383838] disabled:opacity-35 transition"
          title={allHidden ? 'Hiện layer' : 'Ẩn layer'}
        >
          {allHidden && hasSelection ? <EyeOff size={13.5} /> : <Eye size={13.5} />}
        </button>
      </div>

      <div className="space-y-1">
        <label className="block text-[11px] font-medium text-[#8e8e8e] select-none">
          Opacity
        </label>
        <div
          className={`w-[128px] flex items-center h-7 bg-[#383838] rounded-md px-2 gap-1.5 focus-within:ring-1 focus-within:ring-[#5a8dee] ${
            !hasSelection ? 'opacity-45 pointer-events-none' : ''
          }`}
          title="Độ mờ (Opacity)"
        >
          <SmartNumberInput
            value={avgOpacityPct}
            min={0}
            max={100}
            precision={0}
            onCommit={(v) =>
              applyAppearanceToSelected(
                { opacity: Math.max(0, Math.min(1, v / 100)) },
                true
              )
            }
            className="w-full min-w-0 bg-transparent text-[12px] font-mono text-[#e8eaed] outline-none"
          />
          <span className="text-[11px] text-[#8e8e8e] select-none shrink-0">%</span>
        </div>
      </div>
    </div>
  );
};
